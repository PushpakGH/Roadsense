import dotenv from 'dotenv';
import mongoose from 'mongoose';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { stdin, stdout } from 'node:process';
import { hashPassword } from '../src/auth.js';

dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
const uri=process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/roadsense';
const objectId=mongoose.Schema.Types.ObjectId;
const workspaceSchema=new mongoose.Schema({name:String,slug:{type:String,unique:true}},{timestamps:true});
const userSchema=new mongoose.Schema({workspaceId:{type:objectId,required:true},email:{type:String,required:true,unique:true,lowercase:true},name:String,role:{type:String,enum:['reporter','inspector','admin']},passwordHash:String,active:{type:Boolean,default:true}},{timestamps:true});
const Workspace=mongoose.models.Workspace||mongoose.model('Workspace',workspaceSchema),User=mongoose.models.User||mongoose.model('User',userSchema);
const rl=readline.createInterface({input:stdin,output:stdout});
function askHidden(prompt){
 if(!stdin.isTTY||typeof stdin.setRawMode!=='function')throw new Error('Run this command in an interactive terminal so the password stays hidden.');
 return new Promise((resolve,reject)=>{stdout.write(prompt);readline.emitKeypressEvents(stdin);stdin.setRawMode(true);stdin.resume();let value='';const finish=(error)=>{stdin.off('keypress',onKey);stdin.setRawMode(false);stdout.write('\n');error?reject(error):resolve(value)};const onKey=(char,key)=>{if(key.ctrl&&key.name==='c')return finish(new Error('Bootstrap cancelled.'));if(key.name==='return'||key.name==='enter')return finish();if(key.name==='backspace'){value=value.slice(0,-1);return}if(char&&!key.ctrl&&!key.meta)value+=char};stdin.on('keypress',onKey)})
}
try{
 await mongoose.connect(uri);
 let workspace=await Workspace.findOne({slug:'city-operations'});
 if(!workspace)workspace=await Workspace.create({name:'City operations',slug:'city-operations'});
 const existing=await User.findOne({workspaceId:workspace._id,role:'admin',active:true}).select('email').lean();
 let administrator=existing;
 if(!administrator){
  const email=(await rl.question('First administrator email: ')).trim().toLowerCase();
  const name=(await rl.question('Administrator display name: ')).trim();
  const password=await askHidden('Choose administrator password (12–128 characters; hidden): ');
  const confirmation=await askHidden('Confirm administrator password: ');
  if(!/^\S+@\S+\.\S+$/.test(email)||password.length<12||password.length>128||password!==confirmation)throw new Error('Enter a valid email, matching passwords, and a password between 12 and 128 characters.');
  administrator=await User.create({workspaceId:workspace._id,email,name,role:'admin',passwordHash:await hashPassword(password),active:true});
  process.stdout.write(`\nAdministrator created for ${email}.\n`);
 }else process.stdout.write(`Using existing administrator ${existing.email}.\n`);
 let total=0;
 for(const collection of ['surveys','jobs','observations','issues','reviews']){
  const result=await mongoose.connection.collection(collection).updateMany({workspaceId:{$exists:false}},{$set:{workspaceId:workspace._id}});
  total+=result.modifiedCount;
 }
 await mongoose.connection.collection('surveys').updateMany({workspaceId:workspace._id,createdBy:{$exists:false}},{$set:{createdBy:String(administrator._id)}});
 await mongoose.connection.collection('jobs').updateMany({workspaceId:workspace._id,createdBy:{$exists:false}},{$set:{createdBy:String(administrator._id)}});
 process.stdout.write(`Workspace ${workspace.slug} is ready. Backfilled ${total} legacy records.\n`);
}catch(error){process.stderr.write(`Bootstrap failed: ${error.message}\n`);process.exitCode=1}
finally{rl.close();await mongoose.disconnect()}
