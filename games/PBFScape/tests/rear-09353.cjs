'use strict';
// From the 0.935.3 project root, pass the version under test as a directory.
// Set PBF_JSCAD_MODELING to the installed @jscad/modeling directory.
// node tests/rear-09353.cjs ../v11 --old
// node tests/rear-09353.cjs . --check
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const {S,cross}=require('./tw-fixture-09352.cjs')(root);
const C=require(root+'/junction/core.js'),M=require(root+'/junction/models.js');
require(root+'/junction/version.js');
M.configure(require(process.env.PBF_JSCAD_MODELING?path.resolve(process.env.PBF_JSCAD_MODELING):'@jscad/modeling'));
const models=Object.fromEntries(['car','motorcycle','bicycle'].map(type=>[type,M.build(type)]));
const long=process.argv.includes('--long');
const seed=417,round=n=>+n.toFixed(6),sec=n=>round(n*S.DT),limit=long?6000:1200;
const cases=[
 {arm:4,signalMode:'maxpressure',leadTurn:'left',type:'motorcycle',labels:[8,9]},
 {arm:1,signalMode:'mpc',leadTurn:'through',type:'bicycle',labels:[3,4,6]}
];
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
function scenario({arm,signalMode,leadTurn,type,labels},useMesh,degrees=68,options={}){
 const {turnAt16=null,gap=null,reverse=false,stop=.30}=options;
 const generated=gap===null,angles=[0,degrees,180,180+degrees];
 const j=turnAt16===null?cross({angles}):bend(C,angles,16,turnAt16);
 // Let the perpendicular road have the initial green while this queue forms.
 if(generated&&arm===1)j.signalGroups.push(j.signalGroups.shift());
 const s=S.create(j,{seed,pedestrianMode:'none',signalMode,
  ...(useMesh?{geometryMode:'JSCAD',model:id=>models[id]}:{}),
  ...(generated?{detectors:{c:{minGreen:50,maxGreen:60}}}:{})});
 const groups=new Map(j.signalGroups.map(g=>[g.id,g]));
 const lane=(n,t)=>s.routes.get('in-'+n).find(r=>j.movements.find(m=>m.id===r.zones[0].movementId).turn===t);
 function place(n,t,id,kind,behind){
  const route=lane(n,t),z=route.zones[0],[w,l,h,target]=S.sizes[kind];
  const {width,length,height}=useMesh?models[kind].collider:{width:w,length:l,height:h};
  const progress=behind?behind.progress-(behind.length+length)/2-gap:z.stop-length/2-stop;
  const a={id,type:kind,metric:kind==='bicycle'?'bicycle':'vehicle',entryId:'in-'+n,route,progress,
   pose:S.pose(route.path,progress),width,length,height,target,speed:0,wait:0};
  s.agents.push(a);return a;
 }
 function queue(n,t,kind,start){
  const e=j.entryPoints.find(e=>e.id==='in-'+n),metric=kind==='bicycle'?'bicycle':'vehicle';
  if(metric==='vehicle')s.setVehicleMix({car:+(kind==='car'),motorcycle:+(kind==='motorcycle'),bus:0,truck:0});
  const exitId=lane(n,t).exitId;
  e.od={...e.od,['weekday:'+metric]:Object.fromEntries(s.routes.get(e.id).map(r=>[r.exitId,+(r.exitId===exitId)]))};
  assert.ok(s.scheduleEvent({entryId:e.id,metric,count:1,start,duration:.1}));
 }
 const roles=[];
 if(!generated){
  const a=place(arm,leadTurn,labels[0],'car');
  roles.push(a,place(arm,'through',labels[1],type,a));
  if(labels[2])roles.push(place(3,'left',labels[2],'car'));
  if(reverse)s.agents.reverse();
 }else queue(arm,leadTurn,'car',0);
 const entry={},releaseIds=[],expected=['car',type,'car'];
 let mutual=0,mutualGreen=0,chain=0,firstCycle=null,firstGreen=null,minimum=Infinity,crossingErrors=0,lightErrors=0,queued=null;
 function checkBodies(){
  for(let i=1;i<s.agents.length;i++)for(let k=0;k<i;k++)minimum=Math.min(minimum,separation(s.agents[k],s.agents[i]));
 }
 function capture(k){
  const [a,b]=roles,theta=a.pose.yaw-b.pose.yaw;
  queued={at:sec(k),headingDifferenceDeg:round(theta*180/Math.PI),bestAxisGapM:round(separation(a,b)),
          speedMS:[round(a.speed),round(b.speed)]};
 }
 if(!generated){checkBodies();capture(0)}
 const greenInitially=s.mainSignal(groups.get('SG'+arm))==='green';
 for(let k=1;k<=limit;k++){
  if(generated&&k===6)queue(arm,'through',type,2);
  if(generated&&labels[2]&&k===301)queue(3,'left','car',31);
  s.step(1,false);
  for(const a of s.agents)if(!roles.includes(a)){
   assert.ok(generated);
   assert.equal(a.type,expected[roles.length]);
   roles.push(a);
  }
  const [a,b,d]=roles;
  const green=s.mainSignal(groups.get('SG'+arm))==='green';
  if(green&&firstGreen===null){
   firstGreen=greenInitially?0:k;assert.equal(roles.length,labels.length);
   for(const [i,x] of roles.entries()){
    const z=x.route.zones[0],m=j.movements.find(m=>m.id===z.movementId);
    assert.equal(m.turn,[leadTurn,'through','left'][i]);
    assert.equal(x.entryId,'in-'+(i===2?3:arm));releaseIds.push(x.id);
   }
  }
  if(generated&&k===500)capture(k);
  const sig=[1,2,3,4].map(i=>s.mainSignal(groups.get('SG'+i)));
  if(sig[0]!==sig[2]||sig[1]!==sig[3]||sig[0]==='green'&&sig[1]==='green')lightErrors++;
  for(const [i,x] of roles.entries()){
   const z=x.route.zones[0];
   if(entry[labels[i]]===undefined&&x.progress+x.length/2>z.stop+1e-7){
    const g=j.signalGroups.find(g=>g.movementIds.includes(z.movementId));
    if(s.movementState(g,z.movementId)!=='green')crossingErrors++;
    entry[labels[i]]=sec(k);
   }
  }
  checkBodies();
  if(a&&b&&s.agents.includes(a)&&s.agents.includes(b)&&a.speed<.2&&b.speed<.2&&a.blockerId===b.id&&b.blockerId===a.id){
   mutual++;if(green)mutualGreen++;
   if(d&&d.blockerId===a.id&&d.speed<.2&&s.agents.includes(d))chain++;
   firstCycle??={at:sec(k),agents:roles.map(x=>[x.id,x.blockSection||x.blockReason,x.blockerId])};
  }
  if(!s.agents.length&&roles.length===labels.length)break;
 }
 const st=s.stats();
 assert.equal(roles.length,labels.length);
 assert.ok(firstGreen!==null&&queued);
 assert.equal(st.done+s.agents.length,labels.length);
 if(generated)assert.equal(st.requested,labels.length);
 return {arm,signalMode,degrees,labels,body:useMesh?'JSCAD':'simple',generated,
  ...(generated?{turnAt16}:{gap,stop,reverse}),releaseIds,queued,firstGreen:sec(firstGreen),entry,
  sinceGreen:entry[labels[0]]?round(entry[labels[0]]-sec(firstGreen)):null,
  mutual:sec(mutual),mutualGreen:sec(mutualGreen),chain:sec(chain),firstCycle,minimumAxisGapM:round(minimum),
  crossingErrors,lightErrors,incidents:st.incidents,remaining:s.agents.length,done:st.done,elapsed:round(st.elapsed)};
}
const rows=[];
if(long){
 for(const c of cases){
  rows.push(scenario(c,true,68,{gap:.10}));
  rows.push(scenario(c,true,68,{turnAt16:c.arm===4?12:null}));
 }
}else for(const c of cases)for(const mesh of [true,false]){
 for(const deg of [68,90])for(const reverse of [false,true])for(const gap of [.080,.100,.115,.120001]){
  rows.push(scenario(c,mesh,deg,{gap,reverse,stop:deg===68?.30:.284}));
 }
 if(c.arm===4)for(const turnAt16 of [null,12,-12])rows.push(scenario(c,mesh,68,{turnAt16}));
 else rows.push(scenario(c,mesh));
}
const sourceHash=crypto.createHash('sha256').update(fs.readFileSync(root+'/junction/simulation.js')).digest('hex');
const summary={version:global.PBFCruxVersion.version,sourceHash,dt:S.DT,seed,limit:sec(limit),
 scenarios:rows.length,vehicles:rows.reduce((n,r)=>n+r.labels.length,0),done:rows.reduce((n,r)=>n+r.done,0),
 cycles:rows.filter(r=>r.mutual>0).length,incomplete:rows.filter(r=>r.remaining).length,
 safety:rows.filter(r=>r.crossingErrors||r.lightErrors||r.incidents||r.minimumAxisGapM<0).length};
console.log(JSON.stringify({summary,rows},null,2));
assert.equal(summary.safety,0);
if(process.argv.includes('--old')){
 assert.equal(summary.version,'0.935.2');
 for(const r of rows.filter(r=>!r.generated&&r.gap<.12))assert.ok(r.firstCycle&&r.done===0);
 for(const r of rows.filter(r=>!r.generated&&r.gap>.12))assert.ok(!r.firstCycle&&!r.remaining);
 for(const arm of [1,4])assert.ok(rows.some(r=>r.arm===arm&&r.generated&&r.body==='JSCAD'&&r.firstCycle));
}
if(process.argv.includes('--check')){
 for(const r of rows){
  assert.equal(r.remaining,0,JSON.stringify(r));
  assert.equal(r.mutual,0);
  assert.ok(r.sinceGreen!==null&&r.sinceGreen>=0&&r.sinceGreen<=10);
  assert.ok(r.entry[r.labels[0]]<r.entry[r.labels[1]]);
  if(r.labels[2])assert.ok(r.entry[r.labels[0]]<r.entry[r.labels[2]]);
 }
}
