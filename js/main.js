import {el,getPublicEntries,metadata,readingMinutes,dateLabel,formatWriting,readRemoteMedia} from "./archive.js";
const $=id=>document.getElementById(id);
const page=document.body.dataset.page;
const menu=document.querySelector(".menu-toggle"),nav=document.querySelector(".nav-links");
menu?.addEventListener("click",()=>{const open=menu.getAttribute("aria-expanded")==="true";menu.setAttribute("aria-expanded",String(!open));nav?.classList.toggle("open",!open);});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&menu?.getAttribute("aria-expanded")==="true"){menu.click();menu.focus();}});
const motionOk=!matchMedia("(prefers-reduced-motion: reduce)").matches;
let observer=motionOk&&"IntersectionObserver" in window?new IntersectionObserver(records=>{
 for(const r of records)if(r.isIntersecting){r.target.classList.add("visible");observer.unobserve(r.target);}
},{threshold:.08}):null;
function reveal(root=document){
 if(!observer)return;
 for(const [i,n] of [...root.querySelectorAll(".reveal:not(.pending)")].entries()){
  n.style.setProperty("--delay",Math.min(i%3*55,110)+"ms");
  if(n.getBoundingClientRect().top<innerHeight*.98){n.classList.add("visible");continue;}
  n.classList.add("pending");observer.observe(n);
 }
}
reveal();
let list=[],currentIndex=0,viewer=null,objectUrl=null;
function loadPhoto(img,source,host,{eager=false,fallback}={}){
 img.loading=eager?"eager":"lazy";img.decoding="async";
 img.addEventListener("load",async()=>{try{await img.decode();}catch{} if(img.isConnected&&img.naturalWidth){host.classList.remove("media-error");img.classList.add("media-ready");}});
 img.addEventListener("error",()=>{if(fallback&&img.getAttribute("src")!==fallback){img.src=fallback;return;}host.classList.add("media-error");});
 img.src=source;
}
function readyVideo(video,host){video.addEventListener("loadeddata",()=>{video.classList.add("media-ready");host.classList.remove("media-error");});video.addEventListener("error",()=>host.classList.add("media-error"));}
function mediaCard(item,onOpen,eager=false){
 const card=el("figure","photo-entry reveal");
 const button=el("button","media-button");button.type="button";button.setAttribute("aria-label","View "+item.title);
 if(item.type==="photo"){
  const img=el("img");img.alt=item.title||"Archived photograph";button.append(img);loadPhoto(img,item.preview||item.media,button,{eager,fallback:item.media});
  const marker=el("span","media-view-label","⤢");marker.setAttribute("aria-hidden","true");button.append(marker);
 }else{
  const video=el("video");readyVideo(video,button);video.src=item.media;video.muted=true;video.playsInline=true;video.preload="metadata";video.addEventListener("loadedmetadata",()=>video.classList.add("media-ready"));video.setAttribute("aria-hidden","true");button.append(video);
  const marker=el("span","play-marker","▶");marker.setAttribute("aria-hidden","true");button.append(marker);
 }
 button.addEventListener("click",onOpen);
 const caption=el("figcaption","caption",item.caption||item.title);
 card.append(button,caption);
 const meta=metadata(item);if(meta)card.append(el("p","item-meta",meta));
 return card;
}
function createViewer(){
 const dialog=el("dialog","viewer");dialog.setAttribute("aria-label","Archive viewer");
 const top=el("div","viewer-top"),number=el("span");number.id="viewer-number";
 const close=el("button","icon-button","×");close.type="button";close.setAttribute("aria-label","Close viewer");close.addEventListener("click",()=>dialog.close());
 top.append(number,close);
 const media=el("div","viewer-media");media.id="viewer-media";
 const desc=el("div","viewer-description");desc.id="viewer-description";
 const controls=el("div","viewer-nav");
 const previous=el("button","button","Previous"),next=el("button","button","Next");
 previous.id="viewer-previous";next.id="viewer-next";previous.addEventListener("click",()=>showViewer(currentIndex-1));next.addEventListener("click",()=>showViewer(currentIndex+1));controls.append(previous,next);
 dialog.append(top,media,desc,controls);
 dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
 dialog.addEventListener("close",()=>{media.replaceChildren();document.body.style.overflow="";if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}});
 dialog.addEventListener("keydown",e=>{if(e.target.tagName==="VIDEO")return;if(e.key==="ArrowLeft"&&currentIndex>0){e.preventDefault();showViewer(currentIndex-1);}if(e.key==="ArrowRight"&&currentIndex+1<list.length){e.preventDefault();showViewer(currentIndex+1);}});
 document.body.append(dialog);return dialog;
}
function openViewer(items,index){
 list=items;currentIndex=index;if(!viewer)viewer=createViewer();
 showViewer(index);if(!viewer.open)viewer.showModal();document.body.style.overflow="hidden";
}
function showViewer(index){
 if(index<0||index>=list.length)return;currentIndex=index;const entry=list[index];
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 const media=$("viewer-media"),desc=$("viewer-description");media.replaceChildren();media.classList.remove("media-error");desc.replaceChildren();$("viewer-number").textContent=(index+1)+" / "+list.length;
 $("viewer-previous").disabled=index===0;$("viewer-next").disabled=index===list.length-1;
 const title=entry.caption||entry.title;
 if(entry.type==="photo"){
  if(entry.preview&&entry.preview!==entry.media){
   const thumb=el("img","viewer-preview");thumb.alt="";thumb.setAttribute("aria-hidden","true");media.append(thumb);loadPhoto(thumb,entry.preview,media,{eager:true});
  }
  const img=el("img","viewer-original");img.alt=entry.title;media.append(img);loadPhoto(img,entry.media,media,{eager:true});
 }
 else{
  const video=el("video");readyVideo(video,media);video.src=entry.media;video.controls=true;video.playsInline=true;video.preload="metadata";media.append(video);
  const fallback=el("button","video-fallback button","Load complete clip if streaming fails");fallback.addEventListener("click",async()=>{
   fallback.disabled=true;fallback.textContent="Loading clip…";
   try{const blob=await readRemoteMedia(entry);if(!viewer.open||list[currentIndex]?.id!==entry.id)return;objectUrl=URL.createObjectURL(blob);video.src=objectUrl;video.load();fallback.textContent="Clip loaded";}
   catch(e){fallback.disabled=false;fallback.textContent="Unable to load. Try again.";}
  });desc.append(fallback);
 }
 desc.prepend(el("p","caption",title));const meta=metadata(entry);if(meta)desc.append(el("p","item-meta",meta));
}
function writingCard(item,home=false){
 const url="writing.html?id="+encodeURIComponent(item.id);
 const article=el(home?"a":"article",home?"home-reading reveal":"writing-item reveal");
 if(home)article.href=url;
 const first=el("div");
 const h=el(home?"h3":"h2");
 if(home)h.textContent=item.title;else{const a=el("a","writing-link",item.title);a.href=url;h.append(a);}
 first.append(h,el("p","excerpt",item.caption||String(item.body).slice(0,155)));
 const date=el("div","date",dateLabel(item)||"Suyash Jaiswal");date.append(el("span","reading-time",readingMinutes(item.body)+" min read"));
 if(home){article.append(date,first,el("span","text-link","Read"));}else article.append(first,date);
 return article;
}
function loadGallery(entries,type){
 const all=entries.filter(e=>e.type===type);
 const search=$("search"),filter=$("collection-filter"),target=type==="writing"?$("writings-container"):$("media-list"),empty=$("empty-state");
 const collections=[...new Set(all.map(e=>e.collection).filter(Boolean))].sort();
 for(const c of collections){const opt=el("option","",c);opt.value=c;filter.append(opt);}filter.disabled=!collections.length;
 function render(){
  const q=search.value.toLowerCase().trim(),c=filter.value;
  const shown=all.filter(i=>(!c||i.collection===c)&&(!q||[i.title,i.caption,i.body,i.location,i.collection].join(" ").toLowerCase().includes(q)));
  target.replaceChildren();for(const [i,entry] of shown.entries())target.append(type==="writing"?writingCard(entry):mediaCard(entry,()=>openViewer(shown,i),i<6));
  $("entry-count").textContent=shown.length+" "+(type==="writing"?"reading":type==="video"?"clip":"frame")+(shown.length===1?"":"s");
  empty.hidden=shown.length>0;if(!shown.length)empty.textContent=q||c?"No matching entries.":type==="video"?"No clips have been published yet.":"Nothing here yet.";
  reveal(target);
 }
 search.addEventListener("input",render);filter.addEventListener("change",render);render();
 for(const b of document.querySelectorAll("[data-layout]"))b.addEventListener("click",()=>{
  const mode=b.dataset.layout;target.classList.toggle("large",mode==="list");document.querySelectorAll("[data-layout]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
  try{localStorage.setItem("archive-layout-"+type,mode);}catch{}
 });
 try{const saved=localStorage.getItem("archive-layout-"+type);if(saved==="list")document.querySelector('[data-layout="list"]')?.click();}catch{}
}
function home(entries){
 const photos=entries.filter(e=>e.type==="photo");
 const hero=photos.find(e=>e.featured)||photos.find(e=>e.id==="frame4")||photos[0];
 if(hero){const img=$("hero-image");const source=hero.id==="frame4"&&!hero.size?hero.media:hero.preview||hero.media;if(img.getAttribute("src")!==source){const next=new Image();next.onload=()=>{img.src=source;img.alt=hero.title;};next.src=source;}else img.alt=hero.title;$("hero-credit").textContent=hero.caption||hero.title;}
 else{$("hero-image").hidden=true;$("hero-credit").textContent="";}
 const priority=[...photos.filter(e=>e.featured&&e.id!==hero?.id),...photos.filter(e=>["frame10","frame9","frame8"].includes(e.id)&&e.id!==hero?.id),...photos.filter(e=>e.id!==hero?.id)];
 const selected=[...new Map(priority.map(e=>[e.id,e])).values()].slice(0,3);
 const target=$("home-frames");selected.forEach((e,i)=>target.append(mediaCard(e,()=>openViewer(selected,i),i<2)));
 if(!selected.length)target.append(el("p","archive-status","No frames published yet."));
 const prioritized=type=>entries.filter(e=>e.type===type).sort((a,b)=>Number(b.featured)-Number(a.featured));
 const writings=prioritized("writing").slice(0,3);const readingTarget=$("home-readings");writings.forEach(e=>readingTarget.append(writingCard(e,true)));
 if(!writings.length)readingTarget.append(el("p","archive-status","No writings published yet."));
 const clips=prioritized("video").slice(0,2);
 if(clips.length){const m=$("home-motion");m.hidden=false;const h=el("div","section-header"),title=el("h2","","Motion.");const a=el("a","text-link","View all clips");a.href="motion.html";h.append(title,a);m.append(h,...clips.map((e,i)=>mediaCard(e,()=>openViewer(clips,i))));}
 reveal();
}
function writing(entries){
 const all=entries.filter(e=>e.type==="writing"),id=new URLSearchParams(location.search).get("id"),entry=all.find(e=>String(e.id)===id);
 if(!entry){$("reading-title").textContent="This reading is unavailable.";return;}
 document.title=entry.title+" | ARCHIVES";$("reading-title").textContent=entry.title;$("reading-date").textContent=[dateLabel(entry)||"Suyash Jaiswal",readingMinutes(entry.body)+" min read",entry.collection].filter(Boolean).join(" · ");formatWriting($("reading-content"),entry.body);
 const index=all.findIndex(e=>e.id===entry.id),navigation=$("reading-navigation");
 for(const [relative,label] of [[-1,"Previous reading"],[1,"Next reading"]]){const next=all[index+relative];const link=next?el("a","",label):el("span");if(next){link.href="writing.html?id="+encodeURIComponent(next.id);link.append(el("strong","",next.title));}navigation.append(link);}
 const update=()=>{const total=document.documentElement.scrollHeight-innerHeight;$("reading-progress").style.width=(total>0?Math.min(100,scrollY/total*100):0)+"%";};
 window.addEventListener("scroll",update,{passive:true});update();
}
if(["home","photos","videos","writings","writing"].includes(page)){
 const placeholder=page==="home"?$("home-frames"):page==="photos"?$("media-list"):null;
 if(placeholder){
  placeholder.setAttribute("aria-busy","true");
  for(let i=0;i<(page==="home"?3:6);i++){const dummy=el("figure","photo-entry loading-frame");dummy.setAttribute("aria-hidden","true");dummy.append(el("div","media-button"),el("span","loading-caption"));placeholder.append(dummy);}
 }
 const {entries,offline}=await getPublicEntries();
 if(placeholder){placeholder.replaceChildren();placeholder.removeAttribute("aria-busy");}
 if(offline&&$("archive-status"))$("archive-status").textContent="Showing the original archive; live updates are temporarily unavailable.";
 if(page==="home")home(entries);
 else if(page==="photos"){
  loadGallery(entries,"photo");
  const art=$("motif-photo");
  if(art&&!offline){
   const photos=entries.filter(e=>e.type==="photo"&&e.preview);
   const selected=photos.find(e=>e.featured&&e.id!=="frame4")||photos.find(e=>e.id==="frame7")||photos[0];
   if(selected){art.addEventListener("load",()=>art.classList.add("motif-photo-ready"),{once:true});art.src=selected.preview;}
  }
 }
 else if(page==="videos")loadGallery(entries,"video");
 else if(page==="writings")loadGallery(entries,"writing");
 else writing(entries);
}
