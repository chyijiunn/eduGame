'use strict';
// With PBF_OPPOSING_LOG=1 emit one independently checked observation per run.
// PBF_OPPOSING_ROOT may point at the previous version to reproduce the failures.
const path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
const root=path.resolve(process.env.PBF_OPPOSING_ROOT||path.join(__dirname,'..'));
const {S,cross}=require(root+'/tests/tw-fixture-09352.cjs')(root);
require(root+'/junction/version.js');
const version=global.PBFCruxVersion.version;
const jscad=process.env.PBF_JSCAD_MODELING;
const carBodies=[{id:'fallback',width:1.8,length:4.4,height:1.5}];
if(jscad){
 const m=require(root+'/junction/models.js');
 m.configure(require(path.resolve(jscad)));
 carBodies.push({id:'JSCAD',...m.build('car').collider});
}
// Independent separating axes in plan view for these flat fixtures.
// Return the largest separating projection (negative means overlap).
function separation(a,b){
 const p=a.pose,q=b.pose,dx=q.x-p.x,dz=q.z-p.z;
 let best=-Infinity;
 for(const yaw of [p.yaw,q.yaw])for(const r of [yaw,yaw+Math.PI/2]){
  const extent=v=>(Math.abs(Math.cos(r-v.pose.yaw))*v.length+Math.abs(Math.sin(r-v.pose.yaw))*v.width)/2;
  best=Math.max(best,Math.abs(dx*Math.sin(r)+dz*Math.cos(r))-extent(a)-extent(b));
 }
 return best;
}
function compare({angle=68,body=carBodies[0],arm1='through',arm3='left',blockSeconds=0,delayStraight=0,reverse=false,mode='manual',gap=.3,speed=0}={}){
 const j=cross({angles:[0,angle,180,angle+180],width:8});
 const s=S.create(j,{seed:417,pedestrianMode:'none',signalMode:mode});
 function insert(arm,turn,id,observer=false){
  const entryId='in-'+arm;
  const route=s.routes.get(entryId).find(r=>j.movements.find(m=>m.id===r.zones[0].movementId).turn===turn);
  const z=route.zones[0],{width,length,height}=body;
  // Hold an actual vehicle with its rear bumper 3 m past the connector.
  // There is insufficient room to fit the following complete car.
  const d=observer?z.end+3+length/2:z.stop-length/2-(arm===1?gap:.3);
  const a={id,type:body.type||'car',entryId,metric:'vehicle',route,width,length,height,progress:d,
    pose:S.pose(route.path,d),speed:observer||arm!==1?0:speed,target:observer||arm===1&&delayStraight?0:12,wait:0};
  s.agents.push(a);
  return {a,z,g:j.signalGroups.find(g=>g.movementIds.includes(z.movementId)),initial:d};
 }
 const x=insert(1,arm1,reverse?6:3),y=insert(3,arm3,reverse?3:6);
 if(reverse)s.agents.reverse();
 const obstacle=blockSeconds?insert(1,arm1,20,true):null;
 let nearest=Infinity,observed=null;
 const q1=j.movements.find(m=>m.id===x.z.movementId),q3=j.movements.find(m=>m.id===y.z.movementId);
 assert.equal(q1.toLane===q3.toLane,arm1==='left'&&arm3==='right','fixture exit');
 for(let k=1;k<=1200;k++){
  if(obstacle&&k===10*blockSeconds+1)obstacle.a.target=12;
  if(delayStraight&&k===10*delayStraight+1)x.a.target=12;
  s.step(1,false);
  assert.equal(s.mainSignal(x.g),s.mainSignal(y.g),'opposite signals must stay linked');
  assert.ok(!s.stats().incidents,'incident');
  const cars=s.agents;
  for(let i=1;i<cars.length;i++)for(let l=0;l<i;l++){
   const d=separation(cars[i],cars[l]);nearest=Math.min(d,nearest);
   assert.ok(d>=-1e-6,'overlap at '+k/10+' s');
  }
  for(const o of [x,y]){
   if(o.a.progress+o.a.length/2>o.z.stop+1e-7&&!o.enter){
    assert.equal(s.movementState(o.g,o.z.movementId),'green','must cross on green');
    o.enter=k/10;
   }
   if(o.a.progress-o.a.length/2>o.z.end+.4&&!o.clear)o.clear=k/10;
  }
  if(k===1)observed=[x.a.blockReason,x.a.blockSection,y.a.blockReason,y.a.blockerId];
  if(obstacle&&k<=blockSeconds*10){
   assert.ok(Math.abs(obstacle.a.progress-obstacle.initial)<1e-6,'pinned blocker drifted');
   assert.equal(x.enter,undefined,'entered a blocked exit');
   if(q1.toLane===q3.toLane)assert.equal(y.enter,undefined,'merged into blocked exit');
  }
  if(k<=10*delayStraight)assert.equal(y.enter,undefined,'preempted startup');
  if(!s.agents.length)break;
 }
 const done=s.stats().done;
 const row={version,angle,body:body.id,arm1,arm3,mode,reverse,gap,speed,blockSeconds,delayStraight,
  observed,entries:[x.enter,y.enter],cleared:[x.clear,y.clear],done,minSeparationM:+nearest.toFixed(4)};
 if(process.env.PBF_OPPOSING_LOG)console.log('pair '+JSON.stringify(row));
 assert.equal(done,obstacle?3:2);assert.ok(x.enter&&x.clear&&y.enter&&y.clear);
 return {x,y,observed};
}
for(const body of carBodies){
 const opts={body};
 test(body.id+' stationary straight briefly delayed without a blocked exit retains priority',()=>{
  for(const reverse of [true,false])for(const delayStraight of [0,4]){
   const {x,y,observed}=compare({...opts,delayStraight,reverse});
   assert.equal(observed[2],'轉彎禮讓直行');
   assert.equal(observed[3],x.a.id);
   assert.ok(x.enter<y.enter&&x.clear<=y.enter);
  }
 });
 test(body.id+' moving straight wins over stopped left',()=>{
  for(const reverse of [true,false]){
   const {x,y}=compare({...opts,gap:10,speed:8,reverse});
   assert.ok(x.enter<y.enter&&x.clear<=y.enter);
  }
 });
 test(body.id+' shared exit remains blocked to both turns and left clears first on release',()=>{
  for(const angle of [68,90])for(const reverse of [true,false]){
   const {x,y}=compare({...opts,arm1:'left',arm3:'right',blockSeconds:30,angle,reverse});
   assert.ok(x.enter>30&&x.clear<=y.enter);
  }
 });
 test(body.id+' left can go while opposing straight has proven downstream blockage, its own path clear',()=>{
  for(const angle of [68,90])for(const reverse of [true,false]){
   const {x,y,observed}=compare({...opts,blockSeconds:30,angle,reverse});
   assert.equal(observed[1],'出口車道');
   assert.ok(y.enter<10&&y.clear<=x.enter,'left car waited for a blocked opposing vehicle');
  }
 });
 test(body.id+' adaptive controllers also respect clearance after downstream traffic starts',()=>{
  for(const mode of ['mpc','maxpressure'])for(const reverse of [true,false]){
   const {x,y}=compare({...opts,mode,blockSeconds:2,reverse});
   assert.ok(y.enter<=2&&y.clear<=x.enter,'adaptive mode conflict');
  }
 });
 test(body.id+' released downstream vehicle cannot displace a committed left turn',()=>{
  for(const reverse of [true,false])for(const blockSeconds of [2,3]){
   const {x,y}=compare({...opts,blockSeconds,reverse});
   assert.ok(y.enter<=blockSeconds&&y.clear<=x.enter,'conflicting straight advanced before committed left cleared');
  }
 });
 test(body.id+' short downstream delay before left commitment still serves straight first',()=>{
  for(const reverse of [true,false])for(const blockSeconds of [.5,1.4]){
   const {x,y}=compare({...opts,blockSeconds,reverse});
   assert.ok(x.enter>=blockSeconds&&x.clear<=y.enter,'straight lost priority prematurely');
  }
 });
 test(body.id+' same signal phase permits simultaneous nonintersecting right turns',()=>{
  for(const angle of [68,90])for(const reverse of [true,false]){
   const {x,y}=compare({...opts,arm1:'right',arm3:'right',angle,reverse});
   assert.ok(x.enter<=1&&y.enter<=1,'independent right turns serialized');
  }
 });
 test(body.id+' through and opposite right can depart on independent paths',()=>{
  for(const angle of [68,90])for(const reverse of [true,false]){
   const {x,y}=compare({...opts,arm3:'right',angle,reverse});
   assert.ok(x.enter<=1&&y.enter<=1,'independent through/right serialized');
  }
 });
}

test('bus-sized right turns keep the reservation where independent swept separation is not established',()=>{
 const body={id:'bus',type:'bus',width:2.55,length:12,height:3.2};
 for(const reverse of [true,false])for(const arm1 of ['through','right']){
   const {x,y}=compare({body,arm1,arm3:'right',reverse});
   assert.ok(x.clear<=y.enter||y.clear<=x.enter,'unproven simultaneous bus movement');
 }
});
