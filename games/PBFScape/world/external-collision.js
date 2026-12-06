'use strict';
// PBFScape 0.88.6: explicit local, additive meshes. Never remove OSM colliders.
const SDExternalCollision=(()=>{
 let data=null,owner=null,on=false,revision=0,request=0,error='',auditCache=null;
 const MAX=20000,MAX_BYTES=8000000, allowed=new Set(['building-wall','bridge-pier','bridge-deck']);
 function validate(m,city){
  if(!city||!Number.isFinite(city.origin?.lat)||!Number.isFinite(city.origin?.lon)||!Number.isFinite(city.cols*city.size)||!Number.isFinite(city.rows*city.size)||m?.schema!=='pbfscape-collision/1'||m.cityId!==city.id||m.cityVersion!==city.version||m.vertical!=='city-local'||!Number.isFinite(m.origin?.lat)||!Number.isFinite(m.origin?.lon)||Math.abs(m.origin.lat-city.origin.lat)>1e-7||Math.abs(m.origin.lon-city.origin.lon)>1e-7)throw Error('碰撞資料與目前城市座標、ID、版本不符');
  if(typeof m.attribution!=='string'||!m.attribution.trim()||m.attribution.length>2000||typeof m.verticalNote!=='string'||!m.verticalNote.trim()||m.verticalNote.length>2000||!Array.isArray(m.meshes)||!m.meshes.length||m.meshes.length>100)throw Error('來源、高度基準或網格目錄不符');
  let total=0,keys=new Set(),meshes=[];
  for(let a of m.meshes){
   if(!a||typeof a.id!=='string'||!/^[-\w]{1,80}$/.test(a.id)||keys.has(a.id)||!allowed.has(a.kind)||!Array.isArray(a.positions)||!a.positions.length||a.positions.length%9||a.positions.length>4000*9)throw Error('碰撞網格格式不符');
   keys.add(a.id);total+=a.positions.length/9;if(total>MAX)throw Error('超過 20,000 面');
   let p=a.positions,indices=[],b={minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity,minZ:Infinity,maxZ:-Infinity};
   for(let i=0;i<p.length;i+=3){let [x,y,z]=p.slice(i,i+3);if(![x,y,z].every(Number.isFinite)||Math.abs(x)>city.cols*city.size/2+0.01||Math.abs(z)>city.rows*city.size/2+0.01||Math.abs(y)>10000)throw Error('碰撞頂點超出城市或高度範圍');b.minX=Math.min(b.minX,x);b.maxX=Math.max(b.maxX,x);b.minY=Math.min(b.minY,y);b.maxY=Math.max(b.maxY,y);b.minZ=Math.min(b.minZ,z);b.maxZ=Math.max(b.maxZ,z);indices.push(i/3);}
   for(let i=0;i<p.length;i+=9){let u=[p[i+3]-p[i],p[i+4]-p[i+1],p[i+5]-p[i+2]],v=[p[i+6]-p[i],p[i+7]-p[i+1],p[i+8]-p[i+2]];let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);if(l<1e-7||Math.max(Math.hypot(...u),Math.hypot(...v),Math.hypot(...u.map((x,j)=>x-v[j])))>100)throw Error('碰撞面退化或邊長超過 100m');if(a.kind!=='bridge-deck'&&Math.abs(n[1])/l>.7)throw Error('牆面／橋墩資料含近水平面，請先分離橋面及屋頂');}
   meshes.push({id:a.id,kind:a.kind,b,mesh:{pts:p,indices}});
  }return {meshes,total,attribution:m.attribution,verticalNote:m.verticalNote};
 }
 const overlap=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
 function active(s){return !!(data&&owner===stream&&s?.kind==='city'&&s.origin&&Math.abs(s.origin.lat-stream.manifest.origin.lat)<1e-7&&Math.abs(s.origin.lon-stream.manifest.origin.lon)<1e-7)}
 function add(s,entries){if(!on||!active(s))return;for(let a of data.meshes)if(a.kind!=='bridge-deck'&&overlap(a.b,s.bounds))entries.set('external:'+revision+':'+a.id,{mesh:a.mesh});}
 // Compare sampled official bridge-deck centroids to the nearest inferred positive-level road.
 // This is an alignment diagnostic only; it does not change physics or road topology.
 function bridgeAudit(s,meshes){
  if(auditCache?.scene===s&&auditCache.revision===revision)return auditCache.text;
  let roads=(s.vertical||[]).filter(p=>p.r?.level>0&&[p.a?.x,p.a?.y,p.a?.z,p.b?.x,p.b?.y,p.b?.z,p.width].every(Number.isFinite));
  let grid=new Map(),size=40;
  for(let p of roads){let w=p.width/2+1,minX=Math.floor((Math.min(p.a.x,p.b.x)-w)/size),maxX=Math.floor((Math.max(p.a.x,p.b.x)+w)/size),minZ=Math.floor((Math.min(p.a.z,p.b.z)-w)/size),maxZ=Math.floor((Math.max(p.a.z,p.b.z)+w)/size);if((maxX-minX+1)*(maxZ-minZ+1)>10000)continue;for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){let k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}}
  let all=meshes.filter(a=>a.kind==='bridge-deck'),total=all.reduce((n,a)=>n+a.mesh.pts.length/9,0),step=Math.max(1,Math.ceil(total/1000)),at=0,checked=0,delta=[];
  for(let a of all){let p=a.mesh.pts;for(let i=0;i<p.length;i+=9,at++){if(at%step)continue;let x=(p[i]+p[i+3]+p[i+6])/3,y=(p[i+1]+p[i+4]+p[i+7])/3,z=(p[i+2]+p[i+5]+p[i+8])/3;if(!overlap({minX:x,maxX:x,minZ:z,maxZ:z},s.bounds))continue;checked++;let best=null;for(let r of grid.get(Math.floor(x/size)+','+Math.floor(z/size))||[]){let dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,len=dx*dx+dz*dz;if(len<.0001)continue;let t=Math.max(0,Math.min(1,((x-r.a.x)*dx+(z-r.a.z)*dz)/len)),d=Math.hypot(x-r.a.x-t*dx,z-r.a.z-t*dz);if(d<=r.width/2+1&&(!best||d<best.d))best={d,dy:y-(r.a.y+t*(r.b.y-r.a.y))};}if(best)delta.push(best.dy)}}
  let text=checked?`橋面抽樣 ${delta.length}/${checked} 與高架道路水平重疊`:'目前區域無橋面樣點';if(delta.length){let mean=delta.reduce((a,b)=>a+b,0)/delta.length,mae=delta.reduce((a,b)=>a+Math.abs(b),0)/delta.length;text+=` · 高差平均 ${mean.toFixed(2)} m · 平均絕對差 ${mae.toFixed(2)} m（非配準證明）`;}
  auditCache={scene:s,revision,text};return text;
 }
 function refresh(){let cb=$('externalCollisionOn'),e=$('externalCollisionStatus'),credit=$('externalCollisionCredit');if(!cb||!e)return;if(data&&owner!==stream){request++;data=null;owner=null;on=false;error='城市已切換，請重新匯入碰撞資料';}cb.checked=on;cb.disabled=!data||!data.meshes.some(a=>a.kind!=='bridge-deck');let meshes=data?.meshes||[],walls=meshes.filter(a=>a.kind==='building-wall').reduce((n,a)=>n+a.mesh.indices.length/3,0),piers=meshes.filter(a=>a.kind==='bridge-pier').reduce((n,a)=>n+a.mesh.indices.length/3,0),decks=data?data.total-walls-piers:0;let actual=on&&active(scene)&&engineMode==='3d'&&!!rapierWorld;let count=actual?meshes.filter(a=>a.kind!=='bridge-deck'&&rapierStatics.has('external:'+revision+':'+a.id)).length:0;
  let message=data?`牆面 ${walls} 面 · 橋墩 ${piers} 面 · 橋面 ${decks} 面（僅檢核） · ${on?(actual?`Rapier 已生效 ${count} 組`:'相容模式未生效'):'未啟用'}`:'未匯入；原物理維持。';if(decks&&active(scene))message+=' · '+bridgeAudit(scene,meshes);if(error)message=error+' · '+message;if(e.textContent!==message)e.textContent=message;if(credit){let t=data?data.attribution+' · '+data.verticalNote:'';if(credit.textContent!==t)credit.textContent=t;}
 }
 function switchOn(value){if(value===on)return;if(!data||!active(scene))throw Error('請先匯入目前城市資料');if(Math.hypot(car.vx||0,car.vy||0,car.vz||0)>.5)throw Error('請先停車');if(value&&data.meshes.some(a=>a.kind!=='bridge-deck'&&car.x>=a.b.minX-3&&car.x<=a.b.maxX+3&&car.z>=a.b.minZ-3&&car.z<=a.b.maxZ+3&&car.y>=a.b.minY-3&&car.y<=a.b.maxY+3))throw Error('車輛過於接近碰撞網格，請移開後再啟用');let old=on;on=value;try{if(engineMode==='3d'&&rapierWorld)syncRapierStatics(scene)}catch(e){on=old;throw e;}}
 function bind(){let file=$('externalCollisionFile'),cb=$('externalCollisionOn'),clear=$('externalCollisionClear');if(!file||!cb||!clear)return;
  file.onchange=async()=>{let f=file.files[0],id=++request,current=stream;if(!f)return;try{if(!current?.manifest)throw Error('先載入分區城市');if(on)throw Error('先關閉目前外部碰撞');if(f.size>MAX_BYTES)throw Error('檔案超過 8 MB');let d=validate(JSON.parse(await f.text()),current.manifest);if(id!==request||current!==stream||on)return;data=d;owner=current;revision++;error='';}catch(e){if(id===request)error=e.message;}finally{file.value='';refresh();}};
  cb.onchange=()=>{try{if(cb.checked&&!confirm('已核對資料授權、城市配準及高度基準？此功能只附加牆面、橋墩，不取代原碰撞。')){cb.checked=false;return;}switchOn(cb.checked);error='';}catch(e){error=e.message;}refresh();};
  clear.onclick=()=>{try{if(on)switchOn(false);request++;data=null;owner=null;revision++;error='';}catch(e){error=e.message;}refresh();};setInterval(()=>{try{refresh()}catch(e){/* other scripts may still be loading */}},600);
 }
 return {validate,add,bind,bridgeAudit,get revision(){return revision+":"+on},get diagnostics(){return {loaded:!!data,enabled:on,triangles:data?.total||0,bridgeDeckAuditOnly:true}}};
})();
SDExternalCollision.bind();
