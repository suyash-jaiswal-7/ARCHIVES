// Private notes are handled by Netlify Forms, not by browser-local storage.
export async function submitVisitorNote(fields, send=fetch){
 const name=String(fields.get("name")??"").trim();
 const message=String(fields.get("message")??"").trim();
 if(!name||!message||name.length>80||message.length>1000){
  throw new Error("Please enter your name and a note (up to 1,000 characters).");
 }
 const data=new URLSearchParams({
  "form-name":"visitor-note",
  "bot-field":String(fields.get("bot-field")??""),
  name,message
 });
 const response=await send("/",{
  method:"POST",
  headers:{"Content-Type":"application/x-www-form-urlencoded"},
  body:data.toString()
 });
 if(!response.ok)throw new Error("Your note could not be sent. Please try again.");
}

if(typeof document!=="undefined"){
 const form=document.getElementById("guestbookForm");
 const status=document.getElementById("noteStatus");
 const button=form?.querySelector('button[type="submit"]');
 let sending=false;
 function showStatus(message,state){
  status.textContent=message;
  status.dataset.state=state;
 }
 form?.addEventListener("submit",async e=>{
  e.preventDefault();if(sending)return;
  // Netlify strips the data-netlify attribute after detecting a form.
  // If the original markup is still present, don't pretend the note was sent.
  if(form.hasAttribute("data-netlify")){
   showStatus("Private notes are being set up. Please try again later.","error");return;
  }
  const values=new FormData(form);
  sending=true;button.disabled=true;button.textContent="Sending…";
  showStatus("Sending your note…","pending");
  try{
   await submitVisitorNote(values);
   form.reset();
   showStatus("Thank you. Your note has been submitted.","success");
  }catch(error){
   showStatus(error?.message==="Failed to fetch"?"Unable to connect. Please try again.":error?.message||"Your note could not be sent. Please try again.","error");
  }finally{
   sending=false;button.disabled=false;button.textContent="Leave Note";
  }
 });
 document.getElementById("copyEmailBtn")?.addEventListener("click",async e=>{
  const target=e.currentTarget;
  try{await navigator.clipboard.writeText("work.suyashjaiswal@gmail.com");target.textContent="Copied!";}catch{target.textContent="Select email to copy";}
  setTimeout(()=>target.textContent="Copy",2000);
 });
}
