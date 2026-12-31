import {getPublicEntries} from "./archive.js";

// Curated from Suyash's existing photographs. Never use a hidden/removed photo
// from the bundled legacy files when the public endpoint is unavailable.
const sequences={
 home:["frame4","frame2","frame22","frame8","frame3"],
 readings:["frame5"],
 frames:["frame7","frame22","frame2"],
 motion:["frame33","frame3","frame10","frame2"],
 about:["frame6"],
 connect:["frame44"]
};
const focus={frame4:"50% 48%",frame2:"50% 58%",frame22:"50% 38%",frame8:"50% 59%",frame3:"50% 52%",frame5:"50% 64%",frame7:"50% 63%",frame33:"50% 56%",frame10:"50% 48%",frame6:"50% 54%",frame44:"50% 53%"};
const limits={home:6,readings:1,frames:3,motion:4,about:1,connect:1};
export function selectFilmEntries(entries,kind){
 const publicPhotos=(entries||[]).filter(e=>e.type==="photo"&&e.status==="published"&&e.visibility==="public"&&e.preview);
 const byId=new Map(publicPhotos.map(e=>[e.id,e]));
 const curated=(sequences[kind]||[]).map(id=>byId.get(id)).filter(Boolean);
 const featured=publicPhotos.filter(e=>e.featured);
 const wanted=kind==="home"&&curated.length===5?[...curated,...featured]:[...curated,...featured,...publicPhotos];
 return [...new Map(wanted.map(e=>[e.id,e])).values()].slice(0,Math.min(limits[kind]||1,kind==="home"&&curated.length===5&&!featured.some(e=>!curated.includes(e))?5:Infinity));
}
const running=new Set();
const preference=typeof window!=="undefined"?matchMedia("(prefers-reduced-motion: reduce)"):null;
let paused=false;
if(preference)try{paused=localStorage.getItem("archives-ambient-paused")==="true";}catch{}
function sync(){
 for(const film of running)film.sync();
}
if(preference){
 preference.addEventListener?.("change",sync);
 document.addEventListener("visibilitychange",sync);
}
function loadStill(entry,hero){
 return new Promise(resolve=>{
  const img=new Image();
  img.alt="";img.className="film-image";img.decoding="async";
  img.style.setProperty("--focus",focus[entry.id]||"50% 50%");
  if(hero)img.fetchPriority="high";
  img.onload=async()=>{try{await img.decode();}catch{}resolve(img.naturalWidth?{img,entry}:null);};
  img.onerror=()=>resolve(null);
  img.src=entry.preview;
 });
}
function mountFilm(host,entries){
 if(!entries.length)return;
 const scene=host.querySelector(".film-scene"),control=host.querySelector(".motif-toggle");
 if(!scene||!control)return;
 const hero=host.dataset.film==="home",credit=hero?host.querySelector("#hero-credit"):null;
 let current=null,index=-1,timer=null,next=null,offscreen=false,loading=false;
 const delay=hero?3000:host.dataset.film==="motion"?5200:7600;
 const canMove=()=>!paused&&!preference.matches&&!document.hidden&&!offscreen;
 function resetTimer(){
  clearTimeout(timer);timer=null;
  if(current&&entries.length>1&&canMove()&&!loading)timer=setTimeout(advance,delay);
 }
 function syncFilm(){
  const stopped=!canMove();
  host.classList.toggle("is-paused",stopped);
  control.hidden=!current||preference.matches;
  control.setAttribute("aria-pressed",String(paused));
  const label=(paused?"Resume ":"Pause ")+(hero?"background slideshow":"photo animation");
  control.setAttribute("aria-label",label);control.title=label;
  resetTimer();
 }
 running.add({sync:syncFilm});
 control.addEventListener("click",()=>{
  paused=!paused;
  try{localStorage.setItem("archives-ambient-paused",String(paused));}catch{}
  sync();
 });
 if("IntersectionObserver" in window){
  new IntersectionObserver(items=>{offscreen=!items[0].isIntersecting;host.classList.toggle("is-offscreen",offscreen);syncFilm();},{threshold:0}).observe(host);
 }
 function show(still){
  const old=current;
  current=still;
  scene.append(still.img);
  host.classList.add("film-ready");
  if(credit)credit.textContent=still.entry.caption||still.entry.title||"";
  // Keep the outgoing photograph fully visible underneath during the dissolve.
  requestAnimationFrame(()=>requestAnimationFrame(()=>still.img.classList.add("is-active")));
  if(old)setTimeout(()=>old.img.remove(),hero?1100:1900);
  syncFilm();
 }
 async function findNext(){
  for(let offset=1;offset<=entries.length;offset++){
   const n=(index+offset)%entries.length;
   if(current&&entries[n].id===current.entry.id)continue;
   const still=await loadStill(entries[n],hero&&!current);
   if(still)return {still,n};
  }
  return null;
 }
 function prefetch(){if(entries.length>1&&!preference.matches&&!next)next=findNext();}
 async function advance(){
  if(loading||!canMove())return;
  loading=true;
  const result=await(next||findNext());next=null;loading=false;
  if(result&&canMove()){index=result.n;show(result.still);}
  else if(result)next=Promise.resolve(result);
  prefetch();resetTimer();
 }
 (async()=>{
  const result=await findNext();
  if(!result)return;
  index=result.n;show(result.still);
  if(canMove())prefetch();
 })();
}
let applied=false;
export function updateFilmArtwork(entries,offline=false){
 if(applied||offline||typeof document==="undefined")return;
 applied=true;
 for(const host of document.querySelectorAll("[data-film]")){
  mountFilm(host,selectFilmEntries(entries,host.dataset.film));
 }
}
// About and Connect do not otherwise need the archive list. Other pages share
// main.js's already-completed public request rather than issuing another fetch.
if(preference&&document.querySelector("[data-film]")&&!document.body.dataset.page){
 getPublicEntries().then(({entries,offline})=>updateFilmArtwork(entries,offline));
}
