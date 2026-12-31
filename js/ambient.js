// All ambient artwork is decorative, self-contained and independent of Studio.
const preference=matchMedia("(prefers-reduced-motion: reduce)");
const motifs=[...document.querySelectorAll(".ambient-motif")];
let paused=false;
try{paused=localStorage.getItem("archives-ambient-paused")==="true";}catch{}
function sync(){
 for(const motif of motifs){
  const control=motif.querySelector(".motif-toggle");
  motif.classList.toggle("is-paused",paused);
  control.hidden=preference.matches;
  const label=paused?"Resume decorative animation":"Pause decorative animation";
  control.setAttribute("aria-label",label);control.setAttribute("aria-pressed",String(paused));control.title=label;
 }
}
for(const motif of motifs){
 motif.querySelector(".motif-toggle").addEventListener("click",()=>{
  paused=!paused;
  try{localStorage.setItem("archives-ambient-paused",String(paused));}catch{}
  sync();
 });
}
if("IntersectionObserver" in window){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>entry.target.classList.toggle("is-offscreen",!entry.isIntersecting)));
 motifs.forEach(motif=>observer.observe(motif));
}
preference.addEventListener?.("change",sync);
sync();
