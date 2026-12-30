'use strict';
// Run with node tests/live-study-0934.cjs . Independent of the browser.
const {measure}=require('./ped-0934.cjs'),{fixture}=require('./multi-crossing-09337.cjs');
const D=require('../junction/dqn'),P=require('../junction/policy'),S=require('../junction/simulation');
const assert=require('node:assert/strict'),root=require('node:path').join(__dirname,'..');
const {j}=fixture(15,{side:32,joined:true,width:8});
const events=[];
for(const [entries,metric,count] of [[j.pedestrianEntries,'pedestrian',4],[j.entryPoints,'vehicle',1]])
 for(const e of entries)events.push({entryId:e.id,metric,count,start:0,duration:30});
const cfg={pedestrianMode:'crossing',events},options={duration:120,decision:5,seed:934,random:false,episodes:3};
const t=new D.Trainer(j,'c',cfg,options);
for(let i=0;i<3;i++){
 const ep=t.begin(i);while(!ep.done)t.step(ep);t.finish(ep);
}
const cp=t.checkpoint(),sim=S.create(j,cfg),desc=P.descriptor(j,sim.aiShape('c'),'crossing');
const candidate=P.compact(cp),record=JSON.parse(JSON.stringify({...desc,schema:1,latest:candidate,accepted:true}));
assert(cp.updates>0);
const trials=[];
const seeds=process.argv[2]?process.argv[2].split(",").map(Number):[417,732,1031];
for(const seed of seeds){
 const fixed=measure(root,seed,'crossing');let live;
 const ai=measure(root,seed,'crossing',(scene,s)=>{
  const p=P.policy(record,P.descriptor(scene,s.aiShape('c'),'crossing'));
  assert(p);assert.equal(s.setPolicies([p]),1);assert(s.setSignalMode('dqn'));live=s;
 });
 const status=live.aiStatus();
 assert.equal(status[0].decisions,126);
 assert.equal(live.stats().signals.find(x=>x.nodeId==='b').mode,'fixed');
 trials.push({fixed,ai,status});
 console.error(seed,'blocked',fixed.blocked,ai.blocked,'max',fixed.maxSlow,ai.maxSlow,'done',ai.completed,'stops',ai.roadStop,'redStarts',ai.redEntry,'overlap',ai.overlaps);
}
console.log(JSON.stringify({options,trainSeeds:cp.history.map(r=>r.seed),updates:cp.updates,trials},null,2));
