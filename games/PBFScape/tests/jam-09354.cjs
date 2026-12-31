'use strict';
// Public traffic arrivals only. No injected agents, pose edits or signal overrides.
// With PBF_JSCAD_MODELING set, run from the v0.935.4 project root:
// node tests/jam-09354.cjs ../v12 --old
// node tests/jam-09354.cjs . --check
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
const long=process.argv.includes('--long');
const round=n=>+n.toFixed(6),sec=n=>round(n*S.DT),limit=long?6000:1200;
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
function signedGap(a,b,yaw){
  const axis=[Math.sin(yaw),Math.cos(yaw)];
  const projection=body=>hull(body).corners.map(([x,z])=>x*axis[0]+z*axis[1]);
  return round(Math.min(...projection(a))-Math.max(...projection(b)));
}
function poseInfo(a,b){
 const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z,y=a.pose.yaw,s=Math.sin(y),c=Math.cos(y);
 return {longM:round(x*s+z*c),lateralM:round(x*c-z*s),headingDeg:round((a.pose.yaw-b.pose.yaw)*180/Math.PI),
   gapAlongFirstM:signedGap(a,b,y),gapAlongSecondM:signedGap(a,b,b.pose.yaw),gapBestM:round(separation(a,b))};
}
function run({seed=417,mode='maxpressure',degrees=68,bendM=11.5,angle=14,mesh=true,order='cbmbt',intervalTicks=15}={}){
 const angles=[0,degrees,180,180+degrees];
 const j=bend(C,angles,bendM,angle);
 const s=S.create(j,{seed,pedestrianMode:'none',signalMode:mode,
   ...(mesh?{geometryMode:'JSCAD',model:id=>models[id]}:{}),detectors:{c:{minGreen:50,maxGreen:60}}});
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
 const type={b:'bicycle',c:'car',m:'motorcycle',t:'truck'},roster=[],entry={};
 let firstGreen=null,firstJam=null,queueView=null,minimum=Infinity,pairTicks=0,headTicks=0,mismatch=0,nonGreen=0;
 const pairCounts={};
 const groups=[1,2,3,4].map(i=>j.signalGroups.find(g=>g.id==='SG'+i));
 for(let k=1;k<=limit;k++){
   const i=(k-1)/intervalTicks;
   if(Number.isInteger(i)&&i<order.length)queue(type[order[i]],sec(k));
   s.step(1,false);
   for(const a of s.agents)if(!roster.includes(a)){
     assert.equal(a.type,type[order[roster.length]]);
     assert.equal(a.route.exitId,r.exitId);assert.equal(a.entryId,e.id);
     assert.equal(a.route.zones[0].movementId,r.zones[0].movementId);
     roster.push(a);
   }
   const colors=groups.map(g=>s.mainSignal(g));
   if(colors[0]!==colors[2]||colors[1]!==colors[3]||colors[0]==='green'&&colors[1]==='green')mismatch++;
   if(firstGreen===null&&colors[3]==='green'){
     firstGreen=sec(k);assert.equal(roster.length,order.length);
     const a=roster[0],b=roster.find(u=>u.type==='motorcycle');
     queueView={ids:roster.map(u=>u.id),speedsMS:roster.map(u=>round(u.speed)),
       offsetsM:roster.map(u=>round(u.lateral||0)),carToMoto:poseInfo(a,b),motoToCar:poseInfo(b,a)};
   }
   for(let i=0;i<s.agents.length;i++){
     const a=s.agents[i];
     if(entry[a.id]===undefined&&a.progress+a.length/2>r.zones[0].stop+1e-7){
       entry[a.id]=sec(k);
       if(s.movementState(g,r.zones[0].movementId)!=='green')nonGreen++;
     }
     for(let n=0;n<i;n++){
       const b=s.agents[n];
       minimum=Math.min(minimum,separation(a,b));
       if(a.speed>=.2||b.speed>=.2||a.blockerId!==b.id||b.blockerId!==a.id)continue;
       pairTicks++;if(a===roster[0]||b===roster[0])headTicks++;
       const ids=[a.id,b.id].sort((x,y)=>x-y).join('-');
       pairCounts[ids]=(pairCounts[ids]||0)+1;
       firstJam??={at:sec(k),light:colors[3],pair:ids,
        reasons:[b,a].map(x=>[x.id,x.blockSection,x.blockReason,x.blockerId])};
     }
   }
   if(roster.length===order.length&&!s.agents.length)break;
 }
 const st=s.stats();
 assert.ok(minimum>0);assert.equal(roster.length,order.length);assert.equal(st.requested,order.length);
 assert.equal(st.done+s.agents.length,order.length);assert.notEqual(firstGreen,null);
 return {seed,mode,degrees,bendM,angle,body:mesh?'JSCAD':'simple',order,intervalTicks,
   ids:[e.id,r.exitId],firstGreen,queueView,entry,sinceGreen:entry[roster[0].id]===undefined?null:round(entry[roster[0].id]-firstGreen),
   firstJam,pairCounts,pairSeconds:sec(pairTicks),leaderPairSeconds:sec(headTicks),minGapM:round(minimum),mismatch,
   nonGreen,incidents:st.incidents,requested:st.requested,done:st.done,elapsed:round(st.elapsed)};
}
const rows=[];
const extra=process.argv.includes('--extra');
assert.ok(!extra||!long);
if(extra){
 for(const bendM of [11,13,15,17])for(const angle of [-25,-18,-10,10,18,25])
  for(const order of ['cbmbt','cbbmt','cmbbt'])rows.push(run({bendM,angle,order}));
}else if(long)rows.push(run(),run({angle:12,bendM:11}));
else{
 for(const seed of [417,732,1031])for(const mode of ['maxpressure','mpc'])
  for(const angle of [14,12,16,0,-14])rows.push(run({seed,mode,angle}));
 for(const mesh of [true,false])for(const degrees of [68,90])
  for(const order of ['cbmbt','cbbmt','cmbbt'])rows.push(run({mesh,degrees,order,intervalTicks:25,bendM:12}));
}
assert.deepEqual(measureHashes(),hashes);
const summary={version:global.PBFCruxVersion.version,hashes,testHash,dt:S.DT,limit:sec(limit),cases:rows.length,
 requested:rows.reduce((sum,r)=>sum+r.requested,0),done:rows.reduce((sum,r)=>sum+r.done,0),
 jamCases:rows.filter(r=>r.pairSeconds>0).length,leaderJamCases:rows.filter(r=>r.leaderPairSeconds>0).length,
 incompleteCases:rows.filter(r=>r.done<r.requested).length,
 safetyCases:rows.filter(r=>r.mismatch||r.nonGreen||r.incidents||r.minGapM<0).length};
console.log(JSON.stringify({summary,rows},null,2));
assert.equal(summary.safetyCases,0);
if(process.argv.includes('--old')){
 assert.equal(summary.version,'0.935.3');
 if(!extra){
  const r=rows[0];assert.equal(r.done,0);assert.ok(r.leaderPairSeconds>60);
  assert.equal(r.firstJam.pair,'1-3');
  assert.equal(r.firstJam.reasons[0][1],'入口匯入');
  assert.equal(r.firstJam.reasons[1][2],'個體碰撞');
  assert.ok(r.queueView.carToMoto.lateralM<-.4&&r.queueView.motoToCar.lateralM>.4);
 }
}
if(process.argv.includes('--check'))for(const r of rows){
 assert.equal(r.requested,r.done,JSON.stringify(r));assert.equal(Object.keys(r.entry).length,r.requested);
 assert.ok(r.sinceGreen!==null&&r.sinceGreen<=10&&r.sinceGreen>=0);
 assert.equal(r.pairSeconds,0,JSON.stringify(r));
}
