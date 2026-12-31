'use strict';
// From the 0.935.1 root, invoke once per engine in a fresh process.
// node tests/platoon-09351.cjs ../v9     node tests/platoon-09351.cjs .
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
require(path.join(root,'junction/version.js'));
const {S,cross}=require(path.join(root,'tests/signal-fixture-09335.cjs'));
const seeds=[417,732,1031],round=x=>+x.toFixed(4),sec=ticks=>round(ticks*S.DT);
const standard={count:12,duration:24,end:120,two:false,release:0,truck:0};
const cases={free:{count:1,duration:2},green:{},opposing:{two:true},release:{release:30},mixed:{truck:30}};
function median(values) {
 if(!values.length)return null;
 const a=values.slice().sort((x,y)=>x-y),n=a.length;
 return round((a[(n-1)>>1]+a[n>>1])/2);
}
// Flat, straight test arms only. Test the actual physical rectangles on four axes.
function overlap(a,b){
 const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z;
 if(Math.hypot(x,z)>(Math.hypot(a.width,a.length)+Math.hypot(b.width,b.length))/2)return false;
 for(const vehicle of [a,b])for(const theta of [vehicle.pose.yaw,vehicle.pose.yaw+Math.PI/2]){
   const extent=q=>(Math.abs(Math.cos(theta-q.pose.yaw))*q.length+Math.abs(Math.sin(theta-q.pose.yaw))*q.width)/2;
   if(Math.abs(x*Math.sin(theta)+z*Math.cos(theta))>=extent(a)+extent(b)-1e-6)return false;
 }
 return true;
}
function run(name,seed,matched=false,offset=0){
 const input={...standard,...cases[name]};
 const j=offset?require(path.join(root,'tests/multi-crossing-09337.cjs')).fixture(offset,{side:0,joined:true}).j:cross();
 const marks=offset?S.crossingLinks(j).map(l=>({width:l.width,length:Math.hypot(l.b.x-l.a.x,l.b.z-l.a.z),pose:{
   x:(l.a.x+l.b.x)/2,z:(l.a.z+l.b.z)/2,yaw:Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)}})):[];
 if(offset){input.offset=offset;assert.equal(marks.length,4);}
 const nearStops=new Set(),stripeStops=new Set();
 // In natural 70/30 trials, a blocked entrance retries route selection and
 // consumes extra random draws. Separately replay the original mixed sequence
 // for seed 417, using only the public mix control, without modifying the engine.
 if(matched){
   assert.equal(name,'mixed');assert.equal(seed,417);
   input.truckPositions=[4,5,9,12];
 }
 const s=S.create(j,{seed,pedestrianMode:offset?'crossing':'none',signalMode:'manual',vehicleMix:{car:100-input.truck,truck:input.truck,motorcycle:0,bus:0}});
 const pair=s.getPlan()[0].phases.find(p=>p.kind==='through'&&p.groupIds.includes('SG1'));
 const entries=new Map();
 for(const index of input.two?[0,2]:[0]){
   const e=j.entryPoints[index],group=j.signalGroups[index],routes=s.routes.get(e.id);
   const movement=pair.movementIds.find(id=>group.movementIds.includes(id));
   const line=j.stopLines.find(l=>l.groupId===group.id);
   assert(movement&&line&&routes.some(r=>r.zones[0].movementId===movement));
   assert.equal(j.movements.find(m=>m.id===movement).turn,'through');
   e.od={'weekday:vehicle':Object.fromEntries(routes.map(r=>[r.exitId,+(r.zones[0].movementId===movement)]))};
   assert(s.scheduleEvent({entryId:e.id,metric:'vehicle',start:0,duration:input.duration,count:input.count}));
   entries.set(e.id,{movement,group,line});
 }
 if(input.release)assert(s.requestSignal('c',null));
 const releaseTick=Math.round(input.release/S.DT);
 const cars=new Map,contacts=new Set;
 let badEntry=0,redStops=0;
 for(let t=1;t<=Math.round(input.end/S.DT);t++){
   if(input.release&&t===releaseTick+1)assert(s.requestSignal('c',pair.id));
   if(matched&&cars.size<input.count){
     const truck=input.truckPositions.includes(cars.size+1);
     s.setVehicleMix({car:+!truck,truck:+truck,bus:0,motorcycle:0});
   }
   s.step(1,false);
   const agents=s.agents;
   for(const {group,movement} of entries.values())if(t>releaseTick)
     assert.equal(s.movementState(group,movement),'green');
   for(let i=0;i<agents.length;i++){
     const a=agents[i],z=a.route.zones[0];
     const {movement,group,line}=entries.get(a.entryId);
     assert.equal(z.movementId,movement);
     // Distance from the projected front bumper to the displayed stop line.
     const d=(line.center.x-a.pose.x)*Math.sin(group.approachYaw)
       +(line.center.z-a.pose.z)*Math.cos(group.approachYaw)-a.length/2;
     assert(Math.abs(z.stop-a.progress-a.length/2-d)<1e-6);
     const green=s.movementState(group,movement)==='green';
     const row=cars.get(a.id)||{id:a.id,entry:a.entryId,type:a.type,lineGreenStop:0,redWaiting:false,
          reason:null,nearMinSpeed:null,crossSec:null,crossSpeed:null};
     cars.set(a.id,row);
     for(let k=0;k<i;k++)if(overlap(a,agents[k]))contacts.add(a.id+'-'+agents[k].id);
     if(offset&&a.speed<.2){
       if(green&&d>=0&&d<=20)nearStops.add(a.id);
       if(marks.some(mark=>overlap(a,mark)))stripeStops.add(a.id);
     }
     if(d>=0&&d<=2){
       if(green){
         row.nearMinSpeed=Math.min(row.nearMinSpeed??Infinity,a.speed);
         if(a.speed<.2){row.lineGreenStop++;row.reason??=a.blockReason||'unknown';}
       }else if(a.speed<.2&&!row.redWaiting){row.redWaiting=true;redStops++;}
     }
     if(d<0&&row.crossSec===null){
       if(!green)badEntry++;
       row.crossSec=sec(t); row.crossSpeed=round(a.speed);
     }
   }
   if(t%100===0){
     const q=s.stats();assert.equal(q.requested,q.done+q.queued+q.active+q.unroutable);
   }
 }
 const lanes=[];
 for(const entry of entries.keys()){
   const rows=[...cars.values()].filter(a=>a.entry===entry);
   const crossed=rows.filter(a=>a.crossSec!==null).sort((a,b)=>a.crossSec-b.crossSec);
   const gaps=crossed.slice(1).map((a,i)=>round(a.crossSec-crossed[i].crossSec));
   const restart=crossed.filter(a=>!a.redWaiting&&a.lineGreenStop);
   const opened=crossed.filter(a=>a.crossSec>input.release&&a.crossSec<=input.release+30);
   lanes.push({entry,seen:rows.length,crossed:crossed.length,flow30:opened.length,
     newStops:rows.filter(a=>!a.redWaiting&&a.lineGreenStop).length,
     restarted:restart.length,greenStopSeconds:sec(rows.reduce((sum,a)=>sum+a.lineGreenStop,0)),
     minCrossSpeed:crossed.length?Math.min(...crossed.map(a=>a.crossSpeed)):null,
     gapMedian:median(gaps),gapMax:gaps.length?Math.max(...gaps):null,gaps,
     cars:rows.map(a=>({...a,nearMinSpeed:a.nearMinSpeed==null?null:round(a.nearMinSpeed),lineGreenStop:sec(a.lineGreenStop)}))});
 }
 if(matched)assert.deepEqual([...cars.values()].map((a,i)=>a.type==='truck'?i+1:0).filter(Boolean),input.truckPositions);
 const stats=s.stats();
 assert.equal(stats.requested,input.count*entries.size);
 assert.equal(stats.requested,stats.done+stats.active+stats.queued+stats.unroutable);
 return {name,seed,input,...(offset?{nearStops20:nearStops.size,stripeStops:stripeStops.size}:{}),requested:stats.requested,done:stats.done,incidents:stats.incidents,overlaps:contacts.size,badEntry,redStops,lanes};
}
function main(){
 const samples=[];
 for(const name of Object.keys(cases))for(const seed of seeds)samples.push(run(name,seed));
 assert.deepEqual(run('green',417),samples.find(a=>a.name==='green'&&a.seed===417));
 const output={schema:'CruxFlow-platoon/1',version:global.PBFCruxVersion.version,node:process.version,
   dt:S.DT,units:{time:'s',speed:'m/s',distance:'m'},stop:{within:2,slowerThan:.2},repeatGreen417:true,samples,matched417:run('mixed',417,true),
   marked:[12,15,20].map(d=>run('green',417,false,d))};
 console.log(JSON.stringify(output,null,2));
 if(process.argv.includes('--check')){
   for(const r of [...samples,output.matched417,...output.marked]){
     assert.equal(r.done,r.requested);
     assert.equal(r.overlaps+r.incidents+r.badEntry,0);
     if(r.name==='release')assert.equal(r.redStops,1);
     if(r.input.offset)assert.equal(r.nearStops20+r.stripeStops,0);
     for(const lane of r.lanes){assert.equal(lane.crossed,r.input.count);assert.equal(lane.newStops,0);}
   }
 }
}
if(require.main===module)main();
module.exports={run,median};
