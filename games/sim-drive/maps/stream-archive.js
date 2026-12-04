'use strict';
// SIM DRIVE custom JSON PMTiles archives use real geographic z18 center anchors,
// not standard display tiles. Metadata binds the archive to the original seed grid.
const SDArchive=(()=>{
 const td=new TextDecoder();
 function identity(a,m){return a?.id===m.id&&a.version===m.version&&a.size===m.size&&a.cols===m.cols&&a.rows===m.rows&&Math.abs(a.origin?.lat-m.origin.lat)<1e-8&&Math.abs(a.origin?.lon-m.origin.lon)<1e-8}
 function covers(p,k){if(!p.coverage)return true;let [x,z]=k.split('_').map(Number),c=p.coverage;return x>=c.minX&&x<=c.maxX&&z>=c.minZ&&z<=c.maxZ}
 function anchor(m,k){let b=SDTiles.box(m,...k.split('_').map(Number)),p=SDTiles.unproject(m,(b.minX+b.maxX)/2,(b.minZ+b.maxZ)/2),n=2**18;return [18,Math.floor((p.lon+180)/360*n),Math.floor((1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)/2*n)]}
 async function obtain(url,m,k,signal){let a=await SDPMTiles.open(String(url),signal,0);if(a.metadata.format!=='sim-drive-json-v1'||!identity(a.metadata.seed,m)||a.metadata.anchorZoom!==18||!covers(a.metadata,k)||a.metadata.elevationSource!==(m.elevation?.source??null))throw Error('專用 PMTiles 與目前城市版本、座標、高程或範圍不符');let raw=await a.tile(...anchor(m,k));if(!raw){let e=Error('預製圖資未覆蓋此區');e.status=404;throw e}if(raw.length>8*1024*1024)throw Error('圖資超過單區 8 MB');return JSON.parse(td.decode(raw))}
 async function approximate(url,m,k,signal,src){if(src.allowApproximate!==true)throw Error('一般 PMTiles 需要明確允許近似圖資混用');let b=SDTiles.box(m,...k.split('_').map(Number)),a=SDTiles.unproject(m,b.minX-25,b.minZ-25),c=SDTiles.unproject(m,b.maxX+25,b.maxZ+25),raw=await SDPMTiles.extract(String(url),{minlat:a.lat,minlon:a.lon,maxlat:c.lat,maxlon:c.lon},{signal,stableIds:true});return SDTiles.packExtension(raw,m,k)}
 return {identity,covers,anchor,obtain,approximate};
})();
