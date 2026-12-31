// Mixed traffic from the public arrival API. No editing of initial poses,
// lamp times, sensor data, route or start order. Vehicles may queue outside.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.');
const {S,cross}=require('./tw-fixture-09352.cjs')(root);
const M=require(root+'/junction/models.js');
require(root+'/junction/version.js');
M.configure(require(path.resolve(process.env.PBF_JSCAD_MODELING)));
const models=Object.fromEntries(['car','motorcycle','bus','truck','bicycle'].map(t=>[t,M.build(t)]));
function overlap(a,b){
 const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z;
 if(x*x+z*z>((Math.hypot(a.length,a.width)+Math.hypot(b.length,b.width))/2)**2)return false;
 for(const body of [a,b])for(const t of [body.pose.yaw,body.pose.yaw+Math.PI/2]){
   const r=q=>(Math.abs(Math.cos(t-q.pose.yaw))*q.length+Math.abs(Math.sin(t-q.pose.yaw))*q.width)/2;
   if(Math.abs(x*Math.sin(t)+z*Math.cos(t))>=r(a)+r(b)-1e-6)return false;
 }
 return true;
}
function run(seed,signalMode,widenRoads){
 const j=cross({angles:[0,68,180,248],widenRoads});
 const s=S.create(j,{seed,signalMode,pedestrianMode:'none',vehicleMix:{car:60,motorcycle:40,bus:0,truck:0},geometryMode:'JSCAD',model:t=>models[t]});
 for(const e of j.entryPoints)for(const [metric,count]of [['vehicle',10],['bicycle',4]])
   assert(s.scheduleEvent({entryId:e.id,metric,start:0,duration:240,count}));
 const seen=new WeakSet,overlaps=new Set,wrong=[],order={},types={};
 let worst=null,mutual=0,mismatch=0;
 for(let k=1;k<=9000;k++){
   s.step(1,false);
   const cars=s.agents;
   const [a,b,c,d]=j.signalGroups.map(g=>s.mainSignal(g));
   if(a!==c||b!==d||a==='green'&&b==='green')mismatch++;
   for(let i=0;i<cars.length;i++){
     const q=cars[i],z=q.route.zones[0];
     if(!order[q.id]){order[q.id]=[q.entryId,q.type,q.route.exitId];types[q.type]=(types[q.type]||0)+1}
     if(!worst||q.queueSeconds>worst.s)worst={s:q.queueSeconds,id:q.id,type:q.type,reason:q.blockReason,blockedBy:q.blockerId};
     if(q.blockerId!=null&&q.id<q.blockerId&&q.speed<.2&&cars.some(u=>u.id===q.blockerId&&u.speed<.2&&u.blockerId===q.id))mutual++;
     if(!seen.has(q)){
       assert(z);
       if(q.progress+q.length/2>z.stop+1e-7){
         const g=j.signalGroups.find(g=>g.movementIds.includes(z.movementId));
         if(s.movementState(g,z.movementId)!=='green')wrong.push([k,q.id]);
         seen.add(q);
       }
     }
     for(let j=0;j<i;j++)if(overlap(q,cars[j]))overlaps.add([q.id,cars[j].id].sort().join('/'));
   }
   if(k>=2400&&k%100===0&&s.stats().done===56)break;
 }
 const {done,requested,incidents,unroutable,spawned}=s.stats();
 const remaining=s.agents.map(q=>[q.id,q.type,q.blockReason,q.blockerId,q.blockSection]);
 if(worst)worst.s=+worst.s.toFixed(1);
 console.log(JSON.stringify({version:global.PBFCruxVersion.version,seed,signalMode,widenRoads,requested,spawned,done,types,worst,mutualSeconds:mutual/10,incidents,unroutable,mismatch,wrong,overlaps:[...overlaps],remaining,order}));
 assert.equal(requested,56);
 assert.equal(spawned-done,remaining.length);
 if(process.argv.includes('--check')){
  assert.equal(done,56);assert.equal(incidents+unroutable+mismatch+wrong.length+overlaps.size,0);
 }
}
for(const seed of [417,732,1031])for(const mode of ['maxpressure','mpc'])for(const wide of [false,true])run(seed,mode,wide);
