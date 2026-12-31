'use strict';
// Run from the root of v0.935.4. Pass . or ../v12 (v0.935.3).
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const defaults=[0,90,180,302];
// Independent footprint check for this single-level fixture. Use projected
// half-length and half-width on each of the four potential separating axes.
function contact(a,b){
 const dx=a.pose.x-b.pose.x,dz=a.pose.z-b.pose.z;
 const radius=(q,t)=>(q.length*Math.abs(Math.cos(q.pose.yaw-t))+q.width*Math.abs(Math.sin(q.pose.yaw-t)))/2;
 for(const yaw of [a.pose.yaw,b.pose.yaw]){
   for(const t of [yaw,yaw+Math.PI/2]){
     if(Math.abs(dx*Math.sin(t)+dz*Math.cos(t))+1e-7>=radius(a,t)+radius(b,t))return false;
   }
 }
 return true;
}
function fixture(root,options={}){
 const C=require(path.join(root,'junction/core.js'));
 const {angles=defaults,named=true,wide=false}=options;
 const node=(key,x,z)=>({key,x,z,y:0,in:[],out:[]});
 const c=node('c',0,0),nodes=[c],roads=[],edges=[];
 for(const [i,deg] of angles.entries()){
   const angle=deg*Math.PI/180,b=node('n'+i,Math.sin(angle)*200,Math.cos(angle)*200);
   nodes.push(b);
   const road={id:b.key,a:c,b,width:8,name:named?'axis'+(i%2):'',highway:'residential',level:0,tags:{lanes:2}};
   roads.push(road);
   for(const [a,p] of [[c,b],[b,c]]){
     const e={a,b:p,r:road,level:0,yaw:Math.atan2(p.x-a.x,p.z-a.z),off:2};
     a.out.push(e);p.in.push(e);edges.push(e);
   }
 }
 const source={name:'pair54',origin:{lat:23,lon:120},roads,walks:[],buildings:[]};
 const network={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 const j=C.snapshot(source,network,c,100,{widenRoads:wide,raw:{elements:[{type:'node',id:1,lat:23,lon:120,tags:{highway:'traffic_signals'}}]}});
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 j.trafficMode='permissive';
 return j;
}
function trial(root,options){
 const S=require(path.join(root,'junction/simulation.js')),j=fixture(root,options),gs=j.signalGroups.slice();
 if(options.shuffle){
   for(const [i,g] of gs.entries())g.id=['B','alpha','27','Z'][i];
   j.signalGroups=[gs[2],gs[1],gs[0],gs[3]];
   j.movements.reverse();
 }
 const {mode='fixed',seed=417,ticks=1200}=options;
 const events=j.entryPoints.map(e=>({entryId:e.id,count:3,metric:'vehicle',start:0,duration:45}));
 const cfg={pedestrianMode:'none',events,vehicleMix:{car:100,motorcycle:0,truck:0,bus:0}};
 const s=S.create(j,{...cfg,signalMode:mode==='dqn'||mode==='switch'?'fixed':mode,seed});
 let training=null;
 if(mode==='dqn'){
   const D=require(path.join(root,'junction/dqn.js')),P=require(path.join(root,'junction/policy.js'));
   const trainer=new D.Trainer(j,'c',cfg,{episodes:2,duration:40,decision:2,seed:417,random:false});
   for(let i=0;i<2;i++){
     const ep=trainer.begin(i);
     while(!ep.done)trainer.step(ep);
     trainer.finish(ep);
   }
   const cp=trainer.checkpoint(),desc=P.descriptor(j,s.aiShape('c'),'none');
   const saved=JSON.parse(JSON.stringify(P.record(desc,cp,null,{pass:true},'J01')));
   assert.equal(s.setPolicies([P.policy(saved,desc)]),1);
   assert.ok(s.setSignalMode('dqn'));
   training={episodes:cp.episodes,updates:cp.updates};
 }
 const pairs=[[0,2],[1,3]],counts=gs.map(()=>({green:0,yellow:0,red:0}));
 const mismatch=[0,0],links=gs.map(g=>s.linkedSignals(g)),aspects=[];
 let cross=0,wrongMove=0,wrongEntry=0,wrongRow=0,overlapTicks=0;
 const seen=new Set();
 for(let step=0;step<ticks;step++){
   if(mode==='manual'&&step%180===0)assert(s.requestSignal('c',gs[[3,0,1,2][step/180%4]].id));
   if(mode==='switch'&&step%300===0)assert(s.setSignalMode(['mpc','maxpressure','actuated','fixed'][step/300]));
   s.step(1,false);
   const lamps=gs.map(g=>s.mainSignal(g));
   if(aspects.at(-1)?.lamps.join()!==lamps.join())aspects.push({tick:step+1,lamps});
   pairs.forEach(([a,b],i)=>{if(lamps[a]!==lamps[b])mismatch[i]++});
   if(pairs.every(pair=>pair.some(i=>lamps[i]!=='red')))cross++;
   const groups=s.stats().signals[0].groups;
   if(s.agents.some((a,i)=>s.agents.some((b,k)=>k<i&&contact(a,b))))overlapTicks++;
   for(const [i,g] of gs.entries()){
     counts[i][lamps[i]]++;
     const row=groups.find(r=>r.id===g.id);
     if(!row||row.main!==lamps[i]||row.state!==lamps[i])wrongRow++;
     for(const move of g.movementIds)if(s.movementState(g,move)!==lamps[i])wrongMove++;
   }
   for(const a of s.agents){
     const z=a.route.zones[0];
     if(!seen.has(a.id)&&a.progress+a.length/2>z.stop+1e-7){
       seen.add(a.id);
       const g=gs.find(q=>q.movementIds.includes(z.movementId));
       if(s.movementState(g,z.movementId)!=='green')wrongEntry++;
     }
   }
 }
 return {angles:options.angles||defaults,seed,mode,named:options.named!==false,wide:!!options.wide,ticks,
   order:gs.map(g=>g.id),links,actions:s.aiShape('c').actions,counts,mismatch,cross,wrongMove,wrongEntry,wrongRow,overlapTicks,
   entered:seen.size,done:s.stats().done,incidents:s.stats().incidents,training,policy:s.aiStatus(),aspects};
}
const scenarios=['fixed','manual','actuated','maxpressure','mpc','switch','dqn'].map(mode=>({mode}));
scenarios.push({mode:'maxpressure',named:false},{mode:'mpc',wide:true},{mode:'fixed',angles:[225,315,45,103],shuffle:true},
 {mode:'fixed',angles:[0,90,180,270]},{mode:'fixed',angles:[0,68,180,248]});
module.exports={fixture,trial,scenarios};
if(require.main===module){
 const root=path.resolve(process.argv[2]||'.');
 require(path.join(root,'junction/version.js'));
 const sha256=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
 const rows=scenarios.map(options=>trial(root,options));
 const tally=f=>rows.reduce((n,row)=>n+f(row),0);
 const summary={version:global.PBFCruxVersion.version,node:process.version,dt:.1,
   sourceHash:sha256(path.join(root,'junction/simulation.js')),testHash:sha256(__filename),
   trials:rows.length,ticks:tally(r=>r.ticks),mismatch:[0,1].map(i=>tally(r=>r.mismatch[i])),
   cross:tally(r=>r.cross),wrongMove:tally(r=>r.wrongMove),wrongEntry:tally(r=>r.wrongEntry),
   wrongRow:tally(r=>r.wrongRow),overlapTicks:tally(r=>r.overlapTicks),incidents:tally(r=>r.incidents),done:tally(r=>r.done)};
 console.log(JSON.stringify({summary,rows},null,2));
}
