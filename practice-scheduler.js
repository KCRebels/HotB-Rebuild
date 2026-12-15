(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.HotBPracticeScheduler=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const DEFAULT_BLOCK_COUNT=10,MAX_BLOCK_COUNT=15,BLOCK_MINUTES=12;
 const preferredBlockMinutes=value=>{const duration=Number(value);if(!Number.isInteger(duration)||duration<60||duration>180)return 0;for(let minutes=12;minutes<=15;minutes++){const count=duration/minutes;if(Number.isInteger(count)&&count>=4&&count<=MAX_BLOCK_COUNT)return minutes}return 0};
 const supportedDurations=()=>Array.from({length:121},(_,index)=>60+index).filter(duration=>preferredBlockMinutes(duration)>0);
 const validDuration=value=>{const duration=Number(value);return preferredBlockMinutes(duration)?duration:120};
 const extensionDetails=(value,requiredBlockCount=null)=>{
  const duration=Number(value),blockMinutes=preferredBlockMinutes(duration);
  if(!blockMinutes)return null;
  const blockCount=duration/blockMinutes;
  const targetCount=requiredBlockCount===null?blockCount+1:Number(requiredBlockCount);
  const extendedBlockCount=Math.max(blockCount+1,Math.ceil(targetCount));
  const extendedDuration=extendedBlockCount*blockMinutes;
  return {baseDuration:duration,baseBlockCount:blockCount,blockMinutes,extendedDuration,extendedBlockCount,canExtend:extendedBlockCount<=MAX_BLOCK_COUNT&&extendedDuration<=180};
 };
 const fixedActivities=['Stretch','Tee Work'];
 const pad=value=>String(value).padStart(2,'0');
 function blockTimes(startTime='18:00',durationMinutes=120,requestedBlockMinutes=null){
  const duration=Number(durationMinutes),defaultMinutes=preferredBlockMinutes(duration);
  const blockMinutes=requestedBlockMinutes===null||requestedBlockMinutes===undefined?defaultMinutes:Number(requestedBlockMinutes);
  const blockCount=Number.isFinite(blockMinutes)&&blockMinutes>=12&&blockMinutes<=15?Math.round(duration/blockMinutes):0;
  const BLOCK_COUNT=blockCount>=4&&blockCount<=MAX_BLOCK_COUNT&&Math.abs(blockCount*blockMinutes-duration)<1e-7?blockCount:0;
  if(!BLOCK_COUNT)return [];
  const [hour,minute]=String(startTime||'18:00').split(':').map(Number);
  const start=(Number.isFinite(hour)?hour:18)*60+(Number.isFinite(minute)?minute:0);
  const label=minutes=>{
   const totalSeconds=((Math.round(minutes*60)%86400)+86400)%86400,h=Math.floor(totalSeconds/3600),m=Math.floor(totalSeconds%3600/60),seconds=totalSeconds%60;
   const displayHour=h%12||12,period=h<12?'a':'p';
   return `${displayHour}:${pad(m)}${seconds?':'+pad(seconds):''}${period}`;
  };
  return Array.from({length:BLOCK_COUNT},(_,index)=>({block:index+1,start:label(start+index*blockMinutes),end:label(start+(index+1)*blockMinutes)}));
 }
 function buildSchedule(players,startTime='18:00',durationMinutes=120,options={}){
  // Keep the normal catcher-first policy; try coach-assisted warm-ups only if a short practice cannot otherwise fit required work.
  if(!options._shortWarmupRetry){
   let count=0;
   const run=(index,warm)=>buildSchedule(players,startTime,durationMinutes,{...options,_shortWarmupRetry:warm,_placementIndex:index,_collectPlacementCount:n=>{count=n}});
   const base=run(0,'normal');
   if(!base.feasibilityErrors.length&&!validate(base).length)return base;
   if(count){
    const warmModes=Number(durationMinutes)<120&&((players||[]).filter(p=>p.isCatcher&&p.canCatch!==false).length===1)?['normal','coach']:['normal'];
    // Interleave warm-up strategies at each live placement; do not exhaust all
    // normal permutations before trying a legal coach-assisted warm-up.
    for(let index=0;index<count;index++){
     for(const warm of warmModes){
      if(index===0&&warm==='normal')continue;
      const plan=run(index,warm);
      if(!plan.feasibilityErrors.length&&!validate(plan).length)return plan;
     }
    }
   }
   return base;
  }
  const duration=Number(durationMinutes),defaultBlockMinutes=preferredBlockMinutes(duration);
  const requestedBlockMinutes=options.blockMinutes===undefined?defaultBlockMinutes:Number(options.blockMinutes);
  const BLOCK_COUNT=Number.isFinite(requestedBlockMinutes)&&requestedBlockMinutes>=12&&requestedBlockMinutes<=15?Math.round(duration/requestedBlockMinutes):0;
  const validGrid=BLOCK_COUNT>=4&&BLOCK_COUNT<=MAX_BLOCK_COUNT&&Math.abs(BLOCK_COUNT*requestedBlockMinutes-duration)<1e-7;
  const attendees=(players||[]).filter(player=>player&&player.name).map(player=>{
   const from=Math.max(0,Math.min(BLOCK_COUNT,Number(player.availableFromBlock)||0));
   const until=Math.max(from,Math.min(BLOCK_COUNT,Number.isFinite(Number(player.availableUntilBlock))?Number(player.availableUntilBlock):BLOCK_COUNT));
   return {...player,isGuest:!!player.isGuest,isPitcher:!!player.isPitcher,isCatcher:!!player.isCatcher,prePracticeComplete:!!player.prePracticeComplete,canPitch:!!player.isPitcher&&player.canPitch!==false,requiresPitchWarmup:!!player.isPitcher&&player.canPitch!==false&&player.requiresPitchWarmup!==false,canCatch:!!player.isCatcher&&player.canCatch!==false,availableFromBlock:from,availableUntilBlock:until};
  });
  const activeAttendees=attendees.filter(player=>player.availableFromBlock<player.availableUntilBlock);
  const rawPlayers=Array.isArray(players)?players:[],unnamedCount=rawPlayers.filter(player=>player&&!String(player.name||'').trim()).length;
  const invalidAvailability=rawPlayers.filter(player=>player&&String(player.name||'').trim()).filter(player=>{
   const rawFrom=player.availableFromBlock??0,rawUntil=player.availableUntilBlock??BLOCK_COUNT,from=Number(rawFrom),until=Number(rawUntil);
   return !Number.isInteger(from)||!Number.isInteger(until)||from<0||until<0||from>BLOCK_COUNT||until>BLOCK_COUNT||from>until;
  }).map(player=>player.name);
  const duplicateNames=[...new Set(attendees.map(player=>player.name).filter((name,index,names)=>names.indexOf(name)!==index))];
  const blockMinutes=validGrid?requestedBlockMinutes:defaultBlockMinutes;
  const times=validGrid?blockTimes(startTime,duration,blockMinutes):[],warnings=[],fallbackWarnings=[];
  const schedule=Object.fromEntries(attendees.map(player=>[player.name,Array.from({length:BLOCK_COUNT},(_,block)=>block<player.availableFromBlock||block>=player.availableUntilBlock?{activity:'Not Present'}:null)]));
  const teeBlocks={};
  attendees.forEach(player=>{
   if(player.availableFromBlock>=player.availableUntilBlock){warnings.push(`${player.name} is not available for a complete practice block.`);return}
   if(player.prePracticeComplete){teeBlocks[player.name]=-1;return}
   const warmupBlock=player.availableFromBlock,teeBlock=warmupBlock+1;
   schedule[player.name][warmupBlock]={activity:fixedActivities[0]};
   if(teeBlock<player.availableUntilBlock){schedule[player.name][teeBlock]={activity:fixedActivities[1]};teeBlocks[player.name]=teeBlock}
   else{teeBlocks[player.name]=warmupBlock;warnings.push(`${player.name} is not present long enough to complete both Warm-Up and Tee Work.`)}
   if(player.availableFromBlock>0)warnings.push(`${player.name} arrives late and is assigned Warm-Up, then Tee Work, in the first two available blocks.`);
  });
  const isOpen=(player,block)=>block>=0&&block<BLOCK_COUNT&&schedule[player.name][block]===null&&block>(teeBlocks[player.name]??-1);
  const feasibilityErrors=[];
  if(!validGrid)feasibilityErrors.push('Practice duration must divide into 4–15 equal blocks of 12–15 minutes each.');
  if(unnamedCount)feasibilityErrors.push('Every attending player must have a name before HotB can build safely.');
  if(invalidAvailability.length)feasibilityErrors.push(`Practice has invalid availability for: ${[...new Set(invalidAvailability)].join(', ')}. Correct the arrival/departure information before building.`);
  if(duplicateNames.length)feasibilityErrors.push(`Practice has duplicate player names: ${duplicateNames.join(', ')}. Each attendee must be uniquely identified before HotB can build safely.`);
  if(activeAttendees.length<2)feasibilityErrors.push('At least two attending players are required because every hitting station must have 2–3 players.');
  // Removed unused recursive grouped-assignment solver from the production build path.
  const pitchers=activeAttendees.filter(player=>player.canPitch),catchers=activeAttendees.filter(player=>player.canCatch);
  const liveSessions=[],coachPitch=false;
  if(!pitchers.length)feasibilityErrors.push('No pitcher is available for Live. Live requires an attending player pitcher; Coach Pitch is Front Toss and cannot replace Live.');
  const today=new Date(),todayDate=Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
  const weekNumber=Math.floor((todayDate-Date.UTC(2026,7,31))/(7*24*60*60*1000));
  const heavyCatcherIndex=((weekNumber%2)+2)%2;
  const catcherRotate=catchers.length?heavyCatcherIndex%catchers.length:0;
  const orderedCatchers=catchers.slice(catcherRotate).concat(catchers.slice(0,catcherRotate));
  const shortTunnelPlan=duration===72&&activeAttendees.length===10;
  const machinePlayers=shortTunnelPlan?activeAttendees.filter(p=>!p.canPitch&&!p.canCatch):activeAttendees;
  const hitterSessionsNeeded=Math.ceil(activeAttendees.length/(shortTunnelPlan?4:3));
  const orderedPitchers=pitchers.slice().sort((a,b)=>a.availableUntilBlock-b.availableUntilBlock||a.availableFromBlock-b.availableFromBlock||a.name.localeCompare(b.name));
  const plannedSessionCount=pitchers.length?Math.max(shortTunnelPlan?Math.min(pitchers.length,3):pitchers.length,hitterSessionsNeeded):0;
  const frontCapacity=Math.max(0,BLOCK_COUNT-2-plannedSessionCount)*6+2;
  // Full-attendance players who have not completed pre-practice cannot use
  // the first two blocks for Front Toss. Live blocks exclude Front Toss.
  // Prove capacity failures before enumerating pitcher permutations.
  const ordinary=activeAttendees.filter(p=>!p.prePracticeComplete);
  if(!shortTunnelPlan&&ordinary.length>frontCapacity)feasibilityErrors.push(`This ${duration}-minute practice has room for at most ${frontCapacity} Front Toss hitters after mandatory Warm-Up, Tee Work and ${plannedSessionCount} Live blocks. ${ordinary.length} players need Front Toss. Increase the duration or adjust attendance; no valid rotation exists under the current station rules.`);

  const rotatedPitchers=orderedPitchers.length?orderedPitchers.slice((weekNumber%orderedPitchers.length+orderedPitchers.length)%orderedPitchers.length).concat(orderedPitchers.slice(0,(weekNumber%orderedPitchers.length+orderedPitchers.length)%orderedPitchers.length)):[];
  let pitcherGroups=[];
  if(pitchers.length===1&&plannedSessionCount>1){
   const pitcherSessionCount=Math.min(2,plannedSessionCount);
   pitcherGroups=[Array(pitcherSessionCount).fill(orderedPitchers[0]),...Array.from({length:plannedSessionCount-pitcherSessionCount},()=>[null])];
   if(plannedSessionCount>pitcherSessionCount)feasibilityErrors.push(`${activeAttendees.length} available players require ${plannedSessionCount} Live blocks, but ${orderedPitchers[0].name} can safely cover only ${pitcherSessionCount}. Add another pitcher, make an attending pitcher available, or adjust attendance.`);
  }else if(pitchers.length){
   const eligiblePitchers=shortTunnelPlan?orderedPitchers.filter(p=>Array.from({length:BLOCK_COUNT},(_,b)=>b).some(b=>b>=3&&isOpen(p,b)&&(!p.requiresPitchWarmup||[b-1,b-2].some(w=>w>=2&&isOpen(p,w))))).slice(0,3):orderedPitchers;
   const extraPitcherSessions=plannedSessionCount-eligiblePitchers.length;
   if(extraPitcherSessions>pitchers.length)feasibilityErrors.push(`${activeAttendees.length} available players require at least ${hitterSessionsNeeded} live blocks. Even if each of the ${pitchers.length} available pitchers throws two consecutive blocks, HotB is short ${extraPitcherSessions-pitchers.length} live block${extraPitcherSessions-pitchers.length===1?'':'s'}. Add another pitcher, make an attending pitcher available, or adjust attendance.`);
   const doubleNames=new Set(rotatedPitchers.slice(0,Math.min(extraPitcherSessions,pitchers.length)).map(player=>player.name));
   pitcherGroups=eligiblePitchers.map(pitcher=>doubleNames.has(pitcher.name)?[pitcher,pitcher]:[pitcher]);
   if(shortTunnelPlan)orderedPitchers.filter(p=>!eligiblePitchers.includes(p)).forEach(p=>fallbackWarnings.push(`${p.name} is hitting only in this short rotation; no safe Live slot is available.`));
   if(shortTunnelPlan&&eligiblePitchers.length<3)feasibilityErrors.push('The 72-minute rotation needs three pitchers available for full live blocks after warm-up.');
  }
  function placePitcherGroups(groups){
   // Live may use every block after the required Warm-Up/Tee opening: Blocks
   // 4-10 in the normal ten-block practice and Blocks 4-11 in the approved
   // eleven-block extension. Generate the pool directly from BLOCK_COUNT so the
   // production rule has one source of truth and cannot drift between comments,
   // tests, and the mobile Resolution path. Placement below is a finite pass over
   // this fixed pool; there is no retry or recursive search.
   const liveBlocks=Array.from({length:Math.max(0,BLOCK_COUNT-3)},(_,index)=>index+3),used=new Set(),placed=[];
   const pitcherCanUseLiveBlock=(pitcher,block)=>{
    if(!pitcher||!isOpen(pitcher,block))return !pitcher;
    if(!pitcher.requiresPitchWarmup)return true;
    // A pitcher must have at least one open block one or two blocks before Live.
    // This is only a feasibility look-ahead; the exact warm-up matcher below owns
    // coach/catcher resource allocation across all pitchers.
    return [block-1,block-2].some(warmBlock=>warmBlock>=2&&isOpen(pitcher,warmBlock));
   };
   const startsFor=group=>liveBlocks.filter(block=>group.every((pitcher,offset)=>liveBlocks.includes(block+offset)&&pitcherCanUseLiveBlock(pitcher,block+offset)));
   const ordered=groups.slice().sort((x,y)=>startsFor(x).length-startsFor(y).length||y.length-x.length);
   let seen=0,selected=null;
   const target=options._placementIndex||0;
   const visit=index=>{
    if(selected)return;
    if(index===ordered.length){if(seen++===target)selected=placed.slice();return}
    const group=ordered[index];
    const candidateStarts=startsFor(group).filter(block=>group.every((_,offset)=>!used.has(block+offset)));
    if(group.some(pitcher=>pitcher&&pitcher.availableUntilBlock<BLOCK_COUNT))candidateStarts.sort((a,b)=>b-a);
    for(const start of candidateStarts){
     group.forEach((pitcher,offset)=>{used.add(start+offset);placed.push({pitcher,liveBlock:start+offset})});
     visit(index+1);
     group.forEach((_,offset)=>used.delete(start+offset));placed.splice(placed.length-group.length,group.length);
    }
   };
   visit(0);
   if(options._collectPlacementCount)options._collectPlacementCount(selected?target+2:seen);
   return selected;

  }
  let plannedSessions=feasibilityErrors.length?[]:placePitcherGroups(pitcherGroups);
  if(!plannedSessions&&pitcherGroups.length){feasibilityErrors.push('The available pitchers cannot be placed into the live blocks while honoring arrival times, departure times, and consecutive blocks for any pitcher who throws twice.');plannedSessions=[]}
  plannedSessions.sort((a,b)=>a.liveBlock-b.liveBlock);
  const repeatedPitchers=orderedPitchers.filter(pitcher=>plannedSessions.filter(session=>session.pitcher?.name===pitcher.name).length===2);
  repeatedPitchers.forEach(pitcher=>{
   const pitcherBlocks=plannedSessions.filter(session=>session.pitcher?.name===pitcher.name).map(session=>session.liveBlock+1).sort((a,b)=>a-b);
   fallbackWarnings.push(`${pitcher.name} will pitch two consecutive live sessions in Blocks ${pitcherBlocks[0]}–${pitcherBlocks[1]}.`);
  });
  if(shortTunnelPlan)fallbackWarnings.push('72-minute rotation: up to four live hitters; pitchers and catcher prioritize Live and Front Toss over Machine; numbered drills run where time permits.');
  const sessionCount=plannedSessions.length;
  if(activeAttendees.length===1)feasibilityErrors.push('At least two available players are required because every hitting station must have 2–3 players.');
  const repeatHittersNeeded=Math.max(0,sessionCount*2-activeAttendees.length);
  if(repeatHittersNeeded>activeAttendees.length)feasibilityErrors.push(`${sessionCount} live blocks require more second live-hitting assignments than the attendance can safely provide.`);
  const catcherTargets=[];
  if(sessionCount===0){}
  else if(coachPitch)catcherTargets.push(...Array(sessionCount).fill(true));
  else if(sessionCount===1)catcherTargets.push(orderedCatchers.length>0);
  else if(orderedCatchers.length>1){
   const playerCaughtBlocks=shortTunnelPlan?Math.min(2,sessionCount-1):Math.min(sessionCount,orderedCatchers.length*2),firstCount=Math.ceil(playerCaughtBlocks/2),secondCount=Math.floor(playerCaughtBlocks/2),nineSquareCount=sessionCount-playerCaughtBlocks;
   catcherTargets.push(...Array(firstCount).fill(true),...Array(nineSquareCount).fill(false),...Array(secondCount).fill(true));
  }else if(orderedCatchers.length===1){
   const playerCaughtBlocks=Math.min(2,sessionCount-1);
   catcherTargets.push(...Array(sessionCount-playerCaughtBlocks).fill(false),...Array(playerCaughtBlocks).fill(true));
  }else catcherTargets.push(...Array(sessionCount).fill(false));
  const liveCatcherLoads=new Map(orderedCatchers.map(catcher=>[catcher.name,0]));
  const sessionPlans=plannedSessions.map((item,index)=>{
   const {pitcher,liveBlock}=item;
   const usePlayerCatcher=catcherTargets[index],catcherChoices=usePlayerCatcher?orderedCatchers.slice().sort((a,b)=>{
    const aMatch=pitcher&&a.isGuest===pitcher.isGuest?0:1,bMatch=pitcher&&b.isGuest===pitcher.isGuest?0:1;
    return aMatch-bMatch||(liveCatcherLoads.get(a.name)||0)-(liveCatcherLoads.get(b.name)||0)||orderedCatchers.indexOf(a)-orderedCatchers.indexOf(b);
   }):[];
   const catcher=catcherChoices.find(candidate=>(liveCatcherLoads.get(candidate.name)||0)<2&&candidate.name!==pitcher?.name&&isOpen(candidate,liveBlock))||null;
   if(usePlayerCatcher&&!catcher){
    if(coachPitch)feasibilityErrors.push(`Block ${liveBlock+1} cannot use Coach Pitch because no eligible catcher is available. Add a catcher, adjust availability, or use a player pitcher.`);
    else fallbackWarnings.push(`Block ${liveBlock+1} uses 9Square because no eligible catcher is available for that live session.`);
   }
   if(catcher)liveCatcherLoads.set(catcher.name,(liveCatcherLoads.get(catcher.name)||0)+1);
   return {pitcher,index,liveBlock,catcher};
  });
  sessionPlans.forEach(({pitcher,liveBlock,catcher})=>{
   const pitcherName=pitcher?.name||'Coach';
   if(pitcher)schedule[pitcher.name][liveBlock]={activity:'Pitch Live',partner:catcher?.name||'9Square'};
   if(catcher)schedule[catcher.name][liveBlock]={activity:'Catch Live',partner:pitcherName};
   liveSessions.push({block:liveBlock,pitcher:pitcherName,catcher:catcher?.name||'9Square',hitters:[]});
  });
  // Resolution 496: warm-up assignment is a tiny exact matching problem.
  // With no available catchers every required warm-up uses Coach, and the old
  // session-order greedy pass could spend a scarce coach block that was the only
  // legal warm-up for a late-arriving pitcher. Solve all required pitcher warm-ups
  // together before committing any of them.
  const warmupPitchers=[],seenWarmupPitchers=new Set();
  sessionPlans.forEach(({pitcher,liveBlock,catcher})=>{
   if(!pitcher||!pitcher.requiresPitchWarmup||seenWarmupPitchers.has(pitcher.name))return;
   seenWarmupPitchers.add(pitcher.name);warmupPitchers.push({pitcher,liveBlock,catcher});
  });
  const warmAssignments=[],warmupCatcherLoads=new Map(orderedCatchers.map(catcher=>[catcher.name,0])),coachWarmupBlocks=new Set(),warmMemo=new Set();
  const warmOptionsFor=item=>{
   const options=[];
   for(const candidateBlock of [item.liveBlock-1,item.liveBlock-2]){
    if(candidateBlock<2||!isOpen(item.pitcher,candidateBlock))continue;
    const catcherChoices=[item.catcher,...orderedCatchers].filter((candidate,candidateIndex,list)=>candidate&&list.indexOf(candidate)===candidateIndex).sort((a,b)=>(a.isGuest===item.pitcher.isGuest?0:1)-(b.isGuest===item.pitcher.isGuest?0:1)||a.name.localeCompare(b.name));
    catcherChoices.forEach(candidate=>{if(candidate.name!==item.pitcher.name&&isOpen(candidate,candidateBlock))options.push({block:candidateBlock,catcher:candidate,partner:candidate.name})});
    options.push({block:candidateBlock,catcher:null,partner:'Coach'});
   }
   return options;
  };
  const warmSearch=remaining=>{
   if(!remaining.length)return true;
   let chosenIndex=-1,chosenOptions=null;
   for(let index=0;index<remaining.length;index++){
    const item=remaining[index],possible=warmOptionsFor(item).filter(option=>option.catcher?(warmupCatcherLoads.get(option.catcher.name)||0)<1:!coachWarmupBlocks.has(option.block));
    if(!possible.length)return false;
    if(chosenOptions===null||possible.length<chosenOptions.length){chosenIndex=index;chosenOptions=possible}
   }
   const item=remaining[chosenIndex],next=remaining.slice(0,chosenIndex).concat(remaining.slice(chosenIndex+1));
   chosenOptions.sort((a,b)=>(options._shortWarmupRetry==='coach'?(a.catcher?1:0)-(b.catcher?1:0):(a.catcher?0:1)-(b.catcher?0:1))||b.block-a.block||(a.partner||'').localeCompare(b.partner||''));
   const stateKey=remaining.map(entry=>entry.pitcher.name).sort().join('|')+'#'+[...coachWarmupBlocks].sort().join(',')+'#'+[...warmupCatcherLoads.entries()].map(([name,count])=>name+':'+count).sort().join(',');
   if(warmMemo.has(stateKey))return false;
   for(const option of chosenOptions){
    if(option.catcher)warmupCatcherLoads.set(option.catcher.name,(warmupCatcherLoads.get(option.catcher.name)||0)+1);else coachWarmupBlocks.add(option.block);
    warmAssignments.push({item,option});
    if(warmSearch(next))return true;
    warmAssignments.pop();
    if(option.catcher)warmupCatcherLoads.set(option.catcher.name,(warmupCatcherLoads.get(option.catcher.name)||0)-1);else coachWarmupBlocks.delete(option.block);
   }
   warmMemo.add(stateKey);return false;
  };
  const warmupsOk=warmSearch(warmupPitchers);
  if(!warmupsOk&&warmupPitchers.length){
   const constrained=warmupPitchers.slice().sort((a,b)=>warmOptionsFor(a).length-warmOptionsFor(b).length)[0];
   feasibilityErrors.push(`${constrained.pitcher.name} cannot be assigned a pitching warm-up within two blocks before live with the available catchers and one warm-up coach.`);
  }else{
   warmAssignments.forEach(({item,option})=>{
    schedule[item.pitcher.name][option.block]={activity:'Pitch Warm-Up',partner:option.partner};
    if(option.catcher)schedule[option.catcher.name][option.block]={activity:'Catch Warm-Up',partner:item.pitcher.name};
   });
  }
  let liveHitterRepeats=[];
  if(liveSessions.length&&!feasibilityErrors.length){
   // Resolution 495: live hitting is a constrained matching problem, not a greedy
   // fill. Pitching, catching and warm-up assignments can fragment availability so
   // an early alphabetical choice may consume the only legal slot for another
   // player. Solve the required first live hit for every attendee exactly, then add
   // the minimum repeat hits needed to bring every session to two hitters.
   const players=activeAttendees.slice(),playerIndex=new Map(players.map((player,index)=>[player.name,index]));
   const sessionOptions=liveSessions.map(session=>players.map((player,index)=>({player,index})).filter(({player})=>session.pitcher!==player.name&&session.catcher!==player.name&&isOpen(player,session.block)).map(item=>item.index));
   const playerOptions=players.map((player,index)=>liveSessions.map((session,sessionIndex)=>sessionOptions[sessionIndex].includes(index)?sessionIndex:-1).filter(sessionIndex=>sessionIndex>=0));
   const assignments=Array.from({length:liveSessions.length},()=>[]),memo=new Set(),fullMask=((1<<players.length)-1)>>>0;
   const firstPass=(remaining)=>{
    if(!remaining)return true;
    const loads=assignments.map(group=>group.length),key=remaining+'|'+loads.join(',');
    if(memo.has(key))return false;
    let chosen=-1,options=null;
    for(let index=0;index<players.length;index++)if(remaining&(1<<index)){
     const possible=playerOptions[index].filter(sessionIndex=>assignments[sessionIndex].length<(shortTunnelPlan?4:3));
     if(!possible.length){memo.add(key);return false}
     if(options===null||possible.length<options.length){chosen=index;options=possible}
    }
    options.sort((a,b)=>assignments[a].length-assignments[b].length||a-b);
    for(const sessionIndex of options){
     assignments[sessionIndex].push(chosen);
     if(firstPass((remaining&~(1<<chosen))>>>0))return true;
     assignments[sessionIndex].pop();
    }
    memo.add(key);return false;
   };
   const firstPassOk=players.length<=30&&firstPass(fullMask);
   let repeatsOk=firstPassOk;
   if(firstPassOk){
    // Sessions with fewer than two hitters need repeats. Choose distinct legal
    // attendees while preferring players who still have only their required first hit.
    for(let sessionIndex=0;sessionIndex<liveSessions.length&&repeatsOk;sessionIndex++){
     while(assignments[sessionIndex].length<2){
      const counts=players.map((_,index)=>assignments.reduce((n,group)=>n+(group.includes(index)?1:0),0));
      const candidate=sessionOptions[sessionIndex].filter(index=>!assignments[sessionIndex].includes(index)).sort((a,b)=>counts[a]-counts[b]||players[a].name.localeCompare(players[b].name))[0];
      if(candidate===undefined){repeatsOk=false;break}
      assignments[sessionIndex].push(candidate);
     }
    }
   }
   if(!repeatsOk){
    feasibilityErrors.push('The selected pitchers, catchers, arrival times and departure times cannot provide 2–3 hitters in every live block. Adjust availability or mark a pitcher Hitting Only and build again.');
   }else{
    assignments.forEach((group,sessionIndex)=>group.forEach(index=>{
     const player=players[index],session=liveSessions[sessionIndex];
     session.hitters.push(player.name);
     schedule[player.name][session.block]={activity:'Hit Live',partner:session.pitcher};
    }));
    const hitCounts=new Map(players.map((player,index)=>[player.name,assignments.reduce((n,group)=>n+(group.includes(index)?1:0),0)]));
    liveHitterRepeats=players.filter(player=>(hitCounts.get(player.name)||0)>1).map(player=>player.name);
    if(liveHitterRepeats.length)fallbackWarnings.push(`${liveHitterRepeats.join(', ')} ${liveHitterRepeats.length===1?'will receive':'will each receive'} a second live-hitting session so every live block has at least two hitters.`);
   }
  }
  // Resolution 503: once an authoritative feasibility error exists, do not run
  // the expensive Front Toss/Machine exact-cover solver. Those station assignments
  // cannot repair a missing/insufficient Live plan; they only add combinatorial work
  // before the caller can open Practice Resolution. Return a minimal failed-plan
  // shape immediately and let the coach resolve the upstream constraint.
  if(feasibilityErrors.length){
   const blocks=times.map((time,index)=>{
    const assignments={};
    attendees.forEach(player=>{
     const entry=schedule[player.name][index]||{activity:'Drill'};
     const label=entry.partner?`${entry.activity} — ${entry.partner}`:entry.activity;
     (assignments[label]||(assignments[label]=[])).push(player.name);
    });
    return {...time,assignments};
   });
   const catcherLoads=catchers.map(catcher=>({name:catcher.name,liveBlocks:schedule[catcher.name].filter(entry=>entry?.activity==='Catch Live').length}));
   return {attendance:attendees.length,players:attendees,startTime,durationMinutes:duration,blockMinutes,times,schedule,blocks,liveSessions,liveHitterRepeats:[],pitcherRepeats:repeatedPitchers.map(player=>player.name),fallbackWarnings,frontTossBlocks:[],frontTossAssignments:[],drillStations:0,catcherLoads,warnings,feasibilityErrors:[...new Set(feasibilityErrors)]};
  }
  const liveBlocks=new Set(liveSessions.map(session=>session.block));
  const frontTossAssignments=[];
  // Resolution 498: Front Toss and Machine share the same remaining-open-block
  // resource. Solving Front Toss first and Machine second can falsely reject a
  // practice even when another valid Front Toss partition leaves Machine feasible.
  // The station solver below can therefore receive a continuation predicate: a
  // complete Front Toss partition is accepted only when the remaining schedule can
  // still satisfy Machine exactly once for every attendee.
  // Resolution 409: fixed-station assignment is a bounded deterministic pass.
  // Never search/retry the same 13-player state after catcher/live resolution.
  function assignStationGroups(playersToAssign,slots,eligible,frontTossFourLimit=0,acceptSolution=null){
   // Resolution 494: solve station grouping as a tiny bounded exact-cover problem
   // instead of greedily filling slots and trying to repair singles afterward.
   // The greedy repair could reject a valid Machine layout when Live/Front Toss had
   // already fragmented player availability. The supported roster tops out at
   // 14 attendees; the slot list is derived from the selected duration/grid.
   // Memoized search over the player bitmask is finite and complete for that state.
   const players=playersToAssign.slice(),count=players.length;
   if(!count)return Array.from({length:slots.length},()=>[]);
   const eligibleMasks=slots.map((slot,index)=>{
    let mask=0;
    players.forEach((player,playerIndex)=>{if(eligible(player,slot,index,[]))mask|=(1<<playerIndex)});
    return mask>>>0;
   });
   // This is an exact feasibility search over the finite player/slot state space.
   // Do not impose a node, attempt, or elapsed-time ceiling: reaching an arbitrary
   // budget is not evidence that a valid schedule is impossible. Memoization and
   // most-constrained-player selection prune equivalent and dead-end states.
   const fullMask=((1<<count)-1)>>>0,memo=new Set();
   const popcount=value=>{let n=value>>>0,c=0;while(n){n&=n-1;c++}return c};
   const combinations=(mask,size)=>{
    const bits=[];for(let i=0;i<count;i++)if(mask&(1<<i))bits.push(i);
    const out=[];
    const choose=(at,left,value)=>{if(left===0){out.push(value>>>0);return}for(let i=at;i<=bits.length-left;i++)choose(i+1,left-1,value|(1<<bits[i]))};
    choose(0,size,0);return out;
   };
   const search=(remaining,usedSlots,fourUsed)=>{
    if(!remaining)return [];
    const key=remaining+'|'+usedSlots+'|'+fourUsed;if(memo.has(key))return null;
    // Pick the most constrained remaining player. Slots are independent station
    // opportunities, not chronological steps: a later chosen group may legitimately
    // use an earlier block. Track used slots as a bitmask instead of forcing slot
    // indices to increase, which incorrectly discarded valid Machine partitions.
    let anchor=-1,anchorSlots=null;
    for(let playerIndex=0;playerIndex<count;playerIndex++)if(remaining&(1<<playerIndex)){
     const possible=[];for(let slotIndex=0;slotIndex<slots.length;slotIndex++)if(!(usedSlots&(1<<slotIndex))&&(eligibleMasks[slotIndex]&(1<<playerIndex))&&popcount(eligibleMasks[slotIndex]&remaining)>=2)possible.push(slotIndex);
     if(!possible.length){memo.add(key);return null}
     if(anchorSlots===null||possible.length<anchorSlots.length){anchor=playerIndex;anchorSlots=possible}
    }
    for(const slotIndex of anchorSlots){
     const available=(eligibleMasks[slotIndex]&remaining)>>>0;
     const sizes=fourUsed<frontTossFourLimit?[3,2,4]:[3,2];
     for(const size of sizes){
      if(popcount(available)<size)continue;
      const others=available&~(1<<anchor);
      for(const rest of combinations(others,size-1)){
       const groupMask=(rest|(1<<anchor))>>>0;
       // Group-level eligibility can depend on peers. Recheck each member against
       // the actual proposed group rather than assuming the empty-group mask is enough.
       const names=players.filter((_,i)=>groupMask&(1<<i)).map(player=>player.name);
       if(!players.every((player,i)=>!(groupMask&(1<<i))||eligible(player,slots[slotIndex],slotIndex,names.filter(name=>name!==player.name))))continue;
       const tail=search((remaining&~groupMask)>>>0,(usedSlots|(1<<slotIndex))>>>0,fourUsed+(size===4?1:0));
       if(tail)return [{slotIndex,names},...tail];
      }
     }
    }
    memo.add(key);return null;
   };
   let solution=search(fullMask,0,0);
   if(!solution)return null;
   const materialize=value=>{const assignments=Array.from({length:slots.length},()=>[]);value.forEach(({slotIndex,names})=>{assignments[slotIndex]=names});return assignments};
   if(!acceptSolution)return materialize(solution);
   if(acceptSolution(materialize(solution)))return materialize(solution);
   // A continuation-aware caller may reject an otherwise valid exact cover because
   // it consumes scarce blocks needed by the next mandatory station. Enumerate the
   // same bounded exact-cover tree while pruning rejected complete leaves.
   memo.clear();
   const searchAccepted=(remaining,usedSlots,fourUsed)=>{
    if(remaining===0){const value=current.slice();return acceptSolution(materialize(value))?value:null}
    const key=remaining+'|'+usedSlots+'|'+fourUsed+'|'+current.map(g=>g.slotIndex+':'+g.names.join(',')).sort().join(';');if(memo.has(key))return null;
    let anchor=-1,anchorSlots=null;
    for(let playerIndex=0;playerIndex<count;playerIndex++)if(remaining&(1<<playerIndex)){
     const possible=[];for(let slotIndex=0;slotIndex<slots.length;slotIndex++)if(!(usedSlots&(1<<slotIndex))&&(eligibleMasks[slotIndex]&(1<<playerIndex))&&popcount(eligibleMasks[slotIndex]&remaining)>=2)possible.push(slotIndex);
     if(!possible.length){memo.add(key);return null}
     if(anchorSlots===null||possible.length<anchorSlots.length){anchor=playerIndex;anchorSlots=possible}
    }
    for(const slotIndex of anchorSlots){
     const available=(eligibleMasks[slotIndex]&remaining)>>>0,sizes=fourUsed<frontTossFourLimit?[3,2,4]:[3,2];
     for(const size of sizes){
      if(popcount(available)<size)continue;
      const others=available&~(1<<anchor);
      for(const rest of combinations(others,size-1)){
       const groupMask=(rest|(1<<anchor))>>>0,names=players.filter((_,i)=>groupMask&(1<<i)).map(player=>player.name);
       if(!players.every((player,i)=>!(groupMask&(1<<i))||eligible(player,slots[slotIndex],slotIndex,names.filter(name=>name!==player.name))))continue;
       current.push({slotIndex,names});
       const tail=searchAccepted((remaining&~groupMask)>>>0,(usedSlots|(1<<slotIndex))>>>0,fourUsed+(size===4?1:0));
       if(tail)return tail;
       current.pop();
      }
     }
    }
    memo.add(key);return null;
   };
   const current=[];solution=searchAccepted(fullMask,0,0);return solution?materialize(solution):null;
  }
  const prePracticePlayers=activeAttendees.filter(player=>player.prePracticeComplete),reserveEarlyFront=prePracticePlayers.length>=2&&prePracticePlayers.length<=12;
  const frontTossCandidates=Array.from({length:BLOCK_COUNT},(_,block)=>block).filter(block=>shortTunnelPlan||!liveBlocks.has(block));
  const orderedFrontBlocks=frontTossCandidates.slice().sort((a,b)=>(a>=8?0:1)-(b>=8?0:1)||a-b),frontSlots=orderedFrontBlocks.flatMap(block=>[{block,lane:1},{block,lane:2}]);
  if(!feasibilityErrors.length){
   const eligibleFront=(player,slot)=>isOpen(player,slot.block)&&(!reserveEarlyFront||(player.prePracticeComplete?slot.block<2:slot.block>=2));
   const leavesMachineFeasible=frontGroups=>{
    const occupied=Object.fromEntries(activeAttendees.map(player=>[player.name,new Set()]));
    frontGroups.forEach((names,index)=>names.forEach(name=>occupied[name].add(frontSlots[index].block)));
    const machineSlots=Array.from({length:BLOCK_COUNT},(_,block)=>({block}));
    return !!assignStationGroups(machinePlayers,machineSlots,(player,slot)=>isOpen(player,slot.block)&&!occupied[player.name].has(slot.block)&&!(shortTunnelPlan&&liveBlocks.has(slot.block)&&frontGroups.some((g,i)=>g.length&&frontSlots[i].block===slot.block)),false,groups=>groups.every((names,block)=>!names.length||activeAttendees.filter(player=>isOpen(player,block)&&!occupied[player.name].has(block)).length-names.length!==1));
   };
   let frontGroups=assignStationGroups(activeAttendees,frontSlots,eligibleFront,0,leavesMachineFeasible);
   if(!frontGroups)frontGroups=assignStationGroups(activeAttendees,frontSlots,eligibleFront,1,leavesMachineFeasible);
   if(!frontGroups)frontGroups=assignStationGroups(activeAttendees,frontSlots,eligibleFront,2,leavesMachineFeasible);
   if(!frontGroups)feasibilityErrors.push('Front toss cannot be scheduled exactly once per player while keeping at least 2 players at every station, even after using the two allowed 4-player Front Toss groups.');
   else{
    frontGroups.forEach((names,index)=>{if(names.length===4){const slot=frontSlots[index];fallbackWarnings.push(`Block ${slot.block+1} uses 4 players at Front Toss Lane ${slot.lane}, an approved fallback when needed.`)}});
    frontGroups.forEach((names,index)=>names.forEach(name=>{const {block,lane}=frontSlots[index];schedule[name][block]={activity:`Front Toss Lane ${lane}`};frontTossAssignments.push({player:name,block,lane})}));
   }
  }
  const frontTossBlocks=[...new Set(frontTossAssignments.map(item=>item.block))].sort((a,b)=>a-b);
  if(!feasibilityErrors.length){
   const machineSlots=Array.from({length:BLOCK_COUNT},(_,block)=>({block}));
   const machineGroups=assignStationGroups(machinePlayers,machineSlots,(player,slot)=>isOpen(player,slot.block)&&!(shortTunnelPlan&&liveBlocks.has(slot.block)&&frontTossBlocks.includes(slot.block)),false,groups=>groups.every((names,block)=>!names.length||activeAttendees.filter(player=>isOpen(player,block)).length-names.length!==1));
   if(!machineGroups)feasibilityErrors.push('Machine cannot be scheduled exactly once per player in groups of 2–3 with the selected attendance and availability.');
   else machineGroups.forEach((names,index)=>names.forEach(name=>{schedule[name][machineSlots[index].block]={activity:'Machine'}}));
  }
  attendees.forEach(player=>{
   for(let block=0;block<BLOCK_COUNT;block++)if(schedule[player.name][block]===null)schedule[player.name][block]={activity:'Drill'};
  });
  for(let block=0;block<BLOCK_COUNT;block++){
   const drillPlayers=attendees.filter(player=>schedule[player.name][block].activity==='Drill');
   if(drillPlayers.length===1&&activeAttendees.length>1){
    const activities=attendees.map(player=>schedule[player.name][block].activity);
    if(activities.includes('Machine')){feasibilityErrors.push('A player would be left without a valid station in Block '+(block+1)+'. Machine Feed is not an allowed assignment.');continue}
    const support=activities.some(activity=>activity.startsWith('Front Toss'))?'Front Toss Support':liveSessions.some(session=>session.block===block)?'Live Pitching Support':'Equipment / Ball Reset';
    schedule[drillPlayers[0].name][block]={activity:support};
   }
  }
  // Drill numbering is also a single bounded pass. Station IDs persist across
  // blocks, but a player receives a station she has not already used whenever possible.
  const drillSlotsByPlayer=Object.fromEntries(attendees.map(player=>[player.name,schedule[player.name].map((entry,index)=>entry.activity==='Drill'?index:-1).filter(index=>index>=0)]));
  const drillPlayersByBlock=Array.from({length:BLOCK_COUNT},(_,block)=>attendees.filter(player=>schedule[player.name][block].activity==='Drill'));
  // Drill assignment is bounded by the number of practice blocks. Start with
  // the minimum station count, then increase only when the no-repeat constraint
  // cannot be satisfied. This restores the no-repeat guarantee without any
  // unbounded search: at most BLOCK_COUNT+1 deterministic passes are possible.
  let drillStations=Math.max(0,...Object.values(drillSlotsByPlayer).map(slots=>slots.length),...drillPlayersByBlock.map(list=>Math.ceil(list.length/3))),drillsAssigned=false;
  for(let pass=0;pass<=BLOCK_COUNT&&drillStations<=BLOCK_COUNT&&!drillsAssigned;pass++,drillStations++){
   attendees.forEach(player=>schedule[player.name].forEach(entry=>{if(entry.activity.startsWith('Drill #'))entry.activity='Drill'}));
   const usedByPlayer=Object.fromEntries(attendees.map(player=>[player.name,new Set()]));
   let failed=false;
   for(let block=0;block<BLOCK_COUNT&&!failed;block++){
    const drillPlayers=drillPlayersByBlock[block].slice().sort((a,b)=>drillSlotsByPlayer[b.name].length-drillSlotsByPlayer[a.name].length||a.name.localeCompare(b.name));
    if(!drillPlayers.length)continue;
    const groupSizes=drillPlayers.length===1?[1]:drillPlayers.length%2?[3,...Array((drillPlayers.length-3)/2).fill(2)]:Array(drillPlayers.length/2).fill(2);
    const groups=[];let cursor=0;
    for(const size of groupSizes){groups.push(drillPlayers.slice(cursor,cursor+size));cursor+=size}
    const available=Array.from({length:drillStations},(_,index)=>index);
    groups.sort((a,b)=>{
     const ao=available.filter(station=>a.every(player=>!usedByPlayer[player.name].has(station))).length;
     const bo=available.filter(station=>b.every(player=>!usedByPlayer[player.name].has(station))).length;
     return ao-bo;
    });
    for(const group of groups){
     const at=available.findIndex(station=>group.every(player=>!usedByPlayer[player.name].has(station)));
     if(at<0){failed=true;break}
     const station=available.splice(at,1)[0];
     group.forEach(player=>{usedByPlayer[player.name].add(station);schedule[player.name][block].activity=`Drill #${station+1}`});
    }
   }
   if(!failed){drillsAssigned=true;break}
  }
  if(!drillsAssigned)warnings.push('The drill stations could not be assigned without a repeat.');
  activeAttendees.forEach(player=>{
   if(!schedule[player.name].some(entry=>entry.activity.startsWith('Drill #'))){
    // A late/limited pitcher can legitimately spend every remaining open block on
    // required warm-up, Tee, Live, Machine and Front Toss. Those are all active
    // practice work; do not manufacture a Resolution solely because no numbered
    // open-area drill fits into the shortened attendance window.
    const limited=(player.availableFromBlock??0)>0||(player.availableUntilBlock??BLOCK_COUNT)<BLOCK_COUNT;
    if(limited||shortTunnelPlan)warnings.push(`${player.name} has no numbered drill station because required work fills the available practice blocks.`);
    else feasibilityErrors.push(`${player.name} cannot receive mandatory drill work with this attendance and live-pitching combination.`);
   }
  });
  const blocks=times.map((time,index)=>{
   const assignments={};
   attendees.forEach(player=>{
    const entry=schedule[player.name][index],label=entry.partner?`${entry.activity} — ${entry.partner}`:entry.activity;
    (assignments[label]||(assignments[label]=[])).push(player.name);
   });
   return {...time,assignments};
  });
  const catcherLoads=catchers.map(catcher=>({name:catcher.name,liveBlocks:schedule[catcher.name].filter(entry=>entry?.activity==='Catch Live').length}));
  return {attendance:attendees.length,players:attendees,startTime,durationMinutes:duration,blockMinutes,times,schedule,blocks,liveSessions,liveHitterRepeats,pitcherRepeats:repeatedPitchers.map(player=>player.name),fallbackWarnings,frontTossBlocks,frontTossAssignments,drillStations,catcherLoads,warnings,feasibilityErrors};
 }
 function validate(plan){
  const errors=[],BLOCK_COUNT=Number(plan?.times?.length)||DEFAULT_BLOCK_COUNT;
  if(!plan||BLOCK_COUNT<4||BLOCK_COUNT>MAX_BLOCK_COUNT)errors.push('Schedule has an unsupported number of practice blocks.');
  if(!plan||!Array.isArray(plan.players)||!plan.schedule||typeof plan.schedule!=='object'){errors.push('Practice roster or schedule data is invalid.');return [...new Set(errors)]}
  const duration=Number(plan.durationMinutes),blockMinutes=Number(plan.blockMinutes);
  if(!Number.isFinite(duration)||duration<60||duration>180||!Number.isFinite(blockMinutes)||blockMinutes<12||blockMinutes>15||Math.abs(blockMinutes*BLOCK_COUNT-duration)>1e-7||JSON.stringify(plan.times)!==JSON.stringify(blockTimes(plan.startTime,duration,blockMinutes)))errors.push('Practice blocks must be equal 12–15 minute intervals matching the requested duration.');
  const playerNames=plan.players.map(player=>player?.name).filter(Boolean);
  if(playerNames.length!==plan.players.length)errors.push('Every attending player must have a name before HotB can verify the practice.');
  if(new Set(playerNames).size!==playerNames.length)errors.push('Practice roster contains duplicate player names.');
  plan.players.forEach(player=>{
   const from=Number(player?.availableFromBlock??0),until=Number(player?.availableUntilBlock??BLOCK_COUNT);
   if(!Number.isInteger(from)||!Number.isInteger(until)||from<0||until<0||from>BLOCK_COUNT||until>BLOCK_COUNT||from>until)errors.push(`${player?.name||'An attendee'} has invalid practice availability.`);
  });
  const availablePlayers=plan.players.filter(player=>(player?.availableFromBlock??0)<(player?.availableUntilBlock??BLOCK_COUNT));
  const shortTunnelPlan=plan.durationMinutes===72&&availablePlayers.length===10;
  if(availablePlayers.length<2)errors.push('Practice must have at least two available players.');
  Object.entries(plan?.schedule||{}).forEach(([name,entries])=>{
   if(!Array.isArray(entries)){errors.push(`${name} has an invalid schedule.`);return}
   if(entries.length!==BLOCK_COUNT){errors.push(`${name} has an invalid number of practice blocks.`);return}
   if(entries.some(entry=>!entry?.activity))errors.push(`${name} has downtime while present.`);
   const player=plan?.players?.find(item=>item.name===name),from=player?.availableFromBlock||0,until=player?.availableUntilBlock??BLOCK_COUNT;
   entries.forEach((entry,index)=>{const shouldBeAbsent=index<from||index>=until;if(shouldBeAbsent&&entry?.activity!=='Not Present')errors.push(`${name} is scheduled in Block ${index+1} while unavailable.`);if(!shouldBeAbsent&&entry?.activity==='Not Present')errors.push(`${name} is marked Not Present in Block ${index+1} while available.`)});
   if(!player?.prePracticeComplete&&from<until&&entries[from]?.activity!=='Stretch')errors.push(`${name} must complete Warm-Up in the first attended block.`);
   if(!player?.prePracticeComplete&&from+1<until&&entries[from+1]?.activity!=='Tee Work')errors.push(`${name} must complete Tee Work in the second attended block.`);
   if(entries.some((entry,index)=>entry?.activity==='Tee Work'&&(player?.prePracticeComplete||index!==from+1)))errors.push(`${name} has Tee Work outside the one required tee block.`);
   if(from<until&&!(shortTunnelPlan&&(player?.canPitch||player?.canCatch))&&entries.filter(entry=>entry?.activity==='Machine').length!==1)errors.push(`${name} must complete Machine exactly once.`);
   if(from<until&&entries.filter(entry=>entry?.activity?.startsWith('Front Toss Lane')).length!==1)errors.push(`${name} must complete Front Toss exactly once.`);
   if(from<until&&!entries.some(entry=>entry?.activity?.startsWith('Drill #'))){
    const limited=from>0||until<BLOCK_COUNT;
    if(!limited&&!shortTunnelPlan)errors.push(`${name} is missing drill work.`);
   }
   const drillEntries=entries.filter(entry=>entry?.activity?.startsWith('Drill #')).map(entry=>entry.activity);
   if(new Set(drillEntries).size!==drillEntries.length)errors.push(`${name} repeats a drill station.`);
   const liveHitCount=entries.filter(entry=>entry?.activity==='Hit Live').length,expectedLiveHits=plan.liveHitterRepeats?.includes(name)?2:1;
   if(from<until&&plan.liveSessions?.length&&liveHitCount!==expectedLiveHits)errors.push(`${name} must complete live hitting exactly ${expectedLiveHits===1?'once':'twice'}.`);
  });
  Object.keys(plan?.schedule||{}).filter(name=>!(plan?.players||[]).some(player=>player.name===name)).forEach(name=>errors.push(`${name} is scheduled but is not in the attending-player list.`));
  (plan?.players||[]).forEach(player=>{
   if(!Object.prototype.hasOwnProperty.call(plan.schedule||{},player.name)){errors.push(`${player.name} is missing from the practice schedule.`);return}
   const entries=plan.schedule[player.name]||[];
   if(player.canPitch===false&&entries.some(entry=>entry?.activity==='Pitch Live'||entry?.activity==='Pitch Warm-Up'))errors.push(`${player.name} is Hitting Only but has pitching work assigned.`);
   if(player.canCatch===false&&entries.some(entry=>entry?.activity==='Catch Live'||entry?.activity==='Catch Warm-Up'))errors.push(`${player.name} is Not Catching but has catching work assigned.`);
   if(entries.filter(entry=>entry?.activity==='Catch Live').length>2)errors.push(`${player.name} catches more than two live blocks.`);
   if(entries.filter(entry=>entry?.activity==='Catch Warm-Up').length>1)errors.push(`${player.name} catches more than one pitching warm-up.`);
   if(player.isPitcher&&player.canPitch!==false&&player.requiresPitchWarmup===false&&entries.some(entry=>entry?.activity==='Pitch Warm-Up'))errors.push(`${player.name} is marked No Pitch Warm-Up but has pitching warm-up assigned.`);
   if(player.isCatcher&&player.canCatch===false&&entries.some(entry=>entry?.activity==='Catch Warm-Up'||entry?.activity==='Catch Live'))errors.push(`${player.name} is marked Not Catching but has catcher work assigned.`);
   entries.forEach((entry,block)=>{
    if(entry?.activity==='Pitch Warm-Up'){
     if(!player.isPitcher||player.canPitch===false||player.requiresPitchWarmup===false)errors.push(`${player.name} has Pitch Warm-Up in Block ${block+1} but is not eligible for pitching warm-up.`);
     if(block<(player.availableFromBlock??0)||block>=(player.availableUntilBlock??BLOCK_COUNT))errors.push(`${player.name} has Pitch Warm-Up in Block ${block+1} while unavailable.`);
     if(!entry.partner)errors.push(`${player.name}'s Pitch Warm-Up in Block ${block+1} is missing a catcher/coach partner.`);
     else if(entry.partner!=='Coach'){
      const partner=plan.players.find(item=>item.name===entry.partner),partnerEntry=plan.schedule?.[entry.partner]?.[block];
      if(!partner||!partner.isCatcher||partner.canCatch===false)errors.push(`${player.name}'s Pitch Warm-Up in Block ${block+1} uses an ineligible catcher.`);
      if(partnerEntry?.activity!=='Catch Warm-Up'||partnerEntry?.partner!==player.name)errors.push(`${player.name}'s Pitch Warm-Up in Block ${block+1} does not match the catcher's warm-up assignment.`);
     }
    }
    if(entry?.activity==='Catch Warm-Up'){
     if(!player.isCatcher||player.canCatch===false)errors.push(`${player.name} has Catch Warm-Up in Block ${block+1} but is not eligible to catch.`);
     if(block<(player.availableFromBlock??0)||block>=(player.availableUntilBlock??BLOCK_COUNT))errors.push(`${player.name} has Catch Warm-Up in Block ${block+1} while unavailable.`);
     const pitcher=plan.players.find(item=>item.name===entry.partner),pitcherEntry=plan.schedule?.[entry.partner]?.[block];
     if(!pitcher||!pitcher.isPitcher||pitcher.canPitch===false||pitcher.requiresPitchWarmup===false)errors.push(`${player.name}'s Catch Warm-Up in Block ${block+1} is not paired with an eligible pitcher.`);
     if(pitcherEntry?.activity!=='Pitch Warm-Up'||pitcherEntry?.partner!==player.name)errors.push(`${player.name}'s Catch Warm-Up in Block ${block+1} does not match the pitcher's warm-up assignment.`);
    }
   });
   if(player.requiresPitchWarmup&&plan.liveSessions?.some(session=>session.pitcher===player.name)){
    const warm=entries.findIndex(entry=>entry?.activity==='Pitch Warm-Up'),live=entries.findIndex(entry=>entry?.activity==='Pitch Live');
    if(warm<0||live<0||warm>=live||live-warm>2)errors.push(`${player.name}'s pitching warm-up is not within two blocks before live.`);
    const livePitchBlocks=entries.map((entry,index)=>entry?.activity==='Pitch Live'?index:-1).filter(index=>index>=0);
    if(livePitchBlocks.length===2&&livePitchBlocks[1]!==livePitchBlocks[0]+1)errors.push(`${player.name}'s two live pitching sessions must be consecutive.`);
   }
  });
  for(let block=0;block<BLOCK_COUNT;block++){
   const entries=Object.values(plan.schedule||{}).map(items=>items[block]);
   if(entries.filter(entry=>entry?.activity==='Pitch Warm-Up'&&entry?.partner==='Coach').length>1)errors.push(`Block ${block+1} assigns the warm-up coach to more than one pitcher.`);
   const machineCount=entries.filter(entry=>entry?.activity==='Machine').length;
   if(machineCount!==0&&(machineCount<2||machineCount>3))errors.push(`Block ${block+1} Machine must have 2–3 players.`);
   const frontCounts={};entries.filter(entry=>entry?.activity.startsWith('Front Toss Lane')).forEach(entry=>frontCounts[entry.activity]=(frontCounts[entry.activity]||0)+1);
   const frontFours=Object.values(frontCounts).filter(count=>count===4).length;
   if(Object.values(frontCounts).some(count=>count<2||count>4)||frontFours>2)errors.push(`Block ${block+1} each Front Toss lane must have 2–3 players, with at most two 4-player Front Toss groups allowed in the practice.`);
   if(shortTunnelPlan&&machineCount&&plan.liveSessions?.some(session=>session.block===block)&&Object.keys(frontCounts).length)errors.push(`Block ${block+1} exceeds two-tunnel capacity.`);
   if(!shortTunnelPlan&&plan.liveSessions?.some(session=>session.block===block)&&entries.some(entry=>entry?.activity.startsWith('Front Toss')))errors.push(`Block ${block+1} has Front Toss while live pitching is active.`);
   const namedEntries=(plan.players||[]).map(player=>({player,entry:plan.schedule?.[player.name]?.[block]}));
   namedEntries.forEach(({player,entry})=>{
    if(entry?.activity==='Machine Feed')errors.push(`${player.name} has Machine Feed in Block ${block+1} without an active Machine station; Machine Feed is not a valid player station.`);
    if(entry?.activity==='Front Toss Support'&&!namedEntries.some(item=>item.entry?.activity?.startsWith('Front Toss Lane')))errors.push(`${player.name} has Front Toss Support in Block ${block+1} without an active Front Toss station.`);
    if(entry?.activity==='Live Pitching Support'&&!(plan.liveSessions||[]).some(session=>Number(session.block)===block))errors.push(`${player.name} has Live Pitching Support in Block ${block+1} without an active live session.`);
    if(entry?.activity==='Equipment / Ball Reset'){
     const hasSupportedStation=namedEntries.some(item=>item.entry?.activity==='Machine'||item.entry?.activity?.startsWith('Front Toss Lane'))||(plan.liveSessions||[]).some(session=>Number(session.block)===block);
     if(hasSupportedStation)errors.push(`${player.name} is assigned Equipment / Ball Reset in Block ${block+1} even though a station support role is available.`);
    }
   });
   const drillCounts={};entries.filter(entry=>entry?.activity.startsWith('Drill #')).forEach(entry=>drillCounts[entry.activity]=(drillCounts[entry.activity]||0)+1);
   if(Object.values(drillCounts).some(count=>count>3||(count<2&&availablePlayers.length>1)))errors.push(`Block ${block+1} has a drill station without 2–3 players.`);
   if(Object.values(drillCounts).includes(1)&&Object.values(drillCounts).includes(3))errors.push(`Block ${block+1} must rebalance one- and three-player drill groups into two-player groups.`);
  }
  for(let block=0;block<BLOCK_COUNT;block++){
   const liveForBlock=(plan.liveSessions||[]).filter(session=>Number(session.block)===block);
   const liveRoleNames=new Set();
   liveForBlock.forEach(session=>{
    [session.pitcher,session.catcher,...(Array.isArray(session.hitters)?session.hitters:[])].filter(name=>name&&name!=='9Square'&&name!=='Coach').forEach(name=>{
     if(liveRoleNames.has(name))errors.push(`${name} is assigned to more than one live role/session in Block ${block+1}.`);
     liveRoleNames.add(name);
    });
   });
  }
  for(let block=0;block<BLOCK_COUNT;block++){
   const liveForBlock=(plan.liveSessions||[]).filter(session=>Number(session.block)===block);
   const scheduleLivePitchers=[],scheduleLiveCatchers=[],scheduleLiveHitters=[];
   (plan.players||[]).forEach(player=>{
    const activity=plan.schedule?.[player.name]?.[block]?.activity;
    if(activity==='Pitch Live')scheduleLivePitchers.push(player.name);
    if(activity==='Catch Live')scheduleLiveCatchers.push(player.name);
    if(activity==='Hit Live')scheduleLiveHitters.push(player.name);
   });
   scheduleLivePitchers.forEach(name=>{if(!liveForBlock.some(session=>session.pitcher===name))errors.push(`${name} has Pitch Live in Block ${block+1} without a matching live-session record.`)});
   scheduleLiveCatchers.forEach(name=>{if(!liveForBlock.some(session=>session.catcher===name))errors.push(`${name} has Catch Live in Block ${block+1} without a matching live-session record.`)});
   scheduleLiveHitters.forEach(name=>{if(!liveForBlock.some(session=>Array.isArray(session.hitters)&&session.hitters.includes(name)))errors.push(`${name} has Hit Live in Block ${block+1} without a matching live-session record.`)});
  }
  const totalFrontFours=Array.from({length:BLOCK_COUNT},(_,block)=>{const counts={};Object.values(plan.schedule||{}).map(items=>items[block]).filter(entry=>entry?.activity?.startsWith('Front Toss Lane')).forEach(entry=>counts[entry.activity]=(counts[entry.activity]||0)+1);return Object.values(counts).filter(count=>count===4).length}).reduce((a,b)=>a+b,0);
  if(totalFrontFours>2)errors.push('Practice uses more than two 4-player Front Toss groups.');
  (plan?.liveSessions||[]).forEach(session=>{
   const block=Number(session.block),hitters=Array.isArray(session.hitters)?session.hitters:[],pitcher=plan.players.find(player=>player.name===session.pitcher),catcher=plan.players.find(player=>player.name===session.catcher);
   if(!Number.isInteger(block)||block<0||block>=BLOCK_COUNT){errors.push('Live session has an invalid block assignment.');return}
   if(hitters.length<2||hitters.length>(shortTunnelPlan?4:3))errors.push(`Block ${block+1} must have 2–${shortTunnelPlan?4:3} live hitters.`);
   if(session.catcher==='Coach')errors.push(`Block ${block+1} assigns Coach as the live catcher.`);
   if(!session.pitcher)errors.push(`Block ${block+1} is missing a live pitcher.`);
   else if(session.pitcher==='Coach')errors.push(`Block ${block+1} assigns Coach as the live pitcher.`);
   else if(!pitcher)errors.push(`Block ${block+1} uses a live pitcher who is not attending.`);
   else{
    if(pitcher.canPitch===false||!pitcher.isPitcher)errors.push(`${pitcher.name} is not eligible to pitch live in Block ${block+1}.`);
    if(block<(pitcher.availableFromBlock??0)||block>=(pitcher.availableUntilBlock??BLOCK_COUNT))errors.push(`${pitcher.name} pitches live in Block ${block+1} while unavailable.`);
   }
   if(!session.catcher)errors.push(`Block ${block+1} is missing a live catcher.`);
   else if(session.catcher!=='9Square'&&session.catcher!=='Coach'){
    if(!catcher)errors.push(`Block ${block+1} uses a live catcher who is not attending.`);
    else{
     if(catcher.canCatch===false||!catcher.isCatcher)errors.push(`${catcher.name} is not eligible to catch live in Block ${block+1}.`);
     if(block<(catcher.availableFromBlock??0)||block>=(catcher.availableUntilBlock??BLOCK_COUNT))errors.push(`${catcher.name} catches live in Block ${block+1} while unavailable.`);
    }
   }
   const uniqueHitters=new Set(hitters);
   if(uniqueHitters.size!==hitters.length)errors.push(`Block ${block+1} repeats the same hitter in one live session.`);
   hitters.forEach(name=>{
    const hitter=plan.players.find(player=>player.name===name);
    if(name===session.pitcher)errors.push(`${name} cannot pitch and hit in the same live session in Block ${block+1}.`);
    if(name===session.catcher)errors.push(`${name} cannot catch and hit in the same live session in Block ${block+1}.`);
    if(!hitter)errors.push(`Block ${block+1} uses live hitter ${name} who is not attending.`);
    else if(block<(hitter.availableFromBlock??0)||block>=(hitter.availableUntilBlock??BLOCK_COUNT))errors.push(`${name} hits live in Block ${block+1} while unavailable.`);
   });
   if(session.pitcher&&session.catcher&&session.pitcher===session.catcher)errors.push(`${session.pitcher} cannot pitch and catch in the same live session in Block ${block+1}.`);
   const scheduledPitcher=plan.schedule?.[session.pitcher]?.[block]?.activity;
   if(session.pitcher&&session.pitcher!=='Coach'&&scheduledPitcher!=='Pitch Live')errors.push(`${session.pitcher}'s live-session record does not match Pitch Live in Block ${block+1}.`);
   if(session.catcher&&session.catcher!=='9Square'&&session.catcher!=='Coach'){
    const scheduledCatcher=plan.schedule?.[session.catcher]?.[block]?.activity;
    if(scheduledCatcher!=='Catch Live')errors.push(`${session.catcher}'s live-session record does not match Catch Live in Block ${block+1}.`);
   }
   hitters.forEach(name=>{
    const scheduledHitter=plan.schedule?.[name]?.[block]?.activity;
    if(scheduledHitter!=='Hit Live')errors.push(`${name}'s live-session record does not match Hit Live in Block ${block+1}.`);
   });
  });
  (plan.players||[]).forEach(player=>{
   const entries=plan.schedule?.[player.name]||[];
   entries.forEach((entry,block)=>{
    if(entry?.activity==='Pitch Live'){
     if(!player.isPitcher||player.canPitch===false)errors.push(`${player.name} has Pitch Live in Block ${block+1} but is not eligible to pitch.`);
     if(block<(player.availableFromBlock??0)||block>=(player.availableUntilBlock??BLOCK_COUNT))errors.push(`${player.name} has Pitch Live in Block ${block+1} while unavailable.`);
    }
    if(entry?.activity==='Catch Live'){
     if(!player.isCatcher||player.canCatch===false)errors.push(`${player.name} has Catch Live in Block ${block+1} but is not eligible to catch.`);
     if(block<(player.availableFromBlock??0)||block>=(player.availableUntilBlock??BLOCK_COUNT))errors.push(`${player.name} has Catch Live in Block ${block+1} while unavailable.`);
    }
    if(entry?.activity==='Hit Live'&&(block<(player.availableFromBlock??0)||block>=(player.availableUntilBlock??BLOCK_COUNT)))errors.push(`${player.name} has Hit Live in Block ${block+1} while unavailable.`);
   });
  });
  for(let block=0;block<BLOCK_COUNT;block++){
   const liveForBlock=(plan.liveSessions||[]).filter(session=>Number(session.block)===block);
   const scheduleRoles=(plan.players||[]).map(player=>({name:player.name,activity:plan.schedule?.[player.name]?.[block]?.activity})).filter(item=>['Pitch Live','Catch Live','Hit Live'].includes(item.activity));
   const expectedRoleCount=liveForBlock.reduce((sum,session)=>sum+1+(session.catcher&&session.catcher!=='9Square'&&session.catcher!=='Coach'?1:0)+(Array.isArray(session.hitters)?session.hitters.length:0),0);
   if(scheduleRoles.length!==expectedRoleCount)errors.push(`Block ${block+1} live-session role count does not match the practice schedule.`);
   const roleKeys=new Set();
   liveForBlock.forEach(session=>{
    if(session.pitcher&&session.pitcher!=='Coach')roleKeys.add('Pitch Live|'+session.pitcher);
    if(session.catcher&&session.catcher!=='9Square'&&session.catcher!=='Coach')roleKeys.add('Catch Live|'+session.catcher);
    (Array.isArray(session.hitters)?session.hitters:[]).forEach(name=>roleKeys.add('Hit Live|'+name));
   });
   scheduleRoles.forEach(item=>{if(!roleKeys.has(item.activity+'|'+item.name))errors.push(`${item.name} has ${item.activity} in Block ${block+1} without the exact matching live role.`)});
  }
  const pitcherBlockCounts={};
  (plan?.liveSessions||[]).filter(session=>session.pitcher&&session.pitcher!=='Coach').forEach(session=>pitcherBlockCounts[session.pitcher]=(pitcherBlockCounts[session.pitcher]||0)+1);
  Object.entries(pitcherBlockCounts).forEach(([name,count])=>{if(count>2)errors.push(`${name} exceeds the two-block live pitching limit.`)});
  return [...new Set(errors)];
 }

 // Lickel rules: equal-duration 12–15 minute blocks, optional Live, legal stations only.
 function rotationMinutes(duration){return preferredBlockMinutes(duration)}
 function lickelBuild(input,start='18:00',duration=120,opts={}){
  duration=Number(duration);const minutes=opts.blockMinutes||rotationMinutes(duration),B=minutes?Math.round(duration/minutes):0;
  const players=(input||[]).map(p=>({...p,canPitch:!!p.isPitcher&&p.canPitch!==false,canCatch:!!p.isCatcher&&p.canCatch!==false,requiresPitchWarmup:!!p.isPitcher&&p.canPitch!==false&&p.requiresPitchWarmup!==false,availableFromBlock:Number(p.availableFromBlock??0),availableUntilBlock:Number(p.availableUntilBlock??B),prePracticeComplete:!!p.prePracticeComplete}));
  const names=players.map(p=>p.name),N=names.length,errors=[];
  if(!preferredBlockMinutes(duration)||!minutes)errors.push('Choose a duration from 60–180 minutes that divides evenly into 12-, 13-, 14-, or 15-minute blocks.');
  if(N<8)errors.push('At least eight players are required.');
  if(players.some(p=>!Number.isInteger(p.availableFromBlock)||!Number.isInteger(p.availableUntilBlock)||p.availableFromBlock<0||p.availableUntilBlock>B||p.availableUntilBlock<=p.availableFromBlock))errors.push('Invalid player availability.');
  if(names.some(n=>!n||!String(n).trim())||new Set(names).size!==N)errors.push('Every player must have a unique name.');
  const times=minutes?equalTimes(start,duration,minutes):[],pitchers=players.filter(p=>p.canPitch),catchers=players.filter(p=>p.canCatch);
  const empty=()=>({rulesVersion:'lickel-dec14',attendance:N,players,startTime:start,durationMinutes:duration,blockMinutes:minutes,times,schedule:{},blocks:[],liveSessions:[],liveHitterRepeats:[],pitcherRepeats:[],fallbackWarnings:[],frontTossBlocks:[],frontTossAssignments:[],drillStations:0,catcherLoads:[],warnings:[],feasibilityErrors:errors});
  if(errors.length)return empty();
  for(const p of players){const needed=(p.prePracticeComplete?0:2)+2+(p.canPitch?1+Number(p.requiresPitchWarmup):0);if(p.availableUntilBlock-p.availableFromBlock<needed)errors.push(p.name+' needs at least '+needed+' attended blocks for required opening, Machine, Front Toss'+(p.canPitch?', and pitching work':'')+'.');}
  const machineSlots=Array.from({length:B},(_,b)=>players.filter(p=>b>=p.availableFromBlock+(p.prePracticeComplete?0:2)&&b<p.availableUntilBlock).length).reduce((n,k)=>n+Math.min(4,k),0);if(machineSlots<N)errors.push('Machine capacity is '+machineSlots+' player assignments for '+N+' required.');
  if(errors.length)return empty();
  const P=pitchers.length, maxPitch=P===1?3:2, eligible=N-(P===1?1:0);
  const index=new Map(names.map((n,i)=>[n,i])), pids=pitchers.map(p=>index.get(p.name)), cids=catchers.map(p=>index.get(p.name));
  const warm=p=>players[p].requiresPitchWarmup;
  const row=()=>Array(N).fill(null);
  const act=(activity,partner)=>partner?{activity,partner}:{activity};
  const count=(a,k)=>a.filter(x=>x?.activity===k).length;
  let best=null,bestScore=Infinity;
  const groupSizes=n=>{if(n===0)return [];if(n===1)return null;const g=[];while(n>4){g.push(3);n-=3}if(n===4)g.push(2,2);else g.push(n);return g};
  // Deterministic finite search over live loads, warm-up locations and tunnel layouts.
  // Station assignments use scarcity-aware ordering and alternate cyclic tie-breaks.
  function attempt(loads,first,reverse,seed,pattern,cap){
   const grid=Array.from({length:B},row),sessions=[],warnings=[],loadsC=Array(N).fill(0),loadsW=Array(N).fill(0);
   for(let i=0;i<N;i++){const p=players[i];for(let b=0;b<B;b++)if(b<p.availableFromBlock||b>=p.availableUntilBlock)grid[b][i]=act('Not Present');if(!p.prePracticeComplete){grid[p.availableFromBlock][i]=act('Stretch');grid[p.availableFromBlock+1][i]=act('Tee Work')}}
   let at=first;const sequence=reverse?pids.slice().reverse():pids.slice();
   for(const p of sequence){const l=loads[pids.indexOf(p)];for(let j=0;j<l;j++){if(at>=B||grid[at][p])return;grid[at][p]=act('Pitch Live');sessions.push({block:at,pitcher:names[p],catcher:'9Square',hitters:[]});at++}}
   for(const p of sequence){if(!warm(p))continue;const b=sessions.find(x=>x.pitcher===names[p]).block;let placed=false;
    for(const w of [b-1,b-2]){if(w<2||grid[w][p])continue;const c=cids.filter(c=>c!==p&&!grid[w][c]&&loadsW[c]<1).sort((a,b)=>loadsW[a]-loadsW[b])[0];if(c!==undefined){grid[w][p]=act('Pitch Warm-Up',names[c]);grid[w][c]=act('Catch Warm-Up',names[p]);loadsW[c]++;placed=true;break}}
    if(!placed)for(const w of [b-1,b-2]){if(w<2||grid[w][p])continue;const existing=grid[w].filter(x=>x?.activity==='Pitch Warm-Up');const live=sessions.find(x=>x.block===w);const coach=!existing.some(x=>x.partner==='Coach');const squares=existing.filter(x=>x.partner==='9Square').length+(live&&live.catcher==='9Square'?1:0);if(!coach&&squares>=2)continue;grid[w][p]=act('Pitch Warm-Up',coach?'Coach':'9Square');placed=true;break}
    if(!placed)return;
   }
   for(const x of sessions){const p=index.get(x.pitcher),b=x.block;const c=cids.filter(c=>c!==p&&!grid[b][c]&&loadsC[c]<2).sort((a,b)=>loadsC[a]-loadsC[b]||((a+seed)%N)-((b+seed)%N))[0];if(c!==undefined){x.catcher=names[c];grid[b][c]=act('Catch Live',x.pitcher);loadsC[c]++}grid[b][p].partner=x.catcher}
   const h=Array(N).fill(0),m=Array(N).fill(0),f=Array(N).fill(0),d=Array(N).fill(0);
   const tie=i=>(i+seed)%N;
   const free=b=>names.map((_,i)=>i).filter(i=>!grid[b][i]);
   const future=(i,b)=>grid.slice(b+1).filter(r=>!r[i]).length;
   const choose=(b,k,counters,other,limit)=>{const pool=free(b).filter(i=>counters[i]<limit).sort((a,z)=>counters[a]-counters[z]||future(a,b)-future(z,b)||other[a]-other[z]||tie(a)-tie(z));return pool.slice(0,k)};
   let fours=0,changes=0,last='',repeats=0;const front=[],config=[];
   for(let b=0;b<B;b++){
    const x=sessions.find(x=>x.block===b);
    if(x){const pool=free(b).filter(i=>h[i]<2);const missing=pool.filter(i=>!h[i]).length;let k=Math.min(cap,Math.max(2,missing),pool.length,pattern>=6?2:pattern>=3?3:4);if(k<2)return;const chosen=choose(b,k,h,m,2);if(chosen.length<2)return;for(const i of chosen){grid[b][i]=act('Hit Live',x.pitcher);x.hitters.push(names[i]);h[i]++}if(k===4)fours++}
    const open=free(b).length;if(!open){config.push('');continue}
    // Choose actual station configuration, preserving the two physical tunnels.
    // Front Toss uses tunnel 3; Live occupies tunnel 2 if Front Toss operates.
    const candidates=[];
    for(const M of [0,2,3,4])for(const F1 of [0,2,3,4])for(const F2 of [0,2,3,4]){
     if(M>cap||F2&&!F1||x&&M&&(F1||F2))continue;
     // A warm-up using a 9-square/coach/catcher needs a throwing lane; reserve
     // an otherwise unused tunnel when Live is not running, or the second tunnel.
     const W=grid[b].filter(e=>e?.activity==='Pitch Warm-Up').length;
     if((x?1:0)+(M?1:0)+(F1?1:0)>2)continue;
     const total=M+F1+F2,rest=open-total;if(rest<0||rest===1||!groupSizes(rest))continue;
     const mi=free(b).filter(i=>!m[i]).length,fi=free(b).filter(i=>!f[i]).length;
     const rem=B-b-1,needM=m.filter(v=>!v).length,needF=f.filter(v=>!v).length;
     const code=(M?'M':'')+(F1?'F':'')+(x?'L':'');
     const weight=pattern%3===0?2:pattern%3===1?3:0.8;
     const score= (Math.min(M,mi)*weight+Math.min(F1+F2,fi)*2)*(rem?10:25)
      -Math.max(0,M-mi)*7-Math.max(0,F1+F2-fi)*7
      -(M===4?2:0)-(F1===4?1:0)-(F2===4?1:0)
      -(last&&last!==code?2:0)+(rest>=2?1:0)
      -Math.max(0,needM-M-rem*4)*30-Math.max(0,needF-F1-F2-rem*8)*30;
     candidates.push({M,F1,F2,score,code});
    }
    candidates.sort((a,z)=>z.score-a.score||a.M-z.M||a.F1-z.F1);
    let selected=null;
    for(const q of candidates){
     const old=grid[b].slice(),mm=m.slice(),ff=f.slice();let ok=true;const fa=[];
     const order=pattern%2?[['F',q.F1,1],['F',q.F2,2],['M',q.M,0]]:[['M',q.M,0],['F',q.F1,1],['F',q.F2,2]];
     for(const [type,k,lane] of order){if(!k)continue;const counter=type==='M'?m:f,other=type==='M'?f:m;const chosen=choose(b,k,counter,other,2);if(chosen.length!==k){ok=false;break}for(const i of chosen){counter[i]++;grid[b][i]=act(type==='M'?'Machine':'Front Toss Lane '+lane);if(type==='F')fa.push({player:names[i],block:b,lane})}}
     if(ok){selected=q;front.push(...fa);break}grid[b]=old;mm.forEach((v,i)=>m[i]=v);ff.forEach((v,i)=>f[i]=v);
    }
    if(!selected)return;
    if(last&&selected.code!==last)changes++;if(selected.code)last=selected.code;config.push(selected.code);
    fours+=Number(selected.M===4);
    const remain=free(b).sort((a,z)=>d[a]-d[z]||tie(a)-tie(z));const sizes=groupSizes(remain.length);if(!sizes)return;
    let cursor=0;const used=new Set();
    for(const size of sizes){const members=remain.slice(cursor,cursor+size);cursor+=size;let id=1;const prior=i=>new Set(grid.slice(0,b).map(r=>r[i]?.activity));while(used.has(id)||members.some(i=>prior(i).has('Drill #'+id)))id++;used.add(id);for(const i of members){grid[b][i]=act('Drill #'+id);d[i]++}}
   }
   if(m.some(v=>!v)||f.some(v=>!v))return;
   const missed=h.filter((v,i)=>!v&&!(P===1&&pids.includes(i))).length;
   const noDrill=d.filter(v=>!v).length;
   const score=(P?missed:0)*10000+noDrill*1000+loads.reduce((a,v)=>a+v-1,0)*20+fours*5+changes*3+m.reduce((a,v)=>a+Math.max(0,v-1),0)+f.reduce((a,v)=>a+Math.max(0,v-1),0);
   if(score>=bestScore)return;bestScore=score;
   if(P&&missed)warnings.push('No Live hitting opportunity: '+names.filter((_,i)=>!h[i]&&!(P===1&&pids.includes(i))).join(', '));
   if(noDrill)warnings.push('No numbered drill: '+names.filter((_,i)=>!d[i]).join(', '));
   const schedule=Object.fromEntries(names.map((n,i)=>[n,grid.map(r=>r[i])]));
   const blocks=times.map((t,b)=>{const assignments={};names.forEach((n,i)=>{const e=grid[b][i],label=e.partner?e.activity+' — '+e.partner:e.activity;(assignments[label]||=[]).push(n)});return {...t,assignments}});
   best={...empty(),schedule,blocks,liveSessions:sessions,liveHitterRepeats:names.filter((_,i)=>h[i]>1),pitcherRepeats:pids.filter((_,i)=>loads[i]>1).map(i=>names[i]),frontTossAssignments:front,frontTossBlocks:[...new Set(front.map(x=>x.block))],drillStations:Math.max(0,...grid.flat().map(e=>Number(e?.activity?.match(/^Drill #(\d+)$/)?.[1])||0)),catcherLoads:cids.map(i=>({name:names[i],liveBlocks:loadsC[i]})),warnings,fallbackWarnings:warnings.slice(),tunnelConfigurations:config};
  }
  const loadVectors=[];function gen(a){if(a.length===P){loadVectors.push(a);return}for(let k=1;k<=maxPitch;k++)gen([...a,k])}gen([]);
  loadVectors.sort((a,b)=>{const sum=x=>x.reduce((n,k)=>n+k,0);return Math.abs(sum(a)-Math.max(P,Math.ceil(eligible/3)))-Math.abs(sum(b)-Math.max(P,Math.ceil(eligible/3)))||sum(a)-sum(b)});
  for(const loads of loadVectors){const total=loads.reduce((a,b)=>a+b,0);for(let first=P?3:2;first<=Math.max(2,B-total);first++){if(P&&first+total>B)continue;for(const cap of [3,4])for(const reverse of [false,true])for(let seed=0;seed<N;seed++)for(let pattern=0;pattern<9;pattern++){attempt(loads,first,reverse,seed,pattern,cap);if(best)return best}if(!P)break}}

  // Short rotations: jointly vary warm-up, catcher, and hitting assignments.
  // A constructive search is used only after the normal rotation search fails.
  if(!best&&P&&B>=3+P){
   let state=2166136261;const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
   const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
   // Enumerate seeded alternatives; successful rotations are independently audited.
   for(let trial=0;trial<20000;trial++){
    const grid=Array.from({length:B},row),sessions=[],loadsC=Array(N).fill(0),loadsW=Array(N).fill(0);
    for(let i=0;i<N;i++){const p=players[i];for(let b=0;b<B;b++)if(b<p.availableFromBlock||b>=p.availableUntilBlock)grid[b][i]=act('Not Present');if(!p.prePracticeComplete){grid[p.availableFromBlock][i]=act('Stretch');grid[p.availableFromBlock+1][i]=act('Tee Work')}}
    const order=shuffle(pids),first=3+Math.floor(rand()*(B-P-2));let ok=true;
    for(let j=0;j<P;j++){const p=order[j],b=first+j;if(grid[b][p]){ok=false;break}grid[b][p]=act('Pitch Live','9Square');sessions.push({block:b,pitcher:names[p],catcher:'9Square',hitters:[]})}if(!ok)continue;
    for(const x of sessions){const p=index.get(x.pitcher);if(!warm(p))continue;let placed=false;for(const b of shuffle([x.block-1,x.block-2])){if(b<2||grid[b][p])continue;
     const c=shuffle(cids).find(i=>i!==p&&!grid[b][i]&&loadsW[i]<1);const w=grid[b].filter(e=>e?.activity==='Pitch Warm-Up'),live=sessions.some(z=>z.block===b);
     if(c!==undefined&&rand()<0.5){grid[b][p]=act('Pitch Warm-Up',names[c]);grid[b][c]=act('Catch Warm-Up',names[p]);loadsW[c]++;placed=true;break}
     if(!w.some(e=>e.partner==='Coach')){grid[b][p]=act('Pitch Warm-Up','Coach');placed=true;break}
     if(w.filter(e=>e.partner==='9Square').length+Number(live)<2){grid[b][p]=act('Pitch Warm-Up','9Square');placed=true;break}
    }if(!placed){ok=false;break}}
    if(!ok)continue;
    for(const x of shuffle(sessions)){const p=index.get(x.pitcher),b=x.block,c=shuffle(cids).find(i=>i!==p&&!grid[b][i]&&loadsC[i]<2);if(c!==undefined){x.catcher=names[c];grid[b][c]=act('Catch Live',x.pitcher);loadsC[c]++;grid[b][p].partner=x.catcher}}
    const h=Array(N).fill(0),m=Array(N).fill(0),f=Array(N).fill(0),d=Array(N).fill(0),front=[],config=[];let fours=0,changes=0,last='';
    for(let b=0;b<B;b++){const x=sessions.find(z=>z.block===b),pool=names.map((_,i)=>i).filter(i=>!grid[b][i]),n=pool.length,choices=[];
     for(const M of [0,2,3,4])for(const F of [0,2,3,4,5,6,7,8])for(const H of x?[2,3,4]:[0]){if(x&&M&&F||M+F+H>n||n-M-F-H===1)continue;
      const missM=m.filter(v=>!v).length,missF=f.filter(v=>!v).length,left=B-b-1;
      if(missM-M>left*4||missF-F>left*8)continue;
      const value=Math.min(M,pool.filter(i=>!m[i]).length)*3+Math.min(F,pool.filter(i=>!f[i]).length)*2+Math.min(H,pool.filter(i=>!h[i]).length)*2+rand()*12;
      choices.push({M,F,H,value})}
     choices.sort((a,z)=>z.value-a.value);let placed=false;
     for(const q of choices){let avail=pool.slice(),groups={},good=true;for(const [type,k,counter] of shuffle([['M',q.M,m],['F',q.F,f],['H',q.H,h]])){const g=shuffle(avail).filter(i=>counter[i]<2).sort((i,j)=>counter[i]-counter[j]).slice(0,k);if(g.length!==k){good=false;break}groups[type]=g;avail=avail.filter(i=>!g.includes(i))}
      if(!good)continue;
      const sz=groupSizes(avail.length);if(!sz)continue;
      for(const i of groups.M){m[i]++;grid[b][i]=act('Machine')}
      for(const i of groups.H){h[i]++;grid[b][i]=act('Hit Live',x.pitcher);x.hitters.push(names[i])}
      const fg=groups.F,split=fg.length<=4?[fg]:[fg.slice(0,Math.ceil(fg.length/2)),fg.slice(Math.ceil(fg.length/2))];
      split.forEach((g,l)=>g.forEach(i=>{f[i]++;grid[b][i]=act('Front Toss Lane '+(l+1));front.push({player:names[i],block:b,lane:l+1})}));
      let cursor=0;const used=new Set();for(const size of sz){const members=avail.slice(cursor,cursor+size);cursor+=size;let id=1;while(used.has(id)||members.some(i=>grid.slice(0,b).some(r=>r[i]?.activity==='Drill #'+id)))id++;used.add(id);for(const i of members){grid[b][i]=act('Drill #'+id);d[i]++}}
      fours+=Number(q.M===4)+Number(q.H===4);const code=(q.M?'M':'')+(q.F?'F':'')+(x?'L':'');if(last&&last!==code)changes++;last=code;config[b]=code;placed=true;break
     }if(!placed){ok=false;break}
    }
    if(!ok||m.some(v=>!v)||f.some(v=>!v))continue;
    const missed=names.filter((_,i)=>!h[i]&&!(P===1&&pids.includes(i))),noDrill=names.filter((_,i)=>!d[i]),warnings=[];
    if(missed.length)warnings.push('No Live hitting opportunity: '+missed.join(', '));if(noDrill.length)warnings.push('No numbered drill: '+noDrill.join(', '));
    const score=missed.length*10000+noDrill.length*1000+fours*5+changes*3;if(score>=bestScore)continue;
    const schedule=Object.fromEntries(names.map((n,i)=>[n,grid.map(r=>r[i])])),blocks=times.map((t,b)=>{const assignments={};names.forEach((n,i)=>{const e=grid[b][i],label=e.partner?e.activity+' — '+e.partner:e.activity;(assignments[label]||=[]).push(n)});return {...t,assignments}});
    const candidate={...empty(),schedule,blocks,liveSessions:sessions,liveHitterRepeats:names.filter((_,i)=>h[i]>1),pitcherRepeats:[],frontTossAssignments:front,frontTossBlocks:[...new Set(front.map(x=>x.block))],drillStations:Math.max(0,...grid.flat().map(e=>Number(e?.activity?.match(/^Drill #(\d+)$/)?.[1])||0)),catcherLoads:cids.map(i=>({name:names[i],liveBlocks:loadsC[i]})),warnings,fallbackWarnings:warnings.slice(),tunnelConfigurations:config};
    if(lickelValidate(candidate).length)continue;best=candidate;bestScore=score;
    if(!missed.length&&!noDrill.length)break;
   }
  }
  if(best)return best;
  errors.push('No valid rotation found with the selected attendance, duration and legal station capacities. Change setup or approve an additional block.');return empty();
 }

 // An extension is a proposal, never an automatic change to the booked duration.
 function lickelResolutions(input,start,duration,opts={}){
  const base=lickelBuild(input,start,duration,opts),valid=p=>!p.feasibilityErrors.length&&!lickelValidate(p).length;
  if(valid(base))return {base,options:[]};
  const ids=input.filter(p=>p.isPitcher&&p.canPitch!==false).map(p=>p.name),count=base.times.length||(Number(duration)/rotationMinutes(duration)),options=[];
  function* subsets(k,at=0,selected=[]){if(!k){yield selected;return}for(let i=at;i<=ids.length-k;i++)yield* subsets(k-1,i+1,[...selected,ids[i]])}
  for(const extend of [false,true]){
   const durations=extend?[12,13,14,15].map(d=>Number(duration)+d).filter(d=>d<=180&&d/(count+1)>=12&&d/(count+1)<=15):[Number(duration)];
   for(let k=extend?0:1;k<=ids.length;k++){
    const verifiedAtMinimum=[];
    for(const switched of subsets(k)){
     for(const next of durations){
      const players=input.map(p=>({...p,...(switched.includes(p.name)?{canPitch:false,requiresPitchWarmup:false}:{}),...(extend&&p.availableUntilBlock==null?{availableUntilBlock:count+1}:{})}));
      const blocks=extend?count+1:count;
      if(players.filter(p=>p.isPitcher&&p.canPitch!==false).length>blocks-3)continue;
      const plan=lickelBuild(players,start,next,{...opts,blockMinutes:next/blocks});
      if(!valid(plan))continue;
      verifiedAtMinimum.push({requiresApproval:true,switchedPitchers:switched,addedBlocks:Number(extend),addedMinutes:next-duration,plan});
     }
    }
    // Return every verified identity combination at the smallest pitcher
    // reduction for this resolution type. The coach must not be shown only
    // the first combination found by iteration order.
    if(verifiedAtMinimum.length){options.push(...verifiedAtMinimum);break}
   }
  }
  return {base,options};
 }
 function lickelExtension(input,start,duration,opts={}){
  const base=lickelBuild(input,start,duration,opts);
  if(!base.feasibilityErrors.length&&!lickelValidate(base).length)return {base,extension:null};
  const count=base.times.length||(Number(duration)/rotationMinutes(duration));
  for(let delta=12;delta<=15;delta++){
   const next=Number(duration)+delta,minutes=next/(count+1);
   if(next>180||minutes<12||minutes>15)continue;
   if(input.filter(p=>p.isPitcher&&p.canPitch!==false).length>count-2)continue;
   const candidate=lickelBuild(input,start,next,{...opts,blockMinutes:minutes});
   if(!candidate.feasibilityErrors.length&&!lickelValidate(candidate).length)return {base,extension:{requiresApproval:true,addedMinutes:delta,plan:candidate}};
  }
  return {base,extension:null};
 }
 function equalTimes(start='18:00',duration=120,minutes=rotationMinutes(Number(duration))){const m=minutes;if(!m)return [];const [h,n]=start.split(':').map(Number),base=h*60+n;const label=v=>{v=(v+1440)%1440;const sec=Math.round(v*60),h=Math.floor(sec/3600);return (h%12||12)+':'+String(Math.floor(sec/60)%60).padStart(2,'0')+(sec%60?':'+String(sec%60).padStart(2,'0'):'')+(h<12?'a':'p')};return Array.from({length:Math.round(duration/m)},(_,i)=>({block:i+1,start:label(base+i*m),end:label(base+(i+1)*m)}))}
 function lickelValidate(plan){
  const e=[],players=plan.players||[],names=players.map(p=>p.name),B=plan.times?.length||0,S=plan.schedule||{},sessions=plan.liveSessions||[],P=players.filter(p=>p.canPitch);
  if(players.length<8||new Set(names).size!==names.length||names.some(n=>!n))e.push('Invalid attendance.');
  if(!(plan.blockMinutes>=12&&plan.blockMinutes<=15)||Math.abs(B*plan.blockMinutes-plan.durationMinutes)>1e-7||JSON.stringify(plan.times)!==JSON.stringify(equalTimes(plan.startTime,plan.durationMinutes,plan.blockMinutes)))e.push('Unequal or invalid blocks.');
  for(const p of players){const a=S[p.name]||[];if(a.length!==B||a.some(x=>!x?.activity))e.push(p.name+': incomplete schedule.');const from=p.availableFromBlock??0,until=p.availableUntilBlock??B;if(!Number.isInteger(from)||!Number.isInteger(until)||from<0||until>B||until<=from||a.some((x,b)=>(x?.activity==='Not Present')!==(b<from||b>=until)))e.push(p.name+': invalid availability assignments.');if(!p.prePracticeComplete&&(a[from]?.activity!=='Stretch'||a[from+1]?.activity!=='Tee Work'))e.push(p.name+': missing opening work.');for(const k of ['Stretch','Tee Work'])if(a.filter(x=>x?.activity===k).length>1)e.push(p.name+': repeated opening work.');if(!a.some(x=>x?.activity==='Machine')||!a.some(x=>x?.activity?.startsWith('Front Toss Lane')))e.push(p.name+': missing Machine or Front Toss.');
   const live=a.map((x,i)=>x?.activity==='Pitch Live'?i:-1).filter(i=>i>=0);if(p.canPitch?(!live.length||live.length>(P.length===1?3:2)||live.some((b,i)=>i&&b!==live[i-1]+1)):live.length)e.push(p.name+': invalid pitching load.');
   if(p.requiresPitchWarmup&&live.length&&!a.slice(Math.max(0,live[0]-2),live[0]).some(x=>x?.activity==='Pitch Warm-Up'))e.push(p.name+': missing pitching warm-up.');
   if(!p.canCatch&&a.some(x=>x?.activity==='Catch Live'||x?.activity==='Catch Warm-Up'))e.push(p.name+': ineligible catching.');
   if(a.filter(x=>x?.activity==='Catch Live').length>2||a.filter(x=>x?.activity==='Catch Warm-Up').length>1)e.push(p.name+': excessive catching.');
  }
  for(let b=0;b<B;b++){const groups={},rows=names.map(n=>S[n]?.[b]);for(const x of rows){const k=x?.activity;if(!k)continue;if(!/^(Not Present|Stretch|Tee Work|Machine|Front Toss Lane [12]|Drill #[1-9]\d*|Pitch Live|Catch Live|Hit Live|Pitch Warm-Up|Catch Warm-Up)$/.test(k))e.push('Invalid station: '+k);groups[k]=(groups[k]||0)+1}
   for(const [k,n] of Object.entries(groups))if(/^(Machine|Front Toss Lane|Drill #)/.test(k)&&(n<2||n>4))e.push('Invalid group '+k+' in block '+(b+1));
   const live=sessions.filter(x=>x.block===b);if(live.length>1)e.push('Multiple Live sessions.');if(live.length+Number(!!groups.Machine)+Number(!!(groups['Front Toss Lane 1']||groups['Front Toss Lane 2']))>2)e.push('Tunnel capacity exceeded.');
   if(rows.filter(x=>x?.activity==='Pitch Warm-Up'&&x.partner==='Coach').length>1||rows.filter(x=>x?.activity==='Pitch Warm-Up'&&x.partner==='9Square').length+live.filter(x=>x.catcher==='9Square').length>2)e.push('Warm-up equipment capacity exceeded.');
   for(const x of live){const roles=[x.pitcher,...(x.catcher==='9Square'?[]:[x.catcher]),...x.hitters];if(new Set(roles).size!==roles.length||roles.some(n=>!names.includes(n))||x.hitters.length<2||x.hitters.length>4||S[x.pitcher]?.[b]?.activity!=='Pitch Live'||x.catcher!=='9Square'&&S[x.catcher]?.[b]?.activity!=='Catch Live'||x.hitters.some(n=>S[n]?.[b]?.activity!=='Hit Live'))e.push('Invalid Live roles in block '+(b+1));}
   for(const n of names){const x=S[n]?.[b];if(x?.activity==='Pitch Warm-Up'&&!['Coach','9Square'].includes(x.partner)&&(S[x.partner]?.[b]?.activity!=='Catch Warm-Up'||S[x.partner]?.[b]?.partner!==n))e.push('Warm-up partner mismatch.');if(['Pitch Live','Catch Live','Hit Live'].includes(x?.activity)&&!live.some(l=>x.activity==='Pitch Live'?l.pitcher===n:x.activity==='Catch Live'?l.catcher===n:l.hitters.includes(n)))e.push('Unmatched Live role.')}
  }return [...new Set(e)];
 }

 return {BLOCK_COUNT:DEFAULT_BLOCK_COUNT,DEFAULT_BLOCK_COUNT,MAX_BLOCK_COUNT,BLOCK_MINUTES,validDuration,preferredBlockMinutes,supportedDurations,extensionDetails,blockTimes,buildSchedule,validate,rotationMinutes,equalTimes,lickelBuild,lickelValidate,lickelExtension,lickelResolutions};
});
