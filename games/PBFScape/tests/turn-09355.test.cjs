'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {S,cross}=require('./tw-fixture-09352.cjs')(require('node:path').resolve(__dirname,'..'));
const angles=[0,68,180,248];
function build(mode='manual',opts={},configure=()=>{},settings={}){
 const j=cross({angles,...opts});configure(j);
 const s=S.create(j,{seed:417,pedestrianMode:'none',signalMode:mode,...settings});
 function place(arm,turn,id=167,type='motorcycle',gap=.3,speed=0){
  const entryId='in-'+arm;
  const route=s.routes.get(entryId).find(r=>j.movements.find(m=>m.id===r.zones[0].movementId).turn===turn);
  const zone=route.zones[0],[width,length,height,target]=S.sizes[type],progress=zone.stop-length/2-gap;
  const a={id,type,metric:'vehicle',entryId,route,progress,pose:S.pose(route.path,progress),width,length,height,target,speed,wait:0};
  s.agents.push(a);
  return {a,zone,group:j.signalGroups.find(g=>g.movementIds.includes(zone.movementId)),entered:()=>a.progress+length/2>zone.stop+1e-7};
 }
 return {s,j,place};
}
for(const type of ['car','motorcycle','bus','truck','bicycle'])for(const turn of ['left','right','through']){
 test(type+' '+turn+' route intent, distance and cancellation',()=>{
   const {s,place}=build(),{a,zone}=place(1,turn,41,type,30.01);
   assert.equal(s.intent(a).signal,false);
   a.progress+=.02;
   assert.equal(s.intent(a).turn,turn);
   assert.equal(s.intent(a).side,turn==='left'?-1:turn==='right'?1:0);
   assert.equal(s.intent(a).signal,turn!=='through');
   a.progress=zone.end;
   assert.equal(s.intent(a).signal,turn!=='through');
   a.progress+=a.length/2+.01;
   assert.equal(s.intent(a),null);
 });
}
test('turn waits for an opposing car starting from rest beyond the old 2.5 m window',()=>{
 const {s,place}=build(),x=place(3,'left'),y=place(1,'through',51,'car',3.4,0);
 s.step(1,false);
 assert.equal(x.a.blockReason,'轉彎禮讓直行');assert.equal(x.a.blockerId,51);
 while(!y.entered()&&s.stats().elapsed<10){assert(!x.entered());s.step(1,false)}
 assert(y.entered());s.step(400,false);assert.equal(s.stats().done,2);assert.equal(s.stats().incidents,0);
});
test('DQN masks a switch during discharge but releases the other approach',()=>{
 const {s,place}=build();
 s.step(51,false);
 place(1,'through',1,'car',6,4);place(1,'through',2,'car',16,4);
 place(2,'through',3,'car',.4,0);
 s.step(5,false);
 const x=s.aiObservation('c');
 assert.equal(x.locked,false);
 assert.deepEqual(x.allowed,[true,false,false]);
 s.step(85,false);
 assert(s.aiObservation('c').allowed.slice(1).some(Boolean));
});
