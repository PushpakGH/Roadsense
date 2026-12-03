import dotenv from 'dotenv';
dotenv.config({path:new URL('../../../.env',import.meta.url),quiet:true});
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {loadConfig} from '../src/civicfix/config.js';
import {connectModels,disconnectModels} from '../src/civicfix/models.js';
import {createMediaStore} from '../src/civicfix/media/index.js';
import {createLocalStore} from '../src/civicfix/media/local.js';
import {createSnapshot,encryptSnapshot,decryptSnapshot,validateSnapshot,restoreSnapshot,validateRecoveryTarget} from '../src/civicfix/operations/backup.js';

const [command,...args]=process.argv.slice(2),value=name=>args.find(arg=>arg.startsWith(name+'='))?.slice(name.length+1);
const passphrase=process.env.CIVICFIX_BACKUP_PASSPHRASE;let uri;
try{
 if(command==='backup'){
  if(!args.includes('--quiesced'))throw new Error('Pause writes before backup and pass --quiesced to acknowledge.');
  if(!passphrase)throw new Error('Set CIVICFIX_BACKUP_PASSPHRASE privately.');
  if(!process.env.CIVICFIX_MONGODB_URI)throw new Error('CIVICFIX_MONGODB_URI must explicitly identify the backup source.');
  // An offline backup validates storage settings, not unrelated web-auth configuration.
  const names=['CIVICFIX_MONGODB_URI','MEDIA_PROVIDER','CIVICFIX_MEDIA_DIR','CIVICFIX_MEDIA_PREFIX','CLOUDINARY_URL','CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET'];
  const config=loadConfig(Object.fromEntries(names.filter(name=>process.env[name]!==undefined).map(name=>[name,process.env[name]]))),models=await connectModels(config.mongoUri);uri=config.mongoUri;
  const snapshot=await createSnapshot({models,media:createMediaStore(config)}),archive=await encryptSnapshot(snapshot,passphrase);
  const out=path.resolve(value('--out')||`storage/backups/civicfix-${new Date().toISOString().replace(/[:.]/g,'-')}.civicfix.enc`);
  if(!out.endsWith('.civicfix.enc'))throw new Error('Use a .civicfix.enc output extension so archives stay excluded from Git.');
  await mkdir(path.dirname(out),{recursive:true});await writeFile(out,archive,{flag:'wx',mode:0o600});
  console.log(JSON.stringify({written:true,users:snapshot.collections.users.length,reports:snapshot.collections.reports.length,photos:snapshot.media.length,bytes:archive.length}));
 }else if(command==='check'||command==='restore'){
  const file=value('--file');if(!file)throw new Error('Provide --file=path to an encrypted backup.');
  if((await stat(path.resolve(file))).size>128*1024*1024)throw new Error('Backup file size limit exceeded.');
  const snapshot=await decryptSnapshot(await readFile(path.resolve(file)),passphrase);validateSnapshot(snapshot);
  if(command==='check')console.log(JSON.stringify({valid:true,users:snapshot.collections.users.length,reports:snapshot.collections.reports.length,photos:snapshot.media.length}));
  else{
   uri=process.env.CIVICFIX_RESTORE_MONGODB_URI;validateRecoveryTarget(uri);
   const dir=path.resolve(value('--media-dir')||'storage/civicfix-recovery-media');await mkdir(dir,{recursive:true});if((await readdir(dir)).length)throw new Error('Recovery media directory must be empty. Existing files were preserved.');
   const models=await connectModels(uri),counts=await restoreSnapshot({snapshot,models,media:createLocalStore(dir)});console.log(JSON.stringify({restored:true,...counts}));
  }
 }else throw new Error('Use backup --quiesced [--out=path], check --file=path, or restore --file=path [--media-dir=path].');
}catch(error){console.error(error.name!=='Error'||error.message?.includes('mongodb')?'Backup operation failed; check private configuration.':error.message);process.exitCode=1;}
finally{if(uri)await disconnectModels(uri);}
