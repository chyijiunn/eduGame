'use strict';
// Run each root in a fresh process. Tests compare the same input, not saved scene state.
// node tests/cross-study-0935.cjs ../v8 [primary,wide,hold,narrow,wheels,stress,pair,pinch,pinch2,asym,straight,standard]
// node tests/cross-study-0935.cjs . [primary,wide,hold,narrow,wheels,stress,pair,pinch,pinch2,asym,straight,standard]
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const {fixture}=require(path.join(root,'tests/multi-crossing-09337.cjs'));
const S=require(path.join(root,'junction/simulation'));
require(path.join(root,'junction/version'));
const adults={adult:100,child:0,elder:0,wheelchair:0};
const wheels={adult:0,child:0,elder:0,wheelchair:100};
const primarySeeds=[417,732,1031];
const sets={
 primary:{seeds:primarySeeds},wide:{seeds:primarySeeds,width:4},
 hold:{seeds:[81,627,941]},narrow:{seeds:[417,732],width:1.8},
 wheels:{seeds:[417,732],count:3,mix:wheels,width:2.5},
 stress:{seeds:[417],width:4,count:10,duration:90,angle:27,seconds:900},
 pair:{seeds:[417,732],side:0,cars:0,width:4,count:8,duration:14,two:true,mix:adults},
 pinch:{seeds:[417],counts:[3,3],obstacle:5.22,seconds:50},
 pinch2:{seeds:[417],counts:[3,3],obstacle:5.33,seconds:50},
 asym:{seeds:[417],counts:[1,4],obstacle:5.22,seconds:50},
 straight:{seeds:[417,732],straight:true,side:0,width:4,cars:0,count:8,duration:8,seconds:300,two:true,mix:adults},
 standard:{seeds:[417,732],straight:true,side:0,width:2.5,cars:0,count:8,duration:8,seconds:300,two:true,mix:adults}
};
const defaults={side:32,width:2.5,count:4,duration:30,seconds:630,cars:1,offset:15,angle:0,two:false};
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
 const sim=S.create(j,{seed,pedestrianMode:'crossing',signalMode:'fixed',pedMix:mix});
 // Road surface inset 0.02 m on each side to match the existing 0.934 test.
 const stripes=new Map(S.crossingLinks(j).map(l=>[l.id,{length:8-.04,width:l.width,pose:{
   x:(l.a.x+l.b.x)/2,z:(l.a.z+l.b.z)/2,yaw:Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)}}]));
 assert.equal(stripes.size,4);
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
     const st=sim.stats();
     assert.equal(st.requested,st.done+st.queued+st.active+st.unroutable);
   }
 }
 const ev=sim.evaluation(),p=ev.pedestrian,v=ev.vehicle;
 assert.equal(p.arrivals,count*entries.length);assert.equal(v.arrivals,cars*j.entryPoints.length);
 return {seed,arrivals:p.arrivals,completed:p.completed,vehicles:[v.arrivals,v.completed],seen:people.size,
   types,unfinished:ev.unfinished,rejected:ev.rejected,incidents:ev.incidents,overlaps:touches.size,
   directions,redEntry,redClear,wrongRoad,roadStop:sec(roadStop),roadStill:sec(roadStill),firstStop,
   peakStep:round(peakStep),leap,afterCrossing:sec(blockedAfter),
   blocked:sec(blocked),greenHeld:sec(greenHeld),cycles:sec(cycles),cycleQueue:sec(cycleQueue),firstLoop,signal:sec(signal),
   slow:sec(slow),physical:sec(physical),maxSlow:sec(maxSlow),maxBlocked:sec(maxBlocked),
   parallel:sec(parallel),firstParallel,opposing:sec(opp),firstOpp,
   inSystem:sec(walkTime),boundary:round(p.boundary),delay:round(p.delay),vehicleDelay:round(v.delay),
   reasons:Object.fromEntries(Object.entries(reasons).map(([r,n])=>[r,sec(n)]))};
}
// A walk-only path beside the eastern landing of the northern crosswalk.
// The obstacle is 4 m before the crossing and leaves ample room near z=15.
// Body extents, actual movement, and labels are inspected separately.
function pinch(seed,input){
 const O=require(path.join(root,'junction/observations'));
 const {j}=fixture(15,{side:0,width:8,joined:true});
 const l={id:'h',a:{x:4.8,y:0,z:10},b:{x:4.8,y:0,z:20},width:1.6};
 j.pedestrianLinks=[l,...j.pedestrianLinks.filter(l=>l.isCrossing)];
 j.pedestrianEntries=['a','b'].map(end=>({id:'P'+end,linkId:l.id,end,...l[end],profiles:{'weekday:pedestrian':Array(97).fill(0)}}));
 j.pedestrianExits=j.pedestrianEntries.map(e=>({...e,id:'E'+e.id}));
 j.walkBarriers=[{points:[{x:input.obstacle,z:11,y:0},{x:6.9,z:11,y:0}]}];
 const sim=S.create(j,{seed,pedestrianMode:'full',signalMode:'fixed',pedMix:adults});
 for(const [i,e] of j.pedestrianEntries.entries())assert(sim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:1,count:input.counts[i]}));
 const prev=new Map(),seen=new Set(),contacts=new Set();
 let roadTicks=0,peakStep=0,leap=0,maxX=0,cycle=0,ticks=0,peakGroup=[],firstLoop=null,completeTime=null;
 const demand=input.counts[0]+input.counts[1];
 for(let k=1;k<=input.seconds/S.DT;k++){
   sim.step(1,false);
   const labels=O.queues(sim.agents).filter(l=>l.loop);
   if(labels.length){
     ticks++;
     const ids=labels.map(l=>l.ids);
     if(ids.flat().length>peakGroup.flat().length)peakGroup=ids;
   }
   const active=new Map(sim.agents.filter(a=>a.speed<.2&&!a.fallen).map(a=>[a.id,a]));
   for(const a of sim.agents){
     seen.add(a.id);
     for(const b of sim.agents)if(a.id<b.id&&overlaps(a,b))contacts.add(a.id+'-'+b.id);
     const p=a.pose,b=prev.get(a.id);
     if(b){
       const step=Math.hypot(b.x-p.x,b.z-p.z);peakStep=Math.max(peakStep,step);
       if(step>2.1*S.DT+1e-6)leap++;
     }
     prev.set(a.id,{...p});
     const hx=(Math.abs(Math.cos(p.yaw))*a.width+Math.abs(Math.sin(p.yaw))*a.length)/2;
     if(p.x-hx<3.98)roadTicks++;
     maxX=Math.max(p.x,maxX);
     let h=active.get(a.id);
     const chain=new Set();
     while(h&&!chain.has(h)){chain.add(h);h=active.get(h.blockerId)}
     if(h===a){
       cycle++;
       firstLoop??={time:sec(k),chain:[...chain].map(x=>[x.id,x.blockReason,x.blockerId,round(x.pose.x),round(x.pose.z)])};
     }
   }
   if(completeTime==null&&seen.size===demand&&sim.agents.length===0)completeTime=sec(k);
 }
 const ev=sim.evaluation(),p=ev.pedestrian;
 assert.equal(p.arrivals,demand);assert.equal(ev.vehicle.arrivals,0);
 return {seed,arrivals:p.arrivals,completed:p.completed,unfinished:ev.unfinished,incidents:ev.incidents,rejected:ev.rejected,
   seen:seen.size,completeTime,peakStep:round(peakStep),leap,maxX:round(maxX),overlaps:contacts.size,
   roadExposure:sec(roadTicks),cycles:sec(cycle),firstLoop,labelSeconds:sec(ticks),peakGroup,delay:round(p.delay)};
}
module.exports={sets,measure,defaults,pinch};
if(require.main===module){
 const names=process.argv[3]?.split(',')||Object.keys(sets);
 for(const name of names){
   const {seeds,...override}=sets[name];
   const input=override.counts?override:{...defaults,...override};
   for(const seed of seeds){
     const row=(input.counts?pinch:measure)(seed,input);
     console.log(JSON.stringify({version:global.PBFCruxVersion.version,node:process.version,dt:S.DT,name,input,...row}));
   }
 }
}
