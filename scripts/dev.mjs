// Lightweight review server using a test-only in-memory storage adapter.
// For Netlify's actual runtime, use netlify dev with your connected project.
import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {Readable} from "node:stream";
import {randomBytes} from "node:crypto";
import {createHandler} from "../netlify/lib/archive-core.mjs";
import {MemoryStore} from "../tests/memory-store.mjs";
const root=resolve(".");
const store=new MemoryStore();
const previewEnv={ARCHIVES_ADMIN_PASSWORD:process.env.ARCHIVES_ADMIN_PASSWORD||"local-preview-password-only",ARCHIVES_SESSION_SECRET:process.env.ARCHIVES_SESSION_SECRET||randomBytes(32).toString("hex")};
const handler=createHandler({store,env:previewEnv,clientIp:"local-review"});
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".png":"image/png"};
const arg=(name)=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:undefined;};
const port=Number(arg("--port")||process.env.PORT||4173);
const host=arg("--host")||"127.0.0.1";
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://"+req.headers.host);
  if(url.pathname==="/.netlify/functions/archive"){
    const options={method:req.method,headers:req.headers};
    if(!["GET","HEAD"].includes(req.method)){options.body=Readable.toWeb(req);options.duplex="half";}
    const r=await handler(new Request(url,options));res.writeHead(r.status,Object.fromEntries(r.headers));if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end();return;
  }
  let pathname=decodeURIComponent(url.pathname);if(pathname.endsWith("/"))pathname+="index.html";
  const filename=resolve(root,"."+pathname);
  if(!filename.startsWith(root+sep)||!["index.html","photography.html","writings.html","writing.html","motion.html","about.html","connect.html","admin","css","js","assets","data"].includes(pathname.split("/")[1])){res.writeHead(404);res.end("Not found");return;}
  const info=await stat(filename);if(!info.isFile())throw Error();res.writeHead(200,{"Content-Type":mime[extname(filename)]||"application/octet-stream"});createReadStream(filename).pipe(res);
 }catch{res.writeHead(404);res.end("Not found");}
}).listen(port,host,()=>console.log("Local archive review server at http://"+host+":"+port+" (test storage only)"));
