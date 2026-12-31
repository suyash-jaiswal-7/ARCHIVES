import {createHash,createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import legacy from "../../data/legacy.json" with {type:"json"};

const CHUNK=3*1024*1024;
const MAX_PHOTO=12*1024*1024,MAX_VIDEO=40*1024*1024,MAX_FULL_RESPONSE=18*1024*1024,MAX_RANGE=12*1024*1024;
const MIME={photo:new Set(["image/jpeg","image/png","image/webp","image/gif","image/avif"]),video:new Set(["video/mp4","video/webm","video/quicktime","video/x-m4v"])};
const initial=new Map(legacy.map(row=>[row.id,row]));
const uid=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const validId=id=>uid(id)||initial.has(id);
const HOUR=60*60*1000,SESSION_TTL=7*24*HOUR;
const cookieName="archives_session";
const noStore={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...noStore,...extra}});
const fail=(message,status=400)=>json({error:message},status);
const publicRow=row=>row?.status==="published"&&row.visibility==="public";
const hash=s=>createHash("sha256").update(s).digest();
const secretEqual=(a,b)=>timingSafeEqual(hash(String(a)),hash(String(b)));
const signature=(secret,value)=>createHmac("sha256",secret).update(value).digest("base64url");
const authConfigured=env=>typeof env.ARCHIVES_ADMIN_PASSWORD==="string"&&env.ARCHIVES_ADMIN_PASSWORD.length>=16&&typeof env.ARCHIVES_SESSION_SECRET==="string"&&env.ARCHIVES_SESSION_SECRET.length>=32&&env.ARCHIVES_SESSION_SECRET!==env.ARCHIVES_ADMIN_PASSWORD;
function session(req,env){
 if(!authConfigured(env))return false;
 const raw=req.headers.get("cookie")?.split(/;\s*/).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1);
 if(!raw||raw.length>300)return false;
 const [expires,nonce,token,extra]=raw.split(".");
 if(extra||!/^\d+$/.test(expires)||!uid(nonce)||!token||Number(expires)<Date.now()||Number(expires)>Date.now()+SESSION_TTL+HOUR)return false;
 const expected=signature(env.ARCHIVES_SESSION_SECRET,expires+"."+nonce+"."+hash(env.ARCHIVES_ADMIN_PASSWORD).toString("hex"));
 return secretEqual(token,expected);
}
function createCookie(req,env){
 const prefix=(Date.now()+SESSION_TTL)+"."+randomUUID();
 const token=signature(env.ARCHIVES_SESSION_SECRET,prefix+"."+hash(env.ARCHIVES_ADMIN_PASSWORD).toString("hex"));
 return cookieName+"="+prefix+"."+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+Math.floor(SESSION_TTL/1000)+(new URL(req.url).protocol==="https:"?"; Secure":"");
}
function isSameOrigin(req){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 return site!=="cross-site"&&origin===new URL(req.url).origin;
}
function parseRange(value,size){
 if(!value)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value.trim());
 if(!m||(!m[1]&&!m[2]))return false;
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size)return false;
 return {start,end:Math.min(end,start+MAX_RANGE-1)};
}
function allowedSignature(type,bytes){
 const b=Buffer.from(bytes),ascii=(start,end)=>b.subarray(start,end).toString("ascii");
 if(type==="image/jpeg")return b[0]===255&&b[1]===216&&b[2]===255;
 if(type==="image/png")return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(type==="image/gif")return ascii(0,6)==="GIF87a"||ascii(0,6)==="GIF89a";
 if(type==="image/webp")return ascii(0,4)==="RIFF"&&ascii(8,12)==="WEBP";
 if(type==="image/avif")return ascii(4,8)==="ftyp"&&/avif|avis/.test(ascii(8,40));
 if(type==="video/webm")return b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
 if(["video/mp4","video/quicktime","video/x-m4v"].includes(type))return ["ftyp","moov","mdat","wide","free"].includes(ascii(4,8));
 return false;
}
function exposed(row,admin=false){
 const {mediaId,previewId,legacyMedia,deleted,updatedAt,order,...safe}=row;
 const preview=previewId?"/.netlify/functions/archive?action=media&variant=preview&id="+encodeURIComponent(row.id)+"&v="+encodeURIComponent(previewId):row.type==="photo"&&!mediaId&&legacyMedia?"assets/previews/"+row.id+".webp":null;
 return {...safe,legacyMedia:legacyMedia||null,media:mediaId?"/.netlify/functions/archive?action=media&id="+encodeURIComponent(row.id)+"&v="+encodeURIComponent(mediaId):legacyMedia||null,preview,size:row.size||0,mediaType:row.mediaType||null,updatedAt:admin?(updatedAt||""):undefined};
}
async function boundedJSON(req,max=160000){
 const length=Number(req.headers.get("content-length")||0);
 if(length>max)throw Object.assign(Error("Request is too large."),{status:413});
 const text=await req.text();
 if(Buffer.byteLength(text)>max)throw Object.assign(Error("Request is too large."),{status:413});
 try{return JSON.parse(text);}catch{throw Object.assign(Error("Invalid JSON."),{status:400});}
}
const field=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const dateValid=date=>!date||(/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date);
function orderRows(rows){
 return rows.sort((a,b)=>{
  if(a.legacy!==b.legacy)return a.legacy?1:-1;
  if(a.legacy&&b.legacy)return (a.order??0)-(b.order??0);
  return (b.date||b.createdAt||"").localeCompare(a.date||a.createdAt||"")||(b.createdAt||"").localeCompare(a.createdAt||"");
 });
}
export function createHandler({store,env=process.env,clientIp="unknown"}){
 const getJSON=key=>store.get(key,{type:"json",consistency:"strong"});
 const getEntry=async id=>validId(id)?(await getJSON("entry/"+id))||initial.get(id)||null:null;
 const uploadKey=id=>"upload/"+id;
 const chunkKey=(id,n)=>"media/"+id+"/"+n;
 const readChunk=(id,n)=>store.get(chunkKey(id,n),{type:"arrayBuffer",consistency:"strong"});
 async function removeUpload(id){
  if(!uid(id))return;
  const manifest=await getJSON(uploadKey(id));if(!manifest)return;
  // Never delete content currently referenced by a saved entry.
  const current=await getEntry(manifest.entryId);if(current?.mediaId===id||current?.previewId===id)return;
  await Promise.allSettled(Array.from({length:manifest.parts},(_,i)=>store.delete(chunkKey(id,i))));
  await store.delete(uploadKey(id));
 }
 async function allEntries(){
  const result=await store.list({prefix:"entry/"});
  const rows=new Map(initial);
  const records=await Promise.all(result.blobs.map(x=>getJSON(x.key)));
  for(const row of records)if(row?.id)rows.set(row.id,row);
  return orderRows([...rows.values()]);
 }
 async function mediaResponse(req,params,owner){
  const id=params.get("id"),row=await getEntry(id);
  const selected=params.get("variant")==="preview"?row?.previewId:row?.mediaId;
  if(params.get("v")&&params.get("v")!==selected)return fail("Media not found.",404);
  if(!row||!selected||(!publicRow(row)&&!owner)||row.status==="hidden")return fail("Media not found.",404);
  const m=await getJSON(uploadKey(selected));
  if(!m?.complete||!MIME[m.kind]?.has(m.mime))return fail("Media not found.",404);
  const range=parseRange(req.headers.get("range"),m.size);
  let headers=new Headers({...noStore,"Content-Type":m.mime,"Accept-Ranges":"bytes","Content-Disposition":"inline","Content-Security-Policy":"default-src 'none'"});
  if(range===false){headers.set("Content-Range","bytes */"+m.size);return new Response(null,{status:416,headers});}
  if(req.method==="HEAD"){headers.set("Content-Length",String(m.size));return new Response(null,{status:200,headers});}
  if(!range&&m.size>MAX_FULL_RESPONSE){headers.set("Content-Range","bytes */"+m.size);return new Response("Request media using byte ranges.",{status:416,headers});}
  const start=range?.start??0,end=range?.end??m.size-1;
  if(range)headers.set("Content-Range","bytes "+start+"-"+end+"/"+m.size);
  headers.set("Content-Length",String(end-start+1));
  let index=Math.floor(start/CHUNK);
  const last=Math.floor(end/CHUNK);
  const stream=new ReadableStream({
   async pull(controller){
    if(index>last){controller.close();return;}
    const part=await readChunk(m.id,index);
    if(!part){controller.error(Error("Incomplete media."));return;}
    const offset=index*CHUNK;
    const bytes=new Uint8Array(part);const from=Math.max(0,start-offset),to=Math.min(bytes.length,end-offset+1);
    if(to<=from){controller.error(Error("Invalid media chunk."));return;}
    controller.enqueue(bytes.slice(from,to));index++;
   }
  });
  return new Response(stream,{status:range?206:200,headers});
 }
 return async function handle(req){
  try{
   const url=new URL(req.url),params=url.searchParams,action=params.get("action")||"public",owner=session(req,env);
   if(req.method==="GET"||req.method==="HEAD"){
    if(action==="public"&&req.method==="GET")return json({entries:(await allEntries()).filter(publicRow).map(r=>exposed(r))});
    if(action==="session"&&req.method==="GET")return json({authenticated:owner,configured:authConfigured(env)});
    if(action==="media")return mediaResponse(req,params,owner);
    if(action==="studio"&&req.method==="GET"){if(!owner)return fail("Sign in to Studio.",401);return json({entries:(await allEntries()).map(r=>exposed(r,true))});}
    return fail("Not found.",404);
   }
   if(req.method!=="POST")return fail("Method not allowed.",405);
   if(!isSameOrigin(req))return fail("Cross-origin requests are not allowed.",403);
   if(action==="login"){
    if(!authConfigured(env))return fail("Studio setup is incomplete. Configure the two Netlify environment variables.",503);
    const body=await boundedJSON(req,4000);
    const key="rate/"+signature(env.ARCHIVES_SESSION_SECRET,String(clientIp));
    const now=Date.now();let rate=await getJSON(key);
    if(!rate||now-rate.started>15*60*1000)rate={started:now,count:0};
    if(rate.count>=7)return fail("Too many sign-in attempts. Try again in 15 minutes.",429);
    if(typeof body.password!=="string"||!secretEqual(body.password,env.ARCHIVES_ADMIN_PASSWORD)){
     await store.setJSON(key,{...rate,count:rate.count+1});return fail("Incorrect password.",401);
    }
    await store.delete(key).catch(()=>{});
    return json({authenticated:true},200,{"Set-Cookie":createCookie(req,env)});
   }
   if(action==="logout")return json({authenticated:false},200,{"Set-Cookie":cookieName+"=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"+(url.protocol==="https:"?"; Secure":"")});
   if(!owner)return fail("Sign in to Studio.",401);
   if(action==="beginUpload"){
    const b=await boundedJSON(req,4000),{entryId,kind,mime,size}=b;
    const old=await getEntry(entryId);
    if(!uid(entryId)&&!old)return fail("Invalid entry ID.");
    if(!MIME[kind]?.has(mime)||!Number.isSafeInteger(size)||size<1||size>(kind==="photo"?MAX_PHOTO:MAX_VIDEO))return fail("Unsupported format or file too large.");
    const id=randomUUID(),parts=Math.ceil(size/CHUNK);
    await store.setJSON(uploadKey(id),{id,entryId,kind,mime,size,parts,received:[],complete:false,createdAt:Date.now()});
    return json({id,parts,chunkSize:CHUNK},201);
   }
   if(action==="chunk"){
    const id=params.get("upload"),index=Number(params.get("index")),m=uid(id)?await getJSON(uploadKey(id)):null;
    if(!m||m.complete||Date.now()-m.createdAt>24*HOUR||!Number.isSafeInteger(index)||index<0||index>=m.parts)return fail("Upload session is invalid.",404);
    const expected=Math.min(CHUNK,m.size-index*CHUNK),declared=Number(req.headers.get("content-length")||0);
    if(declared>expected)return fail("Chunk too large.",413);
    const data=await req.arrayBuffer();
    if(data.byteLength!==expected)return fail("Invalid chunk length.");
    if(index===0&&!allowedSignature(m.mime,data))return fail("The file contents do not match the selected format.",415);
    await store.set(chunkKey(id,index),data);
    await store.setJSON(uploadKey(id),{...m,received:[...new Set([...m.received,index])]});
    return json({ok:true,received:m.received.length+(m.received.includes(index)?0:1)});
   }
   if(action==="finishUpload"){
    const {id}=await boundedJSON(req,4000),m=uid(id)?await getJSON(uploadKey(id)):null;
    if(!m||Date.now()-m.createdAt>24*HOUR||m.received.length!==m.parts)return fail("Upload is incomplete.");
    await store.setJSON(uploadKey(id),{...m,complete:true});return json({id});
   }
   if(action==="cancelUpload"){
    const {id}=await boundedJSON(req,4000);await removeUpload(id);return json({ok:true});
   }
   if(action==="save"){
    const b=await boundedJSON(req),id=b.id;
    if(!validId(id))return fail("Invalid entry ID.");
    const old=await getEntry(id),isLegacy=!!old?.legacy;
    const type=field(b.type,10),title=field(b.title,180),caption=field(b.caption,3000),body=field(b.body,60000),date=field(b.date,10),visibility=field(b.visibility,10),status=field(b.status,10);
    if(!["photo","video","writing"].includes(type)||!title||!dateValid(date)||!["private","public"].includes(visibility)||!["draft","published"].includes(status))return fail("Provide a valid title, type, date, status and visibility.");
    if(isLegacy&&(visibility!=="public"||type!==old.type))return fail("Original repository entries remain public assets. You can hide them from the gallery but cannot make their original files private.");
    if(type==="writing"&&!body)return fail("Writing is empty.");
    const row={id,type,title,caption,body:type==="writing"?body:"",date,author:old?.author||"Suyash Jaiswal",collection:field(b.collection,100),location:field(b.location,180),visibility,status,featured:!!b.featured,legacy:isLegacy,legacyMedia:old?.legacyMedia||null,order:old?.order??0,createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),mediaId:null,previewId:null,mediaType:null,size:0};
    if(type!=="writing"){
     if(b.uploadId){
      const m=uid(b.uploadId)?await getJSON(uploadKey(b.uploadId)):null;
      if(!m?.complete||m.entryId!==id||m.kind!==type)return fail("Upload is incomplete or does not belong to this entry.");
      row.mediaId=m.id;row.mediaType=m.mime;row.size=m.size;
      if(b.previewId){
       const p=uid(b.previewId)?await getJSON(uploadKey(b.previewId)):null;
       if(type!=="photo"||!p?.complete||p.entryId!==id||p.id===m.id||p.kind!=="photo"||!["image/webp","image/jpeg"].includes(p.mime)||p.size>1024*1024)return fail("Invalid photo preview.");
       row.previewId=p.id;
      }
     }else if(old?.type===type){
      row.mediaId=old.mediaId||null;row.previewId=old.previewId||null;row.mediaType=old.mediaType||null;row.size=old.size||0;
     }
     if(!row.mediaId&&!row.legacyMedia)return fail("Please upload a media file.");
    }
    if(type==="writing"&&row.mediaId)return fail("Writing cannot contain standalone media.");
    await store.setJSON("entry/"+id,row);
    if(old?.mediaId&&old.mediaId!==row.mediaId)await removeUpload(old.mediaId).catch(()=>{});
    if(old?.previewId&&old.previewId!==row.previewId)await removeUpload(old.previewId).catch(()=>{});
    return json({entry:exposed(row,true)});
   }
   if(action==="delete"){
    const {id}=await boundedJSON(req,4000),old=await getEntry(id);if(!old)return fail("Entry not found.",404);
    if(old.legacy){
     // Keep a tombstone so the original does not reappear in the live list.
     await store.setJSON("entry/"+id,{...old,status:"hidden",featured:false,mediaId:null,previewId:null,mediaType:null,size:0,updatedAt:new Date().toISOString()});
    }else await store.delete("entry/"+id);
    if(old.mediaId)await removeUpload(old.mediaId).catch(()=>{});
    if(old.previewId)await removeUpload(old.previewId).catch(()=>{});
    return json({ok:true,hidden:!!old.legacy});
   }
   return fail("Not found.",404);
  }catch(error){
   console.error("Archives request failed:",error?.message||"Unknown error");
   return fail(error?.status?error.message:"The archive service is temporarily unavailable.",error?.status||503);
  }
 };
}
export {CHUNK,MAX_PHOTO,MAX_VIDEO,parseRange};
