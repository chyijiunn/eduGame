'use strict';
// Usage: node tests/crossing-09335.cjs <project-root> [seeds] [modes] [signal modes] [crossing width]
// e.g. node tests/crossing-09335.cjs . 417,732 crossing,full fixed 3
// BENT=1 builds actual sidewalk connectors from a synthetic OSM crossing node.
// PEDS and CARS are counts per entry over FLOW seconds. DRAIN adds clearing time.
// DEDICATED=1 uses pedestrian_signals=yes, TRACE=1 prints blocking transitions.
// Direction array is [west to east, east to west], completion arrays are [walkers, vehicles].
// Causes are 0.1 s ticks. Counts of stalls and proximity pairs are distinct IDs.
// The road margin is 2 cm inside the nominal edge per pedestrian-area.js.
// Absolute x isolates the north arm and is valid only for this fixture.
const path=require('node:path'), assert=require('node:assert/strict');
const root=require.main===module&&process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const C=require(path.join(root,'junction/core')), S=require(path.join(root,'junction/simulation'));

const zero=()=>Array(97).fill(0);
const p=(x,z)=>({x,z,y:0});
function fixture(width,bent=!!process.env.BENT){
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
  if(bent){
    scene.walks=[-4.8,4.8].map(x=>({a:p(x,9),b:p(x,100),width:1.6}));
    elements.push({type:'node',id:902,lat:23+15/111195,lon:120,tags:{highway:'crossing',crossing:'marked',pedestrian_signals:process.env.DEDICATED?'yes':'no'}});
  }
  const j=C.snapshot(scene,graph,c,bent?50:100,{raw:{elements}});
  for(const e of j.entryPoints)e.profiles={'weekday:vehicle':zero(),'weekday:bicycle':zero()};
  if(bent){
    for(const e of j.pedestrianEntries)e.profiles={'weekday:pedestrian':zero()};
    assert.equal(j.pedestrianEntries.length,2);
    j.pedestrianLinks.find(l=>l.isCrossing).width=width;
    j.crosswalks[0].markingWidth=width;
    return j;
  }
  j.pedestrianLinks=[{id:'left',a:p(-15,15),b:p(-4,15),width:3},{id:'cw',a:p(-4,15),b:p(4,15),width,isCrossing:true,tags:process.env.DEDICATED?{pedestrian_signals:'yes'}:{}},{id:'right',a:p(4,15),b:p(15,15),width:3}];
  j.pedestrianEntries=['left','right'].map((linkId,i)=>({id:'ped'+i,linkId,end:i?'b':'a',...p(i?15:-15,15),profiles:{'weekday:pedestrian':zero()}}));
  j.pedestrianExits=j.pedestrianEntries.map(({id,linkId,end,x,z})=>({id:'exit'+id,linkId,end,...p(x,z)}));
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
  const bent=options.bent??!!process.env.BENT;
  const j=fixture(width,bent), cw=j.pedestrianLinks.find(l=>l.isCrossing);
  const s=S.create(j,{seed,pedestrianMode,signalMode,pedMix:{adult:55,child:12,elder:18,wheelchair:15}});
  const duration=+(options.duration||process.env.FLOW||120),drain=+(options.drain||process.env.DRAIN||120);
  for(const [entries,metric,count] of [[j.entryPoints,'vehicle',options.cars??+(process.env.CARS||6)],[j.pedestrianEntries,'pedestrian',options.peds??+(process.env.PEDS||12)]]){
    if(!count)continue;
    for(const e of entries)assert(s.scheduleEvent({entryId:e.id,metric,start:0,duration,count}));
  }
  for(const e of j.pedestrianEntries)assert(s.pedestrianRoutes.get(e.id)?.some(r=>r.exitId!=='exit'+e.id&&r.crossings===1));
  const seen=new Map,entered=new Set,cleared=new Set,stalls=new Set,midStalls=new Set,contacts=new Set,close=new Set,walkerContacts=new Set;
  const causes={},curbCauses={},counts={},direction=[0,0];
  let redEntries=0,pedClearanceTicks=0,maxClearanceTicks=0,clearanceRun=0,roadTicks=0,midTicks=0,maxStop=0,curbTicks=0,vehicleWaitTicks=0,oppositeTicks=0,stoppedWithRed=0,redClear=0,midStatus=null;
  const n=Math.round((duration+drain)/S.DT);
  for(let k=1;k<=n;k++){
    s.step(1,false);
    const agents=s.agents;
    const signal=s.pedestrianSignal(cw.id);
    if(s.stats().signals.some(q=>q.allRed&&q.reason==='等待行人清空')){
      pedClearanceTicks++;maxClearanceTicks=Math.max(maxClearanceTicks,++clearanceRun);
    }else clearanceRun=0;
    for(const a of agents){
      if(a.metric!=='pedestrian'){
        if(a.speed<.2 && /行人穿越|行人避碰/.test(a.blockReason))vehicleWaitTicks++;
        continue;
      }
      const idx=a.route.path.points[0].x<0?0:1;
      const x=a.pose.x*(idx?-1:1),r=extent(a,Math.PI/2);
      const road=Math.abs(x)<3.98+r,mid=Math.abs(x)<3.98;
      if(!seen.has(a.id)){
        counts[a.type]=(counts[a.type]||0)+1;
        seen.set(a.id,{x,stop:0});
      }
      const t=seen.get(a.id);
      if(road&&!entered.has(a.id)){
        entered.add(a.id);
        if(signal==='red'){
          redEntries++;
          if(process.env.TRACE)console.error('RED',k/10,a.id,a.type,a.entryId,a.pose,'startX',t.x,'radius',r,'progress',a.progress,'block',a.blockReason);
        }
      }
      if(!road&&x>0&&!cleared.has(a.id)&&entered.has(a.id)){
        direction[idx]++;cleared.add(a.id);if(signal==='red')redClear++;
      }
      if(road&&x<t.x-.01)oppositeTicks++;
      if(a.speed<.2&&!a.fallen){
        const reasons=road?causes:curbCauses,reason=a.blockReason||'unclassified';
        reasons[reason]=(reasons[reason]||0)+1;
        if(road){
          if(process.env.TRACE && !t.stop){
            let b=agents.find(b=>b.id===a.blockerId);
            console.error(k/10,a.id,a.type,x.toFixed(2),a.pose.z.toFixed(2),signal,reason,b?.id,b?.type,b?.entryId,b?.pose.x,b?.pose.z,b?.blockReason);
          }
          stalls.add(a.id);roadTicks++;t.stop++;
          maxStop=Math.max(maxStop,t.stop);if(signal==='red')stoppedWithRed++;
          if(mid){midTicks++;midStalls.add(a.id)}
        }else curbTicks++;
      }
      if(!road || a.speed>=.2 || a.fallen)t.stop=0;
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
  let e=s.evaluation();
  if(process.env.TRACE)for(const a of s.agents)console.error('remaining',a.id,a.type,a.entryId,a.pose,a.blockReason,a.blockerId);
  return {seed,bent,pedestrianMode,signalMode,width,duration,drain,counts,entered:entered.size,cleared:cleared.size,direction,redClear,redEntries,pedClearanceSeconds:pedClearanceTicks/10,maxClearance:maxClearanceTicks/10,roadStalls:stalls.size,roadSeconds:roadTicks/10,maxStop:maxStop/10,midStalls:midStalls.size,midSeconds:midTicks/10,stoppedWithRed:stoppedWithRed/10,oppositeTicks,causes,curbSeconds:curbTicks/10,curbCauses,vehicleWaitSeconds:vehicleWaitTicks/10,incidents:e.incidents,pvOverlaps:contacts.size,ppOverlaps:walkerContacts.size,movingVehicleClosePairs:close.size,completedAtEndOfDemand:midStatus,completed:[e.pedestrian.completed,e.vehicle.completed],arrivals:[e.pedestrian.arrivals,e.vehicle.arrivals],rejected:e.rejected,unfinished:e.unfinished};
}
module.exports={run,fixture,extent};
if(require.main===module)for(const seed of (process.argv[3]||'417,732').split(',').map(Number))
for(const mode of (process.argv[4]||'crossing,full').split(','))
for(const signal of (process.argv[5]||'fixed').split(','))
console.log(JSON.stringify(run(seed,mode,signal,+(process.argv[6]||3))));
