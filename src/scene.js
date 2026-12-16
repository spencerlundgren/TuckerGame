import * as THREE from 'three';

const V = THREE.Vector3;
const palettes = [
  {sky:0x263c36,fog:0x344a3c,ground:0x435438,light:0xffdfb1,ambient:0x9cb4a6},
  {sky:0x202c2b,fog:0x3f4438,ground:0x665449,light:0xffc17e,ambient:0xa5b9be},
  {sky:0x301e24,fog:0x543931,ground:0x332c2b,light:0xff9064,ambient:0x9c8f9b},
  {sky:0x9eacc3,fog:0xc7c9df,ground:0xdae1eb,light:0xffe9c7,ambient:0xbdc9ed},
];

function material(color, extra={}) { return new THREE.MeshStandardMaterial({color,roughness:.88,...extra}); }
function mesh(geo, mat, parent, x=0,y=0,z=0) {
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function box(parent,w,h,d,mat,x=0,y=0,z=0) { return mesh(new THREE.BoxGeometry(w,h,d),mat,parent,x,y,z); }
function sphere(parent,r,mat,x=0,y=0,z=0,sx=1,sy=1,sz=1) {
  const m=mesh(new THREE.SphereGeometry(r,16,12),mat,parent,x,y,z);m.scale.set(sx,sy,sz);return m;
}
function cylinder(parent,top,bottom,height,mat,x=0,y=0,z=0,segments=12) {return mesh(new THREE.CylinderGeometry(top,bottom,height,segments),mat,parent,x,y,z);}
function seeded(seed) {return()=>{seed=(Math.imul(1664525,seed)+1013904223)|0;return(seed>>>0)/4294967296;};}
function instances(parent,geometry,mat,placements) {
  const batch=new THREE.InstancedMesh(geometry,mat,placements.length),dummy=new THREE.Object3D();
  placements.forEach((p,i)=>{
    dummy.position.set(p.x,p.y,p.z);
    dummy.rotation.set(p.rx||0,p.ry||0,p.rz||0);
    dummy.scale.set(p.sx??1,p.sy??1,p.sz??1);
    dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);
  });
  batch.castShadow=true;batch.receiveShadow=true;parent.add(batch);return batch;
}

function texture(kind) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const c=canvas.getContext('2d'),random=seeded(42);
  if(kind==='scales') {
    c.fillStyle='#28372a';c.fillRect(0,0,256,256);
    for(let row=-1;row<18;row++)for(let col=-1;col<10;col++) {
      const x=col*32+(row%2)*16,y=row*16;
      c.fillStyle=`hsl(${45+random()*15},${18+random()*8}%,${19+random()*12}%)`;
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+16,y-7,x+30,y);c.quadraticCurveTo(x+25,y+14,x+16,y+17);c.quadraticCurveTo(x+4,y+12,x,y);c.fill();
      c.strokeStyle='#0d1b1688';c.lineWidth=1.4;c.stroke();
      c.strokeStyle='#d8c78944';c.beginPath();c.moveTo(x+3,y+1);c.quadraticCurveTo(x+16,y-3,x+26,y+1);c.stroke();
    }
  } else {
    c.fillStyle=kind==='wood'?'#786650':kind==='stone'?'#66625b':'#607247';c.fillRect(0,0,256,256);
    for(let i=0;i<8500;i++) {
      const n=random();c.fillStyle=n>.5?'#ffffff0a':'#00000012';
      c.fillRect(random()*256,random()*256,kind==='wood'?1:1+random()*5,kind==='wood'?15+random()*60:1+random()*4);
    }
    if(kind==='wood') {
      c.strokeStyle='#211c1855';c.lineWidth=2;
      for(let x=0;x<256;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,256);c.stroke();}
      for(let x=0;x<256;x+=32){c.beginPath();c.moveTo(x,64+(x%3)*40);c.lineTo(x+32,64+(x%3)*40);c.stroke();}
    }
  }
  const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

function labelTexture(text, color='#e0efb7') {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');c.fillStyle='#13251ee8';c.fillRect(0,0,512,128);c.strokeStyle='#a8c477';c.lineWidth=5;c.strokeRect(5,5,502,118);
  c.fillStyle=color;c.font='bold 35px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,65);
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export class Scene {
  constructor(container,game) {
    this.container=container;this.game=game;this.follow=false;this.revision=-1;this.entityMeshes=new Map();this.effects=[];this.trail=[];
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;
    container.appendChild(this.renderer.domElement);
    this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(49,1,.1,220);
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.groundPlane=new THREE.Plane(new V(0,1,0),0);
    this.projected=new V();this.frustum=new THREE.Frustum();this.projMatrix=new THREE.Matrix4();
    this.scaleTexture=texture('scales');
    this.resize=()=>{this.renderer.setSize(window.innerWidth,window.innerHeight);this.camera.aspect=window.innerWidth/window.innerHeight;this.camera.updateProjectionMatrix();};
    this.resize();window.addEventListener('resize',this.resize);
    this.buildWorld();
  }
  disposeWorld() {
    // Every level owns its geometry, materials and textures. Dispose shared resources once.
    const geometries=new Set(),materials=new Set(),textures=new Set();
    this.scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture&&v!==this.scaleTexture)textures.add(v);}});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
    this.scene.clear();this.entityMeshes.clear();this.effects=[];
    this.renderer.renderLists.dispose();
  }
  buildWorld() {
    this.disposeWorld();
    this.sceneryChunks=[];this.houseLights=[];this.embers=[];this.checkpointLine=null;
    const g=this.game,index=g.bossArena?3:g.level,p=palettes[index];
    this.revision=g.revision;this.scene.background=new THREE.Color(p.sky);this.scene.fog=new THREE.FogExp2(p.fog,g.bossArena?.012:.018);
    const hemi=new THREE.HemisphereLight(p.ambient,0x242619,2.1);this.scene.add(hemi);
    this.sun=new THREE.DirectionalLight(p.light,3.3);this.sun.position.set(-16,26,-12);this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-27;this.sun.shadow.camera.right=27;this.sun.shadow.camera.top=38;this.sun.shadow.camera.bottom=-38;
    this.sun.shadow.normalBias=.035;this.sun.shadow.bias=-.00015;this.scene.add(this.sun);this.scene.add(this.sun.target);
    const fill=new THREE.DirectionalLight(0xabc6c9,.6);fill.position.set(10,8,14);this.scene.add(fill);
    this.world=new THREE.Group();this.scene.add(this.world);
    if(g.bossArena) this.buildClouds();
    else {
      const floorTex=texture(g.level===1?'wood':g.level===2?'stone':'grass');floorTex.repeat.set(g.level===1?5:9,14*g.bounds.z/32);
      const floor=mesh(new THREE.PlaneGeometry(g.bounds.x*2,g.bounds.z*2),material(p.ground,{map:floorTex}),this.world);
      floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
      const terrain=this.world;
      g.config.sections.forEach((offset,section)=>{
        const chunk=new THREE.Group();chunk.position.z=offset;terrain.add(chunk);this.sceneryChunks.push(chunk);
        this.world=chunk;
        if(g.level===0)this.buildBackyard();
        if(g.level===1)this.buildHouse();
        if(g.level===2)this.buildVolcano();
        for(const o of g.obstacles)if(o.section===section)this.buildObstacle({...o,z:o.z-offset});
      });
      this.world=terrain;
      if(g.level===1)for(const offset of [-10,12]){
        const light=new THREE.PointLight(0xffdca5,8,18,1.4);this.scene.add(light);this.houseLights.push({light,offset});
      }
      if(g.level===2)this.buildVolcanoGoal();
      const signText=g.level===2?'INTO THE FIRE ↑':'ESCAPE ↑';
      this.buildSign(signText,-4,g.config.goal.z+5,g.level===2?0x77402c:0x485c35);
      for(let z=g.config.spawn.z-45;z>g.config.goal.z+25;z-=64)this.buildSign('KEEP GOING ↑',-4,z,0x57624c);
      this.buildCheckpoint();
      if(g.level<2)this.buildPole();
    }
    this.buildSnake();
    for(const e of g.enemies)this.entityMeshes.set(e.id,e.kind==='boss'?this.buildBoss(e):this.buildHuman(e));
    for(const m of g.mice)this.entityMeshes.set(m.id,this.buildMouse(m));
    this.targetRing=mesh(new THREE.RingGeometry(.85,1,64),new THREE.MeshBasicMaterial({color:0xe7bf82,transparent:true,opacity:.85,side:THREE.DoubleSide}),this.scene,0,.04,0);
    this.targetRing.rotation.x=-Math.PI/2;this.targetRing.visible=false;
    this.poundRangeRing=mesh(new THREE.RingGeometry(.993,1,96),new THREE.MeshBasicMaterial({color:0xd5ec8b,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}),this.scene,0,.055,0);
    this.poundRangeRing.rotation.x=-Math.PI/2;this.poundRangeRing.visible=false;
    this.moveMarker=new THREE.Group();this.scene.add(this.moveMarker);this.moveMarker.visible=false;
    const ring=mesh(new THREE.RingGeometry(.42,.49,40),new THREE.MeshBasicMaterial({color:0xd8ee9b,transparent:true,opacity:.8,side:THREE.DoubleSide}),this.moveMarker);ring.rotation.x=-Math.PI/2;
    for(let i=0;i<4;i++){const bar=box(this.moveMarker,.07,.015,.2,new THREE.MeshBasicMaterial({color:0xd8ee9b}),Math.sin(i*Math.PI/2)*.7,0,Math.cos(i*Math.PI/2)*.7);bar.rotation.y=i*Math.PI/2;}
    this.trail=Array.from({length:70},(_,i)=>({x:g.player.x+Math.sin(i*.23)*.7,z:g.player.z+i*.13}));
    this.cameraLook=new V(g.player.x,0,g.player.z-5);
    this.camera.position.set(g.player.x+1,28,g.player.z+23);this.camera.lookAt(g.player.x,0,g.player.z-5);
    this.camera.updateMatrixWorld();
  }
  buildBackyard() {
    const random=seeded(17),fence=material(0x655e48),metal=material(0x353c32),leaf=material(0x334b2c);
    const slats=[],posts=[],trunks=[],leaves=[];
    for(let side of [-1,1]) {
      for(let z=-32;z<32;z+=.8)slats.push({x:side*14,y:1.4,z});
      for(let z=-31;z<32;z+=6)posts.push({x:side*14,y:1.55,z});
      box(this.world,.15,.17,64,fence,side*13.9,.8,0);box(this.world,.15,.17,64,fence,side*13.9,2.1,0);
      for(let i=0;i<12;i++){
        const z=-30+i*5+random()*2,x=side*(17+random()*5),size=2+random()*2;
        trunks.push({x,y:size*1.1,z,sy:size*2.2});
        for(let j=0;j<3;j++)leaves.push({x:x+Math.sin(j*2.1)*size*.5,y:size*2.2+j*.7,z:z+Math.cos(j*2)*size*.3,sx:size,sy:size*1.25,sz:size});
      }
    }
    instances(this.world,new THREE.BoxGeometry(.19,2.8,.55),fence,slats);
    instances(this.world,new THREE.BoxGeometry(.32,3.1,.32),metal,posts);
    instances(this.world,new THREE.CylinderGeometry(.25,.48,1,12),material(0x4b4537),trunks);
    instances(this.world,new THREE.SphereGeometry(1,12,8),leaf,leaves);
    const stones=[];
    for(let i=0;i<34;i++) {
      stones.push({x:Math.sin(i*.47)*1.3,y:.025,z:29-i*1.7,ry:(random()-.5)*.25});
    }
    instances(this.world,new THREE.BoxGeometry(1.25,.06,1.1),material(0x818774),stones);
    const grassMat=material(0x748453,{side:THREE.DoubleSide});
    const geometry=new THREE.ConeGeometry(.12,.65,3);
    const grass=new THREE.InstancedMesh(geometry,grassMat,1600);const dummy=new THREE.Object3D();
    for(let i=0;i<1600;i++){const x=(random()-.5)*27,z=(random()-.5)*63;dummy.position.set(x,.2,z);dummy.scale.setScalar(.5+random());dummy.rotation.set(0,random()*6.28,(random()-.5)*.3);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);}
    grass.receiveShadow=true;this.world.add(grass);
  }
  buildHouse() {
    const wall=material(0x9b9a7e),trim=material(0x4d5147);
    for(const side of [-1,1]) {
      box(this.world,.4,4.4,64,wall,side*12,2.2,0);
      box(this.world,.5,.2,64,trim,side*11.8,.15,0);
      for(let z=-24;z<=24;z+=16){
        box(this.world,.12,2.5,3.8,trim,side*11.73,2.5,z);
        box(this.world,.13,2.15,3.4,material(0x5d8e9a,{emissive:0x527a92,emissiveIntensity:.45}),side*11.62,2.5,z);
        box(this.world,.2,.08,3.5,trim,side*11.5,2.5,z);box(this.world,.2,2.15,.08,trim,side*11.5,2.5,z);
      }
    }
    for(const z of [20,0,-19]) {
      box(this.world,7,.025,8,material(0x61443b),0,.025,z);
      for(const x of [-3.2,3.2])box(this.world,.09,.03,7.5,material(0xb3a181),x,.045,z);
    }
    // Door frames divide rooms without hiding the snake behind a ceiling.
    for(const z of [8,-10])for(const side of [-1,1]){box(this.world,7.7,3.7,.5,wall,side*8.15,1.85,z);box(this.world,.25,3.9,.7,trim,side*4.15,1.95,z);}
  }
  buildVolcano() {
    const random=seeded(98),rock=material(0x383334),lava=material(0xd74a12,{emissive:0xff4d08,emissiveIntensity:2.5});
    const rocks=[];
    for(const side of [-1,1]){
      const flow=mesh(new THREE.PlaneGeometry(3,64),lava,this.world,side*15,-.12,0);flow.rotation.x=-Math.PI/2;
      for(let i=0;i<24;i++) {
        const size=1.3+random()*1.6;
        rocks.push({x:side*(16+random()*4),y:random()*1.2,z:-32+i*2.8,rx:random(),ry:random()*4,rz:random(),sx:size,sy:size*(1+random()),sz:size});
      }
    }
    instances(this.world,new THREE.DodecahedronGeometry(1,0),rock,rocks);
    for(let i=0;i<45;i++){
      const m=sphere(this.world,.04,new THREE.MeshBasicMaterial({color:i%2?0xffb459:0xff6133}),(random()-.5)*27,random()*8,(random()-.5)*62);this.embers.push(m);
    }
  }
  buildVolcanoGoal() {
    const {x,z}=this.game.config.goal,rock=material(0x383334),lava=material(0xd74a12,{emissive:0xff4d08,emissiveIntensity:2.5});
    cylinder(this.world,4.4,10,5.5,rock,x,-3.5,z,32);
    const crater=mesh(new THREE.TorusGeometry(4.1,.65,12,48),rock,this.world,x,.35,z);crater.rotation.x=Math.PI/2;
    this.lava=mesh(new THREE.CircleGeometry(3.65,48),lava,this.world,x,.15,z);this.lava.rotation.x=-Math.PI/2;
    const glow=new THREE.PointLight(0xff5a13,35,22,1.5);glow.position.set(x,2,z);this.world.add(glow);
  }
  buildClouds() {
    const random=seeded(102),cloud=material(0xe2e5ee,{roughness:1}),shadow=material(0xc6d0e0,{roughness:1});
    const floor=mesh(new THREE.CylinderGeometry(20,18,1.5,64),cloud,this.world,0,-1,0);floor.scale.z=.83;
    for(let i=0;i<70;i++) {
      const angle=random()*Math.PI*2,r=10+random()*9;
      sphere(this.world,2+random()*2,i%3?cloud:shadow,Math.cos(angle)*r,-1.4+random()*.3,Math.sin(angle)*r*.86,1,.5,1);
    }
    for(let i=0;i<22;i++)sphere(this.world,2+random()*4,cloud,(random()-.5)*100,-8-random()*9,(random()-.5)*100,2,.55,1);
    const ring=mesh(new THREE.RingGeometry(13.7,13.82,100),material(0xeac99e,{emissive:0x958276,emissiveIntensity:.15,side:THREE.DoubleSide}),this.world,0,.015,0);ring.rotation.x=-Math.PI/2;ring.scale.z=1;
    // A faint square boundary matches the simulation's solid cloud edges.
    for(const s of [-1,1])for(let i=0;i<18;i++)sphere(this.world,.55,cloud,s*14,-.2,-13+i*1.55,1,.5,1);
    for(const s of [-1,1])for(let i=0;i<18;i++)sphere(this.world,.55,cloud,-13+i*1.55,-.2,s*14,1,.5,1);
  }
  buildSign(text,x,z,color) {
    cylinder(this.world,.09,.12,2.3,material(0x645541),x,1.1,z);
    const sign=box(this.world,2.5,.65,.12,material(color),x,2.2,z);
    const face=mesh(new THREE.PlaneGeometry(2.4,.6),new THREE.MeshBasicMaterial({map:labelTexture(text),transparent:true}),this.world,x,2.2,z+.07);
    sign.userData.decorative=true;face.userData.decorative=true;
  }
  buildCheckpoint() {
    this.checkpointGroup=new THREE.Group();this.world.add(this.checkpointGroup);
    this.checkpointGroup.position.z=this.game.config.checkpoint.z;
    const mat=material(0x9ebd75,{emissive:0x789a45,emissiveIntensity:.4});
    for(const x of [-3.5,3.5]){
      cylinder(this.checkpointGroup,.16,.23,2.2,material(0x474c3d),x,1.1,0);
      sphere(this.checkpointGroup,.22,mat,x,2.2,0);
    }
    this.checkpointLine=box(this.checkpointGroup,6.9,.025,.12,mat,0,.035,0);
    const sign=mesh(new THREE.PlaneGeometry(3,.75),new THREE.MeshBasicMaterial({map:labelTexture('CHECKPOINT'),transparent:true,side:THREE.DoubleSide}),this.checkpointGroup,0,.03,.8);sign.rotation.x=-Math.PI/2;
  }
  buildPole() {
    const {x,z}=this.game.config.goal;
    this.pole=new THREE.Group();this.pole.position.set(x,0,z);this.world.add(this.pole);
    cylinder(this.pole,.16,.22,4.3,material(0x998e6d,{metalness:.5}),0,2.15,0);
    const orb=material(0xdcf2a6,{emissive:0xb0db72,emissiveIntensity:1.6});sphere(this.pole,.24,orb,0,4.45,0);
    const ring=mesh(new THREE.RingGeometry(1.2,1.35,64),new THREE.MeshBasicMaterial({color:0xc9ee8b,side:THREE.DoubleSide,transparent:true,opacity:.7}),this.pole,0,.04,0);ring.rotation.x=-Math.PI/2;
    const flag=box(this.pole,1.25,.65,.025,material(0xb2c47d),.65,3.7,0);flag.rotation.y=-.12;
    const light=new THREE.PointLight(0xc8ed8b,5,8);light.position.set(0,3.8,0);this.pole.add(light);
    this.addHitbox(this.pole,'goal',1,2.5,0,2,0);
  }
  buildObstacle(o) {
    if(o.type==='partition')return; // These are rendered with the room's door frames.
    const group=new THREE.Group();group.position.set(o.x,0,o.z);this.world.add(group);
    const wood=material(0x685a45),dark=material(0x393f32),fabric=material(0x686b54);
    if(o.type==='shed'){
      box(group,o.w,3.2,o.d,material(0x56634b),0,1.6,0);
      const roof=mesh(new THREE.ConeGeometry(o.w*.85,1,4),material(0x353f38),group,0,3.7,0);roof.rotation.y=Math.PI/4;roof.scale.z=o.d/o.w;
      box(group,1.4,2.5,.1,wood,0,1.25,o.d/2+.05);sphere(group,.06,material(0xb6a16b),.45,1.3,o.d/2+.15);
      for(let x=-o.w/2;x<o.w/2;x+=.45)box(group,.025,3,.03,dark,x,1.5,o.d/2+.02);
    }else if(o.type==='planter'){
      box(group,o.w,.8,o.d,wood,0,.4,0);box(group,o.w-.25,.1,o.d-.25,material(0x312b21),0,.83,0);
      for(let i=0;i<10;i++)sphere(group,.5,material(i%3?0x5d743d:0x9e895a),(i%5-2)*.85,1,(i<5?-.8:.8),1,.7,1);
    }else if(o.type==='bench'||o.type==='table'){
      const h=o.type==='bench'?1:1.7;box(group,o.w,.25,o.d,wood,0,h,0);
      for(const x of [-o.w/2+.4,o.w/2-.4])for(const z of [-o.d/2+.4,o.d/2-.4])box(group,.2,h,.2,dark,x,h/2,z);
      if(o.type==='table'){cylinder(group,.2,.28,.65,material(0x948873),0,h+.45,0);sphere(group,.55,material(0x3f6a3d),0,h+1,0);}
    }else if(o.type==='sofa'){
      box(group,o.w,1.1,o.d,fabric,0,.8,0);box(group,o.w,1.6,.65,fabric,0,1.5,-o.d/2+.3);
      for(const x of [-o.w/2+.3,o.w/2-.3])box(group,.65,1.5,o.d,fabric,x,1,0);
      for(let i=0;i<3;i++)box(group,(o.w-1.2)/3-.05,.3,o.d-1,material(0x7b7d62),-o.w/3+o.w/3*i,1.5,.2);
    }else if(o.type==='cabinet'){
      box(group,o.w,2.7,o.d,wood,0,1.35,0);
      for(const x of [-o.w/4,o.w/4]){box(group,o.w/2-.1,2.4,.08,material(0x80705a),x,1.35,o.d/2+.05);box(group,.08,.35,.12,dark,x+(x<0?.7:-.7),1.45,o.d/2+.13);}
    }else if(o.type==='chair'){
      box(group,o.w,1,o.d,material(0x625648),0,.6,0);box(group,o.w,1.9,.5,material(0x625648),0,1.5,-o.d/2+.2);
    }else{
      const rock=mesh(new THREE.DodecahedronGeometry(1,1),material(0x423c3c),group,0,1.1,0);rock.scale.set(o.w*.58,1.8,o.d*.6);rock.rotation.y=.4;
    }
  }
  addHitbox(parent,id,radius,height,x=0,y=1,z=0) {
    const hit=mesh(new THREE.CylinderGeometry(radius,radius,height,12),new THREE.MeshBasicMaterial({visible:false}),parent,x,y,z);
    hit.castShadow=false;hit.receiveShadow=false;hit.userData.entityId=id;
  }
  buildHuman(e) {
    const root=new THREE.Group();this.scene.add(root);
    const body=new THREE.Group();root.add(body);
    const coat=material([0x9a8c6b,0x697b78,0x7e705c][Number(e.id.at(-1))%3]),pants=material(0x313b3b),skin=material(0xc39977),boots=material(0x272b26);
    const torso=mesh(new THREE.CapsuleGeometry(.45,.65,6,12),coat,body,0,1.95,0);torso.scale.z=.7;
    const head=sphere(body,.3,skin,0,2.95,0,1,1.15,.95);sphere(body,.32,material(0x3d3a2b),0,3.13,-.03,1,.5,1);
    const nose=sphere(body,.09,skin,0,2.94,.28,1,1,1.5);
    for(const x of [-.12,.12])sphere(body,.035,material(0x242b25),x,3.01,.27);
    const arms=[],legs=[];
    for(const side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.5,2.3,0);body.add(arm);
      mesh(new THREE.CapsuleGeometry(.14,.7,4,8),coat,arm,0,-.44,0);sphere(arm,.15,skin,0,-.99,.03);arms.push(arm);
      const leg=new THREE.Group();leg.position.set(side*.23,1.25,0);body.add(leg);
      mesh(new THREE.CapsuleGeometry(.17,.72,4,8),pants,leg,0,-.51,0);box(leg,.36,.25,.6,boots,0,-1.12,.1);legs.push(leg);
    }
    const belt=box(body,.82,.12,.65,boots,0,1.35,0);belt.rotation.y=.03;
    const vial=cylinder(body,.09,.09,.4,material(0xc3d5be,{metalness:.3}),.55,1.4,.1);vial.rotation.z=-.2;
    const warning=mesh(new THREE.RingGeometry(.95,1.05,48),new THREE.MeshBasicMaterial({color:0xffb466,transparent:true,opacity:.85,side:THREE.DoubleSide}),root,0,.04,0);warning.rotation.x=-Math.PI/2;warning.visible=false;
    const eyes=new THREE.Group();body.add(eyes);
    for(const x of [-.12,.12])for(const a of [-.7,.7]){const line=box(eyes,.02,.14,.025,material(0x2e3430),x,3.01,.295);line.rotation.z=a;}eyes.visible=false;
    this.addHitbox(root,e.id,.75,3.4,0,1.7,0);
    root.userData={body,arms,legs,head,nose,warning,eyes};return root;
  }
  mouseModel(parent,giant=false) {
    const fur=material(giant?0x887d76:0x8b8173),light=material(0xb9a99c),pink=material(0xbf9690),black=material(0x111918,{roughness:.28});
    const body=sphere(parent,.45,fur,0,.4,0,.8,.8,1.45);
    const head=sphere(parent,.3,fur,0,.48,.52,.85,.85,1.2);
    sphere(parent,.095,pink,0,.43,.85,1,.7,.7);
    for(const x of [-.25,.25]){sphere(parent,.2,fur,x,.75,.4,1,1,.35);sphere(parent,.145,pink,x,.755,.45,1,1,.22);sphere(parent,.055,black,x*.75,.57,.69);sphere(parent,.017,material(0xffffff),x*.75-.015,.59,.725);}
    for(const x of [-.22,.22])for(const z of [-.26,.34])sphere(parent,.11,pink,x,.1,z,1,.55,1.4);
    const curve=new THREE.CatmullRomCurve3([new V(0,.25,-.5),new V(.2,.1,-.9),new V(.5,.07,-1.2),new V(.65,.06,-1.55)]);
    mesh(new THREE.TubeGeometry(curve,16,.035,6,false),pink,parent);
    const whiskerMat=new THREE.LineBasicMaterial({color:0xc0b6a4,transparent:true,opacity:.7});
    for(const side of [-1,1])for(const offset of [-.1,.05,.2]){
      const geo=new THREE.BufferGeometry().setFromPoints([new V(side*.1,.43,.76),new V(side*.6,.43,.73+offset)]);parent.add(new THREE.Line(geo,whiskerMat));
    }
    return {body,head};
  }
  buildMouse(e) {
    const root=new THREE.Group();this.scene.add(root);const parts=this.mouseModel(root);
    this.addHitbox(root,e.id,.85,1.2,0,.4,0);root.userData={...parts};return root;
  }
  buildBoss(e) {
    const root=new THREE.Group();this.scene.add(root);
    const body=new THREE.Group();root.add(body);const fur=material(0x817870),belly=material(0xb1a08e),pink=material(0xb58f87),dark=material(0x28282a),wood=material(0x66513b);
    sphere(body,1,fur,0,2.3,0,1.4,1.8,1);
    sphere(body,.9,belly,0,2.2,.65,1.05,1.5,.5);
    sphere(body,1,fur,0,4.3,.15,1.1,1,1);
    sphere(body,.7,fur,0,4.02,1,1,.65,1.1);sphere(body,.23,pink,0,4.1,1.65,1,.8,.7);
    for(const side of [-1,1]){
      sphere(body,.69,fur,side*.85,5.07,.05,1,1,.4);sphere(body,.49,pink,side*.85,5.08,.3,1,1,.2);
      sphere(body,.16,dark,side*.53,4.5,.98,1,1.15,.7);sphere(body,.045,material(0xffffff),side*.53-.03,4.55,1.08);
      const brow=box(body,.49,.15,.15,fur,side*.53,4.74,1);brow.rotation.z=-side*.3;
      sphere(body,.5,fur,side*.7,.65,0,.9,1.3,1);sphere(body,.42,pink,side*.72,.2,.45,1.2,.5,1.5);
    }
    for(const x of [-.17,.17])box(body,.24,.4,.17,material(0xe6dcc8),x,3.68,1.52);
    const tail=new THREE.CatmullRomCurve3([new V(0,.6,-.6),new V(1,.18,-1.7),new V(2,.12,-2),new V(2.5,.1,-1.6)]);mesh(new THREE.TubeGeometry(tail,24,.12,8,false),pink,body);
    const arm=new THREE.Group();arm.position.set(-1.2,3.35,0);body.add(arm);sphere(arm,.42,fur,0,-.55,0,.8,2,.8);sphere(arm,.4,pink,0,-1.15,.15);
    const clubPivot=new THREE.Group();clubPivot.position.set(1.2,3.35,0);body.add(clubPivot);
    sphere(clubPivot,.4,fur,.1,-.55,0,.8,2,.8);sphere(clubPivot,.4,pink,.2,-1,.1);
    const club=new THREE.Group();club.position.set(.2,-1,.25);club.rotation.x=-Math.PI/2;club.rotation.z=-.18;clubPivot.add(club);
    cylinder(club,.12,.17,2.2,wood,0,1,0);const head=mesh(new THREE.CapsuleGeometry(.48,1.3,5,10),wood,club,0,2.7,0);head.scale.z=.9;
    for(const y of [2.1,3.1])cylinder(club,.49,.49,.15,material(0x4c5150,{metalness:.6}),0,y,0);
    const warning=mesh(new THREE.RingGeometry(1.8,5.8,64,1,0,Math.PI*1.3),new THREE.MeshBasicMaterial({color:0xe59766,transparent:true,opacity:.18,side:THREE.DoubleSide}),root,0,.045,0);warning.rotation.x=-Math.PI/2;warning.visible=false;
    this.addHitbox(root,e.id,1.8,5.8,0,2.8,0);root.userData={body,clubPivot,warning,arm};return root;
  }
  buildSnake() {
    this.snake=new THREE.Group();this.scene.add(this.snake);
    const scales=material(0xaba078,{map:this.scaleTexture,roughness:.55,metalness:.08}),belly=material(0xa89865,{roughness:.7});
    this.segments=[];
    const geometry=new THREE.SphereGeometry(1,14,10);
    for(let i=0;i<32;i++){
      const radius=.3*Math.pow(1-i/34,.52)+.015;
      const m=mesh(geometry,scales,this.snake);m.scale.set(radius,radius*.8,.31);this.segments.push(m);
    }
    this.head=new THREE.Group();this.snake.add(this.head);
    const hood=sphere(this.head,1,scales,0,-.07,-.46,.66,.88,.17);hood.rotation.x=-.15;
    sphere(this.head,1,belly,0,-.08,-.28,.49,.7,.065);
    for(let i=0;i<8;i++){
      const stripe=box(this.head,.55-i*.025,.028,.018,material(0x554b30),0,-.55+i*.14,-.204);stripe.rotation.x=-.1;
    }
    sphere(this.head,.4,scales,0,.44,.03,1,.55,1.55);
    sphere(this.head,.35,belly,0,.28,.08,.94,.28,1.65);
    for(const side of [-1,1]){
      sphere(this.head,.086,material(0xc8a246,{roughness:.3}),side*.31,.48,.19,.7,1,.8);
      sphere(this.head,.042,material(0x0a1710,{roughness:.18}),side*.35,.48,.22,.5,1,.6);
      sphere(this.head,.014,material(0xffffff),side*.36,.51,.235);
      sphere(this.head,.018,material(0x1f2419),side*.14,.49,.53);
    }
    this.jaw=new THREE.Group();this.jaw.position.set(0,.22,-.15);this.head.add(this.jaw);
    sphere(this.jaw,.3,belly,0,0,.23,1,.25,1.6);
    for(const side of [-1,1]){const fang=mesh(new THREE.ConeGeometry(.035,.17,8),material(0xeee8ca),this.head,side*.16,.19,.36);fang.rotation.x=Math.PI;}
    this.tongue=new THREE.Group();this.tongue.position.set(0,.27,.61);this.head.add(this.tongue);
    box(this.tongue,.027,.018,.32,material(0x6c403b),0,0,.13);
    for(const side of [-1,1]){const fork=box(this.tongue,.018,.015,.15,material(0x6c403b),side*.033,0,.32);fork.rotation.y=side*.4;}
    this.tongue.visible=false;
    this.biteTimer=0;
  }
  groundPoint(event) {
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    this.raycaster.setFromCamera(this.pointer,this.camera);
    const p=this.raycaster.ray.intersectPlane(this.groundPlane,new V());return p?{x:p.x,z:p.z}:null;
  }
  pick(event) {
    this.groundPoint(event);
    const hits=this.raycaster.intersectObjects([...this.entityMeshes.values()].filter(root=>root.visible).concat(this.pole?[this.pole]:[]),true);
    for(const hit of hits)if(hit.object.userData.entityId){
      const id=hit.object.userData.entityId;
      const entity=[...this.game.enemies,...this.game.mice].find(e=>e.id===id);
      if(id==='goal'||(entity && entity.hp>0 && !entity.eaten))return id;
    }
    // A little screen-space forgiveness makes small moving mice practical to double-click.
    let closest=null,best=32;
    for(const e of [...this.game.mice,...this.game.enemies]) {
      if(e.eaten||e.hp<=0||!this.entityMeshes.get(e.id)?.visible)continue;
      const p=this.screenPoint(e.x,e.kind==='human'?1.2:.4,e.z);
      if(!p.visible)continue;
      const d=Math.hypot(event.clientX-p.x,event.clientY-p.y);
      if(d<best){best=d;closest=e.id;}
    }
    return closest;
  }
  screenPoint(x,y,z) {
    this.projected.set(x,y,z).project(this.camera);
    return {x:(this.projected.x+1)*window.innerWidth/2,y:(1-this.projected.y)*window.innerHeight/2,visible:Math.abs(this.projected.x)<.99&&Math.abs(this.projected.y)<.98&&this.projected.z>0&&this.projected.z<1};
  }
  visibleIds() {
    const ids=[];
    for(const e of [...this.game.enemies,...this.game.mice])if(this.screenPoint(e.x,e.kind==='boss'?2.2:e.kind==='human'?1:.3,e.z).visible)ids.push(e.id);
    return ids;
  }
  handleEvent(event) {
    if(event.type==='world')return;
    if(event.type==='bite')this.biteTimer=.35;
    if(['eat','pound','defeat','checkpoint'].includes(event.type)) {
      const color=event.type==='eat'?0xcce78b:event.type==='pound'?0xe4c9a1:0xb7d887;
      this.addRing(event.x??this.game.player.x,event.z??this.game.player.z,color,event.type==='pound'?6:1.7);
    }
    if(event.type==='spit'){
      const m=sphere(this.scene,.17,new THREE.MeshBasicMaterial({color:0xd2e778}),event.from.x,1,event.from.z);
      this.effects.push({mesh:m,time:0,duration:.3,type:'spit',from:event.from,to:event.to});
    }
    if(event.type==='move')this.markerTime=.8;
    if(event.type==='pound')this.shake=.28;
    if(event.type==='hit')this.shake=.2;
  }
  addRing(x,z,color,size) {
    const m=mesh(new THREE.RingGeometry(.8,1,64),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,opacity:.8}),this.scene,x,.08,z);m.rotation.x=-Math.PI/2;
    this.effects.push({mesh:m,time:0,duration:.8,type:'ring',size});
  }
  update(dt) {
    const g=this.game;
    if(this.revision!==g.revision){this.pole=null;this.embers=null;this.lava=null;this.checkpointGroup=null;this.buildWorld();}
    const p=g.player,t=g.clock,playing=g.mode==='playing',visualDt=playing?dt:0;
    for(const chunk of this.sceneryChunks)chunk.visible=Math.abs(chunk.position.z-p.z)<96;
    for(const {light,offset}of this.houseLights)light.position.set(p.x-5,3,p.z+offset);
    this.updateSnake(visualDt);
    this.updateEntities(g.mode==='won'?dt:visualDt);
    for(const mouse of g.mice)if(!this.entityMeshes.has(mouse.id))this.entityMeshes.set(mouse.id,this.buildMouse(mouse));
    const currentIds=new Set([...g.mice,...g.enemies].map(e=>e.id));
    for(const [id,obj]of this.entityMeshes)if(!currentIds.has(id)){this.scene.remove(obj);this.disposeObject(obj);this.entityMeshes.delete(id);}
    this.targetRing.visible=Boolean(g.target && g.target.hp>0 && !g.target.eaten);
    if(this.targetRing.visible){const target=g.target;this.targetRing.position.set(target.x,.045,target.z);this.targetRing.scale.setScalar(target.kind==='boss'?2.3:target.kind==='human'?1.2:.85);this.targetRing.material.opacity=.5+Math.sin(t*5)*.2;}
    this.poundRangeRing.visible=g.mode==='playing' && g.attack==='pound' && p.energy>=2 && !g.jump && !g.space && g.phase==='normal';
    if(this.poundRangeRing.visible){this.poundRangeRing.position.set(p.x,.055,p.z);this.poundRangeRing.scale.setScalar(g.attackRange());}
    this.moveMarker.visible=Boolean(g.destination)&&!g.chasingMouse;
    if(this.moveMarker.visible){this.moveMarker.position.set(g.destination.x,.06,g.destination.z);this.moveMarker.rotation.y=t*.25;}
    if(this.lava)this.lava.material.emissiveIntensity=2.2+Math.sin(t*2)*.35;
    if(this.embers)for(let i=0;i<this.embers.length;i++){const e=this.embers[i];if(!e.parent.visible)continue;e.position.y+=visualDt*(.7+i%3*.2);if(e.position.y>10)e.position.y=0;}
    if(this.checkpointLine)this.checkpointLine.material.emissiveIntensity=g.checkpointReached?1.5:.4;
    if(playing)for(let i=this.effects.length-1;i>=0;i--){
      const e=this.effects[i];e.time+=dt;const a=Math.min(1,e.time/e.duration);
      if(e.type==='ring'){e.mesh.scale.setScalar(.2+a*e.size);e.mesh.material.opacity=(1-a)*.8;}
      else {e.mesh.position.set(e.from.x+(e.to.x-e.from.x)*a,1+Math.sin(a*Math.PI)*.6,e.from.z+(e.to.z-e.from.z)*a);}
      if(a>=1){this.scene.remove(e.mesh);this.disposeObject(e.mesh);this.effects.splice(i,1);}
    }
    this.updateCamera(dt);
    this.sun.position.set(p.x-16,26,p.z-12);this.sun.target.position.set(p.x,0,p.z);
    this.renderer.render(this.scene,this.camera);
  }
  disposeObject(obj) {
    const materials=new Set(),geometries=new Set();obj.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());
  }
  updateSnake(dt) {
    const g=this.game,p=g.player,t=g.clock;
    const last=this.trail[0];
    if(Math.hypot(last.x-p.x,last.z-p.z)>.12){this.trail.unshift({x:p.x,z:p.z});if(this.trail.length>150)this.trail.pop();}
    const coil=p.coil,wrap=g.squeeze?1:coil;
    let traveled=0,index=0;
    for(let i=0;i<this.segments.length;i++){
      const m=this.segments[i],needed=i*.22;
      while(index<this.trail.length-1&&traveled<needed){traveled+=Math.hypot(this.trail[index+1].x-this.trail[index].x,this.trail[index+1].z-this.trail[index].z);index++;}
      const point=this.trail[index],prev=this.trail[Math.max(0,index-1)];
      const wave=Math.sin(t*6-i*.5)*(g.path.length?.1:.025)*(1-coil);
      const angle=i*.48+t*.04,rad=(g.target?.kind==='boss'?1.25:.8)+i*.012;
      const cx=p.x+Math.sin(angle)*rad,cz=p.z+Math.cos(angle)*rad;
      m.position.set(point.x*(1-wrap)+cx*wrap+wave,.26+p.y+wrap*(.05+i*.032),point.z*(1-wrap)+cz*wrap);
      m.rotation.y=wrap?angle+Math.PI/2:Math.atan2(prev.x-point.x,prev.z-point.z);
      if(g.jump)m.rotation.x=Math.sin(g.jump.elapsed/g.jump.duration*Math.PI)*.3;
      else m.rotation.x=0;
    }
    this.biteTimer=Math.max(0,this.biteTimer-dt);
    const lunge=this.biteTimer>0?Math.sin(this.biteTimer/.35*Math.PI)*.5:0;
    this.head.position.set(p.x+Math.sin(p.heading)*lunge,.75+p.y+coil*.55,p.z+Math.cos(p.heading)*lunge);
    this.head.rotation.y=p.heading;this.head.rotation.x=-lunge*.5;
    this.jaw.rotation.x=this.biteTimer>0?.35:0;
    this.tongue.visible=Math.sin(t*2.1)>.85;
    this.snake.visible=!(p.invulnerable>0 && Math.floor(t*13)%2===0);
  }
  updateEntities(dt) {
    const g=this.game,t=g.clock;
    for(const e of [...g.enemies,...g.mice]){
      const root=this.entityMeshes.get(e.id);if(!root)continue;
      root.visible=!e.eaten && (g.bossArena || Math.abs(e.z-g.player.z)<65);
      if(!root.visible)continue;
      root.position.set(e.x,0,e.z);root.rotation.y=e.heading;
      const data=root.userData;
      if(e.kind==='mouse'){data.body.position.y=.4+Math.sin(t*15+e.x)*.025;continue;}
      const down=e.hp<=0||e.knock>0;
      const lerp=1-Math.exp(-dt*10);
      data.body.rotation.z=THREE.MathUtils.lerp(data.body.rotation.z,down?Math.PI/2:0,lerp);
      data.body.position.y=THREE.MathUtils.lerp(data.body.position.y,down?(e.kind==='boss'?.6:.3):0,lerp);
      data.warning.visible=e.state==='grab'||e.state==='windup';
      if(data.warning.visible)data.warning.material.opacity=.2+Math.sin(t*15)*.15;
      if(e.kind==='human'){
        const walking=e.state==='walking',grab=e.state==='grab';
        for(let i=0;i<2;i++){
          data.legs[i].rotation.x=walking?Math.sin(t*6+i*Math.PI)*.45:0;
          data.arms[i].rotation.x=grab?-1.3:walking?Math.sin(t*6+i*Math.PI)*-.3:e.blind>0?-1:0;
        }
        data.eyes.visible=e.hp<=0;
        data.head.rotation.z=e.blind>0?Math.sin(t*12)*.2:0;
      }else{
        let swing=0;
        if(e.state==='windup')swing=-(1-e.timer/1.2)*1.4;
        if(e.state==='swing')swing=-1.4+(1-e.timer/.42)*3.8;
        if(e.state==='recover')swing=2.4*e.timer/1.7;
        data.clubPivot.rotation.y=swing;data.clubPivot.rotation.z=e.state==='windup'?-.3:0;
        if(!down)data.body.position.y=Math.sin(t*3)*.035;
      }
    }
  }
  updateCamera(dt) {
    const g=this.game,p=g.player;let position,look;
    if(g.mode==='menu') {
      position=new V(p.x+12,13,p.z+9);look=new V(p.x,.5,p.z-4);
    }else if(this.follow){
      const back=new V(-Math.sin(p.heading),0,-Math.cos(p.heading));
      position=new V(p.x+back.x*9,6+Math.min(p.y,12),p.z+back.z*9);
      look=new V(p.x-back.x*7,1+Math.min(p.y,12)*.6,p.z-back.z*7);
    }else{
      // Bias toward the travel direction so the goal and approaching collectors remain visible.
      const offset=-5;
      position=new V(p.x+1,29+Math.min(p.y,18),p.z+24);
      look=new V(p.x,0,p.z+offset);
    }
    if(g.phase==='eruption'){position.y+=g.phaseTimer*3;look.y=p.y;}
    const blend=1-Math.exp(-dt*4.5);
    this.camera.position.lerp(position,blend);
    this.cameraLook ||= look.clone();this.cameraLook.lerp(look,blend);
    this.camera.lookAt(this.cameraLook);
    if(this.shake>0){this.shake-=dt;this.camera.position.x+=(Math.random()-.5)*this.shake;this.camera.position.y+=(Math.random()-.5)*this.shake;}
    this.camera.updateMatrixWorld();
  }
  destroy() {window.removeEventListener('resize',this.resize);this.disposeWorld();this.scaleTexture.dispose();this.renderer.dispose();}
}
