'use strict';
// Independent four-arm scene. Use actual road generation, vehicle requests,
// queueing, route choice, MOBIL changes and the MPC or manual controller.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../junction/core.js'),S=require('../junction/simulation.js');
function scene({lanes=2,tags={},widenRoads=true,angles=[0,78,180,258],restricted=false}={}){
 const node=(key,x,z)=>({key,x,z,y:0,in:[],out:[],ref:key}),c=node('c',0,0),nodes=[c],roads=[],edges=[];
 for(const [i,deg] of angles.entries()){
  const t=deg*Math.PI/180,b=node('n'+i,200*Math.sin(t),200*Math.cos(t));nodes.push(b);
  const r={id:b.key,a:c,b,width:lanes*3.3,highway:'residential',tags:{lanes,...(i===0?tags:{})}};roads.push(r);
  for(const [a,d] of [[c,b],[b,c]]){
   const e={a,b:d,r,level:0,yaw:Math.atan2(d.x-a.x,d.z-a.z),off:r.width/4};a.out.push(e);d.in.push(e);edges.push(e);
  }
 }
 const scene={name:'synthetic',origin:{lat:23.5,lon:120.5},roads,walks:[],buildings:[]},g={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 const elements=[{type:'node',id:1,...scene.origin,tags:{highway:'traffic_signals'}}];
 if(restricted)elements.push({type:'relation',tags:{type:'restriction','restriction:motorcycle':'no_left_turn'},members:[{type:'way',role:'from',ref:'n0'},{type:'way',role:'to',ref:'n1'},{type:'node',role:'via',ref:'c'}]});
 const j=C.snapshot(scene,g,c,100,{widenRoads,raw:{elements}});
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 return j;
}
function run({type='motorcycle',dest=3,mode='permissive',manual=false,seed=417,...opt}={}){
 const j=scene(opt);j.trafficMode=mode;
 const e=j.entryPoints[0],s=S.create(j,{seed,pedestrianMode:'none',signalMode:manual?'manual':'mpc',vehicleMix:{car:+(type==='car'),truck:0,bus:0,motorcycle:+(type==='motorcycle')}});
 const setDest=id=>e.od={'weekday:vehicle':Object.fromEntries(j.exitPoints.map(d=>[d.id,+(d.id==='out-'+id)]))};
 setDest(dest);
 if(manual)s.requestSignal('c',null);
 const schedule=(count=1,duration=.1,start=s.stats().elapsed)=>s.scheduleEvent({entryId:e.id,metric:'vehicle',count,duration,start});
 return {s,e,j,schedule,setDest};
}
function direct(testCase,n=1){
 const {s,schedule}=run(testCase);
 assert(schedule(n,n*.1));s.step(n,false);
 return s;
}
function lanesFor(s){return s.agents.map(a=>a.route.lanes)}
test('lane choice follows legal direction, one OD weight per exit, outer through in free flow',()=>{
 for(const seed of [417,732,1031])for(const dest of [2,3,4]){
   const {s,j,e,schedule}=run({dest,seed});
   assert.equal(j.metadata.widenedRoadCount,4);
   const routes=s.routes.get(e.id);
   assert.equal(routes.length,3);
   assert.equal(new Set(routes.map(r=>r.exitId)).size,3);
   assert.deepEqual(S.odWeights(j,e,routes,7.5,'weekday','auto'),routes.map(r=>+(r.exitId==='out-'+dest)));
   assert(schedule());s.step(1,false);
   const lane=dest===2?1:2;
   assert.deepEqual(lanesFor(s),[['L1-'+lane,'L'+(dest-1)*2+'-'+lane]]);
   const m=j.movements.find(m=>m.id===s.agents[0].route.zones[0].movementId);
   assert.equal(m.turn,['left','through','right'][dest-2]);
   s.step(800,false);
   assert.equal(s.stats().done,1);assert.equal(s.stats().incidents,0);
 }
});
test('a second through motorcycle may use the inner lane when the outer entry is occupied',()=>{
 const s=direct({},2);
 assert.deepEqual(lanesFor(s),[['L1-2','L4-2'],['L1-1','L4-1']]);
 s.step(800,false);assert.equal(s.stats().done,2);assert.equal(s.stats().incidents,0);
});
test('a full entry uses available safe packing positions, keeps the next vehicle pending',()=>{
 const s=direct({manual:true},7);
 assert.equal(s.stats().requested,7);
 assert.equal(s.stats().spawned,6);assert.equal(s.stats().unroutable,0);
 for(const l of ['L1-1','L1-2']){
   const group=s.agents.filter(a=>a.route.lanes[0]===l);
   assert.equal(group.length,3);
   for(const a of group)for(const b of group)if(a.id!==b.id){
     assert(Math.abs(a.pose.x-b.pose.x)>=(a.width+b.width)/2+S.clearance(a,b)-1e-6);
   }
 }
 s.step(40,false);
 assert.equal(s.stats().spawned,7);
});
test('entry retry preserves the original OD assignment even if the next interval changes',()=>{
 const {s,setDest,schedule}=run({manual:true,type:'car'});
 assert(schedule(2,.2));s.step(2,false);
 setDest(2);assert(schedule());s.step(1,false);
 assert.equal(s.stats().requested,3);assert.equal(s.stats().spawned,2);assert.equal(s.stats().unroutable,0);
 setDest(4);s.step(65,false);
 assert.equal(s.stats().spawned,3);assert.equal(s.agents[2].route.exitId,'out-2');
 assert.equal(s.agents[2].route.lanes[0],'L1-1');
});
test('actual motorcycle tags override preference, including when a lane change could otherwise occur',()=>{
 for(const [access,lane] of [['yes|no',1],['no|yes',2]]){
   const {s,schedule}=run({lanes:4,widenRoads:false,tags:{'motorcycle:lanes:backward':access}});
   const seen=new Set;assert(schedule(4,8));
   for(let t=0;t<600;t++){
     s.step(1,false);
     // Restrictions apply to inbound road n0 only. A MOBIL change on the
     // outgoing arm rebases the route on L4, a different, unrestricted road.
     for(const a of s.agents)if(a.route.lanes[0].startsWith('L1-')){
       seen.add(a.id);assert.equal(a.route.lanes[0],'L1-'+lane);
     }
   }
   assert.equal(seen.size,4);assert.equal(s.stats().done,4);assert.equal(s.stats().unroutable,0);
 }
});
test('explicit motorcycle turn restrictions and indirect-left rules do not silently reroute',()=>{
 for(const params of [
    {lanes:4,widenRoads:false,tags:{'motorcycle:lanes:backward':'no|yes'}},
    {widenRoads:false,tags:{'two_stage_turn:motorcycle':'yes'}},
    {restricted:true}]){
   const s=direct({dest:2,...params});
   assert.equal(s.stats().requested,1);assert.equal(s.stats().unroutable,1);
   assert.equal(s.stats().spawned,0);assert.equal(s.stats().unfit,1);
   const cars=direct({dest:2,type:'car',...params});
   assert.equal(cars.agents[0].route.exitId,'out-2');
 }
});
test('Taiwan three-lane ordinary through traffic uses outer two unless lane access is explicit',()=>{
 const implicit=direct({lanes:6,widenRoads:false},3);
 assert(implicit.agents.every(a=>a.route.lanes[0]!=='L1-1'));
 const explicit=direct({lanes:6,widenRoads:false,tags:{'motorcycle:lanes:backward':'yes|no|no'}});
 assert.equal(explicit.agents[0].route.lanes[0],'L1-1');
});
test('directional phases retain legacy routing unless the widening option is on',()=>{
 const s=direct({lanes:4,widenRoads:false,mode:'directional'});
 assert.deepEqual(lanesFor(s),[['L1-1','L4-1']]);
 assert.deepEqual(lanesFor(direct({mode:'directional',widenRoads:true})),[['L1-2','L4-2']]);
});
