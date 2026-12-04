'use strict';
// v0.85. Source layer is ordinal, NOT a measured altitude. All dimensions below are model estimates.
function roadLevel(t){let l=Number(t.layer)||0;const yes=k=>t[k]&&t[k]!=='no'&&t[k]!=='false'&&t[k]!=='0';if(yes('tunnel')&&t.tunnel!=='building_passage')return -Math.max(1,Math.min(3,Math.abs(l)));if(yes('bridge'))return Math.max(1,Math.min(3,Math.abs(l)));return Math.round(clamp(l,-3,3))}
const VR_GRADE=.09,VR_CLEAR=5.5,VR_ROOF=4.5;
function roadProjection(r,x,z){let dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,t=clamp(((x-r.a.x)*dx+(z-r.a.z)*dz)/(dx*dx+dz*dz||1),0,1);return {t,d:Math.hypot(x-mix(r.a.x,r.b.x,t),z-mix(r.a.z,r.b.z,t))}}
function roadNodeKey(p){return Math.round(p.x*5)+','+Math.round(p.z*5)}
// Positive structures use a bank-to-bank datum, not the riverbed DEM.
// For a simple chain, two-anchor distance weights give a linear longitudinal datum.
// A partial component is provisional: one known bank is held constant; no bank uses
// the median of terminal samples. Retain prior datum at overlapping nodes if available.
function bridgeDatums(s,graph,ground,positions){
 const result=new Map(),seen=new Set(),previous=s.bridgePrevious||new Map();s.bridgeDatumNodes=new Map();s.bridgeDiagnostics={anchored:0,provisional:0};
 for(let start of graph.keys()){
  if(!start.startsWith('1:')&&!start.startsWith('2:')&&!start.startsWith('3:')||seen.has(start))continue;
  let comp=[start];seen.add(start);for(let i=0;i<comp.length;i++)for(let [n] of graph.get(comp[i])||[])if(!seen.has(n)){seen.add(n);comp.push(n)}
  let anchors=comp.filter(k=>ground.has(k.slice(k.indexOf(':')+1))),complete=anchors.length>=2;
  if(complete)s.bridgeDiagnostics.anchored++;else s.bridgeDiagnostics.provisional++;
  let values=new Map(anchors.map(k=>{let p=positions.get(k);return [k,groundHeight(s,p.x,p.z)]}));
  // Reuse an overlapping window's datum rather than re-sampling the bed. These are
  // provisional continuity references, never claimed as physical bank measurements.
  if(!complete)for(let k of comp)if(!values.has(k)&&previous.has(k))values.set(k,previous.get(k));
  if(!values.size){let ends=comp.filter(k=>new Set((graph.get(k)||[]).map(e=>e[0])).size<=1),h=(ends.length?ends:comp).map(k=>{let p=positions.get(k);return groundHeight(s,p.x,p.z)}).sort((a,b)=>a-b),m=h.length>>1,datum=h.length%2?h[m]:(h[m-1]+h[m])/2;for(let k of comp)result.set(k,datum);continue}
  let near=new Map(),queue=[];
  function offer(k,source,d){let a=near.get(k)||[],old=a.find(q=>q.source===source);if(old&&old.d<=d+1e-8)return;if(!old&&a.length===2&&d>=a[1].d-1e-8)return;a=a.filter(q=>q.source!==source);a.push({source,d});a.sort((a,b)=>a.d-b.d||a.source.localeCompare(b.source));a=a.slice(0,2);near.set(k,a);if(a.some(q=>q.source===source))queue.push({k,source,d})}
  for(let k of values.keys())offer(k,k,0);for(let i=0;i<queue.length;i++){let {k,source,d}=queue[i];if(!(near.get(k)||[]).some(q=>q.source===source&&q.d===d))continue;for(let [n,len] of graph.get(k)||[])offer(n,source,d+len)}
  for(let k of comp){let a=near.get(k)||[],y=values.get(k);if(y===undefined){let [u,w]=a;y=w?(values.get(u.source)*w.d+values.get(w.source)*u.d)/(u.d+w.d||1):values.get(u.source)}result.set(k,y)}
 }
 s.bridgeDatumNodes=result;return result;
}
function prepareVerticalRoads(s){s.vertical=[];s.portalGrid=new Map;s.verticalGrid=new Map;s.portalCuts=[];s.verticalJunctions=[];s.verticalJunctionGrid=new Map;if(s.kind!=='city')return;let roads=s.roads,ground=new Set(s.bridgeGroundNodes||[]),graph=new Map,positions=new Map;for(let r of roads){if(!r.level){ground.add(roadNodeKey(r.a));ground.add(roadNodeKey(r.b));continue}for(let [p,q] of [[r.a,r.b],[r.b,r.a]]){let k=r.level+':'+roadNodeKey(p),n=r.level+':'+roadNodeKey(q);positions.set(k,p);if(!graph.has(k))graph.set(k,[]);graph.get(k).push([n,Math.hypot(p.x-q.x,p.z-q.z)])}}
 const bridgeBase=bridgeDatums(s,graph,ground,positions);
 // Connected positive layers can change at an OSM junction. Do not connect merely crossing centerlines.
 const endpointGroups=new Map();for(let r of roads)if(r.level>0)for(let p of [r.a,r.b]){let k=roadNodeKey(p);if(!endpointGroups.has(k))endpointGroups.set(k,[]);endpointGroups.get(k).push({r,p,k:r.level+':'+k})}

 // Distance from known at-grade connections. Do not treat clipped tile endpoints as portals.
 let distances=new Map,queue=[];for(let k of graph.keys())if(ground.has(k.slice(k.indexOf(':')+1))){distances.set(k,0);queue.push([k,0])}for(let i=0;i<queue.length;i++){let [k,d]=queue[i];if(d!==distances.get(k))continue;for(let [n,len] of graph.get(k)||[]){let next=d+len;if(next>VR_CLEAR*3/VR_GRADE||next>=(distances.get(n)??Infinity))continue;distances.set(n,next);queue.push([n,next])}}
 for(let r of roads){if(!r.level)continue;let len=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),target=VR_CLEAR*Math.abs(r.level),da=distances.get(r.level+':'+roadNodeKey(r.a))??Infinity,db=distances.get(r.level+':'+roadNodeKey(r.b))??Infinity;const offset=t=>Math.sign(r.level)*Math.min(target,VR_GRADE*Math.min(da+t*len,db+(1-t)*len));let nx=(r.b.z-r.a.z)/len,nz=-(r.b.x-r.a.x)/len;let n=Math.max(1,Math.ceil(len/2.5)),ts=Array.from({length:n+1},(_,i)=>i/n);for(let d of [target,VR_ROOF+.4]){let a=(d/VR_GRADE-da)/len,b=1-(d/VR_GRADE-db)/len;for(let t of [a,b])if(t>0&&t<1)ts.push(t)}if(Number.isFinite(da+db)){let t=(db+len-da)/(2*len);if(t>0&&t<1)ts.push(t)}ts=[...new Set(ts)].sort((a,b)=>a-b);r.verticalProfile=ts.map(t=>{let x=mix(r.a.x,r.b.x,t),z=mix(r.a.z,r.b.z,t),off=offset(t);let ga=bridgeBase.get(r.level+':'+roadNodeKey(r.a)),gb=bridgeBase.get(r.level+':'+roadNodeKey(r.b)),base=r.level>0&&Number.isFinite(ga)&&Number.isFinite(gb)?mix(ga,gb,t):groundHeight(s,x,z);return {t,x,z,off,y:base+off}});for(let i=1;i<r.verticalProfile.length;i++){let a=r.verticalProfile[i-1],b=r.verticalProfile[i];if(Math.hypot(b.x-a.x,b.z-a.z)<1e-5)continue;let piece={r,a,b,nx,nz,width:r.width,open:r.level<0&&Math.min(-a.off,-b.off)<VR_ROOF+.4-1e-6};s.vertical.push(piece);let pad=r.width/2+.5;gridAdd(s.verticalGrid,piece,Math.min(a.x,b.x)-pad,Math.max(a.x,b.x)+pad,Math.min(a.z,b.z)-pad,Math.max(a.z,b.z)+pad);if(piece.open){let cut=verticalQuad(piece,r.width/2+.25,0).map(p=>({x:p.x,z:p.z}));s.portalCuts.push(cut);gridAdd(s.portalGrid,cut,Math.min(a.x,b.x)-pad,Math.max(a.x,b.x)+pad,Math.min(a.z,b.z)-pad,Math.max(a.z,b.z)+pad)}}}
 // Preserve physical deck (datum + clearance), not just datum, in a clipped streaming window.
 const oldDeck=s.bridgeDeckPrevious||new Map(),deck=new Map(),seen=new Set();
 for(let start of graph.keys()){if(!/^[123]:/.test(start)||seen.has(start))continue;let comp=[start];seen.add(start);for(let i=0;i<comp.length;i++)for(let [n] of graph.get(comp[i])||[])if(!seen.has(n)){seen.add(n);comp.push(n)}
  let anchors=comp.filter(k=>ground.has(k.slice(k.indexOf(':')+1))),partial=anchors.length<2;
  for(let k of comp){let p=positions.get(k),level=Number(k.split(':')[0]),y=bridgeBase.get(k)+Math.min(VR_CLEAR*level,VR_GRADE*(distances.get(k)??Infinity));if(partial&&!ground.has(k.slice(k.indexOf(':')+1))&&oldDeck.has(k))y=oldDeck.get(k);deck.set(k,y)}
 }
 // If connected positive road pieces change layer, use one shared endpoint elevation.
 for(let [key,group] of endpointGroups){if(group.length<2)continue;let ks=[...new Set(group.map(a=>a.k))],ys=ks.map(k=>deck.get(k)).filter(Number.isFinite);if(ys.length<2)continue;let y=ground.has(key)?groundHeight(s,group[0].p.x,group[0].p.z):ys.reduce((a,b)=>a+b,0)/ys.length;for(let k of ks)deck.set(k,y)}
 for(let r of roads){if(r.level<=0||!r.verticalProfile?.length)continue;let p=r.verticalProfile,a=deck.get(r.level+':'+roadNodeKey(r.a)),b=deck.get(r.level+':'+roadNodeKey(r.b)),da=a-p[0].y,db=b-p.at(-1).y;if(!Number.isFinite(da+db))continue;for(let q of p)q.y+=mix(da,db,q.t)}
 s.bridgeDeckNodes=deck;
 prepareVerticalJunctions(s);
}
// Shared, same-height road endpoints define junctions, not planar crossings.
function prepareVerticalJunctions(s){
 const nodes=new Map,neighbors=new Map;
 for(let r of s.roads)for(let p of [r.a,r.b]){let k=roadNodeKey(p);if(!nodes.has(k))nodes.set(k,[]);nodes.get(k).push({r,p,y:roadY(s,r,p.x,p.z)})}
 for(let group of nodes.values()){
  let used=new Set;
  for(let a of group){if(a.r.level<=0)continue;let peers=group.filter(b=>b.r!==a.r&&b.r.level>=0&&Math.abs(a.y-b.y)<=.32);if(!peers.length)continue;if(!neighbors.has(a.r))neighbors.set(a.r,new Set);for(let b of peers)neighbors.get(a.r).add(b.r);
   if(used.has(a.r))continue;used.add(a.r);for(let b of peers)used.add(b.r);
   let pts=[];for(let b of [a,...peers]){let r=b.r,l=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),nx=(r.b.z-r.a.z)/l,nz=-(r.b.x-r.a.x)/l;for(let k of [-1,1])pts.push(v(b.p.x+nx*r.width/2*k,a.y,b.p.z+nz*r.width/2*k))}
   let poly=verticalJunctionHull(pts);if(poly.length<3)continue;let j={poly,y:a.y,r:a.r,owners:new Set([a,...peers].map(b=>b.r))};s.verticalJunctions.push(j);gridAdd(s.verticalJunctionGrid,j,Math.min(...poly.map(p=>p.x)),Math.max(...poly.map(p=>p.x)),Math.min(...poly.map(p=>p.z)),Math.max(...poly.map(p=>p.z)));
  }
 }
 const peerCache=new Map;for(let p of s.vertical){if(p.r.level<=0)continue;p.railRuns={};
  // Follow connected segments locally, including multiple short pieces in merges/splits.
  let peers=peerCache.get(p.r);if(!peers){peers=new Set;let queue=[{r:p.r,d:0}],visited=new Set([p.r]);for(let i=0;i<queue.length;i++){let {r,d}=queue[i];for(let n of neighbors.get(r)||[]){if(visited.has(n))continue;visited.add(n);peers.add(n);let distance=d+Math.hypot(n.b.x-n.a.x,n.b.z-n.a.z);if(distance<=80)queue.push({r:n,d:distance})}}peerCache.set(p.r,peers)}for(let side of [-1,1]){
  let edge=t=>({x:mix(p.a.x,p.b.x,t)+p.nx*p.width/2*side,z:mix(p.a.z,p.b.z,t)+p.nz*p.width/2*side,y:mix(p.a.y,p.b.y,t)});
  let blocked=t=>{let q=edge(t),outside={x:q.x+p.nx*side*.09,z:q.z+p.nz*side*.09};if((s.verticalJunctionGrid.get(`${Math.floor(q.x/32)},${Math.floor(q.z/32)}`)||[]).some(j=>j.owners.has(p.r)&&Math.abs(j.y-q.y)<.32&&pointPoly(outside.x,outside.z,j.poly)))return true;return [...peers].some(r=>{let dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,u=((q.x-r.a.x)*dx+(q.z-r.a.z)*dz)/(dx*dx+dz*dz);return u>-.0001&&u<1.0001&&roadProjection(r,q.x,q.z).d<r.width/2-.025&&Math.abs(roadY(s,r,q.x,q.z)-q.y)<.50})};
  let n=Math.max(2,Math.ceil(Math.hypot(p.b.x-p.a.x,p.b.z-p.a.z)/.12)),runs=[],last=blocked(0),start=last?null:0;for(let i=1;i<=n;i++){let t=i/n,b=blocked(t);if(b!==last){let lo=(i-1)/n,hi=t;for(let k=0;k<10;k++){let m=(lo+hi)/2;if(blocked(m)===last)lo=m;else hi=m}let u=(lo+hi)/2;if(b){if(start!==null&&u-start>1e-5)runs.push([start,u]);start=null}else start=u;last=b}}if(start!==null&&1-start>1e-5)runs.push([start,1]);p.railRuns[side]=runs;
 }}
}
function verticalJunctionHull(points){let pts=[...new Map(points.map(p=>[p.x.toFixed(6)+','+p.z.toFixed(6),p])).values()].sort((a,b)=>a.x-b.x||a.z-b.z);let cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x),half=a=>{let h=[];for(let p of a){while(h.length>=2&&cross(h.at(-2),h.at(-1),p)<=1e-8)h.pop();h.push(p)}return h};if(pts.length<3)return [];return [...half(pts).slice(0,-1),...half(pts.slice().reverse()).slice(0,-1)]}
function verticalRailFaces(p,side,lo,hi){return (p.railRuns?.[side]||[[0,1]]).map(([a,b])=>{let at=t=>({x:mix(p.a.x,p.b.x,t),y:mix(p.a.y,p.b.y,t),z:mix(p.a.z,p.b.z,t)});return verticalSide({...p,a:at(a),b:at(b)},side,lo,hi)})}
function roadY(s,r,x,z){let t=roadProjection(r,x,z).t,p=r.verticalProfile;if(!p?.length)return groundHeight(s,x,z);let i=1;while(i<p.length-1&&p[i].t<t)i++;return mix(p[i-1].y,p[i].y,clamp((t-p[i-1].t)/(p[i].t-p[i-1].t||1),0,1))}
function portalAt(s,x,z){return (s.portalGrid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]).some(p=>pointPoly(x,z,p))}
// Ray-like height selection: highest reachable support below the wheel mount, not highest road at x,z.
function verticalSupport(s,x,z,ceiling=Infinity,groundOnly=false){let h=groundHeight(s,x,z),cut=!groundOnly&&portalAt(s,x,z),best=(!cut&&(groundOnly||h<=ceiling+.12))?{h,road:null,d:Infinity}:null;for(let r of s.grid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]){let q=roadProjection(r,x,z);if(q.d>r.width/2+(r.level<0?.26:.04))continue;if(!r.level){if(best&&(!best.road||!best.road.level)&&Math.abs(best.h-h)<.01&&q.d<best.d){best.road=r;best.d=q.d}continue}if(groundOnly)continue;if(r.level>0){let dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,u=((x-r.a.x)*dx+(z-r.a.z)*dz)/(dx*dx+dz*dz);if(u< -1e-6||u>1+1e-6)continue}let y=roadY(s,r,x,z);if(y<=ceiling+.12&&(!best||y>best.h+.015||!best.road&&Math.abs(y-best.h)<.015))best={h:y,road:r,d:q.d}}
 if(!groundOnly)for(let j of s.verticalJunctionGrid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]){if(j.y<=ceiling+.12&&pointPoly(x,z,j.poly)&&(!best||j.y>best.h+.015))best={h:j.y,road:j.r,d:0}}
 return best||{h:cut?Math.min(h,ceiling-100):h,road:null};}
function playerWheelCeiling(){return typeof car!=='undefined'&&car?car.y-cfg.cg+.42:Infinity}
function verticalQuad(p,w,dy=0){let {a,b,nx,nz}=p;return [v(a.x+nx*w,a.y+dy,a.z+nz*w),v(b.x+nx*w,b.y+dy,b.z+nz*w),v(b.x-nx*w,b.y+dy,b.z-nz*w),v(a.x-nx*w,a.y+dy,a.z-nz*w)]}
function verticalSide(p,side,lo,hi,w=p.width/2){let {a,b,nx,nz}=p;return [v(a.x+nx*w*side,a.y+lo,a.z+nz*w*side),v(b.x+nx*w*side,b.y+lo,b.z+nz*w*side),v(b.x+nx*w*side,b.y+hi,b.z+nz*w*side),v(a.x+nx*w*side,a.y+hi,a.z+nz*w*side)]}
// Subtract convex portal footprints from terrain triangles. Interpolate y at exact clip edges.
function subtractPortal(poly,cut){let inside=poly,out=[],sign=Math.sign(cut.reduce((s,a,i)=>{let b=cut[(i+1)%cut.length];return s+a.x*b.z-a.z*b.x},0));for(let i=0;i<cut.length&&inside.length>=3;i++){let a=cut[i],b=cut[(i+1)%cut.length],f=p=>sign*((b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x));let left=[],right=[];for(let j=0;j<inside.length;j++){let p=inside[j],q=inside[(j+1)%inside.length],d=f(p),e=f(q);(d>=-1e-8?left:right).push(p);if((d>=-1e-8)!==(e>=-1e-8)){let t=d/(d-e),r=v(mix(p.x,q.x,t),mix(p.y,q.y,t),mix(p.z,q.z,t));left.push(r);right.push(r)}}if(right.length>=3&&Math.abs(right.reduce((sum,a,i)=>{let b=right[(i+1)%right.length];return sum+a.x*b.z-a.z*b.x},0))>1e-8)out.push(right);inside=left}return out}
function terrainPolygons(s,tri){if(!s.portalCuts?.length)return [tri];let xs=tri.map(p=>p.x),zs=tri.map(p=>p.z),cuts=new Set;for(let i=Math.floor(Math.min(...xs)/32);i<=Math.floor(Math.max(...xs)/32);i++)for(let j=Math.floor(Math.min(...zs)/32);j<=Math.floor(Math.max(...zs)/32);j++)for(let c of s.portalGrid.get(`${i},${j}`)||[])cuts.add(c);let polys=[tri];for(let c of cuts){let x=c.map(p=>p.x),z=c.map(p=>p.z);if(Math.max(...x)<Math.min(...xs)||Math.min(...x)>Math.max(...xs)||Math.max(...z)<Math.min(...zs)||Math.min(...z)>Math.max(...zs))continue;polys=polys.flatMap(p=>subtractPortal(p,c))}return polys}
function flatTerrainCells(s,b){let out=[],size=32;for(let x=b.minX;x<b.maxX;x+=size)for(let z=b.minZ;z<b.maxZ;z+=size){let X=Math.min(x+size,b.maxX),Z=Math.min(z+size,b.maxZ);out.push([v(x,0,z),v(x,0,Z),v(X,0,z)],[v(X,0,z),v(x,0,Z),v(X,0,Z)])}return out}
function addMeshPoly(pts,indices,p){let i=pts.length/3;pts.push(...p.flatMap(q=>[q.x,q.y,q.z]));for(let j=1;j<p.length-1;j++)indices.push(i,i+j,i+j+1)}
function verticalRoadMeshes(s,entries){for(let p of s.vertical||[]){let pts=[],indices=[],r=p.r;addMeshPoly(pts,indices,verticalQuad(p,p.width/2+(r.level<0?.25:0)).reverse());if(r.level>0){addMeshPoly(pts,indices,verticalQuad(p,p.width/2,-.35));for(let side of [-1,1])for(let poly of verticalRailFaces(p,side,-.35,.65))addMeshPoly(pts,indices,poly)}else{for(let side of [-1,1])addMeshPoly(pts,indices,verticalSide(p,side,0,p.open?Math.max(.2,-Math.min(p.a.off,p.b.off)):VR_ROOF,p.width/2+.25));if(!p.open)addMeshPoly(pts,indices,verticalQuad(p,p.width/2+.25,VR_ROOF))}entries.set('vertical:'+r.level+':'+pts.join(','),{mesh:{pts,indices}})}for(let j of s.verticalJunctions||[]){let pts=[],indices=[];addMeshPoly(pts,indices,j.poly.slice().reverse());entries.set('junction:'+pts.join(','),{mesh:{pts,indices}})}}
function drawVerticalRoads(s){let prev=terrainDrawOffset;terrainDrawOffset=null;for(let p of s.vertical||[]){let {r,a,b}=p;if(!visible((a.x+b.x)/2,(a.z+b.z)/2,185))continue;let tunnel=r.level<0,inside=cameraMode!==2&&car.y<groundHeight(s,car.x,car.z)-.7;if(tunnel&&!p.open&&!inside)continue;let level=tunnel?-3:0;face(verticalQuad(p,p.width/2+(tunnel?.25:0),.018),r.color,level);if(r.level>0){if(camPos&&camPos.y<Math.max(a.y,b.y)-.35)face(verticalQuad(p,p.width/2,-.35),'#777f82',0);for(let k of [-1,1]){for(let poly of verticalRailFaces(p,k,-.35,0))face(poly,'#9ba5a6',0);for(let poly of verticalRailFaces(p,k,0,.65))face(poly,'#aeb6b8',0)}}else{for(let k of [-1,1])face(verticalSide(p,k,0,p.open?Math.max(.2,-Math.min(a.off,b.off)):VR_ROOF,p.width/2+.25),'#777d7d',0);if(!p.open&&inside)face(verticalQuad(p,p.width/2+.25,VR_ROOF),'#555d61',0)}if(p.width>=5)face(verticalQuad(p,.055,.035),'#c8ccca',level); }for(let j of s.verticalJunctions||[])if(visible(j.poly[0].x,j.poly[0].z,185))face(j.poly.map(p=>v(p.x,p.y+.018,p.z)),j.r.color,0);terrainDrawOffset=prev}

function openVerticalTest(){if(activeMap||elevationJob)return;const origin={lat:23,lon:120},geo=(x,z)=>SDTiles.unproject({origin},x,z),way=(id,points,tags)=>({type:'way',id,tags:{highway:'residential',width:'9',...tags},geometry:points.map(p=>geo(...p))});let data={elements:[way(1,[[-60,-155],[-60,-100]],{name:'橋梁入口'}),way(2,[[-60,-100],[-60,0],[-60,100]],{bridge:'yes',layer:'1',name:'高架橋'}),way(3,[[-60,100],[-60,155],[60,155],[60,100]],{name:'北側連接道路'}),way(4,[[60,100],[60,0],[60,-100]],{tunnel:'yes',layer:'-1',name:'地下道'}),way(5,[[60,-100],[60,-155],[-60,-155]],{name:'南側連接道路'}),way(6,[[-120,0],[120,0]],{name:'地面橫向道路'})]};let s=buildCity(data,{origin,bounds:{minX:-145,maxX:145,minZ:-175,maxZ:175}});s.synthetic=true;s.name='立體道路測試場';s.spawn={x:-60,z:-135,yaw:0};attachElevation(s,null);setScene(s);closeDrawer()}
