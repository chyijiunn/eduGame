'use strict';
// node tests/crossing-geometry-09336.cjs [root] [417,732] [single,split,only,duplicate,offset,z11,z14] [crossing,full] [fixed]
// TRACE=1 adds one row per walker. REPORT_ONLY=1 measures an older release without failing on its stalls.
// ANGLE rotates the whole scene in degrees. DEDICATED=1 marks the node. PEDS/CARS are per entry.
// All data are synthetic. No dependencies beyond Node and the app under test.
const assert=require('node:assert/strict'),path=require('node:path');
const env=process.env,argv=require.main===module?process.argv.slice(2):[];
const root=path.resolve(argv[0]||path.join(__dirname,'..'));
const C=require(path.join(root,'junction/core')),S=require(path.join(root,'junction/simulation'));
const D=require(path.join(root,'junction/demand'));
const cases={single:{},split:{way:[901,902,903]},only:{way:[901,902,903],noNode:true},
  duplicate:{way:[901,903]},offset:{x:1},offsetLeft:{x:-1},z11:{z:11},z14:{z:14},z17:{z:17}};
const defaults='single,split,only,duplicate,offset,z11,z14';
function fixture(name,angle,dedicated){
  assert(Object.hasOwn(cases,name),'unknown case '+name);
  const {way,noNode,x=0,z=15}=cases[name],theta=angle*Math.PI/180,s=Math.sin(theta),c=Math.cos(theta);
  const point=(x,z)=>({x:x*c+z*s,z:z*c-x*s,y:0});
  const local=p=>({x:p.x*c-p.z*s,z:p.z*c+p.x*s});
  const node=(key,x,z)=>({key,...point(x,z),in:[],out:[]}),center=node('c',0,0);
  const nodes=[center],edges=[],roads=[],walks=[],elements=[];
  // Preserve the host's ~2.97 m sidewalk fragments. One long strip hides connector shortcuts.
  for(const [i,[x,z]] of [[0,300],[300,0],[0,-300],[-300,0]].entries()){
    const arm=node('n'+i,x,z),r={a:center,b:arm,id:String(i+102),name:'Road '+i%2,
      width:8,level:0,highway:'residential',tags:{width:'8',sidewalk:'both'}};
    nodes.push(arm);roads.push(r);
    for(const [a,b] of [[center,arm],[arm,center]]){
      const e={a,b,r,level:0,yaw:Math.atan2(b.x-a.x,b.z-a.z),off:1.65};
      a.out.push(e);b.in.push(e);edges.push(e);
    }
    for(const sign of [1,-1]){
      const at=k=>point(k*x/101+sign*4.8*z/300,k*z/101-sign*4.8*x/300);
      for(let k=2;k<29;k++)walks.push({a:at(k),b:at(k+1),width:1.6});
    }
  }
  const origin={lat:23,lon:120};
  function rawNode(id,x,z,tags={}){
    const q=point(x,z);
    elements.push({type:'node',id,tags,lat:origin.lat+q.z/111195,
      lon:origin.lon+q.x/(111320*Math.cos(origin.lat*Math.PI/180))});
  }
  rawNode(1,0,0,{highway:'traffic_signals'});
  rawNode(902,x,z,noNode?{}:{highway:'crossing',crossing:'marked',...(dedicated?{pedestrian_signals:'yes'}:{})});
  if(way){
    rawNode(901,-4.8,z);rawNode(903,4.8,z);
    elements.push({type:'way',id:904,nodes:way,tags:{highway:'footway',footway:'crossing',crossing:'marked'}});
  }
  const scene={origin,roads,walks,buildings:[]},graph={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
  const raw={elements},j=C.snapshot(scene,graph,center,50,{raw});
  D.infer(scene,graph,j,raw);j.roadGroups=D.roads(j);
  return {j,local,theta,z,halfWidth:noNode?.8:1.25};
}
// Independent separating-axis test against the marked part of the 8 m road.
// The road mask excludes 2 cm along both curbs. The projected body can precede its centre.
function touches(a,x,z,yaw,h){
  const s=Math.sin(yaw),c=Math.cos(yaw),l=a.length/2,w=a.width/2,b=3.98;
  return Math.abs(x)<=b+Math.abs(s)*l+Math.abs(c)*w && Math.abs(z)<=h+Math.abs(c)*l+Math.abs(s)*w &&
    Math.abs(x*s+z*c)<=l+b*Math.abs(s)+h*Math.abs(c) && Math.abs(x*c-z*s)<=w+b*Math.abs(c)+h*Math.abs(s);
}
function run(name,seed,pedestrianMode='crossing',signalMode='fixed'){
  const angle=Number(env.ANGLE||0),dedicated=env.DEDICATED==='1',peds=Number(env.PEDS||6),cars=Number(env.CARS||1);
  const seconds=Number(env.SIM_SECONDS||(pedestrianMode==='full'?360:240));
  const {j,local,theta,z,halfWidth}=fixture(name,angle,dedicated);
  const sim=S.create(j,{seed,pedestrianMode,signalMode,hour:7.5,day:'weekday',scenario:'auto'});
  const zero=()=>Array(97).fill(0),links=S.crossingLinks(j);
  assert(links.length,'no crossing geometry');
  let n=0;
  for(const e of j.pedestrianEntries){
    e.profiles={'weekday:pedestrian':zero()};
    if(local(e).z<40)continue;
    assert(sim.pedestrianRoutes.get(e.id)?.length,'missing route '+e.id);
    assert(sim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:10,count:peds}));n++;
  }
  assert.equal(n,2);assert.equal(j.entryPoints.length,4);
  for(const e of j.entryPoints){
    e.profiles={'weekday:vehicle':zero(),'weekday:bicycle':zero()};
    e.od={'weekday:vehicle':Object.fromEntries(j.exitPoints.map(d=>[d.id,Number(e.x*d.x+e.z*d.z < -100)]))};
    if(cars)assert(sim.scheduleEvent({entryId:e.id,metric:'vehicle',start:46,duration:1,count:cars}));
  }
  const people=new Map(),failures=[];
  let greenTicks=0,redTicks=0;
  for(let k=1;k<=Math.round(seconds/S.DT);k++){
    sim.step(1,false);
    const colors=links.map(l=>sim.pedestrianSignal(l)),red=colors.includes('red');
    if(red)redTicks++;else if(colors.includes('green'))greenTicks++;
    for(const a of sim.agents){
      if(a.metric!=='pedestrian')continue;
      const q=local(a.pose),yaw=a.pose.yaw-theta,x=q.x,dz=q.z-z;
      if(!people.has(a.id))people.set(a.id,{id:a.id,type:a.type,entry:a.entryId,dir:-Math.sign(x),
        bodyStops:0,centerStops:0,reverse:0,run:0,max:0});
      const r=people.get(a.id),body=touches(a,x,dz,yaw,halfWidth),center=Math.abs(x)<3.98&&Math.abs(dz)<=halfWidth;
      if(body&&!r.body){r.body=k;r.redStart=red;r.yaw=+yaw.toFixed(3)}
      if(center&&!r.center){r.center=k;r.centerOnRed=red}
      if(body&&red)r.onRed=true;
      if(r.body&&!body&&x*r.dir>3.98&&!r.exit)r.exit=k;
      if(center&&r.prev&&(x-r.prev.x)*r.dir<-.001)r.reverse++;
      if(body&&(a.speed<.2||r.prev&&Math.hypot(x-r.prev.x,q.z-r.prev.z)<.0001)){
        r.bodyStops++;if(center)r.centerStops++;r.max=Math.max(r.max,++r.run);
        r.firstStop??={tick:k,x:+x.toFixed(3),z:+q.z.toFixed(3),red,reason:a.blockReason,blocker:a.blockerId};
      }else r.run=0;
      r.prev=q;
    }
  }
  const list=[...people.values()],st=sim.stats(),ev=sim.evaluation();
  const number=key=>list.filter(r=>r[key]).length,sum=key=>list.reduce((n,r)=>n+r[key],0);
  const row={name,seed,pedestrianMode,signalMode,seconds,angle,dedicated,links:links.map(l=>l.id),
    greenTicks,redTicks,seen:list.length,body:number('body'),center:number('center'),cleared:number('exit'),
    onRed:number('onRed'),redStarts:number('redStart'),centerOnRed:number('centerOnRed'),
    bodyStops:sum('bodyStops'),centerStops:sum('centerStops'),maxStopTicks:Math.max(0,...list.map(r=>r.max)),
    backwards:sum('reverse'),completed:[ev.pedestrian.completed,ev.vehicle.completed],
    arrivals:[ev.pedestrian.arrivals,ev.vehicle.arrivals],incidents:ev.incidents,unfinished:ev.unfinished,rejected:ev.rejected};
  assert.equal(st.requested,st.spawned+st.queued+st.unroutable);
  assert.equal(st.spawned,st.active+st.done);
  assert.deepEqual(row.arrivals,[2*peds,4*cars]);
  for(const key of ['seen','body','center','cleared'])if(row[key]!==2*peds)failures.push(key);
  for(const key of ['bodyStops','redStarts','backwards','incidents','unfinished','rejected'])if(row[key])failures.push(key);
  if(!greenTicks||!redTicks)failures.push('signals');
  if(row.completed.some((v,i)=>v!==row.arrivals[i]))failures.push('completed');
  if(env.TRACE==='1')row.walkers=list.map(({prev,run,...r})=>r);
  return {...row,failures};
}
module.exports={fixture,run,touches};
if(require.main===module)for(const seed of (argv[1]||'417,732').split(',').map(Number))
for(const name of (argv[2]||defaults).split(','))
for(const mode of (argv[3]||'crossing').split(','))
for(const signal of (argv[4]||'fixed').split(',')){
  const r=run(name,seed,mode,signal);
  console.log(JSON.stringify(r));
  if(r.failures.length&&env.REPORT_ONLY!=='1')process.exitCode=1;
}
