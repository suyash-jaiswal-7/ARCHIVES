// Shared client-side helpers. All mutations and private-media authorization are server-side.
export const API="/.netlify/functions/archive";
export function apiUrl(action,params={}){return API+"?"+new URLSearchParams({action,...params});}
export const kinds={photo:"Frames",video:"Motion",writing:"Readings"};
export const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
export function dateLabel(entry){if(!entry.date)return entry.author||"";const date=new Date(entry.date+"T12:00:00");return Number.isNaN(+date)?entry.date:date.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});}
export function readingMinutes(body){return Math.max(1,Math.ceil(String(body||"").trim().split(/\s+/).length/220));}
export function metadata(entry){return [entry.date?dateLabel(entry):entry.author,entry.location,entry.collection].filter(Boolean).join(" · ");}
export async function api(action, {method="GET",params={},body,raw=false}={}){
 const response=await fetch(apiUrl(action,params),{method,credentials:"same-origin",headers:method==="GET"?{}:{"Content-Type":raw?"application/octet-stream":"application/json"},body:method==="GET"?undefined:raw?body:JSON.stringify(body??{}),cache:"no-store"});
 const data=await response.json().catch(()=>({error:"The archive service is temporarily unavailable."}));
 if(!response.ok){const error=new Error(data.error||"Something went wrong.");error.status=response.status;throw error;}
 return data;
}
export async function getPublicEntries(){
 try{return {entries:(await api("public")).entries,offline:false};}
 catch{
  try{const r=await fetch("data/legacy.json");if(!r.ok)throw Error();return {entries:(await r.json()).map(e=>({...e,media:e.legacyMedia,preview:e.type==="photo"&&e.legacyMedia?"assets/previews/"+e.id+".webp":null})),offline:true};}
  catch{return {entries:[],offline:true};}
 }
}
export function formatWriting(element,body){
 element.replaceChildren();
 // Tiny text-only formatting renderer. Existing writings stay verbatim; no user HTML executes.
 for(const block of String(body||"").trim().split(/\n\s*\n/)){
  if(!block.trim())continue;
  const heading=block.match(/^(#{1,3})\s+(.*)$/s);
  if(heading){element.append(el(heading[1].length===1?"h2":"h3","",heading[2]));continue;}
  if(block.startsWith("> ")){element.append(el("blockquote","",block.slice(2)));continue;}
  const p=el("p");
  for(const part of block.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)){
   if(part.startsWith("**")&&part.endsWith("**"))p.append(el("strong","",part.slice(2,-2)));
   else if(part.startsWith("*")&&part.endsWith("*"))p.append(el("em","",part.slice(1,-1)));
   else p.append(document.createTextNode(part));
  }
  element.append(p);
 }
}
export async function readRemoteMedia(entry){
 // Explicit ranged download for large video fallback; no public URL for private storage.
 if(entry.legacyMedia&&!entry.size)return (await fetch(entry.media)).blob();
 const parts=[];let received=0;
 const total=entry.size||0; if(!total)throw Error("This file is unavailable.");
 while(received<total){
  const end=Math.min(total-1,received+3*1024*1024-1);
  const res=await fetch(entry.media,{headers:{Range:"bytes="+received+"-"+end},credentials:"same-origin",cache:"no-store"});
  if(!res.ok)throw Error("Unable to retrieve this file.");
  const part=await res.blob();if(!part.size)throw Error("Incomplete media.");
  if(res.status===200){if(part.size!==total)throw Error("Incomplete media.");return part;}
  parts.push(part);received+=part.size;
 }
 if(received!==total)throw Error("Incomplete media.");
 return new Blob(parts,{type:entry.mediaType||"application/octet-stream"});
}
