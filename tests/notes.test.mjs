import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {submitVisitorNote} from "../js/connect.js";
const html=readFileSync(new URL("../connect.html",import.meta.url),"utf8");
test("Netlify recognizes the private note form with named fields and honeypot",()=>{
 assert.match(html,/<form[^>]+name="visitor-note"[^>]+method="POST"[^>]+data-netlify="true"[^>]+netlify-honeypot="bot-field"/);
 for(const name of ["form-name","bot-field","name","message"])assert.ok(html.includes('name="'+name+'"'));
 assert.doesNotMatch(html,/notesContainer|Notes are saved on this browser only/);
});
test("visitor note posts as form-urlencoded data, preserving Unicode and punctuation",async()=>{
 let received;
 await submitVisitorNote(new URLSearchParams({name:"  Suyash ",message:"  A note & a memory — नमस्ते  ","bot-field":""}),async(url,options)=>{
  received={url,options};return {ok:true};
 });
 assert.equal(received.url,"/");
 assert.equal(received.options.method,"POST");
 assert.equal(received.options.headers["Content-Type"],"application/x-www-form-urlencoded");
 assert.deepEqual(Object.fromEntries(new URLSearchParams(received.options.body)),{"form-name":"visitor-note","bot-field":"",name:"Suyash",message:"A note & a memory — नमस्ते"});
});
test("empty notes and failed requests do not report success",async()=>{
 await assert.rejects(submitVisitorNote(new URLSearchParams({name:"",message:"hello"}),()=>{throw Error("Must not send");}),/Please enter/);
 await assert.rejects(submitVisitorNote(new URLSearchParams({name:"Visitor",message:"hello"}),async()=>({ok:false})),/could not be sent/);
});
