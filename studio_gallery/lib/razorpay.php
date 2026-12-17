<?php
/**
 * Razorpay: create an order on the server, open Checkout in the browser, verify the signature on the server.
 * A webhook (order.paid) is also accepted as a backup in case the browser closes before verification.
 */
if (!defined('SG')) { http_response_code(403); exit; }

function rz_cfg(): array {
    return [
        'key_id' => setting('rz_key_id'), 'key_secret' => setting('rz_key_secret'),
        'webhook_secret' => setting('rz_webhook_secret'),
        'api' => rtrim(setting('rz_api_base') ?: 'https://api.razorpay.com', '/'),   // override only for tests
    ];
}

function rz_ready(): bool { $c = rz_cfg(); return $c['key_id'] !== '' && $c['key_secret'] !== ''; }

function rz_api(string $method, string $path, ?array $body = null): array {
    $c = rz_cfg();
    $ch = curl_init($c['api'] . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30,
        CURLOPT_USERPWD => $c['key_id'] . ':' . $c['key_secret'],
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if (PHP_VERSION_ID < 80000) curl_close($ch);
    $j = is_string($raw) ? json_decode($raw, true) : null;
    return [$code, is_array($j) ? $j : []];
}

function rz_create_order(int $amountPaise, string $receipt, array $notes): string {
    [$code, $res] = rz_api('POST', '/v1/orders', ['amount' => $amountPaise, 'currency' => 'INR', 'receipt' => $receipt, 'notes' => $notes]);
    if ($code !== 200 || empty($res['id'])) throw new Exception('Payment could not be started: ' . ($res['error']['description'] ?? "Razorpay HTTP $code"));
    return $res['id'];
}

function rz_check_signature(string $orderId, string $paymentId, string $signature): bool {
    $want = hash_hmac('sha256', $orderId . '|' . $paymentId, rz_cfg()['key_secret']);
    return $signature !== '' && hash_equals($want, $signature);
}

/** Marks the payment paid exactly once and extends the user's plan. Returns true if this call activated it. */
function mark_paid(string $orderId, string $paymentId): bool {
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT * FROM payments WHERE order_id = ?');
        $st->execute([$orderId]);
        $p = $st->fetch();
        if (!$p) { $pdo->rollBack(); return false; }
        if ($p['status'] === 'paid') { $pdo->commit(); return false; }
        $pdo->prepare("UPDATE payments SET status = 'paid', payment_id = ?, paid_at = ? WHERE id = ?")->execute([$paymentId, time(), $p['id']]);
        extend_plan((int)$p['user_id'], (int)$p['days'], $p['plan_id'] ? (int)$p['plan_id'] : null);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

/**
 * How users pay right now: 'razorpay' (automatic) only when the admin chose it AND the keys are set;
 * otherwise 'manual' (UPI scanner: user sends UTR + screenshot, admin approves).
 */
function pay_mode(): string {
    $m = setting('pay_mode');
    // Not chosen yet = manual (UPI scanner + admin approval). Razorpay only when the admin picks it.
    return ($m === 'razorpay' && rz_ready()) ? 'razorpay' : 'manual';
}

function upi_qr_file(): string {
    $f = setting('upi_qr');
    return ($f !== '' && is_file(sg_data_dir() . '/' . $f)) ? sg_data_dir() . '/' . $f : '';
}
