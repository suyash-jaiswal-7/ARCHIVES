import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {selectFilmEntries} from "../js/ambient.js";
const photo=(id,extra={})=>({id,type:"photo",status:"published",visibility:"public",preview:"photo.webp",...extra});
const ids=rows=>rows.map(e=>e.id);
const photos=["frame3","frame8","frame22","frame2","frame4","frame5","frame7","frame6","frame44","frame33","frame10"].map(id=>photo(id));
test("home slideshow follows sunset, boat, blossom, riverfront, sea",()=>{
 assert.deepEqual(ids(selectFilmEntries(photos,"home")),["frame4","frame2","frame22","frame8","frame3"]);
});
test("film scenes omit private, unpublished and missing-preview entries",()=>{
 const listed=[photo("frame4",{visibility:"private"}),photo("frame2",{status:"draft"}),photo("frame22",{preview:null}),photo("frame8"),photo("frame3")];
 assert.deepEqual(ids(selectFilmEntries(listed,"home")),["frame8","frame3"]);
 assert.deepEqual(selectFilmEntries(listed.slice(0,3),"frames"),[]);
});
test("all individual pages omit decorative slideshow markup",()=>{
 for(const [kind,file] of [["readings","writings.html"],["frames","photography.html"],["motion","motion.html"],["about","about.html"],["connect","connect.html"]]){
  assert.deepEqual(selectFilmEntries(photos,kind),[]);
  assert.doesNotMatch(readFileSync(new URL("../"+file,import.meta.url),"utf8"),/data-film=|ambient-motif|motif-toggle|ambient\.css/);
 }
});
test("a new distinct featured photo can extend the home sequence",()=>{
 assert.deepEqual(ids(selectFilmEntries([...photos,photo("new",{featured:true})],"home")),["frame4","frame2","frame22","frame8","frame3","new"]);
});
