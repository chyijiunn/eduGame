'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../junction/simulation'),P=require('../junction/policy'),D=require('../junction/dqn'),C=require('../junction/core');
const {fixture}=require('./multi-crossing-09337.cjs');
const scene=()=>fixture(15,{side:32,joined:true}).j;
const settings={pedestrianMode:'crossing',hour:7.5,seed:417};
const opts={episodes:1,seed:417,random:false,duration:40,decision:2};
const describe=(j,s,id='c')=>P.descriptor(j,s.aiShape(id),'crossing');
const simulate=j=>S.create(j,settings);
function train(j,id='c',o=opts,warm=null){
 const t=new D.Trainer(j,id,settings,o);
 if(warm)P.resume(t,warm);
 const ep=t.begin(t.episodes);while(!ep.done)t.step(ep);t.finish(ep);return t.checkpoint();
}
test('two independent AI nodes, same site reload, source metadata and wrong map',()=>{
 const j=scene(),s=simulate(j),a=describe(j,s),b=describe(j,s,'b');
 assert.notEqual(a.key,b.key);
 const cp=train(j),other=train(j,'b');
 const persist=(desc,c)=>JSON.parse(JSON.stringify(P.record(desc,c,null,{pass:true},'Test')));
 const first=persist(a,cp),second=persist(b,other);
 const restored=scene();restored.metadata.createdAt='different';
 for(const sl of restored.stopLines)C.moveStopLine(sl,restored.lanes.find(l=>l.id===sl.laneId),0);
 const ss=simulate(restored),desc=describe(restored,ss);
 assert(P.compatible(first,desc));assert(!P.compatible(second,desc));
 assert(!P.compatible(first,{...desc,actions:desc.actions.slice().reverse()}));
 const p=P.policy(first,desc),p2=P.policy(second,describe(restored,ss,'b'));
 assert.equal(ss.setPolicies([p,p2]),2);assert(ss.setSignalMode('dqn'));
 ss.step(600,false);
 for(const r of ss.aiStatus()){assert.equal(r.decisions,30);assert(r.changes>0)}
 assert(ss.stats().signals.every(x=>x.mode==='dqn'));
 assert(!ss.requestSignal('c',null));assert(ss.setSignalMode('fixed'));
 const paused=ss.aiStatus();ss.step(20,false);assert.deepEqual(ss.aiStatus(),paused);
 restored.metadata.sourceOrigin.lat+=.05;
 assert.equal(P.policy(first,describe(restored,ss)),null);
 const changed=scene();changed.stopLines.find(l=>l.groupId==='SG1').center.x+=1;
 assert(!P.compatible(first,describe(changed,simulate(changed))));
});
test('compact warm start, first batch, reject unsafe replacement and damaged arrays',()=>{
 const j=scene(),d=describe(j,simulate(j)),short={...opts,duration:20};
 const warm=train(j,'c',short);
 assert.equal(warm.updates,0);
 const draft=P.record(d,warm,null,null,'C');assert(!P.policy(draft,d));assert.equal(draft.latest.replay.length,10);
 const cp=train(j,'c',short,draft.latest);assert.equal(cp.episodes,2);assert(cp.updates>0);
 const good=P.record(d,cp,draft,{pass:true},'C');assert.equal(good.latest.replay.length,0);
 const next=train(j,'c',short,good.latest);
 const worse=P.record(d,next,good,{pass:false},'C');
 assert.equal(worse.latest.episodes,3);assert.equal(P.active(worse).episodes,2);
 assert.equal(worse.revision,3);assert.deepEqual(P.active(worse).online,good.latest.online);
 const bad=structuredClone(good);bad.latest.online.w1[0]=NaN;assert(!P.policy(bad,d));
 bad.latest.online.w1=[];assert(!P.policy(bad,d));
 assert.throws(()=>P.resume(new D.Trainer(j,'c',settings,opts),bad.latest),/不相容/);
});
test('foreground parity with greedy Trainer and 1x / 5x / 50x stepping; malformed policy falls back',()=>{
 const j=scene();
 j.entryPoints.forEach(e=>e.profiles['weekday:vehicle'].fill(90));
 j.pedestrianEntries.forEach(e=>e.profiles['weekday:pedestrian'].fill(45));
 const cp=train(j),t=new D.Trainer(j,'c',settings,opts,cp);
 const ep=t.begin(0,true);while(!ep.done)t.step(ep);
 const row=P.record(describe(j,simulate(j)),cp,null,{pass:true},'C');
 let prior;
 for(const n of [1,5,50]){
  const s=S.create(structuredClone(j),{...settings,seed:ep.seed}),p=P.policy(row,describe(j,s));
  assert.equal(s.setPolicies([p]),1);assert(s.setSignalMode('dqn'));
  for(let tick=0;tick<400;tick+=n)s.step(n,false);
  assert.equal(s.aiStatus()[0].decisions,20);assert.equal(s.stats().signals.find(q=>q.nodeId==='b').mode,'fixed');
  assert.deepEqual(s.evaluation(),ep.sim.evaluation());
  if(prior)assert.deepEqual(s.phaseEvents,prior);
  prior=s.phaseEvents;
  assert.equal(s.setPolicies([{...p,choose:()=>999}]),1);
  s.step(1,false);assert.equal(s.signalMode,'fixed');assert.equal(s.aiStatus().length,0);
 }
});
test('1031: a green ending mid-turn leaves the shared footway exit free',()=>{
 const j=scene(),s=S.create(j,{seed:1031,pedestrianMode:'crossing'});
 for(const [entries,metric,count] of [[j.pedestrianEntries,'pedestrian',4],[j.entryPoints,'vehicle',1]])
  for(const e of entries)s.scheduleEvent({entryId:e.id,metric,start:0,duration:30,count});
 const shape=s.aiShape('c');
 s.setPolicies([{...shape,interval:5,choose:o=>Math.round(o.elapsed)===10?o.actions.indexOf('PAIR:M10+M15'):o.allowed.indexOf(true)}]);
 s.setSignalMode('dqn');s.step(100,false);
 const get=id=>s.agents.find(a=>a.id===id);
 assert(get(1).onCrosswalk);
 assert(get(6).progress<get(6).route.passages[0].stage);
 assert.equal(get(6).blockerId,1);
 s.step(100,false);assert(!get(1));assert(get(6));assert.equal(s.signalMode,'dqn');
 assert(s.phaseEvents.some(e=>e.kind==='yellow'&&e.time===10.1));
});
