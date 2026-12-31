'use strict';
// Run against a frozen root with PBF_YELLOW_ROOT=../v9 node --test tests/yellow-09351.test.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const {S,cross,line,end,eps,change}=require('./yellow-trace-09351.cjs');
function stopAndResume({s,a,bumper,color},limit){
 let halt=null,lastSpeed=a.speed;
 for(let i=0;i<120;i++){
   assert.ok(bumper()<=limit+eps,'vehicle entered after yellow');
   assert.ok(a.speed<=lastSpeed+eps,'accelerated again during yellow/red');
   lastSpeed=a.speed;
   if(a.speed===0&&halt===null)halt=bumper();
   if(halt!==null)assert.ok(Math.abs(bumper()-halt)<eps,'crept on yellow/red');
   s.step(1);
 }
 assert.notEqual(halt,null);
 assert.equal(color(0),'red');
 assert.equal(color(1),'green','stopped vehicle held a stale reservation');
 assert.ok(s.requestSignal('n','A'));
 for(let i=0;i<150;i++){
   s.step(1);
   if(color(0)==='green')break;
   assert.ok(Math.abs(bumper()-halt)<eps);
 }
 assert.equal(color(0),'green');
 s.step(90);
 assert.ok(bumper()>line,'failed to resume');
}
function keepClearing({s,a,bumper,color}){
 for(let i=0;i<180&&color(1)!=='green';i++){
   assert.ok(a.speed>0,'stopped a committed car');
   s.step(1);
   if(bumper()-a.length<end)assert.equal(color(1),'red','conflicting green before tail cleared');
 }
 assert.equal(color(1),'green');
 assert.ok(bumper()-a.length>end);
}
for(const metres of [16,24])test(`yellow brakes an approaching car ${metres} m away and waits for the next green`,()=>{
 const r=change(line-metres,{speed:10});
 assert.ok(r.a.speed<10&&r.a.speed>0,'begin braking without instant stop');
 stopAndResume(r,line);
});
test('yellow withdraws permission from a bumper 2 cm short even after a green approach',()=>{
 stopAndResume(change(line-.02),line);
});
test('a bumper 2 cm across on green continues on yellow and holds the conflicting movement',()=>{
 keepClearing(change(line+.02));
});
test('yellow respects an upstream zebra crossing where the nominal stop overlaps it',()=>{
 const paint=39-2.5/2;
 stopAndResume(change(paint-.5,{stripe:true}),paint-.12);
});
test('an already occupied overlapping zebra crossing clears through yellow',()=>{
 keepClearing(change(39-2.5/2+.1,{stripe:true}));
});

// Two cars, same actual through movement. Let each earn its own permission on green.
for(const both of [false,true])test(both?
 'yellow clears BOTH cars over the same stop line before conflicting green':
 'yellow clears the first car while the second waits behind the line',()=>{
 const j=cross(),s=S.create(j,{seed:417,signalMode:'manual'});
 s.step(Math.round(6/S.DT));
 const [from,to]=j.signalGroups;
 const through=g=>j.movements.find(m=>m.turn==='through'&&g.movementIds.includes(m.id)).id;
 const id=through(from),nextId=through(to);
 const route=[...s.routes.values()].flat().find(r=>r.zones[0].movementId===id);
 const z=route.zones[0],[width,length,height]=S.sizes.car;
 const [lead,tail]=[1,11].map((gap,i)=>{
   const progress=z.stop-length/2-gap;
   return {id:i+1,type:'car',metric:'vehicle',width,length,height,route,progress,target:4,speed:3,
     wait:0,pose:S.pose(route.path,progress)};
 });
 const front=a=>a.progress+a.length/2;
 s.agents.push(lead,tail);
 for(let i=0;i<49&&front(both?tail:lead)<z.stop+.1;i++)s.step(1);
 assert.equal(s.movementState(from,id),'green');
 assert.ok(front(lead)>z.stop&&lead.progress-length/2<z.end);
 assert.equal(front(tail)>z.stop,both,'expected both to cross the line before the first clears the junction');
 const conflicting=s.getPlan()[0].phases.find(p=>p.movementIds.includes(nextId));
 assert.ok(s.requestSignal(z.nodeId,conflicting.id));
 for(let i=0;i<170;i++){
   s.step(1);
   if(i===0)assert.equal(s.movementState(from,id),'yellow');
   assert.ok(front(tail)<lead.progress-length/2,'cars overlap');
   if(!both)assert.ok(front(tail)<=z.stop+eps,'follower got a free pass after yellow');
   for(const a of both?[lead,tail]:[lead]){
     if(a.progress-length/2>=z.end)continue;
     assert.ok(a.speed>0,'halted inside the intersection');
     assert.equal(s.movementState(to,nextId),'red','cross traffic released before last car cleared');
   }
 }
 assert.equal(s.movementState(to,nextId),'green');
 if(!both)assert.equal(tail.speed,0);
});
