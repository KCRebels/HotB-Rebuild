const assert=require('node:assert/strict');
const fs=require('node:fs');
const scheduler=require('./practice-scheduler');
const session=require('./practice-session');
const app=fs.readFileSync('app-coach-rebels-portals-v10.js','utf8');
const loader=fs.readFileSync('pwa-update.js','utf8');
assert.ok(!loader.includes("src:'practice-time-sync-v645.js"),'legacy duration override must not load');
const cut=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const availability=new Function('window',cut('function practiceTimeMinutes(','function practiceTimeLabel(')+cut('function practiceAvailability(','function practicePlayerModel(')+'return practiceAvailability;')({HotBPracticeScheduler:scheduler});
const portalClock=new Function(cut('function portalPracticeClockValues(','function updatePortalPracticeClock(')+'return portalPracticeClockValues;')();
const roster=['Aniesa','Brooklyn','Brynna','Claire','Hailey','Katelyn','Lakyn','Lydia','Maia','Makenna','Maleah','Mattingly','Megan','Tayte'].map((name,i)=>({name,isPitcher:[0,1,6,9,12].includes(i),isCatcher:[5,7,13].includes(i)}));
const nine=roster.filter((_,i)=>[0,1,2,4,5,8,9,10,11].includes(i));
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
let cases=0;
for(const d of [60,75,90,105,120,135,150,165,180]){
 const blockMinutes=scheduler.preferredBlockMinutes(d),count=d/blockMinutes,end=1050+d;
 assert.deepEqual(availability('17:30',d,'17:30',fmt(end)),{availableFromBlock:0,availableUntilBlock:count});
 assert.deepEqual(availability('17:30',d,'17:54',fmt(end-24)),{availableFromBlock:Math.ceil(24/blockMinutes),availableUntilBlock:Math.floor((d-24)/blockMinutes)});
 const plan={portalDraftId:'isolated-test',durationMinutes:d,blockMinutes,times:scheduler.blockTimes('17:30',d,blockMinutes)};
 assert.equal(plan.times.length,count);
 assert.equal(session.layout(plan).totalMs,d*60000);
 const clock={running:true,startAt:1000};
 const remote={durationMinutes:d,blockMinutes,blockCount:count,clock:{status:'running',startedAt:1000}};
 for(const elapsed of [0,660000,720000,d*60000-1000,d*60000].filter(t=>t<=d*60000)){
  const local=session.timing(plan,clock,1000+elapsed),portal=portalClock(remote,1000+elapsed);
  if(local){assert.equal(portal.currentBlock,local.block);assert.equal(portal.transition,local.transition);assert.equal(portal.ended,false)}
  else assert.equal(portal.ended,true);
 }
 const saved=session.create({plan,clock,setupState:{durationMinutes:d},portalState:{id:'isolated-test',active:true}});
 const restored=session.restore(saved,1000+(d*60000-1000));assert.equal(restored.plan.durationMinutes,d);assert.equal(restored.clock.lastBlock,count);assert.equal(restored.portalState.id,'isolated-test');
 const full=scheduler.buildSchedule(roster.map(p=>({...p,requiresPitchWarmup:p.name!=='Makenna'})),'17:30',d);
 if(count<9)assert.ok(full.feasibilityErrors.some(x=>x.includes('Front Toss hitters')));else{assert.deepEqual(full.feasibilityErrors,[]);assert.deepEqual(scheduler.validate(full),[]);assert.equal(full.players.length,14);assert.equal(full.durationMinutes,d);assert.equal(full.frontTossAssignments.length,14)}
 cases++;
}
for(const d of [90,120,150,180])for(const mode of ['full','late','early','mixed','no catcher','no pitcher']){
 const blockMinutes=scheduler.preferredBlockMinutes(d),count=d/blockMinutes,end=1050+d;
 const players=(d===90?nine:roster).map((p,i)=>({...p,canPitch:p.isPitcher&&mode!=='no pitcher',canCatch:p.isCatcher&&mode!=='no catcher',requiresPitchWarmup:p.name!=='Makenna',...availability('17:30',d,(['late','mixed'].includes(mode)&&i===2)?'17:54':'17:30',fmt(['early','mixed'].includes(mode)&&i===4?end-30:end))}));
 const plan=scheduler.buildSchedule(players,'17:30',d);
 if(mode==='no pitcher')assert.ok(plan.feasibilityErrors.some(x=>x.includes('No pitcher')));
 else if(count<9)assert.ok(plan.feasibilityErrors.some(x=>x.includes('Front Toss hitters')),d+' '+mode+' must report insufficient whole blocks');
 else{assert.deepEqual(plan.feasibilityErrors,[],d+' '+mode);assert.deepEqual(scheduler.validate(plan),[],d+' '+mode);assert.ok(!Object.values(plan.schedule).flat().some(e=>e.activity==='Machine Feed'))}
 cases++;
}
console.log('Passed '+cases+' isolated KC Rebels practice scenarios plus timer and recovery assertions.');


// Full duration/attendance/role/availability audit using the 14-player Rebels pool.
// Every selectable duration is tested with 8–14 attendees; role mixes rotate
// through 1–5 pitchers and 0–3 catchers, including dual-role players. Each
// schedule either passes the independent validator or returns a clear reason.
let exhaustiveCases=0,validatedCases=0,rejectedCases=0;
const selectable=scheduler.supportedDurations();
for(let di=0;di<selectable.length;di++){
 const duration=selectable[di],blockMinutes=scheduler.preferredBlockMinutes(duration),blocks=duration/blockMinutes;
 for(let size=8;size<=14;size++){
  const offset=(di+size)%roster.length;
  const group=Array.from({length:size},(_,i)=>({...roster[(offset+i)%roster.length]}));
  const pitcherTarget=[1,2,3,4,5][(di+size)%5];
  const catcherTarget=[0,1,2,3][(di+size)%4];
  group.forEach((p,i)=>{
   p.isPitcher=i<pitcherTarget;
   p.canPitch=p.isPitcher;
   p.requiresPitchWarmup=p.canPitch&&(i%3!==0);
   p.isCatcher=i>=size-catcherTarget;
   p.canCatch=p.isCatcher;
   if(i===size-1&&size>=9&&di%3===0){p.isPitcher=true;p.canPitch=true;p.isCatcher=true;p.canCatch=true;p.requiresPitchWarmup=false}
   p.prePracticeComplete=(i+di)%7===0;
   p.availableFromBlock=(i+di)%11===0?1:0;
   p.availableUntilBlock=(i+di)%13===0?blocks-1:blocks;
  });
  const plan=scheduler.buildSchedule(group,'17:30',duration);
  assert.equal(plan.durationMinutes,duration,'duration sweep must preserve the selected duration');
  assert.equal(plan.blockMinutes,blockMinutes,'duration sweep must preserve equal block length');
  assert.equal(plan.times.length,blocks,'duration sweep must preserve the exact block count');
  assert.equal(plan.players.length,size,'attendance sweep must never drop a player');
  assert.equal(Object.keys(plan.schedule).length,size,'every attendee must have a schedule row');
  assert.ok(Object.values(plan.schedule).every(row=>row.length===blocks),'every attendee must have every block');
  if(!plan.feasibilityErrors.length){
   assert.deepEqual(scheduler.validate(plan),[],`validated schedule: ${duration} minutes / ${size} players / ${pitcherTarget} pitchers / ${catcherTarget} catchers`);
   validatedCases++;
  }else{
   assert.ok(plan.feasibilityErrors.every(message=>typeof message==='string'&&message.trim()),'every rejected combination must explain why');
   rejectedCases++;
  }
  for(let i=0;i<size;i++){
   const p=group[i],row=plan.schedule[p.name];
   if(p.availableFromBlock>0)assert.equal(row[0].activity,'Not Present','late arrivals must not be scheduled before arrival');
   if(p.availableUntilBlock<blocks)assert.equal(row[blocks-1].activity,'Not Present','early departures must not be scheduled after departure');
   if(p.prePracticeComplete)assert.ok(row.every(x=>x?.activity!=='Stretch'&&x?.activity!=='Tee Work'),'completed pre-practice work must not be repeated');
   if(!p.canPitch)assert.ok(row.every(x=>x?.activity!=='Pitch Live'&&x?.activity!=='Pitch Warm-Up'),'Hitting Only players must not pitch or warm up');
   if(!p.canCatch)assert.ok(row.every(x=>x?.activity!=='Catch Live'&&x?.activity!=='Catch Warm-Up'),'non-catchers must not be assigned catching');
  }
  exhaustiveCases++;
 }
}
assert.equal(exhaustiveCases,selectable.length*7,'every supported duration must be tested at every attendance size from 8–14');
assert.ok(validatedCases>0,'the expanded matrix must include valid, independently audited schedules');
console.log('Passed '+exhaustiveCases+' expanded duration/attendance/role/availability combinations ('+validatedCases+' valid, '+rejectedCases+' explicitly rejected).');
