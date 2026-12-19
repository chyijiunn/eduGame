/**
 * 模擬奇蝦 | eduGame GAME_LIST id: anomalocaris
 * 原創低面數奇蝦造型；視覺示意，非古生物精確復原。
 * 將此檔放到 eduGame/island/objects/anomalocaris.js 即可，不須修改 index.html。
 * 模型只在 group 內繪製；位置、比例、旋轉由 Editor 與 obj.json 控制。
 */
export default function createModel({THREE, group, addAnimation}) {
  const swimmer = new THREE.Group();
  swimmer.position.y = .15;
  group.add(swimmer);
  const shell = new THREE.MeshStandardMaterial({color:0xad6240,roughness:.72,flatShading:true});
  const ridges = new THREE.MeshStandardMaterial({color:0xe0a367,roughness:.79,flatShading:true});
  const finsMat = new THREE.MeshStandardMaterial({color:0xcc8c52,side:THREE.DoubleSide,roughness:.8,flatShading:true});
  const clawMat = new THREE.MeshStandardMaterial({color:0xe3b57b,roughness:.76,flatShading:true});
  const eyeMat = new THREE.MeshStandardMaterial({color:0x102d33,roughness:.29,metalness:.10});
  const add = (geo,mat,x,y,z,parent=swimmer) => {
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.userData.islandNoCollider=true;parent.add(m);return m;
  };
  // 一節節收細的背甲。此模型沿 +Z 游動，從上方亦可辨識一對前附肢。
  for(let i=0;i<9;i++){
    const z=1.06-i*.27;
    const taper=(1-i/12);
    const s=add(new THREE.IcosahedronGeometry(1,1),i%2?ridges:shell,0,1.1,z);
    s.scale.set(.56*taper,.23,.25);
  }
  const head=add(new THREE.IcosahedronGeometry(1,2),shell,0,1.13,1.34);
  head.scale.set(.59,.26,.47);
  for(const side of [-1,1]){
    add(new THREE.SphereGeometry(.115,10,7),eyeMat,side*.50,1.40,1.47);
    // 兩條帶棘刺的前捕食附肢：固定姿態加小幅擺動。
    const arm=new THREE.Group();arm.position.set(side*.38,1.12,1.65);swimmer.add(arm);
    for(let j=0;j<5;j++){
      const seg=add(new THREE.CylinderGeometry(.075-j*.007,.085-j*.007,.35,7),clawMat,side*(.12+j*.085),-.045-j*.05,.13+j*.26,arm);
      seg.rotation.x=Math.PI*.35;
      seg.rotation.z=side*.33;
      const spike=add(new THREE.ConeGeometry(.057,.22,5),clawMat,side*(.1+j*.08),-.19-j*.05,.15+j*.26,arm);
      spike.rotation.x=Math.PI*.65;
    }
    const fins=[];
    for(let i=0;i<8;i++){
      const z=.95-i*.315;
      const pivot=new THREE.Group();pivot.position.set(side*.35,1.01,z);swimmer.add(pivot);
      const fin=add(new THREE.IcosahedronGeometry(1,0),finsMat,side*.37,0,-.03,pivot);
      fin.scale.set(.56,.055,.25+(7-i)*.006);
      fin.rotation.y=side*.25;
      fins.push(pivot);
    }
    addAnimation(t=>{
      arm.rotation.y=side*(.12+.11*Math.sin(t*1.2));
      arm.rotation.x=.06*Math.sin(t*1.35+side);
      for(let i=0;i<fins.length;i++)fins[i].rotation.z=side*.13*Math.sin(t*2.3+i*.51);
    });
  }
  // 扇形尾葉
  for(const side of [-1,1]){
    const tail=add(new THREE.IcosahedronGeometry(1,0),finsMat,side*.29,1.07,-1.50);
    tail.scale.set(.42,.085,.65);tail.rotation.y=side*.29;
  }
  addAnimation(t=>{swimmer.position.y=.15+.07*Math.sin(t*1.5);swimmer.rotation.y=.065*Math.sin(t*.75);});
}
