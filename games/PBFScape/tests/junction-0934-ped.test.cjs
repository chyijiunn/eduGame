'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../junction/simulation'),Area=require('../junction/pedestrian-area');
const {measure}=require('./ped-0934.cjs');
const point=(x,z)=>({x,z,y:0});
function passing(barrier=false){
 const walk={id:'foot',a:point(-8,0),b:point(8,0),width:1.6};
 const entries=['a','b'].map(end=>({id:end,linkId:walk.id,end,...walk[end],
   profiles:{'weekday:pedestrian':Array(97).fill(0)}}));
 const j={metadata:{radius:20},roads:[],buildings:[],lanes:[],movements:[],entryPoints:[],exitPoints:[],
   signalGroups:[],pedestrianLinks:[walk],pedestrianEntries:entries,
   pedestrianExits:entries.map(e=>({...e,id:'exit'+e.end})),
   walkBarriers:barrier?[{points:[point(-4,-.78),point(4,-.78)]}]:[]};
 const sim=S.create(j,{seed:417,pedestrianMode:'full',pedMix:{adult:0,elder:0,child:0,wheelchair:100}});
 for(const e of entries.slice(0,barrier?1:2))
   assert(sim.scheduleEvent({entryId:e.id,metric:'pedestrian',count:1,duration:1,start:0}));
 return {sim,j};
}
test('opposing wheelchairs pass on their own right and retain the exact original exits',()=>{
 const {sim,j}=passing(),area=Area.build(j);
 sim.step(12,false);assert.equal(sim.agents.length,2);
 const [a,b]=sim.agents;
 assert.equal(a.type,'wheelchair');assert.equal(b.type,'wheelchair');
 for(const p of [a,b]){
   const t=p.route.path.points;
   assert.deepEqual(t[0],j.pedestrianLinks[0][p.entryId]);
   assert.deepEqual(t.at(-1),j.pedestrianLinks[0][p.entryId==='a'?'b':'a']);
 }
 let alongside=false;
 for(let i=0;i<240;i++){
   sim.step(1,false);
   for(const p of sim.agents)assert(area.allowed(p.pose,p.length/2+.02));
   if(Math.abs(a.pose.x-b.pose.x)<1){
     assert(a.pose.z<-.4&&b.pose.z>.4);
     alongside=true;
   }
 }
 assert(alongside);assert.equal(sim.evaluation().pedestrian.completed,2);
 assert.equal(sim.evaluation().incidents,0);
});
test('a barrier on the preferred side retains the original legal route',()=>{
 const {sim,j}=passing(true),area=Area.build(j);
 sim.step(12,false);
 const [a]=sim.agents;
 assert.equal(a.route.path.points.length,2);
 for(let i=0;i<220;i++){
   assert(area.allowed(a.pose,a.length/2+.02));assert(Math.abs(a.pose.z)<1e-8);
   sim.step(1,false);
 }
 assert.equal(sim.evaluation().pedestrian.completed,1);
});
test('a four-arm pedestrian surge drains with no contact, reciprocal stall or missing demand',()=>{
 const r=measure(require('node:path').resolve(__dirname,'..'),417,'dense');
 assert.equal(r.completed,32);assert.equal(r.seen,32);
 for(const k of ['incidents','unfinished','rejected','overlaps','cycles','cycleQueue','longIds'])
   assert.equal(r[k],0,k+' '+JSON.stringify(r));
 assert(r.blocked<10&&r.physical<10&&r.maxSlow<2,JSON.stringify(r));
});
