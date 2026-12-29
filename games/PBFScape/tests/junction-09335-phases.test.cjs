const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../junction/core'),S=require('../junction/simulation');
function cross({width=8,angles=[0,90,180,270],lanes=2,rate=0}={}){
 const node=(key,x,z)=>({key,x,z,y:0,in:[],out:[]}),c=node('c',0,0),nodes=[c],roads=[],edges=[];
 for(const [i,deg] of angles.entries()){
  const theta=deg*Math.PI/180,b=node('n'+i,200*Math.sin(theta),200*Math.cos(theta));nodes.push(b);
  const r={id:b.key,a:c,b,width,highway:'residential',tags:{lanes},level:0};roads.push(r);
  for(const [a,d] of [[c,b],[b,c]]){
   const e={a,b:d,r,level:0,yaw:Math.atan2(d.x-a.x,d.z-a.z),off:width/4};a.out.push(e);d.in.push(e);edges.push(e);
  }
 }
 const scene={name:'cross',origin:{lat:23,lon:120},roads,walks:[],buildings:[]},g={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 const j=C.snapshot(scene,g,c,100,{raw:{elements:[{type:'node',id:1,lat:23,lon:120,tags:{highway:'traffic_signals'}}]}});
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(rate),'weekday:bicycle':Array(97).fill(0)};
 return j;
}
const through=(j,g)=>g.movementIds.filter(id=>j.movements.find(m=>m.id===id).turn==='through');
function checkCoverage(j,n){
 const served=new Set(n.phases.filter(p=>p.fixedEnabled).flatMap(p=>p.movementIds));
 for(const g of j.signalGroups.filter(g=>g.enabled))for(const id of g.movementIds){
  const m=j.movements.find(m=>m.id===id);
  if(m.enabled&&j.lanes.filter(l=>[m.fromLane,m.toLane].includes(l.id)).every(l=>l.enabled!==false))assert(served.has(id),id);
 }
 for(const p of n.phases.filter(p=>p.protected&&p.movementIds.length>1)){
  const [a,b]=p.movementIds;
  assert.equal(n.conflicts.find(c=>c.a===a&&c.b===b||c.a===b&&c.b===a)?.conflict,false);
 }
}

for(const [name,cfg,axis] of [
 ['ordinary',{},[[0,2],[1,3]]],
 ['rotated narrow',{angles:[23,113,203,293],width:6},[[0,2],[1,3]]],
 ['skew with shuffled arms',{angles:[69,180,0,249]},[[0,3],[1,2]]],
 ['slight bend',{angles:[0,90,185,269]},[[0,2],[1,3]]]
])test(name+' cross keeps opposing through greens and yellows together over two complete cycles',()=>{
 const j=cross(cfg),s=S.create(j),n=s.getPlan()[0],g=j.signalGroups;
 const fixed=n.phases.filter(p=>p.fixedEnabled);
 checkCoverage(j,n);
 assert.equal(fixed.filter(p=>p.kind==='through').length,2);
 assert.equal(fixed.filter(p=>p.kind==='turns').length,4);
 const cycle=fixed.reduce((sum,p)=>sum+p.green+5,0);
 const counts=g.map(()=>({green:0,yellow:0,red:0})),ids=g.map(q=>through(j,q)[0]);
 let mismatches=0;
 for(let t=0;t<2*cycle/S.DT;t++){
  const lamps=g.map((q,i)=>s.movementState(q,ids[i]));
  for(const [a,b] of axis)if(lamps[a]!==lamps[b])mismatches++;
  for(let i=0;i<lamps.length;i++){counts[i][lamps[i]]++;assert.equal(s.mainSignal(g[i]),lamps[i]);}
  assert(lamps.filter(v=>v!=='red').length<=2,'cross traffic displayed at the same time');
  s.step(1);
 }
 assert.equal(mismatches,0);
 for(const c of counts){assert.equal(c.green,240);assert.equal(c.yellow,60);}
 assert.equal(s.stats().incidents,0);
});

test('multi-lane plan covers each safely pairable movement, without scheduling redundant cross-products',()=>{
 const j=cross({width:14,lanes:4}),s=S.create(j),n=s.getPlan()[0];
 checkCoverage(j,n);
 const options=n.phases.filter(p=>p.kind==='through'),fixed=options.filter(p=>p.fixedEnabled);
 assert(fixed.length<options.length);
 const paired=new Set(fixed.flatMap(p=>p.movementIds));
 assert(n.phases.filter(p=>p.kind!=='through').every(p=>p.movementIds.every(id=>!paired.has(id))));
});

test('a T keeps its trunk pair, a shared exit, narrow swept overlap or disabled arm cannot be forced into a pair',()=>{
 const t=cross({angles:[18,198,108]}),tn=S.create(t).getPlan()[0];
 checkCoverage(t,tn);
 assert.deepEqual(tn.phases.filter(p=>p.kind==='through').map(p=>p.groupIds),[['SG1','SG2']]);
 const narrow=cross({width:5}),nn=S.create(narrow).getPlan()[0];
 checkCoverage(narrow,nn);
 assert(!nn.phases.some(p=>p.kind==='through'));
 for(const fault of ['merge','fork','disabled','missing geometry']){
  const j=cross(),moves=j.movements.filter(m=>m.turn==='through'),[a,,b]=moves;
  if(fault==='merge')a.toLane=b.toLane;
  if(fault==='fork')a.toLane=moves[1].toLane;
  if(fault==='disabled')j.signalGroups[2].enabled=false;
  if(fault==='missing geometry')a.points=[];
  const n=S.phasePlan(j)[0];
  assert(!n.phases.some(p=>p.kind==='through'&&p.movementIds.includes(a.id)),fault);
  assert(n.phases.some(p=>p.movementIds.includes(a.id)),fault+' still needs service');
 }
});

test('saved exclusions and timings are respected, re-enabling a pair removes one-sided fallback',()=>{
 const j=cross(),pair=S.phasePlan(j)[0].phases[0],key=JSON.stringify(['c',pair.id]);
 const s=S.create(j,{fixedPhases:{[key]:false},timings:{[key]:23}});
 checkCoverage(j,s.getPlan()[0]);
 assert.notEqual(s.stats().signals[0].active,pair.id);
 assert(s.setPhaseEnabled('c',pair.id,true));
 const n=s.getPlan()[0];checkCoverage(j,n);
 assert.equal(n.phases.find(p=>p.id===pair.id).green,23);
 assert(!n.phases.some(p=>p.kind!=='through'&&p.movementIds.some(id=>pair.movementIds.includes(id))));
 assert(!s.setPhaseEnabled('c',pair.id,false),'do not remove the only service for a direction');
});

test('turn green and yellow leave the through lamp red in both the canvas label and the control row',()=>{
 const j=cross(),sim=S.create(j,{signalMode:'manual'}),g=j.signalGroups[0],n=sim.getPlan()[0];
 const turn=n.phases.find(p=>p.kind==='turns'&&p.groupIds.includes(g.id));
 const source=require('node:fs').readFileSync(require.resolve('../junction/bridge.js'),'utf8');
 const begin=source.indexOf('function signalColor('),end=source.indexOf('function availablePhases(',begin);
 assert(begin>0&&end>begin);
 const ui=require('node:vm').runInNewContext(source.slice(begin,end)+';({signalAspect,signalRowLabel,phaseLabel})',{built:j,sim});
 assert(!ui.phaseLabel(turn).includes('直行'));
 assert(sim.requestSignal(n.nodeId,turn.id));sim.step(100);
 for(const [state,label] of [['green','綠燈'],['yellow','黃燈']]){
  const d=sim.stats().signals[0],row=d.groups.find(q=>q.id===g.id),lamp=ui.signalAspect(g);
  assert.equal(row.state,state);assert.equal(row.main,'red');assert.equal(lamp.state,'red');
  assert(!d.allRed);assert.match(lamp.legend,/↰|↱/);assert(lamp.legend.includes(label));
  assert(ui.signalRowLabel(row).includes('直行紅燈'));
  assert.equal(sim.movementState(g,through(j,g)[0]),'red');
  assert(sim.requestSignal(n.nodeId,null));sim.step(50);
 }
 assert(sim.stats().signals[0].allRed);
});

test('side-by-side bicycle and motorcycle with different requests both leave a shared stop line',()=>{
 const j=cross(),s=S.create(j,{signalMode:'actuated',detectors:{c:{rest:'green',delay:0,miss:0,minGreen:5,maxGreen:12,gap:1}}});
 const g=j.signalGroups[0],straight=through(j,g)[0],turn=g.movementIds.find(id=>id!==straight);
 function rider(id,type,move,lateral){
  const route=[...s.routes.values()].flat().find(r=>r.zones[0]?.movementId===move);
  const [width,length,height,target]=S.sizes[type],progress=route.zones[0].stop-length/2-.3;
  const pose=S.pose(route.path,progress);
  pose.x+=lateral*Math.cos(pose.yaw);pose.z-=lateral*Math.sin(pose.yaw);
  const rider={id,type,metric:type==='bicycle'?'bicycle':'vehicle',width,length,height,target,route,progress,lateral,speed:0,wait:0,pose};
  s.agents.push(rider);return rider;
 }
 const bike=rider(11,'bicycle',turn,0),moto=rider(22,'motorcycle',straight,-.78);
 const stop=moto.progress,initial=s.step(1).signals[0];
 assert(initial.detected.includes(straight)&&initial.detected.includes(turn));
 for(let tick=0;tick<500;tick++){
  const state=s.step(1);
  assert.equal(state.incidents,0);
  if(!s.agents.includes(bike)||!s.agents.includes(moto))continue;
  if(state.signals[0].stage==='green'&&state.signals[0].active===g.id&&moto.progress<=stop+.001){
   assert.equal(s.movementState(g,straight),'red');
  }
  assert(Math.hypot(bike.pose.x-moto.pose.x,bike.pose.z-moto.pose.z)>=(bike.width+moto.width)/2);
 }
 assert.equal(s.stats().done,2);
});
