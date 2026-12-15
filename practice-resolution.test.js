const assert=require('node:assert/strict');
const scheduler=require('./practice-scheduler.js');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('./app.js','utf8');
const productionSource=fs.readFileSync('./app-coach-rebels-portals-v10.js','utf8');
function has(fragment,message){assert.ok(source.includes(fragment),message)}

// Current Practice Resolution architecture contracts. These intentionally verify
// safety invariants rather than historical implementation strings removed by later
// synchronous/bounded-search refactors.
has("practiceResolutionDecisionSignature","decision alternatives must be sealed");
has("practiceResolutionSnapshotIsCurrentAndValid","live Resolution snapshot must be validated");
has("candidateNotices:{}","direct failure Resolution must not invent candidate evidence");
has("JSON.stringify(actualNotices)!==JSON.stringify(expectedNotices)","Apply must reject changed fallback notices");
has("if(resolutionApplying||practiceResolutionApplyToken||practiceResolutionApplyDraftId||practiceResolutionApplyOwnedDraftId)return false","Apply must have one transaction lock");
has("HotB deferred setup-draft persistence during Practice Resolution apply.","temporary Apply state must not persist as an ordinary draft");
has("HotB deferred navigation during Practice Resolution verification.","navigation must not escape an Apply transaction");
has("HotB ignored End Draft while Practice Resolution apply is verifying.","End Draft must not destroy Apply ownership");
has("HotB Practice Resolution rebuild lost its draft authorization","lost rebuild authorization must fail closed");
has("HotB ignored a stale Practice Resolution rebuild callback","stale rebuild ownership must fail closed");
has("practiceResolutionApplyDraftId=null;practiceResolutionApplyOwnedDraftId=null;practiceResolutionApplyToken=null;practiceResolution=null;","workspace teardown must clear Resolution identity");
has("savedResolutionBytes!==liveResolutionBytes","restored Resolution must exactly match persisted bytes");
has("Number(setup.durationMinutes)!==Number(r.durationMinutes)","rollback must preserve the selected base duration");
has("if(!practiceDurationIsValid(duration))return false;","persisted Resolution must accept supported base durations");
has("if(!practiceDurationIsValid(durationMinutes))","manual setup must accept supported base durations");
has("HotB Practice Resolution restart recovery changed the resolved setup identity","restart recovery must preserve resolved setup identity");
has("HotB practice persistence changed the session during save","save-time mutation must be rejected");
has("savedNames.some((name,index)=>name!==liveNames[index])","restart recovery must preserve attendee order");
has("HotB Practice Resolution restart recovery changed the resolved plan bytes","restart recovery must preserve plan bytes");
has("actualNames.some((name,index)=>name!==expectedNames[index])","final plan must preserve attendee order");
has("expectedNames.some((name,index)=>scheduleKeys[index]!==name)","schedule ownership must preserve attendee order");
has("catcherLoadNames.length!==new Set(catcherLoadNames).size","catcher metadata must reject duplicate identities");
has("HotB refused a Practice Resolution rollback that changed during cloning","rollback clone must preserve sealed state");
has("practiceResolution=null;","successful commit must revoke stale Resolution");
has("const candidateQueue=[]","genuine scheduler failure must build a bounded verified choice queue");
has("const finalizeCandidates=()=>","genuine scheduler failure must finalize verified coaching options");
has("const verifyCandidate=item=>","Practice Resolution choices must be rebuilt before display");
has("availablePitchers.forEach(player=>candidateQueue.push({kind:'pitcher'","approved pitcher-only candidates must be generated");
has("const addPitcherGroups=(size,start,chosen)=>","multi-pitcher groups must avoid bit-mask overflow");
has("size<=Math.min(5,availablePitchers.length)","groups must stay within the Apply limit");
has("item.names.length>minimumGroupSize[item.duration]","larger groups must be skipped after a smaller group works");
has("kind:'pitcherGroup'","multi-pitcher combinations must be rebuilt by the scheduler");
has("combinedPitcherGroups","multi-pitcher choices must include Block 11 alternatives");
has("applyPracticePitcherGroupResolution","multi-pitcher Apply must be available");
has("applyPracticeCombinedPitcherGroupResolution","multi-pitcher plus Block 11 Apply must be available");
has("expected.role==='pitchers'?expected.names.includes(player.name)","the Apply proof must authorize every pitcher in a selected group");
has("!r.pitcherGroups.every(group=>group.every(name=>roleCorrect(name,'pitcher')))||!r.combinedPitcherGroups.every(group=>group.every(name=>roleCorrect(name,'pitcher')))","saved group choices must revalidate every pitcher's roster role");
assert.ok(!source.includes("availableCatchers.forEach(player=>candidateQueue.push({kind:'catcher'"),'Not Catching must never be offered as a Lickel resolution');
has("if(r.catchers.length||r.combinedCatchers.length)return false","persisted Lickel resolutions must reject all catcher opt-outs");
has("unauthorized-catcher-choice","the transaction seal must reject unauthorized catcher changes");
assert.ok(!source.includes("label:'Not Catching: '+player.name"),'unapproved Not Catching candidates must not enter verification');
has("window.HotBPracticeScheduler.validate(plan)","Practice Resolution choices must pass the full validator");
has("modal='practiceResolution'","failed scheduler result must open Practice Resolution");

assert.ok(!productionSource.includes("availableCatchers.forEach(player=>candidateQueue.push({kind:'catcher'"),'deployed coach bundle must not offer Not Catching resolutions');
 
// Larger pitcher groups are redundant whenever a smaller verified subset works.
const minimumGroups=groups=>groups.filter(group=>!groups.some(other=>other.length<group.length&&other.every(name=>group.includes(name)))).sort((a,b)=>a.join('|').localeCompare(b.join('|')));
const candidateGroups=[['A','B','C'],['A','B'],['A','C'],['A','B','D'],['B','C']];
assert.deepEqual(minimumGroups(candidateGroups),[['A','B'],['A','C'],['B','C']],'only minimum-size valid pitcher groups should remain');
assert.ok(source.includes('const minimumGroups=groups=>groups.filter(group=>!groups.some(other=>other.length<group.length&&other.every(name=>group.includes(name))))'),'app must remove supersets of smaller verified pitcher groups');
assert.ok(productionSource.includes('const minimumGroups=groups=>groups.filter(group=>!groups.some(other=>other.length<group.length&&other.every(name=>group.includes(name))))'),'deployed coach bundle must remove supersets of smaller verified pitcher groups');
assert.ok(source.includes('!verified.pitcherGroups.some(base=>base.every(name=>group.includes(name)))'),'a no-extension pitcher group must suppress any extended group containing it');

assert.ok(productionSource.includes("if(r.catchers.length||r.combinedCatchers.length)return false"),'deployed coach bundle must reject persisted catcher opt-outs');
assert.ok(productionSource.includes("unauthorized-catcher-choice"),'deployed coach transaction seal must reject catcher changes');
assert.ok(productionSource.includes("combinedPitcherGroups"),'deployed coach bundle must include multi-pitcher Block 11 choices');
assert.ok(productionSource.includes('Apply Group + ${esc(extraBlockLabel)}'),'coach bundle must label combined pitcher extensions with the selected extra block');
assert.ok(productionSource.includes('Not Catching + ${esc(extraBlockLabel)}'),'coach bundle must label combined catcher extensions with the selected extra block');
assert.ok(productionSource.includes("applyPracticePitcherGroupResolution"),'deployed coach bundle must apply verified pitcher groups');
assert.ok(productionSource.includes("const addPitcherGroups=(size,start,chosen)=>"),'deployed coach bundle must generate bounded pitcher groups');
assert.ok(productionSource.includes("size<=Math.min(5,availablePitchers.length)"),'deployed coach bundle must cap group size');
assert.ok(productionSource.includes("item.names.length>minimumGroupSize[item.duration]"),'deployed coach bundle must skip redundant larger groups');
assert.ok(productionSource.includes("![...r.pitcherGroups,...r.combinedPitcherGroups].every(group=>group.every(exactIdentity))"),'deployed coach bundle must recheck exact identities for all selected pitchers');
assert.ok(productionSource.includes("preferredBlockMinutes"),'deployed coach availability must use preferred whole-minute blocks');

// Execute the deployed availability calculator across every supported duration.
// Full attendance must span every equal block; one-minute late/early edges must
// round inward rather than assigning a partially available block.
const availabilityStart=productionSource.indexOf('function practiceAvailability(');
const availabilityEnd=productionSource.indexOf('function practicePlayerModel(',availabilityStart);
assert.ok(availabilityStart>=0&&availabilityEnd>availabilityStart,'deployed bundle must expose its practice availability calculator');
const availabilityContext={
 window:{HotBPracticeScheduler:scheduler},
 practiceTimeMinutes(value){const match=String(value||'').match(/^(\d{2}):(\d{2})$/);return match?Number(match[1])*60+Number(match[2]):null},
 practiceEndValue(start,duration){const base=availabilityContext.practiceTimeMinutes(start);if(base===null)return'';const total=(base+Number(duration))%1440;return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0')}
};
vm.runInNewContext(productionSource.slice(availabilityStart,availabilityEnd),availabilityContext);
for(const duration of scheduler.supportedDurations()){
 const minutes=scheduler.preferredBlockMinutes(duration),blocks=duration/minutes,end=availabilityContext.practiceEndValue('18:00',duration);
 const full=availabilityContext.practiceAvailability('18:00',duration,'18:00',end);
 assert.deepEqual({...full},{availableFromBlock:0,availableUntilBlock:blocks},`deployed availability duration ${duration} must span all equal blocks`);
 const late=availabilityContext.practiceAvailability('18:00',duration,'18:01',end);
 assert.equal(late.availableFromBlock,1,`duration ${duration} must round late arrivals inward`);
 const early=availabilityContext.practiceAvailability('18:00',duration,'18:00',availabilityContext.practiceEndValue('18:00',duration-1));
 assert.equal(early.availableUntilBlock,blocks-1,`duration ${duration} must round early departures inward`);
}

console.log('Practice Resolution production contracts passed.');
