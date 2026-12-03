import {setTimeout as pause} from 'node:timers/promises';
let target;try{target=new URL(process.argv[2]||'https://civicfix-14ssiuwmu-binary-owl4.vercel.app');}catch{throw new Error('Provide a valid app URL without credentials.');}
if(target.username||target.password||(target.protocol!=='https:'&&!['127.0.0.1','localhost','[::1]'].includes(target.hostname)))throw new Error('Use HTTPS or a loopback URL without credentials.');
let healthy=false;
for(let attempt=1;attempt<=3;attempt++){
 try{const start=performance.now(),response=await fetch(new URL('/api/health',target),{signal:AbortSignal.timeout(10000),cache:'no-store'}),body=await response.json();healthy=response.ok&&body.ok===true&&body.db==='ok'&&body.storage==='ok';console.log(JSON.stringify({attempt,healthy,status:response.status,ms:Math.round(performance.now()-start),requestId:response.headers.get('x-request-id')}));if(healthy)break;}
 catch{console.error(JSON.stringify({attempt,healthy:false,error:'Health request failed or timed out'}));}
 if(attempt<3)await pause(750*attempt);
}
if(!healthy)process.exitCode=1;
