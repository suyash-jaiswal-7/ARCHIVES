// A test double; production storage is Netlify Blobs.
export class MemoryStore {
 records=new Map();
 async get(key,{type}={}){const data=this.records.get(key);if(data===undefined)return null;if(type==="arrayBuffer")return data.slice(0);return structuredClone(data);}
 async set(key,data){this.records.set(key,data.slice(0));return {modified:true};}
 async setJSON(key,data){this.records.set(key,structuredClone(data));return {modified:true};}
 async delete(key){this.records.delete(key);}
 async list({prefix=""}={}){return {blobs:[...this.records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),directories:[]};}
}
