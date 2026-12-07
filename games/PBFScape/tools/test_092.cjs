// Synthetic wire-level fixture and end-to-end existing city pack test, no external data.
const assert=require('node:assert/strict'),zlib=require('node:zlib'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const PBF=require('./osm-pbf.js'),B=Buffer.concat;
function v(x){x=BigInt.asUintN(64,BigInt(x));let a=[];while(x>=128n){a.push(Number(x&127n)|128);x>>=7n}a.push(Number(x));return Buffer.from(a)}
const zz=x=>BigInt(x)>=0n?2n*BigInt(x):-2n*BigInt(x)-1n;
const u=(k,x)=>B([v(k*8),v(x)]),s=(k,x)=>u(k,zz(x)),b=(k,x)=>{x=Buffer.from(x);return B([v(k*8+2),v(x.length),x])},p=(k,a)=>b(k,B(a.map(v))),d=(k,a)=>p(k,a.map(zz));
function block(type,msg,compress=true,declared=msg.length){let blob=compress?B([u(2,declared),b(3,zlib.deflateSync(msg))]):b(1,msg),header=B([b(1,type),u(3,blob.length)]),prefix=Buffer.alloc(4);prefix.writeUInt32BE(header.length);return B([prefix,header,blob])}
const header=(feature)=>block('OSMHeader',B([b(1,B([s(1,120000000000),s(2,120010000000),s(3,23010000000),s(4,23000000000)])),b(4,'OsmSchema-V0.6'),b(4,'DenseNodes'),...(feature?[b(4,feature)]:[])]),false);
const strs=['','highway','residential','building','yes','type','multipolygon','outer','name','測試道路','natural','water','inner','crossing'];
const node=B([s(1,10000000001),s(8,230050000),s(9,1200050000),p(2,[1]),p(3,[13])]);
// Dense IDs include a negative delta, coordinates include negative delta and multiple blocks.
const dense=B([d(1,[10000000002,2,-1,2]),d(8,[230050000,10000,0,-10000]),d(9,[1200060000,-10000,10000,-10000]),p(10,[8,9,0,0,0,0])]);
const road=B([u(1,20000000001),p(2,[1,8]),p(3,[2,9]),d(8,[10000000001,1])]);
const building=B([u(1,20000000002),p(2,[3]),p(3,[4]),d(8,[10000000001,1,1,1,-3])]);
const relation=B([u(1,30000000001),p(2,[5,10]),p(3,[6,11]),p(8,[7]),d(9,[20000000002]),p(10,[1])]);
const data=B([b(1,B(strs.map(x=>b(1,x)))),b(2,b(1,node)),b(2,b(2,dense)),b(2,B([b(3,road),b(3,building)])),b(2,b(4,relation))]);
const fixture=B([header(),block('OSMData',data)]);
(async()=>{
 let progress=[],decoded=await PBF.decode(new Blob([fixture]),{progress:q=>progress.push(q)});assert.equal(decoded.elements.length,8);assert.equal(progress.length,2);assert.equal(progress.at(-1).loaded,fixture.length);assert.equal(decoded.bounds.minlon,120);assert.equal(decoded.elements[0].id,10000000001);assert.equal(decoded.elements[1].tags.name,'測試道路');assert.deepEqual(decoded.elements[5].nodes,[10000000001,10000000002]);assert.deepEqual(decoded.elements[7].members,[{type:'way',ref:20000000002,role:'outer'}]);assert.equal(decoded.elements[0].lat,23.005);assert.equal(decoded.elements[1].lon,120.006);console.log('PASS raw header, zlib data, dense and ordinary nodes, refs, roles, tags, bbox, progress');
 const ctx=vm.createContext({d:decoded});for(let f of ['maps/osm-data.js','maps/tile-format.js'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'),ctx);let pack=vm.runInContext(`SDTiles.pack(d,{lat:23.005,lon:120.005,size:1000,cols:2,rows:2,id:'fixture',name:'Fixture',version:'1',source:'synthetic'})`,ctx);assert(pack.manifest.stats.roadSegments>0);assert(pack.manifest.stats.buildings>0);assert(pack.manifest.tiles.some(k=>pack.tiles[k].elements.length));console.log('PASS actual SDTiles.pack with PBF elements',pack.manifest.stats);
 // PBF spec explicitly permits an empty keys_vals array when every dense node is tagless.
 const allTagless=B([d(1,[10000000001,1]),d(8,[230050000,10000]),d(9,[1200050000,10000])]);
 for(const [label,extra] of [['omitted',Buffer.alloc(0)],['empty packed',p(10,[])],['explicit delimiters',p(10,[0,0])],['empty and nonempty repeated',B([p(10,[]),p(10,[0,0])])]]){
  const input=B([header(),block('OSMData',B([b(1,B(strs.map(x=>b(1,x)))),b(2,b(2,B([allTagless,extra]))),b(2,b(3,road))]))]);
  const d0=await PBF.decode(new Blob([input]));assert.equal(d0.elements.length,3);assert.deepEqual(d0.elements[0].tags,{});assert.deepEqual(d0.elements[1].tags,{});assert.deepEqual(d0.elements[2].nodes,[10000000001,10000000002]);console.log('PASS tagless dense nodes:',label);
  if(process.argv[2]&&label==='empty packed')fs.writeFileSync(process.argv[2]+'.tagless.pbf',input);
 }
 const badDense=B([header(),block('OSMData',B([b(1,B(strs.map(x=>b(1,x)))),b(2,b(2,B([allTagless,p(10,[0])])))]))]);await assert.rejects(PBF.decode(new Blob([badDense])),/終止符/);console.log('PASS malformed nonempty dense tags rejected');
 // Non-default granularity/offset including negative 64-bit offsets and unpacked repeated refs.
 let alt=B([b(1,b(1,'')),u(17,1000),u(19,-1000),u(20,1000),b(2,b(1,B([s(1,101),s(8,-1000),s(9,1000)])))]);let a=await PBF.decode(new Blob([header(),block('OSMData',alt,false)]));assert.equal(a.elements[0].lat,-0.001001);assert.equal(a.elements[0].lon,0.001001);console.log('PASS raw data, non-default granularity and signed offsets');
 for(let [name,input,pattern] of [['truncated',fixture.subarray(0,-3),/截斷/],['unknown required',B([header('HistoricalInformation'),block('OSMData',data)]),/HistoricalInformation/],['bad raw size',B([header(),block('OSMData',data,true,1)]),/解壓/],['not PBF',Buffer.from('<osm/>'),/BlobHeader/],['missing data',header(),/沒有可用/]]){await assert.rejects(PBF.decode(new Blob([input])),pattern);console.log('PASS reject',name)}
 if(process.argv[2])fs.writeFileSync(process.argv[2],fixture);console.log('All synthetic PBF tests passed. No real BBBike extract.');
})().catch(e=>{console.error(e);process.exitCode=1});
