'use strict';
// Combined sensitivity check. Run with PBF_JSCAD_MODELING configured.
// node tests/bend-sweep-09354.cjs ../v12 --old
// node tests/bend-sweep-09354.cjs . --check
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const measureHashes=()=>Object.fromEntries(['simulation','core','models'].map(k=>[k,crypto.createHash('sha256').update(fs.readFileSync(root+'/junction/'+k+'.js')).digest('hex')]));
const hashes=measureHashes();
const testHash=crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
const S=require(root+'/junction/simulation.js');
const C=require(root+'/junction/core.js'),M=require(root+'/junction/models.js');
require(root+'/junction/version.js');
M.configure(require(process.env.PBF_JSCAD_MODELING?path.resolve(process.env.PBF_JSCAD_MODELING):'@jscad/modeling'));
const models=Object.fromEntries(['car','motorcycle','bicycle','truck','bus'].map(type=>[type,M.build(type)]));

const round=n=>+n.toFixed(6),sec=n=>round(n*S.DT),limit=1200;
// A curved approach inset into the four-arm geometry. No intervention in
// the solver. In the scheduled cases all vehicles start at the map boundary.
function bend(C,angles,bendM,angle,width=8){
 const node=(key,x,z)=>({key,x,z,y:0,in:[],out:[]}),c=node('c',0,0),nodes=[c],roads=[],edges=[];
 function road(a,b,id){
  const r={id,a,b,width,highway:'residential',tags:{lanes:2},level:0};roads.push(r);
  for(const [n,d] of [[a,b],[b,a]]){
   const e={a:n,b:d,r,level:0,yaw:Math.atan2(d.x-n.x,d.z-n.z),off:width/4};n.out.push(e);d.in.push(e);edges.push(e);
  }
 }
 for(const [i,deg] of angles.entries()){
  const t=deg*Math.PI/180,dist=i===3?bendM:200,b=node('n'+i,dist*Math.sin(t),dist*Math.cos(t));nodes.push(b);
  road(c,b,b.key);
  if(i===3){const q=t+angle*Math.PI/180,d=node('bend',b.x+200*Math.sin(q),b.z+200*Math.cos(q));nodes.push(d);road(b,d,'extension')}
 }
 const scene={name:'bend',origin:{lat:23,lon:120},roads,walks:[],buildings:[]},g={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 const j=C.snapshot(scene,g,c,100,{raw:{elements:[{type:'node',id:1,lat:23,lon:120,tags:{highway:'traffic_signals'}}]}});
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 j.trafficMode='permissive';return j;
}
// Independent separating-axis check using projected corners. Positive
// numbers are separating distances on the best axis, not radial distances.
function hull(a){
 const p=a.pose,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 const corners=[];
 for(const w of [-a.width/2,a.width/2])for(const l of [-a.length/2,a.length/2])
  corners.push([p.x+l*s+w*c,p.z+l*c-w*s]);
 return {corners,axes:[[s,c],[c,-s]]};
}
function separation(a,b){
 const x=hull(a),y=hull(b);
 let best=-Infinity;
 for(const [s,c] of [...x.axes,...y.axes]){
  const project=([u,v])=>s*u+c*v;
  const l=x.corners.map(project),r=y.corners.map(project);
  best=Math.max(best,Math.min(...l)-Math.max(...r),Math.min(...r)-Math.max(...l));
 }
 return best;
}

function run(delta,bendM,angle,order){
 const j=bend(C,[0,68,180,248+delta],bendM,angle);
 const s=S.create(j,{seed:417,pedestrianMode:'none',signalMode:'maxpressure',geometryMode:'JSCAD',model:id=>models[id],
    detectors:{c:{minGreen:50,maxGreen:60}}});
 const g=j.signalGroups.find(g=>g.id==='SG4');
 const r=Array.from(s.routes.values()).flat().find(r=>r.zones.length&&g.movementIds.includes(r.zones[0].movementId)&&
   j.movements.find(m=>m.id===r.zones[0].movementId).turn==='left');
 assert.ok(r);
 const e=j.entryPoints.find(e=>s.routes.get(e.id)?.includes(r));
 // Direct every arrival to the same reachable exit. Keep the entire solver,
 // including acceleration, lane packing, front-vehicle gap and yaw changes.
 function queue(kind,start){
   const metric=kind==='bicycle'?'bicycle':'vehicle';
   if(metric==='vehicle')s.setVehicleMix({car:+(kind==='car'),motorcycle:+(kind==='motorcycle'),bus:0,truck:+(kind==='truck')});
   e.od={...e.od,['weekday:'+metric]:Object.fromEntries(s.routes.get(e.id).map(q=>[q.exitId,+(q.exitId===r.exitId)]))};
   assert.ok(s.scheduleEvent({entryId:e.id,metric,count:1,start,duration:.1}));
 }
 const type={b:'bicycle',c:'car',m:'motorcycle',t:'truck'},roster=[];

 const groups=[1,2,3,4].map(i=>j.signalGroups.find(g=>g.id==='SG'+i));
 const entered=new Set();
 let firstGreen=null,firstEntry=null,minimum=Infinity,maxStep=0,underflow=0;
 let reciprocal=0,mismatch=0,signalErrors=0,conflict=0,observed=0;
 for(let k=1;k<=limit;k++){
   const i=(k-1)/15;
   if(Number.isInteger(i)&&i<order.length)queue(type[order[i]],sec(k));
   const prev=new Map(s.agents.map(a=>[a.id,a.lateral||0]));
   s.step(1,false);
   const lamps=groups.map(g=>s.mainSignal(g));
   if(lamps[0]!==lamps[2]||lamps[1]!==lamps[3])mismatch++;
   if(lamps[0]==='green'&&lamps[1]==='green')conflict++;
   if(lamps[3]==='green')firstGreen??=sec(k);
   observed++;
   for(let i=0;i<s.agents.length;i++){
     const a=s.agents[i];
     if(!roster.includes(a)){
       assert.equal(a.type,type[order[roster.length]]);
       assert.equal(a.route.exitId,r.exitId);assert.equal(a.entryId,e.id);
       roster.push(a);
     }
     const z=a.route.zones[0];
     if(a.progress+a.length/2>z.stop+1e-7&&!entered.has(a)){
       entered.add(a);
       firstEntry??=sec(k);
       if(s.movementState(g,z.movementId)!=='green'||lamps[3]!=='green')signalErrors++;
     }
     if(prev.has(a.id))maxStep=Math.max(maxStep,Math.abs((a.lateral||0)-prev.get(a.id)));
     if(Math.abs(a.lateral||0)+a.width/2>2.00001)underflow++;
     for(let n=0;n<i;n++){
       const b=s.agents[n];minimum=Math.min(minimum,separation(a,b));
       if(a.speed<.2&&b.speed<.2&&a.blockerId===b.id&&b.blockerId===a.id)reciprocal++;
     }
   }
   if(roster.length===order.length&&!s.agents.length)break;
 }
 const st=s.stats();
 assert.equal(st.requested,order.length);assert.equal(st.done+s.agents.length,order.length);
 return {delta,bendM,angle,order,firstGreen,firstEntry,done:st.done,entered:entered.size,observed,elapsed:round(st.elapsed),
  conflicts:conflict,mismatch,signalErrors,incidents:st.incidents,reciprocal,minGapM:round(minimum),maxLateralStepM:round(maxStep),widthExceeded:underflow};
}
const rows=[];
for(const delta of [0,32])for(const bendM of [10,11.5,13,15,17.5])
 for(const angle of [14,-14,8,-8,20,-20,26,-26])
 for(const order of ['cbmbt','cmbbt','cmmmt'])rows.push(run(delta,bendM,angle,order));
const sum=f=>rows.reduce((n,r)=>n+f(r),0);
const summary={version:global.PBFCruxVersion.version,hashes,testHash,seed:417,dt:S.DT,seconds:sec(limit),cases:rows.length,
 requested:rows.length*5,done:sum(r=>r.done),incomplete:sum(r=>+(r.done!==5)),cycles:sum(r=>+(r.reciprocal>0)),
 maxLateralStepM:Math.max(...rows.map(r=>r.maxLateralStepM)),minGapM:Math.min(...rows.map(r=>r.minGapM)),
 wrongLightCases:sum(r=>+(r.mismatch>0)),safetyErrors:sum(r=>r.conflicts+r.incidents+r.signalErrors+r.widthExceeded+Number(r.minGapM<0))};
assert.deepEqual(hashes,measureHashes());
console.log(JSON.stringify({summary,rows},null,1));
if(process.argv.includes('--check')){
 assert.equal(summary.wrongLightCases+summary.incomplete+summary.safetyErrors+summary.cycles,0);
 assert.ok(rows.every(r=>r.firstEntry!=null&&r.firstEntry-r.firstGreen<10&&r.entered===5));
 assert.ok(summary.maxLateralStepM<=.065001);
}
