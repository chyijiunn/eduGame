/**
 * 乘馳虛擬城市 | eduGame GAME_LIST id: PBFScape (大小寫不可變)
 * 原創迷你 3D 路網與定位圖釘，不使用 Google 商標或原始圖示資產。
 */
export default function createModel({THREE,group,addAnimation}) {
  const boardMat=new THREE.MeshStandardMaterial({color:0xcbd4c4,roughness:.88,flatShading:true});
  const water=new THREE.MeshStandardMaterial({color:0x81b8c0,roughness:.7,flatShading:true});
  const asphalt=new THREE.MeshStandardMaterial({color:0x556f75,roughness:.88});
  const stripe=new THREE.MeshBasicMaterial({color:0xf4ecce});
  const green=new THREE.MeshStandardMaterial({color:0x76a786,roughness:.96});
  const mark=new THREE.MeshStandardMaterial({color:0x008fc2,metalness:.10,roughness:.28,flatShading:true});
  const rim=new THREE.MeshStandardMaterial({color:0xf4fbfa,roughness:.34});
  const box=(x,y,z,w,h,d,mat,noCollider=false)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);
    m.userData.islandNoCollider=noCollider;group.add(m);return m;
  };
  box(0,.22,0,3.55,.18,2.85,boardMat);
  box(-1.22,.325,-.69,.64,.035,.99,water,true);
  box(1.25,.325,.60,.75,.04,.79,green,true);
  box(-.15,.36,0,3.22,.045,.40,asphalt);
  box(.76,.37,0,.38,.045,2.65,asphalt);
  box(-.92,.37,0,.24,.045,2.65,asphalt);
  for(let i=-2;i<=2;i++){
    box(i*.50,.391,0,.24,.009,.024,stripe,true);
    box(.76,.392,i*.39,.028,.009,.16,stripe,true);
  }
  for(const [x,z,s] of [[-1.34,.82,.65],[.03,-.77,.54],[1.37,-.85,.52]]){
    box(x,.42,z,s,.13,s,green,true);
  }
  // 藍色原創地圖標記：圓球上半、錐體尖端與白色中心圓孔，避免複製品牌視覺。
  const pin=new THREE.Group();pin.position.set(.38,.61,.52);group.add(pin);
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.36,.71,18),mark);
  tip.rotation.z=Math.PI;tip.position.y=.32;tip.userData.islandNoCollider=true;pin.add(tip);
  const top=new THREE.Mesh(new THREE.SphereGeometry(.36,18,12),mark);
  top.position.y=.74;top.userData.islandNoCollider=true;pin.add(top);
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.175,12,9),rim);
  dot.position.set(0,.78,.31);dot.scale.z=.35;dot.userData.islandNoCollider=true;pin.add(dot);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.46,.028,6,30),new THREE.MeshBasicMaterial({color:0x24a8d0,transparent:true,opacity:.35,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.set(.38,.41,.52);ring.userData.islandNoCollider=true;group.add(ring);
  addAnimation(t=>{pin.position.y=.61+.13*Math.sin(t*1.5);const k=1+.16*(.5+.5*Math.sin(t*1.8));ring.scale.setScalar(k);});
}
