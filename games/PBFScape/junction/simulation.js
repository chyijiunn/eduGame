/* Deterministic fixed-step teaching traffic simulation. No real signal control. */
(function(root){'use strict';const D=root.PBFJunctionDemand||(typeof require==='function'?require('./demand.js'):null),C=root.PBFJunctionCore||(typeof require==='function'?require('./core.js'):null);
const Area=root.PBFJunctionArea||(typeof require==='function'?require('./pedestrian-area.js'):null);
const DT=.1,MAX_AGENTS=500;const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function path(points){let seg=[],length=0;for(let i=1;i<points.length;i++){let a=points[i-1],b=points[i],len=distance(a,b);if(len>.01){seg.push({a,b,len,start:length});length+=len}}return {points,seg,length}}
function pose(p,d){let e=p.seg.find(e=>d<=e.start+e.len)||p.seg.at(-1);if(!e)return {...p.points[0],yaw:0};let f=clamp((d-e.start)/e.len,0,1);return{x:e.a.x+(e.b.x-e.a.x)*f,y:e.a.y+(e.b.y-e.a.y)*f,z:e.a.z+(e.b.z-e.a.z)*f,yaw:Math.atan2(e.b.x-e.a.x,e.b.z-e.a.z)}}
function exitPose(p,d){if(d<=p.length)return pose(p,d);let q=pose(p,p.length),e=p.seg.at(-1),extra=d-p.length;return {...q,x:q.x+Math.sin(q.yaw)*extra,z:q.z+Math.cos(q.yaw)*extra,y:q.y+(e?(e.b.y-e.a.y)/e.len*extra:0)}}
function terminal(a){return a.route.path.length+(!a.route.local&&!a.route.buildingId&&!a.areaWalk&&a.route.exitId!=null?a.length/2+.05:0)}
function agentPose(a,d){return a.route.local?pose(a.route.path,d):exitPose(a.route.path,d)}
function crossingDistances(p,links){let out=[];for(let l of links){let dx=l.b.x-l.a.x,dz=l.b.z-l.a.z;for(let e of p.seg){let ux=e.b.x-e.a.x,uz=e.b.z-e.a.z,det=ux*dz-uz*dx;if(Math.abs(det)<1e-6||Math.abs((e.a.y+e.b.y)/2-(l.a.y+l.b.y)/2)>1.2)continue;let ax=l.a.x-e.a.x,az=l.a.z-e.a.z,t=(ax*dz-az*dx)/det,u=(ax*uz-az*ux)/det;if(t>=0&&t<=1&&u>=0&&u<=1){out.push({d:e.start+e.len*t,halfWidth:(l.width||2.5)/2/Math.max(.15,Math.abs(det)/(Math.hypot(ux,uz)*Math.hypot(dx,dz))),link:l});break}}}return out}
function nearCrossing(p,l){let dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,t=clamp(((p.x-l.a.x)*dx+(p.z-l.a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.abs(p.y-(l.a.y+(l.b.y-l.a.y)*t))<1.2&&Math.hypot(p.x-l.a.x-t*dx,p.z-l.a.z-t*dz)<1.3}
function crossingLinks(j){let cw=new Map((j.crosswalks||[]).map(c=>[c.id,c])),links=(j.pedestrianLinks||[]).filter(l=>l.isCrossing).map(l=>({...l,tags:cw.get(l.crossingId)?.tags||l.tags||{}})),ids=new Set(links.map(l=>l.crossingId));return links.concat((j.crosswalks||[]).filter(c=>c.geometry&&!ids.has(c.id)).map(c=>({id:c.id,a:c.geometry[0],b:c.geometry[1],width:c.markingWidth||2.5,isCrossing:true,tags:c.tags||{}})))}
function normalizeDetector(v={}){const num=(k,d,a,b)=>Number.isFinite(+v[k])?clamp(+v[k],a,b):d;let minGreen=num('minGreen',5,5,60),range=num('range',35,2,200);return {rest:v.rest==='red'?'red':'green',range,blind:num('blind',0,0,Math.max(0,range-.5)),delay:num('delay',0,0,10),miss:num('miss',0,0,.9),gap:num('gap',2.5,.5,15),minGreen,maxGreen:Math.max(minGreen,num('maxGreen',35,5,180)),maxWait:num('maxWait',75,10,300),pedRange:num('pedRange',3,1,12),downstream:num('downstream',20,5,60)}}
function crossingContains(p,l,margin=0){let dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,len=Math.hypot(dx,dz);if(len<.01)return false;let ux=dx/len,uz=dz/len,x=p.x-l.a.x,z=p.z-l.a.z,t=x*ux+z*uz;return Math.abs(p.y-(l.a.y+l.b.y)/2)<1.2&&t>=-margin&&t<=len+margin&&Math.abs(x*uz-z*ux)<=(l.width||2.5)/2+margin}
function crossingPolicy(l,overrides={}){let v=overrides[l.crossingId||l.id];if(['shared','dedicated'].includes(v))return v;let t=l.tags||{};return t['pedestrian_signals']==='yes'||t['traffic_signals:pedestrian']==='yes'?'dedicated':'shared'}
// Continuous SAT interval: translating vehicle OBB vs the painted crossing rectangle.
function crossingBlocks(route,crossings,a,width=a.width){let p=route.path,intervals=[],segments=[...p.seg];if(!route.local&&route.exitId!=null&&segments.length){let x=pose(p,p.length),y=exitPose(p,p.length+a.length/2+.05);segments.push({a:x,b:y,len:a.length/2+.05,start:p.length})}for(let l of crossings){let dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,len=Math.hypot(dx,dz);if(len<.01)continue;let cx=(l.a.x+l.b.x)/2,cz=(l.a.z+l.b.z)/2,cy=(l.a.y+l.b.y)/2,ux=dx/len,uz=dz/len,hw=(l.width||2.5)/2;for(let e of segments){if(Math.min(e.a.y,e.b.y)>cy+1.2||Math.max(e.a.y,e.b.y)<cy-1.2)continue;let vx=e.b.x-e.a.x,vz=e.b.z-e.a.z,vl=Math.hypot(vx,vz);if(vl<.001)continue;let tx=vx/vl,tz=vz/vl,lo=0,hi=1;for(let [ax,az] of [[ux,uz],[-uz,ux],[tx,tz],[-tz,tx]]){let r=Math.abs(ax*ux+az*uz)*len/2+Math.abs(-ax*uz+az*ux)*hw+Math.abs(ax*tx+az*tz)*a.length/2+Math.abs(-ax*tz+az*tx)*width/2+.12,base=(e.a.x-cx)*ax+(e.a.z-cz)*az,d=vx*ax+vz*az;if(Math.abs(d)<1e-9){if(Math.abs(base)>r){lo=1;hi=0;break}}else{let t=(-r-base)/d,u=(r-base)/d;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));if(lo>hi)break}}if(lo<=hi)intervals.push({start:e.start+lo*e.len,end:e.start+hi*e.len,ids:[l.crossingId||l.id]})}}let out=[];for(let x of intervals.sort((a,b)=>a.start-b.start)){let last=out.at(-1);if(last&&x.start<=last.end+.6+(behavior[a.type]?.gap||.55)){last.end=Math.max(last.end,x.end);last.ids=[...new Set([...last.ids,...x.ids])]}else out.push(x)}return out}
function routeNetwork(j){let lanes=new Map(j.lanes.filter(l=>l.enabled!==false).map(l=>[l.id,l])),adj=new Map;for(let m of j.movements){if(!adj.has(m.fromLane))adj.set(m.fromLane,[]);adj.get(m.fromLane).push(m)}let routes=new Map;for(let e of j.entryPoints){let list=[];for(let dest of j.exitPoints){if(e.roadCode!=null&&dest.roadCode===e.roadCode||e.roadCode==null&&e.roadId!=null&&e.roadId===dest.roadId)continue;let targets=new Set(dest.laneIds||[]),seen=new Set(e.laneIds||[]),q=(e.laneIds||[]).filter(id=>lanes.has(id)).map(id=>({id,ids:[id],moves:[]})),found=null;for(let i=0;i<q.length;i++){let a=q[i];if(targets.has(a.id)){found=a;break}for(let m of adj.get(a.id)||[]){if(!m.enabled||seen.has(m.toLane)||!lanes.has(m.toLane))continue;seen.add(m.toLane);q.push({id:m.toLane,ids:[...a.ids,m.toLane],moves:[...a.moves,m.id]})}}if(found){let points=[],zones=[],spans=[],length=0,minWidth=Infinity;const append=pts=>{for(let pt of pts){if(points.length)length+=distance(points.at(-1),pt);points.push(pt)}};for(let i=0;i<found.ids.length;i++){if(i){let m=j.movements.find(m=>m.id===found.moves[i-1]);let start=length;append(m.points);if(m.isJunction)zones.push({nodeId:m.nodeId,start,end:length,movementId:m.id,roundaboutEntry:!!m.roundaboutEntry,roundaboutThrough:!!m.roundaboutThrough})}let l=lanes.get(found.ids[i]);minWidth=Math.min(minWidth,l.width||0);let start=length;append(l.points);let end=length;spans.push({id:l.id,start,end});}let p=path(points);for(let z of zones){let m=j.movements.find(m=>m.id===z.movementId),sl=(j.stopLines||[]).find(sl=>sl.laneId===m.fromLane),span=spans.find(s=>s.id===m.fromLane);if(sl?.center&&span){let l=lanes.get(m.fromLane),a=l.points[0],d=(sl.center.x-a.x)*Math.sin(l.yaw)+(sl.center.z-a.z)*Math.cos(l.yaw);z.stop=Math.max(span.start,Math.min(span.end,span.start+d));z.baseStop=z.stop+(sl.upstream||0);z.stopLineId=sl.id;}if(span){let l=lanes.get(m.fromLane),safe=span.end-(l.conflictSetback||0);if(safe<(z.stop??z.start)){z.stop=Math.max(0,safe);z.baseStop=z.stop+(sl?.upstream||0);}}} if(p.length>2)list.push({exitId:dest.id,roadCode:dest.roadCode,lanes:found.ids,moves:found.moves,path:p,zones,spans,minWidth,crosswalks:crossingDistances(p,crossingLinks(j))})}}routes.set(e.id,list)}return routes}
function walkingPath(points,minWidth=1.6,area=false){let offset=area?0:Math.max(0,Math.min(.42,minWidth/2-.33)),pts=points.filter((p,i)=>!i||distance(p,points[i-1])>.01);let result=path(pts.map((p,i)=>{let a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;return {...p,x:p.x+dz/len*offset,z:p.z-dx/len*offset}}));result.baseOffset=offset;return result}
function pedestrianNetwork(j){let links=j.pedestrianLinks||[],routes=new Map,idx=new Map(links.map((l,i)=>[l.id,i])),near=(a,b)=>distance(a,b)<1.5;let adj=links.map(()=>[]),bins=new Map;for(let [i,l] of links.entries())for(let end of ['a','b']){let p=l[end],x=Math.floor(p.x/2),z=Math.floor(p.z/2);for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(let o of bins.get((x+dx)+','+(z+dz))||[])if(i!==o.i&&near(p,o.p)){adj[i].push({from:end,i:o.i,to:o.end});adj[o.i].push({from:o.end,i,to:end})}let k=x+','+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push({p,i,end})}
// Prefer the exact sidewalk split over a nearby point on a different
// fragment. Keep the proximity fallback for unconnected imported endpoints.
const exact=adj.map((edges,i)=>new Set(edges.filter(e=>distance(links[i][e.from],links[e.i][e.to])<.05).map(e=>e.from)));
adj=adj.map((edges,i)=>edges.filter(e=>{
 const a=links[i],b=links[e.i];
 if(!(a.isCrossing||b.isCrossing||a.crosswalkConnector||b.crosswalkConnector))return true;
 if(distance(a[e.from],b[e.to])<.05)return true;
 return !((a.crosswalkConnector||a.isCrossing&&a.crossingId!=null)&&exact[i].has(e.from)||
          (b.crosswalkConnector||b.isCrossing&&b.crossingId!=null)&&exact[e.i].has(e.to));
}));
for(let e of j.pedestrianEntries){let start=idx.get(e.linkId),list=[];if(start===undefined)continue;let q=[{i:start,end:e.end,points:[],crossings:0,minWidth:Infinity}],visited=new Set([start+e.end]),local=null;for(let i=0;i<q.length&&i<3000;i++){let a=q[i],l=links[a.i],other=a.end==='a'?'b':'a',points=[...a.points,l[a.end],l[other]],crossings=a.crossings+(l.isCrossing?1:0),minWidth=Math.min(a.minWidth,l.width||1.6);let candidate=walkingPath(points,minWidth,!!j.metadata);candidate.crossings=crossings;candidate.corridorWidth=minWidth;if(candidate.length>=2&&(!local||candidate.crossings>local.crossings||candidate.crossings===local.crossings&&candidate.length>local.length))local=candidate;for(let ex of j.pedestrianExits||[])if(ex.linkId===l.id&&ex.end===other&&distance(ex,e)>2){let p=walkingPath(points,minWidth,!!j.metadata);if(p.length>2)list.push({exitId:ex.id,buildingId:ex.buildingId,roadCode:ex.roadCode,path:p,moves:[],crossings,corridorWidth:minWidth})}for(let n of adj[a.i])if(n.from===other&&!visited.has(n.i+n.to)){visited.add(n.i+n.to);q.push({i:n.i,end:n.to,points,crossings,minWidth})}}if(!list.length&&local)list.push({exitId:'local:'+e.id,roadCode:e.roadCode,path:local,moves:[],local:true,crossings:local.crossings||0,corridorWidth:local.corridorWidth});routes.set(e.id,list)}return routes}
function odWeights(j,e,routes,h,day,scenario,metric='vehicle'){let manual=e.od?.[day+':'+metric+':'+Math.floor(((h%24+24)%24)*4)]||e.od?.[day+':'+metric]||e.od?.[day];let w=routes.map(r=>{let dest=(metric==='pedestrian'?j.pedestrianExits:j.exitPoints||[]).find(x=>x.id===r.exitId);return manual&&r.exitId in manual?Math.max(0,+manual[r.exitId]||0):dest?D.value(dest,h,day,metric,scenario)/(1+r.path.length/1000):metric==='pedestrian'&&r.crossings?3:1}),sum=w.reduce((a,b)=>a+b,0);return w.map(x=>sum?x/sum:1/Math.max(1,w.length))}
const GREEN=12,YELLOW=3,ALL_RED=2;
function signalState(j,elapsed,group){let groups=j.signalGroups.filter(g=>g.enabled&&g.nodeId===group.nodeId&&g.movementIds?.length);if(!groups.includes(group))return 'off';let cycle=GREEN+YELLOW+ALL_RED,slot=Math.floor(elapsed/cycle)%groups.length,t=elapsed%cycle;if(groups[slot]!==group)return 'red';return t<GREEN?'green':t<GREEN+YELLOW?'yellow':'red'}
function fall(a,vehicle){a.fallen=true;a.fallTime=0;a.fallAngle=0;a.vx=Math.sin(vehicle.pose.yaw)*Math.min(3,vehicle.speed*.25);a.vz=Math.cos(vehicle.pose.yaw)*Math.min(3,vehicle.speed*.25);a.vy=Math.min(1.2,vehicle.speed*.08);a.floor=a.pose.y;a.speed=0;return a}
function advanceFall(a,dt){a.fallTime+=dt;a.fallAngle=Math.min(Math.PI/2,a.fallAngle+dt*3);a.pose={...a.pose,x:a.pose.x+a.vx*dt,z:a.pose.z+a.vz*dt,y:Math.max(a.floor,a.pose.y+a.vy*dt)};a.vy-=9.81*dt;if(a.pose.y<=a.floor&&a.vy<0)a.vy=0;let decay=Math.exp(-4*dt);a.vx*=decay;a.vz*=decay;}
const sizes={car:[1.8,4.4,1.5,12],bus:[2.55,12,3.2,10],truck:[2.5,8,3.4,9],motorcycle:[.78,2.1,1.55,12],bicycle:[.64,1.8,1.7,4],adult:[.55,.42,1.72,1.35],child:[.4,.32,1.15,1.1],elder:[.55,.48,1.55,.8],wheelchair:[.76,1.15,1.32,.9]};
// Vehicle/pedestrian dimensions are fixed; congestion compresses only preferred clearance.
const behavior={car:{gap:.55,free:2.0,T:1.25,a:1.6,b:2.5},bus:{gap:.8,free:2.8,T:1.7,a:.85,b:1.8},truck:{gap:.8,free:2.8,T:1.7,a:.9,b:2},motorcycle:{gap:.14,free:.85,T:.85,a:2,b:2.6},bicycle:{gap:.10,free:.65,T:.8,a:1.1,b:1.6},adult:{gap:.065,free:.48,T:.45,a:1.2,b:1.4},child:{gap:.065,free:.45,T:.5,a:1.1,b:1.3},elder:{gap:.08,free:.6,T:.7,a:.7,b:1},wheelchair:{gap:.12,free:.65,T:.65,a:.7,b:1}};
function desiredGap(type,speed,lead=0,target=12){let b=behavior[type]||behavior.car,t=clamp(speed/Math.max(.1,target),0,1),s0=b.gap+(b.free-b.gap)*t;return s0+Math.max(0,speed*b.T+speed*(speed-lead)/(2*Math.sqrt(b.a*b.b)))}
function idm(type,speed,target,gap=Infinity,lead=0){let b=behavior[type]||behavior.car;return b.a*(1-(speed/Math.max(.1,target))**4-(Number.isFinite(gap)?(desiredGap(type,speed,lead,target)/Math.max(.035,gap))**2:0))}
function clearance(a,b){return Math.min((behavior[a.type]||behavior.car).gap,(behavior[b.type]||behavior.car).gap)*.45+ .015}
// Reduced social-force: desired velocity, pair repulsion and corridor restoring force.
function socialForce(a,neighbors,dt){let yaw=a.pose.yaw,tx=Math.sin(yaw),tz=Math.cos(yaw),nx=Math.cos(yaw),nz=-Math.sin(yaw),f=0,front=0;for(let b of neighbors){if(b.metric!=='pedestrian'||Math.abs(b.pose.y-a.pose.y)>1)continue;let dx=a.pose.x-b.pose.x,dz=a.pose.z-b.pose.z,d=Math.hypot(dx,dz);if(d>2.5)continue;let rad=(a.width+b.width)/2,force=2.1*Math.exp(clamp((rad+.15-d)/.32,-8,2));let lateral=(dx*nx+dz*nz)/(d||1);if(Math.abs(lateral)<.03&&dx*tx+dz*tz<0)lateral=-.25;f+=force*lateral;front+=force*(dx*tx+dz*tz)/(d||1)}let max=Math.max(0,((a.route.corridorWidth||1.6)-a.width)/2-.06),bias=Math.min(max,a.route.path.baseOffset||0),offset=a.lateral||0,vel=clamp((a.lateralV||0)+dt*(f-2*offset-2.8*(a.lateralV||0)), -1,1);let next=clamp(offset+vel*dt,-max-bias,max-bias);return {offset:next,vel:next===offset?0:vel,target:clamp(a.target+front*.18,0,a.target)}}
function shiftPose(p,offset){return {...p,x:p.x+Math.cos(p.yaw)*offset,z:p.z-Math.sin(p.yaw)*offset}}
function narrowType(a){return a.type==='motorcycle'||a.type==='bicycle'}
function packingOffsets(width,bodyWidth){let margin=.10,space=width-2*margin,spacing=bodyWidth+.12,n=Math.min(3,Math.max(1,Math.floor((space+.12)/spacing)));return n===1?[0]:Array.from({length:n},(_,i)=>(i-(n-1)/2)*spacing)}
function mobilDecision({ownBefore,ownAfter,newFollowerBefore=0,newFollowerAfter=0,oldFollowerBefore=0,oldFollowerAfter=0,politeness=.25,threshold=.2,safeBrake=3}){return newFollowerAfter>=-safeBrake&&ownAfter-ownBefore+politeness*(newFollowerAfter-newFollowerBefore+oldFollowerAfter-oldFollowerBefore)>threshold}
function laneNeighbors(a,p,neighbors,width=a.width){let lead=null,follow=null,front=Infinity,rear=Infinity;for(let b of neighbors){if(b===a||b.metric==='pedestrian'||b.fallen||Math.abs(b.pose.y-p.y)>1.2||Math.cos(b.pose.yaw-p.yaw)<.9)continue;let dx=b.pose.x-p.x,dz=b.pose.z-p.z,along=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw),lat=Math.abs(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw));if(lat>Math.min(width*.48,(a.width+b.width)/2+.2))continue;let gap=Math.abs(along)-(a.length+b.length)/2;if(along>=0&&gap<front){lead=b;front=gap}else if(along<0&&gap<rear){follow=b;rear=gap}}return {lead,follow,front,rear}}
function collides(a,p,b,q,margin=clearance(a,b)){if(p.y+(a.fallen?.35:a.height)<=q.y||q.y+(b.fallen?.35:b.height)<=p.y)return false;let al=a.fallen?Math.max(a.height,a.length):a.length,bl=b.fallen?Math.max(b.height,b.length):b.length,dx=q.x-p.x,dz=q.z-p.z;if(Math.hypot(dx,dz)>(Math.hypot(a.width,al)+Math.hypot(b.width,bl))/2+margin)return false;for(let yaw of [p.yaw,q.yaw])for(let theta of [yaw,yaw+Math.PI/2]){let ax=Math.sin(theta),az=Math.cos(theta),ext=(u,v)=>Math.abs(Math.cos(theta-v.yaw))*(u.fallen?Math.max(u.height,u.length):u.length)/2+Math.abs(Math.sin(theta-v.yaw))*u.width/2;if(Math.abs(dx*ax+dz*az)>=ext(a,p)+ext(b,q)+margin)return false}return true}
// 0.930: conservative movement conflicts. Unknown geometry is never certified compatible.
// A round signal grants permission to attempt a movement. It does not
// certify any two paths as conflict-free. On a four-arm intersection,
// establish the order around the node before considering the two axes.
// Signal numbers, camera bearing and input order do not identify an axis.
function roundPhases(gs,items,lanes,allArms){
 const arms=allArms.map(g=>({id:g.id,yaw:lanes.get(g.laneIds?.[0])?.yaw}));
 const four=arms.length===4&&arms.every(g=>Number.isFinite(g.yaw));
 if(four)arms.sort((a,b)=>a.yaw-b.yaw);
 const index=new Map(arms.map((a,i)=>[a.id,i]));
 const directions=items.filter(x=>!x.m.roundaboutEntry&&!x.m.roundaboutThrough&&
   (x.m.turn==='through'||four&&(x.m.turn==='left'||x.m.turn==='right')));
 // A bend can lose the "through" tag at a change in way ID or street
 // name. Accept only an actual enabled continuation in BOTH directions,
 // within the same 0.8 rad bend limit as core's road-continuation test.
 // Do not relabel turns, restore restricted movements or bypass reservations.
 function continuation(m,src,dst){
   if(!m.points||m.points.length<2||
      !(Math.abs(src.points[1].y-dst.points[0].y)<=.6))return false;
   if(m.turn==='through')return true;
   const delta=Math.acos(clamp(Math.cos(src.yaw-dst.yaw),-1,1));
   return delta>=.5-1e-8&&delta<.8&&
     !src.turnTags?.some(tag=>tag&&tag!=='none');
 }
 function sameArm(inbound,outbound){
   return !inbound.roundabout&&!outbound.roundabout&&
     inbound.to===outbound.from&&
     Math.cos(inbound.yaw-outbound.yaw)<=-.985&&
     Math.abs(inbound.points[1].y-outbound.points[0].y)<=.6;
 }
 const axes=[];
 for(let i=0;i<directions.length;i++)for(const b of directions.slice(i+1)){
   const a=directions[i];
   if(a.group===b.group)continue;
   if(four&&Math.abs(index.get(a.group)-index.get(b.group))!==2)continue;
   const [u,v,w,x]=[a.m.fromLane,a.m.toLane,b.m.fromLane,b.m.toLane].map(k=>lanes.get(k));
   if(![u,v,w,x].every(l=>Number.isFinite(l?.yaw)&&l.points?.[0]&&l.points?.[1]))continue;
   // Both movements must arrive at the other approach's arm, on the same deck.
   if(!sameArm(u,x)||!sameArm(w,v)||!continuation(a.m,u,v)||!continuation(b.m,w,x))continue;
   const alignment=Math.cos(u.yaw-w.yaw);
   if(alignment>-.87||a.m.turn!=='through'||b.m.turn!=='through'){
     if(!four||alignment>=-Math.cos(.8)||[u,v,w,x].some(l=>l.oneway))continue;
     // A diagonal can be equidistant from two arms. Resolve that case
     // only if both movements are classified as through and neither
     // approach also has a through movement to a competing arm.
     const competitors=arms.filter(g=>g.id!==a.group&&g.id!==b.group&&
       Math.min(Math.cos(u.yaw-g.yaw),Math.cos(w.yaw-g.yaw))<=alignment+1e-8);
     if(competitors.length&&(a.m.turn!=='through'||b.m.turn!=='through'||
       directions.some(q=>q.m.turn==='through'&&(q.group===a.group||q.group===b.group)&&
         competitors.some(g=>Math.cos(g.yaw-lanes.get(q.m.toLane)?.yaw)<=-.985))))continue;
   }
   axes.push({a:a.group,b:b.group,error:1+alignment});
 }
 const partner=new Map;
 for(const {a,b} of axes.sort((a,b)=>a.error-b.error)){
   if(partner.has(a)||partner.has(b))continue;
   partner.set(a,b);partner.set(b,a);
 }
 const used=new Set,phases=[];
 for(const {id} of gs){
   if(used.has(id))continue;
   const groupIds=partner.has(id)?[id,partner.get(id)]:[id];
   groupIds.forEach(g=>used.add(g));
   const movementIds=items.filter(i=>groupIds.includes(i.group)&&i.m.turn!=='reverse').map(i=>i.id);
   if(movementIds.length)phases.push({id:'ROUND:'+groupIds.join('+'),groupIds,movementIds,kind:'round',protected:false});
 }
 return phases;
}
function phasePlan(j,dimensions={width:2.55,length:12,height:3.4},fixed=j.controlConfig?.fixedPhases||{}){
 const lanes=new Map(j.lanes.map(l=>[l.id,l])),moves=new Map(j.movements.filter(m=>m.enabled!==false&&lanes.get(m.fromLane)?.enabled!==false&&lanes.get(m.toLane)?.enabled!==false).map(m=>[m.id,m]));
 const groups=j.signalGroups.filter(g=>g.enabled&&g.movementIds?.length),nodes=[];
 for(const nodeId of new Set(groups.map(g=>g.nodeId))){const gs=groups.filter(g=>g.nodeId===nodeId),items=gs.flatMap(g=>g.movementIds.filter(id=>moves.has(id)).map(id=>({id,group:g.id,m:moves.get(id)}))),pairs=[],phases=[];
 const poses=new Map;for(const {id,m} of items){if(!m.points||m.points.length<2)continue;const p=path(m.points),a=lanes.get(m.fromLane),b=lanes.get(m.toLane);if(!a||!b||p.length<.01)continue;let q=[];for(const e of p.seg){let yaw=Math.atan2(e.b.x-e.a.x,e.b.z-e.a.z),prev=q.at(-1);if(prev){let angle=Math.atan2(Math.sin(yaw-prev.yaw),Math.cos(yaw-prev.yaw)),steps=Math.ceil(Math.abs(angle)/.06);for(let k=1;k<steps;k++)q.push({...e.a,yaw:prev.yaw+angle*k/steps})}let n=Math.max(1,Math.ceil(e.len/.4));for(let i=0;i<=n;i++){let f=i/n;q.push({x:e.a.x+(e.b.x-e.a.x)*f,y:e.a.y+(e.b.y-e.a.y)*f,z:e.a.z+(e.b.z-e.a.z)*f,yaw})}}poses.set(id,q)}
 function conflict(a,b){if(a.id===b.id||a.m.fromLane===b.m.fromLane||a.m.toLane===b.m.toLane)return true;let aa=poses.get(a.id),bb=poses.get(b.id);if(!aa?.length||!bb?.length)return true;
 // Swept OBB samples, with .45m margin for between-sample translation on curves.
 let l=lanes.get(a.m.fromLane),r=lanes.get(b.m.fromLane);if(!l||!r)return true;
 // Only certify non-adjacent approaches with opposing headings; curved movements still need sampled envelope separation.
 // Parallel lanes may share the same round green. Only distinct,
 // straight, non-overlapping footprints can also share a reservation.
 if(j.trafficMode==='permissive'&&a.group===b.group&&a.m.turn==='through'&&b.m.turn==='through'&&
    Math.cos(l.yaw-r.yaw)>.999&&[aa,bb].every(q=>q.every(x=>Math.abs(Math.sin(x.yaw-l.yaw))<.025)))
   return aa.some(x=>bb.some(y=>collides(dimensions,x,dimensions,y,.12)));
 let sameRoad=l.roadId===r.roadId||l.name&&l.name===r.name;let through=a.m.turn==='through'&&b.m.turn==='through';if(Math.cos(l.yaw-r.yaw)>(sameRoad&&through?-.80:-.94))return true;
 // A through pair must link the same two arms in reverse. Never rely on names,
 // signal order or just opposing incoming headings (forks can share those).
 if(through){
  const u=lanes.get(a.m.toLane),v=lanes.get(b.m.toLane);
  if(a.group===b.group||![l,r,u,v].every(x=>Number.isFinite(x?.yaw)))return true;
  if(Math.cos(l.yaw-v.yaw)>-.985||Math.cos(r.yaw-u.yaw)>-.985)return true;
 }
 let straight=through&&[aa,bb].every(q=>q.every(x=>Math.abs(Math.sin(x.yaw-q[0].yaw))<.025))&&Math.abs(Math.sin(l.yaw-r.yaw))<.025;return aa.some(x=>bb.some(y=>collides(dimensions,x,dimensions,y,straight?.12:.45)));}
 for(let i=0;i<items.length;i++)for(let k=i+1;k<items.length;k++)pairs.push({a:items[i].id,b:items[k].id,conflict:conflict(items[i],items[k])});
 if(j.trafficMode==='permissive'&&items.length){
   nodes.push({nodeId,phases:roundPhases(gs,items,lanes,j.signalGroups.filter(g=>g.nodeId===nodeId)),conflicts:pairs});
   continue;
 }
 const blocked=(a,b)=>a===b||pairs.find(p=>p.a===a&&p.b===b||p.a===b&&p.b===a)?.conflict!==false;
 if(!items.length){for(let g of gs)if(g.movementIds.some(id=>!j.movements.some(m=>m.id===id)))phases.push({id:g.id,groupIds:[g.id],movementIds:g.movementIds.slice(),kind:'legacy'});}
 else {
 // Keep the original PAIR IDs for saved timings. Cover every safe through
 // movement before considering alternate lane combinations for manual use.
 const throughs=items.filter(x=>x.m.turn==='through'),paired=new Set,alternates=[];
 for(let i=0;i<throughs.length;i++)for(let k=i+1;k<throughs.length;k++){
  const a=throughs[i],b=throughs[k];
  if(a.group===b.group||blocked(a.id,b.id))continue;
  const p={id:'PAIR:'+a.id+'+'+b.id,groupIds:[a.group,b.group],movementIds:[a.id,b.id],kind:'through',protected:true};
  if(!paired.has(a.id)&&!paired.has(b.id)){
   phases.push(p);paired.add(a.id);paired.add(b.id);
  }else alternates.push(p);
 }
 for(const p of alternates){
  if(p.movementIds.every(id=>paired.has(id)))p.manualOnly=true;
  phases.push(p);for(const id of p.movementIds)paired.add(id);
 }
 // A saved plan may explicitly exclude all pairs serving a movement. Only
 // those movements fall back to their old one-approach service, never an
 // additional unilateral green for a through movement already scheduled.
 const scheduled=new Set(phases.filter(p=>fixed[JSON.stringify([nodeId,p.id])]??!p.manualOnly).flatMap(p=>p.movementIds));
 for(const g of gs){
  const ids=items.filter(x=>x.group===g.id&&!scheduled.has(x.id));
  if(!ids.length)continue;
  const kind=ids.some(x=>x.m.turn==='through')?'approach':'turns';
  phases.push({id:g.id,groupIds:[g.id],movementIds:ids.map(x=>x.id),kind,protected:false});
 }
 let turns=items.filter(x=>x.m.turn!=='through');for(let a of turns)phases.push({id:a.group+':'+a.id,groupIds:[a.group],movementIds:[a.id],kind:a.m.turn,protected:true,manualOnly:true});for(let i=0;i<turns.length;i++)for(let k=i+1;k<turns.length;k++){let a=turns[i],b=turns[k];if(!blocked(a.id,b.id))phases.push({id:'TURN:'+a.id+'+'+b.id,groupIds:[...new Set([a.group,b.group])],movementIds:[a.id,b.id],kind:'turn',protected:true,manualOnly:true})}
 }
 nodes.push({nodeId,phases,conflicts:pairs});}return nodes;
}
// Queue-based teaching controllers: detector samples only; execution always uses shared safety state machine.
const advancedModes=['maxpressure','mpc'];const automaticModes=['actuated',...advancedModes];
function normalizeStrategy(v={}){let n=(k,d,min,max)=>Number.isFinite(+v[k])?clamp(+v[k],min,max):d;return {horizon:n('horizon',45,10,120),decision:n('decision',5,2,15),saturation:n('saturation',.48,.1,1.5),pedSaturation:n('pedSaturation',1.3,.2,4),downWeight:n('downWeight',1,0,4),pedWeight:n('pedWeight',1.5,.1,5),fairWeight:n('fairWeight',.03,0,1),switchCost:n('switchCost',3,0,30)}}
function pressureScores(phases,measurements,blocked=[],config={}){let c=normalizeStrategy(config),group=new Map;for(let m of measurements){if(!group.has(m.id))group.set(m.id,[]);group.get(m.id).push(m)}return phases.map(p=>{let score=0,up=0,down=0,predicted=0;for(let id of p.serviceIds){let ms=group.get(id)||[],q=ms.filter(m=>m.queued||m.eta<=.5).length,d=Math.max(0,...ms.map(m=>m.downstream||0)),eta=ms.filter(m=>!m.queued&&m.eta>0&&m.eta<=c.horizon).length;up+=q;down+=d;predicted+=eta;if(blocked.includes(id))continue;let ped=id.startsWith('ped:');score+=(ped?c.pedSaturation:c.saturation)*((ped?c.pedWeight:1)*q-c.downWeight*d)+c.fairWeight*Math.max(0,...ms.map(m=>m.wait||0));}return {id:p.id,score,up,down,predicted}})}
// Bounded beam search of finite-horizon queue evolution. Each stage has green service, arrivals, and switch lost time.
function predictivePlan(phases,measurements,blocked=[],config={},active=null,limits={}){
 let c=normalizeStrategy(config),ids=[...new Set(phases.flatMap(p=>p.serviceIds))],index=new Map(ids.map((id,i)=>[id,i])),n=ids.length,dt=c.decision,steps=Math.ceil(c.horizon/dt),queues=Array(n).fill(0),arrivals=Array.from({length:steps},()=>Array(n).fill(0)),space={},exit=ids.map(id=>'unmapped:'+id),lane=ids.slice(),age=Array(n).fill(0),forecast=[];
 for(let m of measurements){let i=index.get(m.id);if(i===undefined)continue;exit[i]=m.exitLane||exit[i];lane[i]=m.lane||lane[i];if(m.queued||m.eta<=0)queues[i]++;else if(m.eta<=c.horizon){let k=Math.min(steps-1,Math.floor(m.eta/dt));arrivals[k][i]++;forecast.push({movement:m.id,eta:m.eta,pedestrian:!!m.ped});}if(m.free!=null)space[exit[i]]=Math.min(space[exit[i]]??Infinity,Math.floor(m.free/Math.max(1,m.length||5)));age[i]=Math.max(age[i],m.wait||0)}
 let denied=new Set(blocked),candidates=phases.filter(p=>p.serviceIds.some(id=>!denied.has(id)&&(space[exit[index.get(id)]]??Infinity)>0));if(!candidates.length)return {id:null,cost:0,sequence:[],predicted:0,arrivalBins:[]};
 let beam=[{q:queues,space,phase:active,hold:limits.age||0,lost:limits.lost||0,cost:0,seq:[]}];for(let t=0;t<steps;t++){let next=[];for(let b of beam)for(let p of candidates){let changed=b.phase!==p.id;if(changed&&b.phase!=null&&(b.hold<(limits.min||5)||b.lost>0))continue;if(!changed&&b.hold>=(limits.max||35)&&candidates.length>1)continue;let slice=Math.min(dt,c.horizon-t*dt),lost=changed?(b.phase==null?2:5):b.lost,service=Math.max(0,slice-lost),q=b.q.map((v,i)=>v+arrivals[t][i]),free={...b.space},served=0,laneBudget={};
 for(let id of p.serviceIds){let i=index.get(id);if(i===undefined||denied.has(id))continue;let cap=service*(id.startsWith('ped:')?c.pedSaturation:c.saturation),budget=laneBudget[lane[i]]??cap,out=Math.min(q[i],budget,free[exit[i]]??Infinity);q[i]-=out;laneBudget[lane[i]]=budget-out;if(free[exit[i]]!=null)free[exit[i]]-=out;served+=out;}
 let cost=b.cost+q.reduce((s,x,i)=>s+x*slice*(ids[i].startsWith('ped:')?c.pedWeight:1)*(1+c.fairWeight*Math.min(age[i],120)/10),0)+(changed?c.switchCost:0)-served*.1;next.push({q,space:free,phase:p.id,hold:changed?service:b.hold+service,lost:Math.max(0,lost-slice),cost,seq:[...b.seq,p.id]})}if(!next.length)break;next.sort((a,b)=>a.cost-b.cost||String(a.phase).localeCompare(String(b.phase)));beam=next.slice(0,12)}let b=beam[0];return {id:b.seq[0]??active,cost:b.cost,sequence:b.seq,predicted:forecast.length,arrivalBins:arrivals.map((a,k)=>({from:k*dt,to:Math.min(c.horizon,(k+1)*dt),vehicles:a.reduce((v,x,i)=>v+(ids[i].startsWith('ped:')?0:x),0),pedestrians:a.reduce((v,x,i)=>v+(ids[i].startsWith('ped:')?x:0),0)})),forecast:forecast.slice(0,500)}}
const DEFAULT_MIX={car:73,motorcycle:17,truck:7,bus:3};
const PED_MIX={adult:72,child:12,elder:12,wheelchair:4};function normalizePedMix(mix){let v=Object.fromEntries(Object.keys(PED_MIX).map(k=>[k,Math.max(0,Math.min(10000,Number(mix?.[k]??PED_MIX[k])||0))])),sum=Object.values(v).reduce((a,b)=>a+b,0);return sum?Object.fromEntries(Object.entries(v).map(([k,v])=>[k,v/sum])):normalizePedMix(PED_MIX)}
function normalizeMix(mix){let w=Object.fromEntries(Object.keys(DEFAULT_MIX).map(k=>[k,Math.max(0,Math.min(10000,Number(mix?.[k]??DEFAULT_MIX[k])||0))])),sum=Object.values(w).reduce((a,b)=>a+b,0);return sum?Object.fromEntries(Object.entries(w).map(([k,v])=>[k,v/sum])):normalizeMix(DEFAULT_MIX)}
// Explicit experiment modes. Legacy callers without a mode keep historical behavior.
// Several OSM segments (and sometimes an inferred stripe) may describe a
// single walk. Sort on the route, never by map insertion order. A refuge only
// splits the walk when there is actually space to stop off the roadway.
function crossingRuns(p,links,area,step,margin,refuge){
 const intervals=[];
 for(const link of links){
   let start=Infinity,end=-Infinity;
   for(const e of p.seg){
     const n=Math.ceil(e.len/step);
     for(let k=0;k<=n;k++){
       const q=Area.lerp(e.a,e.b,k/n);
       if(!crossingContains(q,link,margin)||!area.onRoad(q))continue;
       const d=e.start+e.len*k/n;
       start=Math.min(start,d);end=Math.max(end,d);
     }
   }
   if(end>=start)intervals.push({start,end,link});
 }
 const runs=[];
 for(const x of intervals.sort((a,b)=>a.start-b.start||b.end-a.end)){
   const prev=runs.at(-1);
   if(!prev||x.start-prev.end>refuge){
     runs.push({...x,members:[x.link]});
   }else{
     prev.end=Math.max(prev.end,x.end);
     prev.members.push(x.link);
   }
 }
 return runs;
}
function crossingRoutes(j,network){
 const crossings=crossingLinks(j),area=Area?.build(j),out=new Map();
 for(const e of j.pedestrianEntries||[]){
   const routes=[];
   for(const r of network.get(e.id)||[]){
     if(!r.crossings)continue;
     const p=r.path,runs=crossingRuns(p,crossings,area,.25,0,1.45);
     for(const [i,{start,end,link:l,members}] of runs.entries()){
       if(end-start<.6)continue;
       const curb=q=>!area.onRoad(q)&&!members.some(t=>crossingContains(q,t,.35))&&area.allowed(q,.36);
       let lo=null,hi=null;
       for(let d=Math.max(i?runs[i-1].end+.6:0,start-5);d<start-.3;d+=.25){
         if(curb(pose(p,d))){lo=d;break}
       }
       for(let d=Math.min(runs[i+1]?runs[i+1].start-.6:p.length,end+5);d>end+.3;d-=.25){
         if(curb(pose(p,d))){hi=d;break}
       }
       if(lo==null||hi==null)continue;
       const pts=[pose(p,lo),...p.seg.filter(x=>x.start+x.len>lo&&x.start+x.len<hi).map(x=>x.b),pose(p,hi)];
       const short=path(pts);
       if(short.length<2)continue;
       const candidate={...r,path:short,buildingId:undefined,local:true,crossings:1,crossingId:l.id};
       if(!routes.some(x=>x.crossingId===l.id&&distance(x.path.points[0],pts[0])<1))routes.push(candidate);
       break;
     }
   }
   out.set(e.id,routes);
 }
 return out;
}
function modePedestrianNetwork(j,mode){if(mode==='none')return new Map();let n=pedestrianNetwork(j);return mode==='crossing'?crossingRoutes(j,n):n;}
function create(j,settings={}){const pedestrianMode=['full','crossing','none'].includes(settings.pedestrianMode)?settings.pedestrianMode:'legacy';if(pedestrianMode!=='legacy'&&(j.portals?.length||j.pedestrianLinks?.some(l=>l.portal))){j={...j,portals:[],pedestrianEntries:j.pedestrianEntries.filter(e=>!e.buildingId),pedestrianExits:j.pedestrianExits.filter(e=>!e.buildingId),pedestrianLinks:j.pedestrianLinks.filter(l=>!l.portal)}}let detourBudget=0,walkArea=pedestrianMode==='none'?null:Area?.build(j),indoor=new Map,indoorEntered=0,indoorDeparted=0,seed=(settings.seed||417)>>>0,agents=[],backlog=new Map,serial=0,elapsed=0,done=0,spawned=0,requested=0,unroutable=0,unfit=0,wait=0,blocked=0,yieldSteps=0,incidents=0,laneChanges=0,completedByEntry=new Map,reservations=new Map,pendingTypes=new Map,vehicleCounts={attempted:{},spawned:{},unfit:{}},allRedSince=new Map,holderProgress=new Map,vehicleRoutes=routeNetwork(j),pedRoutes=modePedestrianNetwork(j,pedestrianMode),hour=settings.hour??7.5,day=settings.day||'weekday',scenario=settings.scenario||'auto';function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}const arrivalStreams=new Map;function arrivalRand(key){let v=arrivalStreams.get(key);if(v===undefined){v=(settings.seed||417)>>>0;for(let c of key)v=Math.imul(v^c.charCodeAt(0),16777619)>>>0}v=(Math.imul(1664525,v)+1013904223)>>>0;arrivalStreams.set(key,v);return v/4294967296}function pick(a,w){let v=rand();for(let i=0;i<a.length;i++){v-=w[i];if(v<=0)return a[i]}return a.at(-1)}
const portals=new Map((j.portals||[]).map(p=>[p.buildingId,p]));for(let p of portals.values())indoor.set(p.buildingId,[]);
const facilities=(j.signalGroups||[]).filter(g=>g.position&&g.facilityCollider).map(g=>({id:'pole:'+g.id,group:g,type:'signal',...g.facilityCollider,pose:{...g.position,yaw:g.faceYaw||0},speed:0,metric:'facility'}));const alternativeCache=new Map();let laneIndex=new Map(j.lanes.map(l=>[l.id,l]));let edgeLanes=new Map;for(let l of j.lanes){if(!edgeLanes.has(l.edgeIndex))edgeLanes.set(l.edgeIndex,[]);edgeLanes.get(l.edgeIndex).push(l)}
// Keep one OD weight per exit, regardless of how many lanes serve it.
// Only use lane alternatives after choosing the destination. The same filtered
// graph drives entry and subsequent MOBIL changes, so a lane change cannot
// bypass a motorcycle restriction or a required indirect turn.
const useLaneChoices=j.trafficMode==='permissive'||j.metadata?.widenRoads===true;
const pendingDestinations=new Map;
function laneRank(l){return l.laneIndex??(edgeLanes.get(l.edgeIndex)?.indexOf(l)??0)}
function laneCount(l){return l.laneCount??edgeLanes.get(l.edgeIndex)?.length??1}
function laneGraph(moto){
 const key=moto?'@motorcycle':'@general';
 if(alternativeCache.has(key))return alternativeCache.get(key);
 const allowed=l=>{
   if(!moto)return true;
   if(l.motorcycleAllowed===false)return false;
   if(j.metadata?.country!=='TWN'||l.drivingSide!=='right'||l.motorcycleExplicit||
      laneCount(l)<=2||l.roundabout)return true;
   // Ordinary unseparated roads only. Keep the two outside lanes on
   // two-way streets and the edge lanes on one-way streets.
   const i=laneRank(l),n=laneCount(l);
   return l.oneway?i===0||i===n-1:i>=n-2;
 };
 const lanes=j.lanes.filter(allowed);
 function legal(m){
   const from=laneIndex.get(m.fromLane),to=laneIndex.get(m.toLane);
   if(!from||!to||!allowed(from)||!allowed(to))return false;
   if(moto&&(m.motorcycleAllowed===false||m.turn==='left'&&
     (from.twoStageLeft||from.motorcycleLeftAllowed===false)))return false;
   if(!m.isJunction||from.roundabout||laneCount(from)<=1||
      from.turnTags?.some(t=>t&&t!=='none'))return true;
   // Without signed turning lanes use the near-side lane for a near-side
   // turn and the median lane for a far-side turn.
   if(m.turn!=='left'&&m.turn!=='right')return true;
   const near=m.turn===(from.drivingSide==='left'?'left':'right');
   return laneRank(from)===(near?laneCount(from)-1:0);
 }
 function cost(m){
   const from=laneIndex.get(m.fromLane),to=laneIndex.get(m.toLane);
   const desired=m.turn==='through'?laneRank(from):
     m.turn===(to.drivingSide==='left'?'left':'right')?laneCount(to)-1:0;
   return Math.abs(laneRank(to)-desired);
 }
 // Prefer the continuation in the same lane instead of tracing diagonally
 // across parallel streams. No new connector is created.
 const movements=j.movements.filter(legal).sort((a,b)=>cost(a)-cost(b));
 const graph={...j,lanes,movements};
 alternativeCache.set(key,graph);return graph;
}
function alternative(l,exitId,type){
 const moto=useLaneChoices&&type==='motorcycle';
 const key=(moto?'m:':'v:')+l.id+':'+exitId;
 if(!alternativeCache.has(key)){
   const id='change:'+l.id,entry={id,laneIds:[l.id],roadCode:'__lane_change__'};
   const q={...(useLaneChoices?laneGraph(moto):j),entryPoints:[entry],exitPoints:j.exitPoints.filter(e=>e.id===exitId)};
   alternativeCache.set(key,routeNetwork(q).get(id)?.[0]||null);
 }
 return alternativeCache.get(key);
}
function chooseEntryLane(e,base,id,width,length,height){
 const body={type:id,width,length,height};
 let best=null,score=Infinity,feasible=false;
 for(const laneId of e.laneIds||[]){
   const lane=laneIndex.get(laneId);
   if(!lane||lane.enabled===false)continue;
   const route=alternative(lane,base.exitId,id);
   if(!route||route.moves.length!==base.moves.length||route.minWidth<width+.1||
      route.path.length<length+1||vehicleBlocks({...body,route}).some(b=>b.start<=length/2+.25&&b.end>=length/2))continue;
   // Compare queued metres. A free outer lane is preferred by two-wheelers,
   // but an adjacent free lane can absorb a queue. Never force a blocked spawn.
   const rank=laneRank(lane),n=laneCount(lane),outer=n-1-rank;
   let cost=id==='motorcycle'||id==='bicycle'?4*outer:rank;
   feasible=true;
   const start=pose(route.path,length/2);
   const busy=p=>agents.some(b=>collides(body,p,b,b.pose))||
     facilities.some(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(body,p,b,b.pose,.02));
   if(busy(start)){
     if(!narrowType(body)||!packingOffsets(lane.width,width).some(off=>!busy(shiftPose(start,off))))continue;
     cost+=6;
   }
   for(const b of agents){
     if(b.metric!=='pedestrian'&&b.route.spans?.some(span=>span.id===laneId&&
       b.progress>=span.start&&b.progress<=span.end)){
       cost+=(b.length+.5)*(b.speed<1?1:.25);
     }
   }
   if(cost<score){score=cost;best=route}
 }
 // Return false when there is a legal path but every launch position is busy.
 return feasible?(best||false):null;
}
function considerLaneChange(a,neighbors){if(a.metric==='pedestrian'||a.fallen||Math.abs(a.lateral||0)>.05||a.speed<.6||a.laneChangeAt>elapsed||!a.route.spans?.length)return false;a.laneChangeAt=elapsed+1.5;let span=a.route.spans.find(s=>a.progress>=s.start+.05&&a.progress<=s.end-.05),l=span&&laneIndex.get(span.id);if(!l||l.roundabout||l.enabled===false)return false;let onSpan=a.progress-span.start,remain=span.end-a.progress,changeLength=Math.max(8,a.speed*2.4);if(remain<changeLength+Math.max(8,a.speed*2)||onSpan<1||(a.route.zones||[]).some(z=>(z.stop??z.start)>=a.progress&&(z.stop??z.start)-a.progress<changeLength+a.length+5))return false;let choices=(edgeLanes.get(l.edgeIndex)||[]).filter(q=>q.id!==l.id&&q.enabled!==false&&q.width>=a.width+.1&&Math.abs(Number(q.id.split('-').at(-1))-Number(l.id.split('-').at(-1)))===1);if(!choices.length)return false;let own=laneNeighbors(a,a.pose,neighbors,l.width),ownBefore=idm(a.type,a.speed,a.target,own.front,own.lead?.speed||0);for(let q of choices){let alt=alternative(q,a.route.exitId,a.type);if(!alt||useLaneChoices&&alt.zones.length!==a.route.zones.filter(z=>z.end>=a.progress).length||alt.minWidth<a.width+.1)continue;
 // Each lane change replaces the travelled prefix of the route. Its new
 // span starts at the END of the merge, not the start of the road. A
 // subsequent merge must locate the vehicle on the actual target lane.
 const first=alt.spans[0],seg=alt.path.seg[0];
 if(!seg||first?.id!==q.id||seg.len+.01<first.end)continue;
 const {x,y,z}=a.pose;
 const dx=seg.b.x-seg.a.x,dy=seg.b.y-seg.a.y,dz=seg.b.z-seg.a.z;
 const projected=((x-seg.a.x)*dx+(y-seg.a.y)*dy+(z-seg.a.z)*dz)/seg.len;
 const distanceAlong=Math.abs(projected-onSpan)<1e-6?onSpan:projected;
 if(!Number.isFinite(distanceAlong)||distanceAlong<0||
    first.end<=distanceAlong+changeLength+a.length||
    alt.zones.some(z=>(z.stop??z.start)<distanceAlong+changeLength+a.length+5))continue;
 let tp=pose(alt.path,distanceAlong),other=laneNeighbors(a,tp,neighbors,q.width);if(other.front<Math.max(.4,a.speed*.55)||other.rear<Math.max(.4,(other.follow?.speed||0)*.55))continue;let ownAfter=idm(a.type,a.speed,a.target,other.front,other.lead?.speed||0),newAfter=other.follow?idm(other.follow.type,other.follow.speed,other.follow.target,other.rear,a.speed):0,newBefore=other.follow?idm(other.follow.type,other.follow.speed,other.follow.target,other.rear+a.length+other.front,other.lead?.speed||0):0,oldBefore=own.follow?idm(own.follow.type,own.follow.speed,own.follow.target,own.rear,a.speed):0,oldAfter=own.follow?idm(own.follow.type,own.follow.speed,own.follow.target,own.rear+a.length+own.front,own.lead?.speed||0):0;if(!mobilDecision({ownBefore,ownAfter,newFollowerBefore:newBefore,newFollowerAfter:newAfter,oldFollowerBefore:oldBefore,oldFollowerAfter:oldAfter}))continue;if(vehicleBlocks(a).some(b=>b.end>=a.progress-.5&&b.start<=a.progress+changeLength+.5))continue;let points=[a.pose];for(let k=1;k<=Math.ceil(changeLength/.5);k++){let t=k/Math.ceil(changeLength/.5),u=t*t*(3-2*t),old=pose(a.route.path,a.progress+changeLength*t),next=pose(alt.path,distanceAlong+changeLength*t);points.push({x:old.x*(1-u)+next.x*u,z:old.z*(1-u)+next.z*u,y:old.y*(1-u)+next.y*u})}let cut=distanceAlong+changeLength,transition=path(points),delta=transition.length-cut;// Reject a backward segment even on irregular geometry, before
 // mutating the vehicle's route. The previous legal path remains usable.
 if(points.some((p,i)=>i&&((p.x-points[i-1].x)*dx+(p.z-points[i-1].z)*dz<=0)))continue;
 if(points.some((p,i)=>i&&neighbors.some(b=>collides(a,{...p,yaw:Math.atan2(p.x-points[i-1].x,p.z-points[i-1].z)},b,b.pose,clearance(a,b)))))continue;if((a.route.crosswalks||[]).some(c=>c.d>=a.progress-2&&c.d<=a.progress+changeLength+2)||(alt.crosswalks||[]).some(c=>c.d>=distanceAlong-2&&c.d<=cut+2))continue;for(let e of alt.path.seg)if(e.start+e.len>cut+1e-5)points.push(e.b);let p=path(points);a.route={...alt,path:p,zones:alt.zones.filter(z=>z.start>=cut).map(z=>({...z,start:z.start+delta,end:z.end+delta,...(z.stop!=null?{stop:z.stop+delta,baseStop:z.baseStop+delta}:{})})),spans:alt.spans.filter(z=>z.end>cut).map(z=>({...z,start:Math.max(transition.length,z.start+delta),end:z.end+delta})),crosswalks:crossingDistances(p,crossingLinks(j))};a.progress=0;a.laneChangeAt=elapsed+Math.max(5,changeLength/Math.max(1,a.speed)+3);laneChanges++;return true}return false}
const crossingGeometry=crossingLinks(j),blockCache=new WeakMap;
function vehicleBlocks(a){let w=a.width;if(narrowType(a)){for(let span of a.route.spans||[]){let lane=laneIndex.get(span.id);if(lane)w=Math.max(w,Math.min(lane.width||w,a.width+2*(a.width+.12)))}}let key=[a.type,a.length,w].join(':'),cache=blockCache.get(a.route);if(!cache){cache=new Map;blockCache.set(a.route,cache)}if(!cache.has(key))cache.set(key,crossingBlocks(a.route,crossingGeometry,a,w));return cache.get(key)}
function approachFor(a,z){let d=(z.stop??z.start)-a.length/2-.3;for(let b of vehicleBlocks(a))if(d>=b.start-.3&&d<=b.end+.35)d=Math.min(d,b.start-.25);return d}
function clearanceEnd(a,z){let end=z.end+a.length/2+.4;for(let b of vehicleBlocks(a))if(b.start<=end+.5&&b.end>end&&b.end>=z.start)end=b.end+.4;return end}
// A movement can contain several cars. Each tail must clear before the next phase.
const reservationKey=(z,a)=>JSON.stringify([z.nodeId,z.movementId,a.id]);
const brakingForYellow=new WeakMap;
const departures=new WeakMap;
// Use one path for the admission sweep and the actual departure. Preserve
// the packed position until the rear clears the adjacent stopped rider.
// If the approach is too short to merge, keep the conservative centre check.
function departurePath(a,z,approach){
 if(!narrowType(a)||!a.lateral)return null;
 const old=departures.get(a);
 if(old?.zone===z)return old;
 const hold=Math.max(approach,a.progress)+Math.max(a.length+.25,2.4);
 if(z.start-hold<Math.max(1,Math.abs(a.lateral)*2.5))return null;
 return {zone:z,offset:a.lateral,hold,end:z.start};
}
function departureOffset(plan,d){
 return plan?plan.offset*clamp((plan.end-d)/(plan.end-plan.hold),0,1):0;
}
// The preview begins at (or just beyond) the current pose. A rider on
// the inside of a bend can clear the car on the rider's longitudinal
// axis even when the car's own axis alone suggests insufficient room.
// Keep a *single* separating axis from the current pose to this sample.
// A closing gap, side intrusion, crossing vehicle or turn still has to
// satisfy the full preview buffer. The normal swept collision test remains.
function openingOnAxis(a,p,q,b,r,yaw,gap){
 const x=Math.sin(yaw),z=Math.cos(yaw);
 const extent=(v,angle)=>(Math.abs(Math.cos(angle))*v.length+Math.abs(Math.sin(angle))*v.width)/2;
 const initial=(p.x-r.x)*x+(p.z-r.z)*z-extent(a,p.yaw-yaw)-extent(b,r.yaw-yaw);
 if(initial<=0||initial>=.12)return false;
 // Diagonal clearance can be certified by the same bounding circles
 // used by the integrator, even when this projection is shorter.
 if(initial<gap&&collides(a,p,b,r,gap))return false;
 const advance=(q.x-p.x)*x+(q.z-p.z)*z;
 return advance>=-1e-9&&advance+extent(a,p.yaw-yaw)>=extent(a,q.yaw-yaw)-1e-9;
}
function packedGap(a,q,b,z){
 const p=a.pose,r=b.pose;
 if(b.metric!=='pedestrian'&&!b.fallen&&!a.fallen&&p&&
    (narrowType(a)||narrowType(b))&&Math.cos(q.yaw-p.yaw)>.999999&&
    Math.cos(p.yaw-r.yaw)>.90){
   const safe=clearance(a,b);
   if(openingOnAxis(a,p,q,b,r,p.yaw,safe)||
      openingOnAxis(a,p,q,b,r,r.yaw,safe))return Math.min(.12,safe);
 }
 // Two riders abreast on one incoming lane remain offset until the
 // leader clears the row. A curved approach changes yaw between samples.
 // Check the actual oriented bodies with the running margin, even there.
 if(z&&narrowType(a)&&narrowType(b)&&!b.fallen&&b.speed<.2&&
    Math.cos(p.yaw-r.yaw)>.98&&Math.cos(q.yaw-r.yaw)>.96){
   const dx=p.x-r.x,dz=p.z-r.z;
   const lateral=Math.abs(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw));
   const along=Math.abs(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw));
   if(lateral>=(a.width+b.width)/2&&along<(a.length+b.length)/2){
     const lane=movementById.get(z.movementId)?.fromLane;
     if(lane&&b.route.zones?.some(t=>t.nodeId===z.nodeId&&b.progress<t.start&&
        movementById.get(t.movementId)?.fromLane===lane))return clearance(a,b);
   }
 }
 // Parallel, side-by-side two-wheelers retain the packing allowance.
 if(!narrowType(a)||!narrowType(b)||b.speed>=.2||Math.cos(q.yaw-b.pose.yaw)<.99999)return .12;
 const offset=(q.x-b.pose.x)*Math.cos(q.yaw)-(q.z-b.pose.z)*Math.sin(q.yaw);
 const gap=clearance(a,b);
 return Math.abs(offset)>=(a.width+b.width)/2+gap-1e-7?gap:.12;
}
function heldKey(key){let a=agents.find(a=>a.id===reservations.get(key)),z=a?.route.zones?.find(z=>reservationKey(z,a)===key&&a.progress<=clearanceEnd(a,z));return a&&z?{a,z}:null}
function heldZones(node){return [...reservations.keys()].map(heldKey).filter(h=>h&&h.z.nodeId===node)}
function heldZone(node){return heldZones(node)[0]||null}
function committed(a,z){
 // Buffer before the paint is for braking only. Release an advance booking
 // on yellow unless the bumper has crossed, or we must clear a zebra.
 const line=(z.stop??z.start)-a.length/2;
 if(a.progress>line+1e-7)return true;
 const approach=approachFor(a,z);
 return approach<line-.3-1e-6&&a.progress>=approach+.25-1e-7;
}
// Returns the rear bumper of a moving leader in this route's coordinates.
// Trips may have different starting points but share the same lane connector.
function leaderRear(a,z,b){
 if(b===a||b.metric==='pedestrian'||b.fallen||b.speed<.2||!(b.target>0))return Infinity;
 const other=b.route.zones?.find(q=>q.nodeId===z.nodeId&&q.movementId===z.movementId);
 if(!other)return Infinity;
 const rear=z.start+(b.progress-other.start)-b.length/2;
 return rear>=a.progress+a.length/2+clearance(a,b)?rear:Infinity;
}
function exitRoom(a,z,clear,leaders){
 // Check storage for the whole queue, including a car that has just
 // released its reservation but has yet to leave room for the next one.
 let end=clear+Math.max(.6,(behavior[a.type]?.gap||.55)+.1);
 const ahead=[];
 for(const b of agents){
   const rear=leaderRear(a,z,b);
   if(Number.isFinite(rear))ahead.push({rear,b});
 }
 ahead.sort((l,r)=>l.rear-r.rear);
 for(const {rear,b} of ahead){
   if(rear>end+a.length/2+.12||end>=terminal(a))break;
   leaders.add(b);
   end+=b.length+(behavior[b.type]?.gap||.55);
 }
 return Math.min(terminal(a),end);
}
function yellowCap(a,z,d,dt,color){
 if(d<=0||a.speed<=0)return Infinity;
 if(color==='yellow'&&d<=Math.max(35,3*a.speed+a.speed*a.speed/6))
   brakingForYellow.set(a,z);
 if(brakingForYellow.get(a)!==z)return Infinity;
 // Begin braking this tick. Preserve that profile through all-red and red.
 // The very last substep is clipped to the stand-off by the position gate.
 return d<=a.speed*dt?a.speed:a.speed-a.speed*a.speed*dt/(2*d);
}
// A single stateful phase controller for fixed and manual strategies. Actions request a phase, never write lamps.
const phaseNodes=new Map,usedModes=new Set,phaseEvents=[],trafficEvents=[],eventLog=[],performance={},initialBaseline=settings.baseline||null;let baseline=initialBaseline;let signalMode=['manual',...automaticModes].includes(settings.signalMode)?settings.signalMode:'fixed',vehicleMix=normalizeMix(settings.vehicleMix||j.controlConfig?.vehicleMix),pedMix=normalizePedMix(settings.pedMix||j.controlConfig?.pedMix),timings={...(j.controlConfig?.timings||{}),...(settings.timings||{})},plan=[],planKey='';
let detectorSettings={...(j.controlConfig?.detectors||{}),...(settings.detectors||{})},pedPolicies={...(j.controlConfig?.pedPolicies||{}),...(settings.pedPolicies||{})},fixedPhases={...(j.controlConfig?.fixedPhases||{}),...(settings.fixedPhases||{})},hurry=settings.hurry!==false,detectors=new Map;
const detectorConfig=node=>normalizeDetector(detectorSettings[node]);let strategySettings=normalizeStrategy(settings.strategy||j.controlConfig?.strategy),strategyDiagnostics=new Map,strategyLog=[];function setStrategy(v){strategySettings=normalizeStrategy({...strategySettings,...v});strategyDiagnostics.clear();return {...strategySettings}}
function setDetector(node,values){detectorSettings[node]=normalizeDetector({...detectorSettings[node],...values});detectors.delete(node);return detectorConfig(node)}
function setPedPolicy(id,v){if(!['auto','shared','dedicated'].includes(v))return false;if(v==='auto')delete pedPolicies[id];else pedPolicies[id]=v;return true}
usedModes.add(signalMode);
const enabledGroups=node=>j.signalGroups.filter(g=>g.enabled&&g.nodeId===node&&g.movementIds?.length);
const walkAvailable=node=>pedestrianMode!=='none'&&crossingGeometry.some(l=>crossingPolicy(l,pedPolicies)!=='off'&&pedestrianNodes(l).includes(node));
const nodePlan=node=>plan.find(n=>n.nodeId===node);
const phaseFor=(node,id)=>nodePlan(node)?.phases.find(p=>p.id===id);
const fixedEnabled=(node,p)=>p.kind==='round'?true:fixedPhases[JSON.stringify([node,p.id])]??!p.manualOnly;
function setPhaseEnabled(node,id,on){let p=phaseFor(node,id);if(!p||p.kind==='round')return false;let k=JSON.stringify([node,id]);if(!on){let remain=nodePlan(node).phases.filter(q=>q.id!==id&&fixedEnabled(node,q));if(!remain.length||p.movementIds.some(id=>!remain.some(q=>q.movementIds.includes(id))))return false;}fixedPhases[k]=!!on;
 if(on&&p.kind==='through'&&nodePlan(node).phases.some(q=>q.kind==='approach'&&q.movementIds.some(id=>p.movementIds.includes(id)))){
  // Re-enabling a pair in a legacy plan retires its one-sided fallback.
  planKey='';refreshPlan();
 }
 return true}
const compatible=(node,a,b)=>a!==b&&nodePlan(node)?.conflicts.some(p=>(p.a===a&&p.b===b||p.a===b&&p.b===a)&&!p.conflict);
const greenTime=(node,id)=>Math.max(id==='@walk'?7:5,Math.min(180,Number(timings[JSON.stringify([node,id])])||GREEN));
function logPhase(node,kind,group=null){phaseEvents.push({time:Math.round(elapsed*10)/10,nodeId:node,kind,group});if(phaseEvents.length>10000)phaseEvents.shift()}
function refreshPlan(initial=false){let key=JSON.stringify([j.signalGroups.map(g=>[g.id,g.enabled,g.movementIds]),j.movements.map(m=>[m.id,m.enabled]),j.lanes.map(l=>[l.id,l.enabled])]);if(key===planKey)return;planKey=key;let dims={width:2.55,length:12,height:3.4};for(let id of ['car','bus','truck','motorcycle','bicycle']){let c;try{c=settings.model?.(id)?.collider}catch{}if(c){dims.width=Math.max(dims.width,c.width);dims.length=Math.max(dims.length,c.length);dims.height=Math.max(dims.height,c.height)}}plan=phasePlan(j,dims,fixedPhases);for(let n of plan){let first=(n.phases.find(q=>fixedEnabled(n.nodeId,q))||n.phases[0])?.id;if(!first)continue;let p=phaseNodes.get(n.nodeId);if(!p)phaseNodes.set(n.nodeId,{stage:initial?'green':'red',active:initial?first:null,target:first,since:elapsed,clearSince:null,last:first,blocked:null});else if(!initial){p.stage='red';p.active=null;p.target=first;p.since=elapsed;p.clearSince=null;logPhase(n.nodeId,'topology-all-red')}}}
refreshPlan(true);
function phaseState(g,movementId){if(!g.enabled||!g.movementIds?.length)return 'off';let p=phaseNodes.get(g.nodeId),phase=phaseFor(g.nodeId,p?.active);return phase?.groupIds.includes(g.id)&&(!movementId||phase.movementIds.includes(movementId))&&(p.stage==='green'||p.stage==='yellow')?p.stage:'red'}
function effectiveSignal(g,movementId){return phaseState(g,movementId)}
// A turn-only green lights the arrow, never the main through lens. Keep
// the aggregate state for safety checks and legacy groups without geometry.
const movementById=new Map(j.movements.map(m=>[m.id,m]));
function linkedSignals(g){
 if(j.trafficMode!=='permissive'||!g?.enabled)return [];
 return nodePlan(g.nodeId)?.phases.find(p=>p.kind==='round'&&p.groupIds.includes(g.id))?.groupIds.filter(id=>id!==g.id)||[];
}
function mainSignal(g,state=phaseState(g)){
 if(j.trafficMode==='permissive'||(state!=='green'&&state!=='yellow'))return state;
 const through=g.movementIds.filter(id=>movementById.get(id)?.turn==='through');
 return !through.length||through.some(id=>phaseState(g,id)===state)?state:'red';
}
// Certify a pair of complete paths by a separating line, not by how
// long either driver has waited. The phase plan still tests the largest
// vehicle; these tighter bounds apply only while admitting a specific
// pair on the same round green. A failed proof leaves the lock intact.
const sweptByZone=new WeakMap();
const axes=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]);
function sweptIntervals(a,z){
 const start=Math.max(0,approachFor(a,z)-3),end=clearanceEnd(a,z)+1;
 const path=a.route.path;
 if(!path?.seg?.length||path.length<end||start>=end)return null;
 // Bound possible packing offsets, even if a rider shifts in the next tick.
 let drift=0;
 if(narrowType(a)){
   let w=Math.max(a.route.minWidth||0,a.width+.2);
   for(const span of a.route.spans||[])if(span.start<=end&&span.end>=start)
     w=Math.max(w,laneIndex.get(span.id)?.width||0);
   drift=Math.max(0,(w-a.width)/2-.1);
 }
 if(Math.abs(a.lateral||0)>drift+1e-7)return null;
 const key=[start,end,a.length,a.width,drift].join(':');
 const saved=sweptByZone.get(z);
 if(saved?.path===path&&saved?.key===key)return saved.values;
 const values=axes.map(()=>[Infinity,-Infinity]);
 let previous=null;
 for(const e of path.seg){
   if(e.start> end)break;
   if(e.start+e.len<start)continue;
   const dx=e.b.x-e.a.x,dz=e.b.z-e.a.z,yaw=Math.atan2(dx,dz);
   const c=Math.cos(yaw),s=Math.sin(yaw);
   const f0=Math.max(0,(start-e.start)/e.len),f1=Math.min(1,(end-e.start)/e.len);
   // Linear segment projections attain extrema at their endpoints.
   // Expand both ends to cover rotation at polyline vertices as well.
   const joint=previous==null?0:Math.hypot(a.width,a.length)*Math.abs(Math.sin(Math.atan2(Math.sin(yaw-previous),Math.cos(yaw-previous))/2));
   for(let i=0;i<axes.length;i++){
     const [x,y]=axes[i],d=dx*x+dz*y,t=e.a.x*x+e.a.z*y;
     const extent=(Math.abs(s*x+c*y)*a.length+Math.abs(c*x-s*y)*a.width)/2+drift;
     const u=t+d*f0,v=t+d*f1;
     const span=values[i];
     span[0]=Math.min(span[0],Math.min(u-joint,v)-extent);
     span[1]=Math.max(span[1],Math.max(u+joint,v)+extent);
   }
   previous=yaw;
 }
 if(previous==null)return null;
 sweptByZone.set(z,{key,path,values});
 return values;
}
function independentTurns(a,z,b,q){
 if(j.trafficMode!=='permissive'||a.fallen||b.fallen)return false;
 const u=movementById.get(z.movementId),v=movementById.get(q.movementId);
 if(!u||!v||u.toLane===v.toLane||u.fromLane===v.fromLane)return false;
 const lane=laneIndex.get(u.fromLane),opposite=laneIndex.get(v.fromLane);
 if(!lane||!opposite||!(Math.cos(lane.yaw-opposite.yaw)<-.87))return false;
 const near=lane.drivingSide==='left'?'left':'right';
 if(u.turn!==near&&v.turn!==near)return false;
 if(![u,v].every(m=>!m.roundaboutThrough&&!m.roundaboutEntry&&(m.turn===near||m.turn==='through')))return false;
 const pa=sweptIntervals(a,z),pb=sweptIntervals(b,q);
 if(!pa||!pb)return false;
 const space=Math.max(.12,clearance(a,b));
 return pa.some(([lo,hi],i)=>hi+space<pb[i][0]||pb[i][1]+space<lo);
}
// A green approach may be unable to enter because its EXIT is occupied.
// Require a live downstream body in the same lane, not a stale blocked
// label, elapsed time alone or a stationary driver with room to move.
function stoppedAtFullExit(a,z,m){
 if(a.speed>.01||!(a.queueSeconds>=1)||committed(a,z)||
    reservations.has(reservationKey(z,a))||Math.abs(a.lateral||0)>.01)return false;
 const end=Math.min(terminal(a),clearanceEnd(a,z)+Math.max(.6,(behavior[a.type]?.gap||.55)+.1));
 for(const b of agents){
   if(b===a||b.metric==='pedestrian'||b.speed>.01||b.fallen)continue;
   const sp=b.route.spans?.find(s=>s.id===m.toLane&&b.progress>=s.start&&b.progress<=s.end);
   if(!sp||b.progress-b.length/2<sp.start||b.progress-b.length/2-sp.start>end-z.end+a.length/2)continue;
   if(collides(a,agentPose(a,end),b,b.pose,0))return true;
 }
 return false;
}
// Before a turn books the conflict area, give an approaching straight
// vehicle priority. A car waiting behind a turner has no clear approach and
// must not make both turners yield to each other's queues indefinitely.
function intent(a){
 if(!a||a.fallen||a.metric==='pedestrian')return null;
 const z=a.route.zones?.find(z=>a.progress<=z.end+a.length/2);
 if(!z)return null;
 const turn=movementById.get(z.movementId)?.turn;
 const side=turn==='left'?-1:turn==='right'?1:0;
 const signal=side!==0&&(z.stop??z.start)-a.progress-a.length/2<=30;
 return {turn,side,signal};
}
// A short discharge window for a moving queue, never an idle extension.
// Called by the live controllers and the DQN training action mask alike.
function discharging(node,p,cfg,d,age){
 if(p.stage!=='green'||age>=Math.min(cfg.maxGreen,cfg.minGreen+8)-1e-6)return false;
 const ids=phaseFor(node,p.active)?.movementIds;
 if(!ids)return false;
 const rows=d.measurements||[];
 if(rows.some(m=>m.ped))return false;
 const ready=rows.filter(m=>ids.includes(m.id)&&!d.blocked.includes(m.id)&&d.heads?.includes(m.id)&&m.free>=m.length);
 return ready.some(m=>!m.queued&&m.eta<=2.5&&ready.some(b=>b.agent!==m.agent&&b.lane===m.lane&&b.dist>m.dist&&b.dist-m.dist<=20));
}
function priorityTraffic(a,z,group){
 if(j.trafficMode!=='permissive'||!group)return null;
 const m=movementById.get(z.movementId);
 if(!m||m.turn==='through'||committed(a,z))return null;
 const side=laneIndex.get(m.fromLane)?.drivingSide||'right';
 const nearTurn=side==='right'?'right':'left';
 const phase=phaseFor(z.nodeId,phaseNodes.get(z.nodeId)?.active);
 if(phase?.kind!=='round')return null;
 const heads=new Map;
 for(const b of agents){
   if(b===a||b.fallen||b.metric==='pedestrian')continue;
   const q=b.route.zones?.find(q=>q.nodeId===z.nodeId&&phase.movementIds.includes(q.movementId)&&b.progress<=q.start);
   if(!q)continue;
   const other=movementById.get(q.movementId);
   if(!other||other.fromLane===m.fromLane)continue;
   const d=approachFor(b,q)-b.progress;
   const prev=heads.get(other.fromLane);
   if(!prev||d<prev.d)heads.set(other.fromLane,{b,d,other,q});
 }
 for(const {b,d,other,q} of heads.values()){
   // When two opposing turns merge into the very same lane, give
   // the far-side turn the first slot. A vehicle already in the junction
   // retains its reservation regardless of this approach ordering.
   const merge=m.turn===nearTurn&&other.turn!==nearTurn&&other.toLane===m.toLane;
   if(other.turn!=='through'&&!merge)continue;
   if(compatible(z.nodeId,m.id,other.id))continue;
   // Do not stop a curbside turn for distant traffic in a separate exit.
   if(other.turn==='through'&&m.turn===nearTurn&&other.toLane!==m.toLane)continue;
   // A starting straight vehicle can reach the line even at zero initial
   // speed. Use a bounded acceleration forecast for the conflict window.
   const window=Math.min(4,3.5+Math.max(0,a.length-5)*.1);
   const accel=Math.min(1.5,(behavior[b.type]||behavior.car).a);
   const reachable=b.speed*window+.5*accel*Math.min(2,window)**2;
   if(d>Math.max(2.5,reachable+.5))continue;
   if(other.turn==='through'&&stoppedAtFullExit(b,q,other))continue;
   return {vehicle:b,reason:other.turn==='through'?'轉彎禮讓直行':'轉彎禮讓先行車'};
 }
 return null;
}
function clearReservations(){for(let [key] of reservations){let h=heldKey(key);if(!h){reservations.delete(key);continue}let g=j.signalGroups.find(g=>g.enabled&&g.movementIds?.includes(h.z.movementId));if(g&&phaseState(g,h.z.movementId)!=='green'&&!committed(h.a,h.z))reservations.delete(key)}}
function phaseClearance(node,target){let h=heldZones(node).find(h=>committed(h.a,h.z));if(h)return {reason:'等待前一方向清空',holder:h.a.id};
 let v=agents.find(a=>a.metric!=='pedestrian'&&a.route.zones?.some(z=>z.nodeId===node&&a.progress+a.length/2>z.start+.05&&a.progress-a.length/2<z.end+.4));if(v)return {reason:'路口內車輛未清空',holder:v.id};
 let links=crossingGeometry.filter(l=>pedestrianNodes(l).includes(node)),vehicle=agents.find(a=>a.metric!=='pedestrian'&&vehicleBlocks(a).some(b=>a.progress>=b.start&&a.progress<=b.end&&links.some(l=>b.ids.includes(l.crossingId||l.id))));if(vehicle)return {reason:'等待穿越道車輛清空',holder:vehicle.id};
 if(target!==null&&target!=='@walk'){let crossings=crossingLinks(j).filter(l=>[...(crossSignalGroups.get(l.id)||[])].some(g=>g.enabled&&g.nodeId===node));let ped=agents.find(a=>a.metric==='pedestrian'&&crossings.some(l=>occupyingCrossing(a,l)));if(ped)return {reason:'等待行人清空',holder:ped.id,crossingId:crossings.find(l=>occupyingCrossing(ped,l))?.id??null};}return null}
function nextGroup(gs,id,includeWalk=false){let node=gs[0]?.nodeId,ids=nodePlan(node)?.phases.filter(p=>fixedEnabled(node,p)).map(p=>p.id)||[];if(includeWalk&&walkScheduled(node))ids.push('@walk');let i=ids.indexOf(id);return ids[(i+1)%ids.length]??null}
// A green indication does not prove that a walker entered. Measure marked
// tracks at the physics step. Only delayed detector frames reach the controller.
const walkService={started:0,cleared:0,maxWait:0,greenWait:0},crossingState=new WeakMap;
function recordCrossing(a,dt){
 if(a.fallen||!a.route.passages?.length)return;
 let w=a.walkPass||a.route.passages.find(t=>a.progress<=t.end),q=crossingState.get(a);
 if(q?.cleared){
   // A reservation can outlast physical clearance on an exit turn.
   if(!w||w===q.passage||a.progress<=q.passage.exit)return;
   q=null;
 }
 if(q?.entered){
   // Joining adjacent map fragments never counts an intermediate seam as
   // another passage. Wait until the trailing edge has left the last one.
   if(a.progress>=q.passage.end&&!q.passage.members.some(l=>occupyingCrossing(a,l))){
     walkService.cleared++;q.cleared=true;
   }
   return;
 }
 if(!w)return;
 if(!q){
   if(a.progress+3<w.stage&&!a.walkPass)return;
   q={passage:w,entered:false,wait:0,green:0};crossingState.set(a,q);
 }
 q.passage=w;
 if(a.onCrosswalk){
   walkService.started++;q.entered=true;
   a.crossingWait=a.crossingGreenWait=0;
 }else if(a.speed<.2){
   q.wait+=dt;
   if(w.members.every(l=>pedestrianSignal(l)==='green')){
     q.green+=dt;walkService.greenWait+=dt;
   }
   walkService.maxWait=Math.max(walkService.maxWait,q.wait);
   a.crossingWait=q.wait;a.crossingGreenWait=q.green;
 }
}
function crossingService(){
 let pending=0,oldestWait=0;
 for(const a of agents)if(!a.fallen&&a.crossingWait>0){
   pending++;oldestWait=Math.max(oldestWait,a.crossingWait);
 }
 const sec=n=>Math.round(n*10)/10;
 return {...walkService,pending,oldestWait:sec(oldestWait),maxWait:sec(walkService.maxWait),greenWait:sec(walkService.greenWait)};
}
function learningController(node){
 // Training uses the same guarded actions as live inference, with manual
 // requests for the chosen node and the original fixed plan elsewhere.
 return modeFor(node)==='dqn'||signalMode==='manual'&&String(settings.aiNode)===String(node);
}
function updateDetectedWait(node,d,f){
 if(!learningController(node))return;
 // Use the longest INDIVIDUAL outstanding wait, not the age of the link.
 // A departing leader cannot erase another person's wait. Respect detector
 // delay, occlusion and misses by reading only the delivered frame.
 const waits=new Map;
 for(const m of f.measurements)if(m.ped&&m.curbWait!=null)
   waits.set(m.id,Math.max(waits.get(m.id)||0,m.curbWait));
 // An old pedestrian reading must not keep ageing through a gap after
 // everyone entered. A missed call reappears with its personal stop time.
 for(const id of d.walkReadings||[])if(!waits.has(id)){d.calls.delete(id);d.seen.delete(id)}
 d.walkReadings=new Set(waits.keys());
 for(const [id,t] of waits)d.calls.set(id,elapsed-t);
}
// Independent virtual detector sampling. Only detected requests reach the actuated selector.
function detectorSample(node){let cfg=detectorConfig(node),d=detectors.get(node);if(!d){d={next:0,frames:[],calls:new Map,seen:new Map,observed:[],blocked:[],lastActive:elapsed};detectors.set(node,d)}if(elapsed+1e-6>=d.next){d.next=elapsed+.5;let ids=new Set,blocked=new Set,heads=new Map,measurements=[],downstreamCounts=new Map;let movements=nodePlan(node)?.phases.flatMap(p=>p.movementIds)||[];let byId=new Set(movements);for(let a of agents){if(a.fallen)continue;if(a.metric==='pedestrian'){let l=upcomingCrossing(a,cfg.pedRange);if(l&&pedestrianNodes(l).includes(node)&&pedestrianSignal(l)!=='off'){ids.add('ped:'+l.id);measurements.push({id:'ped:'+l.id,agent:a.id,eta:a.speed<.2?0:Math.max(0,Math.hypot(a.pose.x-(l.a.x+l.b.x)/2,a.pose.z-(l.a.z+l.b.z)/2)-(Math.hypot(l.a.x-l.b.x,l.a.z-l.b.z)/2))/Math.max(.3,a.speed),queued:a.speed<.2,wait:a.wait||0,ped:true,curbWait:a.route.passages?.length?(a.crossingWait||0):null,greenWait:a.crossingGreenWait||0});}continue}let z=a.route.zones?.find(z=>z.nodeId===node&&byId.has(z.movementId)&&!committed(a,z));if(!z)continue;// The 30 cm braking buffer is still before the paint. A vehicle released
 // from its green booking during yellow can be anywhere in that buffer.
 // committed() above excludes actual entries. Honour deliberate blind zones.
 let dist=Math.max(0,approachFor(a,z)-a.progress);
 if(dist<cfg.blind||dist>cfg.range)continue;let exitLane=j.movements.find(m=>m.id===z.movementId)?.toLane,needed=a.length+(behavior[a.type]?.gap||.55)+.5,downstream=agents.some(b=>b!==a&&b.metric!=='pedestrian'&&b.speed<.6&&b.route.spans?.some(sp=>sp.id===exitLane&&b.progress+b.length/2>=sp.start&&b.progress-b.length/2<=sp.start+Math.min(cfg.downstream,needed)&&b.progress<=sp.end+b.length/2));let lane=j.movements.find(m=>m.id===z.movementId)?.fromLane||z.movementId,old=heads.get(lane);if(!downstreamCounts.has(exitLane)){let count=0,occupied=0;for(let b of agents){if(b.metric==='pedestrian'||b===a)continue;if(b.route.spans?.some(sp=>sp.id===exitLane&&b.progress+b.length/2>=sp.start&&b.progress-b.length/2<=Math.min(sp.end,sp.start+cfg.downstream))){if(b.speed<.6)count++;occupied+=b.length+.5}}downstreamCounts.set(exitLane,{count,free:Math.max(0,cfg.downstream-occupied)})}let dc=downstreamCounts.get(exitLane);measurements.push({id:z.movementId,agent:a.id,lane,exitLane,dist,eta:a.speed<.6&&dist<3?0:Math.max(0,dist)/Math.max(1,a.speed),queued:a.speed<.6,wait:a.wait||0,downstream:dc.count,free:dc.free,length:needed});const h={id:z.movementId,dist,downstream};
 // Several two-wheelers may wait abreast at one stop line. The closest
 // bumper alone cannot identify all the leading movements in that case.
 if(!old||dist<old.dist)heads.set(lane,h);
 if(narrowType(a)&&dist<=.4){
  if(old&&old.dist<=.4&&old.id!==h.id)heads.set(a,old.dist<=h.dist?h:old);
 }
 }
 for(let h of heads.values()){ids.add(h.id);if(h.downstream)blocked.add(h.id)}let tick=Math.round(elapsed*10);let keep=id=>{let h=(settings.seed||417)^tick;for(let c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296>=cfg.miss};d.frames.push({at:elapsed+cfg.delay,ids:[...ids].filter(keep),blocked:[...blocked],measurements:measurements.filter(m=>keep(m.id)),heads:[...heads.values()].map(h=>h.id).filter(keep)});}
while(d.frames.length&&d.frames[0].at<=elapsed+1e-6){let f=d.frames.shift();d.observed=f.ids;d.blocked=f.blocked;d.measurements=f.measurements;d.heads=f.heads;for(let id of f.ids){if(!d.calls.has(id))d.calls.set(id,elapsed);d.seen.set(id,elapsed)}updateDetectedWait(node,d,f);for(let [id,t] of d.seen)if(elapsed-t>Math.max(2,cfg.gap)){d.calls.delete(id);d.seen.delete(id)}}return d}
function actuatedChoice(node,p){let cfg=detectorConfig(node),d=detectorSample(node),ps=nodePlan(node)?.phases||[],idsFor=q=>[...q.movementIds,...crossingGeometry.filter(l=>pedestrianNodes(l).includes(node)&&walkPhases(node,l).includes(q.id)).map(l=>'ped:'+l.id)],candidates=ps.concat(walkAvailable(node)?[{id:'@walk',movementIds:[]}]:[]).filter(q=>idsFor(q).some(id=>d.calls.has(id)&&!d.blocked.includes(id))),active=ps.find(q=>q.id===p.active),served=new Set(p.stage==='walk'?idsFor({id:'@walk',movementIds:[]}):active?idsFor(active):[]);let service=q=>idsFor(q).filter(id=>d.calls.has(id)&&!d.blocked.includes(id));let other=candidates.filter(q=>q.id!==p.active&&(p.stage!=='walk'||q.id!=='@walk')&&service(q).some(id=>!served.has(id)));let relevant=q=>service(q).filter(id=>!served.has(id)),oldest=q=>Math.min(...relevant(q).map(id=>d.calls.get(id)));let score=q=>{let age=elapsed-oldest(q);return (age>=cfg.maxWait?100000+age:age)+relevant(q).length*2};let choose=arr=>arr.slice().sort((a,b)=>score(b)-score(a)||b.movementIds.length-a.movementIds.length)[0]?.id??null;
if(p.stage==='green'||p.stage==='walk'){let current=[...served].some(id=>d.observed.includes(id)&&!d.blocked.includes(id));if(current)d.lastActive=elapsed;let age=elapsed-p.since,min=p.stage==='walk'?7:cfg.minGreen,limit=p.stage==='walk'?Math.max(7,greenTime(node,'@walk')):cfg.maxGreen;if(age<min-1e-7)return p.stage==='walk'?'@walk':p.active;let next=choose(other);if(next&&(elapsed-d.lastActive>=cfg.gap||age>=limit||other.some(q=>elapsed-oldest(q)>=cfg.maxWait)))return next;if(!next&&elapsed-d.lastActive>=cfg.gap&&(cfg.rest==='red'||p.stage==='walk'))return null;return p.stage==='walk'?'@walk':p.active}if(p.stage==='red'){if(p.pendingSwitch&&p.target!=null){let q=candidates.find(q=>q.id===p.target);if(q)return p.target;}return choose(candidates)}return p.target}
function advancedChoice(node,p){let cfg=detectorConfig(node),d=detectorSample(node),now=elapsed,age=now-p.since,active=p.stage==='walk'?'@walk':p.active,ps=(nodePlan(node)?.phases||[]).concat(walkAvailable(node)?[{id:'@walk',movementIds:[]}]:[]).map(q=>({...q,serviceIds:[...q.movementIds,...crossingGeometry.filter(l=>pedestrianNodes(l).includes(node)&&(q.id==='@walk'||walkPhases(node,l).includes(q.id))).map(l=>'ped:'+l.id)]}));let ms=d.measurements||[],head=new Set(d.heads||[]),blocked=[...new Set([...d.blocked,...ms.filter(m=>!m.ped&&!head.has(m.id)).map(m=>m.id)])],scores=pressureScores(ps,ms,blocked,strategySettings),has=q=>q.serviceIds.some(id=>!blocked.includes(id)&&(d.calls.has(id)||ms.some(m=>m.id===id&&m.eta<=strategySettings.horizon)));let candidates=ps.filter(has),other=candidates.filter(q=>q.id!==active&&q.serviceIds.some(id=>!ps.find(p=>p.id===active)?.serviceIds.includes(id)&&d.calls.has(id)&&!blocked.includes(id)));if(p.stage==='red'&&p.pendingSwitch&&p.target!=null)return p.target;let prior=strategyDiagnostics.get(node);if(prior&&prior.stage===p.stage&&prior.active===active&&now-prior.time<strategySettings.decision)return prior.target;let target=null,result=null;if(candidates.length){let urgent=other.filter(q=>q.serviceIds.some(id=>d.calls.has(id)&&!blocked.includes(id)&&now-d.calls.get(id)>=cfg.maxWait));let pool=urgent.length?urgent:(age>=cfg.maxGreen&&other.length?other:candidates);if(signalMode==='mpc'){result=predictivePlan(pool,ms,blocked,strategySettings,active,{age,min:p.stage==='walk'?7:cfg.minGreen,max:cfg.maxGreen});target=result.id;if(!pool.some(q=>q.id===target))target=null}if(target==null)target=pool.slice().sort((a,b)=>(scores.find(q=>q.id===b.id)?.score||0)-(scores.find(q=>q.id===a.id)?.score||0)||b.groupIds?.length-a.groupIds?.length||String(a.id).localeCompare(String(b.id)))[0]?.id??null}if((p.stage==='green'||p.stage==='walk')&&age<(p.stage==='walk'?7:cfg.minGreen))target=active;else if(target==null&&cfg.rest==='green'&&p.stage==='green')target=active;const extend=target!==active&&discharging(node,p,cfg,d,age)&&
 !other.some(q=>q.serviceIds.some(id=>d.calls.has(id)&&now-d.calls.get(id)>=cfg.maxWait-strategySettings.decision));
 if(extend)target=active;
 let record={extend,time:now,stage:p.stage,active,target,scores,forecast:result,measurements:ms.length};strategyDiagnostics.set(node,record);strategyLog.push({nodeId:node,mode:signalMode,...record});if(strategyLog.length>2000)strategyLog.shift();return target}
// Policies decide on the simulation clock. Other nodes retain their fixed plan.
let policies=new Map;
function modeFor(node){
 if(signalMode==='dqn')return policies.has(String(node))?'dqn':'fixed';
 return settings.aiNode!=null&&String(node)!==String(settings.aiNode)&&signalMode==='manual'?'fixed':signalMode;
}
function aiShape(id){
 const node=[...phaseNodes.keys()].find(n=>String(n)===String(id));
 if(node==null||!enabledGroups(node).length)return null;
 const phases=nodePlan(node)?.phases;
 if(!phases?.length)return null;
 const actions=['@hold',...phases.map(q=>q.id)];
 if(walkAvailable(node))actions.push('@walk');
 return {node,actions,input:8+7*(actions.length-1)};
}
function aiStatus(){return [...policies.values()].map(({node,decisions,last,time,changes})=>({node,decisions,last,time,changes}))}
function setPolicies(list){
 refreshPlan();
 const next=new Map;
 for(const policy of list){
  const shape=aiShape(policy.node);
  if(!shape||typeof policy.choose!=='function'||!(policy.interval>=2&&policy.interval<=20)||
    policy.input!==shape.input||JSON.stringify(policy.actions)!==JSON.stringify(shape.actions))continue;
  const key=String(shape.node),old=policies.get(key);
  next.set(key,old?.policy===policy?old:{node:shape.node,policy,at:elapsed,decisions:0,changes:0,last:null,time:null});
 }
 policies=next;
 if(signalMode==='dqn'&&!policies.size)setSignalMode('fixed');
 return policies.size;
}
function driveAI(){
 if(signalMode!=='dqn')return;
 refreshPlan();
 for(const [key,row] of policies){
  if(row.at>elapsed+1e-6)continue;
  const obs=aiObservation(row.node);
  try{
   if(!obs||obs.features.length!==row.policy.input||JSON.stringify(obs.actions)!==JSON.stringify(row.policy.actions))throw Error('plan');
   const k=row.policy.choose(obs);
   if(!Number.isInteger(k)||!obs.allowed[k]||!aiRequest(row.node,obs.actions[k]))throw Error('action');
   row.decisions++;row.last=obs.actions[k];row.time=+elapsed.toFixed(1);row.at=elapsed+row.policy.interval;
   if(k)row.changes++;
  }catch{
   policies.delete(key);logPhase(row.node,'dqn-fallback');
  }
 }
 if(!policies.size)setSignalMode('fixed');
}
function advancePhases(){refreshPlan();for(let [node,p] of phaseNodes){let mode=modeFor(node);let gs=enabledGroups(node);if(!gs.length||!nodePlan(node)?.phases.length){phaseNodes.delete(node);continue}let valid=id=>!!phaseFor(node,id);if(p.target!=null&&p.target!=='@walk'&&!valid(p.target))p.target=mode==='fixed'?nextGroup(gs,p.last,true):null;
 if(automaticModes.includes(mode)&&(p.stage==='green'||p.stage==='walk'||p.stage==='red'))p.target=mode==='actuated'?actuatedChoice(node,p):advancedChoice(node,p);
 if(p.stage==='green'){if(!valid(p.active)){p.stage='red';p.active=null;p.since=elapsed;p.clearSince=null;logPhase(node,'all-red');continue}if(mode==='fixed'&&elapsed-p.since>=greenTime(node,p.active)-1e-7)p.target=nextGroup(gs,p.active,true);let change=mode==='fixed'?elapsed-p.since>=greenTime(node,p.active)-1e-7:p.target!==p.active&&elapsed-p.since>=5-1e-7;if(change){p.pendingSwitch=automaticModes.includes(mode)&&p.target!=null;p.stage='yellow';p.since=elapsed;logPhase(node,'yellow',p.active)}}
 else if(p.stage==='walk'){if(mode==='fixed'&&elapsed-p.since>=greenTime(node,'@walk')-1e-7)p.target=nextGroup(gs,'@walk',true);if(p.target!=='@walk'&&elapsed-p.since>=7-1e-7){p.pendingSwitch=automaticModes.includes(mode)&&p.target!=null;p.stage='red';p.since=elapsed;p.clearSince=null;p.last='@walk';logPhase(node,'walk-clearance')}}
 else if(p.stage==='yellow'){if(elapsed-p.since>=YELLOW-1e-7||!valid(p.active)){p.last=p.active;p.active=null;p.stage='red';p.since=elapsed;p.clearSince=elapsed;p.blocked=null;logPhase(node,'all-red')}}
 else {if(mode==='fixed'&&p.target==null)p.target=nextGroup(gs,p.last,true);p.blocked=phaseClearance(node,p.target);if(p.blocked){p.clearSince=null;continue}if(p.clearSince==null)p.clearSince=elapsed;if(p.target!=null&&elapsed-p.clearSince>=ALL_RED-1e-7){if(p.target==='@walk'&&walkAvailable(node)){p.active=null;p.stage='walk';p.since=elapsed;p.clearSince=null;p.blocked=null;p.pendingSwitch=false;if(detectors.has(node)){let d=detectors.get(node);d.lastActive=elapsed;for(let l of crossingGeometry)if(!learningController(node)&&pedestrianNodes(l).includes(node)&&d.calls.has('ped:'+l.id))d.calls.set('ped:'+l.id,elapsed)}logPhase(node,'walk')}else if(valid(p.target)){p.active=p.target;p.stage='green';p.since=elapsed;p.clearSince=null;p.blocked=null;p.pendingSwitch=false;if(detectors.has(node)){let d=detectors.get(node);d.lastActive=elapsed;for(let id of phaseFor(node,p.active).movementIds)if(d.calls.has(id))d.calls.set(id,elapsed);for(let l of crossingGeometry)if(!learningController(node)&&pedestrianNodes(l).includes(node)&&walkPhases(node,l).includes(p.active)&&d.calls.has('ped:'+l.id))d.calls.set('ped:'+l.id,elapsed)}logPhase(node,'green',p.active)}}}
 }}
function setSignalMode(mode){if(!(mode==='dqn'&&policies.size||['fixed','manual',...automaticModes].includes(mode))||mode===signalMode)return false;signalMode=mode;usedModes.add(mode);detectors.clear();strategyDiagnostics.clear();for(let [node,p] of phaseNodes){if(mode==='dqn'&&policies.has(String(node))){if(p.stage==='green')p.target=p.active;else if(p.stage==='walk')p.target='@walk';}else if(mode==='manual'){if(p.stage==='green')p.target=p.active;}else if(p.stage==='red'||p.stage==='yellow'||p.stage==='walk')p.target=nextGroup(enabledGroups(node),p.last||p.active,true);logPhase(node,'mode:'+mode)}return true}
function requestSignal(node,id,fromAI=false){if(signalMode!=='manual'&&!(fromAI&&modeFor(node)==='dqn'))return false;let p=phaseNodes.get(node);if(id!==null&&id!=='@walk'&&!phaseFor(node,id))id=nodePlan(node)?.phases.find(p=>p.groupIds.includes(id))?.id??'invalid';if(!p||id==='@walk'&&!walkAvailable(node)||id!==null&&id!=='@walk'&&!phaseFor(node,id))return false;p.target=id;logPhase(node,id===null?'request-all-red':'request-green',id);return true}
// DQN uses the same delayed/noisy detector data as the other controllers.
function aiObservation(node){node=[...phaseNodes.keys()].find(n=>String(n)===String(node));if(node==null)return null;let p=phaseNodes.get(node),d=detectorSample(node),cfg=detectorConfig(node),ps=(nodePlan(node)?.phases||[]).concat(walkAvailable(node)?[{id:'@walk',movementIds:[],kind:'walk'}]:[]),active=p.stage==='walk'?'@walk':p.active,ms=d.measurements||[],blocked=new Set(d.blocked||[]),age=elapsed-p.since;let features=[p.stage==='green'?1:0,p.stage==='yellow'?1:0,p.stage==='red'?1:0,p.stage==='walk'?1:0,clamp(age/60,0,3),p.blocked?1:0,Math.sin(hour/24*2*Math.PI),Math.cos(hour/24*2*Math.PI)];let locked=p.stage==='yellow'||p.stage==='red'&&p.target!=null||((p.stage==='green'||p.stage==='walk')&&p.target!==active);let mask=[true],requests=[],heads=new Set(d.heads||[]);for(let q of ps){let ids=new Set(q.movementIds);for(let l of crossingGeometry)if(pedestrianNodes(l).includes(node)&&(q.id==='@walk'||walkPhases(node,l).includes(q.id)))ids.add('ped:'+l.id);let a=ms.filter(m=>ids.has(m.id)),eligible=a.filter(m=>!blocked.has(m.id));const demand=eligible.filter(m=>m.ped||heads.has(m.id));
 requests.push(demand.map(m=>({id:m.id,ped:m.ped,greenWait:m.greenWait||0,
   age:m.curbWait??(elapsed-(d.calls.get(m.id)??elapsed))})));
 features.push(q.id===active?1:0,clamp(a.filter(m=>m.queued&&!m.ped).length/20,0,3),clamp(a.filter(m=>m.ped).length/20,0,3),clamp(a.filter(m=>!m.queued&&m.eta<=10).length/20,0,3),clamp(a.reduce((v,m)=>Math.max(v,m.wait||0),0)/90,0,3),clamp(a.reduce((v,m)=>v+(m.downstream||0),0)/40,0,3),a.length?eligible.length/a.length:0);mask.push(!locked&&q.id!==active&&(!a.length||eligible.length>0));}
// Use the same request filter for learning, held-out tests and live control.
// Never spend green on a movement blocked behind a different lane leader.
// Bound the hold action when another approach has waited too long.
 const current=requests[ps.findIndex(q=>q.id===active)]||[],served=new Set(current.map(m=>m.id));
 // If a shared green has failed to release an overdue pedestrian, permit
 // an exclusive walk retry. A competing older approach still goes first.
 const retry=m=>m.ped&&m.age+1e-6>=cfg.maxWait&&m.greenWait+1e-6>=5;
 const ages=requests.map((r,i)=>mask[i+1]?Math.max(-1,...r.filter(m=>
   !served.has(m.id)||ps[i].id==='@walk'&&retry(m)).map(m=>m.age)):-1);
 const oldest=Math.max(-1,...ages),urgent=oldest+1e-6>=cfg.maxWait;
 const walkIndex=ps.findIndex(q=>q.id==='@walk');
 const waiters=requests[walkIndex]||[];
 // If the detector sees only pedestrians on incompatible walks, serve
 // together after a short wait. Never override a detected vehicle call.
 const together=walkIndex>=0&&mask[walkIndex+1]&&oldest>=Math.min(15,cfg.maxWait)-1e-6&&
   ms.every(m=>m.ped)&&new Set(waiters.map(m=>m.id)).size>1&&!requests.some((r,i)=>
     i!==walkIndex&&r.length===waiters.length);
 const retryWalk=walkIndex>=0&&mask[walkIndex+1]&&urgent&&
   waiters.some(m=>retry(m)&&m.age>=oldest-1e-6);
 // Allow the waiting curb user time to reach the roadway, but never pin
 // this green indefinitely if the physical exit is blocked.
 const grace=current.some(m=>m.ped&&m.age+1e-6>=cfg.maxWait&&m.age>=oldest-1e-6)
   ?Math.min(10,cfg.maxGreen):0;
 const hold=locked||(!urgent&&!together&&oldest>=0&&oldest<cfg.maxWait-5&&discharging(node,p,cfg,d,age))||((p.stage==='green'||p.stage==='walk')&&
   age+1e-6<Math.max(p.stage==='walk'?7:cfg.minGreen,grace));
 let allowed=[true,...ages.map((v,i)=>!hold&&v>=0&&(!urgent||v>=oldest-1e-6)&&
   (!(retryWalk||together)||ps[i].id==='@walk'))];
 if(allowed.slice(1).some(Boolean)){
  if(urgent||together||age>=cfg.maxGreen||!served.size||p.stage==='red')allowed[0]=false;
 }else if(!hold&&(p.stage==='red'||age>=cfg.maxGreen)){
  // Recovery when detectors miss all waiting traffic. Follow the fixed successor.
  const id=nextGroup(enabledGroups(node),active??p.last,true),i=ps.findIndex(q=>q.id===id);
  if(i>=0&&mask[i+1]){allowed[i+1]=true;allowed[0]=false}
 }
 return {node,actions:['@hold',...ps.map(q=>q.id)],features,mask,allowed,stage:p.stage,active,target:p.target,elapsed,locked};}
function aiRequest(node,id){let obs=aiObservation(node);if(!obs||(signalMode!=='manual'&&modeFor(node)!=='dqn')||!(modeFor(node)==='dqn'?obs.allowed:obs.mask)[obs.actions.indexOf(id)])return false;if(id==='@hold')return true;return requestSignal(obs.node,id,true)}
function pedestrianNodes(l){let gs=[...(crossSignalGroups.get(typeof l==='string'?l:l.id)||[])].filter(g=>g.enabled);return [...new Set(gs.map(g=>g.nodeId))]}
function linkFor(l){return typeof l==='string'?crossingGeometry.find(q=>q.id===l):crossingGeometry.find(q=>q.id===l.id)||l}
const pedConflictCache=new Map;function movementCrossConflict(id,l){let k=id+':'+l.id;if(!pedConflictCache.has(k)){let m=j.movements.find(m=>m.id===id);let route=m?.points?.length>1?{path:path(m.points),local:true}:null;pedConflictCache.set(k,!route||crossingBlocks(route,[l],{type:'bus',length:12,width:2.55}).length>0)}return pedConflictCache.get(k)}
function walkPhases(node,l){l=linkFor(l);if(!l)return [];let policy=crossingPolicy(l,pedPolicies);if(policy==='off')return [];if(policy==='dedicated')return ['@walk'];let ps=nodePlan(node)?.phases||[],parallel=ps.filter(p=>p.movementIds.some(id=>{let m=j.movements.find(m=>m.id===id),lane=laneIndex.get(m?.fromLane),dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,len=Math.hypot(dx,dz)||1;return m?.turn==='through'&&lane&&!movementCrossConflict(id,l)&&Math.abs((dx*Math.sin(lane.yaw)+dz*Math.cos(lane.yaw))/len)>.85}));return parallel.length?parallel.map(p=>p.id):['@walk']}
function walkScheduled(node){return pedestrianMode!=='none'&&crossingGeometry.some(l=>pedestrianNodes(l).includes(node)&&walkPhases(node,l).includes('@walk'))}
function pedestrianSignal(link){if(pedestrianMode==='none')return 'off';let l=linkFor(link);if(!l||crossingPolicy(l,pedPolicies)==='off')return 'off';let ns=pedestrianNodes(l);if(!ns.length)return 'off';return ns.every(n=>{let p=phaseNodes.get(n);return p?.stage==='walk'||p?.stage==='green'&&walkPhases(n,l).includes(p.active)})?'green':'red'}
function pedestrianStatus(link){let l=linkFor(link),id=l?.id||String(link),ns=pedestrianNodes(l||id),state=pedestrianSignal(l||id),ps=ns.map(n=>({node:n,p:phaseNodes.get(n)}));let remaining=state==='green'&&ns.every(n=>modeFor(n)==='fixed')?Math.max(0,Math.min(...ps.map(({node,p})=>greenTime(node,p.stage==='walk'?'@walk':p.active)-(elapsed-p.since)))):null;let clearing=state==='red'&&ps.some(({p})=>p?.stage==='yellow'||p?.stage==='red'&&p.blocked?.reason==='等待行人清空');return {id,state,remaining,clearing,nodeIds:ns,policy:l?crossingPolicy(l,pedPolicies):'off',unresolved:!!l&&ns.length>0&&crossingPolicy(l,pedPolicies)==='shared'&&!ns.some(n=>walkPhases(n,l).some(id=>id!=='@walk')),fallbackExclusive:!!l&&ns.length>0&&crossingPolicy(l,pedPolicies)==='shared'&&ns.some(n=>walkPhases(n,l).includes('@walk')),source:l&&pedPolicies[l.crossingId||l.id]?'人工設定':l&&crossingPolicy(l,pedPolicies)==='dedicated'?'OSM 行人號誌標記；燈頭推估':'同向車流推估（不等於實地燈頭資料）',showHead:!!l&&crossingPolicy(l,pedPolicies)==='dedicated'&&ns.length>0}}
function pedOnRoad(p,r=0){if(!walkArea?.active)return false;return walkArea.onRoad(p)||r>0&&[0,1,2,3,4,5,6,7].some(i=>walkArea.onRoad({...p,x:p.x+r*Math.cos(i*Math.PI/4),z:p.z+r*Math.sin(i*Math.PI/4)}))}
function occupyingCrossing(a,l){let length=a.fallen?Math.max(a.length,a.height):a.length,r=Math.hypot(a.width,length)/2+.02;if(!crossingContains(a.pose,l,r))return false;if(!a.areaWalk||!walkArea?.active)return true;
 // Clip the actual pedestrian rectangle to the crossing rectangle, then intersect that common footprint with a road capsule.
 const p=a.pose,dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,len=Math.hypot(dx,dz);if(len<.01)return false;let ux=dx/len,uz=dz/len,h=(l.width||2.5)/2;
 let poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>({x:p.x+x*a.width/2*Math.cos(p.yaw)+z*length/2*Math.sin(p.yaw),z:p.z-x*a.width/2*Math.sin(p.yaw)+z*length/2*Math.cos(p.yaw),y:p.y}));
 for(let f of [q=>(q.x-l.a.x)*ux+(q.z-l.a.z)*uz,q=>len-(q.x-l.a.x)*ux-(q.z-l.a.z)*uz,q=>h-(q.x-l.a.x)*uz+(q.z-l.a.z)*ux,q=>h+(q.x-l.a.x)*uz-(q.z-l.a.z)*ux]){let out=[];for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length],x=f(a),y=f(b);if(x>=0)out.push(a);if((x>=0)!==(y>=0))out.push(Area.lerp(a,b,x/(x-y)))}poly=out;if(!poly.length)return false}
 let proj=(q,a,b)=>Area.project(q,a,b),near=(q,a,b,margin)=>{let t=proj(q,a,b);return Math.abs((t.y||0)-p.y)<1.2&&Area.dist(q,t)<=margin},orient=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x),intersect=(a,b,c,d)=>{let x=orient(a,b,c),y=orient(a,b,d),u=orient(c,d,a),v=orient(c,d,b);return x*y<0&&u*v<0};
 return (j.roads||[]).some(road=>{if(['footway','pedestrian','path','steps','corridor'].includes(road.highway))return false;let a=road.a,b=road.b,margin=Math.max(0,(road.width||4)/2-.02);if(poly.some(q=>near(q,a,b,margin)))return true;for(let i=0;i<poly.length;i++){let c=poly[i],d=poly[(i+1)%poly.length];if([a,b].some(q=>Math.abs((q.y||0)-p.y)<1.2&&Area.dist(q,proj(q,c,d))<=margin))return true;if(intersect(a,b,c,d)&&Math.abs((proj(c,a,b).y||0)-p.y)<1.2)return true}return [a,b].some(q=>Math.abs((q.y||0)-p.y)<1.2&&Area.inside(q,poly))});}
function upcomingCrossing(a,range=2){if(a.metric!=='pedestrian'||a.fallen)return null;
 // On a connector the queue can turn before the road. Sense the waiting
 // line along its path, independent of the current compass direction.
 if(a.route.passages?.length){
   let w=a.route.passages.find(w=>a.progress<=w.end);
   if(!w||a.onCrosswalk)return null;
   if(a.progress+range<w.stage)return null;
   return w.members.find(l=>crossingPolicy(l,pedPolicies)==='dedicated')||w.link;
 }
 let p=a.route.path,r=Math.max(a.width,a.length)/2+.05;for(let l of crossingGeometry){if(occupyingCrossing(a,l))continue;if(!crossingContains(a.pose,l,range+r))continue;if(a.areaWalk&&distance(a.pose,pose(p,a.progress))>Math.max(2,(a.route.corridorWidth||1.6)))continue;for(let d=0;d<=range+.1;d+=.2){let q=pose(p,Math.min(p.length,a.progress+d));if(crossingContains(q,l,.1)&&(!a.areaWalk||walkArea.onRoad(q)))return l}}return null}
// The exit-conflict forecast must respect the same speed bound as movement.
function clearingSpeed(a){return hurry&&(a.type==='adult'||a.type==='child')?Math.min(a.target*1.45,2.1):a.target}
function pedHurry(a,l){return l&&pedestrianSignal(l)==='red'?clearingSpeed(a):a.target}
function setTiming(node,id,seconds){if(id!=='@walk'&&!phaseFor(node,id)||!Number.isFinite(+seconds))return false;timings[JSON.stringify([node,id])]=Math.max(id==='@walk'?7:5,Math.min(180,+seconds));return true}
function setCycle(node,seconds){let n=nodePlan(node);if(!n||!Number.isFinite(+seconds))return false;let ps=n.phases.filter(p=>fixedEnabled(node,p)).map(p=>({id:p.id,min:5,overhead:5}));if(walkScheduled(node))ps.push({id:'@walk',min:7,overhead:2});let min=ps.reduce((a,p)=>a+p.min+p.overhead,0),max=ps.reduce((a,p)=>a+180+p.overhead,0);if(seconds<min||seconds>max||!ps.length)return false;let remaining=seconds-min,weights=ps.map(p=>Math.max(1,greenTime(node,p.id)-p.min));let values=ps.map(p=>p.min),active=ps.map((p,i)=>i);while(remaining>1e-6&&active.length){let sum=active.reduce((a,i)=>a+weights[i],0),used=0;for(let i of active){let add=Math.min(180-values[i],remaining*weights[i]/sum);values[i]+=add;used+=add}remaining-=used;active=active.filter(i=>values[i]<180-1e-6);if(used<1e-8)break}ps.forEach((p,i)=>setTiming(node,p.id,values[i]));return true}
function scheduleEvent(e){if(pedestrianMode==='none'&&e.metric==='pedestrian')return false;let es=e.metric==='pedestrian'?j.pedestrianEntries:j.entryPoints;if(!['vehicle','bicycle','pedestrian'].includes(e.metric)||!es.some(x=>x.id===e.entryId)||!Number.isFinite(+e.start)||!Number.isFinite(+e.duration)||!Number.isFinite(+e.count)||+e.start<elapsed||+e.duration<.1||+e.count<1||+e.count>10000)return false;trafficEvents.push({id:trafficEvents.length+1,entryId:e.entryId,metric:e.metric,start:+e.start,duration:+e.duration,count:Math.floor(+e.count),released:0});return true}
function getPlan(){return plan.map(n=>({...n,pedestrianConflicts:crossingGeometry.filter(l=>pedestrianNodes(l).includes(n.nodeId)).flatMap(l=>[...new Set(n.phases.flatMap(p=>p.movementIds))].map(id=>({crossingId:l.id,movementId:id,conflict:crossingPolicy(l,pedPolicies)==='dedicated'||movementCrossConflict(id,l),geometryConflict:movementCrossConflict(id,l),policy:crossingPolicy(l,pedPolicies)}))),phases:n.phases.map(p=>({...p,fixedEnabled:fixedEnabled(n.nodeId,p),green:greenTime(n.nodeId,p.id)})),walkAvailable:walkAvailable(n.nodeId),walkScheduled:walkScheduled(n.nodeId),walkGreen:Math.max(7,greenTime(n.nodeId,'@walk'))}))}
function signalDiagnostics(){let groups=j.signalGroups.filter(g=>g.enabled&&g.movementIds?.length),nodes=[...new Set(groups.map(g=>g.nodeId))];return nodes.map(nodeId=>{let gs=groups.filter(g=>g.nodeId===nodeId),states=gs.map(g=>effectiveSignal(g)),allRed=states.every(x=>x==='red'),holder=heldZone(nodeId),p=phaseNodes.get(nodeId),reason=!allRed?'通行時相':p?.stage==='walk'?'行人專用時相':p?.blocked?.reason||(p?.stage==='red'&&p.target===null&&signalMode==='manual'?'人工全紅保持':p?.stage==='red'&&p.target===null&&automaticModes.includes(signalMode)?'全紅待機（無可放行需求）':p?.stage==='red'?'正常全紅淨空':'等待前一方向清空');return {nodeId,allRed,seconds:allRed?elapsed-(allRedSince.get(nodeId)??elapsed):0,reason,mode:modeFor(nodeId),strategy:strategyDiagnostics.get(nodeId)||null,detector:detectorConfig(nodeId),detected:detectors.get(nodeId)?.observed||[],detectedBlocked:detectors.get(nodeId)?.blocked||[],calls:[...(detectors.get(nodeId)?.calls||[])].map(([id,t])=>({id,wait:elapsed-t})),stage:p?.stage||'red',active:p?.active??null,target:p?.target??null,phaseSeconds:elapsed-(p?.since??elapsed),walkAvailable:walkAvailable(nodeId),phasePlan:nodePlan(nodeId)?.phases||[],activeMovements:phaseFor(nodeId,p?.active)?.movementIds||[],groups:gs.map((g,i)=>({id:g.id,state:states[i],main:mainSignal(g,states[i]),movements:g.movementIds.filter(id=>phaseState(g,id)==='green'||phaseState(g,id)==='yellow'),waiting:agents.filter(a=>a.metric!=='pedestrian'&&a.speed<.2&&a.route.zones?.some(z=>g.movementIds.includes(z.movementId)&&a.progress<(z.stop??z.start))).length})),holder:holder?.a.id??p?.blocked?.holder??null,clearanceCrossing:p?.blocked?.crossingId??null,holderReason:holder?.a.blockReason||null,blockerId:holder?.a.blockerId??null,stalledSeconds:holderProgress.get(nodeId)?.id===holder?.a.id&&holder?elapsed-holderProgress.get(nodeId).since:0}})}
function countType(kind,id){vehicleCounts[kind][id]=(vehicleCounts[kind][id]||0)+1}
// A row on a curved approach needs room for the corners of each
// rotating body. A rider already on the outside can spread a little
// within the same lane; the centre rider does not have to pick a side.
function roomForBend(a,neighbors,offset,bound){
 if(Math.abs(offset)<a.width*.55||a.speed>=3)return null;
 const z=a.route.zones?.find(t=>a.progress<t.start);
 const lane=z&&movementById.get(z.movementId)?.fromLane;
 if(!lane||z.start-a.progress>25)return null;
 const p=a.pose,x=Math.sin(p.yaw),c=Math.cos(p.yaw),sign=Math.sign(offset);
 const look=agentPose(a,Math.min(z.start,a.progress+2.4));
 const diff=Math.abs(Math.sin(look.yaw-p.yaw));
 if(diff<.002)return null;
 let move=null;
 for(const b of neighbors){
   if(!narrowType(b)||b.fallen||Math.cos(p.yaw-b.pose.yaw)<.96||
      !b.route.zones?.some(t=>t.nodeId===z.nodeId&&b.progress<t.start&&movementById.get(t.movementId)?.fromLane===lane))continue;
   const dx=p.x-b.pose.x,dz=p.z-b.pose.z,side=sign*(dx*c-dz*x);
   if(side<=0||Math.abs(dx*x+dz*c)>(a.length+b.length)/2+.45)continue;
   const target=(a.width+b.width)/2+.12+Math.min(.18,diff*Math.max(a.length,b.length)/2);
   if(side<target+.04)move=Math.max(move||0,target-side);
 }
 if(move===null)return null;
 const proposed=sign*Math.min(bound,Math.abs(offset)+Math.min(.065,move));
 // An occupied verge must not cancel an otherwise valid forward step.
 const q=shiftPose(agentPose(a,a.progress),proposed);
 if(neighbors.some(b=>collides(a,q,b,b.pose))||
    facilities.some(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.02)))return null;
 return proposed;
}
function packing(a,neighbors,gate){let offset=a.lateral||0;if(!narrowType(a))return offset;let span=a.route.spans?.find(s=>a.progress>=s.start&&a.progress<=s.end),lane=span&&laneIndex.get(span.id);let width=lane?.width??a.route.minWidth??a.width+.2;let bound=Math.max(0,(width-a.width)/2-.10),base=agentPose(a,a.progress),remain=span?span.end-a.progress:0;
 const spread=roomForBend(a,neighbors,offset,bound);
 if(spread!==null)return spread;
 let ahead=neighbors.some(b=>b.metric!=='pedestrian'&&Math.cos(b.pose.yaw-base.yaw)>.85&&Math.abs(b.pose.y-base.y)<1.2&&((b.pose.x-base.x)*Math.sin(base.yaw)+(b.pose.z-base.z)*Math.cos(base.yaw))>0&&((b.pose.x-base.x)*Math.sin(base.yaw)+(b.pose.z-base.z)*Math.cos(base.yaw))<Math.max(6,a.speed*1.5)&&Math.abs((b.pose.x-base.x)*Math.cos(base.yaw)-(b.pose.z-base.z)*Math.sin(base.yaw))<width/2+b.width/2&&b.speed<3);let congested=a.speed<3&&(ahead||(Number.isFinite(gate)&&gate-a.progress<12));let candidates=congested&&lane&&remain>Math.max(a.length,2)?packingOffsets(width,a.width):[0];let current=shiftPose(base,offset);let score=o=>{let q=shiftPose(base,o),gap=Infinity;for(let b of neighbors){let dx=b.pose.x-q.x,dz=b.pose.z-q.z,along=dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw),lat=Math.abs(dx*Math.cos(q.yaw)-dz*Math.sin(q.yaw));if(Math.abs(b.pose.y-q.y)<1.2&&along>0&&lat<(a.width+b.width)/2+clearance(a,b))gap=Math.min(gap,along-(a.length+b.length)/2)}return Math.min(15,gap)-Math.abs(o-offset)*.3};let best=offset,bestScore=score(offset);for(let o of candidates){if(Math.abs(o)>bound+1e-6)continue;let n=Math.ceil(Math.abs(o-offset)/.08)||1;if(Array.from({length:n},(_,i)=>shiftPose(base,offset+(o-offset)*(i+1)/n)).some(q=>neighbors.some(b=>collides(a,q,b,b.pose,clearance(a,b)))))continue;let v=score(o);if((!congested&&o===0)||v>bestScore+.15){best=o;bestScore=v}}return clamp(offset+clamp(best-offset,-.065,.065),-bound,bound)}
function type(metric){let r=rand();return metric==='pedestrian'?(Object.keys(pedMix).find(k=>{r-=pedMix[k];return r<=0})||'wheelchair'):metric==='bicycle'?'bicycle':Object.keys(vehicleMix).find(k=>{r-=vehicleMix[k];return r<=0})||'bus'}

// Bidirectional walking tracks. A walker keeps its side through the curb and exit,
// including the 90 degree sidewalk connectors generated by connectCrosswalks.
// More than one approach to the same curb needs space for the other
// stream's turn. Count origins on each side, not all entries in the city.
const landingCache=new WeakMap();
function sharedLanding(l){
 if(!landingCache.has(l)){
   const mid=Area.lerp(l.a,l.b,.5),sides=[0,0];
   for(const routes of pedRoutes.values()){
     const r=routes.find(r=>r.crossings&&r.path.seg.some(e=>
       distance(mid,Area.project(mid,e.a,e.b))<(l.width||2.5)/2));
     if(!r)continue;
     const p=r.path.points[0];
     if(++sides[Number(distance(p,l.a)>distance(p,l.b))]>1)break;
   }
   landingCache.set(l,sides.some(n=>n>1));
 }
 return landingCache.get(l);
}
// Give free-steering pedestrians a consistent side *before* a head-on
// encounter. An offset waypoint is a goal, never a movement permission.
// Keep the actual entry and exit. Short edges, hairpins and obstacles may
// make an offset unusable; in that case retain the legal base path.
function sidewalkGuide(candidate,base,size){
 if(candidate.crossings||candidate.buildingId||base.length<4)return base;
 const pts=[];
 for(const e of base.seg){
   const prev=pts.at(-1);
   const dx=(e.b.x-e.a.x)/e.len,dz=(e.b.z-e.a.z)/e.len;
   if(prev&&dx*prev.dx+dz*prev.dz>.9999)continue;
   pts.push({start:e.start,dx,dz});
 }
 const out=[base.points[0]],offset=.63;
 for(let i=0;i<pts.length;i++){
   const v=pts[i],u=pts[i-1]||v,dot=1+u.dx*v.dx+u.dz*v.dz;
   if(dot<.65)return base;
   const d=i?v.start:Math.min(1.6,((pts[1]?.start??base.length)-v.start)/2);
   const p=pose(base,d),k=offset/dot;
   out.push({...p,x:p.x+(u.dz+v.dz)*k,z:p.z-(u.dx+v.dx)*k});
 }
 const end=base.length-Math.min(1.6,(base.length-pts.at(-1).start)/2);
 out.push(shiftPose(pose(base,end),offset),base.points.at(-1));
 const guide=path(out);
 if(guide.seg.length!==out.length-1)return base;
 for(const [i,e] of guide.seg.entries()){
   const v=pts[Math.max(0,Math.min(i-1,pts.length-1))];
   if((e.b.x-e.a.x)*v.dx+(e.b.z-e.a.z)*v.dz<.05)return base;
   const n=Math.ceil(e.len/.2);
   for(let k=0;k<=n;k++){
     const q=Area.lerp(e.a,e.b,k/n);
     if(!walkArea.allowed(q,size)||pedOnRoad(q,size))return base;
   }
 }
 return guide;
}
function walkingTrack(candidate,planned,size,width,length,inner=false){
 const base=path(planned);
 if(!crossingGeometry.length)return {...candidate,path:sidewalkGuide(candidate,base,size)};
 const links=crossingGeometry.filter(l=>base.seg.some(e=>{
   const mid=Area.lerp(l.a,l.b,.5);
   return distance(mid,Area.project(mid,e.a,e.b))<(l.width||2.5)/2&&Math.abs(mid.y-e.a.y)<1.2;
 }));
 // A through sidewalk stream must also leave a lane for people exiting
 // a crossing. A free steering detour here could wander onto the stripes.
 const sidewalkOnly=!candidate.crossings&&!candidate.buildingId&&crossingGeometry.some(l=>
   [l.a,l.b].some(q=>base.seg.some(e=>distance(q,Area.project(q,e.a,e.b))<2.5)));
 if(!links.length&&!sidewalkOnly)return {...candidate,path:sidewalkGuide(candidate,base,size)};
 if(planned.length<2||base.length<.1)return {...candidate,path:base};
 const posts=facilities.filter(b=>b.group.enabled||b.group.source?.startsWith('OSM'));
 function clearCorner(q){
   return walkArea.allowed(q,size)&&
     !posts.some(f=>Math.abs(f.pose.y-q.y)<1.2&&distance(q,f.pose)<size+Math.hypot(f.width,f.length)/2+.055);
 }
 // Merge collinear map fragments first. Avoid offsetting short connector stubs twice.
 const pts=[];
 for(const point of planned){
   if(pts.length&&distance(point,pts.at(-1))<.01)continue;
   if(pts.length>=2){
     const a=pts.at(-2),b=pts.at(-1);
     if(distance(Area.project(b,a,point),b)<.015)pts.pop();
     else if(Math.min(distance(a,b),distance(b,point))<1.5&&
       (b.x-a.x)*(point.x-b.x)+(b.z-a.z)*(point.z-b.z)<-.7*distance(a,b)*distance(b,point)){
       // Keep right-angle turns even with coordinate rounding after rotation.
       // A small seam between a sidewalk vertex and an unsplit footway
       // should not generate a hairpin by offsetting it like a real edge.
       if(distance(a,b)<distance(b,point)&&!walkArea.onRoad(a))pts.pop();
       else if(!walkArea.onRoad(point))pts.pop();
     }
   }
   pts.push(point);
 }
 const edges=path(pts).seg;
 // Plan two continuous channels where the narrowest measured section
 // allows it. Keep a single file around bends where exits converge.
 const span=Math.min(...links.map(l=>l.width||2.5));
 const split=links.length&&span>=2.45&&pts.length===2&&size<=.48&&!candidate.buildingId;
 if(inner&&!split)return null;
 const outer=split?Math.min(1.36,span/2-Math.max(.355,size+.05)):.63;
 const channel=inner?outer-Math.min(.78,outer-.21):outer;
 const options=[.63,.52,.41,.27,.14,0,-.12,-.25,-.34,-.43,-.55,-.7,-.85,-1,-1.15,-1.3,-1.45];
 const offsets=edges.map(e=>{
   let dx=(e.b.x-e.a.x)/e.len,dz=(e.b.z-e.a.z)/e.len;
   const mid=Area.lerp(e.a,e.b,.5),cross=links.find(l=>crossingContains(mid,l,0)&&walkArea.onRoad(mid));
   const sidewalk=!cross&&!walkArea.onRoad(mid);
   let at=(s,t)=>({...Area.lerp(e.a,e.b,t),x:e.a.x+dx*e.len*t+dz*s,z:e.a.z+dz*e.len*t-dx*s});
   const offsets=sidewalk?(inner?[.60,.52,.41,.27,.14,0,-.12,-.25,-.34,-.43,-.55,-.7,-.85,-1,-1.15,-1.3,-1.45]:
     [1.29,1.22,1.1,.95,.8,.63,...options.slice(1)]):[channel,...options.slice(0,6).filter(s=>s<channel)];
   let offset=offsets.find(s=>{
     if(cross&&s>Math.max(0,(cross.width||2.5)/2-size-.035))return false;
     let n=Math.ceil(e.len/.24);
     for(let k=0;k<=n;k++){
       let q=at(s,k/n);
       if(!walkArea.allowed(q,size)||sidewalk&&Math.min(k,n-k)*e.len/n>.85&&pedOnRoad(q,size+.055))return false;
       if(posts.some(b=>collides({width,length,height:1.7},{...q,yaw:Math.atan2(dx,dz)},b,b.pose,.07)))return false;
     }
     return true;
   });
   return {dx,dz,s:offset??0};
 });
 let points=[];
 for(let i=0;i<pts.length;i++){
   let u=offsets[i-1]||offsets[i],v=offsets[i]||u;
   let q=pts[i],det=u.dx*v.dz-u.dz*v.dx;
   let x=u.dz*u.s,z=-u.dx*u.s;
   if(Math.abs(det)>.2){
     let t=(v.s-x*v.dz+z*v.dx)/det;
     x+=u.dx*t;z+=u.dz*t;
   }
   let corner={...q,x:q.x+x,z:q.z+z};
   if((i===0||i===pts.length-1)&&candidate.buildingId)corner=q;
   if(distance(corner,q)>2||!clearCorner(corner))corner=q;
   points.push(corner);
 }
 // Where a narrow crossing shares a line with a wide sidewalk, taper on
 // pavement instead of sending both curb queues down the same centreline.
 if(pts.length===2&&!candidate.buildingId&&links.length){
   let e=edges[0],yaw=Math.atan2(e.b.x-e.a.x,e.b.z-e.a.z);
   points=[shiftPose({...e.a,yaw},channel)];
   // Taper once per corridor. Repeating the taper for overlapping
   // fragments otherwise sends the path back toward its own start.
   for(const {members} of crossingRuns(base,links,walkArea,.12,.08,1.45)){
     const ends=members.flatMap(l=>[l.a,l.b].map(q=>Area.project(q,e.a,e.b).t*e.len));
     const d=[Math.min(...ends),Math.max(...ends)];
     const offset=clamp(Math.min(...members.map(l=>l.width||2.5))/2-size-.045,0,channel);
     if(offset>=channel-1e-6)continue;
     for(let [t,o] of [[d[0]-1.6,channel],[d[0]-.28,offset],[d[1]+.28,offset],[d[1]+1.6,channel]]){
       if(t>0&&t<e.len)points.push(shiftPose(pose(base,t),o));
     }
   }
   points.push(shiftPose({...e.b,yaw},channel));
 }
 let track=path(points);
 function valid(p){
   return p.seg.every(e=>{
     let n=Math.ceil(e.len/.15);
     for(let k=0;k<=n;k++){
       let p={...Area.lerp(e.a,e.b,k/n),yaw:Math.atan2(e.b.x-e.a.x,e.b.z-e.a.z)};
       if(!walkArea.allowed(p,size)||posts.some(b=>collides({width,length,height:1.7},p,b,b.pose,.04)))return false;
     }
     return true;
   });
 }
 if(!valid(track)){
   if(inner)return null;
   // Preserve the original local bypass for an obstructed, unshiftable
   // sidewalk rather than drawing a track through a pole.
   if(!valid(base))return {...candidate,path:base};
   track=base;
 }
 const passages=[];
 const runs=crossingRuns(track,links,walkArea,.12,.08,1.45);
 for(const [i,{link,members,start,end}] of runs.entries()){
   if(end-start<.4)continue;
   let near=pose(track,start),far=pose(track,end);
   // Full diagonal clearance, also when turning out of the crosswalk.
   let stage=Math.max(0,start-Math.min(1.8,size+.46)),exit=Math.min(track.length,end+1.8);
   if(members.some(l=>(l.width||2.5)<2.15))stage=Math.max(0,start-1.85);
   let bend=track.seg.find(e=>e.start+e.len>=start&&e.start<end);
   if(bend&&bend.start>.01&&start-bend.start<2.4){
     // Both streams can turn across the landing. Hold on the sidewalk,
     // before the opposite 0.63 m track plus a turning wheelchair.
     // On the near half, a short connecting segment can fit the usual
     // 1.55 m buffer. Don't push the queue around a second bend and
     // into the adjacent crosswalk's exit. Keep the larger buffer for
     // shared turns across the centre or where there is no such segment.
     const prev=track.seg[track.seg.indexOf(bend)-1];
     const center=Area.project(bend.a,link.a,link.b);
     const nearHalf=prev&&((bend.a.x-center.x)*(prev.b.x-prev.a.x)+
                          (bend.a.z-center.z)*(prev.b.z-prev.a.z))<=-.05*prev.len;
     const compact=nearHalf&&prev.len>=1.55&&prev.len<2.68;
     stage=Math.max(0,bend.start-(members.some(sharedLanding)&&!compact?2.68:1.55));
   }
   const turn=track.seg.find(e=>e.start>=end&&e.start-end<2.5);
   if(turn)exit=Math.min(track.length,Math.max(exit,turn.start+1.35));
   // A real refuge separates two permissions. Release the first before
   // the next stage, leaving the second red signal independently enforced.
   if(i)stage=Math.max(stage,(runs[i-1].end+start)/2);
   if(runs[i+1])exit=Math.min(exit,(end+runs[i+1].start)/2);
   let yaw=Math.atan2(far.x-near.x,far.z-near.z);
   const samples=[];
   for(let d=stage;d<exit;d+=.16)samples.push({d,q:pose(track,d)});
   samples.push({d:exit,q:pose(track,exit)});
   for(let e of track.seg){
     if(e.start>stage&&e.start<exit){
       samples.push({d:e.start,q:pose(track,e.start)},{d:e.start+.001,q:pose(track,e.start+.001)});
     }
   }
   passages.push({link,members,start,end,stage,exit,yaw,samples});
 }
 return {...candidate,path:track,sidewalkOnly,split,inner,passages:passages.sort((a,b)=>a.start-b.start)};
}

// A side-street entry may be inside the reserved exit of another crossing.
// Defer the arrival in the existing backlog, just as for an occupied spawn.
// The reservation shrinks behind its owner and expires with walkPass.
function reservedExit(a,p,b){
 const r=b.walkPass;
 if(!r||b.fallen||distance(p,b.pose)>r.exit-b.progress+2)return false;
 return r.samples.some(t=>t.d>b.progress&&t.d>=r.end-.4&&collides(a,p,b,t.q,.095));
}
const plannedPedPaths=new WeakMap();
// Select by the actual queue approaching this entrance. Do not change the
// destination or make a fresh OD draw to get around a slow pedestrian.
function chooseChannel(primary,candidate,cache,key,size,width,length,entry){
 const w=primary.passages?.[0];
 if(!w||!primary.split||primary.passages.length!==1)return primary;
 let load=0;
 for(const b of agents){
   if(b.entryId!==entry||b.fallen||b.metric!=='pedestrian')continue;
   const r=b.route.passages?.[0];
   if(!r||b.progress>=r.start+1||!sharedPassage(w,r))continue;
   load+=(b.route.inner?-1:1)*(b.speed<.2?2:1);
 }
 if(load<=0)return primary;
 const other=key+'-inner';
 if(!cache.has(other)){
   const planned=walkArea.route(candidate.path.points,size);
   const alt=walkingTrack(candidate,planned,size,width,length,true);
   const t=alt?.passages?.[0];
   cache.set(other,t&&alt.passages.length===1&&sharedPassage(w,t)&&
     Math.cos(t.yaw-w.yaw)>.95&&distance(pose(alt.path,(t.start+t.end)/2),
       pose(primary.path,(w.start+w.end)/2))>=width+.1?alt:null);
 }
 const alt=cache.get(other);
 if(!alt)return primary;
 const at=pose(alt.path,length/2),foot={width,length,height:1.8};
 // Shared middle space can be used in only one direction at a time.
 // Reserve from approach to exit, before opposite queues reach the kerb.
 // On a broad crossing each direction can have its own inner channel.
 for(const b of agents){
   if(collides(foot,at,b,b.pose,.12)||reservedExit(foot,at,b))return primary;
   if(b.metric!=='pedestrian')continue;
   const t=alt.passages[0];
   for(const r of b.route.passages||[]){
     if(!sharedPassage(t,r)||Math.cos(t.yaw-r.yaw)>.95)continue;
     if(conflictingLanes(foot,t,b,r))return primary;
   }
 }
 return alt;
}
function add(e,metric){let routes=(metric==='pedestrian'?pedRoutes:vehicleRoutes).get(e.id)||[];if(!routes.length){unroutable++;return true}if(agents.length>=MAX_AGENTS)return false;let pool=e.buildingId?indoor.get(e.buildingId):null,returning=pool?.find(q=>q.ready<=elapsed);if(pool?.length&&!returning)return false;let pendingKey=e.id+':'+metric,id=returning?.agent.type||pendingTypes.get(pendingKey);if(!id){id=type(metric);pendingTypes.set(pendingKey,id);countType('attempted',id)}let [width,length,height,speed]=sizes[id],model=settings.model?.(id);if(model){width=model.collider.width;length=model.collider.length;height=model.collider.height}let route;
if(useLaneChoices&&metric!=='pedestrian'){
  // Do not turn a temporary delay at the boundary into a new random trip.
  let dest=pendingDestinations.get(pendingKey);
  if(dest==null){
    dest=pick(routes,odWeights(j,e,routes,hour,day,scenario,metric)).exitId;
    pendingDestinations.set(pendingKey,dest);
  }
  const base=routes.find(r=>r.exitId===dest);
  route=base&&chooseEntryLane(e,base,id,width,length,height);
  if(route===false)return false;
  if(!route){
    unfit++;unroutable++;countType('unfit',id);
    pendingTypes.delete(pendingKey);pendingDestinations.delete(pendingKey);return true;
  }
}
else if(metric!=='pedestrian'){routes=routes.filter(r=>r.minWidth>=width+.1&&r.path.length>=length+1&&!vehicleBlocks({type:id,width,length,route:r}).some(b=>b.start<=length/2+.25&&b.end>=length/2));if(!routes.length){unfit++;unroutable++;countType('unfit',id);pendingTypes.delete(pendingKey);return true}}if(metric==='pedestrian'){routes=routes.filter(r=>(r.corridorWidth||1.6)>=width+.04);if(!routes.length){unfit++;unroutable++;countType('unfit',id);pendingTypes.delete(pendingKey);return true}}if(!route)route=pick(routes,odWeights(j,e,routes,hour,day,scenario,metric));if(metric==='pedestrian'&&walkArea?.active){let feasible=null;for(let candidate of [route,...routes.filter(q=>q!==route)]){let size=Math.ceil((Math.max(width,length)/2+.025)*100)/100,footprint=width+"x"+length,cache=plannedPedPaths.get(candidate);if(!cache){cache=new Map;plannedPedPaths.set(candidate,cache)}if(!cache.has(footprint)){let planned=walkArea.route(candidate.path.points,size);cache.set(footprint,planned?.length>1?walkingTrack(candidate,planned,size,width,length):null)}if(cache.get(footprint)){feasible=chooseChannel(cache.get(footprint),candidate,cache,footprint,size,width,length,e.id);break}}if(!feasible){unroutable++;pendingTypes.delete(pendingKey);return true}route=feasible}let a={id:returning?returning.agent.id:++serial,type:id,width:returning?.agent.width??width,length:returning?.agent.length??length,height:returning?.agent.height??height,target:speed,route,progress:Math.min(route.path.length,length/2),speed:0,wait:0,metric,entryId:e.id,areaWalk:metric==='pedestrian'&&!!walkArea?.active};if(metric==='pedestrian'&&!a.areaWalk)a.lateral=Math.min(0,Math.max(0,((route.corridorWidth||1.6)-width)/2-.06)-(route.path.baseOffset||0));let base=pose(route.path,a.progress),occupied=q=>agents.some(b=>collides(a,q,b,b.pose,clearance(a,b)))||facilities.some(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.02));a.pose=shiftPose(base,a.lateral||0);if(a.areaWalk){let r=Math.max(a.width,a.length)/2+.025,options=route.passages?.length||route.sidewalkOnly?[0]:e.buildingId?[0,-.22,.22]:[0,-.45,.45,-.9,.9,-1.35,1.35],found=false;for(let o of options){a.pose=shiftPose(base,o);if(!walkArea.allowed(a.pose,r)||!walkArea.segment(base,a.pose,r)||crossingGeometry.some(l=>occupyingCrossing(a,l)&&(route.passages?.length||pedestrianSignal(l)==='red'))||occupied(a.pose)||agents.some(b=>reservedExit(a,a.pose,b)))continue;found=true;break}if(!found)return false}if(occupied(a.pose)){if(!narrowType(a))return false;let lane=laneIndex.get(route.spans?.[0]?.id),options=packingOffsets(lane?.width||route.minWidth||a.width+.2,a.width);let offset=options.find(o=>!occupied(shiftPose(base,o)));if(offset==null)return false;a.lateral=offset;a.pose=shiftPose(base,offset)}agents.push(a);if(returning){pool.splice(pool.indexOf(returning),1);indoorDeparted++}pendingTypes.delete(pendingKey);if(useLaneChoices)pendingDestinations.delete(pendingKey);countType('spawned',id);spawned++;return true}
// Conservative local pedestrian navigation: explicit area mask, physical footprint, bounded detour.
const crossSignalGroups=new Map;function refreshCrossSignals(){crossSignalGroups.clear();for(let l of crossingGeometry){let candidates=new Map;for(let routes of vehicleRoutes.values())for(let r of routes)for(let cross of r.crosswalks||[]){if(cross.link.id!==l.id)continue;for(let z of r.zones||[]){let d=Math.min(Math.abs(cross.d-z.start),Math.abs(cross.d-z.end));if(d<=18){let old=candidates.get(z.nodeId)??Infinity;candidates.set(z.nodeId,Math.min(old,d))}}}// Fallback uses actual lane intersection, never mere distance to an arbitrary pole.
for(let lane of j.lanes){let q=path(lane.points);if(!crossingDistances(q,[l]).length)continue;for(let n of [lane.from,lane.to]){let node=j.nodes?.find(x=>x.id===n);if(!node||!j.signalGroups.some(g=>g.nodeId===n))continue;let d=Math.hypot(node.x-(l.a.x+l.b.x)/2,node.z-(l.a.z+l.b.z)/2);if(d<=18)candidates.set(n,Math.min(d,candidates.get(n)??Infinity));}}let node=[...candidates].sort((a,b)=>a[1]-b[1])[0]?.[0];if(node!=null)crossSignalGroups.set(l.id,new Set(j.signalGroups.filter(g=>g.nodeId===node)))}}refreshCrossSignals();if(automaticModes.includes(signalMode))for(let [node,p] of phaseNodes)if(detectorConfig(node).rest==='red'){p.stage='red';p.active=null;p.target=null;p.clearSince=elapsed;p.since=elapsed}
 for(let e of settings.events||[])scheduleEvent(e);
// Keep clearance rights on the individual until its whole footprint leaves
// the road. A conflicting reservation is acquired at the curb, never halfway.
function sharedPassage(w,r){
 return w.members.some(t=>r.members.some(l=>t.id===l.id));
}
// Use swept footprints on the two bends as well as the lane separation in
// the middle. Cache geometric conflicts by track and body shape.
const turnConflicts=new WeakMap();
function turnsAcrossExit(a,w,b,r){
 let cache=turnConflicts.get(w);
 if(!cache){cache=new WeakMap();turnConflicts.set(w,cache)}
 if(!cache.has(r)){
   const landing=r.samples.filter(t=>t.d>=r.end-.55);
   cache.set(r,w.samples.some(t=>t.d<=w.start+.55&&landing.some(v=>collides(a,t.q,b,v.q,.095))));
 }
 return cache.get(r);
}
// A midpoint gap can hide converging lines on an oblique crossing.
// Compare swept footprints along the actual lanes, including curb turns.
const laneConflicts=new WeakMap();
function conflictingLanes(a,w,b,r){
 let cache=laneConflicts.get(w);
 if(!cache){cache=new WeakMap();laneConflicts.set(w,cache)}
 if(!cache.has(r)){
   const inner=r.samples.filter(t=>t.d>=r.start-.4&&t.d<=r.end+.4);
   cache.set(r,w.samples.some(t=>t.d>=w.start-.4&&t.d<=w.end+.4&&
     inner.some(v=>collides(a,t.q,b,v.q,.08))));
 }
 return cache.get(r);
}
// A blocked footway beside a landing is not a one-dimensional queue.
// Keep route progress while side-stepping. Never shift into the road or
// across a waiting line, and re-check the swept footprint every tick.
function sideStep(a,neighbors,dt,front){
 const route=a.route.path,p=a.pose;
 const radius=Math.max(a.width,a.length)/2+.025;
 const guide=pose(route,a.progress);
 const side=a.sideMove;
 const remaining=a.route.passages?.find(t=>t.start>a.progress);
 const limit=remaining?remaining.stage:route.length;
 if(!side&&(a.onCrosswalk||a.walkPass||!front||a.target<=0||
   a.progress+.75>limit||pedOnRoad(p,radius)))return false;
 const near=neighbors.filter(b=>distance(p,b.pose)<5+b.length);
 const safe=q=>!pedOnRoad(q,radius)&&walkArea.allowed(q,radius)&&
   !near.some(b=>collides(a,q,b,b.pose,.045)||reservedExit(a,q,b))&&
   !facilities.some(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.04));
 if(!side){
   // Give priority to a walker leaving the crossing. Never overtake a
   // legitimate red-light queue unless it obstructs an opposing stream.
   let head=front,ids=new Set([a.id]),cycle=false;
   while(head&&head.speed<.2){
     if(ids.has(head.id)){cycle=head===a;break}
     ids.add(head.id);
     head=near.find(v=>v.id===head.blockerId)||null;
     if(!head&&front.blockerId===a.id)cycle=true;
   }
   const opposite=Math.cos(p.yaw-front.pose.yaw)<-.45;
   if(front.sideMove||near.some(b=>b.sideMove&&Math.cos(p.yaw-b.pose.yaw)<-.45&&distance(p,b.pose)<2.6))return false;
   if(!cycle&&!opposite&&!(a.route.sidewalkOnly&&front.speed>0&&front.speed<a.target*.85))return false;
   if(remaining&&!cycle&&!opposite)return false;
   const dx=front.pose.x-p.x,dz=front.pose.z-p.z;
   const gap=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw);
   if(gap<-.02||gap>1.9)return false;
   // Prefer the right. Select the first legal channel clear beyond
   // the neighbour, rather than taking an unverified diagonal shortcut.
   let need=Math.max(.65,gap+(a.length+front.length)/2+.18);
   // Allow for time spent taking a step out and a step back, while
   // the slower pedestrian is still advancing along the walkway.
   if(!opposite&&!cycle){
     const relative=a.target-front.target;
     if(relative<.25)return false;
     need=(need*a.target+2*front.target)/relative;
     if(a.progress+need+1>limit)return false;
   }
   const until=Math.min(limit,a.progress+need);
   if(Math.cos(pose(route,until).yaw-p.yaw)<.995)return false;
   let chosen=0;
   for(const off of [.72,1.04,1.34,-.72,-1.04,-1.34]){
     let valid=true;
     for(let k=1;k<=Math.ceil(Math.abs(off)/.12);k++)
       if(!safe(shiftPose(guide,off*k/Math.ceil(Math.abs(off)/.12)))){valid=false;break}
     if(valid)for(let t=a.progress;t<until+.12;t+=.12)
       if(!safe(shiftPose(pose(route,Math.min(t,until)),off))){valid=false;break}
     if(valid){chosen=off;break}
   }
   if(!chosen)return false;
   a.sideMove={offset:chosen,until};
 }
 const plan=a.sideMove;
 const remainingOffset=(p.x-guide.x)*Math.cos(guide.yaw)-(p.z-guide.z)*Math.sin(guide.yaw);
 const ready=Math.abs(remainingOffset-plan.offset)<.001;
 const move=a.target*dt,after=Math.min(a.progress+move,limit);
 const tryMove=(q,s)=>{
   if(!safe(q)||!safe({...Area.lerp(p,q,.5),yaw:q.yaw}))return false;
   const v=distance(p,q)/dt;
   if(v>a.target+.00001||v<.001)return false;
   a.progress=s;a.pose=q;a.speed=v;a.blockReason=null;a.blockerId=null;
   if(distance(q,pose(route,s))<.0001)a.sideMove=null;
   return true;
 };
 // Continue alongside a queue if the original centre is still occupied.
 if(a.progress>=plan.until-.001||plan.returning){
   const dest=clamp(0,remainingOffset-move,remainingOffset+move);
   // Leave space for the whole opposing line rather than weaving
   // into a gap between two consecutive pedestrians.
   const more=after<limit-.35&&near.some(b=>{
     if(b.metric!=='pedestrian'||Math.cos(guide.yaw-b.pose.yaw)>-.6)return false;
     const dx=b.pose.x-guide.x,dz=b.pose.z-guide.z;
     const along=dx*Math.sin(guide.yaw)+dz*Math.cos(guide.yaw);
     return along>=0&&along<1.85&&Math.abs(dx*Math.cos(guide.yaw)-dz*Math.sin(guide.yaw))<(a.width+b.width)/2+.09;
   });
   const canReturn=(!more||a.queueSeconds>.5)&&[0,.25,.5,.75,1].every(f=>safe(shiftPose(guide,f*remainingOffset)));
   if(canReturn&&tryMove(shiftPose(guide,dest),a.progress)){plan.returning=true;return true}
 }else if(!ready){
   const dest=clamp(plan.offset,remainingOffset-move,remainingOffset+move);
   if(tryMove(shiftPose(guide,dest),a.progress))return true;
 }
 if(Math.cos(pose(route,after).yaw-guide.yaw)>.995&&
    tryMove(shiftPose(pose(route,after),remainingOffset),after))return true;
 // A new obstruction may close a planned bypass. Retry from the current
 // physical pose, without discarding the offset or snapping to the guide.
 if(!plan.returning&&Math.abs(remainingOffset)>1e-5&&(!ready||a.queueSeconds>.8)){
   const dest=clamp(0,remainingOffset-move,remainingOffset+move);
   if(tryMove(shiftPose(guide,dest),a.progress)){plan.returning=true;return true}
 }
 const ahead=near.find(b=>collides(a,shiftPose(pose(route,after),remainingOffset),b,b.pose,.045));
 a.blockerId=ahead?.id??null;a.blockReason=ahead?'行人排隊':'區域邊界／無安全路徑';
 a.speed=0;a.wait+=dt;wait+=dt;return true;
}
function followTrack(a,neighbors,dt){
 if(a.sideMove&&sideStep(a,neighbors,dt,null))return true;
 const route=a.route.path;
 const w=a.route.passages.find(t=>t.exit>a.progress+.001);
 const radius=Math.hypot(a.width,a.length)/2;
 const hold=(reason,b=null,link=w?.link)=>{
   if(!a.walkPass&&b?.metric==='pedestrian'&&reason==='行人排隊'&&
      (a.queueSeconds||0)>=.2&&elapsed>=(a.sideRetry||0)){
     a.sideRetry=elapsed+.5;
     if(sideStep(a,neighbors,dt,b))return true;
   }
   a.speed=0;a.wait+=dt;wait+=dt;a.blockReason=reason;a.blockerId=b?.id??null;
   a.waitingCrossing=link?.id??null;return true;
 };
 // Look ahead before meeting an oncoming pedestrian on a sidewalk
 // with no permission boundary. Both remain within the walking mask.
 if(a.route.sidewalkOnly&&!w&&elapsed>=(a.sideRetry||0)){
   const p=a.pose,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
   const other=neighbors.find(b=>{
     if(b.metric!=='pedestrian'||b.fallen||b.sideMove||Math.abs(p.y-b.pose.y)>1.2||Math.cos(p.yaw-b.pose.yaw)>-.85)return false;
     const x=b.pose.x-p.x,z=b.pose.z-p.z,d=x*s+z*c;
     return d>0&&d<1.85&&Math.abs(x*c-z*s)<(a.width+b.width)/2+.08;
   });
   if(other){
     a.sideRetry=elapsed+.3;
     if(sideStep(a,neighbors,dt,other))return true;
   }
 }
 const entering=w&&a.progress+a.target*dt>=w.stage;
 const active=entering&&a.walkPass===w;
 const committed=active&&a.onCrosswalk;
 const crossing=entering?w.link:null;
 let speed=pedHurry(a,committed?crossing:null);
 const clearOfRoad=w&&a.progress>w.end+radius+.14;
 const red=entering&&!committed&&!clearOfRoad&&w.members.find(l=>pedestrianSignal(l)==='red');
 if(red){a.walkPass=null;return hold('行人號誌等待',null,red)}
 if(entering&&!active&&!clearOfRoad){
   // Do not start a long approach around a corner at the end of a fixed
   // walk interval. This is time to reach the curb, not to finish crossing.
   const late=w.members.every(l=>pedestrianNodes(l).every(n=>modeFor(n)==='fixed'))&&w.start-w.stage>1.9&&w.members.some(sharedLanding)&&w.members.find(l=>{
     if(pedestrianSignal(l)!=='green')return false;
     const left=pedestrianStatus(l).remaining;
     return left!=null&&left<Math.min(4.8,(w.start-a.progress-a.length/2)/a.target+.15);
   });
   if(late)return hold('綠燈剩餘時間不足',null,late);
   if(w.exit>=route.length-.001&&w.members.some(l=>occupyingCrossing({...a,pose:pose(route,route.length)},l)))
     return hold('穿越道出口空間不足');
   // A vehicle already in the strip must finish crossing first. A vehicle
   // still upstream is held by the normal vehicle crosswalk gate.
   for(const b of agents){
     if(a===b||Math.abs(b.pose.y-a.pose.y)>1.4)continue;
     if(b.metric!=='pedestrian'){
       if(vehicleBlocks(b).some(v=>w.members.some(l=>v.ids.includes(l.crossingId||l.id))&&b.progress>=v.start&&b.progress<=v.end))
         return hold('穿越等待（來車）',b);
     }else if(!b.fallen&&b.walkPass&&sharedPassage(w,b.walkPass)){
       let other=b.walkPass,dir=Math.cos(w.yaw-other.yaw);
       if(dir>.95){
         if(a.route.inner!==b.route.inner&&a.route.split&&b.route.split&&
            !conflictingLanes(a,w,b,other)&&!turnsAcrossExit(a,w,b,other)&&!turnsAcrossExit(b,other,a,w)&&
            route.seg.length===1&&b.route.path.seg.length===1)continue;
         // Merge into one file at the curb. A different entrance may have
         // a much shorter arc to the same point than the current leader.
         if(a.entryId!==b.entryId&&b.progress<other.start+.55)
           return hold('穿越道入口排隊',b);
         if(distance(a.pose,b.pose)<(a.length+b.length)/2+.56)return hold('穿越道入口排隊',b);
         continue;
       }
       let pa=pose(route,(w.start+w.end)/2),pb=pose(b.route.path,(other.start+other.end)/2);
       let sep=Math.abs((pa.x-pb.x)*Math.cos(w.yaw)-(pa.z-pb.z)*Math.sin(w.yaw));
       // A demand-driven phase may end between the staging line and the curb.
       // Never send a walker across a reserved exit at a shared bend on the
       // assumption that green will last. Parallel open tracks remain usable.
       const variableLanding=w.members.some(l=>sharedLanding(l)&&
         pedestrianNodes(l).some(n=>modeFor(n)!=='fixed'));
       const crossesTurn=variableLanding&&(turnsAcrossExit(a,w,b,other)||
         !b.onCrosswalk&&turnsAcrossExit(b,other,a,w));
       if(crossesTurn||dir>-.95||sep<(a.width+b.width)/2+.12||conflictingLanes(a,w,b,other)||
          turnsAcrossExit(a,w,b,other)&&
           (other.end-b.progress)/clearingSpeed(b)<(w.start-a.progress)/a.target+.85)return hold('穿越道會車等待',b);
     }
     if(distance(a.pose,b.pose)>w.exit-w.stage+b.length+1)continue;
     // A trailing body just behind the queue head can be closer than
     // the planning margin. Never make the leader wait for its own tail.
     const trailing=b.metric==='pedestrian'&&!b.fallen&&a.entryId===b.entryId&&
       Math.cos(a.pose.yaw-b.pose.yaw)>.9&&
       (b.pose.x-a.pose.x)*Math.sin(a.pose.yaw)+(b.pose.z-a.pose.z)*Math.cos(a.pose.yaw)<0;
     if(w.samples.some(({q,d})=>d>=a.progress+(trailing?.2:0)&&collides(a,q,b,b.pose,.08)))
       return hold(b.metric==='pedestrian'?'穿越道出口等待':'穿越等待（來車）',b);
   }
   a.walkPass=w;a.onCrosswalk=false;
 }
 // Keep the actual pace setter for the entire queue, even before physical contact.
 let leader=null;
 function limitPace(v,b){if(v<speed){speed=v;leader=b}}
 // An able-bodied follower matches a slower leader. Do not sprint into a
 // wheelchair when the walk signal changes during clearance.
 for(let b of neighbors){
   if(b.metric!=='pedestrian'||b.fallen||Math.abs(a.pose.y-b.pose.y)>1.2)continue;
   let dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
   let gap=dx*Math.sin(a.pose.yaw)+dz*Math.cos(a.pose.yaw)-(a.length+b.length)/2;
   const inLine=a.walkPass&&b.walkPass&&sharedPassage(a.walkPass,b.walkPass)&&Math.cos(a.walkPass.yaw-b.walkPass.yaw)>.95;
   if((inLine||b.entryId===a.entryId&&a.entryId!=null)&&distance(a.pose,b.pose)<3.2){
     // Comparing arc lengths around a bend keeps successive walkers separated
     // while one body is rotated through 90 degrees and the other is not.
     let nearest=Infinity,front=0;
     for(const e of route.seg){
       if(e.start>a.progress+4||e.start+e.len<a.progress-.5)continue;
       let q=Area.project(b.pose,e.a,e.b),err=distance(q,b.pose);
       if(err<nearest){nearest=err;front=e.start+e.len*q.t-a.progress}
     }
     // Distinct parallel channels on a straight have no merge.
     // At a bend keep the larger arc-length headway.
     const parallel=route.seg.length===1&&b.route.path.seg.length===1&&
        a.route.inner!==b.route.inner&&a.route.split&&b.route.split;
     if(nearest<(parallel?(a.width+b.width)/2+.09:.76)&&front>0){
       // Beyond the fork, projecting a departing walker onto the bend
       // fixes its apparent position at a vertex. Its actual distance
       // continues to grow. Retain the swept body checks below.
       if(inLine&&b.progress>b.walkPass.end&&a.route.exitId!==b.route.exitId)
         front=Math.max(front,distance(a.pose,b.pose));
       let spacing=(a.length+b.length)/2+.13;
       if(route.seg.length>1&&route.seg.some(e=>e.start>0&&e.start>a.progress-.7))
         spacing=Math.max(spacing,(a.length+b.width+b.length+a.width)/2+.12);
       // Step at the leader's speed once there is a usable gap. A
       // stopped queue starts as soon as its front actually moves.
       // A turning wheelchair sweeps a larger area than its lane.
       // Only close gaps faster on separated, straight, parallel routes.
       const room=a.route.split&&b.route.split&&route.seg.length===1&&b.route.path.seg.length===1;
       const tolerance=room&&front>spacing&&b.speed>.2&&inLine ? .5*b.speed : 0;
       limitPace(Math.max(0,(front-spacing)*(room?4:2.5)+tolerance),b);
       if(front<spacing+1.2&&committed)limitPace(b.target,b);
       continue;
     }
   }
   if(gap<=0||gap>1.1||Math.cos(a.pose.yaw-b.pose.yaw)<.8)continue;
   if(Math.abs(dx*Math.cos(a.pose.yaw)-dz*Math.sin(a.pose.yaw))>(a.width+b.width)/2+.1)continue;
   limitPace(Math.max(0,b.speed+(gap-.3)*1.5),b);
 }
 if(a.route.sidewalkOnly&&!w&&leader&&leader.target+.25<a.target&&leader.speed>.2&&
    speed<a.target*.86&&elapsed>=(a.sideRetry||0)){
   a.sideRetry=elapsed+.7;
   if(sideStep(a,neighbors,dt,leader))return true;
 }
 let next=Math.min(route.length,a.progress+speed*dt);
 if(next-a.progress<.001&&next<route.length-.001)return hold('行人排隊',leader);
 let q=pose(route,next);
 // Keep the whole footprint behind the painted curb on the last green
 // step. The geometric road mask is inset 2 cm from the marking.
 const closing=active&&!committed&&w.members.every(l=>pedestrianNodes(l).every(n=>modeFor(n)==='fixed'))&&w.start-next<radius+.25&&
    w.members.find(l=>pedestrianSignal(l)==='green'&&pedestrianStatus(l).remaining<=dt+.00001);
 if(closing&&!w.members.some(l=>occupyingCrossing({...a,pose:q},l))){
   a.walkPass=null;return hold('綠燈剩餘時間不足',null,closing);
 }
 const probes=[pose(route,(a.progress+next)/2),q];
 for(let p of probes){
   if(!walkArea.allowed(p,Math.max(a.width,a.length)/2+.02))return hold('區域邊界／無安全路徑');
   // Exact rotated OBB at the curb, including the front corner of a wheelchair.
   const stoppedBy=crossingGeometry.find(l=>(!committed||!w.members.includes(l))&&crossingContains(p,l,radius)&&pedestrianSignal(l)==='red'&&occupyingCrossing({...a,pose:p},l));
   if(stoppedBy)return hold('行人號誌等待',null,stoppedBy);
   // Keep the exit open even if the other queue grows while this walker
   // is en route. An approach must never cut in front of an admitted walker.
   if(!a.walkPass){
     const owner=neighbors.find(b=>{
       let r=b.walkPass;
       if(!r||b.fallen||a.entryId===b.entryId)return false;
       // Never reserve against people already clearing this same landing.
       // Otherwise a leader just outside its reservation waits for its follower.
       if(a.route.passages.some(t=>a.progress>=t.exit-.001&&sharedPassage(t,r)))return false;
       return reservedExit(a,p,b);
     });
     if(owner)return hold('穿越道出口保留',owner);
   }
   let b=neighbors.find(b=>collides(a,p,b,b.pose,.045))||facilities.find(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,p,b,b.pose,.03));
   if(b)return hold(b.metric==='pedestrian'?'行人排隊':'障礙物／車輛避讓',b);
 }
 a.speed=(next-a.progress)/dt;a.progress=next;a.pose=q;a.waitingCrossing=null;
 if(leader&&a.speed<.2){a.blockerId=leader.id;a.blockReason='跟隨前方行人'}
 if(a.walkPass){
   if(!a.onCrosswalk&&a.walkPass.members.some(l=>occupyingCrossing(a,l)))a.onCrosswalk=true;
   if(next>=a.walkPass.exit-.001){a.walkPass=null;a.onCrosswalk=false}
 }
 return true;
}

function pedestrianAreaStep(a,neighbors,dt){
 if(a.route.passages?.length||a.route.sidewalkOnly)return followTrack(a,neighbors,dt);
 let p=a.pose,prevProgress=a.progress,r=Math.max(a.width,a.length)/2+.02,occupied=crossingGeometry.find(l=>occupyingCrossing(a,l)),committed=!!occupied;let route=a.route.path;
 if(occupied)a.committedLink=occupied.id;
 if(!occupied&&a.committedLink!=null){
   let previous=crossingGeometry.find(l=>l.id===a.committedLink);
   if(previous&&crossingContains(p,previous,r)&&pedOnRoad(p,r)){occupied=previous;committed=true}
   else a.committedLink=null;
 }
 const waiting=upcomingCrossing(a,Math.max(.65,a.target*dt+r));if(!committed&&waiting&&pedestrianSignal(waiting)==='red'){a.speed=0;a.lateralV=0;a.detour=null;a.stagnant=0;a.blockReason='行人號誌等待';a.waitingCrossing=waiting.id;a.blockerId=null;a.wait+=dt;wait+=dt;return false}
 // The two approach lanes taper back to the original destination. Do
 // not let two walkers overtake and then steer into the same end point.
 if(!committed&&!a.route.crossings&&!a.route.buildingId&&route.length-a.progress<4){
   const dest=route.points.at(-1),d=distance(p,dest);
   const leader=neighbors.find(b=>{
     if(b.metric!=='pedestrian'||b.fallen||b.route.exitId!==a.route.exitId||
        distance(b.route.path.points.at(-1),dest)>.001)return false;
     const gap=d-distance(b.pose,dest);
     return (gap>0||gap===0&&b.id<a.id)&&gap<(a.length+b.length)/2+.18;
   });
   if(leader){
     a.speed=0;a.blockReason='行人排隊';a.blockerId=leader.id;
     a.wait+=dt;wait+=dt;a.detour=null;a.stagnant=0;return false;
   }
 }
 const permission=q=>{if(!committed&&a.route.crossings===0&&pedOnRoad(q,r))return false;if(!committed&&crossingGeometry.some(l=>crossingContains(q,l,Math.hypot(a.width,a.length)/2)&&pedestrianSignal(l)==='red'&&occupyingCrossing({...a,pose:q},l)))return false;
   if(!pedOnRoad(q,r))return true;let links=crossingGeometry.filter(l=>crossingContains(q,l,r));return links.length>0&&links.some(l=>{if(committed&&l.id===occupied.id)return true;if(pedestrianSignal(l)==='red')return false;return !neighbors.some(b=>b.metric!=='pedestrian'&&b.speed>.5&&Math.abs(b.pose.y-q.y)<1.2&&Math.hypot(b.pose.x-q.x,b.pose.z-q.z)<Math.max(4,b.speed*2+b.length/2)&&((q.x-b.pose.x)*Math.sin(b.pose.yaw)+(q.z-b.pose.z)*Math.cos(b.pose.yaw))>0)})};
 let blocker=null,reason='區域邊界／無安全路徑';const legal=q=>{if(!walkArea.allowed(q,r))return false;if(!permission(q)){reason=crossingGeometry.some(l=>crossingContains(q,l,r)&&pedestrianSignal(l)==='red'&&!committed)?'行人號誌等待':'穿越等待（來車）';return false}let hit=neighbors.find(b=>collides(a,q,b,b.pose,Math.min(.045,clearance(a,b))))||facilities.find(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.03));if(hit){blocker=hit.id;reason=hit.metric==='pedestrian'?'行人壅塞':'障礙物／車輛避讓';return false}return true};
 const targetAt=d=>pose(route,Math.min(route.length,d)),orient=(q,from)=>({...q,yaw:Math.atan2(q.x-from.x,q.z-from.z)});let goal=targetAt(a.progress+Math.max(.55,a.target*.8));if(committed&&(a.stagnant||0)>1.2){for(let d=a.progress+.5;d<=Math.min(route.length,a.progress+30);d+=.25){let q=targetAt(d);if(!pedOnRoad(q,r)&&!crossingContains(q,occupied,r)){goal=q;break}}}let d=Area.dist(p,goal);if(d<.25){goal=targetAt(a.progress+1.1);d=Area.dist(p,goal)}
 // Existing waypoints are revalidated on each step, so a moving obstacle cannot be crossed.
 if(a.detour?.length){while(a.detour.length&&Area.dist(p,a.detour[0])<.22)a.detour.shift();if(a.detour.length){let q=orient(a.detour[0],p);if(!legal(q))a.detour=null;else goal=q}else{a.progress=Math.max(a.progress,a.detourProgress||0);a.detour=null}}
 let dx=goal.x-p.x,dz=goal.z-p.z,len=Math.hypot(dx,dz)||1,step=Math.min(len,pedHurry(a,occupied)*dt),q=orient({...p,x:p.x+dx/len*step,z:p.z+dz/len*step,y:p.y+(goal.y-p.y)*step/len},p);
 // 2D local steering: evaluate forward alternatives, prioritizing goal and clearance.
 let clear=q=>legal(q)&&legal(orient(Area.lerp(p,q,.5),p));if(!clear(q)){if(reason==='行人號誌等待'){a.speed=0;a.lateralV=0;a.detour=null;a.stagnant=0;a.blockReason=reason;a.blockerId=null;a.wait+=dt;wait+=dt;return false}let best=null,score=-Infinity;for(let deg of [25,-25,50,-50,80,-80,110,-110,150,-150,180]){let ang=Math.atan2(dx,dz)+deg*Math.PI/180,c={...p,x:p.x+Math.sin(ang)*step,z:p.z+Math.cos(ang)*step,yaw:ang};if(!clear(c))continue;let spreading=!committed&&!pedOnRoad(p,r)&&reason==='行人壅塞'&&!pedOnRoad(c,r);if(Area.dist(c,goal)>Area.dist(p,goal)-(spreading?-.015:.012))continue;let v=-Area.dist(c,goal)-Math.abs(deg)*.003;for(let b of neighbors)if(b.metric==='pedestrian'){let dd=Area.dist(c,b.pose);if(dd<1.2)v-=.05/Math.max(.1,dd)}if(v>score){score=v;best=c}}q=best;}
 if((!q||(!a.detour?.length&&a.stagnant>1.2))&&elapsed>=(a.nextDetour||0)&&detourBudget>0){a.nextDetour=elapsed+(pedestrianMode==='legacy'?1.5:3)+(a.id%11)*.13;for(let advance of (pedestrianMode==='legacy'?[5,3,2,8]:[3,5])){let gd=Math.min(route.length,a.progress+advance),center=targetAt(gd);for(let offset of [0,-.55,.55,-1.1,1.1]){let g=orient(shiftPose(center,offset),p);if(!legal(g))continue;if(detourBudget<=0)break;detourBudget--;let path=Area.detour(p,g,x=>legal({...x,yaw:Math.atan2(x.x-p.x,x.z-p.z)}),pedestrianMode==='legacy'?10:5,.4,pedestrianMode==='legacy'?10000:220);if(path?.length){a.detour=path;a.detourProgress=gd;break}}if(a.detour?.length)break}}
 if(q&&Area.dist(q,p)>.005){let old=Area.dist(p,goal),moved=Area.dist(q,p);a.pose=q;a.speed=moved/dt;a.waitingCrossing=null;a.blockReason=null;a.blockerId=null;if(!a.detour?.length){let nearest=a.progress,err=Infinity;for(let delta=0;delta<=1.6;delta+=.1){let t=Math.min(route.length,a.progress+delta),e=Area.dist(q,targetAt(t));if(e<err){err=e;nearest=t}}if(err<1.1)a.progress=nearest;}if(Area.dist(q,targetAt(route.length))<.18&&a.progress>=route.length-1)a.progress=route.length;else a.progress=Math.min(a.progress,Math.max(0,route.length-.01));a.stagnant=(a.progress>prevProgress+.03||a.detour?.length&&Area.dist(q,goal)<old-.015)?0:(a.stagnant||0)+dt;return true}
 a.stagnant=(a.stagnant||0)+dt;a.speed=0;a.blockReason=reason;a.blockerId=blocker;a.wait+=dt;wait+=dt;return false}
function tick(dt=DT){detourBudget=pedestrianMode==='legacy'?1000:pedestrianMode==='full'?2:1;elapsed+=dt;advancePhases();clearReservations();hour=(hour+dt/3600)%24;for(let [entries,metrics] of [[j.entryPoints,['vehicle','bicycle']],[j.pedestrianEntries,pedestrianMode==='none'?[]:['pedestrian']]])for(let e of entries)for(let metric of metrics){if(metric==='pedestrian'&&pedestrianMode==='crossing'&&!pedRoutes.get(e.id)?.length)continue;let key=e.id+':'+metric,rate=D.value(e,hour,day,metric,scenario),n=backlog.get(key)||0;let lambda=rate*dt/3600,prob=Math.exp(-lambda),u=arrivalRand(key),arrivals=0,cumulative=prob;while(u>cumulative&&arrivals<20){arrivals++;prob*=lambda/arrivals;cumulative+=prob}for(let event of trafficEvents){if(event.entryId!==e.id||event.metric!==metric||elapsed<event.start)continue;let desired=Math.min(event.count,Math.floor(event.count*Math.max(0,elapsed-event.start)/event.duration+1e-7));if(desired>event.released){if(!event.released)eventLog.push({id:event.id,time:elapsed,kind:'start'});arrivals+=desired-event.released;event.released=desired;if(desired===event.count)eventLog.push({id:event.id,time:elapsed,kind:'complete'})}}n+=arrivals;requested+=arrivals;if(arrivals){let q=performance[key]??={completed:0,stoppedSeconds:0,boundarySeconds:0};q.arrivals=(q.arrivals||0)+arrivals}if(n>0&&add(e,metric))n--;backlog.set(key,n)}
 // Spatial hash of all current poses; update cells as agents move. Conservative swept OBB checks.
 for(let [key,n] of backlog){let q=performance[key]??={completed:0,stoppedSeconds:0,boundarySeconds:0};q.boundarySeconds+=n*dt}for(let a of agents){let key=a.entryId+':'+a.metric,q=performance[key]??={completed:0,stoppedSeconds:0,boundarySeconds:0};if(a.speed<(a.metric==='pedestrian'?.2:5/3.6)){q.stoppedSeconds+=dt;if(a.metric!=='pedestrian'&&/出口空間不足|穿越道後空間不足|下游/.test(a.blockReason||''))q.spillbackSeconds=(q.spillbackSeconds||0)+dt}}
 let pedRequests=new Map;for(let b of agents){if(b.metric!=='pedestrian'||b.fallen)continue;let l=upcomingCrossing(b,1.5);if(l||b.walkPass&&b.progress<=b.walkPass.end){
   const group=b.walkPass||b.route.passages?.find(t=>t.members.includes(l));
   if(!b.onCrosswalk&&group?.members.some(t=>pedestrianSignal(t)==='red'))continue;
   for(const t of group?.members||[l]){
     if((b.walkPass||pedestrianSignal(t)==='green')&&!pedRequests.has(t.id))pedRequests.set(t.id,b);
   }
 }}
 let grid=new Map,cell=12,key=(p)=>Math.floor(p.x/cell)+','+Math.floor(p.z/cell);function put(a){let k=key(a.pose);if(!grid.has(k))grid.set(k,new Set);grid.get(k).add(a)}agents.forEach(put);function near(p){let out=new Set,x=Math.floor(p.x/cell),z=Math.floor(p.z/cell);for(let i=-3;i<=3;i++)for(let k=-3;k<=3;k++)for(let a of grid.get((x+i)+','+(z+k))||[])out.add(a);return out}
 for(let a of [...agents].sort((a,b)=>b.progress-a.progress||a.id-b.id)){if(a.fallen){grid.get(key(a.pose))?.delete(a);advanceFall(a,dt);put(a);continue}a.blockReason=null;a.blockerId=null;a.blockSection=null;let p=a.pose,neighbors=[...near(p)].filter(b=>b!==a);if(a.areaWalk){grid.get(key(p))?.delete(a);a.waitingCrossing=null;pedestrianAreaStep(a,neighbors,dt);put(a);continue}considerLaneChange(a,neighbors);let gap=Infinity,lead=0,front=null;for(let b of neighbors){let dx=b.pose.x-p.x,dz=b.pose.z-p.z,along=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw),lat=Math.abs(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw));if(Math.abs(b.pose.y-p.y)<1.5&&(b.metric==='pedestrian'||Math.cos(b.pose.yaw-p.yaw)>.7)&&along>0&&lat<(a.width+b.width)/2+clearance(a,b)&&along<gap+(a.length+b.length)/2){gap=Math.max(.05,along-(a.length+b.length)/2);lead=b.speed;front=b}}// Movement reservations retain whole-node exclusion unless the two movements are certified compatible.
 let gate=Infinity,insideCrossing=false;if(a.metric==='pedestrian'&&!a.areaWalk){for(let l of crossingGeometry){if(pedestrianSignal(l)!=='red'||occupyingCrossing(a,l))continue;for(let d=a.progress;d<=Math.min(terminal(a),a.progress+Math.max(2,a.speed*dt+1));d+=.1){if(crossingContains(agentPose(a,d),l,Math.max(a.width,a.length)/2+.05)){gate=Math.min(gate,Math.max(a.progress,d-.2));a.blockReason='行人紅燈';break}}}}if(a.metric!=='pedestrian')for(let cross of vehicleBlocks(a)){if(a.progress>cross.end+.001)continue;if(a.progress>=cross.start){insideCrossing=true;continue}let stop=Math.max(0,cross.start-.25),d=stop-a.progress;if(d>Math.max(20,a.speed*a.speed/6+6))break;let end=Math.min(terminal(a),cross.end+Math.max(.6,(behavior[a.type]?.gap||.55)+.5)),obstacle=null;let occupied=agents.find(b=>b!==a&&b.metric==='pedestrian'&&crossingGeometry.some(l=>cross.ids.includes(l.crossingId||l.id)&&(occupyingCrossing(b,l)||pedRequests.get(l.id)===b)));if(occupied)obstacle=occupied;for(let t=Math.max(a.progress,stop);t<=end+.001&&!obstacle;t+=.25){let q=shiftPose(agentPose(a,Math.min(t,end)),a.lateral||0);obstacle=[...near(q)].find(b=>b!==a&&collides(a,q,b,b.pose,packedGap(a,q,b)))||facilities.find(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.02))}if(!obstacle){let q=shiftPose(agentPose(a,end),a.lateral||0);obstacle=[...near(q)].find(b=>b!==a&&collides(a,q,b,b.pose,packedGap(a,q,b)))}if(obstacle){gate=Math.min(gate,Math.max(a.progress,stop));a.blockReason=obstacle.metric==='pedestrian'?'行人穿越':'穿越道後空間不足';a.blockerId=obstacle.id;yieldSteps++;break}}
 let brakingCap=Infinity;
 if(a.metric!=='pedestrian')for(const z of a.route.zones||[]){
   const approach=approachFor(a,z),clear=clearanceEnd(a,z),key=reservationKey(z,a);
   if(a.progress>clear){reservations.delete(key);continue}
   const d=approach-a.progress;
   const turn=movementById.get(z.movementId)?.turn;
   if((turn==='left'||turn==='right')&&d<32){
     for(const b of neighbors){
       if(b.metric==='pedestrian'||b.fallen)continue;
       const q=b.route.zones?.find(t=>t.nodeId===z.nodeId&&t.movementId===z.movementId);
       if(!q||b.progress<approachFor(b,q))continue;
       const room=b.progress-q.start-(a.progress-z.start)-(a.length+b.length)/2;
       if(room>=0&&room<gap){gap=room;lead=b.speed;front=b}
     }
   }
   const group=j.signalGroups.find(g=>g.enabled&&g.movementIds?.includes(z.movementId));
   const color=group?effectiveSignal(group,z.movementId):enabledGroups(z.nodeId).length?'red':'off';
   const stop=color!=='green'&&color!=='off';
   if(!stop&&brakingForYellow.get(a)===z)brakingForYellow.delete(a);
   if(reservations.has(key)){
     if(committed(a,z))continue;
     // A green booking is provisional. Recheck the exit before crossing.
     reservations.delete(key);
     if(departures.get(a)?.zone===z)departures.delete(a);
   }
   if(gate<approach-1e-6)break;
   if(stop){
     gate=Math.min(gate,Math.max(a.progress,approach));
     brakingCap=yellowCap(a,z,d,dt,color);
     a.blockReason=color==='yellow'?'黃燈減速':'紅燈';yieldSteps++;break;
   }
   const book=d<=Math.max(2,a.speed*dt+1);
   // Preview within stopping distance, but don't reserve a distant light.
   // No virtual stop at a green light with a clear path.
   if(!book){
     if(!group){gate=Math.min(gate,approach);break}
     if(d>Math.max(3,a.speed*a.speed/6+a.speed*.5+1))break;
   }
   const circulating=z.roundaboutEntry&&agents.some(b=>b!==a&&b.metric!=='pedestrian'&&!b.fallen&&b.route.zones?.some(q=>q.nodeId===z.nodeId&&q.roundaboutThrough&&q.start-b.progress<Math.max(6,b.speed*2)&&q.end+b.length/2>b.progress));
   if(circulating){gate=Math.min(gate,Math.max(a.progress,approach));a.blockReason='圓環讓行';yieldSteps++;break}
   const priority=priorityTraffic(a,z,group);
   if(priority){
     gate=Math.min(gate,Math.max(a.progress,approach));
     a.blockReason=priority.reason;a.blockerId=priority.vehicle.id;yieldSteps++;break;
   }
   const motion=movementById.get(z.movementId)?.turn;
   const stream=group&&!z.roundaboutEntry&&!z.roundaboutThrough&&['through','left','right'].includes(motion);

   const leaders=new Set;
   let owner=null;
   for(const h of heldZones(z.nodeId)){
     if(h.a===a||group&&compatible(z.nodeId,z.movementId,h.z.movementId))continue;
     // A provisional request from behind cannot take the lane head's slot.
     // The physical sweep below still checks the follower's actual footprint.
     if(group&&!committed(h.a,h.z)&&movementById.get(h.z.movementId)?.fromLane===movementById.get(z.movementId)?.fromLane){
       const back=approachFor(h.a,h.z)-h.a.progress-d;
       if(back>1e-6||Math.abs(back)<=1e-6&&a.id<h.a.id){
         reservations.delete(reservationKey(h.z,h.a));
         if(departures.get(h.a)?.zone===h.z)departures.delete(h.a);
         continue;
       }
     }
     if(stream&&h.z.movementId===z.movementId&&Number.isFinite(leaderRear(a,z,h.a)))continue;
     if(group&&independentTurns(a,z,h.a,h.z))continue;
     owner=h.a;break;
   }
   if(owner){gate=Math.min(gate,Math.max(a.progress,approach));a.blockReason='路口預約等待';a.blockerId=owner.id;yieldSteps++;break}
   // Keep enough downstream room for each moving leader still in the
   // junction. They follow IDM and the normal body sweep at every tick.
   // Neither a standing queue nor a different trajectory gets this exemption.
   let obstacle=null,section=null;
   const departure=departurePath(a,z,approach);
   const end=stream?exitRoom(a,z,clear,leaders):Math.min(terminal(a),clear+.6);
   const start=Math.max(a.progress,approach);
   // Cull once per preview. Distance along the path bounds displacement
   // from the midpoint even on a bend. The fine sweep still uses oriented
   // bodies at 35 cm intervals and the exact downstream endpoint.
   const middle=agentPose(a,(start+end)/2);
   const reach=Math.abs(end-start)/2+Math.hypot(a.width,a.length)/2+.12+Math.abs(departure?.offset||0);
   const nearby=b=>Math.hypot(b.pose.x-middle.x,b.pose.z-middle.z)<=
     reach+Math.hypot(b.width,b.fallen?Math.max(b.height,b.length):b.length)/2;
   const traffic=agents.filter(b=>b!==a&&b.metric!=='pedestrian'&&nearby(b)&&
     !leaders.has(b));
   const posts=facilities.filter(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&nearby(b));
   for(let t=start;!obstacle&&(traffic.length||posts.length);t+=.35){
     const d=Math.min(t,end),base=agentPose(a,d);
     const q=departure?shiftPose(base,departureOffset(departure,d)):base;
     obstacle=traffic.find(b=>collides(a,q,b,b.pose,d<z.start?packedGap(a,q,b,z):.12))||
       posts.find(b=>collides(a,q,b,b.pose,.02));
     if(obstacle)section=d<z.start?'入口匯入':d<=z.end?'路口內路徑':'出口車道';
     if(t>=end)break;
   }
   if(obstacle){
     gate=Math.min(gate,Math.max(a.progress,approach));
     a.blockSection=section;
     a.blockReason=obstacle.metric==='facility'?'設施阻擋轉彎':'轉彎／出口空間不足';
     a.blockerId=obstacle.id;yieldSteps++;break;
   }
   if(!book)break;
   if(departure&&!departures.has(a))departures.set(a,departure);
   reservations.set(key,a.id);
 }
 let social=a.metric==='pedestrian'?socialForce(a,neighbors,dt):null,lateral=(social&&gate<=a.progress+.02?(a.lateral||0):social?.offset)??(insideCrossing?(a.lateral||0):packing(a,neighbors,gate)),baseTarget=a.metric==='pedestrian'?Math.min(pedHurry(a,crossingGeometry.find(l=>occupyingCrossing(a,l))), (social?.target??a.target)*(pedHurry(a,crossingGeometry.find(l=>occupyingCrossing(a,l)))/Math.max(.1,a.target))):social?.target??a.target,target=Number.isFinite(gate)?Math.max(.1,Math.min(baseTarget,Math.sqrt(Math.max(0,2*3*(gate-a.progress))))):baseTarget,accel=(behavior[a.type]||behavior.car).a,acc=idm(a.type,a.speed,target,gap,lead),speed=Math.min(brakingCap,clamp(a.speed+clamp(acc,-6,accel)*dt,0,target)),next=Math.max(a.progress,Math.min(terminal(a),gate,a.progress+speed*dt));
 const plan=departures.get(a);
 if(plan){
   // Match the lateral slew limit of packing, including on short approaches.
   const step=.065*(plan.end-plan.hold)/Math.abs(plan.offset);
   const limit=Math.max(plan.hold,a.progress)+step;
   if(next>limit&&limit<plan.end){next=limit;speed=(next-a.progress)/dt}
   lateral=departureOffset(plan,next);
 }
 const np=shiftPose(agentPose(a,next),lateral);let bad=false,contact=null;for(let k=1,steps=Math.max(1,Math.ceil(Math.max(next-a.progress,Math.abs(lateral-(a.lateral||0)))/.12));k<=steps;k++){let q=k===steps?np:shiftPose(agentPose(a,a.progress+(next-a.progress)*k/steps),(a.lateral||0)+(lateral-(a.lateral||0))*k/steps);let hit=neighbors.find(b=>collides(a,q,b,b.pose))||facilities.find(b=>(b.group.enabled||b.group.source?.startsWith('OSM'))&&collides(a,q,b,b.pose,.02));if(hit){bad=true;a.blockerId=hit.id;a.blockReason=hit.metric==='facility'?'設施碰撞':hit.metric==='pedestrian'?'行人避碰':'個體碰撞';if(a.metric!=='pedestrian'&&!contact){let real=neighbors.find(b=>b.metric==='pedestrian'&&!b.fallen&&collides(a,q,b,b.pose,0));if(real)contact=real}if(!contact&&hit.metric!=='pedestrian')break}}if(!bad){grid.get(key(p))?.delete(a);a.progress=next;a.pose=np;a.lateral=lateral;if(plan&&next>=plan.end)departures.delete(a);if(social)a.lateralV=gate<=a.progress+.02?0:social.vel;a.speed=next>=gate-1e-6?0:speed;put(a)}else{if(contact&&speed>1.5&&next>a.progress){fall(contact,{pose:p,speed});incidents++}a.speed=0;blocked++}if(a.speed<.2){if(insideCrossing)a.blockReason='穿越道內受阻：'+(a.blockReason||'前方安全空間不足');if(!a.blockReason&&front)a.blockerId=front.id;a.blockReason??=Number.isFinite(gap)?'前車等待':'低速／起步';a.wait+=dt;wait+=dt}}
 // Continuous low-speed seconds use the model clock, never UI wall time or cumulative wait.
 for(const a of agents)if(a.metric!=='pedestrian'){
   a.queueSeconds=a.speed<.2?(a.queueSeconds||0)+dt:0;
   const reason=a.queueSeconds?[a.blockReason,a.blockSection,a.blockerId].join('|'):null;
   a.reasonSeconds=reason?dt+(reason===a.slowReason?(a.reasonSeconds||0):0):0;
   a.slowReason=reason;
 }else{
   a.queueSeconds=!a.fallen&&a.speed<.2?(a.queueSeconds||0)+dt:0;
   const reason=a.queueSeconds?a.blockReason:null;
   a.reasonSeconds=!a.queueSeconds?0:dt+(reason===a.slowReason?(a.reasonSeconds||0):0);
   a.slowReason=reason;
   if(!a.queueSeconds)a.greenBlockedSeconds=0;
   else {
     const run=a.walkPass||a.route.passages?.find(w=>w.end>a.progress&&a.progress+3>=w.stage);
     const green=run&&!a.onCrosswalk&&run.members.every(l=>pedestrianSignal(l)==='green');
     a.greenBlockedSeconds=(a.greenBlockedSeconds||0)+(green?dt:0);
   }
   recordCrossing(a,dt);
 }
 agents=agents.filter(a=>{if(!a.fallen&&a.progress>=terminal(a)-.001&&(!a.areaWalk||Area.dist(a.pose,pose(a.route.path,a.route.path.length))<.19)){if(a.route.buildingId&&indoor.has(a.route.buildingId)){indoor.get(a.route.buildingId).push({agent:a,ready:elapsed+30+rand()*90});indoorEntered++}done++;let k=a.entryId+':'+a.metric; (performance[k]??={completed:0,stoppedSeconds:0,boundarySeconds:0}).completed++;let history=completedByEntry.get(k)||[];history.push(elapsed);while(history.length&&history[0]<elapsed-300)history.shift();completedByEntry.set(k,history);for(let [k,v] of reservations)if(v===a.id)reservations.delete(k);return false}return true});for(let [node] of holderProgress)if(!heldZone(node))holderProgress.delete(node);for(let node of new Set([...reservations.keys()].map(k=>JSON.parse(k)[0]))){let h=heldZone(node);if(!h){holderProgress.delete(node);continue}let old=holderProgress.get(node);if(!old||old.id!==h.a.id||Math.abs(h.a.progress-old.progress)>.20)holderProgress.set(node,{id:h.a.id,progress:h.a.progress,since:elapsed});}for(let [node] of phaseNodes){let allRed=enabledGroups(node).every(g=>effectiveSignal(g)==='red');if(allRed){if(!allRedSince.has(node))allRedSince.set(node,elapsed)}else allRedSince.delete(node)}}
 function step(n=1,diagnostics=true){for(let i=0;i<n;i++){driveAI();tick(DT)}if(diagnostics)return stats()}
 function roadStats(entry,metric='vehicle'){let key=entry.id+':'+metric,n=(completedByEntry.get(key)||[]).filter(t=>t>=elapsed-300).length,window=Math.min(elapsed,300),actual=window>0?n*3600/window:null;let queue=backlog.get(key)||0,active=agents.filter(a=>a.entryId===entry.id&&a.metric===metric);let capacity=null;if(metric!=='pedestrian'&&signalMode==='fixed'){let ls=(entry.laneIds||[]).map(id=>laneIndex.get(id)).filter(l=>l&&l.enabled!==false),mix=metric==='bicycle'?[['bicycle',1]]:Object.entries(vehicleMix);let meanHeadway=mix.reduce((n,[t,w])=>{let v=Math.min(8,sizes[t][3]),b=behavior[t];return n+w*(b.T+(sizes[t][1]+b.gap)/v)},0);capacity=ls.reduce((n,l)=>{let g=j.signalGroups.find(g=>g.enabled&&g.laneIds.includes(l.id));let ps=nodePlan(g?.nodeId)?.phases.filter(p=>fixedEnabled(g.nodeId,p))||[],cycle=ps.reduce((v,p)=>v+greenTime(g.nodeId,p.id)+YELLOW+ALL_RED,0)+(g&&walkScheduled(g.nodeId)?Math.max(7,greenTime(g.nodeId,'@walk'))+ALL_RED:0);let duty=g&&cycle?ps.filter(p=>p.groupIds.includes(g.id)).reduce((v,p)=>v+greenTime(g.nodeId,p.id),0)/cycle:1;return n+3600/meanHeadway*duty},0)}return {completed:n,window,actual,queue,waiting:active.filter(a=>a.speed<.2).length,capacity,capacityKind:'nominal discharge estimate; not measured or calibrated'}}
 function refreshStopLine(sl){for(let a of agents){let changed=false;let zones=(a.route.zones||[]).map(z=>{if(z.stopLineId!==sl.id||!Number.isFinite(z.baseStop))return z;let next=z.baseStop-(sl.upstream||0);if(a.progress+a.length/2+.3<next&&a.progress+a.length/2+.3<z.stop){changed=true;return {...z,stop:next}}return z});if(changed)a.route={...a.route,zones}}alternativeCache.clear();vehicleRoutes=routeNetwork(j);refreshCrossSignals();}
 function evaluation(){let rows=Object.entries(performance).map(([id,x])=>({id,metric:id.split(':').at(-1),arrivals:x.arrivals||0,completed:x.completed||0,delay:(x.stoppedSeconds||0)+(x.boundarySeconds||0),boundary:x.boundarySeconds||0,spillback:x.spillbackSeconds||0}));let aggregate=rs=>({arrivals:rs.reduce((s,r)=>s+r.arrivals,0),completed:rs.reduce((s,r)=>s+r.completed,0),delay:rs.reduce((s,r)=>s+r.delay,0),boundary:rs.reduce((s,r)=>s+r.boundary,0),spillback:rs.reduce((s,r)=>s+r.spillback,0)}),vehicle=aggregate(rows.filter(r=>r.metric!=='pedestrian')),pedestrian=aggregate(rows.filter(r=>r.metric==='pedestrian')),d=rows.filter(r=>r.arrivals>0).map(r=>r.delay/r.arrivals),fairness=d.length?Math.max(...d)-Math.min(...d):0;let out={elapsed,vehicle,pedestrian,crossingService:crossingService(),fairness,unfinished:Math.max(requested-done,agents.length+[...backlog.values()].reduce((n,x)=>n+x,0)),rejected:unroutable,rows,incidents,unit:'agent seconds; stopped threshold vehicles 5 km/h, pedestrians 0.2 m/s; disparity of per-arrival stopped+boundary time'};let base=baseline?.result?.evaluation;if(base&&Math.abs(base.elapsed-elapsed)<.11){let ratio=(a,b,sign)=>b>0?sign*(a-b)/b:null;out.relative={vehicleDelay:ratio(vehicle.delay,base.vehicle.delay,-1),vehicleThroughput:ratio(vehicle.completed,base.vehicle.completed,1),pedestrianDelay:ratio(pedestrian.delay,base.pedestrian.delay,-1),pedestrianThroughput:ratio(pedestrian.completed,base.pedestrian.completed,1),fairness:ratio(fairness,base.fairness,-1),boundary:ratio(vehicle.boundary+pedestrian.boundary,base.vehicle.boundary+base.pedestrian.boundary,-1),spillback:ratio(vehicle.spillback,base.vehicle.spillback,-1),provisional:true};let values=Object.entries(out.relative).filter(([k,v])=>typeof v==='number'&&Number.isFinite(v)).map(([k,v])=>v);out.score=values.length?values.reduce((a,b)=>a+b,0)/values.length:null;out.scoreCoverage=values.length+'/7';out.scoreMethod='Equal weight mean of defined relative improvements; not a calibrated reward';}return out}
function stats(){return {crossingService:crossingService(),pedestrianMode,hour,day,elapsed,indoorEntered,indoorDeparted,indoorPopulation:[...indoor.values()].reduce((n,p)=>n+p.length,0),vehicleCounts:JSON.parse(JSON.stringify(vehicleCounts)),blockReasons:agents.filter(a=>a.speed<.2&&!a.fallen).reduce((m,a)=>(m[a.blockReason||'低速／起步']=(m[a.blockReason||'低速／起步']||0)+1,m),{}),signals:signalDiagnostics(),packed:agents.filter(a=>narrowType(a)&&Math.abs(a.lateral||0)>.06).length,geometryMode:settings.geometryMode||'simplified',laneChanges,meanCompletedPerHour:elapsed?done*3600/elapsed:0,meanActiveSpeed:agents.length?agents.reduce((n,a)=>n+a.speed,0)/agents.length:0,active:agents.length,done,spawned,requested,unroutable,unfit,yieldSteps,reservedNodes:new Set([...reservations.keys()].map(k=>JSON.parse(k)[0])).size,reservationCount:reservations.size,pedestrianActive:agents.filter(a=>a.metric==='pedestrian').length,fallen:agents.filter(a=>a.fallen).length,incidents,signalGroups:j.signalGroups.filter(g=>g.enabled&&g.movementIds?.length).length,queued:[...backlog.values()].reduce((n,x)=>n+x,0),waitingSeconds:wait,blockedSteps:blocked,routableEntries:[...vehicleRoutes.values()].filter(x=>x.length).length,walkableEntries:[...pedRoutes.values()].filter(x=>x.length).length}}
 return {step,intent,stats,evaluation,linkedSignals,aiObservation,aiRequest,aiStatus,aiShape,setPolicies,setBaseline(v){baseline=v},setStrategy,strategyConfig:()=>({...strategySettings}),roadStats,refreshStopLine,setPhaseEnabled,setDetector,detectorConfig,setPedPolicy,setHurry(v){hurry=!!v},setSignalMode,requestSignal,setTiming,setCycle,scheduleEvent,pedestrianSignal,pedestrianStatus,getPlan,get trafficEvents(){return trafficEvents.map(e=>({...e}))},movementState(g,id){return phaseState(g,id)},setVehicleMix(v){vehicleMix=normalizeMix(v)},setPedMix(v){pedMix=normalizePedMix(v)},exportControl(){return {schemaVersion:4,ai:aiStatus(),pedestrianMode,strategy:{...strategySettings},strategyDiagnostics:[...strategyDiagnostics].map(([nodeId,v])=>({nodeId,...v})),strategyLog:strategyLog.slice(),evaluation:evaluation(),mode:signalMode,usedModes:[...usedModes],detectors:JSON.parse(JSON.stringify(detectorSettings)),pedPolicies:{...pedPolicies},fixedPhases:{...fixedPhases},hurry,seed:settings.seed??417,startHour:settings.hour??7.5,day,scenario,elapsed,units:{time:'s',distance:'m',flow:'agents/h'},vehicleMix:{...vehicleMix},pedMix:{...pedMix},phases:getPlan(),pedestrianSignals:crossingLinks(j).map(pedestrianStatus),timings:{...timings},events:trafficEvents.map(e=>({...e})),eventLog:eventLog.slice(),phaseLog:phaseEvents.slice(),performance:JSON.parse(JSON.stringify(performance)),stats:stats(),baseline}},get signalMode(){return signalMode},get phaseEvents(){return phaseEvents.map(e=>({...e}))},get indoor(){return indoor},get agents(){return agents},get routes(){return vehicleRoutes},get pedestrianRoutes(){return pedRoutes},signalState(g){return effectiveSignal(g)},mainSignal,setScenario(v){scenario=v},setDay(v){day=v},rebuildRoutes(){alternativeCache.clear();pedConflictCache.clear();vehicleRoutes=routeNetwork(j);pedRoutes=modePedestrianNetwork(j,pedestrianMode);refreshCrossSignals()}}}
const api={create,crossingRoutes,phasePlan,normalizeStrategy,pressureScores,predictivePlan,normalizeMix,normalizePedMix,normalizeDetector,crossingPolicy,packingOffsets,exitPose,terminal,routeNetwork,pedestrianNetwork,odWeights,pose,path,DT,sizes,signalState,fall,advanceFall,crossingDistances,crossingBlocks,desiredGap,idm,clearance,socialForce,behavior,mobilDecision,laneNeighbors,crossingLinks};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PBFJunctionSimulation=api;
})(globalThis);
