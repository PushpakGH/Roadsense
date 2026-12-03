// Bounded local-only load check. Never point this at the shared/free hosted database.
const args=Object.fromEntries(process.argv.slice(2).map(arg=>arg.replace(/^--/,'').split('=')));
let target;try{target=new URL(args.url||'http://127.0.0.1:5197');}catch{throw new Error('Provide a valid disposable loopback URL.');}
if(!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||target.username||target.password)throw new Error('Load checks are restricted to a disposable loopback API.');
const count=Number(args.requests||60),concurrency=Number(args.concurrency||6);
if(!Number.isInteger(count)||count<1||count>200||!Number.isInteger(concurrency)||concurrency<1||concurrency>8)throw new Error('Use 1–200 requests and concurrency 1–8.');
const paths=['/api/reports?pageSize=20','/api/city-pulse','/api/health'],times=[];let cursor=0,errors=0;
const started=performance.now();
await Promise.all(Array.from({length:concurrency},async()=>{for(;;){const index=cursor++;if(index>=count)break;const at=performance.now();try{const response=await fetch(new URL(paths[index%paths.length],target),{signal:AbortSignal.timeout(10000)});if(!response.ok)errors++;await response.json();}catch{errors++;}times.push(performance.now()-at);}}));
times.sort((a,b)=>a-b);const percentile=p=>Math.round(times[Math.min(times.length-1,Math.ceil(times.length*p)-1)]);
console.log(JSON.stringify({requests:count,concurrency,errors,p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:Math.round(times.at(-1)),elapsedMs:Math.round(performance.now()-started),scope:'Disposable local API; not hosted capacity evidence'}));
if(errors)process.exitCode=1;
