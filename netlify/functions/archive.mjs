import {getStore} from "@netlify/blobs";
import {createHandler} from "../lib/archive-core.mjs";
export default async function archive(request,context){
 try{
  const store=getStore({name:"archives-content-v2",consistency:"strong"});
  return await createHandler({store,env:process.env,clientIp:context.ip||"unknown"})(request);
 }catch(error){
  console.error("Archives storage is unavailable:",error?.message||"Unknown error");
  return Response.json({error:"The archive storage is not available yet."},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
