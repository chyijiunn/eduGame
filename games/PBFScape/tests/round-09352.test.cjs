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
for(const mode of ['manual','fixed','mpc','maxpressure','actuated']){
 test(mode+' SG3 left is eligible immediately under a round SG1+3, before the first mode decision',()=>{
  const {s,j,place}=build(mode),x=place(3,'left');
  assert.equal(s.mainSignal(x.group),'green');
  assert.equal(s.movementState(x.group,x.zone.movementId),'green');
  assert.deepEqual(s.linkedSignals(x.group),['SG1']);
  for(const g of j.signalGroups)for(const id of g.movementIds)assert.equal(s.movementState(g,id),s.mainSignal(g));
  let i=0;while(i<100&&!x.entered()){s.step(1,false);i++}
  assert.ok(x.entered());assert.equal(i,6);
 });
}
test('directional mode still separates the left movement from the through green',()=>{
 const {s,place}=build('manual',{trafficMode:'directional'}),x=place(3,'left');
 assert.equal(s.mainSignal(x.group),'green');assert.equal(s.movementState(x.group,x.zone.movementId),'red');
 s.step(100,false);assert.ok(!x.entered());assert.deepEqual(s.linkedSignals(x.group),[]);
});
test('yellow, all-red and both paired greens are synchronized when selecting the second member',()=>{
 const {s,j}=build();assert.ok(s.requestSignal('c','SG4'));
 const seen=new Set;
 for(let k=0;k<300;k++){
  s.step(1,false);const [a,b,c,d]=j.signalGroups.map(g=>s.mainSignal(g));
  assert.equal(a,c);assert.equal(b,d);assert.ok(a==='red'||b==='red');seen.add(a+'/'+b);
 }
 for(const stage of ['yellow/red','red/red','red/green'])assert.ok(seen.has(stage),stage);
});
test('pairing uses reciprocal lane headings, respects a disabled movement and disabled signal',()=>{
 const {s,j}=build('manual',{},j=>{
   j.signalGroups[2].id='NE';j.signalGroups[1].id='E';j.signalGroups[3].enabled=false;
   j.movements.find(m=>m.id==='M9').enabled=false;
 });
 assert.deepEqual(s.linkedSignals(j.signalGroups[0]),['NE']);assert.deepEqual(s.linkedSignals(j.signalGroups[1]),[]);
 assert.ok(!s.getPlan()[0].phases.some(p=>p.movementIds.includes('M9')||p.groupIds.includes('SG4')));
});
test('turn waits for a near opposing through car in both processing orders and then clears',()=>{
 for(const flip of [false,true]){
  const {s,place}=build();
  const left=()=>place(3,'left',flip?300:1),straight=()=>place(1,'through',99,'car',10,8);
  const [x,y]=flip?[straight(),left()].reverse():[left(),straight()];
  s.step(1,false);assert.equal(x.a.blockReason,'轉彎禮讓直行');assert.equal(x.a.blockerId,99);
  let t1,t2;
  for(let k=2;k<=400;k++){
   s.step(1,false);
   if(y.entered())t1??=k;if(x.entered())t2??=k;
  }
  assert.ok(t1<t2);assert.equal(s.stats().done,2);assert.equal(s.stats().incidents,0);
 }
});
test('parallel oncoming through cars may enter together',()=>{
 const {s,place}=build('manual',{angles:[0,90,180,270]});
 const a=place(1,'through',1,'car'),b=place(3,'through',2,'car');
 s.step(10,false);assert.ok(a.entered()&&b.entered());s.step(250,false);assert.equal(s.stats().done,2);assert.equal(s.stats().incidents,0);
});
test('red motorcycle stopped inside 30 cm buffer still calls MPC, max pressure and actuated control',()=>{
 for(const mode of ['mpc','maxpressure','actuated'])for(const gap of [.284,.02]){
  const {s,place}=build(mode),a=place(2,'left',167,'motorcycle',gap);let k=0;
  assert.equal(s.mainSignal(a.group),'red');
  while(!a.entered()&&++k<400){s.step(1,false);if(a.entered())assert.equal(s.mainSignal(a.group),'green')}
  assert.ok(a.entered(),mode+' '+gap);
 }
});
test('explicit detector blind zone is retained',()=>{
 const {s,place}=build('mpc',{},()=>{},{detectors:{c:{blind:1}}}),x=place(2,'left',167,'motorcycle',.284);
 s.step(200,false);assert.ok(!x.entered());
});
test('batching the same ticks does not change a protected clearance',()=>{
 function run(n){
  const {s,place}=build('mpc'),x=place(3,'left'),y=place(1,'through',100,'car',10,8);
  for(let i=0;i<100;i+=n)s.step(n,false);
  return [x.a.progress,y.a.progress,s.stats().done,s.stats().incidents];
 }
 assert.deepEqual(run(1),run(2));assert.deepEqual(run(1),run(10));
});
test('opposing turns into one exit take separate slots, left precedes right on a right-driving road',()=>{
 const {s,place}=build(),rt=place(1,'right',1),lt=place(3,'left',2);
 s.step(1,false);assert.equal(rt.a.blockerId,2);assert.equal(rt.a.blockReason,'轉彎禮讓先行車');
 s.step(9,false);assert.ok(lt.entered());assert.ok(!rt.entered());
 s.step(300,false);assert.equal(s.stats().done,2);assert.equal(s.stats().incidents,0);
});
test('turn-only group cannot show a red aspect for its permitted round green',()=>{
 const {s,j}=build('manual',{},j=>{j.movements.find(m=>m.id==='M2').enabled=false});
 const g=j.signalGroups[0];assert.equal(s.movementState(g,'M1'),'green');assert.equal(s.mainSignal(g),'green');
 assert.equal(s.movementState(g,'M2'),'red');assert.deepEqual(s.linkedSignals(g),[]);
});
