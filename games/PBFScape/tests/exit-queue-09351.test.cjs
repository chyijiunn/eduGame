'use strict';
// Storage test in metres. Only the last, stationary car is injected as an
// external obstruction. Both approaching cars earn separate reservations.
const test=require('node:test'),assert=require('node:assert/strict');
const {S,cross}=require('./signal-fixture-09335.cjs');
function simulate(space,batch){
 const j=cross(),s=S.create(j,{seed:417,signalMode:'manual'});
 const g=j.signalGroups[0],m=j.movements.find(q=>g.movementIds.includes(q.id)&&q.turn==='through');
 const route=s.routes.get(j.entryPoints[0].id).find(r=>r.zones[0].movementId===m.id);
 const z=route.zones[0],[width,length,height]=S.sizes.car;
 function insert(id,progress,speed){
   const a={id,type:'car',metric:'vehicle',width,length,height,route,progress,speed,target:speed,
     pose:S.pose(route.path,progress),wait:0};
   s.agents.push(a);return a;
 }
 const first=insert(1,z.stop-length/2-1,5);
 const next=insert(2,z.stop-length/2-10,5);
 const queue=insert(3,z.end+space+length/2,0);
 const front=()=>next.progress+length/2;
 const trace=[];
 for(let tick=0;tick<230;tick+=batch){
   s.step(batch,false);
   assert.equal(s.movementState(g,m.id),'green');
   assert(first.progress-next.progress>=length&&queue.progress-first.progress>=length);
   if(space<=10)assert(front()<=z.stop+1e-6,'entered despite insufficient downstream storage');
   if(front()>z.stop&&next.progress-length/2<=z.end)assert(next.speed>=.2,'came to rest in junction');
   if((tick+batch)%10===0)trace.push([first.progress,next.progress,next.speed]);
 }
 assert(first.progress-length/2>z.end);
 if(space<=10)assert(Math.abs(front()-z.stop+.3)<1e-6,'failed to wait at the gate');
 else assert(next.progress-length/2>z.end,'did not use available storage');
 queue.target=8;
 s.step(200,false);
 assert(next.progress-length/2>z.end,'queue released but follower remained stuck');
 assert.equal(s.stats().incidents,0);
 return trace;
}
test('do not admit a green follower with only 6–10 m of receiving space, then restart',()=>{
 for(let d=6;d<=10;d++)simulate(d,1);
});
test('use the available space with 11–12 m clear, and preserve timing across tick batches',()=>{
 for(const d of [7,11,12]){
   const trace=simulate(d,1);
   for(const batch of [2,10])assert.deepEqual(simulate(d,batch),trace);
 }
});
