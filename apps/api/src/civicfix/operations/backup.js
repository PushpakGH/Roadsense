// Offline operator tooling. Never mounted on a public API route.
import {createCipheriv,createDecipheriv,createHash,randomBytes,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {gzip,gunzip} from 'node:zlib';
import mongoose from 'mongoose';
import {buildPublicProjection} from '../reports/projection.js';
const EJSON=mongoose.mongo.BSON.EJSON,derive=promisify(scrypt),compress=promisify(gzip),expand=promisify(gunzip);
const MAGIC=Buffer.from('CIVICFIX_BACKUP_V1\n'),MAX_BYTES=128*1024*1024;
const keyPattern=/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
const refs=report=>[report.photos?.original,report.photos?.after,...(report.resolutionHistory||[]).map(entry=>entry.afterPhoto)].filter(Boolean);
function validKey(key){return typeof key==='string'&&keyPattern.test(key)&&!key.includes('..');}
function checkPassphrase(value){if(typeof value!=='string'||value.length<16||value.length>256)throw new Error('A backup passphrase of 16–256 characters is required.');}

export async function createSnapshot({models,media,now=()=>new Date(),maxBytes=MAX_BYTES}){
 const [users,reports,receipts]=await Promise.all([
  models.User.find().select('-recovery -verification').lean(),models.Report.find().lean(),models.NotificationReceipt.find().lean()
 ]);
 const blobs=new Map();let bytes=0;
 for(const report of reports)for(const ref of refs(report)){
  if(!validKey(ref.key)||ref.provider!==media.provider)throw new Error('A photo has an invalid key or requires a different media provider.');
  if(blobs.has(ref.key))continue;
  let buffer;try{buffer=await media.get(ref.key);}catch{throw new Error('A required photo is unavailable. No backup was produced.');}
  if(!Buffer.isBuffer(buffer)||!buffer.length)throw new Error('A required photo is unavailable. No backup was produced.');
  bytes+=buffer.length;if(bytes>maxBytes/2)throw new Error('Backup media limit exceeded. Use a managed database/media backup for this dataset.');
  blobs.set(ref.key,{key:ref.key,type:ref.contentType,sha256:sha(buffer),buffer:buffer.toString('base64')});
 }
 const snapshot={schema:1,createdAt:now(),collections:{users,reports,notification_receipts:receipts},media:[...blobs.values()]};
 const size=Buffer.byteLength(EJSON.stringify(snapshot));if(size>maxBytes)throw new Error('Snapshot size limit exceeded.');
 return snapshot;
}
export async function encryptSnapshot(snapshot,passphrase){
 checkPassphrase(passphrase);const salt=randomBytes(16),iv=randomBytes(12),key=await derive(passphrase,salt,32);
 const plain=Buffer.from(EJSON.stringify(snapshot));if(plain.length>MAX_BYTES)throw new Error('Snapshot size limit exceeded.');
 const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(MAGIC);
 const ciphertext=Buffer.concat([cipher.update(await compress(plain)),cipher.final()]);
 return Buffer.concat([MAGIC,salt,iv,cipher.getAuthTag(),ciphertext]);
}
export async function decryptSnapshot(archive,passphrase){
 checkPassphrase(passphrase);if(!Buffer.isBuffer(archive)||archive.length>MAX_BYTES||archive.length<MAGIC.length+45||!archive.subarray(0,MAGIC.length).equals(MAGIC))throw new Error('Invalid backup format.');
 const offset=MAGIC.length,salt=archive.subarray(offset,offset+16),iv=archive.subarray(offset+16,offset+28),tag=archive.subarray(offset+28,offset+44);
 try{
  const key=await derive(passphrase,salt,32),decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAAD(MAGIC);decipher.setAuthTag(tag);
  const zipped=Buffer.concat([decipher.update(archive.subarray(offset+44)),decipher.final()]);
  const plain=await expand(zipped,{maxOutputLength:MAX_BYTES});return EJSON.parse(plain.toString('utf8'));
 }catch{throw new Error('Backup authentication failed or payload is invalid. Check the passphrase and file.');}
}
export function validateSnapshot(snapshot){
 if(snapshot?.schema!==1||!snapshot.collections||!Array.isArray(snapshot.media))throw new Error('Unsupported backup manifest.');
 const collections=snapshot.collections;
 if(Object.keys(collections).sort().join(',')!=='notification_receipts,reports,users'||!Object.values(collections).every(Array.isArray))throw new Error('Invalid backup collections.');
 const ids=new Set(collections.users.map(user=>String(user._id))),blobs=new Map();
 for(const item of snapshot.media){
  if(!validKey(item.key)||blobs.has(item.key)||!['image/jpeg','image/png'].includes(item.type)||typeof item.buffer!=='string')throw new Error('Invalid backup media manifest.');
  const buffer=Buffer.from(item.buffer,'base64');if(buffer.toString('base64')!==item.buffer||sha(buffer)!==item.sha256)throw new Error('Backup photo checksum mismatch.');blobs.set(item.key,{...item,bytes:buffer});
 }
 for(const report of collections.reports){if(!ids.has(String(report.reporterId)))throw new Error('Backup has a missing report owner.');for(const ref of refs(report))if(!blobs.has(ref.key))throw new Error('Backup has a missing photo.');}
 for(const receipt of collections.notification_receipts)if(!ids.has(String(receipt.userId)))throw new Error('Backup has an invalid receipt owner.');
 return blobs;
}
export async function restoreSnapshot({snapshot,models,media}){
 const blobs=validateSnapshot(snapshot);
 if(media.provider!=='local')throw new Error('Restore is restricted to local recovery storage.');
 for(const collection of await models.connection.db.listCollections().toArray())if(!collection.name.startsWith('system.')&&await models.connection.db.collection(collection.name).countDocuments({})>0)throw new Error('Recovery database must be empty. Existing records were preserved.');
 const users=snapshot.collections.users.map(user=>({...user,authVersion:Number(user.authVersion||0)+1,recovery:undefined,verification:undefined}));
 const owners=new Map(users.map(user=>[String(user._id),user]));
 const reports=snapshot.collections.reports.map(report=>{
  for(const ref of refs(report))ref.provider='local';
  return {...report,public:buildPublicProjection(report,owners.get(String(report.reporterId)))};
 });
 // Validate all documents before the first write; no implicit destructive cleanup on failure.
 for(const user of users)await new models.User(user).validate();
 for(const report of reports)await new models.Report(report).validate();
 for(const receipt of snapshot.collections.notification_receipts)await new models.NotificationReceipt(receipt).validate();
 for(const item of blobs.values())await media.put(item.key,item.bytes,item.type);
 if(users.length)await models.User.insertMany(users);
 if(reports.length)await models.Report.insertMany(reports);
 if(snapshot.collections.notification_receipts.length)await models.NotificationReceipt.insertMany(snapshot.collections.notification_receipts);
 return {users:users.length,reports:reports.length,photos:blobs.size};
}
export function validateRecoveryTarget(uri){
 let url;try{url=new URL(uri);}catch{throw new Error('A local recovery database URI is required.');}
 if(url.protocol!=='mongodb:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!/^\/civicfix_restore_[A-Za-z0-9_]+$/.test(url.pathname)||url.username||url.password)throw new Error('Restore target must be a loopback civicfix_restore_* database, never the live database.');
 return true;
}
