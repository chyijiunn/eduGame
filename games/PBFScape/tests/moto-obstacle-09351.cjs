'use strict';
// From the project root: node tests/moto-obstacle-09351.cjs
// Explicit initial poses and stopped leader, standard physical dimensions.
// Release only by raising its target speed; all positions advance in the simulation.
const assert=require('node:assert/strict');
const {S,cross}=require('./signal-fixture-09335.cjs');
require('../junction/version.js');
const seed=417,angles=[0,68,180,248],width=8,eps=1e-6;
const seconds=k=>+(S.DT*k).toFixed(3);
function separated(a,b){
 for(const yaw of [a.pose.yaw,b.pose.yaw])for(const t of [yaw,yaw+Math.PI/2]){
   const r=v=>(Math.abs(Math.cos(t-v.pose.yaw))*v.length+Math.abs(Math.sin(t-v.pose.yaw))*v.width)/2;
   const d=(a.pose.x-b.pose.x)*Math.sin(t)+(a.pose.z-b.pose.z)*Math.cos(t);
   if(Math.abs(d)>=r(a)+r(b)-eps)return true;
 }
 return false;
}
function run(type,inside){
 const j=cross({angles,width}),s=S.create(j,{seed,signalMode:'manual',pedestrianMode:'none'});
 const g=j.signalGroups.find(g=>g.id==='SG4'),entry=j.entryPoints[3];
 const route=m=>s.routes.get(entry.id).find(r=>r.zones[0].movementId===m);
 const turn=route('M12'),z=turn.zones[0];
 assert.equal(j.movements.find(m=>m.id==='M12').turn,'right');
 assert(s.requestSignal(g.nodeId,g.id));
 s.step(200,false);
 function insert(id,type,route,progress,lateral,target){
   const [width,length,height,speed]=S.sizes[type];
   const pose=S.pose(route.path,progress);
   pose.x+=lateral*Math.cos(pose.yaw);pose.z-=lateral*Math.sin(pose.yaw);
   const a={id,type,route,metric:'vehicle',entryId:entry.id,width,length,height,progress,lateral,
     target:target??speed,speed:0,wait:0,pose};
   s.agents.push(a);return a;
 }
 const atLine=z.stop-S.sizes.motorcycle[1]/2-.3;
 const red=insert(63,'motorcycle',route('M11'),atLine,0);
 const bike=insert(64,'motorcycle',turn,atLine,.9);
 // The downstream rear bumper is 2 m beyond the connector. This still
 // leaves insufficient space for the complete 2.1 m motorcycle.
 const where=inside?(z.start+z.end)/2:z.end+2+S.sizes[type][1]/2;
 const obstruction=insert(62,type,turn,where,0,0);
 const blockedFor=Math.round(30/S.DT);
 let firstMove=null,crossed=null,cleared=null,finished=null,events=null;
 for(let k=1;k<=blockedFor+Math.round(45/S.DT);k++){
   if(k===blockedFor+1)obstruction.target=S.sizes[type][3];
   s.step(1,false);
   assert.equal(s.movementState(g,'M11'),'red');
   assert.equal(s.movementState(g,'M12'),'green');
   assert.ok(Math.abs(red.progress-atLine)<eps,'through rider crept on red');
   for(const a of s.agents)for(const b of s.agents)if(a.id<b.id)
     assert(separated(a,b),`overlap #${a.id} and #${b.id} at ${seconds(k)} s`);
   if(k<=blockedFor){
     assert.ok(Math.abs(obstruction.progress-where)<eps);
     assert.ok(Math.abs(bike.progress-atLine)<eps,'right rider entered blocked turn');
     assert.equal(bike.speed,0);
     assert.equal(bike.blockerId,obstruction.id,'reported adjacent rider instead of true obstacle');
     assert.equal(bike.blockReason,inside?'路口預約等待':'轉彎／出口空間不足');
     if(!inside)assert.equal(bike.blockSection,'出口車道');
     assert.ok(Math.abs(bike.queueSeconds-seconds(k))<eps);
     assert.ok(Math.abs(bike.reasonSeconds-seconds(k))<eps);
     if(k===blockedFor)events={id:bike.id,blocker:bike.blockerId,reason:bike.blockReason,section:bike.blockSection,
       queueSeconds:+bike.queueSeconds.toFixed(1),reasonSeconds:+bike.reasonSeconds.toFixed(1)};
   }else{
     const t=seconds(k-blockedFor);
     if(bike.speed>=.2){
       firstMove??=t;
       assert.equal(bike.queueSeconds,0);
       assert.equal(bike.reasonSeconds,0);
     }
     if(bike.progress+bike.length/2>z.stop+eps)crossed??=t;
     if(bike.progress-bike.length/2>z.end+.4)cleared??=t;
     if(!s.agents.includes(bike))finished??=t;
   }
 }
 assert.ok(firstMove!==null&&crossed!==null&&cleared!==null&&finished!==null);
 assert.ok(firstMove<=crossed&&crossed<cleared&&cleared<finished);
 assert.equal(s.stats().incidents,0);
 assert.deepEqual(s.agents.map(a=>a.id),[63]);
 console.log(JSON.stringify({type,inside,events,afterReleaseSeconds:{firstMove,crossed,cleared,finished},incidents:0}));
}
console.log(JSON.stringify({version:global.PBFCruxVersion.version,node:process.version,angles,width,seed,dt:S.DT}));
run('car',false);
run('truck',false);
run('truck',true);
console.log('PASS: blocked exit and occupied junction stop the right rider; no bypass, no overlap; release after clearance');
