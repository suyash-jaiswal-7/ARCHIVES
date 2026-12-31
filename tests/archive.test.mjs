import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createHandler,CHUNK,parseRange} from "../netlify/lib/archive-core.mjs";
import {MemoryStore} from "./memory-store.mjs";
import legacy from "../data/legacy.json" with {type:"json"};

const origin="https://archive.example";
const password="Test-only password, never deploy";
const env={ARCHIVES_ADMIN_PASSWORD:password,ARCHIVES_SESSION_SECRET:"test-only-long-session-signing-secret-123456789"};
function fixture(config=env){
 const store=new MemoryStore();
 const handler=createHandler({store,env:config,clientIp:"127.0.0.1"});
 let cookie="";
 const call=(action,{body,method="GET",params={},auth=false,range,from=origin,raw}={})=>{
  const headers={};if(auth&&cookie)headers.cookie=cookie;if(method!=="GET"&&method!=="HEAD")headers.origin=from;if(range)headers.range=range;
  if(method==="POST")headers["content-type"]=raw?"application/octet-stream":"application/json";
  return handler(new Request(origin+"/.netlify/functions/archive?"+new URLSearchParams({action,...params}),{method,headers,body:method==="POST"?(raw?body:JSON.stringify(body??{})):undefined}));
 };
 const login=async()=>{const result=await call("login",{method:"POST",body:{password}});assert.equal(result.status,200);const setCookie=result.headers.get("set-cookie");assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/Secure/);assert.match(setCookie,/SameSite=Strict/);cookie=setCookie.split(";")[0];};
 const post=(action,body,extra={})=>call(action,{method:"POST",body,auth:true,...extra});
 return {store,call,post,login};
}
const base={title:"A new reading",type:"writing",body:"**A thought**\n\nKeep it.",caption:"",date:"2026-12-31",location:"",collection:"Personal",visibility:"private",status:"draft",featured:false};
test("all 14 original photos and three writings survive migration",async()=>{
 assert.equal(legacy.filter(e=>e.type==="photo").length,14);assert.equal(legacy.filter(e=>e.type==="writing").length,3);
 const f=fixture();const r=await f.call("public");const {entries}=await r.json();assert.equal(entries.length,17);assert.equal(entries.find(e=>e.id==="frame4").media,"assets/images/frame4.jpg");assert.equal(entries.find(e=>e.id==="1").title,"Ek Baar Aur…");
});
test("studio is disabled before secrets are installed",async()=>{
 const f=fixture({});assert.deepEqual(await (await f.call("session")).json(),{configured:false,authenticated:false});assert.equal((await f.call("login",{method:"POST",body:{password}})).status,503);
});
test("sign-in, CSRF, unauthenticated access and failed-login rate limiting",async()=>{
 const f=fixture();assert.equal((await f.call("studio")).status,401);
 assert.equal((await f.call("save",{method:"POST",body:{...base,id:randomUUID()}})).status,401);
 assert.equal((await f.call("login",{method:"POST",body:{password},from:"https://other.example"})).status,403);
 for(let i=0;i<7;i++)assert.equal((await f.call("login",{method:"POST",body:{password:"bad"}})).status,401);
 assert.equal((await f.call("login",{method:"POST",body:{password}})).status,429);
 const f2=fixture();await f2.login();assert.equal((await f2.call("studio",{auth:true})).status,200);
 assert.equal((await f2.post("save",{...base,id:randomUUID()},{from:"https://other.example"})).status,403);
});
test("private and draft writings never appear publicly until explicitly published",async()=>{
 const f=fixture();await f.login();const id=randomUUID();
 assert.equal((await f.post("save",{...base,id})).status,200);
 assert.equal((await (await f.call("public")).json()).entries.some(e=>e.id===id),false);
 assert.equal((await (await f.call("studio",{auth:true})).json()).entries.some(e=>e.id===id),true);
 assert.equal((await f.post("save",{...base,id,visibility:"public",status:"published"})).status,200);
 assert.equal((await (await f.call("public")).json()).entries.some(e=>e.id===id),true);
 assert.equal((await f.post("save",{...base,id,visibility:"private",status:"published"})).status,200);
 assert.equal((await (await f.call("public")).json()).entries.some(e=>e.id===id),false);
 assert.equal((await f.post("delete",{id})).status,200);
 assert.equal((await (await f.call("studio",{auth:true})).json()).entries.some(e=>e.id===id),false);
});
test("original entries can be hidden and restored without deleting historical assets",async()=>{
 const f=fixture();await f.login();
 assert.equal((await f.post("save",{...legacy.find(e=>e.id==="frame4"),visibility:"private"})).status,400);
 assert.equal((await f.post("delete",{id:"frame4"})).status,200);
 assert.equal((await (await f.call("public")).json()).entries.some(e=>e.id==="frame4"),false);
 const item=(await (await f.call("studio",{auth:true})).json()).entries.find(e=>e.id==="frame4");
 assert.equal(item.status,"hidden");
 assert.equal((await f.post("save",{...item,status:"published"})).status,200);
 assert.equal((await (await f.call("public")).json()).entries.some(e=>e.id==="frame4"),true);
});
test("chunked media is saved, range-served, gated when private, and removed on delete",async()=>{
 const f=fixture();await f.login();const id=randomUUID(),bytes=new Uint8Array(CHUNK+50);bytes.set([255,216,255,224]);bytes.fill(123,4);
 const b=await (await f.post("beginUpload",{entryId:id,kind:"photo",mime:"image/jpeg",size:bytes.byteLength})).json();assert.equal(b.parts,2);
 assert.equal((await f.post("finishUpload",{id:b.id})).status,400);
 for(let i=0;i<b.parts;i++)assert.equal((await f.post("chunk",bytes.slice(i*CHUNK,(i+1)*CHUNK),{params:{upload:b.id,index:String(i)},raw:true})).status,200);
 assert.equal((await f.post("finishUpload",{id:b.id})).status,200);
 const row={...base,id,type:"photo",body:"",title:"Photo",uploadId:b.id,visibility:"private",status:"published"};
 assert.equal((await f.post("save",row)).status,200);
 assert.equal((await f.call("media",{params:{id}})).status,404);
 let m=await f.call("media",{params:{id},auth:true,range:"bytes="+(CHUNK-8)+"-"+(CHUNK+7)});assert.equal(m.status,206);assert.equal(m.headers.get("content-range"),"bytes "+(CHUNK-8)+"-"+(CHUNK+7)+"/"+bytes.length);assert.deepEqual(new Uint8Array(await m.arrayBuffer()),bytes.slice(CHUNK-8,CHUNK+8));
 assert.equal((await f.post("save",{...row,uploadId:undefined,visibility:"public"})).status,200);
 m=await f.call("media",{params:{id}});assert.equal(m.status,200);assert.equal((await m.arrayBuffer()).byteLength,bytes.length);
 assert.equal((await f.post("save",{...row,uploadId:undefined,visibility:"private"})).status,200);
 assert.equal((await f.call("media",{params:{id}})).status,404);
 assert.equal((await f.post("delete",{id})).status,200);
 assert.equal(f.store.records.has("upload/"+b.id),false);
});
test("invalid file signatures and invalid ranges rejected",async()=>{
 const f=fixture();await f.login();
 const b=await (await f.post("beginUpload",{entryId:randomUUID(),kind:"photo",mime:"image/jpeg",size:20})).json();
 assert.equal((await f.post("chunk",new Uint8Array(20),{params:{upload:b.id,index:"0"},raw:true})).status,415);
 assert.equal(parseRange("bytes=2-6",10).start,2);assert.equal(parseRange("bytes=-3",10).start,7);assert.equal(parseRange("bytes=30-",10),false);assert.equal(parseRange("bytes=0-2,5-6",10),false);
});
test("photo previews use the same visibility gate and lifecycle as full originals",async()=>{
 const f=fixture();await f.login();const id=randomUUID();
 const put=async(mime,bytes)=>{
  const b=await (await f.post("beginUpload",{entryId:id,kind:"photo",mime,size:bytes.length})).json();
  assert.equal((await f.post("chunk",bytes,{params:{upload:b.id,index:"0"},raw:true})).status,200);
  assert.equal((await f.post("finishUpload",{id:b.id})).status,200);return b.id;
 };
 const original=await put("image/jpeg",new Uint8Array([255,216,255,224,42,43]));
 const preview=await put("image/webp",new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]));
 const row={...base,id,type:"photo",body:"",uploadId:original,previewId:preview,status:"published"};
 const saved=await (await f.post("save",row)).json();
 assert.match(saved.entry.preview,/variant=preview/);
 const params={id,variant:"preview",v:preview};
 assert.equal((await f.call("media",{params})).status,404);
 assert.equal((await f.call("media",{params,auth:true})).headers.get("content-type"),"image/webp");
 assert.equal((await f.post("cancelUpload",{id:preview})).status,200);
 assert.equal(f.store.records.has("upload/"+preview),true);
 assert.equal((await f.post("save",{...row,uploadId:undefined,previewId:undefined,visibility:"public"})).status,200);
 assert.equal((await f.call("media",{params})).status,200);
 assert.equal((await f.post("save",{...row,uploadId:undefined,previewId:undefined,visibility:"private"})).status,200);
 assert.equal((await f.call("media",{params})).status,404);
 assert.equal((await f.post("delete",{id})).status,200);
 assert.equal(f.store.records.has("upload/"+preview),false);
 assert.equal(f.store.records.has("upload/"+original),false);
});
