'use strict';
// PBF_JSCAD_MODELING=... node tests/traffic-09352.cjs . permissive wide mpc 417 48
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.');
const {S,cross}=require('./tw-fixture-09352.cjs')(root);
const [trafficMode='permissive',width='original',mode='mpc',seedStr='417',numStr='48']=process.argv.slice(3);
const seed=Number(seedStr),widenRoads=width==='wide';
const M=require(root+'/junction/models.js');
require(root+'/junction/version.js');
M.configure(require(process.env.PBF_JSCAD_MODELING?path.resolve(process.env.PBF_JSCAD_MODELING):'@jscad/modeling'));
const mix={car:35,motorcycle:50,bus:10,truck:5},angles=[0,68,180,248];
const models=Object.fromEntries(Object.keys(mix).map(id=>[id,M.build(id)]));
const round=x=>+x.toFixed(2);
function overlap(a,b){
 const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z;
 if(x*x+z*z>((Math.hypot(a.length,a.width)+Math.hypot(b.length,b.width))/2)**2)return false;
 for(const q of [a,b])for(const t of [q.pose.yaw,q.pose.yaw+Math.PI/2]){
   const radius=v=>(Math.abs(Math.cos(t-v.pose.yaw))*v.length+Math.abs(Math.sin(t-v.pose.yaw))*v.width)/2;
   if(Math.abs(x*Math.sin(t)+z*Math.cos(t))>=radius(a)+radius(b)-1e-6)return false;
 }
 return true;
}
// Demand-controlled comparison. Draw independent schedules once.
// Set the public mix for each entry when it reads the demand profile.
// Advance its OD and type only after admission, including backlog retries.
// Reject any trial with a changed order.

function demand(entryIndex){
 let n=seed+entryIndex*100;
 function roll(){n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
 return Array.from({length:Math.max(24,Number(numStr)/4)},()=>{
  const r=roll();
  return [r<.35?'car':r<.85?'motorcycle':r<.95?'bus':'truck',Math.floor(roll()*3)];
 });
}
function run(count){
 const j=cross({angles,widenRoads,trafficMode}),s=S.create(j,{seed,pedestrianMode:'none',signalMode:mode,vehicleMix:mix,geometryMode:'JSCAD',model:id=>models[id]});
 const group=new Map(j.signalGroups.flatMap(g=>g.movementIds.map(id=>[id,g])));
 const plans=j.entryPoints.filter(e=>e.id.startsWith('in-')).map((e,i)=>{
    assert(s.scheduleEvent({entryId:e.id,metric:'vehicle',count,duration:300,start:0}));
    return {e,paths:[...s.routes.get(e.id)].sort((a,b)=>a.exitId.localeCompare(b.exitId)),list:demand(i),joined:[]};
 });
 function nextOD(p){
    const pick=p.list[p.joined.length]?.[1];
    if(pick==null)return;
    assert.equal(p.paths.length,3);
    p.e.od={'weekday:vehicle':Object.fromEntries(p.paths.map((r,k)=>[r.exitId,+(k===pick)]))};
 }
 for(const p of plans){
   nextOD(p);
   const profile=p.e.profiles['weekday:vehicle'];
   Object.defineProperty(p.e.profiles,'weekday:vehicle',{enumerable:true,get(){
     const id=p.list[p.joined.length]?.[0];
     if(id)s.setVehicleMix(Object.fromEntries(Object.keys(mix).map(t=>[t,+(t===id)])));
     return profile;
   }});
 }
 const overlaps=new Set,wrong=[],finished=[],trace=new WeakMap;
 let worst=null,mismatch=0;const laneUse={};
 const leftMoto={admitted:0,crossed:0,straightOnlyTicks:0,peakStopTicks:0};
 const isLeft=new WeakSet;
 let longest=0,greenWait=0,delay=0,tick;
 for(tick=1;tick<=12000;tick++){
  s.step(1,false);
  const cars=s.agents;
  const colors=j.signalGroups.map(g=>s.mainSignal(g));
  if(colors[0]!==colors[2]||colors[1]!==colors[3]||colors[0]==='green'&&colors[1]==='green')mismatch++;
  for(let i=0;i<cars.length;i++){
    const a=cars[i],z=a.route.zones[0],g=group.get(z?.movementId);
    // MOBIL may replace an already discharged route with just the exit lane.
    if(!z)assert(trace.get(a)?.entered,'movement disappeared before the line');
    if(!trace.has(a)){
      const m=j.movements.find(m=>m.id===z.movementId),l=j.lanes.find(l=>l.id===m.fromLane);
      if(a.type==='motorcycle'&&m.turn==='left'){isLeft.add(a);leftMoto.admitted++}
      if(a.type==='motorcycle'){const id=m.turn+'-'+(l.laneCount>1?(l.outer?'outer':'inner'):'single');laneUse[id]=(laneUse[id]||0)+1}
      const p=plans.find(p=>p.e.id===a.entryId),expected=p.list[p.joined.length];
      assert.equal(a.type,expected[0]);assert.equal(a.route.exitId,p.paths[expected[1]].exitId);
      p.joined.push([a.type,a.route.exitId]);nextOD(p);
    }
    const d=z?z.stop-a.progress-a.length/2:-Infinity;
    const live=trace.get(a)||{slow:0,hold:0,entered:false};
    if(!live.entered&&d< -1e-7){
      live.entered=true;if(isLeft.has(a))leftMoto.crossed++;
      const color=s.movementState(g,z.movementId);
      if(color!=='green')wrong.push([tick,a.id,color]);
    }
    for(let k=0;k<i;k++)if(overlap(a,cars[k]))overlaps.add([cars[k].id,a.id].sort().join('-'));
    if(a.speed<.2)delay++;
    live.slow=a.speed<.2?live.slow+1:0;
    live.hold=live.slow&&d>=0&&d<=1&&s.movementState(g,z.movementId)==='green'?live.hold+1:0;
    if(isLeft.has(a)&&live.slow&&!live.entered){
      leftMoto.peakStopTicks=Math.max(leftMoto.peakStopTicks,live.slow);
      if(d<=1&&s.mainSignal(g)==='green'&&s.movementState(g,z.movementId)==='red')leftMoto.straightOnlyTicks++;
    }
    if(live.slow){
      if(live.slow===1)live.stats={};
      const reason=a.blockReason||'unspecified';
      live.stats[reason]=(live.stats[reason]||0)+1;
      if(live.slow>longest)worst={id:a.id,type:a.type,entry:a.entryId,movement:z?.movementId,bumperM:z?round(d):null,
        firstTick:tick-live.slow+1,lastTick:tick,reasonTicks:live.stats};
    }
    longest=Math.max(longest,live.slow);
    greenWait=Math.max(greenWait,live.hold);
    trace.set(a,live);
  }
  if(tick%600===0){
    const st=s.stats();finished.push(st.done);
    if(tick>=3600&&st.requested===st.done)break;
  }
 }
 const {requested,done,incidents,spawned,unroutable,vehicleCounts}=s.stats();
 assert.equal(requested,count*4);
 return {laneUse,mismatch,leftMoto,order:plans.map(p=>p.joined),worst,count,requested,done,unmet:requested-done,incidents,spawned,unroutable,vehicleCounts,finishedByMinute:finished,
   longestContinuousStop:round(longest*S.DT),longestGreenStopWithin1m:round(greenWait*S.DT),stopVehicleSeconds:round(delay*S.DT),
   overlapPairs:[...overlaps],nonGreenEntries:wrong,remaining:s.agents.map(a=>[a.id,a.type,a.route.zones[0]?.movementId,a.blockReason,a.blockerId])};
}
const row=run(Number(numStr)/4);
console.log(JSON.stringify({version:global.PBFCruxVersion.version,seed,angles,mix,mode,trafficMode,width,...row}));
if(process.argv.includes('--check')){
  assert.equal(row.done,row.requested);
  assert.equal(row.leftMoto.admitted,row.leftMoto.crossed);
  if(trafficMode==='permissive')assert.equal(row.leftMoto.straightOnlyTicks,0);
  assert.equal(row.mismatch+row.overlapPairs.length+row.nonGreenEntries.length+row.incidents,0);
}
