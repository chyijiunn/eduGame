/**
 * 恆星形成模擬 | eduGame GAME_LIST id: stella
 * 發光小太陽 / 由原創 Three.js 幾何與 Canvas 徑向光暈組成。
 * 核融合僅為視覺比喻，這個入口模型不計算恆星核物理。
 */
export default function createModel({THREE,group,addAnimation}) {
  const star=new THREE.Group();star.position.set(0,1.43,0);group.add(star);
  const mat=new THREE.MeshStandardMaterial({color:0xffbd42,emissive:0xff8000,emissiveIntensity:1.4,roughness:.65,flatShading:true});
  const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.88,2),mat);
  core.userData.islandNoCollider=true;star.add(core);
  const bright=new THREE.Mesh(new THREE.IcosahedronGeometry(.56,1),new THREE.MeshBasicMaterial({color:0xffe8a4,transparent:true,opacity:.42,depthWrite:false}));
  bright.userData.islandNoCollider=true;star.add(bright);
  // 產生漸層光暈材質；不需要圖片檔、貼圖連結或後製 Bloom。
  const cvs=document.createElement('canvas');cvs.width=cvs.height=128;
  const ctx=cvs.getContext('2d');const g=ctx.createRadialGradient(64,64,8,64,64,64);
  g.addColorStop(0,'rgba(255,252,207,.95)');g.addColorStop(.2,'rgba(255,194,60,.65)');
  g.addColorStop(.52,'rgba(255,130,9,.28)');g.addColorStop(1,'rgba(255,115,8,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cvs),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.84}));
  sprite.scale.set(3.8,3.8,1);star.add(sprite);
  // 較遠的發亮細絲可以從上方與側面看見，不產生物理碰撞。
  const filaments=new THREE.Group();star.add(filaments);
  for(let i=0;i<13;i++){
    const a=i*Math.PI*2/13;
    const ray=new THREE.Mesh(new THREE.ConeGeometry(.087,.44,4),new THREE.MeshBasicMaterial({color:i%2?0xffb137:0xffe493,transparent:true,opacity:.55,depthWrite:false}));
    ray.position.set(Math.cos(a)*1.04,Math.sin(a)*1.04,0);
    ray.rotation.z=a-Math.PI/2;
    ray.userData.islandNoCollider=true;filaments.add(ray);
  }
  addAnimation(t=>{
    const pulse=1+.045*Math.sin(t*2.4)+.025*Math.sin(t*4.3);
    core.scale.setScalar(pulse);bright.scale.setScalar(1.05+.13*Math.sin(t*2.9));
    mat.emissiveIntensity=1.3+.2*Math.sin(t*2.2);
    sprite.scale.setScalar(3.65+.20*Math.sin(t*1.5));
    filaments.rotation.z=t*.12;star.rotation.y=t*.09;
  });
}
