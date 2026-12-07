const scheduler=require('./practice-scheduler');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const roster=['Aniesa','Brooklyn','Brynna','Claire','Hailey','Katelyn','Lakyn','Lydia','Maia','Makenna','Maleah','Mattingly','Megan','Tayte'].map((name,i)=>({name,isPitcher:[0,1,6,9,12].includes(i),isCatcher:[5,7,13].includes(i),requiresPitchWarmup:name!=='Makenna'}));
const durations=[60,75,90,105,120,135,150,165,180];
if(!isMainThread){
 const {duration,shard}=workerData;let valid=0,rejected=0,invalid=0,slow=0;const examples=[];const rejectionReasons={};
 for(let mask=shard;mask<16384;mask+=16){
  const players=roster.filter((_,i)=>mask&(1<<i));const start=Date.now();
  try{const p=scheduler.buildSchedule(players,'17:30',duration);const elapsed=Date.now()-start;
   if(elapsed>2000){slow++;if(examples.length<10)examples.push({mask,elapsed,kind:'slow'})}
   if(p.feasibilityErrors.length){rejected++;const reason=p.feasibilityErrors[0].replace(/^[^ ]+ has too few available blocks/,'Player has too few available blocks');rejectionReasons[reason]=(rejectionReasons[reason]||0)+1;continue}
   const errors=scheduler.validate(p);if(errors.length||p.players.length!==players.length||p.durationMinutes!==duration){invalid++;if(examples.length<10)examples.push({mask,errors})}else valid++;
  }catch(e){invalid++;if(examples.length<10)examples.push({mask,error:String(e)})}
 }
 parentPort.postMessage({duration,shard,valid,rejected,invalid,slow,examples,rejectionReasons});
}else{
 const selected=process.env.DURATION?durations.filter(d=>d===Number(process.env.DURATION)):durations;
 const tasks=selected.flatMap(duration=>Array.from({length:16},(_,shard)=>({duration,shard})));
 const totals={valid:0,rejected:0,invalid:0,slow:0,unfinished:0};let cursor=0;
 async function run(){while(cursor<tasks.length){const task=tasks[cursor++];await new Promise(resolve=>{const w=new Worker(__filename,{workerData:task});let done=false;const finish=r=>{if(done)return;done=true;clearTimeout(timer);for(const k of ['valid','rejected','invalid','slow'])totals[k]+=r[k]||0;if(r.unfinished)totals.unfinished+=1024;console.log(JSON.stringify(r));resolve()};const timer=setTimeout(()=>{w.terminate();finish({...task,unfinished:true})},600000);w.on('message',finish);w.on('error',e=>finish({...task,unfinished:true,error:String(e)}));w.on('exit',()=>finish({...task,unfinished:true}))})}}
 Promise.all(Array.from({length:4},run)).then(()=>{console.log(JSON.stringify(totals));if(totals.invalid||totals.slow||totals.unfinished||totals.valid+totals.rejected!==selected.length*16384)process.exitCode=1});
}
