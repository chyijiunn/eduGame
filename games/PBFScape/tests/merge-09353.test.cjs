'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const root=require('node:path').resolve(process.env.PBF_MERGE_ROOT||require('node:path').join(__dirname,'..'));
const {S,cross}=require('./tw-fixture-09352.cjs')(root);
// Queue leaders on the two lanes are staggered so the follower can first
// overtake on the outer lane, then return to the inner lane downstream.
for(const rotation of [0,31,118]){
 test('lane change after a prior merge cannot reverse the path at '+rotation+' deg',()=>{
  const j=cross({angles:[0,68,180,248].map(a=>a+rotation),widenRoads:true});
  const sim=S.create(j,{seed:732,signalMode:'manual',pedestrianMode:'none'});
  const e=j.entryPoints[0],exitId='out-3';
  const routes=e.laneIds.map(id=>S.routeNetwork({...j,entryPoints:[{...e,laneIds:[id]}]}).get(e.id).find(r=>r.exitId===exitId));
  const start=S.pose(routes[0].path,0);
  const along=p=>(p.x-start.x)*Math.sin(start.yaw)+(p.z-start.z)*Math.cos(start.yaw);
  function insert(id,lane,progress,speed,target){
   const route=routes[lane];
   const a={id,entryId:e.id,type:'car',metric:'vehicle',width:1.8,length:4.4,height:1.5,route,
     progress,speed,target,wait:0,pose:S.pose(route.path,progress)};
   sim.agents.push(a);return a;
  }
  const driver=insert(1,0,7,5,6);
  insert(2,0,20,0,0);insert(3,1,57,0,0);
  let previous=along(driver.pose),changes=0;
  for(let k=0;k<200;k++){
   const before=driver.route;
   sim.step(1,false);
   if(driver.route!==before)changes++;
   assert.equal(driver.route.exitId,exitId);
   const current=along(driver.pose);
   assert.ok(current>=previous-1e-7,'backwards from '+previous+' to '+current+' at tick '+k);
   assert.ok(current-previous<.61,'teleport');
   previous=current;
   if(current>65)break;
  }
  assert.ok(changes>=2,changes+' lane changes');
  assert.ok(previous>65,'finished passing both leaders');
  assert.equal(sim.stats().incidents,0);
 });
}
