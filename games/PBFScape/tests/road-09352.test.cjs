'use strict';
// Standalone geometry and access checks. No renderer, network or city download.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../junction/core.js'),D=require('../junction/driving.js');
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6,a+' differs from '+b);
function network({angles=[0,90,180,270],tags=[],walks=false,width=8,rel=[]}={}){
 const origin={lat:23.5,lon:120.5};
 const node=(key,x,z,ref)=>({x,y:0,z,key,ref,in:[],out:[]});
 const c=node('c',0,0,101),nodes=[c],roads=[],edges=[],paths=[];
 const elements=[{type:'node',id:101,...origin,tags:{highway:'traffic_signals'}},...rel];
 for(const [i,angle] of angles.entries()){
  const rad=angle*Math.PI/180,dx=Math.sin(rad),dz=Math.cos(rad);
  const b=node('arm'+i,dx*200,dz*200,i+102),t={lanes:'2',highway:'residential',...tags[i]};
  const road={id:i+1,a:c,b,width,tags:t,highway:t.highway,level:0,
    lanes:Number(t.lanes)||null,laneForward:Number(t['lanes:forward'])||0,laneBackward:Number(t['lanes:backward'])||0};
  nodes.push(b);roads.push(road);
  for(const [start,end] of [[c,b],[b,c]]){
    if(!D.allowed(road,start===c))continue;
    const e={a:start,b:end,yaw:Math.atan2(end.x-start.x,end.z-start.z),r:road,off:1.65};
    start.out.push(e);end.in.push(e);edges.push(e);
  }
  if(!walks)continue;
  elements.push({type:'node',id:110+i,lat:origin.lat+dz*18/111195,lon:origin.lon+dx*18/(111320*Math.cos(origin.lat*Math.PI/180)),tags:{highway:'crossing'}});
  for(const side of [1,-1]){
    const old=width/2+.8;
    const point=d=>({x:d*dx+dz*side*old,y:0,z:d*dz-dx*side*old});
    for(let m=old;m<150;m+=3)paths.push({a:point(m),b:point(m+3),width:1.6});
  }
 }
 const scene={roads,origin,walks:paths},graph={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 return {scene,graph,make:(opts={})=>C.snapshot(scene,graph,c,100,{raw:{elements},...opts})};
}
function checkGeometry(j){
 assert.equal(j.metadata.widenedRoadCount,4);
 assert.equal(j.roads.length,4);assert.equal(j.lanes.length,16);
 assert.equal(j.signalGroups.length,4);assert.equal(j.stopLines.length,8);
 assert.equal(j.movements.length,16);
 const ls=new Map(j.lanes.map(l=>[l.id,l]));
 for(const e of j.entryPoints.concat(j.exitPoints)){
   assert.equal(e.laneIds.length,2);assert.equal(e.originalLaneCount,1);
   const [a,b]=e.laneIds.map(id=>ls.get(id));assert.equal(a.outer,false);assert.equal(b.outer,true);
   for(const l of [a,b]){
    close(l.width,3.3);assert(l.widened);assert(!l.twoStageLeft);assert(l.motorcycleAllowed);
    for(const p of l.points)close(p.x*Math.cos(l.yaw)-p.z*Math.sin(l.yaw),l.outer?4.95:1.65);
   }
 }
 for(const r of j.roads){
   close(r.width,13.2);assert.equal(r.lanes,4);assert.equal(r.tags.lanes,'2');assert.equal(r.originalWidth,8);
 }
 for(const g of j.signalGroups){
   const sl=g.stopLineIds.map(id=>j.stopLines.find(q=>q.id===id));
   assert(g.enabled);assert.equal(sl.length,2);
   for(const s of sl){
    const l=ls.get(s.laneId);close(C.dist(s.a,s.b),l.width);
    assert(C.dist(s.center,l.points[1])>=l.conflictSetback-1e-6);
   }
   const out=ls.get(g.laneIds[1]);
   close(g.position.x*Math.cos(out.yaw)-g.position.z*Math.sin(out.yaw),7.25);
   const movements=j.movements.filter(m=>g.movementIds.includes(m.id));
   assert.deepEqual(movements.map(m=>m.turn).sort(),['left','right','through','through']);
   for(const m of movements){
    const a=ls.get(m.fromLane),b=ls.get(m.toLane);
    assert.equal(a.outer,b.outer);assert.equal(m.motorcycleAllowed,true);
    if(m.turn!=='through')assert.equal(a.outer,m.turn==='right');
    close(C.dist(a.points.at(-1),m.points[0]),0);close(C.dist(m.points.at(-1),b.points[0]),0);
   }
 }
}
test('widened geometry recalculates approaches, legal turns, stops and poles for three orientations',()=>{
 for(const angles of [[0,90,180,270],[0,68,180,248],[22,112,202,292]]){
   const {make}=network({angles});checkGeometry(make({widenRoads:true}));
 }
});
test('scenario is reversible without mutating host graph, roads, tags or footpaths',()=>{
 const {scene,graph,make}=network({walks:true}),source=structuredClone({scene,graph});
 const old=make(),wide=make({widenRoads:true}),again=make({widenRoads:false});
 assert.equal(wide.metadata.widenRoads,true);assert.equal(old.metadata.widenRoads,false);
 assert.equal(old.lanes.length,8);assert.equal(again.lanes.length,8);
 assert.deepEqual({scene,graph},source);
 const demand=require('../junction/demand.js');
 for(const [i,e] of old.entryPoints.entries())for(const id of ['vehicle','bicycle']){
   const current=demand.curve(wide.entryPoints[i],'weekday',id);
   assert.equal(current.length,97);assert.deepEqual(current,demand.curve(e,'weekday',id));
 }
 for(const key of ['roads','walks','lanes','movements','stopLines','signalGroups','crosswalks','pedestrianLinks','entryPoints'])assert.deepEqual(again[key],old[key]);
});
test('all four zebras bridge both new curbs and retain links to the shifted generated sidewalks',()=>{
 for(const rotation of [0,21,66,90]){
   const {make}=network({angles:[0,90,180,270].map(d=>d+rotation),walks:true});
   const j=make({widenRoads:true});
   assert.equal(j.crosswalks.length,4);assert.equal(j.pedestrianEntries.length,8);
   for(const cw of j.crosswalks){
     assert(cw.connected);close(C.dist(...cw.geometry),13.2);
     const link=j.pedestrianLinks.find(l=>l.crossingId===cw.id);
     assert(link.isCrossing);close(C.dist(link.a,link.b),13.2);
     for(const p of cw.geometry){
       const end=j.pedestrianLinks.find(l=>l.crosswalkConnector&&(C.dist(l.a,p)<.01||C.dist(l.b,p)<.01));
       assert(end);close(C.dist(end.a,end.b),.8);
     }
   }
   for(const w of j.walks)for(const p of [w.a,w.b]){
     const a=rotation*Math.PI/180;
     assert(Math.min(Math.abs(p.x*Math.cos(a)-p.z*Math.sin(a)),Math.abs(p.z*Math.cos(a)+p.x*Math.sin(a)))>=7.4-1e-6);
   }
 }
});
test('preserve one-way, roundabout, lane-specific, existing multilane, restricted and left-driving roads',()=>{
 const cases=[
  [{oneway:'yes'},{junction:'roundabout'},{'turn:lanes:backward':'through'},{lanes:'4'}],
  [{motorcycle:'no'},{lanes:'1'},{access:'private'},{'motorcycle:lanes:forward':'no'}]
 ];
 for(const tags of cases){
   const {make}=network({tags}),a=make(),b=make({widenRoads:true});
   assert.equal(b.metadata.widenedRoadCount,0);
   for(const key of ['lanes','roads','movements','signalGroups'])assert.deepEqual(a[key],b[key]);
 }
 const {make}=network();assert.equal(make({widenRoads:true,drivingSide:'left'}).metadata.widenedRoadCount,0);
});
test('read directional motorcycle restrictions, explicit lane access, and node-based no-turn relations',()=>{
 const restriction=(from,to,tag)=>({type:'relation',tags:{type:'restriction',[tag]:'no_left_turn'},members:[
  {type:'way',role:'from',ref:from},{type:'node',role:'via',ref:101},{type:'way',role:'to',ref:to}
 ]});
 const {make}=network({tags:[
   {lanes:4,'motorcycle:lanes:backward':'no|yes'},{'two_stage_turn:motorcycle':'yes'},{},{}
 ],rel:[restriction(3,4,'restriction:motorcycle'),restriction(4,1,'restriction')]});
 const j=make({widenRoads:true}),incoming=id=>j.lanes.filter(l=>l.to==='c'&&l.roadId===String(id));
 const [a,b]=incoming(1);
 assert(!a.motorcycleAllowed);assert(b.motorcycleAllowed&&b.motorcycleExplicit);
 assert(b.twoStageLeft&&!b.motorcycleLeftAllowed);
 assert(incoming(2).every(l=>l.twoStageLeft));
 const left=id=>j.movements.filter(m=>m.turn==='left'&&incoming(id).some(l=>l.id===m.fromLane));
 for(const id of [1,2,3]){assert(left(id).length);assert(left(id).every(m=>!m.motorcycleAllowed))}
 assert.equal(left(4).length,0);
});
test('on a widened signalised crossing two adults or two wheelchairs per side can cross and leave',()=>{
 const S=require('../junction/simulation.js');
 for(const type of ['adult','wheelchair']){
  const j=network({walks:true}).make({widenRoads:true});
  j.trafficMode='permissive';
  for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
  for(const e of j.pedestrianEntries)e.profiles={'weekday:pedestrian':Array(97).fill(0)};
  const sim=S.create(j,{seed:417,pedestrianMode:'crossing',signalMode:'fixed',
    pedMix:{adult:+(type==='adult'),child:0,elder:0,wheelchair:+(type==='wheelchair')}});
  const starts=j.pedestrianEntries.filter(e=>e.z>99);
  assert.equal(starts.length,2);
  for(const e of starts)assert(sim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:12,count:2}));
  const seen=new Set;
  for(let k=1;k<=3600;k++){
   sim.step(1,false);
   for(const a of sim.agents){
    assert.equal(a.type,type);
    if(a.onCrosswalk){seen.add(a.id);assert(a.speed>=.2,'pedestrian stopped mid-crossing')}
   }
   if(k%300===0&&sim.stats().done===4)break;
  }
  const {requested,done,incidents,unroutable,crossingService:s}=sim.stats();
  assert.deepEqual([requested,done,incidents,unroutable,seen.size,s.started,s.cleared],[4,4,0,0,4,4,4]);
 }
});
