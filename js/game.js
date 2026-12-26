// The game itself: Arwa's house, pets, mini-games and driving. Ported from original.html onto the new renderer.
import { THREE } from './materials.js';
import { scene, camera, renderer, gfx, vLight, resize, FX } from './gfx.js';
import { heroCar, person } from './assets.js';
import { buildCity, RXs, RZs, LIM, groundY, SEED } from './city.js';
import { addWater, splash } from './water.js';

const NAME="Arwa";
const R=Math.random,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pick=a=>a[Math.floor(R()*a.length)];
document.getElementById('stage').appendChild(renderer.domElement);
/* ---------- procedural texture mapping ---------- */
function tex(w,h,draw,rx,ry,srgb){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);t.anisotropy=8;if(srgb!==false)t.colorSpace=THREE.SRGBColorSpace;return t}
const speck=(g,w,h,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${R()<.5?0:255},${R()<.5?0:255},${R()<.5?0:255},${a})`;g.fillRect(R()*w,R()*h,1+R()*2,1+R()*2)}};
function wood(base,rx,ry){const T=tex(512,512,(g,w,h)=>{const n=8;for(let i=0;i<n;i++){const l=base+(R()-.5)*12;g.fillStyle=`hsl(28,${38+R()*10}%,${l}%)`;g.fillRect(0,i*h/n,w,h/n);
 for(let k=0;k<40;k++){g.strokeStyle=`rgba(60,30,10,${.05+R()*.1})`;g.beginPath();const y=i*h/n+R()*h/n;g.moveTo(0,y);for(let x=0;x<=w;x+=32)g.lineTo(x,y+Math.sin(x*.03+k)*1.8);g.stroke()}
 g.fillStyle='rgba(30,15,5,.55)';g.fillRect(0,i*h/n,w,2)}for(let i=0;i<3;i++){g.fillRect(R()*w,0,2,h)}},rx,ry);return T}
const tileT=(rx,ry)=>tex(256,256,(g,w,h)=>{g.fillStyle='#8e949c';g.fillRect(0,0,w,h);for(let i=0;i<2;i++)for(let j=0;j<2;j++){g.fillStyle=`hsl(215,8%,${80+R()*6}%)`;g.fillRect(i*128+3,j*128+3,122,122)}speck(g,w,h,400,.04)},rx,ry);
const fabC={};function fabric(c){if(fabC[c])return fabC[c];const col=new THREE.Color(c).getStyle();
 return fabC[c]=tex(128,128,(g,w,h)=>{g.fillStyle=col;g.fillRect(0,0,w,h);for(let i=0;i<w;i+=3){g.fillStyle='rgba(0,0,0,.09)';g.fillRect(i,0,1,h);g.fillStyle='rgba(255,255,255,.06)';g.fillRect(0,i,w,1)}speck(g,w,h,300,.05)},2,2)}
const carpetT=(c,rx,ry)=>tex(256,256,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);speck(g,w,h,2500,.07)},rx,ry);
const paperT=tex(256,256,(g,w,h)=>{g.fillStyle='#e8e2f0';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=32){g.fillStyle='rgba(120,100,160,.12)';g.fillRect(x,0,14,h)}speck(g,w,h,500,.03)},5,1);
const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.7},o||{}));
const FAB=c=>M(0xffffff,{map:fabric(c),roughness:.95});
const WOOD=(b,rx,ry,o)=>{const t=wood(b,rx,ry);return M(0xffffff,Object.assign({map:t,bumpMap:t,bumpScale:.8,roughness:.55},o||{}))};

/* ---------- sculpted geometry ---------- */
function rgeo(w,h,d,r){r=Math.min(r,w/2,h/2,d/2);const g=new THREE.BoxGeometry(w,h,d,8,8,8),p=g.attributes.position,hx=w/2-r,hy=h/2-r,hz=d/2-r;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ix=clamp(x,-hx,hx),iy=clamp(y,-hy,hy),iz=clamp(z,-hz,hz),dx=x-ix,dy=y-iy,dz=z-iz,l=Math.hypot(dx,dy,dz)||1;p.setXYZ(i,ix+dx/l*r,iy+dy/l*r,iz+dz/l*r)}
 g.computeVertexNormals();return g}
const colliders=[];
function box(cx,cz,w,d,h,c,o){o=o||{};const y=o.y||0;const m=new THREE.Mesh(o.r?rgeo(w,h,d,o.r):new THREE.BoxGeometry(w,h,d),o.mat||M(c,o.m));
 m.position.set(cx,y+h/2,cz);m.castShadow=true;m.receiveShadow=true;scene.add(m);
 if(o.solid!==false&&!o.y)colliders.push({x1:cx-w/2-.25,x2:cx+w/2+.25,z1:cz-d/2-.25,z2:cz+d/2+.25});return m}
function lathe(pts,x,y,z,mat){const m=new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),24),mat);m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m}
function ball(x,y,z,r,c,o){const m=new THREE.Mesh(new THREE.SphereGeometry(r,18,14),M(c,o));m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m}
function plane(cx,cz,w,d,mat,y){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat);m.rotation.x=-Math.PI/2;m.position.set(cx,y,cz);m.receiveShadow=true;scene.add(m);return m}
const wallMat=M(0xffffff,{map:paperT,roughness:.9});
function wall(x1,z1,x2,z2,h){return box((x1+x2)/2,(z1+z2)/2,Math.abs(x2-x1)||.2,Math.abs(z2-z1)||.2,h||2.6,0,{mat:wallMat})}
function leafPlant(x,z,pot,s){lathe([[.001,0],[.28,0],[.34,.5],[.38,.55],[.3,.55],[.001,.52]],x,0,z,M(pot,{roughness:.6}));const g=new THREE.Group();
 for(let i=0;i<22;i++){const l=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),M(new THREE.Color().setHSL(.3+R()*.06,.6,.25+R()*.12),{roughness:.6}));l.scale.set(.35,.08,1);
  const a=i*2.4,t=.3+R()*.9;l.position.set(Math.cos(a)*.18*t*2,.6+t*.7,Math.sin(a)*.18*t*2);l.rotation.set(-.6-R()*.5,-a,0);l.castShadow=true;g.add(l)}
 g.position.set(x,0,z);g.scale.setScalar(s||1);scene.add(g);colliders.push({x1:x-.55,x2:x+.55,z1:z-.55,z2:z+.55});return g}

/* ---------- house ---------- */
plane(0,0,20,14,WOOD(52,6,4,{roughness:.4}),0);
plane(-6.5,-3.5,7,7,M(0xffffff,{map:carpetT('#e8c3d6',6,6),roughness:1}),.01);
plane(6.5,-3.5,7,7,M(0xffffff,{map:tileT(7,7),roughness:.25}),.01);
wall(-10,-7,10,-7,3);wall(-10,-7,-10,.2,3);wall(-10,2.2,-10,7,3);wall(10,-7,10,-2.4,3);wall(10,-.4,10,7,3);

wall(-3,-7,-3,-4.5);wall(-3,-2.5,-3,0);wall(-10,0,-3,0);wall(3,-7,3,-4.5);wall(3,-2.5,3,0);
for(const x of[-3,3])box(x,-3.5,.2,2,.5,0,{y:2.1,solid:false,mat:WOOD(35,1,1)});
const cv=document.createElement('canvas');cv.width=512;cv.height=128;const gg=cv.getContext('2d');
gg.fillStyle='#f9a8d4';gg.fillRect(0,0,512,128);gg.strokeStyle='#fff';gg.lineWidth=6;gg.strokeRect(6,6,500,116);gg.fillStyle='#4c1d95';gg.font='bold 54px system-ui';gg.textAlign='center';gg.textBaseline='middle';gg.fillText(NAME+'’s room ✨',256,66);
const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.45),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv)}));sign.position.set(-2.88,2.35,-3.5);sign.rotation.y=Math.PI/2;scene.add(sign);
const winMat=M(0x9ad1ff,{emissive:0x7ab8ff,emissiveIntensity:.6});
const win=new THREE.Mesh(new THREE.PlaneGeometry(3,1.5),winMat);win.position.set(0,1.7,-6.88);scene.add(win);
box(0,-6.85,3.3,.1,.12,0xffffff,{y:2.5,solid:false});box(0,-6.85,3.3,.1,.12,0xffffff,{y:.9,solid:false});
const curt=[-1,1].map(s=>{const c=box(s*1.9,-6.7,.9,.2,2.4,0xc4b5fd,{solid:false,mat:FAB(0xc4b5fd),r:.1});c.userData.x=s*1.9;return c});

/* bedroom */
box(-8.3,-5.3,2.3,3.1,.3,0,{mat:WOOD(30,1,1),r:.05});
const matt=box(-8.3,-5.3,2.2,3,.35,0xfbcfe8,{y:.3,mat:FAB(0xf9a8d4),r:.15,solid:false});
box(-8.3,-4.7,2.25,1.9,.12,0xa78bfa,{y:.6,solid:false,mat:FAB(0x8b5cf6),r:.05});
box(-8.3,-6.85,2.4,.2,1.4,0,{mat:FAB(0x7c3aed),r:.08});
box(-8.8,-6.2,.8,.5,.2,0xffffff,{y:.62,solid:false,mat:FAB(0xffffff),r:.09});box(-7.8,-6.2,.8,.5,.2,0xffffff,{y:.62,solid:false,mat:FAB(0xfde68a),r:.09});
box(-6.5,-6.5,.6,.6,.5,0,{mat:WOOD(40,1,1),r:.03});
const shadeM=M(0xfff1c9,{emissive:0xffd98a,emissiveIntensity:.9,side:THREE.DoubleSide,roughness:.9});
const lampBulb=lathe([[.12,0],[.22,.3],[.2,.3],[.1,.02]],-6.5,.5,-6.5,shadeM);
const lampLight=vLight(0xffd9a0,1,9);lampLight.position.set(-6.5,1.1,-6.3);
box(-4.5,-6.5,2,.8,2.4,0,{mat:WOOD(70,1,1),r:.03});box(-4.5,-6.08,.04,.02,2.1,0xcbb8f0,{y:.15,solid:false});
box(-9.2,-1.8,.9,2,.8,0,{mat:WOOD(65,1,1)});
box(-9.2,-1.8,.5,.6,.04,0x9ca3af,{y:.8,solid:false,m:{metalness:.7,roughness:.3}});
const lapScr=box(-9.45,-1.8,.04,.55,.38,0x1e1b4b,{y:.84,solid:false,m:{emissive:0x6366f1,emissiveIntensity:.5}});
box(-8.3,-1.8,.55,.55,.5,0,{mat:FAB(0xf472b6),r:.12});
box(-6,-.55,1.5,.5,.8,0,{mat:WOOD(75,1,1)});box(-6,-.3,1.1,.05,1.1,0xdbeafe,{y:.8,solid:false,m:{metalness:.9,roughness:.05}});
lathe([[.001,0],[.1,0],[.07,.15],[.05,.3],[.09,.4],[.001,.4]],-6.5,.8,-.55,M(0xbfdbfe,{roughness:.1,metalness:.3}));
box(-6.5,-3.5,3.4,2.6,.03,0,{y:.02,solid:false,mat:M(0xffffff,{map:carpetT('#c4b5fd',3,3),roughness:1})});
const easel=box(-3.9,-.7,.3,.3,.1,0,{solid:false,mat:WOOD(50,1,1)});
for(let i=0;i<14;i++)ball(-9.5+i*.45,2.35+Math.sin(i)*.12,-6.85,.06,0xfde68a,{emissive:0xfde68a,emissiveIntensity:1.4});

/* kitchen */
box(6.5,-6.6,6.2,.7,.9,0xf8fafc,{r:.02});box(6.5,-6.6,6.2,.72,.06,0,{y:.9,solid:false,mat:M(0x2b2f3a,{roughness:.15,metalness:.2})});
box(6.5,-2,3,1,.95,0,{mat:WOOD(40,2,1)});box(6.5,-2,3.2,1.2,.06,0xf8fafc,{y:.95,solid:false,m:{roughness:.15}});
box(9.3,-6.5,1,.9,2.1,0xcbd5e1,{r:.05,m:{metalness:.6,roughness:.3}});
box(4.3,-3.2,.5,.5,.5,0,{mat:FAB(0xef4444),r:.1});box(5.2,-3.2,.5,.5,.5,0,{mat:FAB(0xef4444),r:.1});
lathe([[.001,0],[.2,.02],[.3,.2],[.32,.22],[.001,.2]],6.5,1.01,-2,M(0xf1f5f9,{roughness:.2}));
for(const[x,c]of[[6.4,0xef4444],[6.55,0xf59e0b],[6.7,0x84cc16]])ball(x,1.2,-2,.07,c,{roughness:.4});
const kLight=vLight(0xfff1dc,.6,10);kLight.position.set(6.5,2.6,-3);

/* living room */
box(-7.7,3.5,1.1,1.6,.4,0,{mat:WOOD(45,1,1),r:.04});plane(-7.5,3.5,4.4,4.4,M(0xffffff,{map:carpetT('#e9d5ff',4,4),roughness:1}),.015);
box(-5.8,3.5,1.1,3,.5,0,{mat:FAB(0x6366f1),r:.15});box(-5.15,3.5,.4,3,1.1,0,{mat:FAB(0x6366f1),r:.15});
box(-5.8,2.05,1.1,.35,.8,0,{mat:FAB(0x4f46e5),r:.15});box(-5.8,4.95,1.1,.35,.8,0,{mat:FAB(0x4f46e5),r:.15});
box(-5.6,2.9,.5,.5,.45,0,{y:.5,solid:false,mat:FAB(0xfbbf24),r:.2});box(-5.6,4.1,.5,.5,.45,0,{y:.5,solid:false,mat:FAB(0xf472b6),r:.2});
box(-9.5,3.5,.5,2.4,.5,0,{mat:WOOD(30,1,1)});
const tv=box(-9.72,3.5,.1,2,1.1,0x000000,{y:.9,solid:false,m:{emissive:0x000000,roughness:.1}});
box(9.6,3,.4,3,2.3,0,{mat:WOOD(35,1,2)});
for(let i=0;i<10;i++)box(9.35,1.8+i*.28,.2,.2+R()*.1,.22,new THREE.Color().setHSL(R(),.5,.45),{y:0,solid:false});
const tab=box(5,4.6,2.6,1.4,.8,0,{mat:WOOD(55,2,1),r:.04});
[[3.4,4.6],[6.6,4.6],[5,3.4]].forEach(p=>box(p[0],p[1],.5,.5,.5,0,{solid:false,mat:FAB(0x6366f1),r:.1}));
lathe([[.001,0],[.12,0],[.18,.2],[.1,.4],[.07,.55],[.12,.62],[.001,.6]],5,.8,4.6,M(0x38bdf8,{roughness:.1,metalness:.2}));
leafPlant(-9.2,6.2,0xb45309,1.3);const plant2=leafPlant(9.2,-3.4,0xe5e7eb,.9);
box(1.5,0,.6,.6,.7,0x1f2937,{r:.05});
/* piano */
box(7.6,6,2,1.3,.85,0x0f0f14,{r:.05,m:{roughness:.15,metalness:.1}});
const keysT=tex(256,64,(g,w,h)=>{g.fillStyle='#fafafa';g.fillRect(0,0,w,h);for(let i=0;i<16;i++){g.fillStyle='#999';g.fillRect(i*16,0,1,h);if(i%7!=2&&i%7!=6&&i%7!=0){g.fillStyle='#111';g.fillRect(i*16-4,0,8,36)}}});
box(7.6,5.25,1.8,.3,.04,0,{y:.86,solid:false,mat:M(0xffffff,{map:keysT,roughness:.3})});
/* aquarium */
box(-1.5,6.2,1.8,.8,.7,0,{mat:WOOD(30,1,1)});
box(-1.5,6.2,1.7,.7,.7,0x7dd3fc,{y:.7,solid:false,m:{transparent:true,opacity:.3,roughness:.05}});
box(-1.5,6.2,1.7,.7,.12,0xe7d3a0,{y:.7,solid:false});
const fish=[0xfb923c,0x38bdf8,0xfacc15].map(c=>{const f=new THREE.Group();const b=new THREE.Mesh(new THREE.SphereGeometry(.08,10,8),M(c));b.scale.set(1.6,1,.6);f.add(b);const t=new THREE.Mesh(new THREE.ConeGeometry(.06,.12,3),M(c));t.rotation.z=Math.PI/2;t.position.x=-.16;f.add(t);scene.add(f);return f});

/* ---------- Minecraft-style pets ---------- */
function fur(g,w,h,c1){speck(g,w,h,w*h/12,.08)}
function faceT(base,nose,eye){return tex(64,64,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);fur(g,w,h);g.fillStyle='#fff';g.fillRect(12,20,12,12);g.fillRect(40,20,12,12);g.fillStyle=eye||'#1b1b1b';g.fillRect(16,22,8,10);g.fillRect(40,22,8,10);g.fillStyle=nose;g.fillRect(26,38,12,8)})}
function furT(base,spots){return tex(64,64,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);fur(g,w,h);if(spots){g.fillStyle=spots;for(let i=0;i<6;i++)g.fillRect(R()*54,R()*54,6+R()*8,6+R()*8)}})}
const pets=[];
function mkPet(o){const g=new THREE.Group(),fm=M(0xffffff,{map:furT(o.col,o.spots),roughness:1}),fm2=M(o.col2,{roughness:1}),fa=M(0xffffff,{map:faceT(o.col,o.nose||'#222',o.eye),roughness:1});
 const [L,H,W]=o.body,lh=o.legH,s=o.head;
 const body=new THREE.Mesh(new THREE.BoxGeometry(L,H,W),fm);body.position.y=lh+H/2;g.add(body);
 const head=new THREE.Mesh(new THREE.BoxGeometry(s,s,s*.95),[fa,fm,fm,fm,fm,fm]);head.position.set(L/2+s*.35,lh+H+s*.15,0);g.add(head);
 if(o.snout){const sn=new THREE.Mesh(new THREE.BoxGeometry(s*.4,s*.3,s*.5),fm2);sn.position.set(s*.55,-s*.2,0);head.add(sn)}
 for(const z of[-1,1]){const e=new THREE.Mesh(new THREE.BoxGeometry(o.ear[0],o.ear[1],.05),fm2);e.position.set(-s*.1,s/2+o.ear[1]/2-.02,z*s*.3);if(o.floppy){e.position.y=s*.2;e.position.z=z*(s*.5);e.rotation.x=z*.3}head.add(e)}
 const tail=new THREE.Mesh(new THREE.BoxGeometry(o.tail[0],o.tail[1],o.tail[2]),fm2);tail.position.set(-L/2-o.tail[0]/2,lh+H*.8,0);g.add(tail);
 const legs=[];for(const[x,z]of[[L/2-.08,W/2-.06],[L/2-.08,-W/2+.06],[-L/2+.08,W/2-.06],[-L/2+.08,-W/2+.06]]){const p=new THREE.Group();p.position.set(x,lh,z);const l=new THREE.Mesh(new THREE.BoxGeometry(.1,lh,.1),fm2);l.position.y=-lh/2;p.add(l);g.add(p);legs.push(p)}
 g.traverse(m=>{if(m.isMesh){m.castShadow=true}});g.position.set(o.x,0,o.z);scene.add(g);
 const p=Object.assign({},o,{g,legs,tail,head,tx:o.x,tz:o.z,wait:R()*3,t:R()*9});pets.push(p);return p}
const dog=mkPet({name:'Goldie',emoji:'🐶',x:-1,z:3,body:[.75,.38,.34],legH:.3,head:.34,snout:1,ear:[.1,.16],floppy:1,tail:[.25,.1,.1],col:'#d9a441',col2:'#a8721e',spots:'#c18b2f',speed:1.5,msgs:['Goldie wags her tail and licks your hand','Goldie rolls over for belly rubs','Goldie does a happy spin'],feed:'Goldie gobbles up a dog biscuit',play:'you throw a ball and Goldie fetches it'});
const cat=mkPet({name:'Luna',emoji:'🐱',x:2.2,z:5,body:[.55,.28,.26],legH:.22,head:.28,ear:[.08,.1],tail:[.4,.07,.07],col:'#8f98a8',col2:'#5f6877',spots:'#6d7686',nose:'#f9a8d4',eye:'#16a34a',speed:1.1,msgs:['Luna purrs and rubs against your ankle','Luna blinks slowly at you','Luna kneads the carpet'],feed:'Luna enjoys a little bowl of tuna',play:'Luna pounces on a toy mouse'});
const bunny=mkPet({name:'Hop',emoji:'🐰',x:5,z:1.8,body:[.4,.26,.24],legH:.14,head:.22,ear:[.06,.38],tail:[.1,.1,.1],col:'#f5f0e8',col2:'#e5ddd0',nose:'#f9a8d4',eye:'#b91c1c',speed:2,msgs:['Hop wiggles her nose','Hop does a tiny binky jump','Hop thumps her foot'],feed:'Hop nibbles a fresh carrot',play:'Hop zooms around in circles'});
const shell=mkPet({name:'Shelly',emoji:'🐢',x:0,z:-3,body:[.5,.2,.4],legH:.08,head:.16,ear:[.001,.001],tail:[.08,.05,.05],col:'#4d7c3a',col2:'#6b9a4e',spots:'#385c2a',eye:'#111',speed:.35,msgs:['Shelly slowly pokes her head out','Shelly munches a lettuce leaf slowly'],feed:'Shelly slowly chews a lettuce leaf',play:'Shelly takes a very slow victory lap'});
const hamster=mkPet({name:'Nugget',emoji:'🐹',x:-6,z:-1.7,body:[.26,.18,.18],legH:.06,head:.15,ear:[.04,.05],tail:[.03,.03,.03],col:'#e8b878',col2:'#fff3dc',spots:'#c58f4e',eye:'#111',speed:1.2,msgs:['Nugget stuffs his cheeks with seeds','Nugget runs on his wheel'],feed:'Nugget hoards a sunflower seed',play:'Nugget zips through a tiny tunnel'});
/* parrot on perch */
const parrot=new THREE.Group();{const pm=c=>M(c,{roughness:.6});const b=new THREE.Mesh(new THREE.BoxGeometry(.18,.4,.16),pm(0xdc2626));b.position.y=.4;parrot.add(b);
 const h=new THREE.Mesh(new THREE.BoxGeometry(.17,.17,.17),pm(0xdc2626));h.position.set(.02,.7,0);parrot.add(h);const bk=new THREE.Mesh(new THREE.BoxGeometry(.1,.08,.08),pm(0xfbbf24));bk.position.set(.12,.7,0);parrot.add(bk);
 for(const z of[-1,1]){const w=new THREE.Mesh(new THREE.BoxGeometry(.1,.3,.04),pm(0x2563eb));w.position.set(-.04,.4,z*.1);parrot.add(w)}const tl=new THREE.Mesh(new THREE.BoxGeometry(.07,.35,.04),pm(0x16a34a));tl.position.set(-.1,.1,0);parrot.add(tl);
 parrot.traverse(m=>{if(m.isMesh)m.castShadow=true})}
parrot.position.set(3.4,.95,3.2);scene.add(parrot);box(3.4,3.2,.1,.1,.95,0,{mat:WOOD(30,1,1)});box(3.4,3.2,.6,.6,.05,0,{mat:WOOD(30,1,1)});box(3.4,3.2,.5,.08,.06,0,{y:.9,solid:false,mat:WOOD(30,1,1)});

/* ---------- player ---------- */
const dressM=M(0xa78bfa,{roughness:.8}),hairM=M(0x3b2314,{roughness:.6}),skinM=M(0xf0c3a0,{roughness:.65});
const me=new THREE.Group();
const dress=new THREE.Mesh(new THREE.CylinderGeometry(.2,.4,.75,18),dressM);dress.position.y=.7;me.add(dress);
const head=new THREE.Mesh(new THREE.SphereGeometry(.22,20,16),skinM);head.position.y=1.28;me.add(head);
const hair=new THREE.Mesh(new THREE.SphereGeometry(.25,18,14),hairM);hair.position.set(0,1.33,-.04);me.add(hair);
const pony=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),hairM);pony.position.set(0,1.12,-.28);pony.scale.set(.8,1.7,.8);me.add(pony);
for(const x of[-.08,.08]){const e=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),M(0x111111));e.position.set(x,1.3,.2);me.add(e)}
const legG=new THREE.CylinderGeometry(.06,.06,.4,8),armG=new THREE.CylinderGeometry(.05,.05,.45,8);
const legL=new THREE.Mesh(legG,skinM),legR=new THREE.Mesh(legG,skinM),armL=new THREE.Mesh(armG,skinM),armR=new THREE.Mesh(armG,skinM);
legL.position.set(-.11,.2,0);legR.position.set(.11,.2,0);armL.position.set(-.28,.78,0);armR.position.set(.28,.78,0);
me.add(legL,legR,armL,armR);me.traverse(o=>{if(o.isMesh)o.castShadow=true});
const P={x:0,z:2};scene.add(me);

/* ---------- audio ---------- */
let ac=null,musicOn=false,musicT=null;
function ctx(){if(!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}return ac}
function beep(f,len,v,type){const a=ctx();if(!a)return;const o=a.createOscillator(),gn=a.createGain();o.type=type||'sine';o.frequency.value=f;gn.gain.setValueAtTime(v||.08,a.currentTime);gn.gain.exponentialRampToValueAtTime(.001,a.currentTime+len);o.connect(gn);gn.connect(a.destination);o.start();o.stop(a.currentTime+len)}
const sc5=[262,294,330,392,440,523,587,659];
function toggleMusic(){musicOn=!musicOn;clearInterval(musicT);if(musicOn){let i=0;musicT=setInterval(()=>{beep(sc5[(i*3+Math.floor(R()*3))%8],.5,.05,'triangle');i++},380)}}

/* ---------- things to do ---------- */
let night=false,lampOn=true,tvOn=false,tvCh=0,outfit=0,hairI=0,water=0,dancing=0,curOpen=true,paint=0;
const outfits=[0xa78bfa,0xf472b6,0x38bdf8,0xfacc15,0x34d399,0xfb7185],hairs=[0x3b2314,0x111111,0xb45309,0xf59e0b,0xec4899,0x6366f1];
const txt=document.getElementById('txt'),say=s=>{txt.textContent=s};
function setNight(n){night=n;gfx.setNight(n);winMat.emissive.setHex(n?0x1e1b4b:0x7ab8ff);winMat.color.setHex(n?0x1e1b4b:0x9ad1ff)}
function setLamp(o){lampOn=o;lampLight.intensity=o?1:0;shadeM.emissiveIntensity=o?.9:0}
const items=[
 {x:-8.3,z:-5.3,r:2.3,label:()=>night?'🌅 wake up':'😴 sleep',fn(){setNight(!night);beep(night?200:500,.4);say(night?'you snuggle into the blankets. goodnight':'good morning, time to start the day')}},
 {x:-6.5,z:-6.2,r:1.4,label:()=>lampOn?'💡 lamp off':'💡 lamp on',fn(){setLamp(!lampOn);beep(700,.1);say(lampOn?'the cozy lamp glows warm':'lamp is off')}},
 {x:-4.5,z:-6,r:1.8,label:()=>'👗 change outfit',fn(){outfit=(outfit+1)%outfits.length;dressM.color.setHex(outfits[outfit]);beep(800,.15);say(pick(['that looks amazing on you','new outfit unlocked','so stylish']))}},
 {x:-6,z:-1,r:1.6,label:()=>'🪞 change hair',fn(){hairI=(hairI+1)%hairs.length;hairM.color.setHex(hairs[hairI]);beep(900,.15);say(pick(['you look gorgeous','new hair, who is this','the mirror says: perfect']))}},
 {x:-9,z:-1.8,r:1.7,label:()=>'💻 play Star Catcher',fn(){openGame('stars')},label2:()=>musicOn?'🎵 stop music':'🎵 play lo-fi',fn2(){toggleMusic();say(musicOn?'lo-fi vibes are on':'music stopped')}},
 {x:-3.9,z:-.7,r:1.5,label:()=>'🎨 paint a picture',fn(){paint++;beep(500+paint*40,.2);say(pick(['you painted a sunset over the sea','a very abstract masterpiece','a portrait of Goldie, nearly perfect','mountains and a river, so peaceful']))}},
 {x:-8.4,z:3.5,r:2.2,label:()=>tvOn?'📺 turn tv off':'📺 watch tv',fn(){tvOn=!tvOn;beep(300,.1);say(tvOn?'you flip on the tv':'tv is off');if(!tvOn)tv.material.emissive.setHex(0)},
  label2:()=>'🎮 change channel / game',fn2(){if(!tvOn){tvOn=true}tvCh=(tvCh+1)%4;beep(400+tvCh*100,.15);say(['cartoons','cooking show','video game mode: you score a new high score','nature documentary'][tvCh])}},
 {x:-5.8,z:3.5,r:1.9,label:()=>'🛋️ sit on sofa',fn(){say(pick(['you sink into the sofa. so comfy','sofa time. do not disturb']))}},
 {x:9.3,z:-5.6,r:1.7,label:()=>'🧊 open fridge',fn(){beep(250,.2);say(pick(['you found a slice of cake','iced tea','a bowl of strawberries','leftover pizza']))}},
 {x:6.5,z:-5.7,r:1.8,label:()=>'🍳 cook something',fn(){beep(350,.3,.05,'sawtooth');say(pick(['pancakes, smells so good','a perfect omelette','hot chocolate is ready']))}},
 {x:5,z:4.6,r:2,label:()=>'🍪 have a snack',fn(){say(pick(['crunch crunch','a fruit plate, very healthy']))}},
 {x:-9.2,z:6.2,r:1.6,label:()=>'🪴 water the plant',fn(){water++;beep(600,.2);say(water>=8?'the plant is thriving':'splish splash, it perked up')}},
 {x:9.2,z:-3.4,r:1.5,label:()=>'🌿 smell the leaves',fn(){say('smells fresh and green')}},
 {x:9.3,z:3,r:1.8,label:()=>'📚 read a book',fn(){say(pick(['you read a few cozy pages','this one is a real page turner']))}},
 {x:7.6,z:5.6,r:1.9,label:()=>'🎹 play piano',fn(){[0,2,4,7,4,2].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.5,.1,'triangle'),i*160));say('you play a lovely little melody')},
  label2:()=>'🎶 play a song',fn2(){[0,0,4,4,5,5,4,3,3,2,2,1,1,0].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.4,.1,'triangle'),i*280));say('Twinkle twinkle, played like a pro')}},
 {x:-1.5,z:6,r:1.6,label:()=>'🐠 watch the fish',fn(){say(pick(['the fish glide calmly','a little fish says hi','bubbles bubbles']))},label2:()=>'🍤 feed the fish',fn2(){beep(900,.1);say('the fish swarm up for their food')}},
 {x:3.4,z:3.2,r:1.5,label:()=>'🦜 talk to Kiwi',fn(){beep(1200,.12,.06,'square');say(pick(['Kiwi squawks: hello Arwa','Kiwi says: pretty bird','Kiwi whistles a tune']))},label2:()=>'🌰 feed Kiwi',fn2(){say('Kiwi cracks a sunflower seed')}},
 {x:1.5,z:0,r:1.6,label:()=>musicOn?'🔊 stop music':'🔊 play music',fn(){toggleMusic();say(musicOn?'music is on':'music stopped')}},
 {x:0,z:-6,r:1.8,label:()=>curOpen?'🪟 close curtains':'🪟 open curtains',fn(){curOpen=!curOpen;curt.forEach(c=>{c.scale.x=curOpen?1:2.6;c.position.x=c.userData.x*(curOpen?1:.45)});say(curOpen?'sunlight pours in':'curtains closed')}},
 {x:0,z:3.4,r:1.5,label:()=>'🧘 do yoga',fn(){me.rotation.y=0;dancing=0;beep(300,.8,.04);say(pick(['you stretch and breathe deeply','warrior pose, feeling strong']))}}
];
/* ===== NEW: bigger house, holding things, mini-games ===== */
const anim=[],gameEl=document.getElementById('game'),gc=document.getElementById('gc'),gbody=document.getElementById('gbody'),gtitle=document.getElementById('gtitle'),gscore=document.getElementById('gscore');
let gameOpen=false,gKeyHook=null,gloop=0,hi=0,held=null,discoOn=false;
const W2=M(0xffffff,{roughness:.2});
plane(0,10.5,20,7,WOOD(52,6,3,{roughness:.4}),0);plane(-6.5,10.5,7,7,M(0xffffff,{map:tileT(7,7),roughness:.2}),.01);
wall(-10,7,-10,14,3);wall(10,7,10,9.5,3);wall(10,11.5,10,14,3);wall(-10,7,-3,7);wall(-3,7,-3,10.5);wall(-3,12.5,-3,14);
box(-5.65,14,8.7,.2,.5,0,{mat:wallMat,solid:false});box(5.65,14,8.7,.2,.5,0,{mat:wallMat,solid:false});colliders.push({x1:-10.25,x2:-1.05,z1:13.65,z2:14.35},{x1:1.05,x2:10.25,z1:13.65,z2:14.35});box(-3,11.5,.2,2,.5,0,{y:2.1,solid:false,mat:WOOD(35,1,1)});
const wl=vLight(0xfff1dc,.7,16);wl.position.set(0,3,10.5);
/* bathroom */
box(-8.5,8.3,2.6,1.2,.6,0,{mat:W2,r:.2});box(-8.5,8.3,2.2,.85,.05,0x93c5fd,{y:.52,solid:false,m:{transparent:true,opacity:.85,roughness:.05}});
for(let i=0;i<9;i++)ball(-9.3+R()*1.6,.62,8.05+R()*.5,.1+R()*.06,0xffffff,{roughness:.4});
box(-6,7.6,1,.5,.9,0,{mat:W2,r:.1});box(-6,7.12,1.1,.04,1.1,0xdbeafe,{y:1.1,solid:false,m:{metalness:.9,roughness:.05}});
box(-9.4,12.8,.6,.8,.45,0,{mat:W2,r:.15});box(-9.4,13.4,.6,.3,.8,0,{mat:W2,r:.05});
box(-4,8.8,1.5,1.5,2.2,0xbfe4ff,{solid:false,m:{transparent:true,opacity:.18,roughness:.05}});ball(-4,2.1,8.8,.14,0xcbd5e1,{metalness:.8,roughness:.2});
box(-6,9.8,1.8,1,.03,0,{y:.02,solid:false,mat:FAB(0x7dd3fc)});
/* fun room */
box(8.8,13,.9,.8,1.9,0x1e1b4b,{r:.08});box(8.8,12.58,.7,.04,.5,0,{y:1.1,solid:false,m:{color:0x000000,emissive:0x22d3ee,emissiveIntensity:.9}});
const bean=(x,z,c)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.6,22,16),FAB(c));m.scale.set(1,.6,1);m.position.set(x,.33,z);m.castShadow=true;scene.add(m);colliders.push({x1:x-.8,x2:x+.8,z1:z-.8,z2:z+.8})};
bean(3.5,12.4,0xf472b6);bean(5,12.9,0x38bdf8);bean(2,12.9,0xfbbf24);
const chk=tex(128,128,(g,w,h)=>{for(let i=0;i<4;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#fff':'#555';g.fillRect(i*32,j*32,32,32)}});
const discoM=M(0xffffff,{map:chk,emissive:0x000000,emissiveMap:chk,roughness:.3});plane(2.5,9.2,5,3.4,discoM,.02);
const disco=ball(2.5,2.9,9.2,.35,0xdddddd,{metalness:1,roughness:.12});box(2.5,9.2,.03,.03,1,0x888888,{y:2.9,solid:false});
anim.push(t=>{disco.rotation.y=t*2;discoM.emissive.setHSL((t*.4)%1,.9,discoOn?.45:0)});
box(9,8.4,.12,.12,1.1,0x374151,{solid:false});const tube=new THREE.Mesh(new THREE.CylinderGeometry(.07,.11,1.1,14),M(0xe5e7eb,{metalness:.6,roughness:.3}));tube.position.set(9,1.35,8.4);tube.rotation.z=.9;tube.castShadow=true;scene.add(tube);colliders.push({x1:8.4,x2:9.6,z1:7.9,z2:8.9});
box(0,13,.55,.12,.6,0,{mat:WOOD(40,1,1),r:.15,solid:false});box(0,13,.1,.08,.8,0x3b2a1a,{y:.6,solid:false});
box(-1.2,9,1.2,2.6,.03,0x34d399,{y:.02,solid:false});box(-1.2,8.5,.5,.12,.12,0x374151,{y:.05,solid:false});box(-1.2,9.5,.5,.12,.12,0x374151,{y:.05,solid:false});
box(6,8.3,1.8,1,.8,0,{mat:WOOD(60,1,1)});for(let i=0;i<6;i++)ball(5.5+i*.2,.86,8.3,.05,new THREE.Color().setHSL(R(),.8,.55));
[6.1,6.9].forEach(x=>lathe([[.001,0],[.14,0],[.2,.1],[.001,.09]],x,0,13.1,M(0xef4444,{side:THREE.DoubleSide})));
leafPlant(-2.4,13,0xe5e7eb,1);
items.push(
{x:-8.5,z:8.3,r:2.3,label:()=>'🛁 take a bubble bath',fn(){beep(400,.4,.04);say('you soak in warm bubbles and relax')},label2:()=>'🫧 blow bubbles',fn2(){beep(900,.1);say('pop pop pop')}},
{x:-6,z:7.8,r:1.5,label:()=>'🪥 brush teeth',fn(){beep(600,.3,.04,'triangle');say('sparkly clean smile')},label2:()=>'🧼 wash hands',fn2(){beep(300,.4,.03);say('squeaky clean hands')}},
{x:-4,z:8.8,r:1.8,label:()=>'🚿 take a shower',fn(){beep(250,.6,.04,'sawtooth');say('a warm refreshing shower')}},
{x:8.8,z:12.3,r:2,label:()=>'🕹️ play arcade',fn(){openGame('mem')},label2:()=>'🪙 insert coin',fn2(){beep(1400,.1,.08,'square');say('ching! one credit')}},
{x:3.5,z:12.5,r:2.6,label:()=>'🫘 relax on bean bags',fn(){say(pick(['so squishy and comfy','you sink in and take a little nap']))}},
{x:2.5,z:9.2,r:2.6,label:()=>'🪩 start disco party',fn(){discoOn=true;dancing=8;[0,2,4,5,4,2,0,4].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.2,.07,'square'),i*220));say('the floor lights up, dance dance');setTimeout(()=>discoOn=false,8000)}},
{x:9,z:8.4,r:1.9,label:()=>'🔭 use telescope',fn(){say(night?'you spot Saturn and its rings':'too bright to see stars. try at night')},label2:()=>'🌙 switch to night',fn2(){setNight(true);say('night falls. look through the telescope')}},
{x:0,z:12.8,r:1.7,label:()=>'🎸 play guitar',fn(){[0,2,4].forEach((n,i)=>setTimeout(()=>beep(sc5[n]/2,.6,.09,'sawtooth'),i*70));say('strum strum, nice chords')},label2:()=>'🎤 sing a song',fn2(){[4,4,5,7,7,5,4,2].forEach((n,i)=>setTimeout(()=>beep(sc5[n%8],.25,.08),i*250));say('you sing at the top of your voice')}},
{x:-1.2,z:9,r:2,label:()=>'🏋️ lift weights',fn(){beep(200,.3,.06,'sawtooth');say('ten reps, feeling strong')},label2:()=>'🪢 jump rope',fn2(){beep(700,.1);say('you jump rope 50 times')}},
{x:6,z:8.3,r:1.9,label:()=>'📿 make a bracelet',fn(){beep(800,.15);say('you made a colorful bracelet')},label2:()=>'✂️ cut paper stars',fn2(){say('a garland of paper stars')}},
{x:6.5,z:13,r:1.8,label:()=>'🥣 fill pet bowls',fn(){pets.forEach(p=>{p.tx=6.2+R()*.8;p.tz=12.3+R()*.4;p.wait=0});beep(500,.2);say('the pets come running for dinner')},label2:()=>'📣 call the pets',fn2(){pets.forEach(p=>{p.tx=P.x+(R()-.5)*2;p.tz=P.z+(R()-.5)*2;p.wait=0});beep(1000,.2,.08,'triangle');say('the pets run to you')}}
);
/* holding things */
const handG=new THREE.Group();handG.position.set(.3,.8,.25);me.add(handG);
const holdEl=document.getElementById('hold'),dropB=document.getElementById('bDrop');
function hud(){holdEl.textContent=held?'holding: '+held.emoji+' '+held.name:'';dropB.style.display=held?'':'none'}
function take(it){if(held){say('your hands are full, drop the '+held.name+' first (Q)');return}held=it;it.held=true;handG.add(it.mesh);it.mesh.position.set(0,0,.15);beep(700,.1);say('you pick up the '+it.name+'. press Q to drop it, or give it to a pet with F');hud()}
function drop(){if(!held)return;const it=held;scene.add(it.mesh);it.mesh.position.set(P.x+Math.sin(me.rotation.y)*.5,it.fy,P.z+Math.cos(me.rotation.y)*.5);it.x=it.mesh.position.x;it.z=it.mesh.position.z;it.held=false;held=null;beep(300,.1);say('you put it down');hud()}
dropB.onclick=()=>drop();
const LA=(pts,mat)=>new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),20),mat);
function mkPick(key,emoji,name,mesh,x,y,z,fy){mesh.position.set(x,y,z);mesh.traverse(m=>{if(m.isMesh)m.castShadow=true});scene.add(mesh);const it={key,emoji,name,mesh,x,z,fy,r:1.2,pick:1,label:()=>'✋ pick up '+emoji+' '+name,fn(){take(it)}};items.push(it);return it}
mkPick('ball','🎾','tennis ball',new THREE.Mesh(new THREE.SphereGeometry(.09,14,10),M(0xc6f432,{roughness:.9})),-2.2,.09,2.4,.09);
mkPick('mug','☕','mug',LA([[.001,0],[.07,0],[.07,.12],[.06,.12],[.06,.012],[.001,.012]],M(0xf472b6,{side:THREE.DoubleSide,roughness:.3})),7.4,1.01,-2.2,0);
mkPick('book','📖','book',new THREE.Mesh(rgeo(.22,.05,.16,.015),FAB(0x3b82f6)),-7.7,.43,3.5,.03);
const car=new THREE.Mesh(new THREE.ConeGeometry(.04,.22,10),M(0xf97316));car.rotation.z=Math.PI/2;mkPick('carrot','🥕','carrot',car,4.6,1.02,-6.5,.04);
mkPick('cookie','🍪','cookie',new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.025,16),M(0xc08a4b)),5.6,.82,4.2,.015);
const rose=new THREE.Group();{const st=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.3,6),M(0x16a34a));st.position.y=.15;const rh=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),M(0xdc2626));rh.position.y=.32;rose.add(st,rh)}
mkPick('rose','🌹','rose',rose,4.2,.8,4.9,0);
const bear=new THREE.Group();{const bm=M(0xa16207,{roughness:1});[[0,.1,0,.1],[0,.23,0,.075],[-.06,.3,0,.03],[.06,.3,0,.03]].forEach(a=>{const s=new THREE.Mesh(new THREE.SphereGeometry(a[3],12,10),bm);s.position.set(a[0],a[1],a[2]);bear.add(s)})}
mkPick('bear','🧸','teddy bear',bear,-8.3,.74,-4.2,0);
const likes={ball:['Goldie','Luna'],carrot:['Hop'],cookie:['Goldie','Nugget'],rose:['Luna','Hop'],bear:['Nugget','Goldie']};
for(const p of[dog,cat,bunny,shell,hamster])items.push({p,r:1.5,label:()=>p.emoji+' pet '+p.name,fn(){beep(650,.25,.05,'triangle');say(pick(p.msgs))},label2:()=>held?'🎁 give '+held.name:'🍖 feed / play',fn2(){beep(520,.2,.05);if(held)say((likes[held.key]||[]).includes(p.name)?p.name+' loves the '+held.name+' and plays with it':p.name+' sniffs the '+held.name+' and walks away');else say(R()<.5?p.feed:p.play)}});
/* mini games */
document.getElementById('gclose').onclick=()=>closeGame();
function openGame(k){ctx();gameOpen=true;gKeyHook=null;for(const q in keys)keys[q]=0;gameEl.style.display='flex';k==='stars'?starGame():k==='snake'?snakeGame():memGame()}
function closeGame(){gameOpen=false;gKeyHook=null;cancelAnimationFrame(gloop);gameEl.style.display='none';say(hi?'nice game. your best Star Catcher score is '+hi:'game closed')}
function starGame(){cancelAnimationFrame(gloop);gc.style.display='block';gbody.innerHTML='';gtitle.textContent='Star Catcher';const g=gc.getContext('2d');
 let bx=180,pts=0,lives=3,list=[],last=performance.now();const gk={l:0,r:0};
 gc.onpointermove=gc.onpointerdown=e=>{const r=gc.getBoundingClientRect();bx=(e.clientX-r.left)/r.width*360};
 gKeyHook=(k,d)=>{if(k==='a'||k==='arrowleft')gk.l=d;if(k==='d'||k==='arrowright')gk.r=d};
 const step=now=>{const dt=Math.min((now-last)/1000,.05);last=now;bx=clamp(bx+(gk.r-gk.l)*320*dt,28,332);
  if(R()<dt*(1.7+pts/30)){const q=R();list.push({x:20+R()*320,y:-10,v:110+R()*90+pts*2,k:q<.18?'b':q<.3?'g':'s'})}
  list.forEach(i=>i.y+=i.v*dt);
  list=list.filter(i=>{if(i.y>420&&i.y<470&&Math.abs(i.x-bx)<38){if(i.k==='b'){lives--;beep(120,.3,.1,'sawtooth')}else{pts+=i.k==='g'?3:1;beep(i.k==='g'?1200:800,.08,.06)}return false}return i.y<500});
  g.fillStyle='#0f0b1f';g.fillRect(0,0,360,480);g.textAlign='center';g.font='26px serif';
  list.forEach(i=>g.fillText(i.k==='b'?'💣':i.k==='g'?'💎':'⭐',i.x,i.y));g.font='38px serif';g.fillText('🧺',bx,464);
  gscore.textContent='score '+pts+' | lives '+lives;
  if(lives<=0){hi=Math.max(hi,pts);g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,0,360,480);g.fillStyle='#fff';g.font='28px system-ui';g.fillText('game over: '+pts,180,230);gbody.innerHTML='<button id="again" style="margin-top:10px">play again</button>';document.getElementById('again').onclick=starGame;return}
  gloop=requestAnimationFrame(step)};
 gloop=requestAnimationFrame(step)}
function memGame(){gc.style.display='none';gtitle.textContent='Pet Match';gscore.textContent='';const em=['🐶','🐱','🐰','🐢','🐹','🦜','🐠','🌹'];
 const cards=[...em,...em].sort(()=>R()-.5);let open=[],found=0,moves=0,lock=false;gbody.innerHTML='<div id="grid"></div>';const gr=document.getElementById('grid');
 cards.forEach(e=>{const b=document.createElement('button');b.className='card';b.textContent='?';b.onclick=()=>{if(lock||b.classList.contains('done')||open.includes(b))return;b.textContent=e;beep(500,.08,.05);open.push(b);
  if(open.length===2){moves++;gscore.textContent='moves '+moves;const[a,c]=open;if(a.textContent===c.textContent){a.classList.add('done');c.classList.add('done');found++;open=[];beep(1000,.15,.07);if(found===8)gtitle.textContent='solved in '+moves+' moves!'}else{lock=true;setTimeout(()=>{a.textContent='?';c.textContent='?';open=[];lock=false},700)}}};gr.appendChild(b)})}
const ipos=it=>it.p?it.p.g.position:it;
let near=null;const act=document.getElementById('act'),act2=document.getElementById('act2');
const doAct=()=>{if(near){ctx();near.fn()}},doAct2=()=>{if(near&&near.fn2){ctx();near.fn2()}};
act.onclick=doAct;act2.onclick=doAct2;
document.getElementById('bLight').onclick=()=>{ctx();setLamp(!lampOn);setNight(!night);beep(450,.1);say(night?'night mode':'daytime')};
document.getElementById('bHome').onclick=()=>{P.x=-6.5;P.z=-3;beep(500,.2);say('welcome to your room')};
document.getElementById('bDance').onclick=()=>{ctx();dancing=5;[0,2,4,2,5,4,2,0].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.2,.07,'square'),i*200));say('you dance like nobody is watching')};
document.getElementById('bPhoto').onclick=()=>{const f=document.getElementById('flash');f.style.transition='none';f.style.opacity=.9;setTimeout(()=>{f.style.transition='opacity .5s';f.style.opacity=0},40);beep(1500,.08,.08,'square');say(near&&near.p?'snap! a great photo with '+near.p.name:'snap! a great photo of the house')};

/* ===== NEW: Minecraft-style girl, big city, drivable car ===== */
let driving=false,wasDrv=false,seenCity=false;

const U=.048;
const pxT=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.colorSpace=THREE.SRGBColorSpace;return t};
const pf=(g,x,y,w,h,col,j)=>{for(let i=0;i<w;i++)for(let k=0;k<h;k++){g.fillStyle=col;g.fillRect(x+i,y+k,1,1);const r=R();g.fillStyle=r<.5?'rgba(0,0,0,'+(r*(j||.12))+')':'rgba(255,255,255,'+((r-.5)*(j||.12))+')';g.fillRect(x+i,y+k,1,1)}};
const mat=t=>new THREE.MeshStandardMaterial({map:t,roughness:.9});
const SC={},FC={};
const skinT=s=>SC[s]||(SC[s]=pxT(8,8,g=>pf(g,0,0,8,8,s,.08)));
const faceP=(s,sh)=>FC[s]||(FC[s]=pxT(8,8,g=>{pf(g,0,0,8,8,s,.08);pf(g,0,7,8,1,sh,.1);g.fillStyle='#fafafa';g.fillRect(1,4,1,1);g.fillRect(6,4,1,1);g.fillStyle='#3b2416';g.fillRect(2,4,1,1);g.fillRect(5,4,1,1);g.fillStyle='#111';g.fillRect(1,3,2,1);g.fillRect(5,3,2,1);g.fillStyle=sh;g.fillRect(3,5,2,1);g.fillStyle='#c4616a';g.fillRect(3,6,2,1);g.fillStyle='rgba(240,120,120,.45)';g.fillRect(1,5,1,1);g.fillRect(6,5,1,1)}));
const hairT=pxT(16,16,g=>{pf(g,0,0,16,16,'#15151b',.2);for(let i=1;i<16;i+=3)pf(g,i,0,1,16,'#2b2b37',.2)});
const OUTS=[
{n:'a denim jacket over a white tee',bc:'#3f6fa8',tf:(g,s)=>{pf(g,0,0,8,12,'#3f6fa8',.1);pf(g,2,0,4,12,'#f4f4f4',.06);pf(g,3,0,2,1,s,.05);pf(g,0,11,8,1,'#2f5688',.1);pf(g,0,1,1,3,'#2f5688',.05);pf(g,7,1,1,3,'#2f5688',.05)},sl:'#3f6fa8',sll:12,pc:'#35558a',pl:12,sh:'#fafafa',shl:3},
{n:'a pink hoodie with black leggings',bc:'#f472b6',tf:(g,s)=>{pf(g,0,0,8,12,'#f472b6',.1);pf(g,2,7,4,3,'#ec5fa3',.08);pf(g,2,0,4,1,'#ec5fa3',.08);pf(g,3,1,1,4,'#ffffff',.05);pf(g,4,1,1,4,'#ffffff',.05)},sl:'#f472b6',sll:12,pc:'#17171c',pl:12,sh:'#f5f5f5',shl:3},
{n:'a yellow sundress and sandals',bc:'#fbbf24',tf:(g,s)=>{pf(g,0,0,8,12,'#fbbf24',.08);pf(g,0,0,8,2,s,.06);pf(g,1,0,1,2,'#fbbf24',.05);pf(g,6,0,1,2,'#fbbf24',.05);for(let i=0;i<9;i++)pf(g,1+(i*3)%6,3+(i*5)%8,1,1,'#fff7d6',.02)},sl:'',sll:0,pc:'#fbbf24',pl:5,sh:'#c2410c',shl:2},
{n:'a black blazer, white shirt and grey trousers',bc:'#18181b',tf:(g,s)=>{pf(g,0,0,8,12,'#18181b',.08);pf(g,3,0,2,7,'#fafafa',.05);pf(g,2,0,1,3,'#fafafa',.05);pf(g,5,0,1,3,'#fafafa',.05);pf(g,3,0,2,1,s,.05);pf(g,3,8,1,1,'#fbbf24',.03);pf(g,4,10,1,1,'#fbbf24',.03)},sl:'#18181b',sll:12,pc:'#7b8190',pl:12,sh:'#111111',shl:3},
{n:'a red leather jacket and dark jeans',bc:'#b91c1c',tf:(g,s)=>{pf(g,0,0,8,12,'#b91c1c',.12);pf(g,2,0,4,12,'#111111',.06);pf(g,3,0,1,12,'#9ca3af',.04);pf(g,3,0,2,1,s,.05)},sl:'#b91c1c',sll:12,pc:'#2b2f3a',pl:12,sh:'#111111',shl:5},
{n:'a green cardigan and plaid skirt',bc:'#16a34a',tf:(g,s)=>{pf(g,0,0,8,12,'#16a34a',.1);pf(g,2,0,4,12,'#fafafa',.05);pf(g,3,0,2,1,s,.05);for(let i=1;i<12;i+=3)pf(g,2,i,4,1,'#dcfce7',.03)},sl:'#16a34a',sll:12,pc:'#7f1d1d',pl:6,sh:'#4b2e1a',shl:3}];
const sideT=c=>pxT(4,12,g=>pf(g,0,0,4,12,c,.1));
const armT=(o,s)=>pxT(4,12,g=>{pf(g,0,0,4,12,s,.08);if(o.sll)pf(g,0,0,4,o.sll,o.sl,.1)});
const legT=(o,s)=>pxT(4,12,g=>{pf(g,0,0,4,12,s,.08);pf(g,0,0,4,o.pl,o.pc,.1);pf(g,0,12-o.shl,4,o.shl,o.sh,.1);pf(g,0,11,4,1,'#222222',.05)});
function mkChar(s,sh,oi,hs){
 const g=new THREE.Group(),rig=new THREE.Group();g.add(rig);const st=mat(skinT(s));
 const hd=new THREE.Mesh(new THREE.BoxGeometry(8,8,8),[st,st,st,st,mat(faceP(s,sh)),st]);hd.position.y=28;
 const hair=new THREE.Group();hair.position.y=28;
 const torso=new THREE.Mesh(new THREE.BoxGeometry(8,12,4),[]);torso.position.y=18;
 const limb=(x,y)=>{const p=new THREE.Group();p.position.set(x,y,0);const m=new THREE.Mesh(new THREE.BoxGeometry(4,12,4),st);m.position.y=-6;p.add(m);p.mesh=m;return p};
 const aL=limb(-6,24),aR=limb(6,24),lL=limb(-2,12),lR=limb(2,12);
 rig.add(hd,hair,torso,aL,aR,lL,lR);rig.scale.setScalar(U);rig.traverse(o=>{if(o.isMesh)o.castShadow=true});
 const api={g,legL:lL,legR:lR,armL:aL,armR:aR};
 api.setOutfit=i=>{const o=OUTS[i%OUTS.length],sd=mat(sideT(o.bc));torso.material=[sd,sd,st,st,mat(pxT(8,12,g2=>o.tf(g2,s))),mat(pxT(8,12,g2=>pf(g2,0,0,8,12,o.bc,.1)))];[aL,aR].forEach(a=>a.mesh.material=mat(armT(o,s)));[lL,lR].forEach(l=>l.mesh.material=mat(legT(o,s)))};
 api.setHair=h=>{while(hair.children.length)hair.remove(hair.children[0]);h=h%4;const hm=mat(hairT);const add=(w,hh,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),hm);m.position.set(x,y,z);m.castShadow=true;hair.add(m)};
  add(8.9,1.4,8.9,0,4.3,0);add(8.9,8.4,1.3,0,-.1,-4.4);add(1.2,6,8,-4.4,1,-.2);add(1.2,6,8,4.4,1,-.2);add(8.9,2.2,1.2,0,3.2,4.3);add(1.8,3.5,1.2,-3.6,1.7,4.3);add(1.8,3.5,1.2,3.6,1.7,4.3);
  if(h===0){add(8.4,12,1.4,0,-9,-3.2);add(1.6,9,1.6,-3.2,-8.5,2.8);add(1.6,9,1.6,3.2,-8.5,2.8)}
  if(h===1){add(8.9,5,1.3,0,-5,-4.4);add(1.2,5,6,-4.4,-3,-.5);add(1.2,5,6,4.4,-3,-.5)}
  if(h===2){add(2,2,2,0,3,-5.5);add(2.2,12,2,0,-4,-6)}
  if(h===3){add(3.6,3.6,3.6,0,7,-2)}};
 api.setOutfit(oi);api.setHair(hs);return api}
const girl=mkChar('#f3cba8','#e0ad8a',0,0);me.add(girl.g);me.children.forEach(c=>{if(c!==girl.g&&c!==handG)c.visible=false});handG.position.set(.34,.62,.2);
anim.push(()=>{girl.legL.rotation.x=legL.rotation.x;girl.legR.rotation.x=legR.rotation.x;girl.armL.rotation.x=armL.rotation.x;girl.armR.rotation.x=armR.rotation.x;girl.armL.rotation.z=armL.rotation.z;girl.armR.rotation.z=armR.rotation.z});
let oi=0,hi2=0;
items[2].fn=()=>{oi++;girl.setOutfit(oi);beep(800,.15);say('new look: '+OUTS[oi%OUTS.length].n)};
items[3].fn=()=>{hi2++;girl.setHair(hi2);beep(900,.15);say('new hairstyle: '+['long hair','a chin length bob','a high ponytail','a messy bun'][hi2%4])};
/* ---- car ---- */
const pc=heroCar(0xa30d12);const pcar={g:pc.g,wh:pc.wh,sw:pc.sw,x:6.5,z:20,h:0,v:0,y:0};pcar.g.position.set(6.5,0,20);
const spot=new THREE.SpotLight(0xfff3d0,0,60,.55,.6,1.2);spot.position.set(0,.9,2);const spt=new THREE.Object3D();spt.position.set(0,0,12);pcar.g.add(spot,spt);spot.target=spt;
const carCol={x1:0,x2:0,z1:0,z2:0};colliders.push(carCol);
function setCarCol(){if(driving){carCol.x1=carCol.x2=carCol.z1=carCol.z2=9999}else{carCol.x1=pcar.x-2.5;carCol.x2=pcar.x+2.5;carCol.z1=pcar.z-2.5;carCol.z2=pcar.z+2.5}}setCarCol();
function enterCar(){driving=true;me.visible=false;for(const k in keys)keys[k]=0;setCarCol();say('engine on. W gas, S brake and reverse, A and D steer, F honk, E get out')}
function exitCar(){driving=false;pcar.v=0;P.x=pcar.x+Math.cos(pcar.h)*3.2;P.z=pcar.z-Math.sin(pcar.h)*3.2;me.visible=true;setCarCol();say('you step out of the car')}
const carItem={x:6.5,z:20,r:3.4,label:()=>driving?'🚪 get out of the car':'🚗 get in the car',fn(){driving?exitCar():enterCar()},label2:()=>driving?'📣 honk':'🔦 flash lights',fn2(){beep(380,.25,.1,'square');say(driving?'beep beep':'the car lights blink')}};items.push(carItem);
const bhb=document.getElementById('bHome'),bho=bhb.onclick;bhb.onclick=()=>{if(driving)exitCar();bho()};
/* ---- city: see city.js ---- */
const city=buildCity(colliders),{bld,fount}=city;
/* yard & house front */
for(const s of[-1,1])box(s*1.3,14,.15,.3,2.7,0xffffff,{solid:false});box(0,14,2.8,.3,.3,0xffffff,{y:2.7,solid:false});plane(0,14.9,1.8,1,M(0xffffff,{map:carpetT('#7c3aed',2,2),roughness:1}),.02);
box(-4,22.5,.3,.3,1,0x374151,{solid:false});box(-4,22.5,.5,.4,.3,0x1d4ed8,{y:1,solid:false});

box(-15,21,2.4,1.4,1.1,0x7c3f1d,{});box(-15,21,2.9,1.9,.1,0xdc2626,{y:2.2,solid:false});box(15,21,2,1.2,1.2,0xfff1f2,{});{const um=new THREE.Mesh(new THREE.ConeGeometry(1.8,.6,12),M(0xf472b6));um.position.set(15,2.5,21);scene.add(um)}
items.push(
{x:-4,z:22,r:1.8,label:()=>'📬 check the mailbox',fn(){say(pick(['a postcard from a friend','just a flyer for pizza','a package with a surprise inside']))}},
{x:-5,z:15.4,r:2.4,label:()=>'🌷 smell the flowers',fn(){say('the flowers smell wonderful')}},
{x:-15,z:21,r:2.4,label:()=>'☕ buy a coffee',fn(){const m=items.find(i=>i.key==='mug');if(held)say('your hands are full');else if(m){take(m);say('a fresh coffee in your favorite mug')}}},
{x:15,z:21,r:2.4,label:()=>'🍦 buy ice cream',fn(){beep(900,.15);say(pick(['strawberry swirl, yum','chocolate with sprinkles','mint chip, perfect']))}},
{x:fount.x,z:fount.z,r:5,label:()=>'⛲ make a wish at the fountain',fn(){splash(fount.x+1.6,fount.z+1.2,.6,.22);beep(1200,.2,.06);say('you toss a coin and make a wish')}},
{x:fount.x+6.5,z:fount.z+2.6,r:2.4,label:()=>'🪑 sit on the bench',fn(){say('you sit and watch the city go by')}});
const traffic=city.traffic;
function segHit(b,ax,ay,az,bx,by,bz){let t0=0,t1=1;for(const o of[[b.x1,b.x2,ax,bx-ax],[0,b.h,ay,by-ay],[b.z1,b.z2,az,bz-az]]){const lo=o[0],hi=o[1],a=o[2],d=o[3];if(Math.abs(d)<1e-6){if(a<lo||a>hi)return false}else{let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const s=u;u=v;v=s}t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>t1)return false}}return true}
anim.push((t,dt)=>{
 const out=driving||P.z>15;
 if(P.z>15&&!seenCity){seenCity=true;say('welcome to town! a new one is built every visit. drag to look around, your red car is in the driveway')}
 const tx=driving?pcar.x:P.x,tz=driving?pcar.z:P.z;
 city.update(dt,t,tx,tz);heroFx(dt);
 carItem.x=pcar.x;carItem.z=pcar.z;carItem.bias=driving?100:0;spot.intensity=driving&&night?160:0;
 if(driving){P.x=pcar.x;P.z=pcar.z;const acc=clamp((keys.w?1:0)-(keys.s?1:0)+DR.g-DR.b,-1,1),st=clamp((keys.a?1:0)-(keys.d?1:0)+DR.s,-1,1);
  if(acc>0)pcar.v+=14*dt;else if(acc<0)pcar.v-=(pcar.v>0?24:10)*dt;else pcar.v*=Math.max(0,1-1.4*dt);
  pcar.v=clamp(pcar.v,-8,28);pcar.h+=st*1.9*dt*clamp(pcar.v/5,-1,1);
  const nx=pcar.x+Math.sin(pcar.h)*pcar.v*dt,nz=pcar.z+Math.cos(pcar.h)*pcar.v*dt;
  if(!blocked(nx,nz,1)){pcar.x=nx;pcar.z=nz}else{pcar.v*=-.3;beep(90,.15,.08,'square')}
  for(const c of traffic){if(Math.hypot(c.g.position.x-pcar.x,c.g.position.z-pcar.z)<2.8){pcar.v*=-.4;beep(110,.2,.1,'square')}}
  pcar.wh.forEach(w=>{w.sp.rotation.x+=pcar.v*dt/.4;if(w.front)w.piv.rotation.y=st*.4});pcar.sw.rotation.y=st*1.5;
  pcar.y+=(groundY(pcar.x,pcar.z)-pcar.y)*Math.min(1,dt*14);pcar.g.position.set(pcar.x,pcar.y,pcar.z);pcar.g.rotation.y=pcar.h;
  const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(DR.cock){camera.position.set(pcar.x+.3*fx,pcar.y+.93,pcar.z+.3*fz);camera.lookAt(pcar.x+fx*12,pcar.y+.75,pcar.z+fz*12);camera.fov=68}else chaseCam(dt,fx,fz)
  holdEl.textContent='🚗 '+Math.round(Math.abs(pcar.v)*3.6)+' km/h';wasDrv=true}else if(wasDrv){wasDrv=false;hud()}
 updateMe(dt);
});
/* ===== NEW: giant house annexes, driving controls, minimap, extras ===== */
(function(){
const WV=(x,za,zb,gp)=>{let a=za;(gp||[]).sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]>a)wall(x,a,x,g[0],2.8);a=g[1]});if(zb>a)wall(x,a,x,zb,2.8)};
const WH=(z,xa,xb,gp)=>{let a=xa;(gp||[]).sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]>a)wall(a,z,g[0],z,2.3);a=g[1]});if(xb>a)wall(a,z,xb,z,2.3)};
const FL=(x1,z1,x2,z2,m)=>plane((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,m,.012),carp=(c,a,b)=>M(0xffffff,{map:carpetT(c,a,b),roughness:1}),tl=(a,b)=>M(0xffffff,{map:tileT(a,b),roughness:.25}),wd=(b,a,c)=>WOOD(b,a,c,{roughness:.45});
const L=(c,i,d,x,y,z)=>{const l=vLight(c,i,d);l.position.set(x,y,z)};L(0xffffff,.8,40,28,3,9);L(0xffd9a0,.6,18,30,2.6,-2);L(0xa78bfa,.8,34,-28,3,9);L(0xffe6c8,.5,16,17,2.6,-1);
FL(10,-7,24,4,carp('#5b1a24',5,5));FL(24,-7,36,4,wd(32,5,3));FL(36,-7,46,4,tl(5,5));FL(10,4,46,14,tl(18,5));
FL(-24,-7,-10,4,carp('#e9d5ff',5,5));FL(-36,-7,-24,4,wd(62,5,3));FL(-46,-7,-36,4,carp('#fbcfe8',4,4));FL(-46,4,-10,14,carp('#312e81',12,5));
wall(10,-7,46,-7,3);wall(46,-7,46,14,3);wall(-46,-7,-10,-7,3);wall(-46,-7,-46,14,3);
WV(24,-7,4,[[-3.5,-1.5]]);WV(36,-7,4,[[-3.5,-1.5]]);WH(4,10,46,[[16.5,18.5],[29,31],[40,42]]);
WV(-24,-7,4,[[-3.5,-1.5]]);WV(-36,-7,4,[[-3.5,-1.5]]);WH(4,-46,-10,[[-20,-18],[-31,-29],[-41,-39]]);
[[10,46],[-46,-10]].forEach(a=>{box((a[0]+a[1])/2,14,a[1]-a[0],.2,.5,0,{mat:wallMat,solid:false});colliders.push({x1:a[0]-.25,x2:a[1]+.25,z1:13.65,z2:14.35})});
/* cinema */
const scr=box(17,-6.8,9,.12,3.6,0,{y:.8,solid:false,m:{color:0x050505,emissive:0x000000,roughness:.3}});
const cur=FAB(0x991b1b);box(11.6,-6.55,1.8,.4,4.4,0,{solid:false,mat:cur,r:.15});box(22.4,-6.55,1.8,.4,4.4,0,{solid:false,mat:cur,r:.15});
const velv=FAB(0xb91c1c);[-1.2,.8,2.8].forEach(z=>{box(17,z,9,1,.5,0,{mat:velv,r:.18});box(17,z-.45,9,.3,1.1,0,{solid:false,mat:velv,r:.12})});
box(22.8,-6,1.2,1,1.3,0xb91c1c,{r:.1});box(22.8,-6,1,.8,.9,0xffffff,{y:1.3,solid:false,m:{transparent:true,opacity:.35,roughness:.05}});
mkPick('popcorn','🍿','popcorn bucket',LA([[.001,0],[.1,0],[.14,.22],[.001,.22]],M(0xdc2626,{side:THREE.DoubleSide})),22.2,1.31,-6,0);
let cOn=false,cMv=0;const MOV=['an animated adventure','a spooky thriller','a romantic comedy','a space epic'];
items.push({x:17,z:.8,r:6,label:()=>cOn?'🎬 stop the movie':'🎬 watch a movie',fn(){cOn=!cOn;beep(300,.2,.05);say(cOn?'now playing: '+MOV[cMv]:'the screen goes dark')},label2:()=>'🎞️ change movie',fn2(){cMv=(cMv+1)%4;cOn=true;beep(500,.15);say('now playing: '+MOV[cMv])}},
{x:22.8,z:-5.2,r:2,label:()=>'🍿 smell the popcorn',fn(){say('buttery and warm')}});
anim.push(t=>{if(cOn)scr.material.emissive.setHSL((t*.12+cMv*.25)%1,.6,.3+.12*Math.sin(t*3));else scr.material.emissive.setHex(0)});
/* library */
const bookT=tex(256,256,(g,w,h)=>{g.fillStyle='#3b2a1a';g.fillRect(0,0,w,h);for(let r=0;r<5;r++){let x=4;while(x<w-8){const bw=5+R()*9,bh=32+R()*14;g.fillStyle='hsl('+(R()*360)+',55%,'+(28+R()*28)+'%)';g.fillRect(x,r*51+6+(46-bh),bw,bh);x+=bw+1}g.fillStyle='#2a1c10';g.fillRect(0,r*51+50,w,3)}});
for(const x of[25.8,28.6,31.4,34.2]){box(x,-6.55,2.6,.6,3.2,0,{mat:wd(30,1,1)});const bk=new THREE.Mesh(new THREE.PlaneGeometry(2.4,3),M(0xffffff,{map:bookT,roughness:.8}));bk.position.set(x,1.7,-6.24);scene.add(bk)}
box(30,-1.5,3,1.4,.8,0,{mat:wd(35,2,1)});lathe([[.001,0],[.15,0],[.05,.1],[.04,.35],[.18,.55],[.001,.55]],29,.8,-1.5,M(0x15803d,{side:THREE.DoubleSide}));box(31,-1.5,.6,.45,.06,0xb91c1c,{y:.8,solid:false});box(30,-.4,.6,.6,.5,0,{mat:FAB(0x8b5cf6),r:.12});
box(26,1.6,1.3,1.3,.5,0,{mat:FAB(0xf59e0b),r:.25});box(26,.95,1.3,.35,1.1,0,{solid:false,mat:FAB(0xf59e0b),r:.15});
box(30,2,5,3.4,.03,0,{y:.02,solid:false,mat:carp('#7c2d12',3,3)});
const gT=tex(128,64,(g,w,h)=>{g.fillStyle='#2f6fb3';g.fillRect(0,0,w,h);g.fillStyle='#4d9a4d';for(let i=0;i<14;i++){g.beginPath();g.ellipse(R()*w,10+R()*44,6+R()*12,4+R()*8,0,0,7);g.fill()}});
lathe([[.001,0],[.4,0],[.12,.12],[.08,.8],[.001,.8]],34.4,0,2.6,M(0x8b5a2b));const gl=new THREE.Mesh(new THREE.SphereGeometry(.5,24,16),M(0xffffff,{map:gT,roughness:.5}));gl.position.set(34.4,1.3,2.6);gl.castShadow=true;scene.add(gl);colliders.push({x1:33.8,x2:35,z1:2,z2:3.2});
anim.push((t,dt)=>{gl.rotation.y+=dt*.4});
items.push({x:30,z:-5.5,r:4.5,label:()=>'📚 browse the shelves',fn(){say(pick(['you find a mystery novel','a book of fairy tales','a travel guide to faraway places','a cookbook with great pictures']))}},
{x:30,z:-1.5,r:2.4,label:()=>'✏️ study at the desk',fn(){beep(500,.1,.04);say('you finish your homework in record time')}},
{x:26,z:1.5,r:1.8,label:()=>'📖 curl up in the armchair',fn(){say('so cozy, one more chapter')}},
{x:34.4,z:2.6,r:1.8,label:()=>'🌍 spin the globe',fn(){beep(700,.3,.05);say('the globe spins and stops on '+pick(['Japan','Brazil','Egypt','Norway','Australia','Canada']))},label2:()=>'🧭 plan a trip',fn2(){say('you plan a dream trip across the world')}});
/* spa and gym */
box(43.8,-5.4,4,3,2.5,0,{mat:wd(45,3,2)});box(43.8,-3.85,1.1,.06,2,0x8b5a2b,{solid:false});
lathe([[.001,0],[1.8,0],[1.8,.9],[1.5,.9],[1.5,.2],[.001,.2]],38.6,0,-5.1,M(0xe5e7eb,{roughness:.4,side:THREE.DoubleSide}));
addWater({x:38.6,z:-5.1,y:.75,w:3,d:3,round:true,color:0x1b9ac0,jets:[[38.1,-5.1],[39.1,-5.4],[38.6,-4.6]]});colliders.push({x1:36.55,x2:40.65,z1:-7.15,z2:-3.05});
box(43,1.8,.9,2.2,.15,0x111827,{r:.05});box(43,2.8,.9,.1,1.1,0x6b7280,{solid:false,y:.15});box(38,2.4,.8,2,.4,0,{mat:FAB(0x374151),r:.1});
mkPick('towel','🧖','towel',new THREE.Mesh(rgeo(.4,.06,.3,.02),FAB(0xffffff)),37.2,.03,.5,.03);
items.push({x:43.8,z:-3.4,r:2.4,label:()=>'🧖 relax in the sauna',fn(){beep(250,.6,.04);say('warm, quiet and relaxing')}},
{x:38.6,z:-3.2,r:3,label:()=>'♨️ soak in the jacuzzi',fn(){beep(350,.5,.04);say('bubbles everywhere, pure bliss')}},
{x:43,z:1.8,r:2.2,label:()=>'🏃 run on the treadmill',fn(){beep(400,.2,.05);say('you jog five happy kilometers')}},
{x:38,z:2.4,r:2,label:()=>'🏋️ lift weights',fn(){beep(200,.3,.06,'sawtooth');say('stronger every day')}});
/* pool hall */
box(28,6.15,25,.5,.5,0xe5e7eb,{r:.15});box(28,12.35,25,.5,.5,0xe5e7eb,{r:.15});box(15.75,9.25,.5,6.7,.5,0xe5e7eb,{r:.15});box(40.25,9.25,.5,6.7,.5,0xe5e7eb,{r:.15});
plane(28,9.25,24,5.7,M(0x0e7490),.02);addWater({x:28,z:9.25,y:.32,w:24,d:5.7,color:0x1591b5});box(17,9.25,3.5,.8,.1,0x2563eb,{y:.55,solid:false});
for(const x of[21,24,33,36]){box(x,5,.9,1.6,.4,0,{mat:FAB(0xfef3c7),r:.12});box(x,4.35,.9,.4,.8,0,{solid:false,mat:FAB(0xfef3c7),r:.12})}
for(const x of[22.5,34]){box(x,13.3,.08,.08,2.4,0x6b7280,{solid:false});const um=new THREE.Mesh(new THREE.ConeGeometry(1.6,.6,12),M(0xf472b6,{side:THREE.DoubleSide}));um.position.set(x,2.5,13.3);scene.add(um)}
leafPlant(11.5,5.2,0xd97706,1.4);leafPlant(44.5,5.2,0xd97706,1.4);leafPlant(11.5,13,0xd97706,1.4);leafPlant(44.5,13,0xd97706,1.4);
const duck=new THREE.Group();{const ym=M(0xfacc15,{roughness:.5}),b1=new THREE.Mesh(new THREE.SphereGeometry(.16,12,10),ym),h1=new THREE.Mesh(new THREE.SphereGeometry(.1,10,8),ym),bk=new THREE.Mesh(new THREE.BoxGeometry(.1,.04,.06),M(0xf97316));b1.scale.set(1.2,.9,1);h1.position.set(.1,.18,0);bk.position.set(.2,.17,0);duck.add(b1,h1,bk)}
mkPick('duck','🦆','rubber duck',duck,24.5,.16,13.2,.16);
items.push({x:28,z:5.8,r:13,label:()=>'🏊 jump in the pool',fn(){for(let i=0;i<5;i++)splash(clamp(P.x+R()*1.4-.7,17,39),9.25+R()*2-1,.55,.5);beep(200,.5,.08,'sawtooth');say(pick(['splash! the water is perfect','you do a cannonball','a graceful dive']))},label2:()=>'🤽 swim laps',fn2(){for(let i=0;i<14;i++)setTimeout(()=>splash(18+i*1.5,9.25+Math.sin(i)*.4,.3,.35),i*170);beep(300,.4,.05);say('you swim a few relaxed laps')}},
{x:28,z:12.9,r:13,label:()=>'🏊 jump in the pool',fn(){for(let i=0;i<5;i++)splash(clamp(P.x+R()*1.4-.7,17,39),9.25+R()*2-1,.55,.5);beep(200,.5,.08,'sawtooth');say(pick(['splash! the water is perfect','you do a cannonball','a graceful dive']))}},
{x:22.5,z:5,r:2.2,label:()=>'☀️ sunbathe on a lounger',fn(){say('warm sun and a cool drink')}},{x:34.5,z:5,r:2.2,label:()=>'☀️ sunbathe on a lounger',fn(){say('warm sun and a cool drink')}});

likes.popcorn=['Goldie','Hop'];likes.duck=['Luna'];likes.towel=[];
/* guest bedroom */
box(-20,-5.3,2.8,3.2,.35,0,{mat:wd(30,1,1),r:.05});box(-20,-5.3,2.6,3,.35,0,{y:.35,solid:false,mat:FAB(0xc4b5fd),r:.15});box(-20,-4.7,2.65,1.8,.12,0,{y:.68,solid:false,mat:FAB(0x6d28d9),r:.05});box(-20,-6.85,2.9,.2,1.4,0,{mat:wd(25,1,1),r:.06});
[-20.7,-19.3].forEach(x=>box(x,-6.2,.8,.5,.2,0,{y:.7,solid:false,mat:FAB(0xffffff),r:.09}));[-22.1,-17.9].forEach(x=>box(x,-6.5,.6,.6,.5,0,{mat:wd(40,1,1),r:.03}));
box(-12.5,-6.4,2,.8,2.4,0,{mat:wd(70,1,1),r:.03});box(-17,-1.5,4,3,.03,0,{y:.02,solid:false,mat:carp('#a78bfa',3,3)});
const gw=new THREE.Mesh(new THREE.PlaneGeometry(3,1.6),winMat);gw.position.set(-16,1.8,-6.88);scene.add(gw);
items.push({x:-20,z:-5,r:2.4,label:()=>'😴 take a nap',fn(){beep(250,.5,.04);say('a quick nap, so refreshing')}});
/* art studio */
const artC=document.createElement('canvas');artC.width=128;artC.height=128;const artG=artC.getContext('2d');
const drawArt=()=>{artG.fillStyle='hsl('+(R()*360)+',30%,92%)';artG.fillRect(0,0,128,128);for(let i=0;i<22;i++){artG.fillStyle='hsla('+(R()*360)+',75%,55%,.8)';artG.beginPath();artG.arc(R()*128,R()*128,6+R()*24,0,7);artG.fill()}};drawArt();
const artT=new THREE.CanvasTexture(artC);artT.colorSpace=THREE.SRGBColorSpace;
[-33.5,-30,-26.5].forEach((x,i)=>{box(x,-5.5,1.4,.1,1.8,0,{y:.7,solid:false,mat:i===1?M(0xffffff,{map:artT}):M(0xffffff,{map:tex(64,64,g=>{g.fillStyle='hsl('+(R()*360)+',60%,70%)';g.fillRect(0,0,64,64);for(let k=0;k<8;k++){g.fillStyle='hsl('+(R()*360)+',70%,50%)';g.fillRect(R()*50,R()*50,10+R()*20,10+R()*20)}})})});[-.5,.5].forEach(d=>box(x+d,-5.6,.08,.08,.8,0x6b4a2b,{solid:false}))});
box(-31,2.2,2.6,.9,.8,0,{mat:wd(55,2,1)});for(let i=0;i<5;i++)box(-31.9+i*.45,2.2,.18,.18,.3,new THREE.Color().setHSL(R(),.8,.5),{y:.8,solid:false});
box(-27,1.5,1.2,1.2,.8,0,{mat:wd(40,1,1)});const vase=lathe([[.001,0],[.25,0],[.35,.3],[.2,.6],[.28,.8],[.001,.8]],-27,.8,1.5,M(0xc2410c,{side:THREE.DoubleSide}));
items.push({x:-30,z:-4.5,r:3.6,label:()=>'🎨 paint a new picture',fn(){drawArt();artT.needsUpdate=true;beep(600,.2);say(pick(['a bold abstract masterpiece','a colorful dreamscape','your best painting yet']))}},
{x:-27,z:1.5,r:1.9,label:()=>'🏺 shape a vase',fn(){vase.scale.set(.7+R()*.6,.7+R()*.6,.7+R()*.6);beep(300,.3,.04);say('you shape the clay into a new vase')}});
/* dressing room */
box(-41,-6.8,8,.1,2.4,0,{y:.3,solid:false,mat:M(0xdbeafe,{metalness:.95,roughness:.04})});
box(-45.2,-3,.1,5,.06,0x9ca3af,{y:1.9,solid:false});for(let i=0;i<12;i++)box(-45.2,-5.2+i*.4,.1,.3,.9,new THREE.Color().setHSL(R(),.6,.5),{y:.95,solid:false});
box(-38,-6.4,3,.5,1,0,{mat:wd(30,1,1)});for(let i=0;i<5;i++)box(-39.2+i*.6,-6.4,.35,.2,.15,new THREE.Color().setHSL(R(),.5,.5),{y:1,solid:false});
items.push({x:-41,z:-5.5,r:2.8,label:()=>'👗 try on outfits',fn(){items[2].fn()}},{x:-41,z:-3.5,r:2.2,label:()=>'💇 restyle hair',fn(){items[3].fn()}});
/* game room */
box(-28,9,5,2.6,.9,0,{mat:wd(30,2,1),r:.08});box(-28,9,4.4,2,.04,0,{y:.9,solid:false,mat:FAB(0x15803d)});for(let i=0;i<7;i++)ball(-29+R()*2,.96,8.4+R()*1.2,.07,new THREE.Color().setHSL(R(),.8,.5));
const scr2=box(-20,13.85,6,.15,3,0,{y:.6,solid:false,m:{color:0x050505,emissive:0x000000,roughness:.2}});box(-20,13.6,6.5,.5,.5,0,{mat:wd(30,1,1)});
box(-20,11.5,5,1.2,.5,0,{mat:FAB(0x6366f1),r:.2});box(-20,10.9,5,.35,1.1,0,{solid:false,mat:FAB(0x6366f1),r:.15});
bean(-40,9,0xf472b6);bean(-37.5,10.3,0x38bdf8);bean(-43,11,0xfbbf24);
box(-44,6,.9,1,1.9,0x7c2d12,{r:.08});box(-43.52,6,.04,.7,.5,0,{y:1.1,solid:false,m:{color:0x000000,emissive:0x84cc16,emissiveIntensity:.9}});
let gOn=false;
items.push({x:-28,z:9,r:3.2,label:()=>'🎱 play pool',fn(){beep(450,.1,.06);say(pick(['you sink the 8 ball','a perfect break','so close, try again']))},label2:()=>'🏆 try a trick shot',fn2(){beep(700,.15,.06);say('what a trick shot')}},
{x:-20,z:11.5,r:4,label:()=>gOn?'🎮 turn off the console':'🎮 play video games',fn(){gOn=!gOn;beep(350,.15);say(gOn?'you boot up a racing game':'console off')}},
{x:-44,z:6,r:2,label:()=>'🐍 play Snake',fn(){openGame('snake')},label2:()=>'🪙 insert coin',fn2(){beep(1400,.1,.08,'square');say('ching! one credit')}},
{x:-39,z:10,r:3.5,label:()=>'🫘 relax on the bean bags',fn(){say('so squishy and comfy')}});
anim.push(t=>{if(gOn)scr2.material.emissive.setHSL((t*.3)%1,.8,.4);else scr2.material.emissive.setHex(0)});
/* snake mini game */
window.snakeGame=function(){cancelAnimationFrame(gloop);gc.style.display='block';gtitle.textContent='Snake';const g=gc.getContext('2d'),C=15,RW=20,S=24;
 let sn=[[7,10],[6,10],[5,10]],dir=[1,0],nd=[1,0],food=[3,4],pts=0,tm=0,over=false,last=performance.now();
 const setD=(x,y)=>{if(x!==-dir[0]||y!==-dir[1])nd=[x,y]};
 gKeyHook=(k,d)=>{if(!d)return;if(k==='arrowleft'||k==='a')setD(-1,0);if(k==='arrowright'||k==='d')setD(1,0);if(k==='arrowup'||k==='w')setD(0,-1);if(k==='arrowdown'||k==='s')setD(0,1)};
 gbody.innerHTML='<div style="display:flex;gap:6px;justify-content:center;margin-top:8px"><button id="sl">◀</button><button id="su">▲</button><button id="sd">▼</button><button id="sr">▶</button></div>';
 document.getElementById('sl').onclick=()=>setD(-1,0);document.getElementById('su').onclick=()=>setD(0,-1);document.getElementById('sd').onclick=()=>setD(0,1);document.getElementById('sr').onclick=()=>setD(1,0);
 const step=now=>{tm+=now-last;last=now;if(tm>120){tm=0;dir=nd;const h=[sn[0][0]+dir[0],sn[0][1]+dir[1]];if(h[0]<0||h[1]<0||h[0]>=C||h[1]>=RW||sn.some(s=>s[0]===h[0]&&s[1]===h[1]))over=true;else{sn.unshift(h);if(h[0]===food[0]&&h[1]===food[1]){pts++;beep(900,.08,.06);food=[Math.floor(R()*C),Math.floor(R()*RW)]}else sn.pop()}}
  g.fillStyle='#0f0b1f';g.fillRect(0,0,360,480);g.fillStyle='#ef4444';g.fillRect(food[0]*S+3,food[1]*S+3,S-6,S-6);sn.forEach((s,i)=>{g.fillStyle=i?'#22c55e':'#86efac';g.fillRect(s[0]*S+1,s[1]*S+1,S-2,S-2)});gscore.textContent='score '+pts;
  if(over){g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,0,360,480);g.fillStyle='#fff';g.font='28px system-ui';g.textAlign='center';g.fillText('game over: '+pts,180,230);gbody.innerHTML='<button id="again" style="margin-top:10px">play again</button>';document.getElementById('again').onclick=window.snakeGame;return}
  gloop=requestAnimationFrame(step)};
 gloop=requestAnimationFrame(step)};
/* driving controls */
const DR=window.DR={g:0,b:0,s:0,cock:false},whl=document.getElementById('wheel');let wdg=0,drag=false,a0=0,w0=0;
const ang=e=>{const r=whl.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI};
whl.addEventListener('pointerdown',e=>{drag=true;a0=ang(e);w0=wdg;whl.setPointerCapture(e.pointerId);e.preventDefault()});
whl.addEventListener('pointermove',e=>{if(!drag)return;let d=ang(e)-a0;if(d>180)d-=360;if(d<-180)d+=360;wdg=clamp(w0+d,-120,120)});
['pointerup','pointercancel'].forEach(ev=>whl.addEventListener(ev,()=>{drag=false}));
[['pGas','g'],['pBrake','b']].forEach(a=>{const b=document.getElementById(a[0]);b.addEventListener('pointerdown',e=>{e.preventDefault();DR[a[1]]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>{DR[a[1]]=0}))});
document.getElementById('bView').onclick=()=>{DR.cock=!DR.cock};document.getElementById('bRadio').onclick=()=>{ctx();toggleMusic()};
addEventListener('keydown',e=>{if(driving&&e.key.toLowerCase()==='v')DR.cock=!DR.cock});
anim.push((t,dt)=>{document.body.classList.toggle('drv',driving);if(!drag)wdg*=Math.max(0,1-7*dt);DR.s=-wdg/90;whl.style.transform='rotate('+wdg+'deg)';if(!driving){DR.g=0;DR.b=0}});
/* minimap */
const mc=document.getElementById('mini'),mg=mc.getContext('2d');
anim.push(()=>{const px=driving?pcar.x:P.x,pz=driving?pcar.z:P.z,s=.45,W=mc.width,H=mc.height;mg.fillStyle='#46703a';mg.fillRect(0,0,W,H);mg.drawImage(city.map,(city.mapX-px)*s+W/2,(city.mapZ-pz)*s+H/2,city.map.width*s,city.map.height*s);mg.fillStyle='#d9d2c5';mg.fillRect((-46-px)*s+W/2,(-7-pz)*s+H/2,92*s,21*s);mg.fillStyle='#ef4444';mg.beginPath();mg.arc((pcar.x-px)*s+W/2,(pcar.z-pz)*s+H/2,4,0,7);mg.fill();mg.fillStyle='#fff';mg.beginPath();mg.arc(W/2,H/2,4,0,7);mg.fill()});
/* traffic lights */
{const ni=RXs.length*RZs.length*2,pm=new THREE.InstancedMesh(new THREE.CylinderGeometry(.06,.07,3.6,6),M(0x2b2f3a),ni),hm=new THREE.InstancedMesh(new THREE.BoxGeometry(.3,.9,.3),M(0x15171c),ni),lm=new THREE.InstancedMesh(new THREE.SphereGeometry(.09,8,6),new THREE.MeshBasicMaterial({color:0xffffff}),ni*3),mm=new THREE.Matrix4(),cc=new THREE.Color();let a=0,b=0;
 for(const xr of RXs)for(const zr of RZs)for(const s of[1,-1]){const x=xr+s*6.6,z=zr-s*6.6,lit=Math.floor(R()*3);mm.setPosition(x,1.8,z);pm.setMatrixAt(a,mm);mm.setPosition(x,3.9,z);hm.setMatrixAt(a++,mm);for(let k=0;k<3;k++){mm.setPosition(x,4.2-k*.3,z+(s>0?.17:-.17));lm.setMatrixAt(b,mm);lm.setColorAt(b++,cc.setHex(k===lit?[0xff3b30,0xffcc00,0x34c759][k]:0x222222))}}
 scene.add(pm,hm,lm)}
})();
/* ---------- input & loop ---------- */
const keys={w:0,a:0,s:0,d:0},map={arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const k=e.key.toLowerCase();if(k==='g'&&!gameOpen){toggleGfx();return}if(gameOpen){if(k==='escape')closeGame();else if(gKeyHook)gKeyHook(k,1);e.preventDefault();return}if(k==='q'){drop();return}if(k==='e'||k===' '||k==='enter'){doAct();e.preventDefault();return}if(k==='f'){doAct2();return}const m=map[k]||k;if(m in keys)keys[m]=1});
addEventListener('keyup',e=>{const k=e.key.toLowerCase(),m=map[k]||k;if(gameOpen&&gKeyHook)gKeyHook(k,0);if(m in keys)keys[m]=0});
document.querySelectorAll('.pad button').forEach(b=>{const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=0))});
function blocked(x,z,pad){pad=pad||0;if(z<-6.6||(z<13.9?(x<-45.6||x>45.6):(x<-LIM.x||x>LIM.x||z>LIM.z)))return true;for(const c of colliders)if(x>c.x1-pad+.2&&x<c.x2+pad-.2&&z>c.z1-pad+.2&&z<c.z2+pad-.2)return true;return false}
addEventListener('resize',resize);resize();
const clock=new THREE.Clock();let walkT=0;camera.position.set(P.x,10,P.z+7);
/* ===== cameras, realistic avatar, car effects, graphics panel ===== */
let camYaw=0,camPitch=.92,moveYaw=0,moveOn=false,orbit=0,wasOut=false,camD=10.5,lookY=0,dragging=null;
const cv0=renderer.domElement;
cv0.addEventListener('pointerdown',e=>{dragging=[e.clientX,e.clientY];cv0.setPointerCapture(e.pointerId)});
cv0.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-dragging[0],dy=e.clientY-dragging[1];dragging=[e.clientX,e.clientY];orbit=4;if(driving||P.z>15){camYaw-=dx*.006;camPitch=clamp(camPitch+dy*.004,.04,1.2)}});
['pointerup','pointercancel'].forEach(k=>cv0.addEventListener(k,()=>{dragging=null}));
const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
// pull the camera in when a building or tree-lined wall is between it and the target
function clearCam(tx,ty,tz){let x=camera.position.x,y=camera.position.y,z=camera.position.z;for(let i=0;i<8;i++){let hit=false;for(const b of bld)if(Math.abs(b.x1-x)<40&&Math.abs(b.z1-z)<40&&segHit(b,x,y,z,tx,ty,tz)){hit=true;break}if(!hit)break;x+=(tx-x)*.2;y+=(ty-y)*.2;z+=(tz-z)*.2}camera.position.set(x,Math.max(y,groundY(x,z)+.35),z)}
function walkCam(dt,moving){
 const out=P.z>15;camera.fov=50;if(out!==wasOut){wasOut=out;orbit=0;if(out)camPitch=.3}
 const k=1-Math.exp(-dt*4);
 if(out){orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging){if(P.z<24&&!moving)camYaw=turn(camYaw,Math.PI,k*.5);else if(moving)camYaw=turn(camYaw,me.rotation.y+Math.PI,k*.16);camPitch+=(.27-camPitch)*k*.3}}
 else{camYaw=turn(camYaw,0,k);camPitch+=(.96-camPitch)*k}
 camD+=((out?6.6:12.2)-camD)*k;lookY+=((out?1.35:0)-lookY)*k;
 const c=Math.cos(camPitch)*camD,gy=groundY(P.x,P.z);camera.position.set(P.x+Math.sin(camYaw)*c,gy+lookY+Math.sin(camPitch)*camD,P.z+Math.cos(camYaw)*c);
 if(out)clearCam(P.x,gy+1.3,P.z);camera.lookAt(P.x,gy+lookY,P.z)}
let chase=null;
function chaseCam(dt,fx,fz){const k=1-Math.exp(-dt*5);orbit=Math.max(0,orbit-dt);const back=pcar.h+Math.PI;if(chase===null){camYaw=back;chase=1;camPitch=.2}if(!orbit&&!dragging){camYaw=turn(camYaw,back,k);camPitch+=(.2-camPitch)*k}
 const D=6.4+Math.abs(pcar.v)*.05,c=Math.cos(camPitch)*D;camera.fov+=(50+Math.abs(pcar.v)*.45-camera.fov)*k;camera.fov=Math.round(camera.fov*4)/4;
 camera.position.set(pcar.x+Math.sin(camYaw)*c,pcar.y+1+Math.sin(camPitch)*D,pcar.z+Math.cos(camYaw)*c);clearCam(pcar.x,1.2,pcar.z);camera.lookAt(pcar.x+fx*1.5,pcar.y+.95,pcar.z+fz*1.5)}
/* realistic Arwa: the outfit button swaps between the realistic looks */
let real=null,realI=0;const RN=['Female_Adult_01','Female_Adult_05','Female_Adult_09','Female_Adult_13','Business_Female_02'],reals={};
function setReal(on){if(real)real.g.visible=false;real=on?(reals[RN[realI]]??=person(RN[realI])):null;if(real){real.g.visible=true;me.add(real.g)}girl.g.visible=!on;document.getElementById('bReal').textContent=on?'🧱 blocky me':'🧍 realistic me'}
document.getElementById('bReal').onclick=()=>{setReal(!real);say(real?'realistic look on. change outfit in your wardrobe for more looks':'back to your blocky self')};
{const f=items[2].fn;items[2].fn=()=>{if(real){realI=(realI+1)%RN.length;setReal(true);beep(800,.15);say('new look')}else f()}}
let lx=0,lz=0;function updateMe(dt){if(!real)return;const v=Math.hypot(P.x-lx,P.z-lz)/Math.max(dt,.001);lx=P.x;lz=P.z;real.update(dt,v>.5?1:0,1.9)}
/* exhaust smoke and hot air around the car, splashes near water */
const exh=[-.45,.45].map(o=>{const s={pos:new THREE.Vector3(),r:.045,h:1.0,dens:1.2,phase:o,on:false};gfx.smoke.push(s);return{o,s}}),hot={pos:new THREE.Vector3(),r:.8,h:1.5,k:.55,on:false},hood={pos:new THREE.Vector3(),r:1,h:.9,k:.3,on:false};gfx.heat.push(hot,hood);
function heroFx(){const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(!driving)chase=null;for(const e of exh){e.s.on=driving;e.s.dens=.35+1.5*Math.max(0,1-Math.abs(pcar.v)/9);e.s.pos.set(pcar.x-fx*2.1+fz*e.o,pcar.y+.3,pcar.z-fz*2.1-fx*e.o)}hot.on=hood.on=driving;hot.pos.set(pcar.x-fx*2.35,pcar.y+.2,pcar.z-fz*2.35);hood.pos.set(pcar.x+fx*1.3,pcar.y+.7,pcar.z+fz*1.3)}
/* graphics panel */
const GN={shadows:'cascaded shadow maps',reflections:'dynamic reflections',water:'ripple simulation',pom:'parallax occlusion mapping',flake:'metal flake paint',leaf:'leaf translucency',godrays:'god rays',smoke:'volumetric smoke',haze:'heat haze',blur:'motion blur (per object)',bloom:'glow'},gp=document.getElementById('gfxp');
gp.innerHTML=Object.entries(GN).map(([k,n])=>`<label><input type="checkbox" data-k="${k}" checked> ${n}</label>`).join('')+'<small id="gst"></small>';
gp.addEventListener('change',e=>{FX[e.target.dataset.k]=e.target.checked?1:0});
const toggleGfx=()=>{gp.style.display=gp.style.display==='block'?'none':'block'};document.getElementById('bGfx').onclick=toggleGfx;
setInterval(()=>{if(gp.style.display==='block')document.getElementById('gst').textContent=Math.round(1000/gfx.frameMs)+' fps, '+Math.round(gfx.scale*100)+'% resolution, town #'+SEED},500);
document.getElementById('bTown').onclick=()=>{location.search='?seed='+Math.floor(Math.random()*1e6)};
window.__game={P,pcar,gfx,FX,camera,renderer,scene,city,keys,items,setNight,setReal,enterCar,exitCar,view:(y,p)=>{camYaw=y;camPitch=p;orbit=99},get driving(){return driving}};

function frame(){requestAnimationFrame(frame);
 const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
 const nm=gameOpen||driving;let dx=nm?0:keys.d-keys.a,dz=nm?0:keys.s-keys.w;const moving=dx||dz;
 if(moving){const l=Math.hypot(dx,dz);if(!moveOn){moveOn=true;moveYaw=camYaw}{const c=Math.cos(moveYaw),q=Math.sin(moveYaw),a=dx;dx=a*c+dz*q;dz=dz*c-a*q}dx=dx/l*4.2*dt;dz=dz/l*4.2*dt;if(!blocked(P.x+dx,P.z))P.x+=dx;if(!blocked(P.x,P.z+dz))P.z+=dz;me.rotation.y=Math.atan2(dx,dz);walkT+=dt*11;dancing=0}else{walkT=0;moveOn=false}
 let sw=moving?Math.sin(walkT)*.6:0;
 if(dancing>0){dancing-=dt;me.rotation.y+=dt*6;sw=Math.sin(t*14)*.8;armL.rotation.z=-1.2;armR.rotation.z=1.2}else{armL.rotation.z=0;armR.rotation.z=0}
 legL.rotation.x=sw;legR.rotation.x=-sw;if(!dancing>0){armL.rotation.x=-sw;armR.rotation.x=sw}
 me.position.set(P.x,groundY(P.x,P.z)+((moving||dancing>0)?Math.abs(Math.sin(walkT||t*14))*.06:0),P.z);
 /* pets wander */
 for(const p of pets){const g=p.g;p.t+=dt;let mv=0;
  if(p.wait>0)p.wait-=dt;else{const ddx=p.tx-g.position.x,ddz=p.tz-g.position.z,d=Math.hypot(ddx,ddz);
   if(d<.15){p.wait=1+R()*4;p.tx=clamp(g.position.x+(R()-.5)*7,-9,9);p.tz=clamp(g.position.z+(R()-.5)*7,-6,12.5)}
   else{const nx=g.position.x+ddx/d*p.speed*dt,nz=g.position.z+ddz/d*p.speed*dt;
    if(!blocked(nx,nz,-.1)){g.position.x=nx;g.position.z=nz;mv=1;g.rotation.y+=(Math.atan2(-ddz,ddx)-g.rotation.y+Math.PI*3)%(Math.PI*2)*0+0;g.rotation.y=Math.atan2(-ddz,ddx)}else{p.wait=.3;p.tx=g.position.x+(R()-.5)*4;p.tz=g.position.z+(R()-.5)*4}}}
  p.legs.forEach((l,i)=>l.rotation.z=mv?Math.sin(p.t*10*Math.min(p.speed,2)+(i%2?0:Math.PI))*.7:0);
  p.tail.rotation.y=Math.sin(p.t*8)*.5;g.position.y=mv&&p.name==='Hop'?Math.abs(Math.sin(p.t*9))*.12:0;p.head.rotation.z=mv?0:Math.sin(p.t*1.5)*.08}
 parrot.position.y=.95+Math.sin(t*3)*.01;parrot.rotation.y=Math.sin(t*.6)*.5;
 fish.forEach((f,i)=>{const a=t*(.6+i*.2)+i*2;f.position.set(-1.5+Math.cos(a)*.65,.95+Math.sin(a*1.3)*.18+i*.05,6.2+Math.sin(a)*.22);f.rotation.y=-a+Math.PI/2*(Math.sin(a)>0?1:-1)*0-Math.PI/2*0+Math.PI})
 if(!driving)walkCam(dt,!!moving);
 if(tvOn)tv.material.emissive.setHSL((t*(.1+tvCh*.15))%1,.7,.4+.1*Math.sin(t*5));
 lapScr.material.emissiveIntensity=.4+Math.sin(t*2)*.15;
 let best=null,bd=1e9;for(const it of items){if(it.held)continue;const q=ipos(it),d=Math.hypot(P.x-q.x,P.z-q.z)-(it.bias||(it.pick?.5:0));if(d<it.r&&d<bd){bd=d;best=it}}
 near=best;if(best){act.style.display='inline-block';act.textContent=best.label()+' (E)';if(best.fn2){act2.style.display='inline-block';act2.textContent=best.label2()+' (F)'}else act2.style.display='none'}else{act.style.display='none';act2.style.display='none'}
 anim.forEach(f=>f(t,dt));gfx.focus.set(P.x,1,P.z);gfx.render(dt,t)}
frame();
