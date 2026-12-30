'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('../junction/observations'),C=require('../junction/core');
const S=require('../junction/simulation'),{fixture,run}=require('./multi-crossing-09337.cjs');
const pt=(x,z)=>({x,z,y:0});
test('signal lenses face upstream and arrows follow approach through four rotations and a skew',()=>{
  const road=fixture(15,{side:32,width:8,angle:18,joined:true}).j;
  assert.equal(road.signalGroups.length,6);
  assert.equal(new Set(road.signalGroups.map(g=>g.nodeId)).size,2);
  for(const g of road.signalGroups){
    for(const camera of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      const p=C.projection({width:1000,height:760,zoom:10,pitch:.72,yaw:camera}).project;
      for(const sl of road.stopLines.filter(l=>l.groupId===g.id)){
        const lane=road.lanes.find(l=>l.id===sl.laneId);
        const [a,b]=lane.points.map(p);
        const arrow=O.approach(p,sl,lane);
        assert(arrow);
        assert.equal(O.front(p,g.position,g.faceYaw),b.depth>a.depth);
        assert((b.x-a.x)*(arrow.b.x-arrow.a.x)+(b.y-a.y)*(arrow.b.y-arrow.a.y)>0);
        assert.equal(arrow.laneId,sl.laneId);
        assert.deepEqual(arrow.stop,p(sl.center));
        const moved={...sl,center:{...sl.center,x:sl.center.x+.2}};
        assert.deepEqual(O.approach(p,moved,lane).stop,p(moved.center));
      }
    }
  }
  assert.deepEqual([0,1,2,3].map(i=>O.source({approachYaw:i*Math.PI/2})),['南','西','北','東']);
  const top=C.projection({width:640,height:320,zoom:3}).project;
  assert.equal(O.front(top,pt(0,0),Math.PI),false);
});
function waiter(id,r,b=null,t=2,yaw=0){
 const link={id:'cross'},w={members:[link],yaw,link,start:3,end:11,exit:12};
 return {metric:'pedestrian',pose:pt(id*.2,0),route:{passages:[w]},progress:1,queueSeconds:t,
    id,blockerId:b,blockReason:r,speed:0};
}
test('queue follows blockers, distinguishes opposite banks, and expires on movement',()=>{
 const a=waiter(1,'行人號誌等待'),b=waiter(2,'行人排隊',1),c=waiter(3,'跟隨前方行人',2),
       d=waiter(4,'行人號誌等待',null,2,Math.PI),e=waiter(5,'行人排隊',1,.9);
 const groups=O.queues([c,d,a,b,e]);
 assert.equal(groups.length,2);
 assert.equal(groups[0].label,'等行人綠燈');
 assert.equal(groups[0].head,a);
 assert.deepEqual(groups[0].ids.sort(),[1,2,3]);
 a.speed=1.1;
 assert.equal(O.queues([a,b,c])[0].label,'等前方行人');
 b.blockerId=3;
 assert.equal(O.queues([b,c])[0].label,'行人互等');
});
test('last green, vehicle, receiving space and physical obstruction are separate causes',()=>{
 const agents=[waiter(1,'綠燈剩餘時間不足'),waiter(2,'穿越等待（來車）',22),
   waiter(3,'穿越道出口等待',23),waiter(4,'區域邊界／無安全路徑'),
   waiter(5,'障礙物／車輛避讓','pole:SG2')];
 assert.deepEqual(O.queues(agents).map(g=>g.label),['等下次綠燈','讓車先通過','等出口淨空','路徑受阻','避讓燈桿']);
});
test('continuous slow seconds, exit reservations and blocker IDs come from the actual model',()=>{
 const {j}=fixture(15,{side:32,joined:true}),sim=S.create(j,{seed:417,pedestrianMode:'crossing'});
 for(const e of j.pedestrianEntries)sim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:30,count:4});
 const times=new Map;let queue=0,restarts=0,green=0;
 for(let k=0;k<1500;k++){
   sim.step(1,false);
   for(const a of sim.agents){
     const prev=times.get(a.id)||0,now=a.speed<.2&&!a.fallen?prev+1:0;
     times.set(a.id,now);
     assert(Math.abs(a.queueSeconds-now*.1)<1e-5);
     if(prev>=10&&now===0)restarts++;
     if(a.blockReason==='行人排隊'){assert.notEqual(a.blockerId,null);queue++}
     if(a.blockReason==='綠燈剩餘時間不足'){assert.equal(sim.pedestrianSignal(a.waitingCrossing),'green');green++}
   }
 }
 assert(queue>0&&restarts>0&&green>0);
});
test('joined corners preserve an outbound wheelchair landing while spawning new arrivals',()=>{
 const r=run(11,417,{joined:true,width:16,seconds:630});
 assert.deepEqual(r.failures,[]);
 assert.deepEqual(r.completed,[32,0]);
 assert.equal(r.roadStopTicks,0);
 assert.equal(r.missingLeader,0);
 assert.equal(r.greenWait,0);
});
