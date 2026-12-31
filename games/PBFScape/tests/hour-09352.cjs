'use strict';
// node tests/hour-09352.cjs . original > doc/evidence-09352/hour-original.json
// node tests/hour-09352.cjs . wide > doc/evidence-09352/hour-wide.json
// Reuse the standard hour-0935 schedule and geometry. The old 8 m footprint
// for detecting stops is now measured from each actual road crossing.
// No browser, remote map, JSCAD solid or trained policy is required.
const assert=require('node:assert/strict'),path=require('node:path');
const fs=require('node:fs'),crypto=require('node:crypto');
const root=path.resolve(process.argv[2]||'.'),scenario=process.argv[3]||'original';
assert(['original','wide'].includes(scenario));
const widenRoads=scenario==='wide',roadWidth=widenRoads?13.2:8;
const C=require(path.join(root,'junction/core')),S=require(path.join(root,'junction/simulation')),D=require(path.join(root,'junction/demand'));
require(path.join(root,'junction/version'));
const {defaults,sets}=require('./cross-study-0935.cjs');
const sourceHashes=Object.fromEntries(Object.keys(require.cache).filter(f=>f.startsWith(root+path.sep)).sort()
 .map(f=>[path.relative(root,f),crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const input={...defaults,...sets.standard,count:200,cars:28,duration:3300,seconds:3600};
delete input.seeds;
input.allTurns=process.argv.includes('--all-turns');
const seed=24051,trafficMode='permissive',signalMode='fixed';
// Adapted from multi-crossing-09337.cjs, passing the widening option on
// the same 8 m graph in both trials, never widening just the test mask.
function fixture(offset,{side=0,width=8,angle=0,entry=2,joined=false}={}){
 const t=angle*Math.PI/180,si=Math.sin(t),co=Math.cos(t);
 const pt=(x,z)=>({x:x*co+z*si,z:z*co-x*si,y:0}),local=p=>({x:p.x*co-p.z*si,z:p.z*co+p.x*si});
 const node=(key,x,z)=>({key,...pt(x,z),in:[],out:[]});
 const center=node('c',0,0),nodes=[center],edges=[],roads=[],walks=[],elements=[],origin={lat:23,lon:120};
 const rawNode=(id,x,z,tags)=>{const q=pt(x,z);elements.push({type:'node',id,tags,lat:origin.lat+q.z/111195,lon:origin.lon+q.x/(111320*Math.cos(origin.lat*Math.PI/180))})};
 const road=(a,b,id,name,oneway=false)=>{
   const r={a,b,id,name,width,level:0,highway:'residential',tags:{width:String(width),sidewalk:'both',...(oneway?{oneway:'yes'}:{})},...(oneway?{oneway:'yes'}:{})};
   roads.push(r);
   for(const [from,to] of (oneway? [[a,b]]:[[a,b],[b,a]])){
    const e={a:from,b:to,r,level:0,yaw:Math.atan2(to.x-from.x,to.z-from.z),off:1.65};
    from.out.push(e);to.in.push(e);edges.push(e);
   }
 };
 rawNode(1,0,0,{highway:'traffic_signals'});
 for(const [i,[x,z]] of [[0,1],[1,0],[0,-1],[-1,0]].entries()){
   const arm=node('n'+i,300*x,300*z),name='Road '+i%2;
   nodes.push(arm);
   if(side&&i===0){
    const other=node('b',0,side),end=node('end',300,side);
    nodes.push(other,end);
    road(center,other,'102',name);road(other,arm,'106',name);road(other,end,'107','Branch',true);
    rawNode(2,0,side,{highway:'traffic_signals'});
   }else road(center,arm,String(i+102),name);
   for(const sign of [1,-1]){
    const h=width/2+.8;
    const at=k=>{const d=joined?h+(k-entry)*300/101:k*300/101;return pt(d*x+sign*h*z,d*z-sign*h*x)};
    for(let k=entry;k<29;k++)walks.push({a:at(k),b:at(k+1),width:1.6});
   }
   const d=Array.isArray(offset)?offset[i]:offset;
   rawNode(901+i,d*x,d*z,{highway:'crossing',crossing:'marked'});
 }
 const scene={origin,roads,walks,buildings:[]},graph={nodes:new Map(nodes.map(n=>[n.key,n])),edges},raw={elements};
 const j=C.snapshot(scene,graph,center,50,{raw,widenRoads}); D.infer(scene,graph,j,raw);j.roadGroups=D.roads(j);
 const zero=()=>Array(97).fill(0);
 for(const e of j.pedestrianEntries)e.profiles={'weekday:pedestrian':zero()};
 for(const e of j.entryPoints){
  e.profiles={'weekday:vehicle':zero(),'weekday:bicycle':zero()};
  e.od={'weekday:vehicle':Object.fromEntries(j.exitPoints.map(d=>[d.id,Number(input.allTurns||e.x*d.x+e.z*d.z < -100)]))};
 }
 assert.equal(j.pedestrianEntries.length,8);assert.equal(j.crosswalks.length,4);
 return {j,local};
}
const round=n=>+n.toFixed(4);
const sec=n=>round(n*S.DT);
// Independent SAT on the flat plane, including rotated wheelchair footprints.
function overlaps(a,b){
 const dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
 if(dx*dx+dz*dz>((a.width+a.length+b.width+b.length)/2)**2)return false;
 for(const q of [a,b])for(const t of [q.pose.yaw,q.pose.yaw+Math.PI/2]){
   const extent=u=>(Math.abs(Math.cos(t-u.pose.yaw))*u.length+Math.abs(Math.sin(t-u.pose.yaw))*u.width)/2;
   if(Math.abs(dx*Math.sin(t)+dz*Math.cos(t))>=extent(a)+extent(b)-1e-6)return false;
 }
 return true;
}
function measure(seed,cfg){
 const {count,duration,seconds,angle,mix,cars,width,side,two,offset}=cfg;
 const {j}=fixture(offset,{side,joined:true,width:8,angle});
 for(const c of j.crosswalks)c.markingWidth=width;
 for(const l of j.pedestrianLinks)if(l.isCrossing)l.width=width;
 // A single straight pair of approaches prevents changes in exit choice
 // from confounding the side-by-side check at the northern crossing.
 if(cfg.straight){
   const links=j.pedestrianLinks.filter(l=>l.isCrossing);
   const stripe=links.find(l=>l.crossingId==='901');
   const roads=['a','b'].map(key=>({id:'w'+key,width,
     a:{...stripe[key],x:Math.sign(stripe[key].x)*12},b:stripe[key]}));
   j.pedestrianLinks=[...links,...roads];
   j.pedestrianEntries=roads.map(l=>({id:'P'+l.id,linkId:l.id,end:'a',...l.a,profiles:{'weekday:pedestrian':Array(97).fill(0)}}));
   j.pedestrianExits=j.pedestrianEntries.map(e=>({...e,id:'E'+e.id}));
 }
 j.trafficMode=trafficMode;
 assert.equal(j.metadata.widenedRoadCount,widenRoads?4:0);
 assert.equal(j.lanes.length,widenRoads?16:8);
 assert(j.roads.every(r=>r.width===roadWidth));
 const sim=S.create(j,{seed,pedestrianMode:'crossing',signalMode,pedMix:mix});
 const groups=new Map(j.signalGroups.flatMap(g=>g.movementIds.map(id=>[id,g])));
 const progress=new WeakMap, vehicleContacts=new Set, vehicleTypes={},turnCounts={};
 const nonGreenEntries=[],finishedByMinute=[];
 let mismatch=0,longestVehicleStop=0,enteredVehicles=0;
 // Road surface inset 0.02 m on each side to match the existing 0.934 test.
 const stripes=new Map(S.crossingLinks(j).map(l=>[l.id,{length:C.dist(l.a,l.b)-.04,width:l.width,pose:{
   x:(l.a.x+l.b.x)/2,z:(l.a.z+l.b.z)/2,yaw:Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)}}]));
 assert.equal(stripes.size,4);
 assert([...stripes.values()].every(s=>Math.abs(s.length+.04-roadWidth)<1e-6));
 assert([...stripes.values()].every(s=>s.width===width));
 const entries=two?j.pedestrianEntries.slice(0,2):j.pedestrianEntries;
 for(const [group,metric,n] of [[entries,'pedestrian',count],[j.entryPoints,'vehicle',cars]])
   if(n)for(const e of group)assert(sim.scheduleEvent({entryId:e.id,metric,start:0,duration,count:n}));
 const people=new Map(),touches=new Set(),types={},reasons={},directions=[0,0];
 let blocked=0,cycles=0,cycleQueue=0,signal=0,slow=0,physical=0,roadStop=0,maxSlow=0,maxBlocked=0;
 let redEntry=0,redClear=0,wrongRoad=0,walkTime=0,blockedAfter=0;
 let peakStep=0,leap=0,roadStill=0,greenHeld=0,opp=0,parallel=0,firstOpp=null,firstParallel=null,firstLoop=null,firstStop=null;
 for(let k=1;k<=Math.round(seconds/S.DT);k++){
   sim.step(1,false);
   const agents=sim.agents,walkers=agents.filter(a=>a.metric==='pedestrian');
   const active=new Map(walkers.map(a=>[a.id,a])),onStreet=[];
   const colors=j.signalGroups.map(g=>sim.mainSignal(g));
   if(colors[0]!==colors[2]||colors[1]!==colors[3]||(colors[0]==='green'&&colors[1]==='green'))mismatch++;
   const vehicles=agents.filter(a=>a.metric==='vehicle');
   for(const [i,a] of vehicles.entries()){
     if(!progress.has(a))vehicleTypes[a.type]=(vehicleTypes[a.type]||0)+1;
     const state=progress.get(a)||{crossed:false,stopped:0},zone=a.route.zones[0];
     if(!state.crossed){
       assert(zone,'Lost junction before the stop line');
       if(a.progress+a.length/2>zone.stop+1e-7){
         state.crossed=true;enteredVehicles++;
         const turn=j.movements.find(m=>m.id===zone.movementId).turn;
         turnCounts[turn]=(turnCounts[turn]||0)+1;
         const color=sim.movementState(groups.get(zone.movementId),zone.movementId);
         if(color!=='green')nonGreenEntries.push([k,a.id,color]);
       }
     }
     for(let n=0;n<i;n++)if(overlaps(a,vehicles[n]))vehicleContacts.add([a.id,vehicles[n].id].sort().join('-'));
     state.stopped=a.speed<.2?state.stopped+1:0;
     longestVehicleStop=Math.max(longestVehicleStop,state.stopped);
     progress.set(a,state);
   }
   walkTime+=walkers.length;
   for(const a of walkers){
     if(!people.has(a.id)){
       people.set(a.id,{slow:0,blocked:0});
       types[a.type]=(types[a.type]||0)+1;
     }
     const hist=people.get(a.id),stopped=a.speed<.2&&!a.fallen;
     let d=null;
     if(hist.prev){
       d=Math.hypot(hist.prev.x-a.pose.x,hist.prev.z-a.pose.z);
       peakStep=Math.max(peakStep,d);
       if(d>2.1*S.DT+1e-6)leap++;
       if(d<.2*S.DT-1e-8)physical++;
     }
     hist.prev={...a.pose};
     for(const b of agents){
       if(a===b||b.metric==='pedestrian'&&b.id<a.id)continue;
       if(overlaps(a,b))touches.add(a.id+'-'+b.id);
     }
     const id=a.route.crossingId,stripe=stripes.get(id),body=overlaps(a,stripe);
     for(const [other,s] of stripes)if(id!==other&&overlaps(a,s))wrongRoad++;
     const q=stripe.pose,along=p=>(p.x-q.x)*Math.sin(q.yaw)+(p.z-q.z)*Math.cos(q.yaw);
     if(body&&!hist.entered){
       hist.entered=true;
       if(sim.pedestrianSignal(id)==='red')redEntry++;
     }
     if(!body&&hist.entered&&!hist.cleared&&along(a.pose)*along(a.route.path.points[0])<0){
       hist.cleared=true;directions[Number(along(a.pose)>0)]++;
       if(sim.pedestrianSignal(id)==='red')redClear++;
     }
     if(body&&stopped){
       roadStop++;
       if(!firstStop)firstStop={time:sec(k),id:a.id,why:a.blockReason,by:a.blockerId,link:id};
     }
     if(body&&d!=null&&d<.2*S.DT-1e-8)roadStill++;
     // Identify pairs moving side by side on the central 6 m of the same stripe.
     // Both centres must be within 0.5 m longitudinally; exclude serial queues.
     if(body&&!stopped&&Math.abs(along(a.pose))<=3){
       const lateral=(a.pose.x-q.x)*Math.cos(q.yaw)-(a.pose.z-q.z)*Math.sin(q.yaw);
       const sign=Math.sign(Math.cos(q.yaw-a.pose.yaw));
       for(const b of onStreet){
         if(b.link!==id||Math.abs(b.along-along(a.pose))>.5||Math.abs(b.lateral-lateral)<(a.width+b.width)/2)continue;
         const example={time:sec(k),link:id,ids:[a.id,b.id],gap:round(Math.abs(b.lateral-lateral)),stagger:round(Math.abs(b.along-along(a.pose)))};
         if(sign===b.sign){parallel++;firstParallel??=example}
         else{opp++;firstOpp??=example}
       }
       onStreet.push({link:id,id:a.id,lateral,along:along(a.pose),width:a.width,sign});
     }
     const held=stopped&&(active.has(a.blockerId)||people.has(a.blockerId));
     hist.slow=stopped?hist.slow+1:0;
     hist.blocked=held?hist.blocked+1:0;
     maxSlow=Math.max(maxSlow,hist.slow);maxBlocked=Math.max(maxBlocked,hist.blocked);
     if(!stopped)continue;
     slow++;
     const r=a.blockReason||'other';
     reasons[r]=(reasons[r]||0)+1;
     if(['行人號誌等待','綠燈剩餘時間不足','行人紅燈'].includes(r))signal++;
     if(!held)continue;
     blocked++;
     if(sim.pedestrianSignal(id)==='green'&&!hist.entered)greenHeld++;
     if(hist.cleared)blockedAfter++;
     let head=a;
     const chain=new Set();
     while(head&&head.speed<.2&&!head.fallen&&!chain.has(head)){
       chain.add(head);head=active.get(head.blockerId);
     }
     if(chain.has(head)){
       cycleQueue++;
       if(head===a){
         cycles++;
         firstLoop??={time:sec(k),chain:[...chain].map(x=>[x.id,x.entryId,x.route.crossingId,x.blockReason,x.blockerId])};
       }
     }
   }
   if(k%100===0){
     const st=sim.stats();if(k%600===0)finishedByMinute.push(st.done);
     assert.equal(st.requested,st.done+st.queued+st.active+st.unroutable);
   }
 }
 const ev=sim.evaluation(),p=ev.pedestrian,v=ev.vehicle;
 assert.equal(p.arrivals,count*entries.length);assert.equal(v.arrivals,cars*j.entryPoints.length);
 const stats=sim.stats();
 return {seed,trafficMode,signalMode,scenario,roadWidth,lanes:j.lanes.length,
   vehicleTypes,turnCounts,vehicleContacts:[...vehicleContacts],nonGreenEntries,enteredVehicles,
   mismatch,longestVehicleStop:sec(longestVehicleStop),geometryMode:stats.geometryMode,finishedByMinute,
   requested:stats.requested,done:stats.done,unroutable:stats.unroutable,active:stats.active,queued:stats.queued,
   arrivals:p.arrivals,completed:p.completed,vehicles:[v.arrivals,v.completed],seen:people.size,
   types,unfinished:ev.unfinished,rejected:ev.rejected,incidents:ev.incidents,overlaps:touches.size,
   directions,redEntry,redClear,wrongRoad,roadStop:sec(roadStop),roadStill:sec(roadStill),firstStop,
   peakStep:round(peakStep),leap,afterCrossing:sec(blockedAfter),
   blocked:sec(blocked),greenHeld:sec(greenHeld),cycles:sec(cycles),cycleQueue:sec(cycleQueue),firstLoop,signal:sec(signal),
   slow:sec(slow),physical:sec(physical),maxSlow:sec(maxSlow),maxBlocked:sec(maxBlocked),
   parallel:sec(parallel),firstParallel,opposing:sec(opp),firstOpp,
   inSystem:sec(walkTime),boundary:round(p.boundary),delay:round(p.delay),vehicleDelay:round(v.delay),
   reasons:Object.fromEntries(Object.entries(reasons).map(([r,n])=>[r,sec(n)]))};
}
const row=measure(seed,input);
console.log(JSON.stringify({version:global.PBFCruxVersion.version,node:process.version,dt:S.DT,sourceHashes,input,...row},null,2));
assert.equal(row.done,row.requested);
assert.equal(row.enteredVehicles,row.vehicles[0]);
assert.equal(row.arrivals,row.directions[0]+row.directions[1]);
assert.equal(row.incidents+row.overlaps+row.redEntry+row.roadStop+row.roadStill+row.cycles+row.wrongRoad+row.leap+
 row.mismatch+row.nonGreenEntries.length+row.vehicleContacts.length,0);
