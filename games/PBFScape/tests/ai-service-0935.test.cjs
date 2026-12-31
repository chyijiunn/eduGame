'use strict';
// Execute from the root with node --test tests/ai-service-0935.test.cjs
// Compare releases with node tests/ai-service-0935.test.cjs --study ../v8
const assert=require('node:assert/strict'),path=require('node:path');
const {fixture}=require('./multi-crossing-09337.cjs');
const S=require('../junction/simulation'),D=require('../junction/dqn'),P=require('../junction/policy');
const scene=()=>fixture(15,{joined:true,width:8}).j;
const one=(sim,e='P1')=>assert(sim.scheduleEvent({entryId:e,metric:'pedestrian',start:0,duration:1,count:1}));
// Independent flat fixture SAT footprint. As for the 0.934 acceptance
// runs, inset the road surface 2 cm from each curb.
function touches(a,l){
 const dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,yaw=Math.atan2(dx,dz),len=Math.hypot(dx,dz)-.04;
 const x=a.pose.x-(l.a.x+l.b.x)/2,z=a.pose.z-(l.a.z+l.b.z)/2;
 for(const base of [yaw,a.pose.yaw])for(const t of [base,base+Math.PI/2]){
   const size=(angle,d,w)=>Math.abs(Math.cos(t-angle))*d+Math.abs(Math.sin(t-angle))*w;
   if(Math.abs(x*Math.sin(t)+z*Math.cos(t))*2>=size(yaw,len,l.width)+size(a.pose.yaw,a.length,a.width)-1e-6)return false;
 }
 return true;
}
function compare(root,mode,seeds,mixed){
 const R=name=>require(path.resolve(root,'junction',name)),s=R('simulation'),d=R('dqn'),p=R('policy');
 const j=fixture(12,{joined:true,width:8}).j;
 const cfg={pedestrianMode:'crossing',events:j.pedestrianEntries.map(e=>({entryId:e.id,metric:'pedestrian',count:4,start:0,duration:30}))};
 if(mixed)for(const e of j.entryPoints)cfg.events.push({entryId:e.id,metric:'vehicle',count:1,start:0,duration:30});
 const stripes=new Map(s.crossingLinks(j).map(l=>[l.id,l]));
 const opts={seed:417,episodes:2,duration:40,decision:2,random:false};
 let cp=null,record=null;
 if(mode==='dqn'){
   const t=new d.Trainer(j,'c',cfg,opts);
   for(let i=0;i<2;i++){const ep=t.begin(i);while(!ep.done)t.step(ep);t.finish(ep)}
   cp=t.checkpoint();assert.equal(cp.updates,25);
   const desc=p.descriptor(j,s.create(j,cfg).aiShape('c'),'crossing');
   record=JSON.parse(JSON.stringify(p.record(desc,cp,null,{pass:true},'J01')));
 }
 const trials=[];
 for(const seed of seeds){
   const net=structuredClone(j),sim=s.create(net,{...cfg,seed});
   if(record){
     const pol=p.policy(record,p.descriptor(net,sim.aiShape('c'),'crossing'));
     assert.equal(sim.setPolicies([pol]),1);assert(sim.setSignalMode('dqn'));
   }
   let worst={ticks:0},onRoadStop=0,redEntry=0,held=0,greenHeld=0;
   const slow=new Map(),started=new Set;
   for(let k=1;k<=1800;k++){
     sim.step(1,false);
     const people=sim.agents.filter(a=>a.metric==='pedestrian'),ids=new Set(people.map(a=>a.id));
     for(const a of people){
       const link=a.route.crossingId,inside=touches(a,stripes.get(link));
       if(inside&&!started.has(a.id)){
         if(sim.pedestrianSignal(link)==='red')redEntry++;
         started.add(a.id);
       }
       if(a.speed>=.2||a.fallen){slow.delete(a.id);continue}
       if(inside)onRoadStop++;
       const q=slow.get(a.id)||{id:a.id,ticks:0,greenTicks:0,byReason:{}};
       q.ticks++;const g=sim.pedestrianSignal(link)==='green';
       if(g){q.greenTicks++;greenHeld++}
       if(ids.has(a.blockerId))held++;
       q.byReason[a.blockReason]=(q.byReason[a.blockReason]||0)+1;
       slow.set(a.id,q);
       if(q.ticks>worst.ticks)worst=structuredClone(q);
     }
   }
   const e=sim.evaluation();
   const row={seed,maxSlow:worst.ticks/10,slowDuringGreen:worst.greenTicks/10,worst:worst.id,
     reasonsSeconds:Object.fromEntries(Object.entries(worst.byReason||{}).map(([k,v])=>[k,v/10])),
     allSlowDuringGreen:greenHeld/10,blocked:held/10,arrived:e.pedestrian.arrivals,started:started.size,completed:e.pedestrian.completed,
     vehicleArrivals:e.vehicle.arrivals,vehicleCompleted:e.vehicle.completed,pedDelay:e.pedestrian.delay,vehicleDelay:e.vehicle.delay,incidents:e.incidents,unfinished:e.unfinished,redEntry,onRoadStop,service:e.crossingService,policy:sim.aiStatus()};
   trials.push(row);
   console.error(mode,seed,row.maxSlow,row.allSlowDuringGreen,row.completed,row.redEntry,row.onRoadStop,row.incidents);
 }
 return {mode,mixed,options:record?opts:null,updates:cp?.updates,trainSeeds:cp?.history.map(a=>a.seed),trials};
}
function verify(){
 const read=name=>require('../doc/evidence-0935/'+name+'.json');
 for(const mixed of [false,true]){
   const load=version=>read('service-'+version+(mixed?'-mixed':''));
   const before=load('0934'),after=load('0935');
   assert.equal(before.version,'0.934');assert.equal(after.version,'0.935');
   assert.deepEqual(before.results[0].trainSeeds,after.results[1].trainSeeds);
   for(const doc of [before,after])for(const group of doc.results){
     assert.equal(group.mixed,mixed);
     assert.deepEqual(group.trials.map(t=>t.seed),[417,732,1031]);
     if(group.mode==='dqn'){
       assert.equal(group.updates,25);
       assert(!group.trials.some(t=>group.trainSeeds.includes(t.seed)));
     }
     for(const t of group.trials){
       assert.equal(t.arrived,32);assert.equal(t.vehicleArrivals,mixed?4:0);
       assert.equal(t.completed+t.vehicleCompleted+t.unfinished,t.arrived+t.vehicleArrivals);
       assert(Math.abs(Object.values(t.reasonsSeconds).reduce((a,b)=>a+b,0)-t.maxSlow)<1e-5);
       if(group.mode==='dqn')assert.equal(t.policy[0].decisions,doc.duration/group.options.decision);
       if(doc===after){
         assert.equal(t.service.started,t.started);
         assert(t.completed<=t.service.cleared&&t.service.cleared<=t.service.started);
       }
       assert.equal(t.incidents+t.redEntry+t.onRoadStop,0);
     }
   }
 }
 for(const volume of ['low','medium','high']){
   const raw=read('volume-'+volume),r=raw.results[0];
   assert.equal(raw.version,'0.935');assert.equal(r.volume,volume);
   assert.equal(r.training.history.length,6);assert.equal(r.validation.length,4);
   assert(r.training.updates>0);assert.deepEqual(r.failures,[]);
   const seeds=new Set(r.training.history.map(x=>x.seed));assert.equal(seeds.size,6);
   for(const x of r.validation){
     assert(!seeds.has(x.result.seed));seeds.add(x.result.seed);
     assert.equal(x.ticks*S.DT,raw.config.duration);
     assert.equal(x.choices.length*raw.config.decision,raw.config.duration);
     assert.equal(x.result.rejected,0);
     for(const mode of ['ai','fixed']){
       const v=x.result[mode],audit=x[mode];
       assert.equal(v.vehicle.arrivals+v.pedestrian.arrivals,v.vehicle.completed+v.pedestrian.completed+v.unfinished);
       assert.equal(v.incidents+v.rejected+audit.redStarts.length+audit.violations.length,0);
       assert(v.pedestrian.completed<=v.crossingService.cleared&&v.crossingService.cleared<=v.crossingService.started);
     }
   }
   for(const [k,side] of [['ai','aiSum'],['fixed','fixedSum']]){
     for(const [metric,value] of Object.entries({people:x=>x.pedestrian.completed,cars:x=>x.vehicle.completed,pedestrianDelay:x=>x.pedestrian.delay,vehicleDelay:x=>x.vehicle.delay,unfinished:x=>x.unfinished})){
       assert.equal(r.validation.reduce((a,x)=>a+value(x.result[k]),0),r.totals[metric][side]);
     }
   }
 }
 console.log('Service and 3-volume evidence checks passed');
}
if(process.argv[2]==='--verify')verify();
else if(process.argv[2]==='--study'){
 const root=process.argv[3]||'.',seeds=(process.argv[4]||'417,732,1031').split(',').map(Number);
 const modes=process.argv[5]?process.argv[5].split(','):['fixed','dqn'];
 const mixed=process.argv[6]==='mixed';
 require(path.resolve(root,'junction/version'));
 console.log(JSON.stringify({version:globalThis.PBFCruxVersion.version,node:process.version,dt:S.DT,duration:180,results:modes.map(m=>compare(root,m,seeds,mixed))},null,2));
}else{
 const test=require('node:test');
 test('a granted walk preserves individual wait until entry; a physical clearance counts once',()=>{
   const sim=S.create(scene(),{signalMode:'manual',aiNode:'c',pedestrianMode:'crossing',seed:417});
   one(sim);sim.step(120,false);
   const waiting=sim.stats().crossingService;
   assert.equal(waiting.pending,1);assert(waiting.oldestWait>5);
   sim.aiObservation('c');assert(sim.aiRequest('c','@walk'));
   let green=0,started=0,cleared=0;
   for(let i=0;i<320;i++){
     sim.step(1,false);if(i%5===0)sim.aiObservation('c');
     const a=sim.agents[0],c=sim.stats().crossingService;
     if(!green&&a&&sim.pedestrianSignal(a.route.crossingId)==='green'){
       assert(!a.onCrosswalk);green=i+1;assert.equal(c.pending,1);
       assert(c.oldestWait>=waiting.oldestWait);
       assert(sim.stats().signals[0].calls.some(r=>r.id.startsWith('ped:')&&r.wait>=5));
     }
     if(!started&&c.started){started=i+1;assert(started>green);assert(a.onCrosswalk);assert.equal(c.pending,0)}
     if(!cleared&&c.cleared){cleared=i+1;assert(cleared>started)}
   }
   const c=sim.evaluation().crossingService;
   assert(green&&started&&cleared);assert.equal(c.started,1);assert.equal(c.cleared,1);
   assert.equal(c.oldestWait,0);assert(c.maxWait>=waiting.oldestWait);
   assert.deepEqual(c,sim.exportControl().stats.crossingService);
   const reset=S.create(scene(),{pedestrianMode:'crossing'});
   assert.equal(reset.stats().crossingService.cleared,0);assert.equal(reset.stats().crossingService.maxWait,0);
 });
 test('isolated overdue detector sample waits for configured latency and offers an exclusive retry',()=>{
   const sim=S.create(scene(),{signalMode:'manual',aiNode:'c',pedestrianMode:'crossing',seed:417,detectors:{c:{delay:2}}});
   one(sim);sim.step(120,false);
   const a=sim.agents[0];assert.equal(a.blockReason,'行人號誌等待');
   // Controlled signal sample only. No movement or clearance claim is
   // derived from this deliberately injected historical wait.
   a.crossingWait=90;a.crossingGreenWait=7;
   const allowed=o=>o.actions.filter((id,i)=>o.allowed[i]);
   assert.deepEqual(allowed(sim.aiObservation('c')),['@hold']);
   sim.step(19,false);assert.deepEqual(allowed(sim.aiObservation('c')),['@hold']);
   sim.step(1,false);assert.deepEqual(allowed(sim.aiObservation('c')),['@walk']);
   assert(sim.aiRequest('c','@walk'));sim.step(1,false);
   assert.equal(sim.stats().signals[0].stage,'yellow');
   assert.deepEqual(allowed(sim.aiObservation('c')),['@hold']);
 });
 test('unsatisfied requests on incompatible pedestrian axes can request one common walk',()=>{
   const j=fixture(12,{joined:true,width:8}).j;
   const sim=S.create(j,{seed:732,pedestrianMode:'crossing',signalMode:'manual',aiNode:'c'});
   for(const e of j.pedestrianEntries)assert(sim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:30,count:4}));
   sim.step(250,false);const o=sim.aiObservation('c');
   assert.deepEqual(o.actions.filter((id,i)=>o.allowed[i]),['@walk']);
   assert(sim.stats().crossingService.oldestWait>=15);
 });
 test('service rewards physical clearance and longest waiting, preserves eight inputs to score',()=>{
   const v={vehicle:{delay:0,completed:0,boundary:0,spillback:0},pedestrian:{delay:0,completed:0,boundary:0},fairness:0,unfinished:1,incidents:0};
   const b={...v,crossingService:{cleared:0,oldestWait:50}},after={...v,crossingService:{cleared:1,oldestWait:3}};
   const r=D.reward(b,after,b,b,5);assert.equal(r.vector.length,8);assert(r.vector[3]>0&&r.vector[4]>0);
   const q=D.reward(b,b,b,after,5);assert(q.vector[3]<0&&q.vector[4]<0);
   assert(D.reward(b,after,b,after,5).vector.every(x=>x===0));
 });
 test('0.934 checkpoint resumes weights and resets replay generated under earlier rewards',()=>{
   const j=scene(),cfg={pedestrianMode:'crossing'},options={seed:417,random:false,duration:20,decision:5};
   const t=new D.Trainer(j,'c',cfg,options),ep=t.begin(0);while(!ep.done)t.step(ep);t.finish(ep);
   const old=t.checkpoint();delete old.config.serviceReward;assert(old.replay.length);
   const u=new D.Trainer(j,'c',cfg,options,old);
   assert.deepEqual(u.online,old.online);assert.deepEqual(u.actions,old.actions);assert.equal(u.input,t.input);
   assert.equal(u.replay.length,0);
   const b=new D.Trainer(j,'c',cfg,options);P.resume(b,P.compact(old));
   assert.deepEqual(b.online,old.online);assert.equal(b.replay.length,0);
 });
}
