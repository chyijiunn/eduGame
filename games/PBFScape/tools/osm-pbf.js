'use strict';
// PBFScape OSM snapshot decoder. OSM PBF, NOT MVT/PMTiles.
// Specification: https://wiki.openstreetmap.org/wiki/PBF_Format
// No third-party runtime dependency. IDs outside JS safe integer range are rejected.
const SDOSMPBF=(()=>{
 const LIMIT=80_000_000, BLOCK=32*1024*1024, HEADER=64*1024, MAX_OBJECTS=600_000;
 const td=new TextDecoder('utf-8',{fatal:true}), enc=new TextEncoder();
 const fail=m=>{throw Error('PBF：'+m)};
 function num(v){let n=Number(v);if(!Number.isSafeInteger(n))fail('整數超出安全範圍');return n}
 const MAX_REFS=1_000_000;
 const signed=v=>num((v>>1n)^(-(v&1n))), int64=v=>num(BigInt.asIntN(64,v));
 function add(a,b){let n=a+b;if(!Number.isSafeInteger(n))fail('差值累加超出安全範圍');return n}
 class Reader{
  constructor(b){this.b=b;this.p=0}
  varint(){let v=0n;for(let i=0;i<10;i++){if(this.p>=this.b.length)fail('截斷 varint');let x=this.b[this.p++];if(i===9&&x>1)fail('varint 溢位');v|=BigInt(x&127)<<BigInt(i*7);if(x<128)return v}fail('varint 過長')}
  take(n){if(n<0||n>this.b.length-this.p)fail('欄位長度錯誤');let b=this.b.subarray(this.p,this.p+n);this.p+=n;return b}
  *fields(){while(this.p<this.b.length){let k=num(this.varint()),f=Math.floor(k/8),w=k%8;if(!f)fail('欄位編號錯誤');let v;if(w===0)v=this.varint();else if(w===2)v=this.take(num(this.varint()));else if(w===1)v=this.take(8);else if(w===5)v=this.take(4);else fail('不支援的 protobuf wire type');yield [f,w,v]}}
 }
 function fields(b){let m=new Map,n=0;for(let [f,w,v] of new Reader(b).fields()){if(++n>MAX_REFS)fail('單一 protobuf 訊息欄位過多');let a=m.get(f);if(!a)m.set(f,a=[]);a.push([w,v])}return m}
 function single(m,k,w,def){let a=m.get(k);if(!a)return def;if(a.length!==1||a[0][0]!==w)fail('欄位 '+k+' 格式錯誤');return a[0][1]}
 function required(m,k,w){let v=single(m,k,w);if(v===undefined)fail('缺少必要欄位 '+k);return v}
 function* repeated(m,k){for(let [w,v] of m.get(k)||[]){if(w===0)yield v;else if(w===2){let r=new Reader(v);while(r.p<v.length)yield r.varint()}else fail('重複整數欄位錯誤')}}
 function* messages(m,k){for(let [w,v] of m.get(k)||[]){if(w!==2)fail('訊息欄位錯誤');yield v}}
 function str(t,i){let n=num(i);if(n<0||n>=t.length)fail('字串表索引錯誤');return t[n]}
 function tags(m,t){let v=repeated(m,3),pairs=[];for(let k of repeated(m,2)){let n=v.next();if(n.done)fail('標籤鍵值數量不符');pairs.push([str(t,k),str(t,n.value)])}if(!v.next().done)fail('標籤鍵值數量不符');return Object.fromEntries(pairs)}
 function* deltas(m,k){let last=0,n=0;for(let v of repeated(m,k)){if(++n>MAX_REFS)fail('單一差值欄位過大');last=add(last,signed(v));yield last}}
 function coordinate(raw,offset,g,max){let n=add(offset,num(BigInt(raw)*BigInt(g)))/1e9;if(Math.abs(n)>max)fail('經緯度超出範圍');return n}
 function checkInfo(m){let b=single(m,4,2);if(b&&single(fields(b),6,0,1n)===0n)fail('不支援已刪除／歷史物件')}
 async function inflate(b,expected){if(!Number.isInteger(expected)||expected<0||expected>=BLOCK)fail('解壓區塊大小不合法');if(typeof DecompressionStream==='undefined')fail('瀏覽器不支援 zlib，請使用新版瀏覽器或本機轉換');let reader=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),out=new Uint8Array(expected),n=0;try{while(true){let r=await reader.read();if(r.done)break;if(n+r.value.length>expected)fail('解壓超過宣告大小');out.set(r.value,n);n+=r.value.length}}finally{await reader.cancel().catch(()=>{})}if(n!==expected)fail('解壓大小與宣告不符');return out}
 async function blob(b){let m=fields(b),raw=single(m,1,2),z=single(m,3,2);if([...m.keys()].some(k=>k>=4)||((raw!==undefined)+(z!==undefined)!==1))fail('不支援的壓縮方式（僅 raw / zlib）');if(raw){if(raw.length>=BLOCK)fail('區塊過大');let size=single(m,2,0);if(size!==undefined&&num(size)!==raw.length)fail('raw_size 不符');return raw}return inflate(z,num(required(m,2,0)))}
 async function decode(file,{progress=()=>{}}={}){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>LIMIT)fail('檔案為空或超過 80 MB');
  let elements=[],bounds,header=false,blockCount=0,rawBytes=0,logicalBytes=0,pos=0;
  function emit(e){if(elements.length>=MAX_OBJECTS)fail('物件超過 60 萬個，請縮小範圍或使用本機轉換');logicalBytes+=enc.encode(JSON.stringify(e)).length+1;if(logicalBytes>LIMIT)fail('解碼後 elements JSON 超過 80 MB，請縮小範圍或使用本機轉換');elements.push(e)}
  async function read(n){if(n<0||n>file.size-pos)fail('檔案截斷');let b=new Uint8Array(await file.slice(pos,pos+n).arrayBuffer());pos+=n;return b}
  while(pos<file.size){let prefix=await read(4),hlen=new DataView(prefix.buffer).getUint32(0,false);if(!hlen||hlen>=HEADER)fail('BlobHeader 長度錯誤（可能不是 OSM PBF）');let h=fields(await read(hlen)),type=td.decode(required(h,1,2)),len=num(required(h,3,0));if(len<=0||len>BLOCK)fail('Blob 大小不合法');let bytes=await read(len);if(type!=='OSMHeader'&&type!=='OSMData'){if(!header)fail('缺少 OSMHeader');continue}let b=await blob(bytes);rawBytes+=b.length;if(rawBytes>LIMIT)fail('解壓後 PBF 區塊總量超過 80 MB');
   if(type==='OSMHeader'){if(header)fail('重複 OSMHeader');let m=fields(b),features=[...messages(m,4)].map(x=>td.decode(x));if(!features.includes('OsmSchema-V0.6'))fail('缺少 OsmSchema-V0.6');for(let f of features)if(!['OsmSchema-V0.6','DenseNodes'].includes(f))fail('不支援必要功能 '+f);let box=single(m,1,2);if(box){let x=fields(box);bounds={minlon:signed(required(x,1,0))/1e9,maxlon:signed(required(x,2,0))/1e9,maxlat:signed(required(x,3,0))/1e9,minlat:signed(required(x,4,0))/1e9};if(!(bounds.minlon>=-180&&bounds.maxlon<=180&&bounds.minlat>=-90&&bounds.maxlat<=90&&bounds.minlon<=bounds.maxlon&&bounds.minlat<=bounds.maxlat))fail('HeaderBBox 不合法')}header=true;
   }else{if(!header)fail('缺少 OSMHeader');let m=fields(b),table=[...messages(fields(required(m,1,2)),1)].map(x=>td.decode(x));if(table[0]!=='')fail('字串表缺少空字串');let g=num(single(m,17,0,100n)),latOff=int64(single(m,19,0,0n)),lonOff=int64(single(m,20,0,0n));if(g<=0||g>2147483647)fail('granularity 無效');let lat=n=>coordinate(n,latOff,g,90),lon=n=>coordinate(n,lonOff,g,180);
    for(let pg of messages(m,2)){let p=fields(pg);
     for(let n of messages(p,1)){let q=fields(n);checkInfo(q);emit({type:'node',id:signed(required(q,1,0)),lat:lat(signed(required(q,8,0))),lon:lon(signed(required(q,9,0))),tags:tags(q,table)})}
     for(let n of messages(p,2)){let q=fields(n),lats=deltas(q,8),lons=deltas(q,9),kv=repeated(q,10),first=kv.next(),hasTags=!first.done,di=single(q,5,2);if(di){for(let v of repeated(fields(di),6))if(v===0n)fail('不支援已刪除／歷史物件')}for(let id of deltas(q,1)){let a=lats.next(),o=lons.next(),pairs=[];if(a.done||o.done)fail('DenseNodes 座標數量不符');if(hasTags){while(true){let k=first;first=kv.next();if(k.done)fail('DenseNodes 缺少標籤終止符');if(k.value===0n)break;let v=first;first=kv.next();if(v.done)fail('DenseNodes 標籤不完整');pairs.push([str(table,k.value),str(table,v.value)])}}emit({type:'node',id,lat:lat(a.value),lon:lon(o.value),tags:Object.fromEntries(pairs)})}if(!lats.next().done||!lons.next().done||!first.done)fail('DenseNodes 數量不符')}
     for(let w of messages(p,3)){let q=fields(w);checkInfo(q);let e={type:'way',id:int64(required(q,1,0)),tags:tags(q,table),nodes:[...deltas(q,8)]};if(q.has(9)||q.has(10)){let a=[...deltas(q,9)],o=[...deltas(q,10)];if(a.length!==e.nodes.length||o.length!==a.length)fail('LocationsOnWays 數量不符');e.geometry=a.map((v,i)=>({lat:lat(v),lon:lon(o[i])}))}emit(e)}
     for(let r of messages(p,4)){let q=fields(r);checkInfo(q);let roles=repeated(q,8),types=repeated(q,10),members=[];for(let ref of deltas(q,9)){let a=roles.next(),b=types.next();if(a.done||b.done||b.value>2n)fail('relation 成員格式錯誤');members.push({type:['node','way','relation'][Number(b.value)],ref,role:str(table,a.value)})}if(!roles.next().done||!types.next().done)fail('relation 成員數量不符');emit({type:'relation',id:int64(required(q,1,0)),tags:tags(q,table),members})}
     if(p.has(5))fail('不支援 changeset 資料');
    }
   }
   progress({loaded:pos,total:file.size,objects:elements.length,rawBytes,logicalBytes,blocks:++blockCount});
  }
  if(!header||!elements.length)fail('沒有可用 OSM 物件');return {elements,...(bounds?{bounds}:{})};
 }
 return {decode};
})();
if(typeof module!=='undefined')module.exports=SDOSMPBF;
