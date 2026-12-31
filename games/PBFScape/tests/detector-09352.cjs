// Run from v0.935.2, pass the extracted v0.935.1 folder for comparison.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const run=(root,trafficMode,gap)=>{
 const {cross,S}=require('./tw-fixture-09352.cjs')(path.resolve(root));
 const j=cross({angles:[0,68,180,248],trafficMode}),s=S.create(j,{seed:417,pedestrianMode:'none',signalMode:'mpc'});
 const group=j.signalGroups[1],route=s.routes.get('in-2').find(r=>j.movements.find(m=>m.id===r.zones[0].movementId).turn==='through');
 const z=route.zones[0],type='motorcycle',[width,length,height,target]=S.sizes[type],progress=z.stop-length/2-gap;
 const a={id:167,type,metric:'vehicle',entryId:'in-2',route,progress,pose:S.pose(route.path,progress),width,length,height,target,speed:0,wait:0};
 s.agents.push(a);
 let green=null,entered=null;
 assert.equal(s.mainSignal(group),'red');
 for(let k=1;k<=1200;k++){
  s.step(1,false);
  if(s.movementState(group,z.movementId)==='green')green??=k/10;
  if(a.progress+length/2>z.stop+1e-7)entered??=k/10;
 }
 return {trafficMode,gap,green,entered,done:s.stats().done,incidents:s.stats().incidents};
};
const data=[];
for(const gap of [.4,.3,.284,.02]){
 for(const [version,mode] of [['0.935.1','directional'],['0.935.2','directional'],['0.935.2','permissive']]){
  const row=run(version==='0.935.1'?process.argv[2]:'.',mode,gap);
  assert.equal(row.incidents,0);
  if(version==='0.935.2')assert.equal(row.done,1);
  data.push({version,...row});
 }
}
console.log(JSON.stringify(data,null,2));
