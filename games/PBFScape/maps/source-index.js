'use strict';
// Geofabrik public GeoJSON index: local geometry filtering, no GPS query to provider.
const SDSourceIndex=(()=>{
 const url='https://download.geofabrik.de/index-v1.json';
 function inRing(p,r){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){let [x,y]=r[i],[a,b]=r[j];if((y>p[1])!==(b>p[1])&&p[0]<(a-x)*(p[1]-y)/(b-y)+x)inside=!inside;}return inside}
 function polygons(g){return g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[]}
 function contains(g,p){return polygons(g).some(r=>r.length&&inRing(p,r[0])&&!r.slice(1).some(h=>inRing(p,h)))}
 function area(g){return polygons(g).reduce((n,r)=>n+Math.abs(r[0].reduce((a,p,i)=>{let q=r[0][(i+1)%r[0].length];return a+p[0]*q[1]-q[0]*p[1]},0))/2,0)}
 function select(index,b){if(index?.type!=='FeatureCollection'||!Array.isArray(index.features))throw Error('非 Geofabrik GeoJSON 索引');let pts=[[b.minlon,b.minlat],[b.minlon,b.maxlat],[b.maxlon,b.minlat],[b.maxlon,b.maxlat],[(b.minlon+b.maxlon)/2,(b.minlat+b.maxlat)/2]];return index.features.filter(f=>typeof f.properties?.urls?.pbf==='string'&&/^https:\/\/download\.geofabrik\.de\/[\w./-]+\.osm\.pbf$/.test(f.properties.urls.pbf)&&pts.every(p=>contains(f.geometry,p))).map(f=>({id:f.properties.id,name:f.properties.name,pbf:f.properties.urls.pbf,page:f.properties.urls.html||'',area:area(f.geometry)})).sort((a,b)=>a.area-b.area)}
 function list(index){if(index?.type!=='FeatureCollection'||!Array.isArray(index.features))throw Error('非 Geofabrik GeoJSON 索引');let seen=new Set();let items=[];for(let f of index.features){let p=f?.properties||{},u=p.urls||{};if(typeof p.id!=='string'||typeof p.name!=='string'||seen.has(p.id)||typeof u.pbf!=='string'||!/^https:\/\/download\.geofabrik\.de\/[\w./-]+\.osm\.pbf$/.test(u.pbf))continue;seen.add(p.id);items.push({id:p.id,name:p.name,pbf:u.pbf,page:typeof u.html==='string'&&/^https:\/\/download\.geofabrik\.de\/[\w./-]+\.html$/.test(u.html)?u.html:''})}return items.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))}
 return {url,select,list};
})();
