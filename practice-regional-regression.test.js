const assert=require('node:assert/strict');
const fs=require('node:fs');
const scheduler=require('./practice-scheduler');
const session=require('./practice-session');
const app=fs.readFileSync('app-coach-rebels-portals-v10.js','utf8');
const loader=fs.readFileSync('pwa-update.js','utf8');
assert.ok(!loader.includes("src:'practice-time-sync-v645.js"),'legacy duration override must not load');
const cut=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const availability=new Function(cut('function practiceTimeMinutes(','function practiceTimeLabel(')+cut('function practiceAvailability(','function practicePlayerModel(')+'return practiceAvailability;')();
const portalClock=new Function(cut('function portalPracticeClockValues(','function updatePortalPracticeClock(')+'return portalPracticeClockValues;')();
const roster=['Aniesa','Brooklyn','Brynna','Claire','Hailey','Katelyn','Lakyn','Lydia','Maia','Makenna','Maleah','Mattingly','Megan','Tayte'].map((name,i)=>({name,isPitcher:[0,1,6,9,12].includes(i),isCatcher:[5,7,13].includes(i)}));
const nine=roster.filter((_,i)=>[0,1,2,4,5,8,9,10,11].includes(i));
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
let cases=0;
for(const d of [60,75,90,105,120,135,150,165,180]){
 const count=Math.ceil(d/12),end=1050+d;
 assert.deepEqual(availability('17:30',d,'17:30',fmt(end)),{availableFromBlock:0,availableUntilBlock:count});
 assert.deepEqual(availability('17:30',d,'17:54',fmt(end-24)),{availableFromBlock:2,availableUntilBlock:Math.floor((d-24)/12)});
 const plan={portalDraftId:'isolated-test',durationMinutes:d,blockMinutes:12,times:scheduler.blockTimes('17:30',d)};
 assert.equal(plan.times.length,count);
 assert.equal(session.layout(plan).totalMs,d*60000);
 const clock={running:true,startAt:1000};
 const remote={durationMinutes:d,blockMinutes:12,blockCount:count,clock:{status:'running',startedAt:1000}};
 for(const elapsed of [0,660000,720000,d*60000-1000,d*60000].filter(t=>t<=d*60000)){
  const local=session.timing(plan,clock,1000+elapsed),portal=portalClock(remote,1000+elapsed);
  if(local){assert.equal(portal.currentBlock,local.block);assert.equal(portal.transition,local.transition);assert.equal(portal.ended,false)}
  else assert.equal(portal.ended,true);
 }
 const saved=session.create({plan,clock,setupState:{durationMinutes:d},portalState:{id:'isolated-test',active:true}});
 const restored=session.restore(saved,1000+(d*60000-1000));assert.equal(restored.plan.durationMinutes,d);assert.equal(restored.clock.lastBlock,count);assert.equal(restored.portalState.id,'isolated-test');
 const full=scheduler.buildSchedule(roster.map(p=>({...p,requiresPitchWarmup:p.name!=='Makenna'})),'17:30',d);
 if(d<105)assert.ok(full.feasibilityErrors.some(x=>x.includes('Front Toss hitters')));else{assert.deepEqual(full.feasibilityErrors,[]);assert.deepEqual(scheduler.validate(full),[]);if(d===105){assert.equal(full.players.length,14);assert.equal(full.durationMinutes,105);assert.equal(full.frontTossAssignments.length,14);assert.equal(full.fallbackWarnings.filter(x=>x.includes('uses 4 players at Front Toss')).length,2)}}
 cases++;
}
for(const d of [90,120,150,180])for(const mode of ['full','late','early','mixed','no catcher','no pitcher']){
 const count=Math.ceil(d/12),end=1050+d;
 const players=(d===90?nine:roster).map((p,i)=>({...p,canPitch:p.isPitcher&&mode!=='no pitcher',canCatch:p.isCatcher&&mode!=='no catcher',requiresPitchWarmup:p.name!=='Makenna',...availability('17:30',d,(['late','mixed'].includes(mode)&&i===2)?'17:54':'17:30',fmt(['early','mixed'].includes(mode)&&i===4?end-30:end))}));
 const plan=scheduler.buildSchedule(players,'17:30',d);
 if(mode==='no pitcher')assert.ok(plan.feasibilityErrors.some(x=>x.includes('No pitcher')));
 else{assert.deepEqual(plan.feasibilityErrors,[],d+' '+mode);assert.deepEqual(scheduler.validate(plan),[],d+' '+mode);assert.ok(!Object.values(plan.schedule).flat().some(e=>e.activity==='Machine Feed'))}
 cases++;
}
console.log('Passed '+cases+' isolated KC Rebels practice scenarios plus timer and recovery assertions.');

// Previously slow or incorrectly rejected attendance combinations must now build.
for(const [d,mask] of [[90,4335],[90,4849],[150,13052]]){
 const players=roster.filter((_,i)=>mask&(1<<i)).map(p=>({...p,requiresPitchWarmup:p.name!=='Makenna'}));
 const start=Date.now(),plan=scheduler.buildSchedule(players,'17:30',d);
 assert.deepEqual(plan.feasibilityErrors,[],d+' mask '+mask);assert.deepEqual(scheduler.validate(plan),[]);assert.ok(Date.now()-start<2000,'previously slow scenario');
}

// Exercise every regional player individually with varied availability and role selection.
let variantValid=0,variantRejected=0;
for(const d of [60,75,90,105,120,135,150,165,180])for(let i=0;i<roster.length;i++)for(const mode of ['late','early','role']){
 const n=Math.ceil(d/12),players=roster.map((p,j)=>({...p,requiresPitchWarmup:p.name!=='Makenna',...(i===j?(mode==='late'?{availableFromBlock:2}:mode==='early'?{availableUntilBlock:n-2}:{canPitch:false,canCatch:false}):{})}));
 const start=Date.now(),plan=scheduler.buildSchedule(players,'17:30',d);
 assert.ok(Date.now()-start<2000,'slow '+d+' '+i+' '+mode);
 if(plan.feasibilityErrors.length){variantRejected++;continue}
 assert.deepEqual(scheduler.validate(plan),[],d+' '+i+' '+mode);variantValid++;
}
console.log(JSON.stringify({variantValid,variantRejected}));
