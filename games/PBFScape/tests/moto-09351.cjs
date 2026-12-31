'use strict';
// PBF_JSCAD_MODELING=/path/to/node_modules/@jscad/modeling node tests/moto-09351.cjs ../v9
// PBF_JSCAD_MODELING=/path/to/node_modules/@jscad/modeling node tests/moto-09351.cjs . --check
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const {S,cross}=require(root+'/tests/signal-fixture-09335.cjs');
require(root+'/junction/version.js');
const model=require(root+'/junction/models.js');
const pkg=process.env.PBF_JSCAD_MODELING?path.resolve(process.env.PBF_JSCAD_MODELING):'@jscad/modeling';
model.configure(require(pkg));
const angles=[0,68,180,248],width=8,seed=417,round=n=>+n.toFixed(4);
const bike='motorcycle',bus='bus';
const shapes=Object.fromEntries([bike,bus].map(type=>[type,model.build(type).collider]));
function size(type,mesh){
 const [width,length,height,target]=S.sizes[type];
 return mesh?{...shapes[type],target}:{width,length,height,target};
}
// Independent footprint separation, using the simulated chassis centre and yaw.
function overlap(a,b){
 const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z;
 for(const q of [a,b])for(const t of [q.pose.yaw,q.pose.yaw+Math.PI/2]){
   const radius=v=>(Math.abs(Math.cos(t-v.pose.yaw))*v.length+Math.abs(Math.sin(t-v.pose.yaw))*v.width)/2;
   if(Math.abs(x*Math.sin(t)+z*Math.cos(t))>=radius(a)+radius(b)-1e-6)return false;
 }
 return true;
}
function scenario(name,mesh){
 const j=cross({angles,width}),s=S.create(j,{seed,pedestrianMode:'none',signalMode:'manual',
    model:mesh?id=>model.build(id):undefined});
 const g=j.signalGroups[3],e=j.entryPoints[3],routes=s.routes.get(e.id);
 const pair=s.getPlan()[0].phases.find(p=>p.kind==='through'&&p.groupIds.includes(g.id));
 const line=j.stopLines.find(l=>l.groupId===g.id);
 const turn=id=>j.movements.find(m=>m.id===id).turn;
 const dist=a=>(line.center.x-a.pose.x)*Math.sin(g.approachYaw)+(line.center.z-a.pose.z)*Math.cos(g.approachYaw)-a.length/2;
 const state=a=>s.movementState(g,a.route.zones[0].movementId);
 assert.equal(e.id,'in-4');
 assert.deepEqual(g.movementIds.map(turn),['left','through','right']);
 const natural=name==='generated',both=name==='bothGreen';
 const spacing=round(size(bike,mesh).width+.12);
 assert(s.requestSignal('c',null));
 if(natural){
   // Control the requested turns and vehicle classes, but allow natural spawning,
   // lane packing, braking, waiting and release. No poses are assigned here.
   const steer=id=>{e.od={'weekday:vehicle':Object.fromEntries(routes.map(r=>[r.exitId,+(r.zones[0].movementId===id)]))}};
   const mix=type=>s.setVehicleMix({car:0,truck:0,bus:+(type===bus),motorcycle:+(type===bike)});
   steer('M11');mix(bike);
   assert(s.scheduleEvent({entryId:e.id,start:0,duration:6,count:3,metric:'vehicle'}));
   for(let k=1;k<=300;k++){
     s.step(1,false);
     if(s.agents.length===1)steer('M12');
     if(s.agents.length===2)mix(bus);
   }
   assert.equal(s.stats().requested,3);
   assert.equal(s.stats().spawned,3);
   assert.deepEqual(s.agents.map(q=>q.type),[bike,bike,bus]);
   assert.deepEqual(s.agents.map(q=>q.route.zones[0].movementId),['M11','M12','M12']);
 }else{
   // Deliberately stress two well-separated initial positions on the same lane.
   s.step(300,false);
   const inject=(id,type,movement,lateral,behind)=>{
     const route=routes.find(r=>r.zones[0].movementId===movement);
     const {width,length,height,target}=size(type,mesh);
     const progress=route.zones[0].stop-length/2-.3-behind,pose=S.pose(route.path,progress);
     pose.x+=lateral*Math.cos(pose.yaw);pose.z-=lateral*Math.sin(pose.yaw);
     s.agents.push({id,route,width,length,height,target,type,metric:'vehicle',pose,progress,speed:0,lateral,wait:0,entryId:e.id});
   };
   inject(63,bike,both?'M10':'M11',both?-spacing/2:0,0);
   inject(64,bike,'M12',both?spacing/2:spacing,0);
   inject(65,bus,'M12',0,size(bike,mesh).length+.65);
 }
 const vehicles=s.agents.slice();
 const log=vehicles.map(a=>({id:a.id,type:a.type,move:a.route.zones[0].movementId,firstGreen:null,greenStopSec:0,
   exitBlockedSec:0,firstBlocker:null,crossSec:null,crossLamp:null,doneSec:null}));
 const contacts=new Set,trace=[],lights=[];
 let last;
 for(let k=0;k<=1600;k++){
   if(k===1)assert(s.requestSignal('c',g.id));
   if(k===901)assert(s.requestSignal('c',pair.id));
   if(k===1101)assert(s.requestSignal('c',g.id));
   if(k)s.step(1,false);
   const at=round(k*S.DT);
   const lamp=g.movementIds.map(m=>s.movementState(g,m));
   if(last!==lamp.join()){lights.push([at,...lamp]);last=lamp.join();}
   if(k>=1&&k<=900)assert.deepEqual(lamp,['green','red','green']);
   for(const [i,a] of vehicles.entries()){
      const l=log[i];
      if(!s.agents.includes(a)){l.doneSec??=at;continue;}
      assert.equal(a.width,size(a.type,mesh).width);
      assert.equal(a.length,size(a.type,mesh).length);
      if(l.crossSec===null)assert(Math.abs(a.route.zones[0].stop-a.progress-a.length/2-dist(a))<1e-6);
      for(const b of s.agents)if(a.id<b.id&&overlap(a,b))contacts.add(a.id+'-'+b.id);
      if(dist(a)<-1e-7&&l.crossSec===null){l.crossSec=at;l.crossLamp=state(a);}
      if(!k||state(a)!=='green')continue;
      l.firstGreen??=at;
      if(l.crossSec===null&&k<=900&&a.speed<.2&&dist(a)>=0&&dist(a)<=2){
        l.greenStopSec+=S.DT;
        if(a.blockReason==='轉彎／出口空間不足'){l.exitBlockedSec+=S.DT;l.firstBlocker??=a.blockerId;}
      }
   }
   if([0,1,10,30,60,100,200,900,950,1000,1100,1170,1350,1600].includes(k))trace.push({at,active:s.agents.map(a=>({
      id:a.id,lamp:state(a),front:round(dist(a)),lateral:round(a.lateral||0),speed:round(a.speed),
      reason:a.blockReason||null,blocker:a.blockerId??null
   }))});
 }
 for(const l of log){l.greenStopSec=round(l.greenStopSec);l.exitBlockedSec=round(l.exitBlockedSec);}
 return {name,geometry:mesh?'JSCAD':'default',spacing,lights,log,contacts:[...contacts],incidents:s.stats().incidents,done:s.stats().done,trace};
}
const samples=[];
for(const mesh of [false,true])for(const kind of ['generated','centerRed','bothGreen'])samples.push(scenario(kind,mesh));
console.log(JSON.stringify({schema:'CruxFlow-moto/1',version:global.PBFCruxVersion.version,node:process.version,
 jscad:require(pkg+'/package.json').version,shapes,dt:S.DT,units:{time:'s',distance:'m',speed:'m/s'},width,angles,seed,samples},null,2));
if(process.argv.includes('--check')){
 for(const q of samples){
   assert.equal(q.contacts.length+q.incidents,0);
   assert.equal(q.done,3);
   for(const a of q.log){
     assert.equal(a.crossLamp,'green');
     assert(a.doneSec!==null&&a.doneSec<=160);
     if(a.move==='M11')assert(a.crossSec>90);
     if(a.type===bike&&a.move!=='M11')assert(a.crossSec>0&&a.crossSec<10);
   }
 }
}
