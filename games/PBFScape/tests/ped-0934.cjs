'use strict';
// Run from the candidate root with a second, unpacked 0.933.7 root.
// node tests/ped-0934.cjs ../v7 [417,732,1031] [light,dense,slow,rotated,long,crossing]
// Same fixture generator, event counts, random seed and step for each pair.
const path=require('node:path'),assert=require('node:assert/strict');
const {fixture}=require('./multi-crossing-09337.cjs');
const current=path.resolve(__dirname,'..');
const settings={
 light:{count:4},dense:{count:8},
 slow:{count:6,mix:{adult:55,child:12,elder:18,wheelchair:15}},
 rotated:{count:6,angle:27},
 long:{count:12,duration:120,seconds:630},
 crossing:{count:4,seconds:630,cars:1,marked:true}
};
function plaza(angle=0){
 // Four separate pavement links sharing a vertex south-west of a junction.
 // The nearest arm ends 7 m from the road centre, beyond the marked landings.
 const {j}=fixture(15,{joined:true,width:8});
 const center={x:-19,z:-19,y:0},offsets=[[-12,0],[12,0],[0,-12],[0,12]];
 const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180);
 const pt=([x,z])=>({x:center.x+x*c+z*s,z:center.z+z*c-x*s,y:0});
 j.pedestrianLinks=offsets.map((v,i)=>({a:pt(v),b:center,id:'w'+i,width:1.6}));
 j.pedestrianEntries=j.pedestrianLinks.map((l,i)=>({id:'P'+i,linkId:l.id,end:'a',...l.a,profiles:{'weekday:pedestrian':Array(97).fill(0)}}));
 j.pedestrianExits=j.pedestrianEntries.map(e=>({...e,id:'E'+e.id}));
 return j;
}
// Independent planar SAT, including effective wheelchair dimensions.
function overlaps(a,b){
 const dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
 if(dx*dx+dz*dz>((a.width+a.length+b.width+b.length)/2)**2)return false;
 for(const q of [a,b])for(const t of [q.pose.yaw,q.pose.yaw+Math.PI/2]){
   const extent=u=>(Math.abs(Math.cos(t-u.pose.yaw))*u.length+Math.abs(Math.sin(t-u.pose.yaw))*u.width)/2;
   if(Math.abs(dx*Math.sin(t)+dz*Math.cos(t))>=extent(a)+extent(b)-1e-6)return false;
 }
 return true;
}
function measure(root,seed,name,install){
 const S=require(path.join(path.resolve(root),'junction/simulation'));
 const {count,duration=30,seconds=90,angle=0,mix,cars=0,marked=false}=settings[name];
 const j=marked?fixture(15,{side:32,joined:true,width:8}).j:plaza(angle);
 const sim=S.create(j,{seed,pedestrianMode:marked?'crossing':'full',signalMode:'fixed',pedMix:mix});
 if(install)install(j,sim);
 const stripes=new Map(S.crossingLinks(j).map(l=>[l.id,{length:8-.04,width:2.5,pose:{
   x:(l.a.x+l.b.x)/2,z:(l.a.z+l.b.z)/2,yaw:Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)}}]));
 for(const [entries,metric,n] of [[j.pedestrianEntries,'pedestrian',count],[j.entryPoints,'vehicle',cars]])
   if(n)for(const e of entries)assert(sim.scheduleEvent({entryId:e.id,metric,start:0,duration,count:n}));
 const people=new Map(),touches=new Set(),types={},reasons={},directions=[0,0],longIds=new Set();
 let blocked=0,cycles=0,cycleQueue=0,signal=0,slow=0,physical=0,roadStop=0,maxSlow=0,maxBlocked=0;
 let redEntry=0,redClear=0,wrongRoad=0,walkTime=0,blockedAfter=0;
 const sec=n=>+(n*S.DT).toFixed(3);
 for(let k=1;k<=Math.round(seconds/S.DT);k++){
   sim.step(1,false);
   const agents=sim.agents,walkers=agents.filter(a=>a.metric==='pedestrian');
   const active=new Map(walkers.map(a=>[a.id,a]));
   walkTime+=walkers.length;
   for(const a of walkers){
     if(!people.has(a.id)){
       people.set(a.id,{slow:0,blocked:0});
       types[a.type]=(types[a.type]||0)+1;
     }
     const hist=people.get(a.id),stopped=a.speed<.2&&!a.fallen;
     if(hist.prev){
       const d=Math.hypot(hist.prev.x-a.pose.x,hist.prev.z-a.pose.z);
       assert(d<=2.1*S.DT+1e-6,'discontinuous step');
       if(d<.2*S.DT-1e-8)physical++;
     }
     hist.prev={...a.pose};
     for(const b of agents){
       if(a===b||b.metric==='pedestrian'&&b.id<a.id)continue;
       if(overlaps(a,b))touches.add(a.id+'-'+b.id);
     }
     if(marked){
       const id=a.route.crossingId,stripe=stripes.get(id),body=overlaps(a,stripe);
       for(const [other,s] of stripes)if(id!==other&&overlaps(a,s))wrongRoad++;
       if(body&&!hist.entered){
         hist.entered=true;
         if(sim.pedestrianSignal(id)==='red')redEntry++;
       }
       if(!body&&hist.entered&&!hist.cleared){
         const q=stripe.pose,along=p=>(p.x-q.x)*Math.sin(q.yaw)+(p.z-q.z)*Math.cos(q.yaw);
         if(along(a.pose)*along(a.route.path.points[0])<0){
           hist.cleared=true;directions[Number(along(a.pose)>0)]++;
           if(sim.pedestrianSignal(id)==='red')redClear++;
         }
       }
       if(body&&stopped)roadStop++;
     }
     const held=stopped&&(active.has(a.blockerId)||people.has(a.blockerId));
     hist.slow=stopped?hist.slow+1:0;
     hist.blocked=held?hist.blocked+1:0;
     maxSlow=Math.max(maxSlow,hist.slow);maxBlocked=Math.max(maxBlocked,hist.blocked);
     if(hist.slow*S.DT>=10)longIds.add(a.id);
     if(!stopped)continue;
     slow++;
     const r=a.blockReason||'other';
     reasons[r]=(reasons[r]||0)+1;
     if(['行人號誌等待','綠燈剩餘時間不足','行人紅燈'].includes(r))signal++;
     if(!held)continue;
     blocked++;
     if(hist.cleared)blockedAfter++;
     let head=a;
     const chain=new Set();
     while(head&&head.speed<.2&&!head.fallen&&!chain.has(head)){
       chain.add(head);head=active.get(head.blockerId);
     }
     if(chain.has(head)){cycleQueue++;if(head===a)cycles++}
   }
   if(k%100===0){
     const st=sim.stats();
     assert.equal(st.requested,st.done+st.queued+st.active+st.unroutable);
   }
 }
 const ev=sim.evaluation(),p=ev.pedestrian,v=ev.vehicle;
 assert.equal(p.arrivals,count*j.pedestrianEntries.length);assert.equal(v.arrivals,cars*j.entryPoints.length);
 return {seed,name,arrivals:p.arrivals,completed:p.completed,vehicles:[v.arrivals,v.completed],seen:people.size,
   types,unfinished:ev.unfinished,rejected:ev.rejected,incidents:ev.incidents,overlaps:touches.size,
   directions,redEntry,redClear,wrongRoad,roadStop:sec(roadStop),afterCrossing:sec(blockedAfter),
   blocked:sec(blocked),cycles:sec(cycles),cycleQueue:sec(cycleQueue),signal:sec(signal),
   slow:sec(slow),physical:sec(physical),longIds:longIds.size,maxSlow:sec(maxSlow),maxBlocked:sec(maxBlocked),
   inSystem:sec(walkTime),boundary:+p.boundary.toFixed(3),delay:+p.delay.toFixed(3),
   reasons:Object.fromEntries(Object.entries(reasons).map(([r,n])=>[r,sec(n)]))};
}
module.exports={measure,plaza,settings};
if(require.main===module){
 const [base,seeds='417,732,1031',cases=Object.keys(settings).join(',')]=process.argv.slice(2);
 assert(base&&path.resolve(base)!==current,'Pass the unpacked baseline root as the first argument');
 const pairs=[];
 for(const name of cases.split(','))for(const seed of seeds.split(',').map(Number)){
   const before=measure(base,seed,name),after=measure(current,seed,name);
   pairs.push({before,after});
   console.error(name,seed,before.blocked,'->',after.blocked,'unfinished',after.unfinished,'overlaps',after.overlaps);
 }
 console.log(JSON.stringify({versions:['0.933.7','0.934'],node:process.version,settings,pairs},null,2));
}
