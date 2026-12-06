'use strict';
// 0.9: inferred structures, not surveyed elevations. Keep geometry and contacts in one scene.
function spawnSurface(s,p){
 const candidates=(s.grid?.get(`${Math.floor(p.x/32)},${Math.floor(p.z/32)}`)||[]).filter(r=>roadProjection(r,p.x,p.z).d<=r.width/2+.1);
 if(Number.isFinite(p.level)&&p.level!==0){let r=candidates.filter(r=>r.level===p.level).sort((a,b)=>Number(b.id===p.roadId)-Number(a.id===p.roadId)||roadProjection(a,p.x,p.z).d-roadProjection(b,p.x,p.z).d)[0];if(r)return roadY(s,r,p.x,p.z)}
 return verticalSupport(s,p.x,p.z,Infinity,true).h;
}
function tunnelNear(s,x,z,ceiling){return (s.verticalGrid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]).some(p=>p.r.level<0&&roadProjection(p.r,x,z).d<=p.width/2+2&&roadY(s,p.r,x,z)<=ceiling+.12)}
// When both ends are connected to ground, interpolate a longitudinal reference rather than following every terrain bump.
function prepareTunnelProfiles(s,graph,ground,positions,distances){
 let seen=new Set,datum=new Map,previous=s.tunnelDeckPrevious||new Map,deck=new Map();
 for(let start of graph.keys()){
  if(!start.startsWith('-')||seen.has(start))continue;
  let comp=[start];seen.add(start);for(let i=0;i<comp.length;i++)for(let [n] of graph.get(comp[i])||[])if(!seen.has(n)){seen.add(n);comp.push(n)}
  let anchors=comp.filter(k=>ground.has(k.slice(k.indexOf(':')+1)));if(anchors.length<2)continue;
  // Multi-source Dijkstra, two closest anchors per node. Queue is bounded by component size and distance improvements.
  let near=new Map,q=[];function offer(k,source,d){let a=near.get(k)||[],prior=a.find(v=>v.source===source);if(prior&&prior.d<=d+1e-8||!prior&&a.length===2&&a[1].d<=d+1e-8)return;a=a.filter(v=>v.source!==source).concat({source,d}).sort((a,b)=>a.d-b.d).slice(0,2);near.set(k,a);if(a.some(v=>v.source===source))q.push({k,source,d})}
  for(let k of anchors)offer(k,k,0);for(let i=0;i<q.length;i++){let a=q[i];if(!(near.get(a.k)||[]).some(v=>v.source===a.source&&v.d===a.d))continue;for(let [n,d] of graph.get(a.k)||[])offer(n,a.source,a.d+d)}
  const height=k=>{let p=positions.get(k);return groundHeight(s,p.x,p.z)};
  for(let k of comp){let [a,b]=near.get(k)||[];if(!a)continue;datum.set(k,b?(height(a.source)*b.d+height(b.source)*a.d)/(a.d+b.d||1):height(a.source))}
 }
 for(let r of s.roads){if(r.level>=0||!r.verticalProfile?.length)continue;let p=r.verticalProfile,ka=r.level+':'+roadNodeKey(r.a),kb=r.level+':'+roadNodeKey(r.b),a=datum.get(ka),b=datum.get(kb);if(Number.isFinite(a)&&Number.isFinite(b)){for(let q of p)q.y=mix(a,b,q.t)+q.off;r.heightSource='推估：兩端地面錨點／地下縱剖面'}else{let da=previous.has(ka)&&!ground.has(roadNodeKey(r.a))?previous.get(ka)-p[0].y:0,db=previous.has(kb)&&!ground.has(roadNodeKey(r.b))?previous.get(kb)-p.at(-1).y:0;for(let q of p)q.y+=mix(da,db,q.t)}for(let q of p){let g=groundHeight(s,q.x,q.z);q.y=Math.min(q.y,g);q.off=q.y-g;}deck.set(ka,p[0].y);deck.set(kb,p.at(-1).y)}
 s.tunnelDeckNodes=deck;s.portalCuts=[];s.portalGrid=new Map();for(let p of s.vertical||[]){if(p.r.level>=0)continue;p.open=Math.min(-p.a.off,-p.b.off)<VR_ROOF+.4-1e-6;if(!p.open)continue;let cut=verticalQuad(p,p.width/2+.25,0).map(q=>({x:q.x,z:q.z}));s.portalCuts.push(cut);gridAdd(s.portalGrid,cut,Math.min(...cut.map(q=>q.x)),Math.max(...cut.map(q=>q.x)),Math.min(...cut.map(q=>q.z)),Math.max(...cut.map(q=>q.z)))}
}
// Planar compatibility contact polygons only where the rail or tunnel wall overlaps the body vertically.
function verticalBarrierContacts(s,c,profile){let out=[],low=c.y-cfg.cg+.15,high=low+profile.bodyHeight+profile.cabinHeight+.2,reach=profile.length+profile.width+1,near=new Set();for(let i=Math.floor((c.x-reach)/32);i<=Math.floor((c.x+reach)/32);i++)for(let j=Math.floor((c.z-reach)/32);j<=Math.floor((c.z+reach)/32);j++)for(let p of s.verticalGrid?.get(`${i},${j}`)||[])near.add(p);
 for(let p of near){let r=p.r;if(segDist(c.x,c.z,p.a,p.b)>p.width/2+reach)continue;for(let side of [-1,1]){let wall=r.level<0,faces=wall?[verticalTunnelWall(p,side)]:verticalRailFaces(p,side,-.35,.65);for(let f of faces){let a=f[0],b=f[1],t=roadProjection({a,b},c.x,c.z).t,y0=mix(a.y,b.y,t),y1=mix(f[3].y,f[2].y,t);if(high<=Math.min(y0,y1)+.02||low>=Math.max(y0,y1)-.02)continue;let w=.065,nx=p.nx*w,nz=p.nz*w;out.push({pts:[v(a.x+nx,0,a.z+nz),v(b.x+nx,0,b.z+nz),v(b.x-nx,0,b.z-nz),v(a.x-nx,0,a.z-nz)]})}}}return out;
}
// Avoid a live bridge/tunnel height jump on streamed scene replacement. Ordinary ground retains existing behavior.
function assertSurfaceContinuity(old,next,c,profile){if(!old||old.empty||!c||!Number.isFinite(c.y))return;let ceiling=c.y-cfg.cg+.42;let a=verticalSupport(old,c.x,c.z,ceiling,false);if(!a.road?.level)return;let b=verticalSupport(next,c.x,c.z,ceiling+.25,false);if(!b.road||Math.sign(b.road.level)!==Math.sign(a.road.level)||Math.abs(b.h-a.h)>.45){let e=Error('立體道路接合高度不連續，保留現有工作窗');e.code='STREAM_SURFACE_DISCONTINUITY';throw e}}

// Variable retaining-wall height at a trench/portal; same geometry for render and physics.
function verticalTunnelWall(p,side){let q=verticalSide(p,side,0,VR_ROOF,p.width/2+.25);if(p.open){q[2].y=p.b.y+Math.max(.2,-p.b.off);q[3].y=p.a.y+Math.max(.2,-p.a.off)}return q}
