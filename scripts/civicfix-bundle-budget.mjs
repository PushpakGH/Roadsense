import {readdir,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const root=new URL('../apps/web/dist/assets/',import.meta.url),files=await readdir(root);
for(const [pattern,maxRaw,maxGzip] of [[/^index-.*\.js$/,380000,125000],[/^globeScene-.*\.js$/,700000,185000]]){
 const file=files.find(name=>pattern.test(name));if(!file)throw new Error('Build first: required bundle not found.');
 const content=await readFile(new URL(file,root)),gzip=gzipSync(content).length;console.log(JSON.stringify({file,bytes:content.length,gzipBytes:gzip,maxRaw,maxGzip}));if(content.length>maxRaw||gzip>maxGzip)throw new Error('CivicFix bundle budget exceeded. Investigate before release.');
}
