'use strict';
// PBF_JSCAD_MODELING=... node tests/skew-traffic-09351.cjs .  (or ../v9)
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.');
const {S,cross}=require(root+'/tests/signal-fixture-09335.cjs');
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
// Optional demand-controlled check. Draw independent schedules once.
// Set the public mix for each entry when it reads the demand profile.
// Advance its OD and type only after admission, including backlog retries.
// Reject any trial with a changed order.
const fixed=process.argv.includes('--paired');
function demand(entryIndex){
 let n=417+entryIndex*100;
 function roll(){n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
 return Array.from({length:24},()=>{
  const r=roll();
  return [r<.35?'car':r<.85?'motorcycle':r<.95?'bus':'truck',Math.floor(roll()*3)];
 });
}
function run(count){
 const j=cross({angles}),s=S.create(j,{seed:417,pedestrianMode:'none',signalMode:'fixed',vehicleMix:mix,geometryMode:'JSCAD',model:id=>models[id]});
 const group=new Map(j.signalGroups.flatMap(g=>g.movementIds.map(id=>[id,g])));
 const plans=j.entryPoints.filter(e=>e.id.startsWith('in-')).map((e,i)=>{
    assert(s.scheduleEvent({entryId:e.id,metric:'vehicle',count,duration:300,start:0}));
    return {e,paths:s.routes.get(e.id),list:demand(i),joined:[]};
 });
 function nextOD(p){
    const pick=p.list[p.joined.length]?.[1];
    if(pick==null)return;
    assert.equal(p.paths.length,3);
    p.e.od={'weekday:vehicle':Object.fromEntries(p.paths.map((r,k)=>[r.exitId,+(k===pick)]))};
 }
 if(fixed)for(const p of plans){
   nextOD(p);
   const profile=p.e.profiles['weekday:vehicle'];
   Object.defineProperty(p.e.profiles,'weekday:vehicle',{enumerable:true,get(){
     const id=p.list[p.joined.length]?.[0];
     if(id)s.setVehicleMix(Object.fromEntries(Object.keys(mix).map(t=>[t,+(t===id)])));
     return profile;
   }});
 }
 const overlaps=new Set,wrong=[],finished=[],trace=new WeakMap;
 let worst=null;
 let longest=0,greenWait=0,delay=0,tick;
 for(tick=1;tick<=12000;tick++){
  s.step(1,false);
  const cars=s.agents;
  for(let i=0;i<cars.length;i++){
    const a=cars[i],z=a.route.zones[0],g=group.get(z.movementId);
    if(fixed&&!trace.has(a)){
      const p=plans.find(p=>p.e.id===a.entryId),expected=p.list[p.joined.length];
      assert.equal(a.type,expected[0]);assert.equal(a.route.exitId,p.paths[expected[1]].exitId);
      p.joined.push([a.type,z.movementId]);nextOD(p);
    }
    const d=z.stop-a.progress-a.length/2;
    const live=trace.get(a)||{slow:0,hold:0,entered:false};
    if(!live.entered&&d< -1e-7){
      live.entered=true;
      const color=s.movementState(g,z.movementId);
      if(color!=='green')wrong.push([tick,a.id,color]);
    }
    for(let k=0;k<i;k++)if(overlap(a,cars[k]))overlaps.add([cars[k].id,a.id].sort().join('-'));
    if(a.speed<.2)delay++;
    live.slow=a.speed<.2?live.slow+1:0;
    live.hold=live.slow&&d>=0&&d<=1&&s.movementState(g,z.movementId)==='green'?live.hold+1:0;
    if(fixed&&live.slow){
      if(live.slow===1)live.stats={};
      const reason=a.blockReason||'unspecified';
      live.stats[reason]=(live.stats[reason]||0)+1;
      if(live.slow>longest)worst={id:a.id,type:a.type,entry:a.entryId,movement:z.movementId,bumperM:round(d),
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
 return {...(fixed?{order:plans.map(p=>p.joined),worst}:{}),count,requested,done,unmet:requested-done,incidents,spawned,unroutable,vehicleCounts,finishedByMinute:finished,
   longestContinuousStop:round(longest*S.DT),longestGreenStopWithin1m:round(greenWait*S.DT),stopVehicleSeconds:round(delay*S.DT),
   overlapPairs:[...overlaps],nonGreenEntries:wrong,remaining:s.agents.map(a=>[a.id,a.type,a.route.zones[0].movementId,a.blockReason,a.blockerId])};
}
for(const n of (fixed?[24]:[6,12,24])){
 const row=run(n);
 console.log(JSON.stringify({version:global.PBFCruxVersion.version,seed:417,angles,mix,...row}));
 if(process.argv.includes('--check')){
   assert.equal(row.done,row.requested);
   assert.equal(row.overlapPairs.length+row.nonGreenEntries.length+row.incidents,0);
 }
}
