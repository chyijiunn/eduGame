'use strict';
// From the project root, node --test tests/walking-0935.test.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./multi-crossing-09337.cjs');
const S=require('../junction/simulation'),Area=require('../junction/pedestrian-area');
const {sets,defaults,pinch,measure}=require('./cross-study-0935.cjs');
test('Opposing 1+4 and 3+3 streams can pass a landing without stepping on the road',()=>{
 for(const name of ['asym','pinch','pinch2']){
  const t=sets[name],r=pinch(t.seeds[0],t);
  assert.equal(r.completed,r.arrivals);
  assert(r.completeTime>0&&r.completeTime<50);
  for(const key of ['cycles','overlaps','leap','labelSeconds','incidents','rejected','roadExposure'])assert.equal(r[key],0,key);
 }
});
test('Adult can pass a moving elder and return to the guide with no lateral jump',()=>{
 const {j}=fixture(15,{side:0,width:8,joined:true});
 const l={id:'h',a:{x:4.8,y:0,z:9},b:{x:4.8,y:0,z:24},width:1.6};
 j.pedestrianLinks=[l,...j.pedestrianLinks.filter(l=>l.isCrossing)];
 j.pedestrianEntries=['a','b'].map(end=>({id:'P'+end,linkId:l.id,end,...l[end],profiles:{'weekday:pedestrian':Array(97).fill(0)}}));
 j.pedestrianExits=j.pedestrianEntries.map(e=>({...e,id:'E'+e.id}));
 const sim=S.create(j,{seed:732,pedestrianMode:'full',signalMode:'fixed',pedMix:{adult:50,child:0,elder:50,wheelchair:0}});
 assert(sim.scheduleEvent({entryId:'Pa',metric:'pedestrian',start:0,duration:1,count:2}));
 const area=Area.build(j),last=new Map();
 let passed=false,behind=false,abreast=false,back=false;
 for(let k=0;k<230;k++){
  sim.step(1,false);
  for(const a of sim.agents){
   assert(!area.onRoad(a.pose)&&area.allowed(a.pose,Math.max(a.width,a.length)/2+.02));
   if(last.has(a.id))assert(Area.dist(last.get(a.id),a.pose)<=a.target*S.DT+1e-6);
   last.set(a.id,{...a.pose});
  }
  if(sim.agents.length===2){
   const [elder,adult]=sim.agents;
   assert.equal(elder.type,'elder');assert.equal(adult.type,'adult');
   const dz=adult.pose.z-elder.pose.z,dx=Math.abs(adult.pose.x-elder.pose.x);
   assert(Math.abs(dz)>=(elder.length+adult.length)/2||dx>=(elder.width+adult.width)/2);
   if(dz<-.45)behind=true;
   if(behind&&Math.abs(dz)<.2)abreast=true;
   if(abreast&&dz>.45)passed=true;
   if(passed&&dx<.001)back=true;
  }
 }
 assert(behind&&abreast&&passed&&back);
 assert.equal(sim.evaluation().pedestrian.completed,2);
});
test('Two-way walking can include adjacent same-direction pairs on a straight, when wide enough',()=>{
 for(const width of [2.5,4]){
  const r=measure(417,{...defaults,...sets.straight,width,seconds:180});
  assert.equal(r.completed,16,JSON.stringify(r));assert(r.parallel>0&&r.opposing>0,JSON.stringify(r));
  for(const key of ['overlaps','redEntry','roadStop','wrongRoad','roadStill','cycles','incidents','leap','rejected'])assert.equal(r[key],0,key);
 }
});
