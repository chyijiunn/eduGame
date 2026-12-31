const root=require('node:path').resolve(process.argv[2]||'.');
const {cross,S}=require('./tw-fixture-09352.cjs')(root);
for(const mode of ['manual','maxpressure','mpc'])for(const turn of ['left','right','through'])for(const seed of [417,732,1031]){
 const j=cross(),s=S.create(j,{seed,pedestrianMode:'none',signalMode:mode,vehicleMix:{car:100,truck:0,motorcycle:0,bus:0}});
 const entries=mode==='manual'?1:4;
 for(const e of j.entryPoints.slice(0,entries)){
 const routes=s.routes.get(e.id);
 e.od={'weekday:vehicle':Object.fromEntries(routes.map(r=>[r.exitId,+(j.movements.find(m=>m.id===r.zones[0].movementId).turn===turn)]))};
 s.scheduleEvent({entryId:e.id,metric:'vehicle',start:0,duration:24,count:12});
 }
 let seen=new Set,passed=new Set,early=0,stop=0,bad=0,near=0,done=0,peak=0;
 for(let k=1;k<=3000;k++){
 s.step(1,false);
 for(const a of s.agents){
 seen.add(a.id);
 const z=a.route.zones[0],d=z.stop-a.progress-a.length/2,g=j.signalGroups.find(g=>g.movementIds.includes(z.movementId)),green=s.movementState(g,z.movementId)==='green';
 if(d< -1e-6&&!passed.has(a.id)){passed.add(a.id);if(!green)bad++;if(k<=400)early++}
 if(a.speed<.2){stop++;if(green&&d>=0&&d<12)near++}
 peak=Math.max(peak,a.queueSeconds||0);
 }
 if(seen.size===12*entries&&!s.agents.length){done=k/10;break}
 }
 console.log(JSON.stringify({mode,turn,seed,holds:s.exportControl().strategyLog.filter(q=>q.extend).length,early,stop:stop/10,near:near/10,bad,peak:+peak.toFixed(1),done,passed:passed.size,incidents:s.stats().incidents}));
}
