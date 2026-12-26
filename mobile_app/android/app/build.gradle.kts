import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The signing key and its password stay on the owner's computer (keystore/ is never committed)
val keys = Properties().apply { rootProject.file("keystore/key.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "app.studiogallery"
    compileSdk = 36

    defaultConfig {
        applicationId = "in.aiphotoflow.studiogallery"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "SITE", "\"https://studiogallery.aiphotoflow.in/\"")
    }
    signingConfigs {
        if (keys.containsKey("storePassword")) create("release") {
            storeFile = rootProject.file("keystore/studiogallery-upload.jks")
            storePassword = keys.getProperty("storePassword")
            keyAlias = "studiogallery"
            keyPassword = keys.getProperty("storePassword")
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        debug {
            // Talks to the test website on this computer (tests/app_server.sh, then: adb reverse tcp:3500 tcp:3500 and tcp:4200 tcp:4200)
            applicationIdSuffix = ".debug"
            // ./gradlew assembleDebug -Psmall : shrunk like the release, to try exactly that against the test website
            if (project.hasProperty("small")) { isDebuggable = false; isMinifyEnabled = true; isShrinkResources = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro") }
            buildConfigField("String", "SITE", "\"${project.findProperty("site") ?: "http://127.0.0.1:3500/"}\"")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { buildConfig = true }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.work:work-runtime-ktx:2.10.5")
}
