'use strict';
// From the project root: node tests/multi-crossing-09337.cjs . 417,732 15,11,18
// Options SIDE=32 (one-way branch and SG5/6), JOINED=1 (connected corners),
// WIDTH=8, ANGLE=0, PEDS=4, CARS=0, FLOW=30, SIM_SECONDS=630, TRACE=1.
// All units are metres, seconds and counts. No city data or browser needed.
const path=require('node:path'),assert=require('node:assert/strict');
const args=require.main===module?process.argv.slice(2):[],env=process.env;
const root=path.resolve(args[0]||path.join(__dirname,'..'));
const C=require(path.join(root,'junction/core')), S=require(path.join(root,'junction/simulation')),D=require(path.join(root,'junction/demand'));
function fixture(offset,{side=0,width=8,angle=0,entry=2,joined=false}={}){
 const t=angle*Math.PI/180,si=Math.sin(t),co=Math.cos(t);
 const pt=(x,z)=>({x:x*co+z*si,z:z*co-x*si,y:0}),local=p=>({x:p.x*co-p.z*si,z:p.z*co+p.x*si});
 const node=(key,x,z)=>({key,...pt(x,z),in:[],out:[]});
 const center=node('c',0,0),nodes=[center],edges=[],roads=[],walks=[],elements=[],origin={lat:23,lon:120};
 const rawNode=(id,x,z,tags)=>{const q=pt(x,z);elements.push({type:'node',id,tags,lat:origin.lat+q.z/111195,lon:origin.lon+q.x/(111320*Math.cos(origin.lat*Math.PI/180))})};
 const road=(a,b,id,name,oneway=false)=>{
   const r={a,b,id,name,width,level:0,highway:'residential',tags:{width:String(width),sidewalk:'both',...(oneway?{oneway:'yes'}:{})},...(oneway?{oneway:'yes'}:{})};
   roads.push(r);
   for(const [from,to] of (oneway? [[a,b]]:[[a,b],[b,a]])){
    const e={a:from,b:to,r,level:0,yaw:Math.atan2(to.x-from.x,to.z-from.z),off:1.65};
    from.out.push(e);to.in.push(e);edges.push(e);
   }
 };
 rawNode(1,0,0,{highway:'traffic_signals'});
 for(const [i,[x,z]] of [[0,1],[1,0],[0,-1],[-1,0]].entries()){
   const arm=node('n'+i,300*x,300*z),name='Road '+i%2;
   nodes.push(arm);
   if(side&&i===0){
    const other=node('b',0,side),end=node('end',300,side);
    nodes.push(other,end);
    road(center,other,'102',name);road(other,arm,'106',name);road(other,end,'107','Branch',true);
    rawNode(2,0,side,{highway:'traffic_signals'});
   }else road(center,arm,String(i+102),name);
   for(const sign of [1,-1]){
    const h=width/2+.8;
    const at=k=>{const d=joined?h+(k-entry)*300/101:k*300/101;return pt(d*x+sign*h*z,d*z-sign*h*x)};
    for(let k=entry;k<29;k++)walks.push({a:at(k),b:at(k+1),width:1.6});
   }
   const d=Array.isArray(offset)?offset[i]:offset;
   rawNode(901+i,d*x,d*z,{highway:'crossing',crossing:'marked'});
 }
 const scene={origin,roads,walks,buildings:[]},graph={nodes:new Map(nodes.map(n=>[n.key,n])),edges},raw={elements};
 const j=C.snapshot(scene,graph,center,50,{raw}); D.infer(scene,graph,j,raw);j.roadGroups=D.roads(j);
 const zero=()=>Array(97).fill(0);
 for(const e of j.pedestrianEntries)e.profiles={'weekday:pedestrian':zero()};
 for(const e of j.entryPoints){
  e.profiles={'weekday:vehicle':zero(),'weekday:bicycle':zero()};
  e.od={'weekday:vehicle':Object.fromEntries(j.exitPoints.map(d=>[d.id,Number(e.x*d.x+e.z*d.z < -100)]))};
 }
 assert.equal(j.pedestrianEntries.length,8);assert.equal(j.crosswalks.length,4);
 return {j,local};
}
// Independent 2-D separating-axis tests for this flat fixture. Inset only the
// vehicle road by .02 m along each curb to match the existing v6 test mask.
function overlaps(a,b){
 const dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
 if(dx*dx+dz*dz>((a.width+a.length+b.width+b.length)/2)**2)return false;
 for(const q of [a,b])for(const theta of [q.pose.yaw,q.pose.yaw+Math.PI/2]){
  const half=u=>(Math.abs(Math.sin(theta-u.pose.yaw))*u.width+Math.abs(Math.cos(theta-u.pose.yaw))*u.length)/2;
  if(Math.abs(Math.sin(theta)*dx+Math.cos(theta)*dz)>=half(a)+half(b)-1e-6)return false;
 }
 return true;
}
function run(offset=15,seed=417,options={}){
 const {peds=4,cars=0,seconds=630,duration=30,width=8,angle=0,side=0,joined=false,signalMode='fixed',trace=false}=options;
 const {j}=fixture(offset,{side,width,angle,joined}),links=S.crossingLinks(j);
 assert.equal(links.length,4);assert.equal(j.signalGroups.length,side?6:4);
 const sim=S.create(j,{seed,pedestrianMode:'crossing',signalMode});
 const people=new Map(),contacts=new Set(),reasons={},maxAlong={},maxStripe={},crossed={},controllers={},greenTicks={};
 const marks=new Map(links.map(l=>{
  const pose={x:(l.a.x+l.b.x)/2,z:(l.a.z+l.b.z)/2,yaw:Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)};
  controllers[l.id]=sim.pedestrianStatus(l).nodeIds;greenTicks[l.id]=crossed[l.id]=0;
  return [l.id,{pose,length:width-.04,width:2.5}];
 }));
 for(const [entries,metric,count] of [[j.pedestrianEntries,'pedestrian',peds],[j.entryPoints,'vehicle',cars]]){
  for(const e of entries){
   if(metric==='pedestrian')assert(sim.pedestrianRoutes.get(e.id)?.length,'No crossing from '+e.id);
   if(count)assert(sim.scheduleEvent({entryId:e.id,metric,start:0,duration,count}));
  }
 }
 const rounded=x=>+x.toFixed(3),time=k=>rounded(S.DT*k);
 let roadStopTicks=0,maxRoadStop=0,maxStop=0,worst=null,greenWait=0,missingLeader=0;
 let redStarts=0,wrongRoad=0;
 for(let k=1;k<=Math.round(seconds/S.DT);k++){
  sim.step(1,false);
  const colors=new Map(links.map(l=>[l.id,sim.pedestrianSignal(l)]));
  for(const [id,color] of colors)if(color==='green')greenTicks[id]++;
  for(const a of sim.agents){
   if(a.metric!=='pedestrian')continue;
   const id=a.route.crossingId,mark=marks.get(id),w=a.route.passages?.[0],color=colors.get(id);
   assert(mark,'No intended crossing for pedestrian '+a.id);
   if(!people.has(a.id))people.set(a.id,{stop:0,roadStop:0});
   const r=people.get(a.id),body=overlaps(a,mark);
   if(r.prev)assert(Math.hypot(a.pose.x-r.prev.x,a.pose.z-r.prev.z)<.4,'Unphysical step');
   r.prev={...a.pose};
   if(body&&!r.entered){
    r.entered=true;crossed[id]++;
    if(color==='red')redStarts++;
   }
   if(r.entered&&!body){
    const start=a.route.path.points[0],q=mark.pose;
    const along=p=>(p.x-q.x)*Math.sin(q.yaw)+(p.z-q.z)*Math.cos(q.yaw);
    if(along(start)*along(a.pose)<0)r.cleared=true;
   }
   for(const [other,m] of marks)if(id!==other&&overlaps(a,m))wrongRoad++;
   for(const b of sim.agents){
    if(a===b||b.metric==='pedestrian'&&b.id<a.id)continue;
    if(overlaps(a,b))contacts.add(a.id+'-'+b.id);
   }
   if(a.speed<.2&&!a.fallen){
    const reason=a.blockReason||'unclassified',q=mark.pose,dx=a.pose.x-q.x,dz=a.pose.z-q.z;
    const lateral=Math.max(0,Math.abs(dx*Math.cos(q.yaw)-dz*Math.sin(q.yaw))-mark.width/2);
    const end=Math.max(0,Math.abs(dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw))-width/2);
    const distance=rounded(Math.hypot(lateral,end));
    reasons[reason]=(reasons[reason]||0)+1;
    if(!r.entered){
     if(w)maxAlong[reason]=Math.max(maxAlong[reason]||0,rounded(w.start-a.progress));
     maxStripe[reason]=Math.max(maxStripe[reason]||0,distance);
     if(color==='green'&&reason==='行人號誌等待')greenWait++;
     if(reason==='行人排隊'&&a.blockerId==null)missingLeader++;
    }
    if(!r.stop){
     r.first={time:time(k),id:a.id,entry:a.entryId,crossing:id,type:a.type,reason,blocker:a.blockerId,
      x:rounded(a.pose.x),z:rounded(a.pose.z),distance,color};
     if(trace)console.error('STOP',JSON.stringify(r.first));
    }
    if(++r.stop>maxStop){maxStop=r.stop;worst=r.first}
    if(body){roadStopTicks++;maxRoadStop=Math.max(maxRoadStop,++r.roadStop)}
   }else r.stop=0;
   if(!body||a.speed>=.2)r.roadStop=0;
  }
  if(k%100===0){
   const st=sim.stats();
   assert.equal(st.requested,st.done+st.queued+st.active+st.unroutable,'demand conservation');
  }
 }
 const ev=sim.evaluation(),st=sim.stats(),rows=[...people.values()];
 const arrivals=[ev.pedestrian.arrivals,ev.vehicle.arrivals],completed=[ev.pedestrian.completed,ev.vehicle.completed];
 assert.deepEqual(arrivals,[8*peds,j.entryPoints.length*cars]);
 assert.equal(st.requested,st.done+st.queued+st.active+st.unroutable);
 assert.equal(st.done,completed[0]+completed[1]);
 const cleared=rows.filter(x=>x.cleared).length;
 const row={seed,offset,side,joined,width,angle,peds,cars,duration,seconds,signalMode,
  controllers,greenTicks,crossed,seen:people.size,cleared,arrivals,completed,rejected:ev.rejected,
  unfinished:ev.unfinished,incidents:ev.incidents,overlaps:contacts.size,redStarts,wrongRoad,
  roadStopTicks,maxRoadStop:time(maxRoadStop),maxStop:time(maxStop),worst,
  reasons,maxAlong,maxStripe,greenWait,missingLeader};
 const failures=[];
 for(const key of ['redStarts','wrongRoad','unfinished','rejected','incidents','overlaps'])if(row[key])failures.push(key);
 if(completed.some((v,i)=>v!==arrivals[i]))failures.push('completed');
 if(cleared!==arrivals[0])failures.push('cleared');
 if(row.maxRoadStop>2)failures.push('road stop');
 if(Object.values(greenTicks).some(n=>!n))failures.push('signal');
 return {...row,failures};
}
module.exports={fixture,run};
if(require.main===module)for(const seed of (args[1]||'417').split(',').map(Number))
for(const d of (args[2]||'15').split(',').map(Number)){
 const r=run(d,seed,{peds:+(env.PEDS||4),cars:+(env.CARS||0),side:+(env.SIDE||0),
  angle:+(env.ANGLE||0),joined:env.JOINED==='1',seconds:+(env.SIM_SECONDS||630),
  width:+(env.WIDTH||8),duration:+(env.FLOW||30),trace:env.TRACE==='1',signalMode:env.MODE||'fixed'});
 console.log(JSON.stringify(r));
 if(r.failures.length&&env.REPORT_ONLY!=='1')process.exitCode=1;
}
