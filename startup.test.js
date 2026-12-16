const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
for(const file of ['app.js','app-coach-rebels-portals-v10.js']){
 const source=fs.readFileSync(file,'utf8');
 const loader=source.slice(source.indexOf('function load(){'),source.indexOf('function mergeCoachDirectories('));
 const read=raw=>vm.runInNewContext(loader+';load()',{
  localStorage:{getItem(key){assert.equal(key,'hotbRebuildDbV1');return raw}},
  DBKEY:'hotbRebuildDbV1',seed:{fresh:true},structuredClone,defaultRoster:[{name:'Test'}],mergeCoachDirectories:x=>x
 });
 assert.equal(read(null).fresh,true);
 for(const raw of ['bad','null','{}','{"roster":[null]}','{"roster":[],"practiceHistory":{}}'])assert.throws(()=>read(raw));
 const original={roster:[{name:'Test',portalId:'fixture',stats:{hits:7}}],practiceHistory:[{id:9}],coachObservations:[{id:10}],savedGames:[{id:11}]};
 const result=read(JSON.stringify(original));
 const saved=JSON.parse(JSON.stringify(result));
 for(const [key,value] of Object.entries(original.roster[0]))assert.deepEqual(saved.roster[0][key],value);
 for(const key of ["practiceHistory","coachObservations","savedGames"])assert.deepEqual(saved[key],original[key]);
}
const html=fs.readFileSync('index.html','utf8');
const code=html.slice(html.indexOf(' const fail=(code,message)'),html.indexOf(' document.body.appendChild(s);};startApp()'));
for(const retry of [false,true]){
 const app={dataset:{hotbBooting:'true'},innerHTML:'Loading'},s={},timers=new Map();
 let fallback;
 vm.runInNewContext(code,{s,window:{},document:{createElement:()=>({}),getElementById:()=>app,body:{appendChild:x=>fallback=x}},
  setTimeout(fn,ms){timers.set(ms,fn);return ms},clearTimeout(ms){timers.delete(ms)}});
 assert.equal(timers.has(12000),false);
 if(retry)s.onerror();
 (fallback||s).onload();
 assert.equal(timers.has(45000),false);
 timers.get(12000)();
 assert.match(app.innerHTML,/H200-EXECUTE/);
 delete app.dataset.hotbBooting;
 app.innerHTML='Ready';
 timers.get(12000)();
 assert.equal(app.innerHTML,'Ready');
}

// A recovered setup can contain explicit times equal to the previous defaults.
const coach=fs.readFileSync('app-coach-rebels-portals-v10.js','utf8');
const row=vm.runInNewContext(coach.slice(coach.indexOf('function practiceAttendanceRow('),coach.indexOf('function practiceSetup(){'))+';practiceAttendanceRow',{
 practiceAccommodation:p=>p,practiceAccommodationSummary:()=>'',isPitcherProfile:()=>false,
 positionTokens:()=>[],practiceRole:()=>'',esc:String,practiceTimeLabel:String
});
for(const [departure,custom] of [['19:00',false],['18:45',true]]){
 const markup=row({name:'Test',arrival:'17:30',departure},0,new Set(),'17:30',90,'19:00');
 assert.ok(markup.includes('data-accommodation-arrival="0" data-custom="false"'));
 assert.ok(markup.includes('data-accommodation-departure="0" data-custom="'+custom+'"'));
}
assert.doesNotMatch(coach,/if\(practiceResolution\)modal='practiceResolution'/);
