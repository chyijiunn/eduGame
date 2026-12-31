'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'..');
const S=require('../junction/simulation.js');
const {trial,fixture,scenarios}=require('./pair-09354.cjs');
for(const options of scenarios)test('opposite approaches share every lamp transition '+JSON.stringify(options),()=>{
 const r=trial(root,options);
 for(let i=0;i<4;i++){
   assert.deepEqual(r.links[i],[r.order[(i+2)%4]]);
   for(const lamp of ['green','yellow','red'])assert(r.counts[i][lamp]>0,lamp);
 }
 assert.deepEqual(r.mismatch,[0,0]);
 assert.equal(r.cross+r.wrongMove+r.wrongEntry+r.wrongRow+r.incidents+r.overlapTicks,0);
 assert.equal(r.entered,12);
 assert.equal(r.done,12);
 if(options.mode==='dqn'){
   assert(r.training.updates>0);assert.equal(r.policy.length,1);
   assert.equal(r.policy[0].decisions,60);
 }
});
const linked=(j,a,b)=>S.phasePlan(j).some(n=>n.phases.some(p=>
 p.kind==='round'&&p.groupIds.includes(a)&&p.groupIds.includes(b)));
test('a bend with a renamed road links only the existing movements, with conflicting paths still reserved separately',()=>{
 const j=fixture(root,{named:false});
 const before=structuredClone(j.movements);
 const [n]=S.phasePlan(j);
 assert.deepEqual(n.phases.map(p=>p.groupIds),[['SG1','SG3'],['SG2','SG4']]);
 assert.deepEqual(j.movements,before);
 const ids=j.movements.filter(m=>m.fromLane==='L3-1'&&m.toLane==='L6-1'||m.fromLane==='L7-1'&&m.toLane==='L2-1');
 assert.equal(ids.length,2);
 assert(ids.every(m=>m.turn!=='through'));
 assert(n.conflicts.some(c=>c.conflict&&ids.every(m=>c.a===m.id||c.b===m.id)));
 assert.deepEqual(n.phases.flatMap(p=>p.movementIds).sort(),before.map(m=>m.id).sort());
});
test('deactivating a partner immediately removes it from the next plan, reactivating it starts at all red',()=>{
 const j=fixture(root),s=S.create(j),g=j.signalGroups;
 g[3].enabled=false;s.step(1,false);
 assert.equal(s.mainSignal(g[3]),'off');assert.deepEqual(s.linkedSignals(g[1]),[]);
 assert.deepEqual(s.linkedSignals(g[0]),['SG3']);
 g[3].enabled=true;s.step(1,false);
 assert.deepEqual(s.linkedSignals(g[1]),['SG4']);assert(g.every(a=>s.mainSignal(a)==='red'));
});
test('no inferred shortcut around disabled or absent links, lane signs, opposing forks or separate decks',()=>{
 for(const key of ['movement','arm','disabled lane','roundabout','oneway','height','separate decks','different node','shared exit','missing connector','marked turn','nonreciprocal']){
   const j=fixture(root,{named:key!=='marked turn'});
   const movement=j.movements.find(m=>m.fromLane==='L3-1'&&m.toLane==='L6-1');
   const lane=id=>j.lanes.find(l=>l.id===id);
   if(key==='movement')movement.enabled=false;
   if(key==='arm')j.signalGroups[1].enabled=false;
   if(key==='disabled lane')lane('L6-1').enabled=false;
   if(key==='roundabout')lane('L6-1').roundabout=true;
   if(key==='oneway')lane('L6-1').oneway=true;
   if(key==='height')lane('L6-1').points[0].y=4;
   if(key==='separate decks')lane('L6-1').points[0].y=lane('L7-1').points[1].y=4;
   if(key==='different node')j.signalGroups[1].nodeId='other';
   if(key==='shared exit')movement.toLane='L2-1';
   if(key==='missing connector')movement.points=[];
   if(key==='marked turn')lane('L3-1').turnTags=['right'];
   if(key==='nonreciprocal')lane('L6-1').yaw+=.26;
   assert(!linked(j,'SG2','SG4'),key);
 }
});
test('do not pair the two unmatched approaches by elimination',()=>{
 const t=fixture(root,{angles:[0,180,270],named:false});
 assert(linked(t,'SG1','SG2'));assert(!linked(t,'SG1','SG3'));
 for(const angles of [[0,90,180,326],[0,90,180,302,335],[0,55,180,292]]){
   const j=fixture(root,{angles,named:false});
   assert(!linked(j,'SG2','SG4'),String(angles));
 }
 const j=fixture(root);
 j.trafficMode='directional';
 assert(S.phasePlan(j).every(n=>n.phases.every(p=>p.kind!=='round')));
});
test('old three-phase policy cannot take over the new two-axis plan',()=>{
 const j=fixture(root),s=S.create(j);
 const old={node:'c',actions:['@hold','ROUND:SG1+SG3','ROUND:SG2','ROUND:SG4'],input:29,interval:2,choose:()=>0};
 assert.deepEqual(s.aiShape('c').actions,['@hold','ROUND:SG1+SG3','ROUND:SG2+SG4']);
 assert.equal(s.setPolicies([old]),0);assert(!s.setSignalMode('dqn'));
});
test('160 geometric variants distinguish an explicit diagonal continuation from an ambiguous fork',()=>{
 let paired=0,single=0;
 for(const named of [true,false])for(const wide of [true,false]){
   for(const bend of [-45,-40,-32,-29,29,32,40,45])for(const rotation of [0,47,139,180,243]){
     const angles=[0,90,180,270+bend].map(a=>a+rotation);
     const j=fixture(root,{angles,named,wide});
     const phases=S.phasePlan(j)[0].phases.map(p=>p.groupIds);
     const ambiguous=!named&&Math.abs(bend)===45;
     assert.deepEqual(phases,ambiguous?[['SG1','SG3'],['SG2'],['SG4']]:[['SG1','SG3'],['SG2','SG4']],
       JSON.stringify({angles,named,wide}));
     if(ambiguous)single++;else paired++;
   }
 }
 assert.equal(single,20);assert.equal(paired,140);
 // Even when the two branches carry a through label, a second equally
 // straight candidate at the 45-degree tie must retain independent lamps.
 const j=fixture(root,{angles:[0,90,180,315]});
 const other=j.movements.find(m=>m.fromLane==='L7-1'&&m.toLane==='L4-1');
 other.turn='through';
 assert(!linked(j,'SG2','SG4'));
});
