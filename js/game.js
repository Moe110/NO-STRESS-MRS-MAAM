// The game itself: Arwa's house, pets, mini-games and driving. Ported from original.html onto the new renderer.
import { THREE, POOL, HOUSE, U as MU, QUAL } from './materials.js';
import { scene, camera, renderer, gfx, vLight, resize, FX } from './gfx.js';
import { scatter, defineKinds, cull } from './assets.js';
import { heroCar } from './suv.js';
import { hero, LOOKS } from './avatar.js';
import { surf, uvBox, place, shelfBooks, sideBooks, finish, updateHouse, relight, roof, ROOMS, roomAt, occlusion } from './house.js';
import { pet } from './pets.js';
import { ic } from './icons.js';
import { buildCity, outdoors, RXs, RZs, LIM, groundY, SEED, seaside, deckAt, solids } from './city.js';
import { addWater, splash } from './water.js';
import { makeTraffic } from './traffic.js';
import { sky, listeners } from './sky.js';
import { save, keep } from './save.js';
import { vehicle } from './vehicle.js';
import { life } from './life.js';
import { ctx, beep, noise, chime, coin, engine, rain as rainSound, radio, hush, setVolume } from './audio.js';
import { buildMansion, floorAt, blocked2, showMansion, roomAt2, NAMES2, F1, F2, M2 } from './mansion.js';
import { inPool as inPool0, bed, burst, ripplePool, wetSpot, drip, addFloat, removeFloat, swimmer, floats } from './pool.js';

const NAME="Arwa";
// the mansion stands on top of the garden level, so most questions about a place also need a height
const isUp=()=>P.y>2.6&&P.z<30,inPool=(x,z)=>!isUp()&&inPool0(x,z);
// filled in by life.js: panels, garage, build mode and so on
const hooks={},G={lock:false,script:null,hooks};const panelOpen=()=>!!hooks.panelOpen?.(),openGarage=()=>hooks.garage?.();
const R=Math.random,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pick=a=>a[Math.floor(R()*a.length)];
document.getElementById('stage').appendChild(renderer.domElement);
/* ---------- procedural texture mapping ---------- */
function tex(w,h,draw,rx,ry,srgb){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);t.anisotropy=8;if(srgb!==false)t.colorSpace=THREE.SRGBColorSpace;return t}
const speck=(g,w,h,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${R()<.5?0:255},${R()<.5?0:255},${R()<.5?0:255},${a})`;g.fillRect(R()*w,R()*h,1+R()*2,1+R()*2)}};
function wood(base,rx,ry){const T=tex(512,512,(g,w,h)=>{const n=8;for(let i=0;i<n;i++){const l=base+(R()-.5)*12;g.fillStyle=`hsl(28,${38+R()*10}%,${l}%)`;g.fillRect(0,i*h/n,w,h/n);
 for(let k=0;k<40;k++){g.strokeStyle=`rgba(60,30,10,${.05+R()*.1})`;g.beginPath();const y=i*h/n+R()*h/n;g.moveTo(0,y);for(let x=0;x<=w;x+=32)g.lineTo(x,y+Math.sin(x*.03+k)*1.8);g.stroke()}
 g.fillStyle='rgba(30,15,5,.55)';g.fillRect(0,i*h/n,w,2)}for(let i=0;i<3;i++){g.fillRect(R()*w,0,2,h)}},rx,ry);return T}
const tileT=(rx,ry)=>null;const carpetT=(c)=>c;
const lin=c=>new THREE.Color(c);
const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.7},o||{}));
// fabrics pick a weave from their colour; everything is a real scanned surface tinted in the shader
const PI2=Math.PI/2;
const FAB=(c,k)=>surf(['velour_velvet','rough_linen','poly_wool_herringbone'][k??(new THREE.Color(c).getHSL({h:0,s:0,l:0}).s>.45?0:1)],k===2?.45:.6,{color:c,normal:1.2});
const WOOD=(b)=>surf('laminate_floor_02',1.6,{color:new THREE.Color().setHSL(.075,.28,Math.min(.92,.2+b*.0115)).getHex(),rough:.85});
const CARPET=c=>surf('curly_teddy_natural',.9,{color:c,normal:1.6});
const FLOOR={oak:()=>surf('laminate_floor_02',2.6,{planar:1,rough:.62,color:0xf2dcc0}),parquet:()=>surf('herringbone_parquet',2.2,{planar:1,rough:.6,color:0xf0dcc4}),marble:()=>surf('marble_01',2.2,{planar:1,rough:.42,color:0xf2eee8}),deck:()=>surf('large_floor_tiles_02',2.4,{planar:1,rough:.6,color:0xe6ddd0,hole:1})};
const STONE=(c=0xf4f1ec)=>surf('marble_01',3.1,{color:c,rough:.4,normal:.3});
/* ---------- sculpted geometry ---------- */
function rgeo(w,h,d,r){r=Math.min(r,w/2,h/2,d/2);const g=new THREE.BoxGeometry(w,h,d,8,8,8),p=g.attributes.position,hx=w/2-r,hy=h/2-r,hz=d/2-r;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ix=clamp(x,-hx,hx),iy=clamp(y,-hy,hy),iz=clamp(z,-hz,hz),dx=x-ix,dy=y-iy,dz=z-iz,l=Math.hypot(dx,dy,dz)||1;p.setXYZ(i,ix+dx/l*r,iy+dy/l*r,iz+dz/l*r)}
 g.computeVertexNormals();return g}
const colliders=[],statics=[];const st=(m,dyn)=>{if(dyn)m.userData.dyn=1;statics.push(m);return m};
function box(cx,cz,w,d,h,c,o){o=o||{};const y=o.y||0;const m=st(new THREE.Mesh(o.r?rgeo(w,h,d,o.r):new THREE.BoxGeometry(w,h,d),o.mat||M(c,o.m)),o.dyn);if(m.material.userData.size)uvBox(m.geometry,m.material.userData.size);
 m.position.set(cx,y+h/2,cz);m.castShadow=true;m.receiveShadow=true;scene.add(m);
 if(o.solid!==false&&!o.y)colliders.push({x1:cx-w/2-.25,x2:cx+w/2+.25,z1:cz-d/2-.25,z2:cz+d/2+.25});return m}
function lathe(pts,x,y,z,mat,dyn){const m=st(new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),24),mat),dyn);m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m}
function ball(x,y,z,r,c,o,dyn){const m=st(new THREE.Mesh(new THREE.SphereGeometry(r,18,14),M(c,o)),dyn);m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m}
function plane(cx,cz,w,d,mat,y,dyn){const m=st(new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat),dyn);if(mat.userData.size){const u=m.geometry.attributes.uv;for(let i=0;i<4;i++)u.setXY(i,(u.getX(i)*w+cx)/mat.userData.size,(u.getY(i)*d-cz)/mat.userData.size)}m.rotation.x=-Math.PI/2;m.position.set(cx,y,cz);m.receiveShadow=true;scene.add(m);return m}
const wallMat=surf('painted_plaster_wall',2.4,{color:0xf4ebdf,wall:1,normal:.45}),trim=M(0xfaf7f2,{roughness:.45});const solid=(x,z,w,d)=>colliders.push({x1:x-w/2-.2,x2:x+w/2+.2,z1:z-d/2-.2,z2:z+d/2+.2});
// a real table: top, apron and four legs
function table(x,z,w,d,h,mat,o={}){box(x,z,w,d,.045,0,{y:h-.045,solid:false,mat,r:.012});box(x,z,w-.16,d-.16,.07,0,{y:h-.115,solid:false,mat});for(const a of[-1,1])for(const b of[-1,1])box(x+a*(w/2-.07),z+b*(d/2-.07),.06,.06,h-.045,0,{solid:false,mat});if(!o.free)solid(x,z,w,d)}
function shelf(x,z,w,d,h,n,mat,face=1){for(const a of[-1,1])box(x+a*(w/2-.02),z,.04,d,h,0,{solid:false,mat});box(x,z-face*(d/2-.01),w,.02,h,0,{solid:false,mat});for(let i=0;i<=n;i++){const y=.05+i*(h-.08)/n;box(x,z,w-.04,d,.03,0,{y,solid:false,mat});if(i<n)shelfBooks(x-w/2+.05,x+w/2-.05,y+.03,z+face*.02,face,Math.min(.33,(h-.08)/n-.06))}solid(x,z,w,d)}
function wall(x1,z1,x2,z2,h){const X=(x1+x2)/2,Z=(z1+z2)/2,w=Math.abs(x2-x1)||.2,d=Math.abs(z2-z1)||.2;for(const s of[-1,1])if(w>d)box(X,Z+s*(d/2+.008),w,.016,.11,0,{solid:false,mat:trim});else box(X+s*(w/2+.008),Z,.016,d,.11,0,{solid:false,mat:trim});return box(X,Z,w,d,2.99,0,{mat:wallMat})}
function leafPlant(x,z,pot,k){place('brass_vase_01',x,0,z,R()*6,.62*(k||1),{sy:.72,tint:pot});const g=plantAt(x,.29*(k||1),z,.8*(k||1));colliders.push({x1:x-.4,x2:x+.4,z1:z-.4,z2:z+.4});return g}
function plantAt(x,y,z,k){scatter('flower',x,y,z,1.35*k,R()*6.283,1);scatter('flower',x+.05,y,z-.04,1.1*k,R()*6.283,.9)}

/* ---------- house ---------- */
defineKinds();
plane(0,0,20,14,FLOOR.oak(),0);
plane(-6.5,-3.5,7,7,CARPET(0xe9d6cf),.01);
plane(6.5,-3.5,7,7,FLOOR.marble(),.01);
wall(-10,-7,10,-7,3);wall(-10,-7,-10,.2,3);wall(-10,2.2,-10,7,3);wall(10,-7,10,-2.4,3);wall(10,-.4,10,7,3);

for(const[x,z,w,d]of[[-10,1.2,.2,2],[10,-1.4,.2,2],[10,10.5,.2,2]])box(x,z,w,d,.64,0,{y:2.35,solid:false,mat:wallMat});
wall(-3,-7,-3,-4.5);wall(-3,-2.5,-3,0);wall(-10,0,-3,0);wall(3,-7,3,-4.5);wall(3,-2.5,3,0);
for(const x of[-3,3])box(x,-3.5,.2,2,.89,0,{y:2.1,solid:false,mat:wallMat});
for(const x of[-3,3])for(const z of[-4.5,-2.5])box(x,z,.26,.07,2.1,0,{solid:false,mat:trim});
const screens=[];function screen(mesh,hue){const c=document.createElement('canvas');c.width=320;c.height=180;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=mesh.material;m.emissiveMap=t;m.emissive.setHex(0);const o={on:false,kind:0,hue,last:0,x:mesh.position.x,z:mesh.position.z,set(v){o.on=v;m.emissive.setHex(v?0xffffff:0);m.emissiveIntensity=1.1},draw(t0){const g=c.getContext('2d'),h=(o.hue+o.kind*67)%360,s=t0*(18+o.kind*9);const k=g.createLinearGradient(0,0,0,150);k.addColorStop(0,`hsl(${h+20},38%,30%)`);k.addColorStop(1,`hsl(${h-150},62%,72%)`);g.fillStyle=k;g.fillRect(0,0,320,180);g.fillStyle='#fff3d8';g.beginPath();g.arc(230-(t0*2)%60,62,15,0,7);g.fill();for(let i=0;i<4;i++){g.fillStyle=`hsl(${h+i*8},${26+i*5}%,${52-i*12}%)`;g.beginPath();g.moveTo(0,180);for(let x=0;x<=320;x+=5){const q=(x+s*(.25+i*.55))*.017;g.lineTo(x,84+i*21+Math.sin(q*(1+i*.3))*13+Math.sin(q*2.7+i)*6)}g.lineTo(320,180);g.fill()}
 g.fillStyle='#1b1613';const bx=140+Math.sin(t0*.6)*46,by=134+Math.sin(t0*7)*1.6;g.beginPath();g.ellipse(bx,by,12,5.5,0,0,7);g.arc(bx+11,by-7,4.4,0,7);g.fill();for(const l of[-8,-3,4,8])g.fillRect(bx+l+Math.sin(t0*9+l)*2.4,by+2,2,10);g.fillStyle='#0b0908';g.fillRect(0,0,320,14);g.fillRect(0,166,320,14);t.needsUpdate=true}};screens.push(o);return o}
const cv=document.createElement('canvas');cv.width=512;cv.height=128;const gg=cv.getContext('2d');
gg.fillStyle='#2b2622';gg.fillRect(0,0,512,128);gg.strokeStyle='#c9a86a';gg.lineWidth=3;gg.strokeRect(10,10,492,108);gg.fillStyle='#efe3cb';gg.font='500 52px Georgia,serif';gg.textAlign='center';gg.textBaseline='middle';gg.fillText(NAME+'’s room',256,66);
const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.45),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv)}));sign.position.set(-2.88,2.35,-3.5);sign.rotation.y=Math.PI/2;scene.add(sign);
const winMat=M(0x9ad1ff,{emissive:0x7ab8ff,emissiveIntensity:.6});
const win=new THREE.Mesh(new THREE.PlaneGeometry(3,1.5),winMat);win.position.set(0,1.7,-6.88);win.userData.sky=1;scene.add(win);
box(0,-6.85,3.3,.1,.12,0xffffff,{y:2.5,solid:false});box(0,-6.85,3.3,.1,.12,0xffffff,{y:.9,solid:false});
const curt=[-1,1].map(s=>{const g=new THREE.PlaneGeometry(.95,2.45,60,1),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*46)*.045+Math.sin(p.getX(i)*19)*.02);g.computeVertexNormals();const c=new THREE.Mesh(g,surf('rough_linen',.7,{color:0xcbbfd8,side:2}));c.position.set(s*1.9,1.28,-6.72);c.castShadow=c.receiveShadow=true;scene.add(c);c.userData.x=s*1.9;return c});

/* bedroom */
place('GothicBed_01',-8.3,0,-5.55,0,1.28);solid(-8.3,-5.55,1.95,2.6);
place('throw_pillows_01',-8.35,.86,-6.35,0,1.15,{tint:0xffd9ea});
place('ClassicNightstand_01',-6.5,0,-6.62,0,.95);solid(-6.5,-6.6,.55,.42);
const shadeM=M(0xfff1c9,{emissive:0xffd98a,emissiveIntensity:.9,side:THREE.DoubleSide,roughness:.9});
lathe([[.001,0],[.07,0],[.075,.015],[.018,.04],[.014,.2],[.001,.2]],-6.6,.665,-6.66,M(0xb08d4a,{metalness:.9,roughness:.3}));
const lampBulb=lathe([[.15,0],[.1,.2],[.098,.2],[.148,0]],-6.6,.82,-6.66,shadeM,1);
place('alarm_clock_01',-6.36,.665,-6.6,.3);place('round_spectacles',-6.42,.685,-6.46,2.6);
const lampLight=vLight(0xffd9a0,1,9);lampLight.position.set(-6.6,1.1,-6.45);
/* wardrobe with panelled doors */
box(-4.3,-6.56,2,.66,2.35,0,{mat:WOOD(62)});for(let i=0;i<4;i++){const x=-5.05+i*.5;box(x,-6.215,.47,.025,2.2,0,{y:.08,solid:false,mat:WOOD(70),r:.01});box(x,-6.2,.33,.02,.9,0,{y:.2,solid:false,mat:WOOD(64),r:.008});box(x,-6.2,.33,.02,.9,0,{y:1.25,solid:false,mat:WOOD(64),r:.008});ball(x+(i%2?-.18:.18),1.15,-6.18,.017,0xb08d4a,{metalness:.9,roughness:.25})}
/* packing for a trip: suitcase, hat, camera, postcards from the last one */
place('vintage_suitcase',-3.65,0,-5.3,-1.2,.7);solid(-3.7,-5.3,.5,.9);place('fishermans_hat',-4.6,2.38,-6.5,.5);place('postcard_set_01',-9.68,1.55,-2.05,PI2,.95);
table(-9.35,-1.8,1,1.9,.76,WOOD(58));place('classic_laptop',-9.45,.76,-1.75,PI2,.8);const lapScr={material:{}};
place('desk_lamp_arm_01',-9.55,.85,-2.5,2.2,.8);place('stationery_supplies',-9.55,.83,-1.05,.6);place('binder_notebook',-9.1,.76,-1.2,1.9,.8);place('Camera_01',-9.2,.76,-2.35,1.2,.9);place('jug_01',-9.6,.76,-1.3,1,.45);
place('dining_chair_02',-8.45,0,-1.8,-PI2,1);solid(-8.45,-1.8,.4,.4);
box(-6,-.42,1.5,.46,.78,0,{mat:WOOD(66)});for(let i=0;i<2;i++)for(let k=0;k<2;k++){box(-6.36+i*.72,-.66,.66,.02,.33,0,{y:.06+k*.36,solid:false,mat:WOOD(74),r:.008});ball(-6.36+i*.72,.225+k*.36,-.68,.016,0xb08d4a,{metalness:.9,roughness:.25})}
place('ornate_mirror_01',-6,1.62,-.13,Math.PI,1.5);place('ceramic_vase_03',-6.55,.78,-.42,0,.8);place('standing_picture_frame_01',-5.5,.78,-.42,1.9,1);place('wicker_basket_01',-5.95,.78,-.42,.2,.6);
box(-6.4,-3.6,3.2,2.3,.02,0,{y:.012,solid:false,mat:CARPET(0xb9a7b4),r:.009});
place('hanging_picture_frame_02',-8.3,2.2,-6.89,0,1.3);place('fancy_picture_frame_01',-9.88,1.75,-4.2,PI2,1);
place('Ottoman_01',-7.3,0,-3.95,1.2,.75);solid(-7.3,-3.95,.5,.5);
const easel=box(-3.9,-.7,.3,.3,.1,0,{solid:false,mat:WOOD(50)});
for(const s of[-.22,.22])box(-3.75+s,-.45,.03,.03,1.5,0,{solid:false,mat:WOOD(50)});place('fancy_picture_frame_02',-3.75,1.2,-.5,Math.PI,.8);
for(let i=0;i<16;i++)ball(-9.6+i*.41,2.5+Math.sin(i*1.1)*.07,-6.87,.022,0xfde68a,{emissive:0xffc46b,emissiveIntensity:3});

/* kitchen */
const CAB=M(0x33413c,{roughness:.5}),BR=M(0xb08d4a,{metalness:.9,roughness:.28});
for(const[a,b]of[[3.3,7.25],[7.85,8.75]]){const w=b-a,x=(a+b)/2;box(x,-6.6,w,.62,.86,0,{mat:CAB});box(x,-6.58,w+.02,.68,.045,0,{y:.86,solid:false,mat:STONE(),r:.012});const n=Math.round(w/.56);for(let i=0;i<n;i++){const X=a+(i+.5)*w/n;box(X,-6.28,w/n-.03,.022,.6,0,{y:.06,solid:false,mat:CAB,r:.008});box(X,-6.28,w/n-.03,.022,.15,0,{y:.69,solid:false,mat:CAB,r:.008});box(X,-6.255,.14,.018,.014,0,{y:.765,solid:false,mat:BR})}}
place('electric_stove',7.55,0,-6.55,0,1.08);solid(7.55,-6.55,.55,.7);
box(5.3,-6.87,4,.03,.55,0,{y:.92,solid:false,mat:surf('long_white_tiles',.9,{color:0xe9efe9,rough:.5})});box(4.9,-6.72,2.6,.28,.035,0,{y:1.62,solid:false,mat:WOOD(48)});
place('vintage_microwave',4.05,.905,-6.6,0,.62);place('vintage_electric_kettle',6.95,.905,-6.6,.5,.82);place('wooden_cutting_board',5.6,.905,-6.5,.1);place('croissant',5.55,.945,-6.5,.6);place('croissant',5.7,.945,-6.46,2);
for(let i=0;i<6;i++)place(['ceramic_vase_01','jug_01','ceramic_vase_03','wooden_bowl_01','jug_01','wicker_basket_01'][i],3.8+i*.44,1.655,-6.72,i,.62);
box(6.5,-2,2.9,.9,.9,0,{mat:CAB});box(6.5,-2,3.2,1.15,.05,0,{y:.9,solid:false,mat:STONE(),r:.015});for(let i=0;i<5;i++)for(const s of[-1,1])box(5.34+i*.58,-2+s*.455,.54,.02,.78,0,{y:.06,solid:false,mat:CAB,r:.008});
box(9.32,-6.48,1.02,.84,2.05,0,{r:.03,m:{color:0xd8d9da,metalness:.75,roughness:.32}});box(9.32,-6.05,.98,.02,1.25,0,{y:.75,solid:false,r:.01,m:{color:0xe2e3e4,metalness:.75,roughness:.28}});box(9.32,-6.05,.98,.02,.62,0,{y:.08,solid:false,r:.01,m:{color:0xe2e3e4,metalness:.75,roughness:.28}});for(const y of[.95,.5])box(8.92,-6.01,.025,.04,y>.9?.8:.16,0,{y,solid:false,mat:BR});
for(const x of[4.35,5.3]){place('Ottoman_01',x,0,-3.15,x*3,.78,{tint:0xffc9b0});solid(x,-3.15,.5,.4)}
place('wooden_bowl_01',6.5,.95,-2,0,1.35);place('food_apple_01',6.44,1.0,-2.02,1);place('food_apple_01',6.57,1.0,-1.95,3,.95);place('food_lime_01',6.5,1.01,-2.09,2);place('food_kiwi_01',6.55,1.03,-2.03,.4);place('bananas',6.02,.98,-2.05,.5,.72);place('strawberry_chocolate_cake',7.1,.95,-2.1,.4,1.35);place('tea_set_01',5.45,.95,-2,.2,.62);
place('wall_clock',8.3,2.1,-6.88,0,1.5);place('potted_plant_04',7.95,.905,-6.7,0,.9);place('hanging_picture_frame_01',9.88,1.7,-4.6,-PI2,1);
const kLight=vLight(0xfff1dc,.6,10);kLight.position.set(6.5,2.6,-3);

/* living room */
box(-7.3,3.5,4.6,4,.022,0,{y:.004,solid:false,mat:CARPET(0xd9cbb8),r:.01});
place('modern_coffee_table_01',-7.7,0,3.5,0,1.08);solid(-7.7,3.5,.6,1.2);place('sofa_03',-5.35,0,3.5,-PI2,1.05,{tint:0xfff2e0});solid(-5.35,3.5,.9,2.8);
place('ArmChair_01',-7.4,0,5.75,2.7,1);solid(-7.4,5.75,.75,.75);place('mid_century_lounge_chair',-7.6,0,1.35,.35,.88);solid(-7.6,1.35,.8,.9);
place('gamepad',-7.62,.425,3.9,.7,.62);place('round_spectacles',-7.8,.44,3.2,1.1);place('jug_01',-7.66,.425,3.05,.3,.42);
box(-9.55,3.5,.46,2.5,.46,0,{mat:WOOD(34)});for(let i=0;i<3;i++)box(-9.31,2.67+i*.83,.02,.8,.38,0,{y:.04,solid:false,mat:WOOD(42),r:.008});
const tv=box(-9.76,3.5,.05,1.75,1,0,{y:.62,solid:false,dyn:1,m:{color:0x040405,emissive:0x000000,roughness:.08}});
const tvS=screen(tv,30);place('gaming_console',-9.5,.46,4.45,PI2,1);place('concrete_cat_statue',-9.5,.46,2.45,PI2+.4,1);place('potted_plant_04',-9.5,.46,2.75,0,1);
place('wooden_bookshelf_worn',9.55,0,2.35,-PI2,1);place('wooden_bookshelf_worn',9.55,0,3.78,-PI2,1);solid(9.6,3.05,.5,2.9);

for(const y of[.09,.39,.665,.965,1.265,1.665])for(const z of[2.35,3.78])sideBooks(z-.6,z+.6,y,9.56,y>1.6?.33:.24);
place('marble_bust_01',9.55,2.06,2.4,-PI2,.9);place('vintage_grandfather_clock_01',9.68,0,.55,-PI2,1);solid(9.7,.55,.4,.6);
table(5,4.6,2.4,1.2,.8,WOOD(52));[[3.55,4.6,PI2],[6.45,4.6,-PI2],[5,3.75,0],[5.6,3.78,.2],[4.6,5.5,Math.PI]].forEach(p=>place('dining_chair_02',p[0],0,p[1],p[2]));
place('ceramic_vase_01',5,.8,4.6,0,1);place('tea_set_01',4.45,.8,4.35,.1,.8);place('postcard_set_01',5.5,.61,4.75,0,.6,{rx:-PI2});
for(const[n,x,k]of[['hanging_picture_frame_01',-9.2,1.1],['fancy_picture_frame_02',-8.1,1],['hanging_picture_frame_03',-7.2,1.2],['hanging_picture_frame_02',-6.1,1.15],['fancy_picture_frame_01',-4.9,1.2],['hanging_picture_frame_03',-3.9,1]])place(n,x,1.62,.12,0,k);
place('wicker_basket_01',-4.3,0,1.1,.4,2.1);place('football',-3.6,0,1.6,.7,.8);place('vintage_suitcase',-9.6,0,.5,PI2,.55);
leafPlant(-9.2,6.2,0xb45309,1.3);const plant2=leafPlant(9.2,-3.4,0xe5e7eb,.9);
place('side_table_tall_01',1.5,0,0,0,1);place('boombox',1.5,.76,0,.25,.75);solid(1.5,0,.3,.3);
/* piano: glossy lacquer, real keys */
const PNO=new THREE.MeshPhysicalMaterial({color:0x08080a,roughness:.25,clearcoat:1,clearcoatRoughness:.03});
box(7.6,6.35,1.55,.5,1.2,0,{mat:PNO,r:.02});box(7.6,5.98,1.55,.4,.1,0,{y:.62,solid:false,mat:PNO,r:.015});for(const x of[6.88,8.32])box(x,5.86,.06,.08,.62,0,{solid:false,mat:PNO});
for(let i=0;i<36;i++)box(6.93+i*.0385,5.86,.036,.15,.02,0xf6f3ea,{y:.715,solid:false,m:{roughness:.2}});for(let i=0;i<35;i++)if(![2,6].includes(i%7))box(6.95+i*.0385,5.9,.018,.09,.03,0x0a0a0a,{y:.72,solid:false,m:{roughness:.25}});
box(7.6,6.1,.8,.02,.3,0,{y:.95,solid:false,mat:WOOD(80)});place('brass_vase_01',8.1,1.2,6.4,0,.4);place('standing_picture_frame_01',7.1,1.2,6.4,-1.3,1.1);table(7.6,5.25,.75,.32,.46,WOOD(24),{free:1});
/* aquarium */
box(-1.5,6.2,1.8,.8,.7,0,{mat:WOOD(30,1,1)});
box(-1.5,6.2,1.7,.7,.7,0x7dd3fc,{y:.7,solid:false,m:{transparent:true,opacity:.3,roughness:.05}});
box(-1.5,6.2,1.7,.7,.12,0xe7d3a0,{y:.7,solid:false});
place('ceramic_vase_03',-.75,.7,6.2,0,.7);
const fish=[0xfb923c,0x38bdf8,0xfacc15].map(c=>{const f=new THREE.Group();const b=new THREE.Mesh(new THREE.SphereGeometry(.08,10,8),M(c));b.scale.set(1.6,1,.6);f.add(b);const t=new THREE.Mesh(new THREE.ConeGeometry(.06,.12,3),M(c));t.rotation.z=Math.PI/2;t.position.x=-.16;f.add(t);scene.add(f);return f});

/* ---------- pets: see pets.js ---------- */
const pets=[];
function mkPet(o){const ref={},c=pet(o.kind,(x,z)=>ref.p?.sw?ref.p.g.position.y+.05*Math.sin(gfx.t*9+x*40+z*40):groundAt(x,z,ref.p?.y??F1));c.g.position.set(o.x,F1,o.z);const p=Object.assign({},o,{c,y:F1,g:c.g,tx:o.x,tz:o.z,wait:R()*3,v:0,h:R()*6});ref.p=p;pets.push(p);return p}
const dog=mkPet({name:'Goldie',kind:'dog',x:-1,z:3,speed:1.5,msgs:['Goldie wags her tail and licks your hand','Goldie rolls over for belly rubs','Goldie does a happy spin'],feed:'Goldie gobbles up a dog biscuit',play:'you throw a ball and Goldie fetches it'});
const cat=mkPet({name:'Luna',kind:'cat',x:1.9,z:3.6,speed:1.1,msgs:['Luna purrs and rubs against your ankle','Luna blinks slowly at you','Luna kneads the carpet'],feed:'Luna enjoys a little bowl of tuna',play:'Luna pounces on a toy mouse'});
const bunny=mkPet({name:'Hop',kind:'bunny',x:-1.6,z:1.4,speed:2,msgs:['Hop wiggles her nose','Hop does a tiny binky jump','Hop thumps her foot'],feed:'Hop nibbles a fresh carrot',play:'Hop zooms around in circles'});
const shell=mkPet({name:'Shelly',kind:'turtle',x:1.4,z:.9,speed:.35,msgs:['Shelly slowly pokes her head out','Shelly munches a lettuce leaf slowly'],feed:'Shelly slowly chews a lettuce leaf',play:'Shelly takes a very slow victory lap'});
const hamster=mkPet({name:'Nugget',kind:'hamster',x:-2.4,z:3.9,speed:1.2,msgs:['Nugget stuffs his cheeks with seeds','Nugget runs on his wheel'],feed:'Nugget hoards a sunflower seed',play:'Nugget zips through a tiny tunnel'});
/* parrot on perch */
const kiwi=pet('parrot',()=>0),parrot=kiwi.g;parrot.position.set(3.4,.89,3.2);box(3.4,3.2,.05,.05,.95,0,{mat:WOOD(30,1,1)});box(3.4,3.2,.5,.5,.04,0,{mat:WOOD(30,1,1),r:.015});box(3.4,3.2,.42,.04,.04,0,{y:.93,solid:false,mat:WOOD(30,1,1),r:.018});

/* ---------- player ---------- */
const me=hero((x,z)=>groundAt(x,z,P.y)),handG=me.hand;me.express('smile',4);
const P={x:0,z:3.4,y:F1,vy:0,v:0,h:Math.PI};scene.add(me.g);
// ground height used by feet and paws
const groundAt=(x,z,y=0)=>floorAt(x,z,y)??(z<14.1?bed(x,z):groundY(x,z));
// ground rays: five short casts from waist height around the feet, the highest hit that can be stepped on wins
const RAYS=[[0,0],[.11,0],[-.11,0],[0,.11],[0,-.11]];function groundRay(x,z,y){let g=-9;for(const[a,b]of RAYS){const h=groundAt(x+a,z+b,y);if(h>g&&h<=y+.42)g=h}return g<-8?groundAt(x,z,y):g}
let jumpBuf=0,coyote=0,air=false;

/* ---------- audio ---------- */
const sc5=[262,294,330,392,440,523,587,659];
const toggleMusic=()=>radio.play();

/* ---------- things to do ---------- */
let night=false,lampOn=true,tvOn=false,tvCh=0,water=0,dancing=0,curOpen=true,paint=0;
const dusk=document.getElementById('dusk'),txt=document.getElementById('txt');let txtT=0;const cap=s=>s.replace(/(^|[.!?] )([a-z])/g,m=>m.toUpperCase()),say=s=>{txt.textContent=cap(s);txt.classList.add('show');clearTimeout(txtT);txtT=setTimeout(()=>txt.classList.remove('show'),2600+s.length*55)};
// buttons show an icon, a label and a key hint; the DOM is only touched when the label changes
function lab(el,s,key){if(el.last===s)return;el.last=s;if(!s){el.style.display='none';return}const[i,t]=s.split('|');el.innerHTML=ic(i)+'<span></span><kbd>'+key+'</kbd>';el.children[1].textContent=cap(t);el.style.display='inline-flex';el.style.animation='none';void el.offsetWidth;el.style.animation=''}
function winLight(){const n=sky.night,o=sky.over;winMat.emissive.setRGB(.21*(1-n)+.004*n,.48*(1-n)*(1-.2*sky.warm)+.006*n,(1-n)*(1-.55*sky.warm)*(1-.3*o)+.014*n);winMat.emissive.r+=.7*sky.warm*(1-n);winMat.color.setHex(n>.5?0x0b1220:0x9ad1ff)}
listeners.push(m=>{night=m;winLight()});
function setHour(h){sky.set(h);night=sky.night>.5;winLight();skySeg()}
function setNight(n){setHour(n?22:11)}
function setLamp(o){lampOn=o;sky.lamps=o?1:0;sky.refresh();lampLight.intensity=o?1:0;shadeM.emissiveIntensity=o?.9:0}
const skyOf=()=>sky.night>.5?'2':sky.warm>.45?'1':'0',skySeg=()=>segs.segDay?.(skyOf());
const items=[
 {x:-8.3,z:-5.3,r:2.3,label:()=>night?'sunrise|wake up':'moon-star|sleep',fn(){dusk.style.opacity=1;setTimeout(()=>{setNight(!night);dusk.style.opacity=0},750);beep(night?500:200,.4);say(night?'good morning, time to start the day':'you snuggle into the blankets. goodnight')}},
 {x:-6.5,z:-6.2,r:1.4,label:()=>lampOn?'lamp|lamp off':'lamp|lamp on',fn(){setLamp(!lampOn);beep(700,.1);say(lampOn?'the cozy lamp glows warm':'lamp is off')}},
 {x:-4.5,z:-6,r:1.8,label:()=>'shirt|change outfit',fn(){hooks.wardrobe?.('day')}},
 {x:-6,z:-1,r:1.6,label:()=>'mirror-round|change hair',fn(){hooks.wardrobe?.('hair')}},
 {x:-9,z:-1.8,r:1.7,label:()=>'laptop|play Star Catcher',fn(){openGame('stars')},label2:()=>radio.on?'music|stop music':'music|play lo-fi',fn2(){toggleMusic();say(radio.on?'lo-fi vibes are on':'music stopped')}},
 {x:-3.9,z:-.7,r:1.5,label:()=>'palette|paint a picture',fn(){paint++;beep(500+paint*40,.2);say(pick(['you painted a sunset over the sea','a very abstract masterpiece','a portrait of Goldie, nearly perfect','mountains and a river, so peaceful']))}},
 {x:-8.4,z:3.5,r:2.2,label:()=>tvOn?'tv|turn tv off':'tv|watch tv',fn(){tvOn=!tvOn;beep(300,.1);say(tvOn?'you flip on the tv':'tv is off');tvS.set(tvOn)},
  label2:()=>'gamepad-2|change channel / game',fn2(){if(!tvOn){tvOn=true}tvCh=(tvCh+1)%4;tvS.set(true);tvS.kind=tvCh;beep(400+tvCh*100,.15);say(['cartoons','cooking show','video game mode: you score a new high score','nature documentary'][tvCh])}},
 {x:-5.8,z:3.5,r:1.9,label:()=>'sofa|sit on sofa',fn(){sitOn(-5.55,2.95+R(),-PI2,.02);say(pick(['you sink into the sofa. so comfy','sofa time. do not disturb']))}},
 {x:9.3,z:-5.6,r:1.7,label:()=>'refrigerator|open fridge',fn(){beep(250,.2);say(pick(['you found a slice of cake','iced tea','a bowl of strawberries','leftover pizza']))}},
 {x:6.5,z:-5.7,r:1.8,label:()=>'cooking-pot|cook something',fn(){beep(350,.3,.05,'sawtooth');say(pick(['pancakes, smells so good','a perfect omelette','hot chocolate is ready']))}},
 {x:5,z:4.6,r:2,label:()=>'cookie|have a snack',fn(){sitOn(5,3.83,0,.04,'yum');say(pick(['crunch crunch','a fruit plate, very healthy']))}},
 {x:-9.2,z:6.2,r:1.6,label:()=>'sprout|water the plant',fn(){water++;beep(600,.2);say(water>=8?'the plant is thriving':'splish splash, it perked up')}},
 {x:9.2,z:-3.4,r:1.5,label:()=>'leaf|smell the leaves',fn(){say('smells fresh and green')}},
 {x:9.3,z:3,r:1.8,label:()=>'book-open|read a book',fn(){say(pick(['you read a few cozy pages','this one is a real page turner']))}},
 {x:7.6,z:5.6,r:1.9,label:()=>'piano|play piano',fn(){sitOn(7.6,5.22,0,.02,'focus');[0,2,4,7,4,2].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.5,.1,'triangle'),i*160));say('you play a lovely little melody')},
  label2:()=>'music|play a song',fn2(){[0,0,4,4,5,5,4,3,3,2,2,1,1,0].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.4,.1,'triangle'),i*280));say('Twinkle twinkle, played like a pro')}},
 {x:-1.5,z:6,r:1.6,label:()=>'fish|watch the fish',fn(){say(pick(['the fish glide calmly','a little fish says hi','bubbles bubbles']))},label2:()=>'shrimp|feed the fish',fn2(){beep(900,.1);say('the fish swarm up for their food')}},
 {x:3.4,z:3.2,r:1.5,label:()=>'bird|talk to Kiwi',fn(){me.say(1.2);beep(1200,.12,.06,'square');kiwi.say(1.4);kiwi.happy(1);me.express('smile',3);say(pick(['Kiwi squawks: hello Arwa','Kiwi says: pretty bird','Kiwi whistles a tune']))},label2:()=>'nut|feed Kiwi',fn2(){say('Kiwi cracks a sunflower seed')}},
 {x:1.5,z:0,r:1.6,label:()=>radio.on?'volume-2|stop music':'volume-2|play music',fn(){toggleMusic();say(radio.on?'music is on':'music stopped')}},
 {x:0,z:-6,r:1.8,label:()=>curOpen?'blinds|close curtains':'blinds|open curtains',fn(){curOpen=!curOpen;curt.forEach(c=>{c.scale.x=curOpen?1:2.6;c.position.x=c.userData.x*(curOpen?1:.45)});say(curOpen?'sunlight pours in':'curtains closed')}},
 {x:0,z:3.4,r:1.5,label:()=>'flower-2|do yoga',fn(){P.h=0;dancing=0;beep(300,.8,.04);say(pick(['you stretch and breathe deeply','warrior pose, feeling strong']))}}
];
let jumpIn,laps,auto=null,sitting=null,splashy=0,jog=0,climb=null,push=0,leapV=0,wasSub=0,stepD=0,stepS=1;
/* ===== NEW: bigger house, holding things, mini-games ===== */
const anim=[],gameEl=document.getElementById('game'),gc=document.getElementById('gc'),gbody=document.getElementById('gbody'),gtitle=document.getElementById('gtitle'),gscore=document.getElementById('gscore');
let gameOpen=false,gKeyHook=null,gloop=0,hi=0,held=null,discoOn=false;
const W2=new THREE.MeshPhysicalMaterial({color:0xf7f5f1,roughness:.18,clearcoat:.6,clearcoatRoughness:.05});
plane(0,10.5,20,7,FLOOR.parquet(),0);plane(-6.5,10.5,7,7,FLOOR.marble(),.01);
wall(-10,7,-10,14,3);wall(10,7,10,9.5,3);wall(10,11.5,10,14,3);wall(-10,7,-3,7);wall(-3,7,-3,10.5);wall(-3,12.5,-3,14);
box(-5.65,14,8.7,.2,.5,0,{mat:wallMat,solid:false});box(5.65,14,8.7,.2,.5,0,{mat:wallMat,solid:false});colliders.push({x1:-10.25,x2:-1.05,z1:13.65,z2:14.35},{x1:1.05,x2:10.25,z1:13.65,z2:14.35});box(-3,11.5,.2,2,.89,0,{y:2.1,solid:false,mat:wallMat});for(const z of[10.5,12.5])box(-3,z,.26,.07,2.1,0,{solid:false,mat:trim});
const wl=vLight(0xfff1dc,.7,16);wl.position.set(0,2.75,10.5);
const glowM=M(0xfff4e0,{emissive:0xffe2b4,emissiveIntensity:1.5,roughness:.9});const fixture=(x,z)=>{lathe([[.001,.07],[.2,.07],[.23,.05],[.23,0],[.2,0]],x,2.9,z,BR);lathe([[.001,-.03],[.13,-.02],[.2,.01],[.2,.03],[.001,.03]],x,2.9,z,glowM,1).castShadow=false};
for(const[x,z,k,d]of[[-6.5,3.4,.5,9],[4.6,4.2,.55,10],[0,-2.6,.4,8],[-6.6,10.4,.55,9],[-17,-.6,.7,11],[-30,-.4,.7,11],[-41,-.6,.65,10],[41.5,-.6,.65,10]]){vLight(0xffe6c4,k,d).position.set(x,2.75,z);fixture(x,z)}for(const[x,z]of[[0,10.5],[6.5,-3.4],[30,-2],[28,5.2],[-28,6.6],[17,2.6]])fixture(x,z);
/* bathroom */
{lathe([[.001,0],[.48,0],[.45,.03],[.43,.13],[.001,.13]],-8.55,0,8.35,W2).scale.set(1.75,1,1);const tub=lathe([[.001,.1],[.45,.1],[.56,.2],[.62,.58],[.66,.6],[.66,.63],[.6,.63],[.54,.24],[.4,.17],[.001,.17]],-8.55,0,8.35,W2);tub.scale.set(1.75,1,1);solid(-8.55,8.35,2.2,1.25);const wt=new THREE.Mesh(new THREE.CircleGeometry(.585,40),M(0xbfe3ea,{transparent:true,opacity:.75,roughness:.04,depthWrite:false}));wt.rotation.x=-PI2;wt.scale.x=1.75;wt.position.set(-8.55,.5,8.35);scene.add(wt)}
{const n=140,fm=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,8),M(0xffffff,{roughness:.25}),n),mm=new THREE.Matrix4();for(let i=0;i<n;i++){const r=.012+R()*R()*.05,a=R()*6.28,d=Math.sqrt(R())*.42;mm.makeScale(r,r,r).setPosition(-9.05+Math.cos(a)*d*.9,.505+R()*.05*(1-d*2),8.35+Math.sin(a)*d);fm.setMatrixAt(i,mm)}fm.receiveShadow=true;scene.add(fm)}
place('rubber_duck_toy',-8.1,.5,8.5,1.2,.6);place('side_table_tall_01',-7.1,0,7.5,0,.8);place('jug_01',-7.1,.61,7.5,1,.6);place('ceramic_vase_01',-9.6,0,9.6,0,1.4);
box(-5.6,7.42,1.35,.5,.8,0,{mat:WOOD(46)});box(-5.6,7.42,1.42,.54,.05,0,{y:.8,solid:false,mat:STONE(),r:.012});lathe([[.001,.02],[.12,.03],[.2,.12],[.215,.13],[.2,.14],[.11,.05],[.001,.045]],-5.6,.84,7.42,W2);box(-5.6,7.2,.03,.03,.24,0,{y:.85,solid:false,m:{color:0xd8d9da,metalness:1,roughness:.12}});box(-5.6,7.27,.03,.16,.025,0,{y:1.07,solid:false,m:{color:0xd8d9da,metalness:1,roughness:.12}});
place('ornate_mirror_01',-5.6,1.62,7.12,0,1.5);place('potted_plant_04',-5.05,.85,7.4,0,.8);place('wicker_basket_01',-6.1,.85,7.38,.3,.5);
lathe([[.001,0],[.16,0],[.14,.2],[.24,.36],[.25,.4],[.19,.4],[.12,.3],[.001,.25]],-9.25,0,12.8,W2);box(-9.7,12.8,.2,.42,.42,0,{y:.4,solid:false,mat:W2,r:.05});solid(-9.4,12.8,.7,.6);place('postcard_set_01',-9.88,1.6,11.6,PI2,.7);
box(-4,8.8,1.5,1.5,.06,0,{solid:false,mat:STONE(0xdfe4e6)});for(const[a,b,w,d]of[[-4.75,8.8,.02,1.5],[-4,9.55,1.5,.02]])box(a,b,w,d,2.1,0xcfe6ee,{y:.06,solid:false,m:{transparent:true,opacity:.16,roughness:.03,depthWrite:false}});lathe([[.001,0],[.13,0],[.13,.015],[.02,.03],[.015,.2],[.001,.2]],-3.7,2.15,8.6,M(0xd8d9da,{metalness:1,roughness:.12}));
box(-6,9.7,1.6,.9,.025,0,{y:.012,solid:false,mat:CARPET(0x9fc4cc),r:.01});
/* fun room */
function arcade(x,z,ry,c,glow){const g=new THREE.Group(),bm=M(c,{roughness:.35}),add=(w,h,d,X,Y,Z,m,rx)=>{const q=new THREE.Mesh(rgeo(w,h,d,.02),m);q.position.set(X,Y,Z);q.rotation.x=rx||0;q.castShadow=true;g.add(q)};add(.74,.95,.62,0,.475,0,bm);add(.74,1,.4,0,1.42,-.1,bm);for(const s of[-1,1])add(.04,1.95,.74,s*.39,.975,0,M(0x0c0f14,{roughness:.3}));add(.74,.06,.34,0,.98,.26,M(0x101318,{roughness:.4}),.2);add(.6,.44,.02,0,1.4,.12,M(0x000000,{emissive:glow,emissiveIntensity:.8,roughness:.08}),-.18);add(.72,.2,.06,0,1.83,.2,M(0x111111,{emissive:glow,emissiveIntensity:1.6}));add(.03,.1,.03,-.18,1.07,.26,BR);for(let i=0;i<4;i++)add(.035,.025,.035,.05+i*.06,1.02,.28,M([0xd23b3b,0xe0b030,0x3f9d52,0x3a6fc4][i],{roughness:.3}));g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);solid(x,z,.75,.75)}
arcade(8.8,13.1,Math.PI,0x1c2430,0x22d3ee);
const bean=(x,z,c)=>{const g=new THREE.SphereGeometry(.6,40,28),q=g.attributes.position;for(let i=0;i<q.count;i++){const y=q.getY(i)/.6,a=Math.atan2(q.getZ(i),q.getX(i)),k=1+.018*Math.sin(a*8)*(1-y*y)+(y>.2?-.22*Math.exp(-((q.getX(i)-.1)**2+q.getZ(i)**2)*9):0);q.setXYZ(i,q.getX(i)*(y<0?1.06:1)*k,q.getY(i)*(y>0?.72:.5)*k,q.getZ(i)*k)}g.computeVertexNormals();const m=st(new THREE.Mesh(g,FAB(c,2)));m.position.set(x,.3,z);m.castShadow=m.receiveShadow=true;scene.add(m);uvBox(g,.45);colliders.push({x1:x-.8,x2:x+.8,z1:z-.8,z2:z+.8})};
bean(3.5,12.4,0xc98a8f);bean(5,12.9,0x6f8fa3);bean(2,12.9,0xd9b36a);
const chk=tex(128,128,(g,w,h)=>{for(let i=0;i<4;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#fff':'#555';g.fillRect(i*32,j*32,32,32)}});
const discoM=M(0xffffff,{map:chk,emissive:0x000000,emissiveMap:chk,roughness:.3});plane(2.5,9.2,5,3.4,discoM,.02);
const disco=ball(2.5,2.5,9.2,.24,0xe8e8e8,{metalness:1,roughness:.1},1);{const g=new THREE.IcosahedronGeometry(.24,7);g.computeVertexNormals();disco.geometry=g}
anim.push(t=>{disco.rotation.y=t*2;discoM.emissive.setHSL((t*.4)%1,.9,discoOn?.45:0)});
box(9,8.4,.12,.12,1.1,0x374151,{solid:false});const tube=new THREE.Mesh(new THREE.CylinderGeometry(.07,.11,1.1,14),M(0xe5e7eb,{metalness:.6,roughness:.3}));tube.position.set(9,1.35,8.4);tube.rotation.z=.9;tube.castShadow=true;scene.add(tube);colliders.push({x1:8.4,x2:9.6,z1:7.9,z2:8.9});
place('Ukulele_01',.2,.02,13.2,Math.PI+.25,1.75,{rx:-.16});box(.2,13.32,.34,.2,.05,0,{solid:false,mat:WOOD(30),r:.01});place('boombox',-.65,0,13.35,2.9,.8);
box(-1.2,9,1.1,2.4,.018,0x5c8f86,{y:.006,solid:false,r:.008});for(const z of[8.55,9.35]){for(const s of[-1,1])lathe([[.001,0],[.06,0],[.075,.02],[.075,.1],[.06,.12],[.001,.12]],-1.2+s*.14,.02,z,M(0x26282c,{roughness:.5}));box(-1.2,z,.18,.03,.03,0,{y:.065,solid:false,m:{color:0xb9bcc0,metalness:1,roughness:.3}})}place('football',-2.2,0,9.4,1,.8);
table(6,8.3,1.7,.9,.78,WOOD(60));place('chess_set',5.7,.78,8.3,.12,1);place('wicker_basket_01',6.55,.78,8.35,.4,.7);place('stationery_supplies',6.5,.85,8.05,2,.55);{const bg=new THREE.SphereGeometry(.013,8,6);for(let i=0;i<34;i++){const b=st(new THREE.Mesh(bg.clone(),M(new THREE.Color().setHSL([.02,.09,.5,.6,.93][i%5],.45,.5),{roughness:.2}))),a=i/34*6.283;b.position.set(6.25+Math.cos(a)*.1,.795,8.55+Math.sin(a)*.07);b.castShadow=true;scene.add(b)}}
place('dartboard',9.87,1.72,10.35-1.55,-PI2,1);place('sofa_02',6.2,0,10.9-.2,Math.PI,.95);solid(6.2,10.7,1.7,.7);place('Ottoman_01',4.6,0,10.6,.3,.8);
[6.1,6.9].forEach((x,i)=>{lathe([[.001,.02],[.12,.03],[.13,.07],[.15,.075],[.17,.0],[.001,0]],x,0,13.1,M(0xd8d9da,{metalness:.9,roughness:.25}));lathe([[.001,0],[.115,0],[.001,.03]],x,.035,13.1,M(i?0x8a5a34:0x9fc4d8,{roughness:i?.9:.05}))});
leafPlant(-2.4,13,0xe5e7eb,1);
items.push(
{x:-8.5,z:8.3,r:2.3,label:()=>'bath|take a bubble bath',fn(){sitOn(-9.05,8.35,PI2,-.28,'sleepy');me.soak(.8);beep(400,.4,.04);say('you soak in warm bubbles and relax')},label2:()=>'bubbles|blow bubbles',fn2(){beep(900,.1);say('pop pop pop')}},
{x:-6,z:7.8,r:1.5,label:()=>'sparkles|brush teeth',fn(){beep(600,.3,.04,'triangle');say('sparkly clean smile')},label2:()=>'soap-dispenser-droplet|wash hands',fn2(){beep(300,.4,.03);say('squeaky clean hands')}},
{x:-4,z:8.8,r:1.8,label:()=>'shower-head|take a shower',fn(){beep(250,.6,.04,'sawtooth');say('a warm refreshing shower')}},
{x:8.8,z:12.3,r:2,label:()=>'gamepad-2|play arcade',fn(){openGame('mem')},label2:()=>'coins|insert coin',fn2(){beep(1400,.1,.08,'square');say('ching! one credit')}},
{x:3.5,z:12.5,r:2.6,label:()=>'armchair|relax on bean bags',fn(){sitOn(3.5,12.25,Math.PI,-.06);say(pick(['so squishy and comfy','you sink in and take a little nap']))}},
{x:2.5,z:9.2,r:2.6,label:()=>'disc-3|start disco party',fn(){discoOn=true;dancing=8;[0,2,4,5,4,2,0,4].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.2,.07,'square'),i*220));say('the floor lights up, dance dance');setTimeout(()=>discoOn=false,8000)}},
{x:9,z:8.4,r:1.9,label:()=>'telescope|use telescope',fn(){say(night?'you spot Saturn and its rings':'too bright to see stars. try at night')},label2:()=>'moon|switch to night',fn2(){setNight(true);say('night falls. look through the telescope')}},
{x:0,z:12.8,r:1.7,label:()=>'guitar|play guitar',fn(){[0,2,4].forEach((n,i)=>setTimeout(()=>beep(sc5[n]/2,.6,.09,'sawtooth'),i*70));say('strum strum, nice chords')},label2:()=>'mic|sing a song',fn2(){me.say(2.4);[4,4,5,7,7,5,4,2].forEach((n,i)=>setTimeout(()=>beep(sc5[n%8],.25,.08),i*250));say('you sing at the top of your voice')}},
{x:-1.2,z:9,r:2,label:()=>'dumbbell|lift weights',fn(){beep(200,.3,.06,'sawtooth');say('ten reps, feeling strong')},label2:()=>'activity|jump rope',fn2(){beep(700,.1);say('you jump rope 50 times')}},
{x:6,z:8.3,r:1.9,label:()=>'gem|make a bracelet',fn(){beep(800,.15);say('you made a colorful bracelet')},label2:()=>'scissors|cut paper stars',fn2(){say('a garland of paper stars')}},
{x:6.5,z:13,r:1.8,label:()=>'soup|fill pet bowls',fn(){pets.forEach(p=>{p.tx=6.2+R()*.8;p.tz=12.3+R()*.4;p.wait=0});beep(500,.2);say('the pets come running for dinner')},label2:()=>'megaphone|call the pets',fn2(){me.say(1);pets.forEach(p=>{p.tx=P.x+(R()-.5)*2;p.tz=P.z+(R()-.5)*2;p.wait=0});beep(1000,.2,.08,'triangle');say('the pets run to you')}}
);
/* holding things */
const kmh=document.getElementById('kmh'),holdEl=document.getElementById('hold'),TOUCH=matchMedia('(pointer:coarse)').matches,dropB=document.getElementById('bDrop');
function hud(){holdEl.classList.toggle('off',!held);if(held)document.getElementById('holdn').textContent=cap(held.name)}
function take(it){if(held){say('your hands are full, drop the '+held.name+' first (Q)');return}if(it.fl){removeFloat(it.fl);it.fl=null}held=it;it.held=true;handG.add(it.mesh);it.mesh.rotation.set(0,0,0);it.mesh.position.set(0,0,.15);beep(700,.1);say('you pick up the '+it.name+'. press Q to drop it, or give it to a pet with F');hud()}
function drop(){if(!held)return;const it=held;scene.add(it.mesh);it.mesh.rotation.set(0,0,0);it.mesh.position.set(P.x+Math.sin(P.h)*.6,it.fy,P.z+Math.cos(P.h)*.6);it.x=it.mesh.position.x;it.z=it.mesh.position.z;it.held=false;held=null;beep(300,.1);if(inPool(it.x,it.z)){it.fl=addFloat(it.mesh,.16,.07,it.x,it.z,{it,lift:it.fy*.4});burst(it.x,it.z,.25);say('it bobs on the water')}else say('you put it down');hud()}
dropB.onclick=()=>drop();
const LA=(pts,mat)=>new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),20),mat);
function mkPick(key,emoji,name,mesh,x,y,z,fy){mesh.position.set(x,y,z);mesh.traverse(m=>{if(m.isMesh)m.castShadow=true});scene.add(mesh);const it={key,emoji,name,mesh,x,z,fy,r:1.2,pick:1,label:()=>'hand|pick up the '+name,fn(){take(it)}};items.push(it);return it}
mkPick('ball','circle-dot','tennis ball',new THREE.Mesh(new THREE.SphereGeometry(.09,14,10),M(0xc6f432,{roughness:.9})),-2.2,.09,2.4,.09);
mkPick('mug','coffee','mug',LA([[.001,0],[.07,0],[.07,.12],[.06,.12],[.06,.012],[.001,.012]],M(0xf472b6,{side:THREE.DoubleSide,roughness:.3})),7.4,1.01,-2.2,0);
mkPick('book','book-open','book',new THREE.Mesh(rgeo(.22,.05,.16,.015),FAB(0x3b82f6)),-7.7,.43,3.5,.03);
const car=new THREE.Mesh(new THREE.ConeGeometry(.04,.22,10),M(0xf97316));car.rotation.z=Math.PI/2;mkPick('carrot','carrot','carrot',car,4.6,1.02,-6.5,.04);
mkPick('cookie','cookie','cookie',new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.025,16),M(0xc08a4b)),5.6,.82,4.2,.015);
const rose=new THREE.Group();{const st=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.3,6),M(0x16a34a));st.position.y=.15;const rh=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),M(0xdc2626));rh.position.y=.32;rose.add(st,rh)}
mkPick('rose','flower-2','rose',rose,4.2,.8,4.9,0);
const bear=new THREE.Group();{const bm=M(0xa16207,{roughness:1});[[0,.1,0,.1],[0,.23,0,.075],[-.06,.3,0,.03],[.06,.3,0,.03]].forEach(a=>{const s=new THREE.Mesh(new THREE.SphereGeometry(a[3],12,10),bm);s.position.set(a[0],a[1],a[2]);bear.add(s)})}
mkPick('bear','smile','teddy bear',bear,-7.9,.86,-5.9,0);
/* sitting: walk over, turn round, sit; any movement stands you up again */
const sitOn=(x,z,h,y=0,ex='smile')=>{auto=null;dancing=0;sitting={x,z,h,y,bx:P.x,bz:P.z,by:P.y};P.v=0;P.x=x;P.z=z;P.h=h;P.y=y;P.vy=0;me.express(ex,6)};
function stand(){const s=sitting;sitting=null;P.x=s.bx;P.z=s.bz;P.y=s.by}
const likes={ball:['Goldie','Luna'],carrot:['Hop'],cookie:['Goldie','Nugget'],rose:['Luna','Hop'],bear:['Nugget','Goldie']};
for(const p of[dog,cat,bunny,shell,hamster])items.push({p,r:1.5,label:()=>'hand-heart|pet '+p.name,fn(){beep(650,.25,.05,'triangle');p.c.happy(4);p.wait=Math.max(p.wait,3);me.express('joy',3);say(pick(p.msgs))},label2:()=>held?(held.key==='ball'&&p.kind==='dog'?'circle-dot|throw the ball':'gift|give the '+held.name):'bone|tricks and treats',fn2(){beep(520,.2,.05);if(held&&held.key==='ball'&&p.kind==='dog')hooks.fetch?.(p);else if(held)say((likes[held.key]||[]).includes(p.name)?p.name+' loves the '+held.name+' and plays with it':p.name+' sniffs the '+held.name+' and walks away');else hooks.pet?.(p)}});
/* mini games */
document.getElementById('gclose').onclick=()=>closeGame();
function openGame(k){ctx();gameOpen=true;gKeyHook=null;for(const q in keys)keys[q]=0;gameEl.style.display='flex';typeof k==='function'?k():k==='stars'?starGame():k==='snake'?snakeGame():memGame()}
function closeGame(){gameOpen=false;gKeyHook=null;cancelAnimationFrame(gloop);gameEl.style.display='none';say(hi?'nice game. your best Star Catcher score is '+hi:'game closed')}
const paths={};function glyph(g,n,x,y,s,c,fill){const p=paths[n]??=(()=>{const q=new Path2D(),d=new DOMParser().parseFromString(ic(n),'image/svg+xml');d.querySelectorAll('path,circle,line,rect,polyline,polygon').forEach(e=>{const a=k=>+e.getAttribute(k)||0;if(e.tagName==='path')q.addPath(new Path2D(e.getAttribute('d')));else if(e.tagName==='circle'){const c=new Path2D();c.arc(a('cx'),a('cy'),a('r'),0,7);q.addPath(c)}else if(e.tagName==='line'){const c=new Path2D();c.moveTo(a('x1'),a('y1'));c.lineTo(a('x2'),a('y2'));q.addPath(c)}});return q})();g.save();g.translate(x-s/2,y-s/2);g.scale(s/24,s/24);g.lineWidth=2;g.lineCap=g.lineJoin='round';g.strokeStyle=g.fillStyle=c;if(fill)g.fill(p);g.stroke(p);g.restore()}
function starGame(){cancelAnimationFrame(gloop);gc.style.display='block';gbody.innerHTML='';gtitle.textContent='Star Catcher';const g=gc.getContext('2d');
 let bx=180,pts=0,lives=3,list=[],last=performance.now();const gk={l:0,r:0};
 gc.onpointermove=gc.onpointerdown=e=>{const r=gc.getBoundingClientRect();bx=(e.clientX-r.left)/r.width*360};
 gKeyHook=(k,d)=>{if(k==='a'||k==='arrowleft')gk.l=d;if(k==='d'||k==='arrowright')gk.r=d};
 const step=now=>{const dt=Math.min((now-last)/1000,.05);last=now;bx=clamp(bx+(gk.r-gk.l)*320*dt,28,332);
  if(R()<dt*(1.7+pts/30)){const q=R();list.push({x:20+R()*320,y:-10,v:110+R()*90+pts*2,k:q<.18?'b':q<.3?'g':'s'})}
  list.forEach(i=>i.y+=i.v*dt);
  list=list.filter(i=>{if(i.y>420&&i.y<470&&Math.abs(i.x-bx)<38){if(i.k==='b'){lives--;beep(120,.3,.1,'sawtooth')}else{pts+=i.k==='g'?3:1;beep(i.k==='g'?1200:800,.08,.06)}return false}return i.y<500});
  g.fillStyle='#17131f';g.fillRect(0,0,360,480);g.textAlign='center';
  list.forEach(i=>glyph(g,i.k==='b'?'bomb':i.k==='g'?'gem':'star',i.x,i.y,30,i.k==='b'?'#e08a7c':i.k==='g'?'#8fd3e8':'#ffd98a',i.k==='s'));glyph(g,'shopping-basket',bx,452,46,'#fbf6ee');
  gscore.textContent=pts+' points, '+lives+(lives===1?' life':' lives');
  if(lives<=0){hi=Math.max(hi,pts);g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,0,360,480);g.fillStyle='#fff';g.font='28px system-ui';g.fillText('Game over, '+pts,180,230);gbody.innerHTML='<button id="again">Play again</button>';document.getElementById('again').onclick=starGame;return}
  gloop=requestAnimationFrame(step)};
 gloop=requestAnimationFrame(step)}
function memGame(){gc.style.display='none';gtitle.textContent='Pet Match';gscore.textContent='';const em=['dog','cat','rabbit','turtle','squirrel','bird','fish','flower-2'];
 const cards=[...em,...em].sort(()=>R()-.5);let open=[],found=0,moves=0,lock=false;gbody.innerHTML='<div id="grid"></div>';const gr=document.getElementById('grid');
 cards.forEach(e=>{const b=document.createElement('button');b.className='card';b.setAttribute('aria-label','card');b.innerHTML=ic(e);b.k=e;b.onclick=()=>{if(lock||b.classList.contains('done')||open.includes(b))return;b.classList.add('up');beep(500,.08,.05);open.push(b);
  if(open.length===2){moves++;gscore.textContent=moves+(moves===1?' move':' moves');const[a,c]=open;if(a.k===c.k){a.classList.add('done');c.classList.add('done');found++;open=[];beep(1000,.15,.07);if(found===8)gtitle.textContent='Solved in '+moves+' moves'}else{lock=true;setTimeout(()=>{a.classList.remove('up');c.classList.remove('up');open=[];lock=false},700)}}};gr.appendChild(b)})}
const ipos=it=>it.p?it.p.g.position:it;
let near=null;const act=document.getElementById('act'),act2=document.getElementById('act2');
const MOOD={yum:/cookie|soup|coffee|ice-cream|popcorn|refrig|cooking|shrimp/,focus:/book|pencil|laptop|palette|piano|telescope|gem|scissors|circle-dot|gamepad|amphora/,sleepy:/moon-star|thermometer|bath/};
const mood=l=>{for(const k in MOOD)if(MOOD[k].test(l.split('|')[0]))return me.express(k,3.5);me.express('smile',3)};
const doAct=()=>{if(near){ctx();const it=near;mood(it.label());const l=it.label();it.fn();hooks.did?.(l,it)}},doAct2=()=>{if(near&&near.fn2){ctx();const it=near;mood(it.label2());const l=it.label2();it.fn2();hooks.did?.(l,it)}};
act.onclick=doAct;act2.onclick=doAct2;
const segs={};function seg(id,fn){const el=document.getElementById(id),bs=[...el.querySelectorAll('button')];el.style.setProperty('--n',bs.length);const set=v=>{bs.forEach((b,i)=>{const on=b.dataset.v===String(v);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);if(on)el.style.setProperty('--k',i)})};bs.forEach(b=>b.onclick=()=>{set(b.dataset.v);fn(b.dataset.v)});return segs[id]=set}
seg('segDay',v=>{ctx();setHour([11,18.45,22][v]);if(night)setLamp(true);beep(450,.1);say(['a bright, sunny day','golden hour. everything glows','a starry night, the fairy lights come on'][v])});
const rainB=document.getElementById('bRain'),setRain=v=>{ctx();sky.rain=v?1:0;rainB.classList.toggle('on',!!v);rainB.setAttribute('aria-pressed',!!v)};rainB.onclick=()=>{setRain(!sky.rain);beep(420,.15);say(sky.rain?'cozy rain taps on the skylights':'the clouds drift away')};sky.onThunder=()=>setTimeout(()=>noise(2.6,.2,160,50,.5),700+R()*1400);
const placeEl=document.getElementById('place'),NAMES={bedroom:NAME+'’s room',hall:'Hallway',kitchen:'Kitchen',living:'Living room',bath:'Bathroom',fun:'Fun room',cinema:'Home cinema',library:'Library',spa:'Spa and gym',pool:'Swimming pool',guest:'Guest room',studio:'Art studio',dressing:'Dressing room',games:'Game room'};
const placeName=()=>driving?'':isUp()?NAMES2[roomAt2(P.x,P.y,P.z)?.[0]]||(P.x<-26&&P.x>-36&&P.z<3?'Orangery':P.x>24?'Terrace pool':P.x<-24&&P.z<12?'Roof garden':'Terrace'):P.z<14.1?NAMES[roomAt(P.x,P.z)?.[0]]||placeEl.last||'':P.z<25?'Front garden':hooks.zone?.()||'Town';
const fan=document.getElementById('fan'),fanB=document.getElementById('bFan'),setFan=o=>{fan.classList.toggle('open',o);fanB.setAttribute('aria-expanded',o)};fanB.onclick=()=>setFan(!fan.classList.contains('open'));fan.querySelectorAll('.f').forEach(b=>b.addEventListener('click',()=>setFan(false)));
document.getElementById('bHome').onclick=()=>{sitting=auto=climb=null;P.y=F1;P.x=0;P.z=3.4;P.h=Math.PI;beep(500,.2);say('home sweet home')};
document.getElementById('bDance').onclick=()=>{ctx();if(sitting)stand();dancing=5;[0,2,4,2,5,4,2,0].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.2,.07,'square'),i*200));say('you dance like nobody is watching')};
document.getElementById('bPhoto').onclick=()=>hooks.photo?.();

/* ===== big city, drivable car ===== */
let driving=false,wasDrv=false,seenCity=false;

/* ---- car: body in assets.js, physics in vehicle.js ---- */
const pc=heroCar(0x5a2a9c),phys=vehicle((x,z)=>Math.max(groundY(x,z),0),(x,z)=>blocked(x,z,.2)),pcar={g:pc.g,wh:pc.wh,sw:pc.sw,phys,x:6.5,z:20,h:0,v:0,y:0,sig:0,sigT:0,lamps:null,flash:0,horn:0};phys.place(6.5,20,0);pcar.g.position.set(6.5,0,20);
const spot=new THREE.SpotLight(0xfff3d0,0,60,.55,.6,1.2);spot.position.set(0,.9,2);const spt=new THREE.Object3D();spt.position.set(0,0,12);scene.add(spot,spt);spot.target=spt;/* not a child of the car: hiding the car must not change the light count, or every shader compiles twice */
const carCol={x1:0,x2:0,z1:0,z2:0};colliders.push(carCol);
function setCarCol(){if(driving){carCol.x1=carCol.x2=carCol.z1=carCol.z2=9999}else{const c=Math.abs(Math.cos(pcar.h)),q=Math.abs(Math.sin(pcar.h)),w=1.35*c+2.5*q,d=2.5*c+1.35*q;carCol.x1=pcar.x-w;carCol.x2=pcar.x+w;carCol.z1=pcar.z-d;carCol.z2=pcar.z+d}}setCarCol();
function enterCar(){if(sitting)stand();driving=true;me.g.visible=false;for(const k in keys)keys[k]=0;setCarCol();ctx();chase=null;say(TOUCH?'engine on. steer with the wheel':'engine on. W and S drive, space is the handbrake, Z and X signal, L lights, C roof')}
function exitCar(){driving=false;phys.vx=phys.vz=0;pcar.v=0;engine(false,phys);setCarCol();for(const[a,b]of[[2,0],[-2,0],[0,3.2],[0,-3.2]]){const x=pcar.x+Math.cos(pcar.h)*a+Math.sin(pcar.h)*b,z=pcar.z-Math.sin(pcar.h)*a+Math.cos(pcar.h)*b;P.x=x;P.z=z;if(!blocked(x,z))break}P.y=groundAt(P.x,P.z);P.vy=0;me.g.visible=true;say('you step out of the car')}
const toggleRoof=()=>{const o=!save.car.open;save.car.open=o;pc.setRoof(o);keep();noise(1.6,.05,300,240,2);say(o?'the roof slides away. hello sunshine':'roof closed')};
const carItem={x:6.5,z:20,r:3.4,label:()=>driving?'door-open|get out of the car':'car|get in the car',fn(){driving?exitCar():enterCar()},label2:()=>driving?'megaphone|honk':'spray-can|customise the car',fn2(){if(driving){honk(380)}else openGarage()}};items.push(carItem);
const bhb=document.getElementById('bHome'),bho=bhb.onclick;bhb.onclick=()=>{if(driving)exitCar();bho()};
/* ---- city: see city.js ---- */
const city=buildCity(colliders),{bld,fount}=city;
/* yard & house front */
for(const s of[-1,1])box(s*1.3,14,.15,.3,2.7,0xffffff,{solid:false});box(0,14,2.8,.3,.3,0xffffff,{y:2.7,solid:false});plane(0,14.9,1.8,1,CARPET('#7a5a48'),.02);
box(-4,22.5,.3,.3,1,0x374151,{solid:false});box(-4,22.5,.5,.4,.3,0x1d4ed8,{y:1,solid:false});

box(-15,21,2.4,1.4,1.1,0x7c3f1d,{});box(-15,21,2.9,1.9,.1,0xdc2626,{y:2.2,solid:false});box(15,21,2,1.2,1.2,0xfff1f2,{});{const um=new THREE.Mesh(new THREE.ConeGeometry(1.8,.6,12),M(0xf2e6d2));um.position.set(15,2.5,21);scene.add(um)}
items.push(
{x:-4,z:22,r:1.8,label:()=>'mail|check the mailbox',fn(){say(pick(['a postcard from a friend','just a flyer for pizza','a package with a surprise inside']))}},
{x:-3,z:19,r:1.6,label:()=>'flower|smell the flowers',fn(){say('the flowers smell wonderful')}},
{x:-15,z:21,r:2.4,label:()=>'coffee|buy a coffee',fn(){const m=items.find(i=>i.key==='mug');if(held)say('your hands are full');else if(m){take(m);say('a fresh coffee in your favorite mug')}}},
{x:15,z:21,r:2.4,label:()=>'ice-cream-cone|buy ice cream',fn(){beep(900,.15);say(pick(['strawberry swirl, yum','chocolate with sprinkles','mint chip, perfect']))}},
{x:fount.x,z:fount.z,r:5,label:()=>'hand-coins|make a wish at the fountain',fn(){splash(fount.x+1.6,fount.z+1.2,.6,.22);beep(1200,.2,.06);say('you toss a coin and make a wish')}},
{x:fount.x+6.5,z:fount.z+2.6,r:2.4,label:()=>'armchair|sit on the bench',fn(){sitOn(fount.x+6.5,fount.z+2.72,Math.PI,.16);say('you sit and watch the city go by')}});
const traffic=makeTraffic(RXs,RZs);outdoors.push(...traffic.objects);const honk=(f=330,v=.09)=>{for(const k of[1,1.26])beep(f*k,.32,v,'sawtooth')};traffic.honk=o=>{const d=Math.hypot(o.x-P.x,o.z-P.z);honk(300+o.id*9,.05*Math.max(0,1-d/45))};
const carObst=[{x:0,z:0,r:2.3,v:0,w:1.8},{x:0,z:0,r:.4,v:0,w:1.5}];
function segHit(b,ax,ay,az,bx,by,bz){let t0=0,t1=1;for(const o of[[b.x1,b.x2,ax,bx-ax],[0,b.h,ay,by-ay],[b.z1,b.z2,az,bz-az]]){const lo=o[0],hi=o[1],a=o[2],d=o[3];if(Math.abs(d)<1e-6){if(a<lo||a>hi)return false}else{let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const s=u;u=v;v=s}t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>t1)return false}}return true}
const drv={go:0,steer:0,hand:0,grip:1};
function drive(dt,t){carItem.x=pcar.x;carItem.z=pcar.z;carItem.bias=driving?100:0;const lit=pcar.lamps??gfx.dark;spot.intensity=driving&&lit&&gfx.dark?260:0;pc.glow(DR.cock&&driving?.42-.34*sky.night:.12);pc.update(dt);
 const st=driving?clamp((keys.a?1:0)-(keys.d?1:0)+DR.s,-1,1):0;drv.go=driving?clamp((keys.w?1:0)-(keys.s?1:0)+DR.g-DR.b,-1,1):0;drv.steer=st;drv.hand=driving?(keys[' ']||DR.h?1:0):1;drv.grip=1-.32*MU.uRain.value;
 if(driving||Math.abs(phys.v)>.05||Math.abs(phys.vy)>.01){phys.update(dt,drv);
  // other cars and the hero shove each other, with a short pause for the driver behind the wheel
  for(const c of traffic.cars){if(!c.live)continue;const dx=phys.x-c.x,dz=phys.z-c.z,d=Math.hypot(dx,dz);if(d>5||d<.01)continue;for(const e of[-1.3,1.3])for(const f of[-1.4,1.4]){const ex=phys.x+Math.sin(phys.h)*e-c.x-Math.sin(c.h)*f,ez=phys.z+Math.cos(phys.h)*e-c.z-Math.cos(c.h)*f,q=Math.hypot(ex,ez);if(q<1.85&&q>.01){const u=(1.85-q);phys.x+=ex/q*u;phys.z+=ez/q*u;const rel=(phys.vx-Math.sin(c.h)*c.v)*ex/q+(phys.vz-Math.cos(c.h)*c.v)*ez/q;if(rel<0){phys.bump(ex/q,ez/q,-rel*1.15);phys.hit=Math.max(phys.hit,-rel);c.v*=.4;c.off=1.6}}}}
  if(phys.hit>1.2){const k=Math.min(1,phys.hit/10);noise(.22,.18*k,900,160,.8);beep(70,.2,.14*k,'square')}phys.hit=0}
 pcar.x=phys.x;pcar.z=phys.z;pcar.y=phys.y;pcar.h=phys.h;pcar.v=phys.v;pcar.g.position.set(phys.x,0,phys.z);pcar.g.rotation.y=phys.h;pc.body.position.y=phys.y;pc.body.rotation.set(-phys.pitch,0,phys.roll);MU.uCar.value.copy(pcar.g.matrixWorld).invert();
 pcar.wh.forEach((w,i)=>{w.sp.rotation.x=phys.spin[i]%6.2832;if(w.front)w.piv.rotation.y=phys.wheel[i];w.piv.position.y=w.y0+phys.y+phys.comp[i]-phys.rest+(phys.pitch*(i<2?1.5:-1.48)+phys.roll*w.side*.88)});pcar.sw.rotation.y=phys.steer*3.4;
 // indicators cancel themselves after the turn, or come on by themselves for a touch driver who turns hard
 if(TOUCH&&!pcar.sig&&Math.abs(st)>.45&&Math.abs(phys.v)<14&&driving){pcar.sig=Math.sign(st);pcar.auto=1}if(pcar.sig){if(Math.sign(st)===pcar.sig&&Math.abs(st)>.35)pcar.sigT=.9;else if(pcar.sigT>0&&(pcar.sigT-=dt)<=0||pcar.auto&&!pcar.sigT)pcar.sig=pcar.auto=pcar.sigT=0}
 const bl=(t*1.5)%1<.55,was=pcar.tick;pcar.tick=bl&&(pcar.sig||pcar.flash>0);if(driving&&pcar.sig&&pcar.tick!==was)beep(pcar.tick?1900:1500,.02,.02,'square');pcar.flash=Math.max(0,pcar.flash-dt);const fl=pcar.flash>0;pc.lights((driving&&lit)||fl,driving&&(phys.brake>0||drv.hand&&Math.abs(phys.v)>.4||Math.abs(phys.v)<.1),bl&&(pcar.sig>0||fl),bl&&(pcar.sig<0||fl));
 if(driving){P.x=pcar.x;P.z=pcar.z;engine(true,phys,DR.cock);const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(DR.cock){const lx=fz,lz=-fx;camera.position.set(pcar.x+pc.seat.z*fx+pc.seat.x*lx,pcar.y+pc.seat.y,pcar.z+pc.seat.z*fz+pc.seat.x*lz);lookC.set(pcar.x+fx*12+lx*(phys.steer*3+.2),pcar.y+.72+phys.pitch*5,pcar.z+fz*12+lz*(phys.steer*3+.2));camera.up.set(lx*phys.roll,1,lz*phys.roll);camera.lookAt(lookC);camera.up.set(0,1,0);camera.fov=68}else chaseCam(dt,fx,fz);
  const k=Math.round(Math.abs(pcar.v)*3.6);if(kmh.last!==k){kmh.last=k;kmh.textContent=k}wasDrv=true}else if(wasDrv){wasDrv=false;hud()}}
anim.push((t,dt)=>{
 const out=driving||P.z>15&&!isUp();
 if(P.z>15&&!isUp()&&!seenCity){seenCity=true;say('welcome to town! a new one is built every visit. tap the map to jump around town, your violet car is in the driveway')}
 const tx=driving?pcar.x:P.x,tz=driving?pcar.z:P.z;
 city.update();Object.assign(carObst[0],{x:pcar.x,z:pcar.z,v:pcar.v});Object.assign(carObst[1],driving?{x:1e5}:{x:P.x,z:P.z});traffic.update(dt,tx,tz,carObst);if(!hidTown)traffic.draw(tx,tz,QUAL.low?.7:1);drive(dt,t);heroFx(dt);
 updateMe(dt,t);
});
/* ===== NEW: giant house annexes, driving controls, minimap, extras ===== */
(function(){
const lintel=(x,z,w,d)=>box(x,z,w,d,.64,0,{y:2.35,solid:false,mat:wallMat});
const WV=(x,za,zb,gp)=>{let a=za;(gp||[]).sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]>a)wall(x,a,x,g[0]);lintel(x,(g[0]+g[1])/2,.2,g[1]-g[0]);a=g[1]});if(zb>a)wall(x,a,x,zb,2.8)};
const WH=(z,xa,xb,gp)=>{let a=xa;(gp||[]).sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]>a)wall(a,z,g[0],z);lintel((g[0]+g[1])/2,z,g[1]-g[0],.2);a=g[1]});if(xb>a)wall(a,z,xb,z,2.3)};
const FL=(x1,z1,x2,z2,m)=>plane((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,m,.012),carp=c=>CARPET(c),wd=b=>WOOD(b);
const L=(c,i,d,x,y,z)=>{const l=vLight(c,i,d);l.position.set(x,y,z)};L(0xffffff,.8,40,28,2.75,5.2);L(0xffd9a0,.6,18,30,2.75,-2);L(0xffe2c4,.9,34,-28,2.75,6.6);L(0xffe6c8,.5,16,17,2.75,2.6);L(0xffe2c4,.6,14,-40,2.75,9);L(0xffe2c4,.6,14,-16,2.75,9);L(0xe8f4ff,.6,16,38,2.75,12.9);L(0xe8f4ff,.6,16,16,2.75,12.9);
FL(10,-7,24,4,CARPET(0x8a3a40));FL(24,-7,36,4,FLOOR.parquet());FL(36,-7,46,4,FLOOR.marble());FL(10,4,46,14,FLOOR.deck());
FL(-24,-7,-10,4,CARPET(0xeadfd0));FL(-36,-7,-24,4,FLOOR.oak());FL(-46,-7,-36,4,CARPET(0xe2c9c4));FL(-46,4,-10,14,CARPET(0x8c94a3));
wall(10,-7,46,-7,3);wall(46,-7,46,14,3);wall(-46,-7,-10,-7,3);wall(-46,-7,-46,14,3);
WV(24,-7,4,[[-3.5,-1.5]]);WV(36,-7,4,[[-3.5,-1.5]]);WH(4,10,46,[[16.5,18.5],[29,31],[40,42]]);
WV(-24,-7,4,[[-3.5,-1.5]]);WV(-36,-7,4,[[-3.5,-1.5]]);WH(4,-46,-10,[[-20,-18],[-31,-29],[-41,-39]]);
[[10,46],[-46,-10]].forEach(a=>{box((a[0]+a[1])/2,14,a[1]-a[0],.2,.5,0,{mat:wallMat,solid:false});colliders.push({x1:a[0]-.25,x2:a[1]+.25,z1:13.65,z2:14.35})});
/* cinema */
const scr=box(17,-6.84,8.2,.06,2.1,0,{y:.7,solid:false,dyn:1,m:{color:0x050505,emissive:0x000000,roughness:.3}});
const cur=FAB(0x991b1b);box(11.6,-6.55,1.8,.4,2.9,0,{solid:false,mat:cur,r:.15});box(22.4,-6.55,1.8,.4,2.9,0,{solid:false,mat:cur,r:.15});
const velv=FAB(0xb91c1c);[-2.2,-.5,1.2].forEach(z=>{box(17,z,9,1,.5,0,{mat:velv,r:.18});box(17,z-.45,9,.3,1.1,0,{solid:false,mat:velv,r:.12})});
box(22.8,-6,1.2,1,1.3,0xb91c1c,{r:.1});box(22.8,-6,1,.8,.9,0xffffff,{y:1.3,solid:false,m:{transparent:true,opacity:.35,roughness:.05}});
mkPick('popcorn','popcorn','popcorn bucket',LA([[.001,0],[.1,0],[.14,.22],[.001,.22]],M(0xdc2626,{side:THREE.DoubleSide})),22.2,1.31,-6,0);
const cS=screen(scr,200);let cOn=false,cMv=0;const MOV=['an animated adventure','a spooky thriller','a romantic comedy','a space epic'];
items.push({x:17,z:-.5,r:5,label:()=>cOn?'clapperboard|stop the movie':'clapperboard|watch a movie',fn(){if(!cOn)sitOn(17,-.58,Math.PI,.06);cOn=!cOn;cS.set(cOn);beep(300,.2,.05);say(cOn?'now playing: '+MOV[cMv]:'the screen goes dark')},label2:()=>'film|change movie',fn2(){cMv=(cMv+1)%4;cOn=true;cS.kind=cMv;cS.set(true);beep(500,.15);say('now playing: '+MOV[cMv])}},
{x:22.8,z:-5.2,r:2,label:()=>'popcorn|smell the popcorn',fn(){say('buttery and warm')}});

/* library */
for(const x of[25.6,27.75,29.9,32.05,34.2])shelf(x,-6.68,2.1,.36,2.5,6,WOOD(36));
table(30,-1.5,2.6,1.2,.78,WOOD(38));place('desk_lamp_arm_01',29.05,.87,-1.7,.6,.85);place('book_encyclopedia_set_01',30.6,.78,-1.8,0,.9);place('binder_notebook',30,.78,-1.2,.2,1);place('stationery_supplies',29.6,.85,-1.75,0,.6);place('round_spectacles',30.25,.82,-1.1,2.8);place('tea_set_01',30.9,.78,-1.25,2.8,.42);
place('dining_chair_02',30,0,-.55,Math.PI,1);solid(30,-.55,.4,.4);place('mid_century_lounge_chair',26,0,1.4,.7,1);solid(26,1.4,.9,1);place('side_table_tall_01',26.95,0,2.1,0,.7);place('jug_01',26.95,.53,2.1,.5,.42);place('Ottoman_01',26.6,0,.35,.6,.75);
place('marble_bust_01',35.4,0,-1,-PI2,1.3);place('vintage_grandfather_clock_01',24.4,0,.2,PI2,1);solid(24.4,.2,.4,.6);place('ArmChair_01',32.8,0,2.5,-2.4,1);solid(32.8,2.5,.7,.7);
box(30,1.9,5,3.2,.022,0,{y:.004,solid:false,mat:CARPET(0x7a4436)});
const gT=tex(128,64,(g,w,h)=>{g.fillStyle='#2f6fb3';g.fillRect(0,0,w,h);g.fillStyle='#4d9a4d';for(let i=0;i<14;i++){g.beginPath();g.ellipse(R()*w,10+R()*44,6+R()*12,4+R()*8,0,0,7);g.fill()}});
lathe([[.001,0],[.4,0],[.12,.12],[.08,.8],[.001,.8]],34.4,0,2.6,M(0x8b5a2b));const gl=new THREE.Mesh(new THREE.SphereGeometry(.42,40,28),M(0xffffff,{map:gT,roughness:.5}));gl.position.set(34.4,1.22,2.6);gl.castShadow=true;scene.add(gl);colliders.push({x1:33.8,x2:35,z1:2,z2:3.2});
anim.push((t,dt)=>{gl.rotation.y+=dt*.4});
items.push({x:30,z:-5.5,r:4.5,label:()=>'book-open|browse the shelves',fn(){say(pick(['you find a mystery novel','a book of fairy tales','a travel guide to faraway places','a cookbook with great pictures']))}},
{x:30,z:-1.5,r:2.4,label:()=>'pencil|study at the desk',fn(){sitOn(30,-.62,Math.PI,.04,'focus');beep(500,.1,.04);say('you finish your homework in record time')}},
{x:26,z:1.5,r:1.8,label:()=>'book-open|curl up in the armchair',fn(){sitOn(26.05,1.45,.7,.0,'focus');say('so cozy, one more chapter')}},
{x:34.4,z:2.6,r:1.8,label:()=>'globe|spin the globe',fn(){beep(700,.3,.05);say('the globe spins and stops on '+pick(['Japan','Brazil','Egypt','Norway','Australia','Canada']))},label2:()=>'compass|plan a trip',fn2(){say('you plan a dream trip across the world')}});
/* spa and gym */
box(43.8,-5.4,4,3,2.5,0,{mat:wd(45,3,2)});box(43.8,-3.85,1.1,.06,2,0x8b5a2b,{solid:false});
lathe([[.001,0],[1.8,0],[1.8,.9],[1.5,.9],[1.5,.2],[.001,.2]],38.6,0,-5.1,M(0xe5e7eb,{roughness:.4,side:THREE.DoubleSide}));
addWater({x:38.6,z:-5.1,y:.75,w:3,d:3,round:true,color:0x1b9ac0,jets:[[38.1,-5.1],[39.1,-5.4],[38.6,-4.6]]});colliders.push({x1:36.55,x2:40.65,z1:-7.15,z2:-3.05});
box(43,1.8,.9,2.2,.15,0x111827,{r:.05});box(43,2.8,.9,.1,1.1,0x6b7280,{solid:false,y:.15});box(38,2.4,.8,2,.4,0,{mat:FAB(0x374151),r:.1});
mkPick('towel','layers','towel',new THREE.Mesh(rgeo(.4,.06,.3,.02),FAB(0xffffff)),37.2,.03,.5,.03);
items.push({x:43.8,z:-3.4,r:2.4,label:()=>'thermometer-sun|relax in the sauna',fn(){beep(250,.6,.04);say('warm, quiet and relaxing')}},
{x:38.6,z:-3.2,r:3,label:()=>'waves|soak in the jacuzzi',fn(){sitOn(38.6,-6.05,0,.12,'sleepy');me.soak(.9);splash(38.6,-5.4,.4,.2);beep(350,.5,.04);say('bubbles everywhere, pure bliss')}},
{x:43,z:1.8,r:2.2,label:()=>'footprints|run on the treadmill',fn(){auto=null;sitting=null;jog=7;P.x=43;P.z=1.6;P.h=0;P.v=0;beep(400,.2,.05);say('you jog five happy kilometers')}},
{x:38,z:2.4,r:2,label:()=>'dumbbell|lift weights',fn(){beep(200,.3,.06,'sawtooth');say('stronger every day')}});
/* pool hall: a sunken, tiled basin with steps at the shallow end */
{const X0=POOL.x0,X1=POOL.x1,Z0=POOL.z0,Z1=POOL.z1,D=POOL.deep,bt=surf('long_white_tiles',1.5,{color:0x9fd4dc,rough:.55,normal:1.2}),edge=STONE(0xf0e8da),cx=(X0+X1)/2,cz=(Z0+Z1)/2,W=X1-X0,Dz=Z1-Z0;
 plane(cx,cz,W,Dz,bt,-D);const side=(x,z,w,ry)=>{const g=new THREE.PlaneGeometry(w,D+.02),u=g.attributes.uv;for(let i=0;i<4;i++)u.setXY(i,u.getX(i)*w/1.5,u.getY(i)*D/1.5);const m=st(new THREE.Mesh(g,bt));m.position.set(x,-D/2+.01,z);m.rotation.y=ry;m.receiveShadow=true;scene.add(m)};side(cx,Z0,W,0);side(cx,Z1,W,Math.PI);side(X0,cz,Dz,PI2);side(X1,cz,Dz,-PI2);
 for(let i=0;i<6;i++)box(X0+.2+i*.4,cz,.4,Dz,D-.28-i*.27,0,{y:-D,solid:false,mat:bt});
 for(const[x,z,w,d]of[[cx,Z0-.2,W+.8,.4],[cx,Z1+.2,W+.8,.4],[X0-.2,cz,.4,Dz],[X1+.2,cz,.4,Dz]])box(x,z,w,d,.06,0,{y:-.03,solid:false,mat:edge,r:.02});
 for(let i=1;i<4;i++)box(cx+2,Z0+Dz*i/4,W-6,.12,.004,0x1f5f86,{y:-D+.002,solid:false,m:{roughness:.4}});
 const CH=M(0xdfe2e4,{metalness:1,roughness:.12});for(const s of[-.24,.24]){const c=new THREE.CatmullRomCurve3([[X1-6+s,-1,Z0+.06],[X1-6+s,.55,Z0+.06],[X1-6+s,.8,Z0-.12],[X1-6+s,.7,Z0-.42],[X1-6+s,.02,Z0-.5]].map(q=>new THREE.Vector3(...q)));const m=st(new THREE.Mesh(new THREE.TubeGeometry(c,40,.022,10),CH));m.castShadow=true;scene.add(m)}for(let i=0;i<3;i++)box(X1-6,Z0+.08,.48,.06,.025,0,{y:-.35-i*.28,solid:false,mat:CH})}
for(const x of[21,24,33,36]){box(x,5,.9,1.6,.4,0,{mat:FAB(0xe6ddcd,1),r:.12});box(x,4.35,.9,.4,.8,0,{solid:false,mat:FAB(0xe6ddcd,1),r:.12})}
for(const x of[22.5,34]){box(x,13.3,.08,.08,2.4,0x6b7280,{solid:false});const um=new THREE.Mesh(new THREE.ConeGeometry(1.4,.45,8,3,true),FAB(0xe9dcc4,1).clone());um.material.side=2;um.castShadow=true;um.position.set(x,2.45,13.3);scene.add(um)}
leafPlant(11.5,5.2,0xd97706,1.4);leafPlant(44.5,5.2,0xd97706,1.4);leafPlant(11.5,13,0xd97706,1.4);leafPlant(44.5,13,0xd97706,1.4);place('wicker_basket_01',22.3,0,4.7,.4,1.7);place('fishermans_hat',33.1,.44,5.4,.4);place('boombox',19.4,0,4.5,.3,.9);place('potted_plant_04',45.2,0,8,0,1.6);place('jug_01',34.3,0,4.9,1,.8);
const duck=new THREE.Group();{const ym=M(0xfacc15,{roughness:.5}),b1=new THREE.Mesh(new THREE.SphereGeometry(.16,12,10),ym),h1=new THREE.Mesh(new THREE.SphereGeometry(.1,10,8),ym),bk=new THREE.Mesh(new THREE.BoxGeometry(.1,.04,.06),M(0xf97316));b1.scale.set(1.2,.9,1);h1.position.set(.1,.18,0);bk.position.set(.2,.17,0);duck.add(b1,h1,bk)}
mkPick('duck','bird','rubber duck',duck,24.5,.16,13.2,.16);
/* toys that float: beach ball, swim ring, air mattress */
{const ballT=tex(256,128,(g,w,h)=>{const c=['#f4efe6','#d9534a','#f4efe6','#2f7fb8','#f4efe6','#e8b23c'];c.forEach((k,i)=>{g.fillStyle=k;g.fillRect(i*w/6,0,w/6+1,h)});g.fillStyle='#f4efe6';g.fillRect(0,0,w,7);g.fillRect(0,h-7,w,7)});
 const bb=new THREE.Group(),bm=new THREE.Mesh(new THREE.SphereGeometry(.25,40,28),M(0xffffff,{map:ballT,roughness:.28}));bm.rotation.z=.5;bb.add(bm);const ringT=tex(256,64,(g,w,h)=>{for(let i=0;i<16;i++){g.fillStyle=i%2?'#e58a78':'#f6eee2';g.fillRect(i*w/16,0,w/16+1,h)}});
 const rg=new THREE.Group(),rm=new THREE.Mesh(new THREE.TorusGeometry(.4,.13,24,60),M(0xffffff,{map:ringT,roughness:.25}));rm.rotation.x=PI2;rg.add(rm);const lg=new THREE.Group(),gm=new THREE.BoxGeometry(1.8,.16,.74,60,4,8),p=gm.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),e=Math.min(1,(.9-Math.abs(x))*9,(.37-Math.abs(z))*9);p.setY(i,y*(.35+.65*Math.sqrt(Math.max(0,e)))*(.86+.14*Math.abs(Math.sin(x*14)))+(x>.62?.06*(y>0?1:0):0))}gm.computeVertexNormals();lg.add(new THREE.Mesh(gm,M(0x4f9fb0,{roughness:.3})));
 for(const g of[bb,rg,lg]){g.traverse(o=>{o.castShadow=o.receiveShadow=true});scene.add(g)}addFloat(bb,.25,.25,24,8.2,{lift:.13});addFloat(rg,.52,.13,30.5,10.4,{lift:.05});addFloat(lg,.8,.08,35,8.6,{lift:.03})}
jumpIn=()=>{if(inPool(P.x,P.z))return say('you are already in');dancing=0;sitting=null;const z=P.z<POOL.cz?POOL.z0+1.3:POOL.z1-1.3,x=clamp(P.x,POOL.x0+4,POOL.x1-1.2);auto=[{x,z:P.z<POOL.cz?POOL.z0-.5:POOL.z1+.5,run:1,near:.45},{x,z,leap:1}];me.express('joy',3);say(pick(['here goes, a running jump','last one in','cannonball']))};
laps=()=>{const z=POOL.cz;auto=[];if(!inPool(P.x,P.z)){jumpIn()}for(let i=0;i<2;i++)auto.push({x:POOL.x1-1.4,z:z+.9,near:.7},{x:POOL.x0+4.2,z:z-.9,near:.7});say('you swim some easy laps')};
items.push({x:28,z:5.4,r:12.5,pool:1,label:()=>inPool(P.x,P.z)?'waves-ladder|swim laps':'waves-ladder|jump in the pool',fn(){inPool(P.x,P.z)?laps():jumpIn()},label2:()=>inPool(P.x,P.z)?'droplets|splash around':'waves|swim laps',fn2(){if(inPool(P.x,P.z)){splashy=1.2;me.express('joy',3);say('splash, splash, splash')}else laps()}},
{x:28,z:12.9,r:12.5,pool:1,label:()=>'waves-ladder|jump in the pool',fn(){jumpIn()}},
{x:22.5,z:5,r:2.2,label:()=>'sun-medium|sunbathe on a lounger',fn(){sitOn(24,5.15,0,-.03);say('warm sun and a cool drink')}},{x:34.5,z:5,r:2.2,label:()=>'sun-medium|sunbathe on a lounger',fn(){sitOn(33,5.15,0,-.03);say('warm sun and a cool drink')}});

likes.popcorn=['Goldie','Hop'];likes.duck=['Luna'];likes.towel=[];
/* guest bedroom */
place('GothicBed_01',-20,0,-5.55,0,1.35);solid(-20,-5.55,2.1,2.8);place('throw_pillows_01',-20,.9,-6.4,0,1.25,{tint:0xd8e4ff});[-21.5,-18.4].forEach((x,i)=>{place('ClassicNightstand_01',x,0,-6.6,0,.95);solid(x,-6.6,.5,.4);place(i?'potted_plant_04':'standing_picture_frame_01',x,.665,-6.6,i*2-1.2,1)});
box(-12.5,-6.56,2,.66,2.35,0,{mat:WOOD(44)});for(let i=0;i<4;i++){box(-13.25+i*.5,-6.215,.47,.025,2.2,0,{y:.08,solid:false,mat:WOOD(50),r:.01});ball(-13.25+i*.5+(i%2?-.18:.18),1.15,-6.18,.017,0xb08d4a,{metalness:.9,roughness:.25})}place('vintage_suitcase',-14.4,0,-6.2,.15,.75);place('ArmChair_01',-11.6,0,-.6,-2.1,1);solid(-11.6,-.6,.75,.75);place('side_table_tall_01',-11.5,0,.6,0,.75);place('book_encyclopedia_set_01',-11.62,.57,.6,.2,.5);place('sofa_02',-17,0,3.3,Math.PI,1);solid(-17,3.3,1.8,.7);
for(const[n,x]of[['hanging_picture_frame_02',-21.6],['fancy_picture_frame_02',-23.2]])place(n,x,1.8,-6.88,0,1);
box(-17,-1.5,4,3,.022,0,{y:.004,solid:false,mat:CARPET(0x9d97a6)});
const gw=new THREE.Mesh(new THREE.PlaneGeometry(3,1.6),winMat);gw.position.set(-16,1.8,-6.88);gw.userData.sky=1;scene.add(gw);
items.push({x:-20,z:-5,r:2.4,label:()=>'moon-star|take a nap',fn(){beep(250,.5,.04);say('a quick nap, so refreshing')}});
/* art studio */
const artC=document.createElement('canvas');artC.width=256;artC.height=256;const artG=artC.getContext('2d');
const PAL=[['#efe4d2','#d9a679','#b5654a','#5d6f64','#2f3e46'],['#f1e9dc','#e3b7a0','#a9708d','#56607f','#27304a'],['#eee7d6','#c9c27e','#7f9a6b','#4b7065','#26443f'],['#f3e8de','#e8c07d','#cf7f57','#7b4b56','#33293c']];
const abstract=(g,w,h)=>{const p=pick(PAL);g.fillStyle=p[0];g.fillRect(0,0,w,h);g.fillStyle=p[1];g.beginPath();g.arc(w*(.25+R()*.5),h*(.25+R()*.12),w*(.09+R()*.08),0,7);g.fill();for(let i=1;i<5;i++){const y=h*(.3+i*.14),a=R()*6,f=1+R()*1.6;g.fillStyle=p[i];g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=2)g.lineTo(x,y+Math.sin(x/w*f*5+a)*h*.06+Math.sin(x/w*13+a*2)*h*.012);g.lineTo(w,h);g.fill();g.globalAlpha=.1;for(let k=0;k<260;k++){g.fillStyle=k%2?'#fff':'#000';g.fillRect(R()*w,y+R()*h*.2,8+R()*22,1)}g.globalAlpha=1}};
const drawArt=()=>abstract(artG,256,256);drawArt();
const artT=new THREE.CanvasTexture(artC);artT.colorSpace=THREE.SRGBColorSpace;
[-33.5,-30,-26.5].forEach((x,i)=>{box(x,-5.5,1.4,.1,1.8,0,{y:.7,solid:false,mat:i===1?M(0xffffff,{map:artT}):M(0xffffff,{map:tex(256,256,abstract)})});[-.5,.5].forEach(d=>box(x+d,-5.6,.08,.08,.8,0x6b4a2b,{solid:false}))});
table(-31,2.2,2.5,.9,.8,WOOD(55));place('jug_01',-31.9,.8,2.2,0,.7);place('stationery_supplies',-31.5,.88,2.1,0,.8);place('wicker_basket_01',-30.3,.8,2.2,.3,.8);place('marble_bust_01',-30.9,.8,2.25,2.9,.8);place('concrete_cat_statue',-32.1,.8,2.45,2,.8);place('ceramic_vase_01',-34.9,0,-1.5,0,1.8);place('brass_vase_01',-35.2,0,.5,0,1.1);place('mid_century_lounge_chair',-25.3,0,-2.2,-1.9,.9);solid(-25.3,-2.2,.8,.8);
table(-27,1.5,.8,.8,.8,WOOD(40));const vase=lathe([[.001,0],[.13,0],[.2,.17],[.12,.36],[.16,.46],[.14,.46],[.1,.36],[.001,.05]],-27,.8,1.5,M(0xa8583a,{side:THREE.DoubleSide,roughness:.75}),1);
items.push({x:-30,z:-4.5,r:3.6,label:()=>'palette|paint a new picture',fn(){drawArt();artT.needsUpdate=true;beep(600,.2);say(pick(['a bold abstract masterpiece','a colorful dreamscape','your best painting yet']))}},
{x:-27,z:1.5,r:1.9,label:()=>'amphora|shape a vase',fn(){vase.scale.set(.7+R()*.6,.7+R()*.6,.7+R()*.6);beep(300,.3,.04);say('you shape the clay into a new vase')}});
/* dressing room */
for(const x of[-43.4,-41,-38.6])place('ornate_mirror_01',x,1.55,-6.88,0,2.3);
box(-45.6,-3,.04,5,.04,0,{y:1.85,solid:false,mat:BR});for(let i=0;i<17;i++){const c=new THREE.Color().setHSL([.0,.08,.12,.55,.6,.95][i%6],.22+R()*.25,.25+R()*.45),g=new THREE.PlaneGeometry(.44,.8+R()*.35,14,1),p=g.attributes.position;for(let k=0;k<p.count;k++){p.setZ(k,Math.sin(p.getX(k)*30+i)*.018);if(p.getY(k)>0)p.setX(k,p.getX(k)*.72)}g.computeVertexNormals();const m=st(new THREE.Mesh(g,surf(['rough_linen','velour_velvet','poly_wool_herringbone'][i%3],.5,{color:c.getHex(),side:2})));m.position.set(-45.55,1.36,-5.3+i*.28);m.rotation.y=.12*(R()-.5);m.castShadow=m.receiveShadow=true;scene.add(m)}
box(-38,-6.5,2.6,.5,.5,0,{mat:WOOD(70)});place('fishermans_hat',-38.8,.53,-6.5,.3);place('wicker_basket_01',-38.1,.5,-6.5,.1,1);place('vintage_suitcase',-36.5,0,-5,-PI2,.8);place('Ottoman_01',-41,0,-1.6,0,1);solid(-41,-1.6,.8,.6);place('postcard_set_01',-36.12,1.6,-.6,-PI2,.8);
items.push({x:-41,z:-5.5,r:2.8,label:()=>'shirt|try on outfits',fn(){items[2].fn()}},{x:-41,z:-3.5,r:2.2,label:()=>'scissors|restyle hair',fn(){items[3].fn()}});
/* game room */
box(-28,9,4.4,2.3,.16,0,{y:.72,solid:false,mat:WOOD(30),r:.03});solid(-28,9,4.4,2.3);for(const a of[-1.9,1.9])for(const b of[-.85,.85])lathe([[.001,0],[.06,0],[.09,.1],[.06,.3],[.1,.72],[.001,.72]],-28+a,0,9+b,WOOD(30));box(-28,9,4,1.9,.02,0,{y:.865,solid:false,mat:FAB(0x1f6b45,2)});for(let i=0;i<10;i++)ball(-29+(i%4)*.09+R()*.02+(i>6?1.4*R():0),.925,8.75+(i/4|0)*.1,.04,new THREE.Color().setHSL([.0,.12,.6,.35,.75][i%5],.7,.4),{roughness:.06});for(const s of[-.3,.25])box(-27.4,9+s,1.5,.022,.022,0,{y:.9,solid:false,mat:WOOD(80),r:.01});
const scr2=box(-20,13.78,3.4,.06,1.6,0,{y:.85,solid:false,dyn:1,m:{color:0x040405,emissive:0x000000,roughness:.1}});box(-20,13.55,4.4,.5,.5,0,{mat:WOOD(30)});place('gaming_console',-20.8,.5,13.5,Math.PI,1.1);place('boombox',-18.5,.5,13.55,Math.PI,.9);place('potted_plant_04',-21.8,.5,13.5,0,1.1);
place('sofa_03',-20,0,11.1,0,1.2,{tint:0xd8e0ff});solid(-20,11.1,3.3,1);place('modern_coffee_table_01',-20,0,12.3,PI2,1);place('gamepad',-19.8,.4,12.3,2.6,.62);place('gamepad',-20.3,.4,12.2,3.3,.62);
bean(-40,9,0xb9737d);bean(-37.5,10.3,0x5f7f96);bean(-43,11,0xc99b57);place('dartboard',-45.87,1.72,9,PI2,1.1);place('wooden_bookshelf_worn',-34,0,4.42,0,1);solid(-34,4.4,1.3,.5);place('football',-36,0,12.6,1,.9);for(const[n,x]of[['hanging_picture_frame_01',-25.4],['fancy_picture_frame_01',-27.2],['hanging_picture_frame_02',-24]])place(n,x,1.6,4.12,0,1.2);
arcade(-45.3,6,PI2,0x3a1c14,0x84cc16);
const gS=screen(scr2,110);let gOn=false;
items.push({x:-28,z:9,r:3.2,label:()=>'circle-dot|play pool',fn(){beep(450,.1,.06);say(pick(['you sink the 8 ball','a perfect break','so close, try again']))},label2:()=>'trophy|try a trick shot',fn2(){beep(700,.15,.06);say('what a trick shot')}},
{x:-20,z:11.5,r:4,label:()=>gOn?'gamepad-2|turn off the console':'gamepad-2|play video games',fn(){if(!gOn)sitOn(-20,11.1,0,.06,'focus');gOn=!gOn;gS.set(gOn);beep(350,.15);say(gOn?'you boot up a racing game':'console off')}},
{x:-44,z:6,r:2,label:()=>'worm|play Snake',fn(){openGame('snake')},label2:()=>'coins|insert coin',fn2(){beep(1400,.1,.08,'square');say('ching! one credit')}},
{x:-39,z:10,r:3.5,label:()=>'armchair|relax on the bean bags',fn(){sitOn(-40,9.05,0,-.06);say('so squishy and comfy')}});

/* snake mini game */
window.snakeGame=function(){cancelAnimationFrame(gloop);gc.style.display='block';gtitle.textContent='Snake';const g=gc.getContext('2d'),C=15,RW=20,S=24;
 let sn=[[7,10],[6,10],[5,10]],dir=[1,0],nd=[1,0],food=[3,4],pts=0,tm=0,over=false,last=performance.now();
 const setD=(x,y)=>{if(x!==-dir[0]||y!==-dir[1])nd=[x,y]};
 gKeyHook=(k,d)=>{if(!d)return;if(k==='arrowleft'||k==='a')setD(-1,0);if(k==='arrowright'||k==='d')setD(1,0);if(k==='arrowup'||k==='w')setD(0,-1);if(k==='arrowdown'||k==='s')setD(0,1)};
 gbody.innerHTML=[['sl','chevron-left','Left'],['su','chevron-up','Up'],['sd','chevron-down','Down'],['sr','chevron-right','Right']].map(a=>`<button class="ico" id="${a[0]}" aria-label="${a[2]}">${ic(a[1])}</button>`).join('');
 document.getElementById('sl').onclick=()=>setD(-1,0);document.getElementById('su').onclick=()=>setD(0,-1);document.getElementById('sd').onclick=()=>setD(0,1);document.getElementById('sr').onclick=()=>setD(1,0);
 const step=now=>{tm+=now-last;last=now;if(tm>120){tm=0;dir=nd;const h=[sn[0][0]+dir[0],sn[0][1]+dir[1]];if(h[0]<0||h[1]<0||h[0]>=C||h[1]>=RW||sn.some(s=>s[0]===h[0]&&s[1]===h[1]))over=true;else{sn.unshift(h);if(h[0]===food[0]&&h[1]===food[1]){pts++;beep(900,.08,.06);food=[Math.floor(R()*C),Math.floor(R()*RW)]}else sn.pop()}}
  g.fillStyle='#17131f';g.fillRect(0,0,360,480);g.fillStyle='#e08a7c';g.fillRect(food[0]*S+3,food[1]*S+3,S-6,S-6);sn.forEach((s,i)=>{g.fillStyle=i?'#7fb58c':'#cfe8d2';g.fillRect(s[0]*S+1,s[1]*S+1,S-2,S-2)});gscore.textContent=pts+' points';
  if(over){g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,0,360,480);g.fillStyle='#fff';g.font='28px system-ui';g.textAlign='center';g.fillText('Game over, '+pts,180,230);gbody.innerHTML='<button id="again">Play again</button>';document.getElementById('again').onclick=window.snakeGame;return}
  gloop=requestAnimationFrame(step)};
 gloop=requestAnimationFrame(step)};
/* driving controls */
const DR=window.DR={g:0,b:0,s:0,h:0,cock:false},whl=document.getElementById('wheel');let wdg=0,drag=false,a0=0,w0=0;
const ang=e=>{const r=whl.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI};
whl.addEventListener('pointerdown',e=>{drag=true;a0=ang(e);w0=wdg;whl.setPointerCapture(e.pointerId);e.preventDefault()});
whl.addEventListener('pointermove',e=>{if(!drag)return;let d=ang(e)-a0;if(d>180)d-=360;if(d<-180)d+=360;wdg=clamp(w0+d,-120,120)});
['pointerup','pointercancel'].forEach(ev=>whl.addEventListener(ev,()=>{drag=false}));
[['pGas','g'],['pBrake','b'],['pHand','h']].forEach(a=>{const b=document.getElementById(a[0]);b.addEventListener('pointerdown',e=>{e.preventDefault();DR[a[1]]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>{DR[a[1]]=0}))});
document.getElementById('bView').onclick=()=>{DR.cock=!DR.cock};document.getElementById('bRadio').onclick=()=>{ctx();if(radio.on)radio.next();else radio.play();say('now playing: '+radio.name)};
document.getElementById('bSigL').onclick=()=>{pcar.sig=pcar.sig===1?0:1;pcar.sigT=0};document.getElementById('bSigR').onclick=()=>{pcar.sig=pcar.sig===-1?0:-1;pcar.sigT=0};document.getElementById('bLamp').onclick=()=>{pcar.lamps=!(pcar.lamps??gfx.dark)};document.getElementById('bRoof').onclick=()=>toggleRoof();
{const j=document.getElementById('bJump');j.addEventListener('pointerdown',e=>{e.preventDefault();jumpBuf=.16})}
addEventListener('keydown',e=>{if(driving&&e.key.toLowerCase()==='v')DR.cock=!DR.cock});
anim.push((t,dt)=>{document.body.classList.toggle('drv',driving);if(!drag)wdg*=Math.max(0,1-7*dt);DR.s=-wdg/90;whl.style.transform='rotate('+wdg+'deg)';if(!driving){DR.g=0;DR.b=0}});
/* minimap */
const mc=document.getElementById('mini'),mg=mc.getContext('2d');
anim.push(()=>{const px=driving?pcar.x:P.x,pz=driving?pcar.z:P.z,s=.8,W=mc.width,H=mc.height;mg.fillStyle='#46703a';mg.fillRect(0,0,W,H);mg.drawImage(city.map,(city.mapX-px)*s+W/2,(city.mapZ-pz)*s+H/2,city.map.width*s,city.map.height*s);mg.fillStyle='#d9d2c5';mg.fillRect((-46-px)*s+W/2,(-7-pz)*s+H/2,92*s,21*s);mg.fillStyle='#d9534a';mg.beginPath();mg.arc((pcar.x-px)*s+W/2,(pcar.z-pz)*s+H/2,7,0,7);mg.fill();mg.fillStyle='#fff';mg.beginPath();mg.arc(W/2,H/2,7,0,7);mg.fill();mg.strokeStyle='rgba(20,17,15,.7)';mg.lineWidth=2.5;mg.stroke();hooks.mini?.(mg,x=>(x-px)*s+W/2,z=>(z-pz)*s+H/2,W)});
})();
Object.defineProperties(G,{keys:{get:()=>keys},driving:{get:()=>driving},held:{get:()=>held},near:{get:()=>near},sitting:{get:()=>sitting},auto:{get:()=>auto,set:v=>{auto=v}},night:{get:()=>night},inTown:{get:()=>P.z>15&&!isUp()||driving},up:{get:()=>!driving&&isUp()},camYaw:{get:()=>camYaw,set:v=>{camYaw=v}},camPitch:{get:()=>camPitch,set:v=>{camPitch=v}},orbit:{set:v=>{orbit=v}},zoom:{get:()=>zoom,set:v=>{zoom=v}},dance:{set:v=>{dancing=v}},viewHook:{set:f=>{viewHook=f}},idle:{get:()=>idleT},hidTown:{get:()=>hidTown},room:{get:()=>driving?'':isUp()?roomAt2(P.x,P.y,P.z)?.[0]||'terrace':P.z<14.1?roomAt(P.x,P.z)?.[0]||'':'out'}});
Object.assign(G,{beep,noise,screen,toggleMusic,scene,THREE,openGame,closeGame,burst,splash,gc,mini:gkey=>{gKeyHook=gkey},P,me,items,colliders,pets,dog,cat,bunny,shell,hamster,kiwi,parrot,pcar,pc,phys,traffic,city,carItem,anim,joy:()=>joy,say,cap,seg,box,ball,lathe,plane,table,solid,M,FAB,WOOD,STONE,CARPET,surf,rgeo,tex,mkPick,take,drop,sitOn,stand,blocked:(x,z,p,y)=>blocked(x,z,p,y??(isUp()?P.y:0)),groundAt,setHour,setRain,setLamp,setNight,enterCar,exitCar,segH,TOUCH,NAMES,NAME,drawArt:null,st,outdoors,sc5,release(it){if(held===it){held=null;it.held=false;hud()}},stopClimb(){climb=null}});
buildMansion(city.mats);bld.push({x1:-22.4,x2:22.4,z1:-13.4,z2:5.6,h:12},{x1:-46.4,x2:46.4,z1:-7,z2:14.2,h:3.6});life(G);const HS=finish(statics);sky.lamps=1;setHour(save.hour??10);setRain(save.rain);setTimeout(()=>say('welcome home, '+NAME+'. walk around, meet the pets and make yourself comfortable'),900);
/* ---------- input & loop ---------- */
const qGoal=new THREE.Quaternion(),UP=new THREE.Vector3(0,1,0),eyeP=new THREE.Vector3(),lookP=new THREE.Vector3();
// what catches her eye: the closest pet, else whatever she could use right now
function lookFor(){let b=null,bd=3;for(const p of pets){const d=Math.hypot(p.g.position.x-P.x,p.g.position.z-P.z);if(d<bd){bd=d;b=p}}if(b)return lookP.set(b.g.position.x,b.g.position.y+(b.kind==='dog'?.6:.2),b.g.position.z);if(near&&!near.p&&bd>1&&!sitting){const q=ipos(near);return lookP.set(q.x,(q.y||0)+.95,q.z)}return null}
const joy={x:0,y:0};let idleT=0;let runT=0,wake=0;const keys={w:0,a:0,s:0,d:0,shift:0,' ':0},map={arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const k=e.key.toLowerCase();if(hooks.key?.(k,e)){e.preventDefault();return}if(k==='escape'&&gp.classList.contains('open')){toggleGfx();return}if(k==='g'&&!gameOpen){toggleGfx();return}if(gameOpen){if(k==='escape')closeGame();else if(gKeyHook)gKeyHook(k,1);e.preventDefault();return}if(k==='q'){drop();return}if(k===' '&&!driving){if(!e.repeat)jumpBuf=.16;e.preventDefault();return}if(k==='e'||k==='enter'){if(!e.repeat)doAct();e.preventDefault();return}if(k==='f'){if(!e.repeat)doAct2();return}if(driving&&!e.repeat){if(k==='z')return void(pcar.sig=pcar.sig===1?0:1,pcar.sigT=0);if(k==='x')return void(pcar.sig=pcar.sig===-1?0:-1,pcar.sigT=0);if(k==='l')return void(pcar.lamps=!(pcar.lamps??gfx.dark));if(k==='c')return toggleRoof()}if(k==='r'&&!e.repeat&&!panelOpen()){ctx();radio.play();return}if(k===' ')e.preventDefault();const m=map[k]||k;if(m in keys)keys[m]=1});
addEventListener('keyup',e=>{const k=e.key.toLowerCase(),m=map[k]||k;if(gameOpen&&gKeyHook)gKeyHook(k,0);if(m in keys)keys[m]=0});
document.querySelectorAll('.pad button').forEach(b=>{const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=0))});
// simplified collision: axis-aligned boxes in an 8 m spatial hash, so each test looks at a handful instead of all of them
const CELL=8,hash=new Map();let hashed=0;function rehash(){for(;hashed<colliders.length;hashed++){const c=colliders[hashed];if(c===carCol)continue;for(let i=Math.floor((c.x1-1.3)/CELL);i<=Math.floor((c.x2+1.3)/CELL);i++)for(let j=Math.floor((c.z1-1.3)/CELL);j<=Math.floor((c.z2+1.3)/CELL);j++){const k=i*4096+j;let l=hash.get(k);if(!l)hash.set(k,l=[]);l.push(c)}}}
const hits=(c,x,z,pad)=>x>c.x1-pad+.2&&x<c.x2+pad-.2&&z>c.z1-pad+.2&&z<c.z2+pad-.2;
function blocked(x,z,pad,y=0){pad=pad||0;if(blocked2(x,z,pad,y))return true;if(y>2.6)return z>30&&(deckAt(x,z,y)===null||solids.some(c=>hits(c,x,z,pad)));if(hashed<colliders.length)rehash();if(z<-6.6||(z<13.9?(x<-45.6||x>45.6):(x<-LIM.x||x>LIM.x&&!seaside(x,z)||z>LIM.z)))return true;if(hits(carCol,x,z,pad))return true;const l=hash.get(Math.floor(x/CELL)*4096+Math.floor(z/CELL));if(l)for(const c of l)if(hits(c,x,z,pad))return true;return false}
addEventListener('resize',resize);resize();
const clock=new THREE.Clock();camera.position.set(P.x,F1+2.4,P.z+1.4);
/* ===== cameras, realistic avatar, car effects, graphics panel ===== */
let camX0=-9.5,camX1=9.5,camYaw=0,camPitch=.92,moveYaw=0,moveOn=false,orbit=0,wasOut=false,camD=10.5,lookY=0,dragging=null;
const cv0=renderer.domElement;
// every finger on the scene is tracked by its pointer id: one orbits with inertia, two pinch to zoom. The stick, wheel and pedals own their own pointers
const pointers=new Map();let zoom=1,spinY=0,spinP=0,pinch=0,movedAt=0;
cv0.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);cv0.setPointerCapture(e.pointerId);spinY=spinP=0;pinch=0;dragging=1;ctx()});
cv0.addEventListener('pointermove',e=>{const q=pointers.get(e.pointerId);if(!q)return;const dx=e.clientX-q[0],dy=e.clientY-q[1];q[0]=e.clientX;q[1]=e.clientY;if(pointers.size>1){const[a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom=clamp(zoom*pinch/Math.max(d,20),.5,1.9);pinch=d;return}if(viewHook&&viewHook(dx,dy,e))return;const g=TOUCH?.0075:.006,now=performance.now(),h=Math.max(.008,(now-movedAt)/1000);movedAt=now;orbit=4;camYaw-=dx*g;camPitch=clamp(camPitch+dy*g*.65,.02,1.25);spinY+=(clamp(-dx*g/h,-7,7)-spinY)*.4;spinP+=(clamp(dy*g*.65/h,-4,4)-spinP)*.4});
for(const k of['pointerup','pointercancel','lostpointercapture'])cv0.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=0;if(!pointers.size)dragging=null;if(performance.now()-movedAt>70)spinY=spinP=0});
cv0.addEventListener('wheel',e=>{zoom=clamp(zoom*Math.exp(e.deltaY*.0011),.5,1.9);e.preventDefault()},{passive:false});cv0.addEventListener('contextmenu',e=>e.preventDefault());
let viewHook=null;function glide(dt){if(pointers.size||Math.abs(spinY)+Math.abs(spinP)<.01)return;camYaw+=spinY*dt;camPitch=clamp(camPitch+spinP*dt,.02,1.25);const k=Math.exp(-dt*4.5);spinY*=k;spinP*=k;orbit=Math.max(orbit,2.5)}
const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
// pull the camera in when a building or tree-lined wall is between it and the target
function clearCam(tx,ty,tz){let x=camera.position.x,y=camera.position.y,z=camera.position.z;for(let i=0;i<8;i++){let hit=false;for(const b of bld)if(Math.abs(b.x1-x)<40&&Math.abs(b.z1-z)<40&&segHit(b,x,y,z,tx,ty,tz)){hit=true;break}if(!hit)break;x+=(tx-x)*.2;y+=(ty-y)*.2;z+=(tz-z)*.2}
 // her own house: stay in front of the facade and its lights
 if(tz>14.9&&ty<4&&z<14.75&&y<3.9&&Math.abs(x)<46.5){const k=(tz-14.75)/(tz-z);x=tx+(x-tx)*k;y=ty+(y-ty)*k+(1-k)*.5;z=14.75}camera.position.set(x,Math.max(y,groundY(x,z)+.35),z)}
let airY=0,baseY=F1;
function walkCam(dt,moving){
 const rm2=roomAt2(P.x,P.y,P.z),out=isUp()?!rm2:P.z>15,lv=floorAt(P.x,P.z,P.y);camera.fov=50;if(out!==wasOut){wasOut=out;orbit=0;if(out)camPitch=.3}
 const k=1-Math.exp(-dt*4),shop=out&&P.y<2.6?G.shopAt?.(P.x,P.z):null;
 if(shop){orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging){camYaw=turn(camYaw,shop.yaw,k*.7);camPitch+=(.34-camPitch)*k*.6}}
 else if(out){orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging){if(P.z<24&&!moving)camYaw=turn(camYaw,Math.PI,k*.5);else if(moving)camYaw=turn(camYaw,P.h+Math.PI,k*.16);camPitch+=(.27-camPitch)*k*.3}}
 else{orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging){camYaw=turn(camYaw,0,k*.6);camPitch+=(.3-camPitch)*k*.6}}
 camD+=((shop?5.2:out?G.scoot?7.4:6.6:rm2?.[0]==='foyer'?5.6:4.7)*zoom-camD)*k;lookY+=((out?1.35:1.22)-lookY)*k;MU.uCut.value.set(P.x,rm2?P.y:0,P.z,out?0:1);
 const c=Math.cos(camPitch)*camD,gy=lv>.2?(airY=0,(Math.abs(baseY-lv)>2.4?baseY=lv:baseY+=(lv+Math.max(0,P.y-lv)*.6-baseY)*Math.min(1,k*2.4)),baseY):(baseY=0,groundY(P.x,P.z)+(airY+=((P.y>.05?P.y*.6:0)-airY)*k*2,airY));camera.position.set(P.x+Math.sin(camYaw)*c,gy+lookY+Math.sin(camPitch)*camD,P.z+Math.cos(camYaw)*c);
 if(shop){camera.position.x=clamp(camera.position.x,Math.min(shop.x1+.5,P.x),Math.max(shop.x2-.5,P.x));if(shop.yaw)camera.position.z=Math.min(camera.position.z,Math.max(shop.z2-.5,P.z));else camera.position.z=Math.max(camera.position.z,Math.min(shop.z1+.5,P.z))}else if(out)clearCam(P.x,gy+1.3,P.z);else if(rm2){const m=rm2[0]==='foyer'?.5:.4,cx=clamp(camera.position.x,Math.min(rm2[1]+m,P.x),Math.max(rm2[3]-m,P.x)),cz=clamp(camera.position.z,Math.min(rm2[2]+m,P.z),Math.max(rm2[4]-.25,P.z)),lost=camD-Math.hypot(cx-P.x,cz-P.z);camera.position.x=cx;camera.position.z=cz;if(lost>2.2)camera.position.y=Math.min(camera.position.y+(lost-2.2)*.28,gy+3.2)}else{const r=roomAt(P.x,P.z);if(r){camX0+=(r[1]+.45-camX0)*k;camX1+=(r[3]-.45-camX1)*k;camera.position.x=clamp(camera.position.x,Math.min(camX0,P.x),Math.max(camX1,P.x))}}camera.lookAt(P.x,gy+lookY,P.z)}
let chase=null;const lookC=new THREE.Vector3(),camP=new THREE.Vector3(),camV=new THREE.Vector3(),lookS=new THREE.Vector3(),wantC=new THREE.Vector3();
// chase camera: a critically damped spring drags it behind the car while the aim point looks ahead into the bend
function chaseCam(dt,fx,fz){orbit=Math.max(0,orbit-dt);const sp=Math.hypot(phys.vx,phys.vz),mv=sp>2&&phys.v>0?Math.atan2(phys.vx,phys.vz):pcar.h,back=pcar.h+Math.atan2(Math.sin(mv-pcar.h),Math.cos(mv-pcar.h))*.45+Math.PI,k=1-Math.exp(-dt*3.2);if(chase===null){camYaw=back;camPitch=.2}if(!orbit&&!pointers.size){camYaw=turn(camYaw,back,k);camPitch+=(.19-camPitch)*k}
 const D=(5.9+sp*.055)*zoom,c=Math.cos(camPitch)*D,q=clamp(sp/18,0,1);wantC.set(pcar.x+Math.sin(camYaw)*c,pcar.y+1.05+Math.sin(camPitch)*D,pcar.z+Math.cos(camYaw)*c);const ahead=1.2+sp*.16,la=phys.steer*sp*.22*(orbit?0:1);lookC.set(pcar.x+fx*ahead+fz*la,pcar.y+.92,pcar.z+fz*ahead-fx*la);
 if(chase===null){chase=1;camP.copy(wantC);camV.set(phys.vx,0,phys.vz);lookS.copy(lookC)}const w=orbit||pointers.size?22:11;for(const a of['x','y','z']){const v=a==='x'?phys.vx:a==='z'?phys.vz:0,e=camP[a]-wantC[a],r=(camV[a]-v)+w*e,x=Math.exp(-w*dt);camP[a]=wantC[a]+(e+r*dt)*x;camV[a]=v+((camV[a]-v)-w*r*dt)*x}lookS.lerp(lookC,1-Math.exp(-dt*12));
 camera.position.copy(camP);if(phys.slip>.25&&sp>6)camera.position.y+=Math.sin(gfx.t*47)*.012*phys.slip;camera.fov+=(50+q*13-camera.fov)*(1-Math.exp(-dt*3));camera.fov=Math.round(camera.fov*4)/4;clearCam(pcar.x,pcar.y+1.2,pcar.z);camera.lookAt(lookS)}
function updateMe(dt,t){if(driving)return;me.g.position.set(P.x,P.y,P.z);qGoal.setFromAxisAngle(UP,P.h);if(sitting)me.g.quaternion.copy(qGoal);else me.g.quaternion.slerp(qGoal,1-Math.exp(-dt*22));me.dance=dancing>0;me.hold=!!held;me.update(dt,jog>0?2.6:G.scoot?0:P.v,t)}
/* exhaust smoke and hot air around the car, splashes near water */
const exh=[-.3,.3].map(o=>{const s={pos:new THREE.Vector3(),r:.045,h:1.0,dens:1.2,phase:o,on:false};gfx.smoke.push(s);return{o,s}}),hot={pos:new THREE.Vector3(),r:.8,h:1.5,k:.55,on:false},hood={pos:new THREE.Vector3(),r:1,h:.9,k:.3,on:false};gfx.heat.push(hot,hood);
function heroFx(){const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(!driving)chase=null;for(const e of exh){e.s.on=driving;e.s.dens=.35+1.5*Math.max(0,1-Math.abs(pcar.v)/9);e.s.pos.set(pcar.x-fx*2.6+fz*e.o,pcar.y+.5,pcar.z-fz*2.6-fx*e.o)}spot.position.set(pcar.x+fx*2,pcar.y+.9,pcar.z+fz*2);spt.position.set(pcar.x+fx*12,pcar.y,pcar.z+fz*12);hot.on=hood.on=driving;hot.pos.set(pcar.x-fx*2.35,pcar.y+.2,pcar.z-fz*2.35);hood.pos.set(pcar.x+fx*1.3,pcar.y+.7,pcar.z+fz*1.3)}
/* graphics panel */
const GN={shadows:'cascaded shadow maps',reflections:'dynamic reflections',water:'ripple simulation',pom:'parallax occlusion mapping',flake:'metal flake paint',leaf:'leaf translucency',godrays:'god rays',smoke:'volumetric smoke',haze:'heat haze',blur:'motion blur (per object)',bloom:'glow'},gp=document.getElementById('gfxp');
Object.assign(GN,{probes:'Room reflection probes',ao:'Ambient occlusion'});const nice={shadows:'Soft sun shadows',reflections:'Mirror reflections',water:'Water simulation',pom:'Deep surface relief',flake:'Metal flake paint',leaf:'Glowing leaves',godrays:'Light shafts',smoke:'Smoke',haze:'Heat haze',blur:'Motion blur',bloom:'Bloom',...{probes:GN.probes,ao:GN.ao}};
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}},qNow=store.get('quality')||'auto',cNow=store.get('controls')||'stick';
function segH(id,l,v){return `<div class="seg glass" id="${id}"><i></i>${l.map(([k,n])=>`<button data-v="${k}">${n}</button>`).join('')}</div>`}
gp.innerHTML=`<header><h2>Settings</h2><button class="ico" id="gx" aria-label="Close">${ic('x')}</button></header><h3>Graphics quality</h3>${segH('segQ',[['auto','Auto'],['high','High'],['low','Phone']])}<h3>Touch controls</h3>${segH('segC',[['stick','Stick'],['pad','D-pad'],['off','Off']])}<h3>Effects</h3>`+Object.entries(nice).map(([k,n])=>`<label class="sw">${n}<input type="checkbox" data-k="${k}" ${FX[k]?'checked':''}></label>`).join('')+`<h3>Daily life</h3>`+[['routine','Follow a daily routine when idle'],['freeze','Pause the clock'],['saver','Battery saver, 30 frames per second'],['wardrobe','Change outfits automatically']].map(([k,n])=>`<label class="sw">${n}<input type="checkbox" data-s="${k}" ${save.set[k]?'checked':''}></label>`).join('')+`<div class="row"><button id="bTown">${ic('dice-5')}Build a new town</button></div>`+'<span id="gst"></span>';gfx.cap=save.set.saver?30:0;
seg('segQ',v=>{store.set('quality',v);location.reload()})(qNow);const setC=v=>{document.body.classList.toggle('pad4',v==='pad');document.body.classList.toggle('nopad',v==='off')};seg('segC',v=>{store.set('controls',v);document.body.classList.remove('kb');setC(v)})(cNow);setC(cNow);document.body.classList.toggle('lite',QUAL.low);gfx.auto=qNow!=='high';
gp.addEventListener('change',e=>{const d=e.target.dataset;if(d.k)FX[d.k]=e.target.checked?1:0;if(d.s){save.set[d.s]=e.target.checked;keep();gfx.cap=save.set.saver?30:0}});
const toggleGfx=()=>gp.classList.toggle('open');document.getElementById('bGfx').onclick=toggleGfx;document.getElementById('gx').onclick=toggleGfx;
setInterval(()=>{if(gp.classList.contains('open'))document.getElementById('gst').textContent=Math.round(1000/gfx.frameMs)+' frames per second at '+Math.round(gfx.scale*100)+'% resolution, town '+SEED},500);
gp.addEventListener('click',e=>{if(e.target.id==='bTown')location.search='?seed='+Math.floor(Math.random()*1e6)});if(0)document.body.onclick=()=>{location.search='?seed='+Math.floor(Math.random()*1e6)};
/* analog stick */
{const s=document.getElementById('stick'),k=document.getElementById('knob');let id=null;const mv=e=>{const r=s.getBoundingClientRect(),m=r.width/2-26;let x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;const l=Math.hypot(x,y);if(l>m){x*=m/l;y*=m/l}k.style.transform=`translate(${x}px,${y}px)`;joy.x=x/m;joy.y=y/m};
 s.addEventListener('pointerdown',e=>{id=e.pointerId;s.setPointerCapture(id);s.classList.add('held');mv(e);e.preventDefault()});s.addEventListener('pointermove',e=>{if(e.pointerId===id)mv(e)});for(const n of['pointerup','pointercancel','lostpointercapture'])s.addEventListener(n,()=>{id=null;joy.x=joy.y=0;k.style.transform='';s.classList.remove('held')})}
// the stick steps aside while a keyboard is in use and returns on touch
addEventListener('keydown',e=>{if(/^(w|a|s|d|arrow.*)$/i.test(e.key))document.body.classList.add('kb')});addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.remove('kb')});
document.querySelectorAll('i[data-i]').forEach(e=>{e.outerHTML=ic(e.dataset.i)});
window.__game={traffic,phys,sky,save,radio,setHour,setRain,pc,sitOn,stand,jumpIn,laps,floats,get sitting(){return sitting},statics,roof,MU,G,hooks,P,pcar,gfx,FX,camera,renderer,scene,city,keys,items,HS,setNight,me,pets,kiwi,enterCar,exitCar,view:(y,p)=>{camYaw=y;camPitch=p;orbit=99},get driving(){return driving}};

// skip the whole town while no window is in view, otherwise cull it piece by piece
let hidTown=false;function visibility(t){const up=!driving&&isUp(),ur=up&&roomAt2(P.x,P.y,P.z),inside=!driving&&!up&&P.z<14.3;showMansion(driving?pcar.x:P.x,driving?0:P.y,driving?Math.max(pcar.z,15):P.z,inside);gfx.up=up;gfx.lvl=up?true:inside?false:undefined;const hide=occlusion(P.x,P.z,inside,camera,ur?2:up?1:0);if(hide!==hidTown){hidTown=hide;for(const o of outdoors)if(hide){o.userData.was=o.visible;o.visible=false}else o.visible=o.userData.was!==false}
 if(!hide){cull(camera,camera.position.x*.5+P.x*.5,camera.position.z*.5+P.z*.5,(inside||ur?.55:1)*(QUAL.low?.55:1),t);city.mow(P.x,P.z)}}
// the loop stops while the tab is hidden; time steps are clamped so nothing jumps when it comes back
{const c=save.car;pc.setPaint(c.col,c.fin,c.fade);pc.setRims(c.rim,c.rimCol);pc.setTint(c.tint);pc.setRoof(c.open)}
let paused=false,simT=0,lastF=0;document.addEventListener('visibilitychange',()=>{paused=document.hidden;hush(paused);if(paused){for(const k in keys)keys[k]=0;pointers.clear();dragging=null;keep(true)}else{clock.getDelta();lastF=0;requestAnimationFrame(frame)}});
function frame(now=0){if(paused)return;requestAnimationFrame(frame);if(gfx.cap&&now-lastF<1000/gfx.cap-3)return;lastF=now;
 const dt=clamp(clock.getDelta(),.001,.05),t=simT+=dt;glide(dt);sky.update(dt,save.set.freeze);rainSound(sky.over,!driving&&(isUp()?!!roomAt2(P.x,P.y,P.z):P.z<14.2));const rl=skyOf();if(rl!==segs.now){segs.now=rl;skySeg();winLight()}
 const nm=gameOpen||driving||G.lock;let dx=nm?0:keys.d-keys.a+joy.x,dz=nm?0:keys.s-keys.w+joy.y,mag=Math.min(1,Math.hypot(dx,dz)),steer=mag>.08;if(jog>0)jog-=dt;idleT+=dt;if(steer||driving||gameOpen||G.lock||pointers.size)idleT=0;if(steer){auto=null;jog=0;if(sitting&&!G.script)stand()}
 // scripted walks (running jump, laps) follow way points in world space
 let run=0;if(auto&&auto.length&&!nm){const q=auto[0],ax=q.x-P.x,az=q.z-P.z,d=Math.hypot(ax,az);if(q.leap&&!q.go){q.go=1;P.vy=3.1;leapV=4.2;P.h=Math.atan2(ax,az)}if(d<(q.near||.5)||q.go&&inPool(P.x,P.z)&&P.y<-.4){const w=auto.shift();w.done?.();if(auto&&!auto.length)auto=null}else{dx=ax/d;dz=az/d;mag=1;run=q.run;if(q.max&&(q.tm=(q.tm||0)+dt)>q.max){auto=null;hooks.lost?.()}}}
 const moving=mag>.08&&!climb&&!G.script,wx=auto?1:0,inP=inPool(P.x,P.z),sub=inP?clamp((POOL.y-P.y)/1.62,0,1):0,deepHere=inP&&POOL.y-bed(P.x,P.z)>1.15,swim=deepHere&&sub>.55;
 if(moving){const l=Math.hypot(dx,dz);if(!wx){if(!moveOn){moveOn=true;moveYaw=camYaw}else if(pointers.size||orbit>2)moveYaw=camYaw;const c=Math.cos(moveYaw),q=Math.sin(moveYaw),a=dx/l,b=dz/l;dx=a*c+b*q;dz=b*c-a*q}runT+=dt;dancing=0;
  // walk first, break into a run when the way is held; shift keeps walking; water holds you back
  let top=mag<.75||keys.shift?1.5:runT>.7||run?4:2;if(G.scoot)top=mag<.75||keys.shift?3:6.8;if(sub>.05)top=swim?1.45:Math.min(top,1.7*(1-sub*.6));P.v+=(top-P.v)*(1-Math.exp(-dt*(swim?1.6:5)));P.h=turn(P.h,Math.atan2(dx,dz),1-Math.exp(-dt*(swim?3.2:11)))}
 else{moveOn=false;runT=0;P.v+=-P.v*(1-Math.exp(-dt*(swim?1.1:9)));if(P.v<.02)P.v=0}
 leapV*=P.y>.03?1:0;const spd=leapV||P.v*(swim||G.scoot?1:me.motion());
 if(spd>.02&&!nm&&!climb&&!G.script&&!sitting){const s=spd*dt,ax=Math.sin(P.h)*s,az=Math.cos(P.h)*s,x0=P.x,z0=P.z,pad=swim?.3:0,ok=(x,z)=>!blocked(x,z,0,P.y)&&!(P.y<-.4&&(inPool(x-pad,z-pad)&&inPool(x+pad,z+pad)?0:P.y<bed(x,z)-.35||pad&&!inPool(x+(x>P.x?pad:-pad),z+(z>P.z?pad:-pad))));
  if(ok(P.x+ax,P.z))P.x+=ax;if(ok(P.x,P.z+az))P.z+=az;if(P.x===x0||P.z===z0){if(P.x===x0&&P.z===z0)P.v*=.6;if(inP&&P.y<-.5&&moving&&!auto){push+=dt;if(push>.4){push=0;const e=[[P.x-POOL.x0,-1,0],[POOL.x1-P.x,1,0],[P.z-POOL.z0,0,-1],[POOL.z1-P.z,0,1]].sort((a,b)=>a[0]-b[0])[0];if(e[0]<.6){const tx=P.x+e[1]*(e[0]+.45),tz=P.z+e[2]*(e[0]+.45);if(!blocked(tx,tz)){climb={t:0,x:P.x,y:P.y,z:P.z,tx,tz};P.h=Math.atan2(e[1],e[2]);P.v=0;say('you pull yourself out, dripping wet')}}}}}else push=0}
 if(dancing>0){dancing-=dt;P.h+=dt*.8}
 // vertical motion: gravity, buoyancy and drag in the water, soft steps on land
 if(climb){climb.t+=dt/.95;const k=Math.min(1,climb.t),u=k<.6?k/.6:1,f=k<.45?0:(k-.45)/.55;P.y=climb.y+(0-climb.y)*(u*u*(3-2*u));P.x=climb.x+(climb.tx-climb.x)*f;P.z=climb.z+(climb.tz-climb.z)*f;P.vy=0;if(k>=1){climb=null;P.y=0}}
 else if(G.script){if(!G.script(dt))G.script=null}
 else if(!sitting){const gy=groundRay(P.x,P.z,P.y);coyote=!air&&P.y<=gy+.05&&sub<.35?.13:coyote-dt;jumpBuf-=dt;if(jumpBuf>0&&coyote>0&&!nm){jumpBuf=coyote=0;P.vy=3.35;air=true;dancing=0;me.jump=1;noise(.09,.03,500,300)}if(P.y<gy-.5)P.y=gy;if(P.vy>0||air||P.y>gy+.4||sub>.5){P.vy+=(-9.8+9.8*sub/.865)*dt;P.vy*=Math.exp(-dt*(.05+3.2*sub));P.y+=P.vy*dt;if(P.y<=gy){if(air&&sub<.2){me.land=Math.min(1,-P.vy/4);noise(.08,.05,300,120)}P.y=gy;P.vy=0;air=false}if(sub>.3)air=false}else{P.y+=(gy-P.y)*Math.min(1,dt*14);P.vy=0}}else air=false;
 if(inP){const s2=clamp((POOL.y-P.y)/1.62,0,1);if(wasSub<.02&&s2>=.02&&P.vy<-1.2){const w=clamp(-P.vy/3.4,.4,1.5);burst(P.x,P.z,w);noise(.55,.22*w);leapV=0;me.express('surprise',1.2)}wasSub=s2;if(s2>.15)me.soak(Math.min(1,s2*1.4));wake-=dt;if(wake<0&&s2>.03){wake=swim?.11:.16;if(P.v>.25||Math.abs(P.vy)>.25){ripplePool(P.x+Math.sin(P.h)*.4,P.z+Math.cos(P.h)*.4,-.02-.022*P.v,.24);if(swim&&P.v>.8&&R()<.5)for(let i=0;i<4;i++)drip(P.x-Math.sin(P.h)*.7+(R()-.5)*.3,.12,P.z-Math.cos(P.h)*.7+(R()-.5)*.3)}else if(swim)ripplePool(P.x+(R()-.5)*.7,P.z+(R()-.5)*.7,-.012,.18)}}
 else{wasSub=0;if(me.wet>.03&&P.x>10&&P.z>4&&P.z<14){stepD+=P.v*dt;if(stepD>.6){stepD=0;stepS=-stepS;wetSpot(P.x+Math.cos(P.h)*.1*stepS,P.z-Math.sin(P.h)*.1*stepS,.15,Math.min(1,.35+me.wet))}if(me.wet>.75&&R()<dt*26)drip(P.x+(R()-.5)*.3,P.y+.5+R()*.7,P.z+(R()-.5)*.3)}}
 if(splashy>0){splashy-=dt;if(R()<dt*7){burst(P.x+Math.sin(P.h)*.6+(R()-.5)*.5,P.z+Math.cos(P.h)*.6+(R()-.5)*.5,.3+R()*.25);noise(.25,.07)}}
 me.air=air&&!sitting;me.swim=swim&&!climb;me.swimV=P.v;me.sit=!!sitting;swimmer.x=inP?P.x:0;swimmer.z=P.z;swimmer.v=P.v;
 /* pets wander */
 const hy=me.g.position.y+1.5;for(const p of pets){const g=p.g;let x=g.position.x,z=g.position.z;let want=0;if(!p.task&&!driving&&Math.abs(P.y-p.y)>2.2&&(isUp()||P.z<14)){p.far=(p.far||0)+dt;if(p.far>4+pets.indexOf(p)){for(let i=0;i<24;i++){const a=R()*6.28,r=1.2+R()*2.2,nx=P.x+Math.cos(a)*r,nz=P.z+Math.sin(a)*r,h=groundAt(nx,nz,P.y);if(Math.abs(h-P.y)<.2&&!blocked(nx,nz,.1,P.y)&&!inPool0(nx,nz)){x=p.tx=nx;z=p.tz=nz;p.y=P.y;p.far=0;p.wait=1+R()*2;g.position.set(x,p.y,z);break}}}}else p.far=0;const pd=Math.hypot(P.x-x,P.z-z);
  if(p.task)want=p.task(dt,p)||0;else if(p.wait>0)p.wait-=dt;else{const ddx=p.tx-x,ddz=p.tz-z,d=Math.hypot(ddx,ddz);
   if(d<.18){p.wait=1.5+R()*5;const U=p.y>2.6;p.tx=clamp(x+(R()-.5)*7,U?-21:-9,U?21:9);p.tz=clamp(z+(R()-.5)*7,U?-12.4:-6,U?4.4:12.5)}
   else{const a=Math.atan2(ddx,ddz),e=Math.abs(Math.atan2(Math.sin(a-p.h),Math.cos(a-p.h)));p.h=turn(p.h,a,1-Math.exp(-dt*5));want=p.speed*(e>1?.15:1);
    const s=p.v*dt,nx=x+Math.sin(p.h)*s,nz=z+Math.cos(p.h)*s;if(!blocked(nx,nz,-.1,p.y)&&(p.y>2.6||!inPool0(nx,nz))){g.position.x=nx;g.position.z=nz;if(p.y>2.6)p.y+=((floorAt(nx,nz,p.y)??p.y)-p.y)*Math.min(1,dt*12)}else{p.v=want=0;p.wait=.3;p.tx=x+(R()-.5)*4;p.tz=z+(R()-.5)*4}}}
  p.v+=(want-p.v)*(1-Math.exp(-dt*6));g.rotation.y=p.h;if(g.visible=Math.hypot(camera.position.x-x,camera.position.z-z)<45)p.c.update(dt,p.v,pd<3.2&&!driving?eyeP.set(P.x,hy,P.z):null,p.seat??(p.wait>1.2&&p.v<.05&&(p.kind==='dog'||p.kind==='cat')?1:0))}
 parrot.rotation.y=Math.sin(t*.25)*.4+.2;kiwi.update(dt,0,Math.hypot(P.x-3.4,P.z-3.2)<4?eyeP.set(P.x,hy,P.z):null);
 me.look=me.gaze==='camera'?camera.position:lookFor();updateHouse(P.x,P.z,P.z<14.3&&!driving&&!isUp(),camera.position.y,driving?null:roomAt2(P.x,P.y,P.z),floorAt(P.x,P.z,P.y)??0);
 fish.forEach((f,i)=>{const a=t*(.6+i*.2)+i*2;f.position.set(-1.5+Math.cos(a)*.65,.95+Math.sin(a*1.3)*.18+i*.05,6.2+Math.sin(a)*.22);f.rotation.y=-a+Math.PI/2*(Math.sin(a)>0?1:-1)*0-Math.PI/2*0+Math.PI})
 if(!driving)walkCam(dt,!!moving);
 for(const q of screens)if(q.on&&t-q.last>.066&&Math.abs(q.x-P.x)<16){q.last=t;q.draw(t)}
 lapScr.material.emissiveIntensity=.4+Math.sin(t*2)*.15;
 const rm=roomAt(P.x,P.z)?.[0];let best=null,bd=1e9;for(const it of items){if(it.held||it.off||Math.abs((it.p?it.p.y:it.y||0)-P.y)>1.5&&it!==carItem)continue;if(it.pool&&rm!=='pool')continue;const q=ipos(it),d=Math.hypot(P.x-q.x,P.z-q.z)-(it.bias||(it.pick?.5:0));if(d<it.r&&d<bd){bd=d;best=it}}
 near=best;lab(act,best?best.label():'','E');lab(act2,best&&best.fn2?best.label2():'','F');
 const rn=placeName();if(rn!==placeEl.last){placeEl.last=rn;placeEl.textContent=rn}
 anim.forEach(f=>f(t,dt));gfx.focus.set(P.x,P.y+1,P.z);hooks.cam?.(dt);window.__game.cam?.(camera);camera.updateMatrixWorld();visibility(t);gfx.render(dt,t);hooks.after?.()}
export const start=()=>{clock.getDelta();frame()};
