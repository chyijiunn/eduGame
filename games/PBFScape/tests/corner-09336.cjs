'use strict';
// node tests/corner-09336.cjs <project-root> [seeds] [modes] [signal modes] [width]
// Four sidewalk entrances share one synthetic OSM zebra crossing on the north arm.
// PEDS and CARS set demand per entry over FLOW seconds, followed by DRAIN seconds.
// Example: PEDS=6 CARS=0 FLOW=30 DRAIN=600 node tests/corner-09336.cjs . 417 crossing fixed 3
// TRACE=1 prints each stop and its blocker chain. STRICT=1 requires full clearance,
// no red entries, no incidents or overlaps, and no road stop longer than MAX_STOP.
// Counts refer to distinct people, stop durations to person-seconds, maxStop to
// one continuous stop. The 0.2 m/s stop threshold agrees with evaluation().
// A person occupies the road if their rotated footprint reaches 2 cm inside
// its edge at this crossing. Paint counts include gaps inside the zebra
// marking envelope. In full mode, sidewalk users may brush the north arm
// outside that envelope. Count these separately from crossing entries.
// Direction is [west to east,east to west], demand arrays are [people,vehicles].
const path=require('node:path'), assert=require('node:assert/strict');
const root=require.main===module&&process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const C=require(path.join(root,'junction/core')), S=require(path.join(root,'junction/simulation'));

const zero=()=>Array(97).fill(0);
const p=(x,z)=>({x,z,y:0});
function fixture(width){
  const node=(key,x,z)=>({key,...p(x,z),in:[],out:[]});
  const c=node('c',0,0),nodes=[c],roads=[],edges=[];
  for(const [i,[x,z]] of [[0,200],[200,0],[0,-200],[-200,0]].entries()){
    const b=node('n'+i,x,z);nodes.push(b);
    const r={id:b.key,a:c,b,width:8,highway:'residential',tags:{},level:0};roads.push(r);
    for(const [from,to] of [[c,b],[b,c]]){
      const e={a:from,b:to,r,level:0,yaw:Math.atan2(to.x-from.x,to.z-from.z),off:2};
      from.out.push(e);to.in.push(e);edges.push(e);
    }
  }
  const scene={name:'test',origin:{lat:23,lon:120},roads,walks:[],buildings:[]};
  const graph={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
  const elements=[{type:'node',id:1,lat:23,lon:120,tags:{highway:'traffic_signals'}}];
  scene.walks=[-4.8,4.8].flatMap(x=>[
    {a:p(x,9),b:p(x,100),width:1.6},
    {a:p(x,9),b:p(Math.sign(x)*100,9),width:1.6}
  ]);
  elements.push({type:'node',id:902,lat:23+15/111195,lon:120,tags:{
    highway:'crossing',crossing:'marked',pedestrian_signals:process.env.DEDICATED?'yes':'no'
  }});
  const j=C.snapshot(scene,graph,c,50,{raw:{elements}});
  for(const e of j.entryPoints)e.profiles={'weekday:vehicle':zero(),'weekday:bicycle':zero()};
  for(const e of j.pedestrianEntries)e.profiles={'weekday:pedestrian':zero()};
  assert.equal(j.pedestrianEntries.length,4);
  assert.equal(j.crosswalks.length,1);
  assert.equal(j.crosswalks[0].connected,true);
  j.pedestrianLinks.find(l=>l.isCrossing).width=width;
  j.crosswalks[0].markingWidth=width;
  return j;
}
// Largest separating-axis gap between two planar boxes. A negative gap is overlap.
// A small positive gap is a proximity indicator, not a collision or time-to-impact.
function extent(a,yaw){const d=yaw-a.pose.yaw;return (Math.abs(Math.cos(d))*a.length+Math.abs(Math.sin(d))*a.width)/2}
function gap(a,b){
  const dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
  if(dx*dx+dz*dz>100)return Infinity;
  let largest=-Infinity;
  for(const v of [a.pose.yaw,b.pose.yaw])for(const theta of [v,v+Math.PI/2]){
    const delta=Math.abs(Math.sin(theta)*dx+Math.cos(theta)*dz)-extent(a,theta)-extent(b,theta);
    if(delta>=.25)return delta;
    largest=Math.max(largest,delta);
  }
  return largest;
}
function run(seed,pedestrianMode,signalMode,width,options={}){
  const j=fixture(width), cw=j.pedestrianLinks.find(l=>l.isCrossing);
  const [left,right]=j.crosswalks[0].geometry;
  assert(Math.abs(left.z-right.z)<.001 && Math.abs(left.x+4)<.001 && Math.abs(right.x-4)<.001);
  const marking={pose:{x:0,z:left.z,yaw:0},length:j.crosswalks[0].markingWidth,width:8};
  const s=S.create(j,{seed,pedestrianMode,signalMode,pedMix:{adult:55,child:12,elder:18,wheelchair:15}});
  const duration=options.duration??+(process.env.FLOW||30),drain=options.drain??+(process.env.DRAIN||600);
  const expected=[];
  for(const [entries,metric,count] of [[j.entryPoints,'vehicle',options.cars??+(process.env.CARS||0)],[j.pedestrianEntries,'pedestrian',options.peds??+(process.env.PEDS||6)]]){
    expected.unshift(entries.length*count);
    if(!count)continue;
    for(const e of entries)assert(s.scheduleEvent({entryId:e.id,metric,start:0,duration,count}));
  }
  for(const e of j.pedestrianEntries)assert(s.pedestrianRoutes.get(e.id)?.some(r=>r.crossings===1));
  function blockerChain(a,agents){
    const chain=[],visited=new Set;
    while(a && !visited.has(a.id)){
      visited.add(a.id);
      chain.push({id:a.id,type:a.type,entry:a.entryId,exit:a.route.exitId,
        x:+a.pose.x.toFixed(3),z:+a.pose.z.toFixed(3),speed:+a.speed.toFixed(3),
        reason:a.blockReason||(a.speed<.2?'低速':null),blocker:a.blockerId??null});
      a=agents.find(b=>b.id===a.blockerId);
    }
    return chain;
  }
  const seen=new Map,entered=new Set,cleared=new Set,stalls=new Set,midStalls=new Set,contacts=new Set,close=new Set,walkerContacts=new Set;
  const paintedStalls=new Set,offMarkingTouches=new Set;
  const causes={},curbCauses={},counts={},direction=[0,0],byEntry={};
  let paintedTicks=0,maxPaint=0,worst=null;
  const seconds=ticks=>+(ticks*S.DT).toFixed(3);
  let redEntries=0,pedClearanceTicks=0,maxClearanceTicks=0,clearanceRun=0,roadTicks=0,midTicks=0,maxStop=0,curbTicks=0,vehicleWaitTicks=0,oppositeTicks=0,stoppedWithRed=0,redClear=0,midStatus=null;
  const n=Math.round((duration+drain)/S.DT);
  for(let k=1;k<=n;k++){
    s.step(1,false);
    const agents=s.agents;
    const signal=s.pedestrianSignal(cw.id);
    const stats=s.stats();
    assert.equal(stats.requested,stats.done+stats.active+stats.queued+stats.unroutable,'conservation');
    if(stats.signals.some(q=>q.allRed&&q.reason==='等待行人清空')){
      pedClearanceTicks++;maxClearanceTicks=Math.max(maxClearanceTicks,++clearanceRun);
    }else clearanceRun=0;
    for(const a of agents){
      if(a.metric!=='pedestrian'){
        if(a.speed<.2 && /行人穿越|行人避碰/.test(a.blockReason))vehicleWaitTicks++;
        continue;
      }
      const idx=a.route.path.points[0].x<0?0:1;
      const x=a.pose.x*(idx?-1:1),r=extent(a,Math.PI/2);
      const painted=gap(a,marking)<-1e-5;
      const northArm=Math.abs(x)<3.98+r;
      const road=painted&&northArm,mid=painted&&Math.abs(x)<3.98;
      if(northArm&&!painted)offMarkingTouches.add(a.id);
      const row=byEntry[a.entryId]??={seen:0,entered:0,cleared:0};
      if(!seen.has(a.id)){
        counts[a.type]=(counts[a.type]||0)+1;
        row.seen++;seen.set(a.id,{x,z:a.pose.z,stop:0,paint:0});
      }
      const t=seen.get(a.id);
      assert(Math.hypot(x-t.x,a.pose.z-t.z)<.4,'unphysical walking step');
      t.z=a.pose.z;
      if(road&&!entered.has(a.id)){
        row.entered++;entered.add(a.id);
        if(signal==='red'){
          redEntries++;
          if(process.env.TRACE)console.error('RED',k/10,a.id,a.type,a.entryId,a.pose,'startX',t.x,'radius',r,'progress',a.progress,'block',a.blockReason);
        }
      }
      if(!road&&x>0&&!cleared.has(a.id)&&entered.has(a.id)){
        row.cleared++;direction[idx]++;cleared.add(a.id);if(signal==='red')redClear++;
      }
      if(road&&x<t.x-.01)oppositeTicks++;
      if(a.speed<.2&&!a.fallen){
        const reasons=road?causes:curbCauses,reason=a.blockReason||'unclassified';
        reasons[reason]=(reasons[reason]||0)+1;
        if(painted){paintedStalls.add(a.id);paintedTicks++;maxPaint=Math.max(maxPaint,++t.paint)}
        if(road){
          if(!t.stop){
            t.first={time:seconds(k),signal,painted,chain:blockerChain(a,agents)};
            if(process.env.TRACE)console.error('STOP',JSON.stringify(t.first));
          }
          if(t.stop+1>maxStop)worst=t.first;
          stalls.add(a.id);roadTicks++;t.stop++;
          maxStop=Math.max(maxStop,t.stop);if(signal==='red')stoppedWithRed++;
          if(mid){midTicks++;midStalls.add(a.id)}
        }else curbTicks++;
      }
      if(!road || a.speed>=.2 || a.fallen)t.stop=0;
      if(!painted || a.speed>=.2 || a.fallen)t.paint=0;
      t.x=x;
      for(const b of agents){
        if(a===b||a.fallen||b.fallen)continue;
        const ped=b.metric==='pedestrian';
        if(ped && a.id>b.id)continue;
        const d=gap(a,b);
        if(d<-.00001)(ped?walkerContacts:contacts).add(a.id+'-'+b.id);
        else if(!ped&&b.speed>1.5&&d<.25)close.add(a.id+'-'+b.id);
      }
    }
    if(k===Math.round(duration/S.DT)){
      const e=s.evaluation();
      midStatus=[e.pedestrian.completed,e.vehicle.completed];
    }
  }
  const e=s.evaluation(),stats=s.stats();
  if(process.env.TRACE)for(const a of s.agents)console.error('REMAINING',JSON.stringify(blockerChain(a,s.agents)));
  const arrivals=[e.pedestrian.arrivals,e.vehicle.arrivals];
  assert.deepEqual(arrivals,expected,'demand was not fully released');
  const completed=[e.pedestrian.completed,e.vehicle.completed];
  assert.equal(stats.done,completed[0]+completed[1]);
  assert.equal(stats.requested,arrivals[0]+arrivals[1]);
  assert.equal(stats.unroutable,e.rejected);
  return {seed,pedestrianMode,signalMode,width,duration,drain,counts,byEntry,
    entered:entered.size,cleared:cleared.size,direction,redClear,redEntries,offMarkingTouches:offMarkingTouches.size,
    pedClearanceSeconds:seconds(pedClearanceTicks),maxClearance:seconds(maxClearanceTicks),
    roadStalls:stalls.size,roadSeconds:seconds(roadTicks),maxStop:seconds(maxStop),
    midStalls:midStalls.size,midSeconds:seconds(midTicks),
    paintedStalls:paintedStalls.size,paintedSeconds:seconds(paintedTicks),maxPaint:seconds(maxPaint),
    stoppedWithRed:seconds(stoppedWithRed),oppositeTicks,causes,worst,
    curbSeconds:seconds(curbTicks),curbCauses,vehicleWaitSeconds:seconds(vehicleWaitTicks),
    incidents:e.incidents,pvOverlaps:contacts.size,ppOverlaps:walkerContacts.size,
    movingVehicleClosePairs:close.size,completedAtEndOfDemand:midStatus,
    completed,arrivals,active:stats.active,queued:stats.queued,rejected:e.rejected,unfinished:e.unfinished};
}
module.exports={run,fixture,extent};
if(require.main===module)for(const seed of (process.argv[3]||'417').split(',').map(Number))
for(const mode of (process.argv[4]||'crossing').split(','))
for(const signal of (process.argv[5]||'fixed').split(',')){
  const result=run(seed,mode,signal,+(process.argv[6]||3));
  console.log(JSON.stringify(result));
  if(process.env.STRICT==='1'){
    for(const k of ['redEntries','oppositeTicks','incidents','pvOverlaps','ppOverlaps','rejected','unfinished'])
      assert.equal(result[k],0,k);
    assert.deepEqual(result.completed,result.arrivals,'completed trips');
    assert.equal(result.cleared,result.entered,'clearance');
    if(mode==='crossing')assert.equal(result.offMarkingTouches,0,'left crossing');
    if(mode==='crossing')assert.equal(result.cleared,result.arrivals[0],'all walkers crossed');
    const limit=+(process.env.MAX_STOP||2);
    assert(result.maxStop<=limit && result.maxPaint<=limit,'prolonged road stop');
  }
}
