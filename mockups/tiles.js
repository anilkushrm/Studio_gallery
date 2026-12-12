// Warm "wedding photo" placeholders (no real photos used)
const PAL=[["#7a3b2e","#e0a96d"],["#2e3a4f","#c9a27e"],["#5b2333","#f2c6a0"],["#3f4a3c","#d8c3a5"],["#8c5a3c","#f5deb3"],["#2b2d42","#ef8354"],["#6d2e46","#d5b9b2"],["#44352d","#e8c39e"],["#1f3b4d","#9fc2cc"],["#7b4b2a","#ffd29d"],["#4a1c40","#e1a97f"],["#33443a","#e7d8b1"]];
function paint(el,i){const [a,b]=PAL[i%PAL.length];const ang=(i*47)%360;el.style.background=`linear-gradient(${ang}deg,${a},${b})`;
 const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 100 100");s.setAttribute("preserveAspectRatio","xMidYMax slice");s.style.cssText="position:absolute;inset:0;width:100%;height:100%;opacity:.38";
 const x1=30+(i*13)%25,x2=x1+18+(i%3)*4;s.innerHTML=`<circle cx="${x1}" cy="52" r="9" fill="#1a1010"/><path d="M${x1-14} 100 Q${x1} 58 ${x1+14} 100Z" fill="#1a1010"/><circle cx="${x2}" cy="49" r="8.5" fill="#2a1515"/><path d="M${x2-15} 100 Q${x2} 55 ${x2+15} 100Z" fill="#2a1515"/>`;el.appendChild(s);}
document.querySelectorAll("[data-ph]").forEach(el=>paint(el,+el.dataset.ph));
