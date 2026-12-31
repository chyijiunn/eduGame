/* PBFScape Junction Preview — independent scene extraction, SI units. */
(function(root){'use strict';
const Driving=root.PBFDriving||(typeof require==='function'?require('./driving.js'):null);
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function candidates(graph,car,range=180){if(!graph?.nodes||!finite(car))return [];return [...graph.nodes.values()].filter(n=>finite(n)&&Math.abs((n.y??0)-(car.deck??n.y??0))<2&&dist(n,car)<=range).map(n=>{const arms=new Map;for(const e of [...n.in,...n.out]){const p=e.a===n?e.b:e.a;if(p===n)continue;arms.set(p.key,p)}return {id:n.key,x:n.x,z:n.z,y:n.y??0,arms:arms.size,distance:dist(n,car)}}).filter(n=>n.arms>=3).sort((a,b)=>a.distance-b.distance||String(a.id).localeCompare(String(b.id))).slice(0,40)}
function clip(a,b,c,r){let lo=0,hi=1;const dx=b.x-a.x,dz=b.z-a.z;for(const [p,q] of [[-dx,a.x-c.x+r],[dx,c.x+r-a.x],[-dz,a.z-c.z+r],[dz,c.z+r-a.z]]){if(Math.abs(p)<1e-10){if(q<0)return null;continue}let t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null}return [lo,hi]}
const inside=(p,c,r)=>Math.abs(p.x-c.x)<=r+1e-6&&Math.abs(p.z-c.z)<=r+1e-6;
// A reversible, local engineering scenario. The host road graph, source
// widths and OSM tags remain untouched. Never infer an extra lane from
// an explicit one-way, private, lane-specific or segregated approach.
const denied=value=>['no','private','use_sidepath','agricultural','forestry','delivery','customers','destination'].includes(String(value??'').toLowerCase());
function widenForExperiment(scene,graph,c,r,opts){
 const changes=new Map,groups=new Map;
 for(const e of graph?.edges||[]){
  if(!e.r||!finite(e.r.a)||!finite(e.r.b)||!clip(e.a,e.b,c,r))continue;
  const bit=dist(e.a,e.r.a)<.5?1:2;
  groups.set(e.r,(groups.get(e.r)||0)|bit);
 }
 for(const [road,directions] of groups){
  const t=road.tags||{},width=Number(road.width||6),laneTotal=t.lanes??road.lanes;
  if(directions!==3||!(width>=5&&width<13.2)||Number(road.level)||road.junction||t.junction||
     (Driving&&(!Driving.allowed(road,true)||!Driving.allowed(road,false)||Driving.side(scene,road,opts.drivingSide)!=='right')))continue;
  if(!['','residential','primary','secondary','tertiary','unclassified','trunk'].includes(t.highway||road.highway||''))continue;
  // The PBF importer records unspecified directional lane counts as zero.
  if(laneTotal!=null&&Number(laneTotal)!==2||[road.laneForward||null,road.laneBackward||null,t['lanes:forward'],t['lanes:backward']].some(n=>n!=null&&+n!==1))continue;
  if([t.access,t.vehicle,t.motor_vehicle,t.motorcar,t.motorcycle,road.access,road.motorVehicle].some(denied)||
     Object.keys(t).some(k=>/(:lanes(:|$)|^lanes:both_ways|^oneway:|^turn:|^(busway|cycleway|divider|median|motor_vehicle|motorcycle|access|vehicle|motorcar):)/.test(k))||
     [t.busway,t.cycleway,t.divider,t.median].some(v=>v&&v!=='no')||
     t.area==='yes'||t.bridge&&t.bridge!=='no'||t.tunnel&&t.tunnel!=='no')continue;
  changes.set(road,{...road,width:13.2,lanes:4,originalWidth:width,widened:true});
 }
 if(!changes.size)return {scene,graph};
 const roads=(scene.roads||[]).map(r=>changes.get(r)||r);
 const edges=graph.edges.map(e=>changes.has(e.r)?{...e,r:changes.get(e.r),off:3.3}:e);
 // Host-generated sidewalks are short parallel strips at the old curb.
 // Identify them by their actual offset instead of moving mapped paths.
 const index=new Map,cell=24;
 for(const road of changes.values()){
  let [a,b]=[road.a,road.b],len=dist(a,b);
  if(len<.05)continue;
  const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len,h={a,b,dx,dz,len,old:road.originalWidth/2};
  for(let x=Math.floor(Math.max(c.x-r-12,Math.min(a.x,b.x)-12)/cell);x<=Math.floor(Math.min(c.x+r+12,Math.max(a.x,b.x)+12)/cell);x++)
   for(let z=Math.floor(Math.max(c.z-r-12,Math.min(a.z,b.z)-12)/cell);z<=Math.floor(Math.min(c.z+r+12,Math.max(a.z,b.z)+12)/cell);z++){
    const k=x+','+z;if(!index.has(k))index.set(k,[]);index.get(k).push(h);
   }
 }
 const lateral=(h,p)=>(p.x-h.a.x)*h.dz-(p.z-h.a.z)*h.dx;
 const along=(h,p)=>(p.x-h.a.x)*h.dx+(p.z-h.a.z)*h.dz;
 const walks=[];
 for(const w of scene.walks||[]){
  if(!finite(w.a)||!finite(w.b)||w.isCrossing||w.source||!clip(w.a,w.b,c,r+6)){walks.push(w);continue}
  const near=index.get(Math.floor((w.a.x+w.b.x)/(2*cell))+','+Math.floor((w.a.z+w.b.z)/(2*cell)))||[];
  const margin=(Number(w.width)||1.6)/2;
  const h=near.find(q=>Math.abs(Math.abs(lateral(q,w.a))-q.old-margin)<.05&&Math.abs(lateral(q,w.a)-lateral(q,w.b))<.02&&
    [w.a,w.b].every(p=>along(q,p)>=-.05&&along(q,p)<=q.len+.05));
  if(!h){walks.push(w);continue}
  const offset=Math.sign(lateral(h,w.a))*(6.6-h.old);
  const shift=p=>({...p,x:p.x+offset*h.dz,z:p.z-offset*h.dx});
  let a=shift(w.a),b=shift(w.b);
  // Trim protruding strips at intersecting approaches. Adjacent right-angle
  // sidewalks then meet at the same newly calculated corner.
  for(const other of near){
   if(other===h||Math.abs(other.dx*h.dz-other.dz*h.dx)<.025)continue;
   const la=lateral(other,a),lb=lateral(other,b),bound=6.6+margin;
   if(Math.min(Math.abs(la),Math.abs(lb))>=bound-1e-6)continue;
   let first=Math.abs(la)<Math.abs(lb),p=first?a:b;
   if(along(other,p)<-.02||along(other,p)>other.len+.02)continue;
   if(Math.max(Math.abs(la),Math.abs(lb))<=bound+.001){a=b;break}
   const t=(Math.sign(first?lb:la)*bound-la)/(lb-la);
   const end={...p,x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z)};
   if(first)a=end;else b=end;
  }
  if(dist(a,b)>.05)walks.push({...w,a,b});
 }
 return {scene:{...scene,roads,walks},graph:{...graph,edges}};
}
// OSM lane lists are read along the direction of travel, left to right.
// Plain undirected lists are unambiguous only on single-direction roads.
function motorcycleRules(tags,forward,single,count,side){
 const dir=forward?'forward':'backward',flags=[],positive=[];
 for(let n=0;n<count;n++){
  let explicit=null;
  for(const mode of ['motorcycle','motor_vehicle','vehicle','access']){
   const list=tags[mode+':lanes:'+dir]??(single?tags[mode+':lanes']:null);
   const values=list==null?[]:String(list).split('|');
   const lane=values.length===count?values[side==='left'?count-1-n:n]?.trim():null;
   if(mode==='motorcycle')positive.push(['yes','designated','official','permissive'].includes(lane));
   explicit=lane||tags[mode+':'+dir]||tags[mode];
   if(explicit)break;
  }
  flags.push(!denied(explicit));
 }
 const indirect=['yes','two_stage','two_stage_left','indirect'].includes(String(tags['two_stage_turn:motorcycle:'+dir]||tags['two_stage_turn:motorcycle']||tags['motorcycle:two_stage_turn']||''));
 return {flags,positive,indirect:indirect||side==='right'&&count>1&&!flags[0]};
}
function snapshot(s,graph,c,r,opts={}){if(!s||s.empty||!finite(c)||!Number.isFinite(r)||r<20||r>500)throw Error('無有效城市或範圍');
 if(opts.widenRoads===true){const trial=widenForExperiment(s,graph,c,r,opts);s=trial.scene;graph=trial.graph}
 const local=(p,y=0)=>({x:p.x-c.x,z:p.z-c.z,y:y-(c.y||0)});const roads=[],entries=[],exits=[],buildings=[],walks=[];const height=(road,p)=>{try{const h=opts.roadHeight?.(s,road,p.x,p.z);return Number.isFinite(h)?h:0}catch{return 0}};const baseHeight=p=>{try{return opts.groundHeight?.(s,p.x,p.z)||0}catch{return 0}};
for(const road of s.roads||[]){if(!finite(road.a)||!finite(road.b))continue;let t=clip(road.a,road.b,c,r);if(!t)continue;const at=u=>({x:road.a.x+(road.b.x-road.a.x)*u,z:road.a.z+(road.b.z-road.a.z)*u});let a=at(t[0]),b=at(t[1]);if(dist(a,b)<.05)continue;roads.push({id:String(road.id??roads.length),a:local(a,height(road,a)),b:local(b,height(road,b)),width:Math.max(1,Number(road.width)||6),level:road.level||0,name:road.name||'',highway:road.highway||'',lanes:road.lanes??null,oneway:road.oneway||'',junction:road.junction||'',tags:{...(road.tags||{})},inferred:!!road.inferred,...(road.widened?{widened:true,originalWidth:road.originalWidth,originalLaneCount:1}:{})})}
for(const [edgeIndex,e] of (graph?.edges||[]).entries()){let t=clip(e.a,e.b,c,r);if(!t||t[1]-t[0]<1e-6)continue;const forward=dist(e.a,e.r.a)<.5;if(Driving&&!Driving.allowed(e.r,forward))continue;const side=Driving?.side(s,e.r,opts.drivingSide)||'right',off=Math.abs(e.off||0)*(side==='left'?-1:1);const at=u=>({x:e.a.x+(e.b.x-e.a.x)*u+Math.cos(e.yaw)*off,z:e.a.z+(e.b.z-e.a.z)*u-Math.sin(e.yaw)*off});const point=(u)=>{let p=at(u);return local(p,height(e.r,p))};const add=(arr,u,kind)=>{let p=point(u);arr.push({id:`${kind}-${arr.length+1}`,edgeIndex,...(e.r.widened?{originalLaneCount:1}:{}),roadId:String(e.r.id??''),name:e.r.name||'未命名道路',...p,yaw:e.yaw,level:e.level??0,vehicleDemand:0,pedestrianDemand:0})};if(!inside(e.a,c,r))add(entries,t[0],'in');if(!inside(e.b,c,r))add(exits,t[1],'out')}
for(const b of s.buildings||[]){if(!b.pts?.length||!b.pts.every(finite))continue;let xs=b.pts.map(p=>p.x),zs=b.pts.map(p=>p.z);if(Math.max(...xs)<c.x-r||Math.min(...xs)>c.x+r||Math.max(...zs)<c.z-r||Math.min(...zs)>c.z+r)continue;let h=Number(b.h)||9;let base=Math.max(...b.pts.map(baseHeight));buildings.push({id:String(b.id??buildings.length),points:b.pts.map(p=>local(p,base)),height:h,minHeight:Number(b.minHeight)||0,color:b.color||'#64748b',inferred:!!b.inferred,tags:{...(b.tags||{})}})}
for(const w of s.walks||[]){if(!finite(w.a)||!finite(w.b))continue;let t=clip(w.a,w.b,c,r);if(!t)continue;const at=u=>({x:w.a.x+(w.b.x-w.a.x)*u,z:w.a.z+(w.b.z-w.a.z)*u});let a=at(t[0]),b=at(t[1]);walks.push({a:local(a,baseHeight(a)),b:local(b,baseHeight(b)),width:Number(w.width)||1.6})}
// Standalone mapped pedestrian ways are not included in the host's generated sidewalk strips.
 if(s.origin){let nodes=new Map((opts.raw?.elements||[]).filter(e=>e.type==='node').map(e=>[e.id,e]));let cv=p=>({x:(p.lon-s.origin.lon)*111320*Math.cos(s.origin.lat*Math.PI/180),z:(p.lat-s.origin.lat)*111195});for(let e of opts.raw?.elements||[]){let t=e.tags||{};if(e.type!=='way'||!['footway','pedestrian','path'].includes(t.highway)||t.area==='yes'||['no','private'].includes(t.foot||t.access)||t.bridge==='yes'||(t.tunnel&&t.tunnel!=='no')||Number(t.layer))continue;let pts=e.geometry||e.nodes?.map(id=>nodes.get(id))||[];for(let i=1;i<pts.length;i++){let a=pts[i-1],b=pts[i];if(!a||!b||!Number.isFinite(a.lat+a.lon+b.lat+b.lon))continue;let u=cv(a),v=cv(b),cl=clip(u,v,c,r);if(!cl||cl[1]-cl[0]<1e-6)continue;let at=f=>({x:u.x+(v.x-u.x)*f,z:u.z+(v.z-u.z)*f}),p=at(cl[0]),q=at(cl[1]);if(dist(p,q)<.1)continue;if(walks.some(w=>{let aa=local(p,baseHeight(p)),bb=local(q,baseHeight(q));return (dist(aa,w.a)<.25&&dist(bb,w.b)<.25)||(dist(aa,w.b)<.25&&dist(bb,w.a)<.25)}))continue;let width=parseFloat(t.width);walks.push({a:local(p,baseHeight(p)),b:local(q,baseHeight(q)),width:Number.isFinite(width)&&width>0?Math.min(8,width):1.6,source:'OSM 獨立步道',isCrossing:t.crossing!=='no'&&(t.footway==='crossing'||['marked','zebra','traffic_signals','unmarked'].includes(t.crossing))})}}}
 const signals=[],crossings=[],entrances=[],walkAreas=[],walkBarriers=[];if(s.origin&&Number.isFinite(s.origin.lat)&&Number.isFinite(s.origin.lon)){for(const n of opts.raw?.elements||[]){if(n.type!=='node'||!Number.isFinite(n.lat)||!Number.isFinite(n.lon))continue;const p={x:(n.lon-s.origin.lon)*111320*Math.cos(s.origin.lat*Math.PI/180),z:(n.lat-s.origin.lat)*111195};if(!inside(p,c,r))continue;let t=n.tags||{};let record={id:String(n.id),...local(p,baseHeight(p)),source:'OSM',tags:{...t}};if((t.entrance&&t.entrance!=='no')||t.door)entrances.push(record);if(t.highway==='traffic_signals')signals.push(record);if((t.highway==='crossing'||t.crossing==='traffic_signals')&&!['no','private'].includes(t.foot||t.access)&&t.crossing!=='no')crossings.push(record)}}
if(s.origin){const raw=opts.raw?.elements||[],nodes=new Map(raw.filter(e=>e.type==='node').map(e=>[e.id,e])),cv=p=>{let q={x:(p.lon-s.origin.lon)*111320*Math.cos(s.origin.lat*Math.PI/180),z:(p.lat-s.origin.lat)*111195};return local(q,baseHeight(q))};for(let e of raw){if(e.type!=='way')continue;let t=e.tags||{},pts=(e.geometry||e.nodes?.map(id=>nodes.get(id))||[]).filter(p=>p&&Number.isFinite(p.lat+p.lon)).map(cv);if(pts.length<2||!pts.some(p=>Math.abs(p.x)<=r+20&&Math.abs(p.z)<=r+20))continue;let privateArea=['private','no'].includes(t.foot||t.access),blocked=privateArea||['water','wetland'].includes(t.natural)||!!t.waterway&&t.waterway==='riverbank',walkable=!privateArea&&((t.highway==='pedestrian'||t.highway==='footway')&&t.area==='yes'||['park','garden','playground'].includes(t.leisure)||['square','pedestrian'].includes(t.place));if(pts.length>=4&&dist(pts[0],pts.at(-1))<.5&&(blocked||walkable))walkAreas.push({id:String(e.id),rings:[pts.slice(0,-1)],blocked,source:'OSM way'});if(['wall','fence','hedge','guard_rail'].includes(t.barrier))walkBarriers.push({id:String(e.id),points:pts})}}
const result={metadata:{schemaVersion:2,city:s.name||'未命名城市',coordinateSystem:'PBFScape local metres; x east, z north, y up; junction-relative',sourceOrigin:s.origin?{...s.origin}:null,center:{id:c.id??c.key??null,x:c.x,y:c.y||0,z:c.z},radius:r,shape:'square',drivingSide:opts.drivingSide||Driving?.sceneSide(s).side||'right',drivingSideSource:opts.drivingSide?'人工指定（道路 driving_side 優先）':Driving?.sceneSide(s).source||'未知',country:Driving?.sceneSide(s).country||null,source:'Loaded PBFScape scene / OSM where available',createdAt:new Date().toISOString(),limitations:['車道位置與停止線為推估，非實地測量','入口為研究邊界與可行車有向道路交會點','號誌群組與固定時相為推估教學模型，未實地驗證','建築高度、道路寬度與地形可能為推估']},roads,walks,buildings,entrances,walkAreas,walkBarriers,entryPoints:entries,exitPoints:exits,signals,crossings};
 result.metadata.widenRoads=opts.widenRoads===true;
 result.metadata.widenedRoadCount=roads.filter(r=>r.widened).length;
 if(result.metadata.widenRoads)result.metadata.limitations.push('加寬為可逆模擬，未核實用地、建築退縮、分隔設施或獨立步道。');
 Object.assign(result,topology(s,graph,c,r,opts,result));return result}
// Lane-level draft. Geometry is local metres, not surveyed traffic engineering data.
function topology(s,graph,c,r,opts,j){
 const nodes=new Map(),lanes=[],movements=[],stopLines=[],signalGroups=[],pedestrianEntries=[],pedestrianExits=[],pedestrianLinks=[],warnings=[];
 const at=(e,t,off=0)=>{let x=e.a.x+(e.b.x-e.a.x)*t+Math.cos(e.yaw)*off,z=e.a.z+(e.b.z-e.a.z)*t-Math.sin(e.yaw)*off;let y;try{y=opts.roadHeight?.(s,e.r,x,z)}catch{}return{x:x-c.x,z:z-c.z,y:(Number.isFinite(y)?y:(e.a.y||0)+( (e.b.y||0)-(e.a.y||0))*t)-(c.y||0)}};
 const posInt=v=>/^\d+$/.test(String(v??''))&&Number(v)>0?Math.min(12,Number(v)):0;
 const inMap=new Map(),outMap=new Map(),push=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)};
 const selected=String(c.id??c.key??'');let selectedNode=graph?.nodes?.get(c.id??c.key);if(!selectedNode)selectedNode=[...(graph?.nodes?.values()||[])].find(n=>dist(n,c)<.1&&Math.abs((n.y||0)-(c.y||0))<.5);
 const centerKey=selectedNode?.key;let entryByEdge=new Map(j.entryPoints.map(e=>[e.edgeIndex,e])),exitByEdge=new Map(j.exitPoints.map(e=>[e.edgeIndex,e]));
 for(const [ei,e] of (graph?.edges||[]).entries()){
  const t=clip(e.a,e.b,c,r);if(!t||t[1]-t[0]<1e-6)continue;const road=e.r,tags=road.tags||{},forward=dist(e.a,road.a)<.5,one=road.oneway==='-1'||['yes','1','true'].includes(road.oneway)||((road.junction==='roundabout'||road.highway==='motorway')&&road.oneway!=='no');
  if(Driving&&!Driving.allowed(road,forward))continue;const side=Driving?.side(s,road,opts.drivingSide)||'right',singleDirection=Driving?!(Driving.allowed(road,true)&&Driving.allowed(road,false)):one;
  const total=road.widened?4:posInt(tags.lanes??road.lanes),explicit=road.widened?2:posInt(forward?tags['lanes:forward']??road.laneForward:tags['lanes:backward']??road.laneBackward),opposite=posInt(forward?tags['lanes:backward']??road.laneBackward:tags['lanes:forward']??road.laneForward);
  const count=singleDirection?(total||explicit||1):(explicit|| (total&&opposite?Math.max(1,total-opposite):total?Math.max(1,forward?Math.ceil(total/2):Math.floor(total/2)):1));
  const width=Math.min(4,Math.max(1,(road.width||6)/(singleDirection?count:Math.max(2,total||count+(opposite||count)))));
  const turns=String((forward?tags['turn:lanes:forward']:tags['turn:lanes:backward'])||(singleDirection?tags['turn:lanes']:'')||'').split('|');
  const moto=motorcycleRules(tags,forward,singleDirection,count,side);
  for(let i=0;i<count;i++){
   const off=(singleDirection?(i-(count-1)/2)*width:(i+.5)*width)*(side==='left'?-1:1);const lane={id:`L${ei}-${i+1}`,edgeIndex:ei,roadId:String(road.id??''),name:road.name||'',from:t[0]<1e-7?e.a.key:null,to:t[1]>1-1e-7?e.b.key:null,level:e.level||0,width,
   laneIndex:i,laneCount:count,outer:i===count-1,widened:!!road.widened,
   motorcycleAllowed:moto.flags[i],motorcycleExplicit:moto.positive[i],motorcycleLeftAllowed:!moto.indirect,twoStageLeft:moto.indirect,
   points:[at(e,t[0],off),at(e,t[1],off)],yaw:e.yaw,drivingSide:side,oneway:singleDirection,roundabout:(road.junction||tags.junction)==='roundabout',turnTags:(turns.length===count?turns[i]:'').split(';').filter(Boolean),source:road.widened?'模擬加寬 3.3 m':explicit||total?'OSM lanes + 推估位置':'推估車道',entryId:entryByEdge.get(ei)?.id??null,exitId:exitByEdge.get(ei)?.id??null};lanes.push(lane);if(lane.from!=null)push(outMap,lane.from,lane);if(lane.to!=null)push(inMap,lane.to,lane);if(lane.entryId)(entryByEdge.get(ei).laneIds??=[]).push(lane.id);if(lane.exitId)(exitByEdge.get(ei).laneIds??=[]).push(lane.id);
  }
 }
 const motoRestrictions=[],restrictions=[];for(const rel of opts.raw?.elements||[]){if(rel.type!=='relation'||rel.tags?.type!=='restriction')continue;let m=rel.members||[],from=m.find(x=>x.role==='from'&&x.type==='way'),to=m.find(x=>x.role==='to'&&x.type==='way'),via=m.find(x=>x.role==='via'&&x.type==='node'),rule=rel.tags.restriction;
 if(from&&to&&via&&typeof rel.tags['restriction:motorcycle']==='string'&&!rel.tags['restriction:motorcycle:conditional']){
  motoRestrictions.push({from:String(from.ref),to:String(to.ref),via:String(via.ref),rule:rel.tags['restriction:motorcycle']});
  if(!rule)continue;
 }
 if(from&&to&&via&&rule&&!rel.tags.except&&!rel.tags['restriction:conditional'])restrictions.push({from:String(from.ref),to:String(to.ref),via:String(via.ref),rule});else warnings.push('部分 OSM 轉向限制（via-way／例外／條件）尚未解析')}
 // Trim only inside connected nodes. Keep true straight segments collinear and preserve boundary entrances.
 const rawEnds=new Map(lanes.map(l=>[l.id,l.points.map(p=>({...p}))]));
 const armCount=key=>{let n=graph.nodes.get(key);return n?new Set([...n.in,...n.out].map(e=>e.a===n?e.b.key:e.a.key)).size:0};
 const trimAt=(l,key)=>{if(key==null||!inMap.has(key)||!outMap.has(key))return 0;let n=graph.nodes.get(key);if(!n)return 0;let e=graph.edges[l.edgeIndex],arm=armCount(key);let others=(inMap.get(key)||[]).concat(outMap.get(key)||[]);let bends=others.some(q=>q.id!==l.id&&Math.abs(Math.sin(q.yaw-l.yaw))>.025);return arm>=3||bends?Math.min(dist(...rawEnds.get(l.id))*.27,Math.max(1.2,Math.min(8,(e.r.width||6)*.65))):0};
 for(let l of lanes){let [a,b]=rawEnds.get(l.id),len=dist(a,b);if(len<.05)continue;let interp=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});l.points=[interp(trimAt(l,l.from)/len),interp(1-trimAt(l,l.to)/len)]}
 function connector(a,b){let p=a.points[1],q=b.points[0],len=dist(p,q);if(len<.015)return [p,q];let d=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));let along=(q.x-p.x)*Math.sin(a.yaw)+(q.z-p.z)*Math.cos(a.yaw),side=Math.abs((q.x-p.x)*Math.cos(a.yaw)-(q.z-p.z)*Math.sin(a.yaw));if(Math.abs(d)<.025&&side<.04&&along>=-.01)return [p,q];let h=Math.min(len*.55,Math.max(.1,len/3)),u={x:p.x+Math.sin(a.yaw)*h,z:p.z+Math.cos(a.yaw)*h},v={x:q.x-Math.sin(b.yaw)*h,z:q.z-Math.cos(b.yaw)*h};let n=Math.max(4,Math.min(64,Math.ceil(len/.5)));return Array.from({length:n+1},(_,i)=>{let t=i/n,k=1-t;return{x:k*k*k*p.x+3*k*k*t*u.x+3*k*t*t*v.x+t*t*t*q.x,z:k*k*k*p.z+3*k*k*t*u.z+3*k*t*t*v.z+t*t*t*q.z,y:p.y+(q.y-p.y)*t}})}
 const byId=new Map(lanes.map(l=>[l.id,l]));const classify=(a,b)=>{let d=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));return Math.abs(d)>2.65?'reverse':(Math.abs(d)<.5||Math.abs(d)<.8&&(a.roadId===b.roadId||a.name&&a.name===b.name))?'through':d>0?'right':'left'};
 for(const [key,ins] of inMap){const outs=outMap.get(key)||[],n=graph.nodes.get(key);if(!n)continue;nodes.set(key,{id:key,x:n.x-c.x,z:n.z-c.z,y:(n.y||0)-(c.y||0),osmRef:n.ref??null});const localRules=restrictions.filter(x=>x.via===String(n.ref)),motoRules=motoRestrictions.filter(x=>x.via===String(n.ref));for(const a of ins)for(const b of outs){let turn=classify(a,b);if(turn==='reverse'||Math.abs(a.points[1].y-b.points[0].y)>.6)continue;const rules=localRules.filter(x=>x.from===a.roadId);if(rules.some(x=>x.rule.startsWith('no_')&&x.to===b.roadId)||rules.some(x=>x.rule.startsWith('only_'))&&!rules.some(x=>x.rule.startsWith('only_')&&x.to===b.roadId))continue;if(a.turnTags.length&&!a.turnTags.includes('none')&&!a.turnTags.some(t=>t===turn||t.endsWith('_'+turn)))continue;// Ordinary degree-two way nodes are continuations, not lane changes.
 if(!a.widened&&!b.widened&&armCount(key)===2&&turn==='through'){let ai=Number(a.id.split('-').at(-1)),bi=Number(b.id.split('-').at(-1)),count=outs.filter(q=>q.edgeIndex===b.edgeIndex).length;if(bi!==Math.min(ai,count))continue}
 if(a.widened||b.widened){
  if(armCount(key)>=3){
   if(a.widened&&(turn==='left'&&a.outer||turn==='right'&&!a.outer))continue;
   if(b.widened&&(turn==='left'&&b.outer||turn==='right'&&!b.outer))continue;
  }
  // At a change in lane count, let the outermost lane branch into
  // the newly added lane. At equal widths keep the same lane.
  if(turn==='through'&&b.laneIndex!==Math.min(a.laneIndex,b.laneCount-1)&&
     !(a.outer&&b.laneCount>a.laneCount&&b.laneIndex>a.laneIndex))continue;
 }
 const special=motoRules.filter(x=>x.from===a.roadId);
 const motorcycleAllowed=a.motorcycleAllowed&&b.motorcycleAllowed&&!(turn==='left'&&a.twoStageLeft)&&
  !special.some(x=>x.rule.startsWith('no_')&&x.to===b.roadId)&&
  (!special.some(x=>x.rule.startsWith('only_'))||special.some(x=>x.rule.startsWith('only_')&&x.to===b.roadId));
 movements.push({motorcycleAllowed,id:`M${movements.length+1}`,nodeId:key,isJunction:armCount(key)>=3,fromLane:a.id,toLane:b.id,turn,roundaboutEntry:!a.roundabout&&b.roundabout,roundaboutThrough:a.roundabout&&b.roundabout,enabled:true,points:connector(a,b),source:'車道偏移連續接續／曲線轉向；已套用可解析 OSM 限制'})}}
 // Map signal points to nearby same-deck intersection nodes. The selected center retains disabled hypothetical groups for experiments.
 const controlledNodes=new Set();for(let q of j.signals){let best=null,d=35;for(let [key,n] of nodes){if(armCount(key)<3||Math.abs(q.y-n.y)>1.5)continue;let v=dist(n,q);if(v<d){best=key;d=v}}if(best!==null)controlledNodes.add(best)}
 let groupSerial=0;for(let key of new Set([centerKey,...controlledNodes])){const ins=inMap.get(key)||[],nearSignal=controlledNodes.has(key),groups=new Map();for(const l of ins){let e=graph.edges[l.edgeIndex],len=dist(...rawEnds.get(l.id)),d=Math.min(len*.4,Math.max(3,(e.r.width||6)*.65)),p=rawEnds.get(l.id)[1],x=p.x-Math.sin(l.yaw)*d,z=p.z-Math.cos(l.yaw)*d,y=p.y;let a={x:x-Math.cos(l.yaw)*l.width/2,z:z+Math.sin(l.yaw)*l.width/2,y},b={x:x+Math.cos(l.yaw)*l.width/2,z:z-Math.sin(l.yaw)*l.width/2,y};let group=groups.get(l.edgeIndex);if(!group){group={id:`SG${++groupSerial}`,nodeId:key,roadId:l.roadId,name:l.name||'未命名道路',laneIds:[],movementIds:[],position:{x,z,y},source:nearSignal?'OSM 附近有號誌；群組推估':'假想號誌',enabled:nearSignal};groups.set(l.edgeIndex,group)}group.laneIds.push(l.id);stopLines.push({id:`SL${stopLines.length+1}`,laneId:l.id,groupId:group.id,a,b,source:'推估停止線'})}for(let g of groups.values()){g.movementIds=movements.filter(m=>g.laneIds.includes(m.fromLane)&&m.nodeId===key).map(m=>m.id);signalGroups.push(g)}}
 // Pedestrian graph uses actual available sidewalk segments; no sidewalk is fabricated across a carriageway.
 for(const [i,w] of j.walks.entries()){const id=`W${i+1}`;pedestrianLinks.push({id,a:w.a,b:w.b,width:w.width,isCrossing:!!w.isCrossing,source:w.source||'PBFScape 人行道'});for(const [end,p] of [['a',w.a],['b',w.b]])if(Math.abs(Math.abs(p.x)-r)<.05||Math.abs(Math.abs(p.z)-r)<.05){const e={id:`P${pedestrianEntries.length+1}`,linkId:id,end,...p,name:'人行道入口',pedestrianDemand:0};pedestrianEntries.push(e);pedestrianExits.push({...e,id:`PX${pedestrianExits.length+1}`})}}
 for(const e of j.entryPoints){let p=pedestrianEntries.filter(p=>Math.abs(p.y-e.y)<1.2).sort((a,b)=>dist(a,e)-dist(b,e))[0];e.pedestrianEntryId=p&&dist(p,e)<12?p.id:null}
 // The survey point may be off the road axis. Keep its coordinates as metadata,
 // but span both road edges when inferring the marking and its connectors.
 const crosswalks=j.crossings.map(q=>{let road=j.roads.filter(l=>Math.abs((l.a.y+l.b.y)/2-q.y)<2).sort((a,b)=>segDistance(q,a.a,a.b)-segDistance(q,b.a,b.b))[0];if(!road||segDistance(q,road.a,road.b)>road.width/2+3)return{...q,source:'OSM 穿越點；未匹配道路',geometry:null};let dx=road.b.x-road.a.x,dz=road.b.z-road.a.z,len=Math.hypot(dx,dz)||1,w=road.width/2,t=clamp(((q.x-road.a.x)*dx+(q.z-road.a.z)*dz)/(len*len),0,1),x=road.a.x+t*dx,z=road.a.z+t*dz;return{...q,source:'OSM 穿越點；寬度推估',geometry:[{x:x-dz/len*w,z:z+dx/len*w,y:q.y},{x:x+dz/len*w,z:z-dx/len*w,y:q.y}]}});
 // Keep waiting vehicle noses outside the swept footprint of any other movement at this node.
 // Conservative design envelope for a 12 m bus (2.55 m wide); never change body dimensions.
 const nodeMoves=new Map();for(const m of movements)if(m.isJunction)push(nodeMoves,m.nodeId,m);
 for(const l of lanes){const ms=nodeMoves.get(l.to);if(!ms?.length)continue;const [a,b]=l.points,dx=Math.sin(l.yaw),dz=Math.cos(l.yaw),len=dist(a,b);let setback=0;
  for(const m of ms){if(m.fromLane===l.id)continue;for(let i=1;i<m.points.length;i++){let u=m.points[i-1],v=m.points[i],n=Math.hypot(v.x-u.x,v.z-u.z);if(n<1e-5||Math.abs(u.y-b.y)>1.2)continue;let tx=(v.x-u.x)/n,tz=(v.z-u.z)/n,extent=6*Math.abs(dx*tx+dz*tz)+1.275*Math.abs(dx*tz-dz*tx);for(let q of [u,v]){let lateral=(q.x-b.x)*dz-(q.z-b.z)*dx,side=6*Math.abs(dz*tx-dx*tz)+1.275*Math.abs(dz*tz+dx*tx);if(Math.abs(lateral)<=side+l.width/2+.5+n)setback=Math.max(setback,-((q.x-b.x)*dx+(q.z-b.z)*dz)+extent+.65);}}}
  l.conflictSetback=Math.max(0,setback);if(setback>len-.5)warnings.push('短車道可能無法容納完整轉彎淨空；須檢查上游停止位置');
 }
 // Match the stop bar to the lane endpoint and the near edge of every mapped crossing.
 for(const q of crosswalks)q.markingWidth=2.5;
 for(const sl of stopLines){const l=byId.get(sl.laneId);if(!l)continue;const [a,b]=l.points,dx=Math.sin(l.yaw),dz=Math.cos(l.yaw),len=dist(a,b);let d=Math.max(0,len-(l.conflictSetback||0));for(const cw of crosswalks){if(!cw.geometry)continue;const [u,v]=cw.geometry;if(Math.abs(u.y-b.y)>1.2)continue;const vx=v.x-u.x,vz=v.z-u.z,det=dx*vz-dz*vx;if(Math.abs(det)<1e-5)continue;const ax=u.x-a.x,az=u.z-a.z,t=(ax*vz-az*vx)/det,f=(ax*dz-az*dx)/det;if(f>=-.03&&f<=1.03&&t>=0&&t<=len+4)d=Math.min(d,t-(cw.markingWidth/2+.6)/Math.abs(det/Math.hypot(vx,vz)));}d=Math.max(0,d);let pt={x:a.x+dx*d,z:a.z+dz*d,y:a.y+(b.y-a.y)*Math.min(1,d/(len||1))};sl.a={...pt,x:pt.x-Math.cos(l.yaw)*l.width/2,z:pt.z+Math.sin(l.yaw)*l.width/2};sl.b={...pt,x:pt.x+Math.cos(l.yaw)*l.width/2,z:pt.z-Math.sin(l.yaw)*l.width/2};sl.center=pt;sl.yaw=l.yaw;sl.autoCenter={...pt};sl.upstream=0;sl.maxUpstream=Math.max(0,Math.min(20,d-1));sl.source='車道停止位置；轉彎掃掠與穿越道淨空';}
 for(const g of signalGroups){const ls=g.laneIds.map(id=>byId.get(id)).filter(Boolean);if(!ls.length)continue;let l=ls.at(-1),sl=stopLines.find(x=>x.laneId===l.id);if(!sl)continue;g.approachYaw=l.yaw;g.faceYaw=l.yaw+Math.PI;const side=l.drivingSide==='left'?-1:1;let outer=ls.reduce((best,q)=>side*((q.points[1].x-best.points[1].x)*Math.cos(l.yaw)-(q.points[1].z-best.points[1].z)*Math.sin(l.yaw))>0?q:best,ls[0]);sl=stopLines.find(x=>x.laneId===outer.id)||sl;let p=sl.center,off=outer.width/2+.65;g.position={x:p.x+Math.cos(l.yaw)*off*side,z:p.z-Math.sin(l.yaw)*off*side,y:p.y};g.stopLineIds=stopLines.filter(x=>x.groupId===g.id).map(x=>x.id);g.facilityCollider={width:.24,length:.24,height:3.4};}
 connectCrosswalks(pedestrianLinks,crosswalks,pedestrianEntries,pedestrianExits);
 return{nodes:[...nodes.values()],lanes,movements,stopLines,signalGroups,pedestrianLinks,pedestrianEntries,pedestrianExits,crosswalks,warnings:[...new Set(warnings)],safety:{validated:false,signalPhases:[],note:'相容流向時相及安全預約；圖資、車身掃掠、號誌配置與淨空未經現地認證，不可控制實際號誌'}};
}
function connectCrosswalks(links,crosswalks,entries,exits){let serial=0;for(let q of crosswalks){if(!q.geometry)continue;let [a,b]=q.geometry;const closest=p=>{let best=null;for(let l of links){if(l.isCrossing||l.crosswalkConnector)continue;let dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,t=clamp(((p.x-l.a.x)*dx+(p.z-l.a.z)*dz)/(dx*dx+dz*dz||1),0,1),v={x:l.a.x+t*dx,z:l.a.z+t*dz,y:l.a.y+t*(l.b.y-l.a.y)},d=dist(v,p);if(Math.abs(v.y-p.y)>.7||d>4||d>(best?.d??Infinity))continue;best={l,t,v,d}}return best};let A=closest(a),B=closest(b);if(!A||!B||A.l===B.l||dist(A.v,B.v)<2){q.connected=false;continue}function split(h){let {l,t,v}=h;if(t<.005)return l.a;if(t>.995)return l.b;let oldB=l.b,newId=l.id+'-cw'+(++serial);l.b=v;links.push({...l,id:newId,a:v,b:oldB});for(let e of [...entries,...exits])if(e.linkId===l.id&&e.end==='b')e.linkId=newId;return v}let p=split(A),r=split(B);if(dist(p,a)>.03)links.push({id:'CW'+(++serial),a:p,b:a,width:1.6,crosswalkConnector:true});links.push({id:'CW'+(++serial),a,b,width:2.5,isCrossing:true,crossingId:q.id});if(dist(b,r)>.03)links.push({id:'CW'+(++serial),a:b,b:r,width:1.6,crosswalkConnector:true});q.connected=true}}
function moveStopLine(sl,l,upstream){if(!sl?.autoCenter||!l)return false;let d=clamp(Number(upstream)||0,0,sl.maxUpstream||0),p=sl.autoCenter,dx=Math.sin(l.yaw),dz=Math.cos(l.yaw),c={x:p.x-dx*d,z:p.z-dz*d,y:p.y};let a=l.points[0],b=l.points[1],f=clamp(((c.x-a.x)*(b.x-a.x)+(c.z-a.z)*(b.z-a.z))/(dist(a,b)**2||1),0,1);c.y=a.y+(b.y-a.y)*f;sl.center=c;sl.a={...c,x:c.x-Math.cos(l.yaw)*l.width/2,z:c.z+Math.sin(l.yaw)*l.width/2};sl.b={...c,x:c.x+Math.cos(l.yaw)*l.width/2,z:c.z-Math.sin(l.yaw)*l.width/2};sl.upstream=d;sl.source=d?'人工向上游移動（保留穿越淨空）':'車道停止位置；穿越道近緣留空';return true}
function segDistance(p,a,b){let dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}

function projection({width,height,zoom,yaw=0,pitch=Math.PI/2,panX=0,panZ=0}){let C=Math.cos(yaw),S=Math.sin(yaw),P=Math.sin(pitch),Q=Math.cos(pitch);return {project(p){let x=p.x-panX,z=p.z-panZ,y=p.y||0,u=x*C-z*S,v=x*S+z*C;return {x:width/2+u*zoom,y:height/2-(v*P+y*Q)*zoom,depth:v*Q-y*P}},unproject(x,y){let u=(x-width/2)/zoom,v=-(y-height/2)/(zoom*P);return {x:u*C+v*S+panX,z:-u*S+v*C+panZ,y:0}}}}
const api={candidates,clip,snapshot,projection,dist,clamp,topology,connectCrosswalks,moveStopLine};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PBFJunctionCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
