const form=document.getElementById("guestbookForm");
const container=document.getElementById("notesContainer");
let notes=[];
try{notes=JSON.parse(localStorage.getItem("notes")||"[]");if(!Array.isArray(notes))notes=[];}catch{}
function render(){
 container.replaceChildren();
 if(!notes.length){const p=document.createElement("p");p.className="trace-text";p.textContent="No notes saved on this device yet.";container.append(p);}
 for(const n of notes){
  const div=document.createElement("article");div.className="note";
  for(const [tag,text] of [["h3",n.name],["p",n.message],["span",n.date]]){const el=document.createElement(tag);el.textContent=String(text??"");div.append(el);}
  container.append(div);
 }
}
form?.addEventListener("submit",e=>{
 e.preventDefault();
 const name=document.getElementById("name").value.trim(), message=document.getElementById("message").value.trim();
 if(!name||!message)return;
 notes.unshift({name,message,date:new Date().toLocaleDateString()});
 try{localStorage.setItem("notes",JSON.stringify(notes.slice(0,100)));}catch{}
 render();form.reset();
});
document.getElementById("copyEmailBtn")?.addEventListener("click",async e=>{
 try{await navigator.clipboard.writeText("work.suyashjaiswal@gmail.com");e.target.textContent="Copied!";}catch{e.target.textContent="Select email to copy";}
 setTimeout(()=>e.target.textContent="Copy",2000);
});
render();
