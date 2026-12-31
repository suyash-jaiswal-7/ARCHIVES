import {cp,mkdir,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
const target=resolve('dist');
await rm(target,{recursive:true,force:true});
await mkdir(target,{recursive:true});
const files=['index.html','photography.html','writings.html','writing.html','motion.html','about.html','connect.html','admin','css','js','assets','data'];
for(const file of files)await cp(file,resolve(target,file),{recursive:true});
console.log('Archive built into dist/ (only public assets).');
