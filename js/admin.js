import {el,api,kinds,dateLabel,formatWriting,readRemoteMedia} from "./archive.js";
const $=id=>document.getElementById(id);
let entries=[],draft=null,file=null,previewUrl=null,filter="all",uploadIds=[],busy=false,previewing=false,dirty=false;
const editor=$("editor"),form=$("entry-form");
const labels={all:"All entries",photo:"Frames",video:"Motion",writing:"Readings",draft:"Drafts",private:"Private",published:"Published",hidden:"Hidden originals"};
const maxPhoto=12*1024*1024,maxVideo=40*1024*1024;
const types={photo:["image/jpeg","image/png","image/webp","image/gif","image/avif"],video:["video/mp4","video/webm","video/quicktime","video/x-m4v"]};
const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const fmt=n=>n>=1024*1024?(n/(1024*1024)).toFixed(1)+" MB":n>=1024?(n/1024).toFixed(1)+" KB":n+" B";
function message(target,text){target.textContent=text;target.hidden=!text;}
function notice(text){message($("studio-notice"),text);}
function error(text){message($("editor-error"),text);}
function filterMatches(e,value){return value==="all"?e.status!=="hidden":value==="hidden"?e.status==="hidden":e.status==="hidden"?false:value==="draft"?e.status==="draft":value==="private"?e.visibility==="private":value==="published"?e.status==="published"&&e.visibility==="public":e.type===value;}
function render(){
 const query=$("studio-search").value.trim().toLowerCase();const shown=entries.filter(e=>filterMatches(e,filter)&&(!query||[e.title,e.caption,e.collection,e.location].join(" ").toLowerCase().includes(query)));
 $("list-title").textContent=labels[filter];$("storage-size").textContent=fmt(entries.reduce((sum,e)=>sum+(e.size||0),0));
 for(const b of $("studio-filters").querySelectorAll("button")){b.classList.toggle("active",filter===b.dataset.filter);b.querySelector("span").textContent=entries.filter(e=>filterMatches(e,b.dataset.filter)).length;}
 const list=$("entry-list");list.replaceChildren();
 if(!shown.length){list.append(el("p","empty-state",query?"No matching entries.":"Nothing in this section yet."));return;}
 for(const item of shown){
  const row=el("button","studio-entry");row.type="button";row.setAttribute("aria-label","Edit "+item.title);
  const thumb=el("span","studio-thumb");if(item.type==="photo"&&item.media){const img=el("img");const source=item.preview||item.media;img.src=source.startsWith("/")?source:"../"+source;img.alt="";img.loading="lazy";thumb.append(img);}else thumb.textContent=item.type==="video"?"▷":"Aa";
  const title=el("span","studio-entry-title");title.append(el("strong","",item.title),el("small","",[kinds[item.type],item.collection,dateLabel(item),item.legacy?"Original":""].filter(Boolean).join(" · ")));
  const state=item.status==="hidden"?"Hidden":item.status==="draft"?"Draft":item.visibility==="private"?"Private":"Published";
  row.append(thumb,title,el("span","entry-status "+state.toLowerCase(),state),el("span","entry-edit","Edit"));row.addEventListener("click",()=>openEditor(item));list.append(row);
 }
}
async function load(){
 const data=await api("studio");entries=data.entries;render();
}
async function session(){
 try{
  const s=await api("session");$("loading").hidden=true;
  $("workspace").hidden=!s.authenticated;$("logout").hidden=!s.authenticated;$("login").hidden=s.authenticated;
  if(!s.configured){$("login-help").textContent="Studio needs one-time Netlify setup. Configure ARCHIVES_ADMIN_PASSWORD and ARCHIVES_SESSION_SECRET in the project's environment variables, then redeploy.";for(const item of $("login-form").elements)item.disabled=true;}
  if(s.authenticated)await load();
 }catch(e){$("loading").hidden=true;$("login").hidden=false;message($("login-error"),e.message);}
}
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;message($("login-error"),"");
 try{await api("login",{method:"POST",body:{password:$("password").value}});$("password").value="";await session();}
 catch(err){message($("login-error"),err.message);}finally{button.disabled=false;}
});
$("logout").addEventListener("click",async()=>{
 try{await api("logout",{method:"POST"});location.reload();}catch(e){notice(e.message);}
});
$("studio-filters").addEventListener("click",e=>{const b=e.target.closest("button");if(b){filter=b.dataset.filter;render();}});
$("studio-search").addEventListener("input",render);
$("new-entry").addEventListener("click",()=>openEditor(null,"photo"));
document.querySelectorAll("[data-new]").forEach(b=>b.addEventListener("click",()=>openEditor(null,b.dataset.new)));
function setFile(next){
 if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
 file=next||null;if(file){previewUrl=URL.createObjectURL(file);dirty=true;}
 renderMedia();
}
function renderMedia(){
 const type=$("entry-type").value,writing=type==="writing";
 $("media-field").hidden=writing;$("writing-field").hidden=!writing;$("caption-label").textContent=writing?"Excerpt (optional)":"Caption (optional)";
 $("editor-title").textContent=writing?"Writing.":type==="photo"?"Photograph.":"Video clip.";
 $("entry-file").accept=writing?"":types[type].join(",");
 $("file-help").textContent=type==="photo"?"JPG, PNG, WebP, GIF, AVIF · max 12 MB":"MP4, WebM, MOV · max 40 MB (MP4 recommended)";
 const source=previewUrl||((draft?.type===type&&draft?.media)?draft.legacyMedia&&!draft.size?"../"+draft.legacyMedia:draft.media:"");
 const box=$("file-preview");box.replaceChildren();box.hidden=!source||writing;$("file-meta").hidden=!source||writing;
 if(source&&!writing){
  const node=el(type==="photo"?"img":"video");node.src=source;if(type==="video"){node.controls=true;node.playsInline=true;node.preload="metadata";}else node.alt="Media preview";box.append(node);
  $("file-meta").textContent=file?file.name+" · "+fmt(file.size):"Current file"+(draft?.size?" · "+fmt(draft.size):"");
 }
 $("drop-zone").querySelector("strong").textContent=source?"Choose a replacement file":"Choose a file or drop it here";
}
function openEditor(item,type="photo"){
 draft=item?{...item}:{id:crypto.randomUUID(),type,title:"",caption:"",body:"",date:localDate(),location:"",collection:"",visibility:"private",status:"draft",featured:false,legacy:false};
 file=null;uploadIds=[];previewing=false;dirty=false;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
 $("entry-file").value="";
 $("editor-subtitle").textContent=item?"Edit entry":"New entry";
 for(const key of ["type","title","caption","body","date","location","collection","visibility"]){$("entry-"+key).value=draft[key]||"";}
 $("entry-featured").checked=!!draft.featured;
 $("entry-type").disabled=!!draft.legacy;$("entry-visibility").disabled=!!draft.legacy;
 $("visibility-help").textContent=draft.legacy?"This original was already published in the public repository. You can hide or restore it, but the original asset remains publicly accessible.":"Only published public entries appear on the website. Private and draft files are owner-only. Public media retains its original file metadata.";
 $("delete-section").hidden=!item;
 $("download-section").hidden=!item;$("download-entry").textContent=draft.type==="writing"?"Download text":"Download original";$("download-status").textContent="";
 $("delete-entry").textContent=draft.legacy?"Hide original":"Delete entry";$("delete-explainer").textContent=draft.legacy?"Hides this original from the live archive. You can restore it from Hidden originals.":"Deletes this entry and its uploaded media permanently.";
 $("entry-body").hidden=false;$("writing-preview").hidden=true;$("preview-writing").textContent="Preview";
 $("collection-options").replaceChildren(...[...new Set(entries.map(e=>e.collection).filter(Boolean))].map(name=>{const option=el("option");option.value=name;return option;}));
 $("upload-progress").hidden=true;error("");updateCount();renderMedia();updatePublish();editor.showModal();$("entry-title").focus();document.body.style.overflow="hidden";
}
function updateCount(){const text=$("entry-body").value.trim();$("word-count").textContent=(text?text.split(/\s+/).length:0)+" words";}
function updatePublish(){$("publish-entry").textContent=$("entry-visibility").value==="public"?"Publish entry":"Save privately";}
function chooseFile(next){
 if(!next)return;const type=$("entry-type").value,mime=next.type;
 if(!types[type]?.includes(mime)){error("Choose a supported "+(type==="photo"?"image":"video")+" format.");return;}
 if(next.size>(type==="photo"?maxPhoto:maxVideo)){error("Maximum "+(type==="photo"?12:40)+" MB per file.");return;}
 if(!next.size){error("This file is empty.");return;}
 error("");if(!$("entry-title").value)$("entry-title").value=next.name.replace(/\.[^.]+$/,"");
 setFile(next);
}
$("drop-zone").addEventListener("click",()=>$("entry-file").click());
$("drop-zone").addEventListener("dragover",e=>{e.preventDefault();$("drop-zone").classList.add("drag");});
$("drop-zone").addEventListener("dragleave",()=>$("drop-zone").classList.remove("drag"));
$("drop-zone").addEventListener("drop",e=>{e.preventDefault();$("drop-zone").classList.remove("drag");chooseFile(e.dataTransfer.files[0]);});
$("entry-file").addEventListener("change",()=>chooseFile($("entry-file").files[0]));
$("entry-type").addEventListener("change",()=>{dirty=true;file=null;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}$("entry-file").value="";renderMedia();});
$("entry-visibility").addEventListener("change",updatePublish);
form.addEventListener("input",()=>dirty=true);$("entry-body").addEventListener("input",updateCount);
document.querySelectorAll("[data-format]").forEach(b=>b.addEventListener("click",()=>{
 const input=$("entry-body");if(previewing)return;const formats={bold:["**","**"],italic:["*","*"],heading:["\n\n## ",""],quote:["\n\n> ",""]};const [a,z]=formats[b.dataset.format];const [start,end]=[input.selectionStart,input.selectionEnd];input.setRangeText(a+input.value.slice(start,end)+z,start,end,"select");dirty=true;input.focus();input.setSelectionRange(start+a.length,end+a.length);updateCount();
}));
$("preview-writing").addEventListener("click",()=>{previewing=!previewing;$("entry-body").hidden=previewing;$("writing-preview").hidden=!previewing;$("preview-writing").textContent=previewing?"Edit":"Preview";if(previewing)formatWriting($("writing-preview"),$("entry-body").value);});
function closeEditor(){if(busy)return;if(dirty&&!confirm("Discard unsaved changes?"))return;editor.close();}
$("close-editor").addEventListener("click",closeEditor);
editor.addEventListener("cancel",e=>{e.preventDefault();closeEditor();});
editor.addEventListener("close",()=>{document.body.style.overflow="";$("file-preview").replaceChildren();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}file=null;draft=null;});
function collect(status){
 return {id:draft.id,type:$("entry-type").value,title:$("entry-title").value.trim(),caption:$("entry-caption").value,body:$("entry-body").value,date:$("entry-date").value,location:$("entry-location").value,collection:$("entry-collection").value,visibility:$("entry-visibility").value,status,featured:$("entry-featured").checked};
}
function setBusy(value){
 busy=value;for(const control of form.querySelectorAll("button,input,textarea,select"))control.disabled=value;
 if(!value&&draft?.legacy){$("entry-type").disabled=true;$("entry-visibility").disabled=true;}
 $("editor").classList.toggle("busy",value);
}
async function makePhotoPreview(selectedFile){
 const url=URL.createObjectURL(selectedFile);
 try{
  const source=new Image();source.src=url;await source.decode();
  const scale=Math.min(1,1200/Math.max(source.naturalWidth,source.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(source.naturalWidth*scale));canvas.height=Math.max(1,Math.round(source.naturalHeight*scale));
  const context=canvas.getContext("2d");if(!context)return null;
  context.drawImage(source,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",.78));
  if(blob?.type==="image/webp"&&blob.size>0&&blob.size<=1024*1024&&blob.size<selectedFile.size)return blob;
  return null;
 }catch{return null;}finally{URL.revokeObjectURL(url);}
}
async function upload(data,selectedFile,label="original"){
 const begin=await api("beginUpload",{method:"POST",body:{entryId:data.id,kind:data.type,mime:selectedFile.type,size:selectedFile.size}});
 uploadIds.push(begin.id);$("upload-progress").hidden=false;$("upload-bar").value=0;
 for(let i=0;i<begin.parts;i++){
  $("upload-label").textContent="Uploading "+label+" · "+(i+1)+" of "+begin.parts+"…";
  const part=selectedFile.slice(i*begin.chunkSize,(i+1)*begin.chunkSize);
  await api("chunk",{method:"POST",params:{upload:begin.id,index:String(i)},body:part,raw:true});
  $("upload-bar").value=Math.round((i+1)/begin.parts*100);
 }
 await api("finishUpload",{method:"POST",body:{id:begin.id}});$("upload-label").textContent="File uploaded. Saving entry…";return begin.id;
}
async function save(status){
 if(busy||!draft)return;
 const data=collect(status);
 if(!data.title){error("Please add a title.");$("entry-title").focus();return;}
 if(data.type==="writing"&&!data.body.trim()){error("Write something before saving.");return;}
 if(data.type!=="writing"&&!file&&(!draft.media||draft.type!==data.type)){error("Choose a media file.");return;}
 setBusy(true);error("");$("upload-progress").hidden=true;
 try{
  if(file&&data.type!=="writing"){
   data.uploadId=await upload(data,file);
   if(data.type==="photo"){
    $("upload-label").textContent="Preparing fast gallery preview…";
    const preview=await makePhotoPreview(file);
    if(preview)data.previewId=await upload(data,preview,"gallery preview");
   }
  }
  const result=await api("save",{method:"POST",body:data});uploadIds=[];
  entries=[result.entry,...entries.filter(e=>e.id!==result.entry.id)];
  dirty=false;editor.close();
  notice(status==="draft"?"Draft saved.":data.visibility==="private"?"Saved privately.":"Published to the archive.");
  await load().catch(()=>render());
 }catch(e){error(e.message);await Promise.allSettled(uploadIds.map(id=>api("cancelUpload",{method:"POST",body:{id}})));uploadIds=[];}
 finally{setBusy(false);$("upload-progress").hidden=true;}
}
form.addEventListener("submit",e=>{e.preventDefault();save("published");});
$("save-draft").addEventListener("click",()=>save("draft"));
$("download-entry").addEventListener("click",async()=>{
 if(!draft||busy)return;const item={...draft};const button=$("download-entry");button.disabled=true;$("download-status").textContent="Preparing download…";
 try{
  let blob;if(item.type==="writing")blob=new Blob([item.title+"\n\n"+item.body],{type:"text/plain;charset=utf-8"});
  else if(item.legacyMedia&&!item.size){const r=await fetch("../"+item.legacyMedia);if(!r.ok)throw Error("Original file not found.");blob=await r.blob();}
  else blob=await readRemoteMedia(item);
  const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov","video/x-m4v":"m4v"})[blob.type]||(item.type==="writing"?"txt":item.type==="video"?"mp4":"jpg");
  const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=(item.title.replace(/[^a-z0-9 _-]/gi,"").trim().slice(0,70)||"archive-entry")+"."+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);$("download-status").textContent="Download prepared.";
 }catch(e){$("download-status").textContent=e.message;}
 finally{button.disabled=false;}
});
$("delete-entry").addEventListener("click",async()=>{
 if(!draft||busy)return;
 if(!confirm(draft.legacy?"Hide this original from the archive?":"Permanently delete this entry and its uploaded media?"))return;
 setBusy(true);error("");
 try{
  await api("delete",{method:"POST",body:{id:draft.id}});const hidden=draft.legacy;dirty=false;editor.close();notice(hidden?"Original hidden. Restore it from Hidden originals.":"Entry deleted.");await load();
 }catch(e){error(e.message);}finally{setBusy(false);}
});
session();
