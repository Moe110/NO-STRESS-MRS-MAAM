// The game itself: the mansion, pets, mini-games and driving. Ported from original.html onto the new renderer.
import { THREE, POOL, U as MU, QUAL } from './materials.js';
import { scene, camera, renderer, gfx, resize, FX } from './gfx.js';
import { defineKinds, cull } from './assets.js';
import { heroCar } from './porsche.js';
import { inGar, garY, GAR } from './garplan.js';
import { hero } from './avatar.js';
import { surf, uvBox, place, finish, updateRoom, cullChunks, tiny } from './house.js';
import { makeWorld, H as STEP } from './physics.js';
import { pet } from './pets.js';
import { ic } from './icons.js';
import { buildCity, outdoors, RXs, RZs, LIM, groundY, SEED, seaside, onCape, capeOk, deckAt, solids } from './city.js';
import { splash } from './water.js';
import { makeTraffic } from './traffic.js';
import { sky, listeners } from './sky.js';
import { save, keep } from './save.js';
import { vehicle } from './vehicle.js';
import { life } from './life.js';
import { ctx, beep, noise, sfx, horn, engine, rain as rainSound, radio, hush } from './audio.js';
import { buildMansion, floorAt, ROOMS2, edge2, cols, showMansion, roomAt2, NAMES2, F1, F2 } from './mansion.js';
import { view, fitFov, watchSize } from './screen.js';
import { inPool as inPool0, bed, swell, burst, ripplePool, wetSpot, drip, addFloat, removeFloat, swimmer, floats } from './pool.js';

const NAME="Arwa";
// the mansion stands on a stone base, so most questions about a place also need a height
const B0=POOL.base,isUp=()=>P.z<30&&(P.y>2.6||P.y>1&&inPool0(P.x,P.z)),inPool=(x,z)=>P.y>1&&P.y<B0+3&&inPool0(x,z);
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
const solid=(x,z,w,d)=>colliders.push({x1:x-w/2-.2,x2:x+w/2+.2,z1:z-d/2-.2,z2:z+d/2+.2});
// a real table: top, apron and four legs
function table(x,z,w,d,h,mat,o={}){box(x,z,w,d,.045,0,{y:h-.045,solid:false,mat,r:.012});box(x,z,w-.16,d-.16,.07,0,{y:h-.115,solid:false,mat});for(const a of[-1,1])for(const b of[-1,1])box(x+a*(w/2-.07),z+b*(d/2-.07),.06,.06,h-.045,0,{solid:false,mat});if(!o.free)solid(x,z,w,d)}

defineKinds();
// anything with a picture on it: televisions and the drive-in
const screens=[];function screen(mesh,hue){const c=document.createElement('canvas');c.width=320;c.height=180;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=mesh.material;m.emissiveMap=t;m.emissive.setHex(0);const o={on:false,kind:0,hue,last:0,x:mesh.position.x,z:mesh.position.z,set(v){o.on=v;m.emissive.setHex(v?0xffffff:0);m.emissiveIntensity=1.1},draw(t0){const g=c.getContext('2d'),h=(o.hue+o.kind*67)%360,s=t0*(18+o.kind*9);const k=g.createLinearGradient(0,0,0,150);k.addColorStop(0,`hsl(${h+20},38%,30%)`);k.addColorStop(1,`hsl(${h-150},62%,72%)`);g.fillStyle=k;g.fillRect(0,0,320,180);g.fillStyle='#fff3d8';g.beginPath();g.arc(230-(t0*2)%60,62,15,0,7);g.fill();for(let i=0;i<4;i++){g.fillStyle=`hsl(${h+i*8},${26+i*5}%,${52-i*12}%)`;g.beginPath();g.moveTo(0,180);for(let x=0;x<=320;x+=5){const q=(x+s*(.25+i*.55))*.017;g.lineTo(x,84+i*21+Math.sin(q*(1+i*.3))*13+Math.sin(q*2.7+i)*6)}g.lineTo(320,180);g.fill()}
 g.fillStyle='#1b1613';const bx=140+Math.sin(t0*.6)*46,by=134+Math.sin(t0*7)*1.6;g.beginPath();g.ellipse(bx,by,12,5.5,0,0,7);g.arc(bx+11,by-7,4.4,0,7);g.fill();for(const l of[-8,-3,4,8])g.fillRect(bx+l+Math.sin(t0*9+l)*2.4,by+2,2,10);g.fillStyle='#0b0908';g.fillRect(0,0,320,14);g.fillRect(0,166,320,14);t.needsUpdate=true}};screens.push(o);return o}

/* ---------- pets: see pets.js ---------- */
const pets=[];
function mkPet(o){const ref={},c=pet(o.kind,(x,z)=>ref.p?.sw?ref.p.g.position.y+.05*Math.sin(gfx.t*9+x*40+z*40):groundAt(x,z,ref.p?.y??F1));c.g.position.set(o.x,F1,o.z);const p=Object.assign({},o,{c,y:F1,g:c.g,tx:o.x,tz:o.z,wait:R()*3,v:0,h:R()*6});ref.p=p;pets.push(p);return p}
const dog=mkPet({name:'Lexi',kind:'dog',x:-1,z:3,speed:1.5,msgs:['Lexi wags her tail and licks your hand','Lexi rolls over for belly rubs','Lexi does a happy spin'],feed:'Lexi gobbles up a dog biscuit',play:'you throw a ball and Lexi fetches it'});
const cat=mkPet({name:'Luna',kind:'cat',x:1.9,z:3.6,speed:1.1,msgs:['Luna purrs and rubs against your ankle','Luna blinks slowly at you','Luna kneads the carpet'],feed:'Luna enjoys a little bowl of tuna',play:'Luna pounces on a toy mouse'});
const bunny=mkPet({name:'Hop',kind:'bunny',x:-1.6,z:1.4,speed:2,msgs:['Hop wiggles her nose','Hop does a tiny binky jump','Hop thumps her foot'],feed:'Hop nibbles a fresh carrot',play:'Hop zooms around in circles'});
const shell=mkPet({name:'Shelly',kind:'turtle',x:1.4,z:.9,speed:.35,msgs:['Shelly slowly pokes her head out','Shelly munches a lettuce leaf slowly'],feed:'Shelly slowly chews a lettuce leaf',play:'Shelly takes a very slow victory lap'});
const hamster=mkPet({name:'Nugget',kind:'hamster',x:-2.4,z:3.9,speed:1.2,msgs:['Nugget stuffs his cheeks with seeds','Nugget runs on his wheel'],feed:'Nugget hoards a sunflower seed',play:'Nugget zips through a tiny tunnel'});
/* Kiwi on a perch by the foyer window */
const kiwi=pet('parrot',()=>0),parrot=kiwi.g;parrot.position.set(3.1,F1+.89,4.25);for(const[w,h,y,m]of[[.05,.95,0],[.5,.04,0],[.42,.04,.93]])box(3.1,4.25,w,w===.42?.04:w,h,0,{y:F1+y,solid:false,mat:WOOD(30,1,1),r:.012});cols.push({x1:2.8,x2:3.4,z1:3.95,z2:4.55,y0:F1,y1:F1+1.3});

/* ---------- player ---------- */
const me=hero((x,z)=>groundAt(x,z,P.y)),handG=me.hand;me.express('smile',4);
const P={x:0,z:3.4,y:F1,vy:0,v:0,h:Math.PI};scene.add(me.g);
// ground height used by feet and paws
const groundAt=(x,z,y=0)=>G.away?G.away.ground(x,z,y):floorAt(x,z,y)??(z<14.1?garY(x,z):groundY(x,z));
// ground rays: five short casts from waist height around the feet, the highest hit that can be stepped on wins
const RAYS=[[0,0],[.11,0],[-.11,0],[0,.11],[0,-.11]];function groundRay(x,z,y){let g=-9;for(const[a,b]of RAYS){const h=groundAt(x+a,z+b,y);if(h>g&&h<=y+.42)g=h}return g<-8?groundAt(x,z,y):g}
let jumpBuf=0,coyote=0,air=false;

/* ---------- audio ---------- */
const sc5=[262,294,330,392,440,523,587,659];
const toggleMusic=()=>radio.play();

/* ---------- things to do ---------- */
let night=false,dancing=0;
const dusk=document.getElementById('dusk'),txt=document.getElementById('txt');let txtT=0;const cap=s=>s.replace(/(^|[.!?] )([a-z])/g,m=>m.toUpperCase()),say=s=>{txt.textContent=cap(s);txt.classList.add('show');clearTimeout(txtT);txtT=setTimeout(()=>txt.classList.remove('show'),2600+s.length*55)};
// buttons show an icon, a label and a key hint; the DOM is only touched when the label changes
function lab(el,s,key){if(el.last===s)return;el.last=s;if(!s){el.style.display='none';return}const[i,t]=s.split('|');el.innerHTML=ic(i)+'<span></span><kbd>'+key+'</kbd>';el.children[1].textContent=cap(t);el.style.display='inline-flex';el.style.animation='none';void el.offsetWidth;el.style.animation=''}
listeners.push(m=>{night=m});
function setHour(h){sky.set(h);night=sky.night>.5;skySeg()}
function setNight(n){setHour(n?22:11)}
function setLamp(o){sky.lamps=o?1:0;sky.refresh()}
const skyOf=()=>sky.night>.5?'2':sky.warm>.45?'1':'0',skySeg=()=>segs.segDay?.(skyOf());
const items=[
 {x:3.1,z:4.25,y:F1,r:1.5,label:()=>'bird|talk to Kiwi',fn(){me.say(1.2);beep(1200,.12,.06,'square');kiwi.say(1.4);kiwi.happy(1);me.express('smile',3);say(pick(['Kiwi squawks: hello Arwa','Kiwi says: pretty bird','Kiwi whistles a tune']))},label2:()=>'nut|feed Kiwi',fn2(){say('Kiwi cracks a sunflower seed')}},
 {x:0,z:11.6,y:F1,r:1.6,label:()=>'flower-2|do yoga',fn(){P.h=0;dancing=0;beep(300,.8,.04);say(pick(['you stretch and breathe deeply','warrior pose, feeling strong']))},label2:()=>'telescope|look at the stars',fn2(){say(night?'you spot Saturn and its rings':'too bright to see stars. try at night')}},
 {x:-20.4,z:-5.6,y:F1,r:1.5,label:()=>'soup|fill pet bowls',fn(){pets.forEach(p=>{p.tx=-19.4+R()*1.2;p.tz=-4.6+R();p.wait=0});beep(500,.2);say('the pets come running for dinner')},label2:()=>'megaphone|call the pets',fn2(){me.say(1);pets.forEach(p=>{p.tx=P.x+(R()-.5)*2;p.tz=P.z+(R()-.5)*2;p.wait=0});beep(1000,.2,.08,'triangle');say('the pets trot over to you')}}
];
let jumpIn,laps,auto=null,sitting=null,splashy=0,jog=0,climb=null,push=0,leapV=0,wasSub=0,stepD=0,stepS=1;
/* ===== holding things, mini-games ===== */
const anim=[],gameEl=document.getElementById('game'),gc=document.getElementById('gc'),gbody=document.getElementById('gbody'),gtitle=document.getElementById('gtitle'),gscore=document.getElementById('gscore');
let gameOpen=false,gKeyHook=null,gloop=0,hi=0,held=null;
/* holding things */
const kmh=document.getElementById('kmh'),holdEl=document.getElementById('hold'),TOUCH=matchMedia('(pointer:coarse)').matches,dropB=document.getElementById('bDrop');
function hud(){holdEl.classList.toggle('off',!held);if(held)document.getElementById('holdn').textContent=cap(held.name)}
function take(it){if(held){say('your hands are full, drop the '+held.name+' first (Q)');return}if(it.fl){removeFloat(it.fl);it.fl=null}held=it;it.held=true;handG.add(it.mesh);it.mesh.rotation.set(0,0,0);it.mesh.position.set(0,0,.15);beep(700,.1);say('you pick up the '+it.name+'. press Q to drop it, or give it to a pet with F');hud()}
function drop(){if(!held)return;if(G.away)return say('it would float away down here. better hold on to it');const it=held;scene.add(it.mesh);it.mesh.rotation.set(0,0,0);{let x=P.x+Math.sin(P.h)*.6,z=P.z+Math.cos(P.h)*.6;if(!inPool(x,z)&&!world.fits(x,z,P.y,.1)){x=P.x;z=P.z}it.y=groundAt(x,z,P.y);it.mesh.position.set(x,it.y+it.fy,z)}it.x=it.mesh.position.x;it.z=it.mesh.position.z;it.held=false;held=null;beep(300,.1);if(inPool(it.x,it.z)){it.fl=addFloat(it.mesh,.16,.07,it.x,it.z,{it,lift:it.fy*.4});burst(it.x,it.z,.25);say('it bobs on the water')}else say('you put it down');hud()}
dropB.onclick=()=>drop();
const LA=(pts,mat)=>new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),20),mat);
function mkPick(key,emoji,name,mesh,x,y,z,fy,lv=F1){mesh.position.set(x,lv+y,z);mesh.traverse(m=>{if(m.isMesh)m.castShadow=true});scene.add(mesh);const it={key,emoji,name,mesh,x,z,y:lv,fy,r:1.3,pick:1,label:()=>'hand|pick up the '+name,fn(){take(it)}};items.push(it);return it}
mkPick('ball','circle-dot','tennis ball',new THREE.Mesh(new THREE.SphereGeometry(.09,14,10),M(0xc6f432,{roughness:.9})),-2.2,.09,3.4,.09);
mkPick('mug','coffee','mug',LA([[.001,0],[.07,0],[.07,.12],[.06,.12],[.06,.012],[.001,.012]],M(0xf472b6,{side:THREE.DoubleSide,roughness:.3})),-14.1,.935,-.1,0);
mkPick('book','book-open','book',new THREE.Mesh(rgeo(.22,.05,.16,.015),FAB(0x3b82f6)),14.5,.46,.65,.03,F2);
const car=new THREE.Mesh(new THREE.ConeGeometry(.04,.22,10),M(0xf97316));car.rotation.z=Math.PI/2;mkPick('carrot','carrot','carrot',car,-14.2,.975,-2.2,.04);
mkPick('cookie','cookie','cookie',new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.025,16),M(0xc08a4b)),-14.05,.95,-1.05,.015);
const rose=new THREE.Group();{const st=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.3,6),M(0x16a34a));st.position.y=.15;const rh=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),M(0xdc2626));rh.position.y=.32;rose.add(st,rh)}
mkPick('rose','flower-2','rose',rose,6.1,.76,10.2,0);
const bear=new THREE.Group();{const bm=M(0xa16207,{roughness:1});[[0,.1,0,.1],[0,.23,0,.075],[-.06,.3,0,.03],[.06,.3,0,.03]].forEach(a=>{const s=new THREE.Mesh(new THREE.SphereGeometry(a[3],12,10),bm);s.position.set(a[0],a[1],a[2]);bear.add(s)})}
mkPick('bear','smile','teddy bear',bear,13.2,.66,1.7,0,F2);
/* sitting: walk over, turn round, sit; any movement stands you up again */
// the place she came from is remembered once, even if she is seated again while already sitting (ordering at a table does that)
const sitOn=(x,z,h,y=0,ex='smile')=>{const o=sitting;auto=null;dancing=0;climb=null;sitting={x,z,h,y,bx:o?o.bx:P.x,bz:o?o.bz:P.z,by:o?o.by:P.y};P.v=P.vy=leapV=0;P.x=x;P.z=z;P.h=h;P.y=y;me.express(ex,6)};
// getting up: clear every trace of sitting, then step to the closest free spot in front of the seat, where gravity and collisions take over
function stand(){const s=sitting;if(!s)return;sitting=null;P.v=P.vy=leapV=jumpBuf=0;air=false;climb=null;jog=0;dancing=0;me.sit=me.lounge=me.tuck=false;if(/reach|bite|sip/.test(me.pose))me.pose='';G.food?.clear();
 if(inPool0(s.bx,s.bz)&&s.by>1&&s.by<B0){P.x=s.bx;P.z=s.bz;P.y=s.by;return}
 const y0=s.by,ok=(x,z)=>{const g=groundAt(x,z,y0+.1);if(Math.abs(g-y0)>.5||!world.fits(x,z,g,.22))return false;P.x=x;P.z=z;P.y=g;return true},from=world.fits(s.bx,s.bz,y0,.2);
 if(Math.hypot(s.x-s.bx,s.z-s.bz)<2.6&&Math.abs(s.y-y0)<1.3)for(const a of[0,.55,-.55,1.1,-1.1,1.57,-1.57])for(const d of[.45,.6,.75,.95,1.2]){const x=s.x+Math.sin(s.h+a)*d,z=s.z+Math.cos(s.h+a)*d;if(from){const q={x:s.bx,z:s.bz,y:y0};world.move(q,x-q.x,z-q.z);if(Math.hypot(q.x-x,q.z-z)>.2)continue}if(ok(x,z))return}
 if(ok(s.bx,s.bz))return;for(let r=.3;r<3.2;r+=.25)for(let i=0;i<14;i++)if(ok(s.bx+Math.cos(i*.449)*r,s.bz+Math.sin(i*.449)*r))return;P.x=s.bx;P.z=s.bz;P.y=y0}
const likes={ball:['Lexi','Luna'],carrot:['Hop'],cookie:['Lexi','Nugget'],rose:['Luna','Hop'],bear:['Nugget','Lexi']};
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
const placeEl=document.getElementById('place'),NAMES={};
const placeName=()=>G.away?G.away.name():driving?'':isUp()?NAMES2[roomAt2(P.x,P.y,P.z)?.[0]]||(P.x<-26&&P.x>-36&&P.z<3?'Orangery':P.x>24?(P.z>-9&&P.z<9?'Terrace pool':'Pool terrace'):P.x<-24&&P.z<12?'Roof garden':'Terrace'):inGar(P.x,P.z)?'Garage':P.z<25?'Front garden':hooks.zone?.()||'Town';
const fan=document.getElementById('fan'),fanB=document.getElementById('bFan'),setFan=o=>{fan.classList.toggle('open',o);fanB.setAttribute('aria-expanded',o)};fanB.onclick=()=>setFan(!fan.classList.contains('open'));fan.querySelectorAll('.f').forEach(b=>b.addEventListener('click',()=>setFan(false)));
document.getElementById('bHome').onclick=()=>{hooks.closeAll?.();sitting=auto=climb=G.script=null;G.lock=false;me.pose='';me.tuck=me.lounge=false;G.food?.clear();P.v=P.vy=leapV=jog=0;air=false;P.y=F1;P.x=0;P.z=3.4;P.h=Math.PI;beep(500,.2);say('home sweet home')};
document.getElementById('bDance').onclick=()=>{ctx();if(sitting)stand();G.away?.out();dancing=5;[0,2,4,2,5,4,2,0].forEach((n,i)=>setTimeout(()=>beep(sc5[n],.2,.07,'square'),i*200));say('you dance like nobody is watching')};
document.getElementById('bPhoto').onclick=()=>hooks.photo?.();

/* ===== big city, drivable car ===== */
let driving=false,wasDrv=false,seenCity=false,chase=null;

/* ---- car: body in assets.js, physics in vehicle.js ---- */
let pc=heroCar(save.car.col);const phys=vehicle((x,z)=>Math.max(groundY(x,z),0),{car:(...a)=>world.car(...a)},(x,z)=>edge(x,z,groundY(x,z))),pcar={g:pc.g,wh:pc.wh,sw:pc.sw,phys,x:6.5,z:20,h:0,v:0,y:0,sig:0,sigT:0,lamps:null,flash:0,horn:0};phys.place(6.5,20,0);pcar.g.position.set(6.5,0,20);
const spot=new THREE.SpotLight(0xfff3d0,0,60,.55,.6,1.2);spot.position.set(0,.9,2);const spt=new THREE.Object3D();spt.position.set(0,0,12);scene.add(spot,spt);spot.target=spt;/* not a child of the car: hiding the car must not change the light count, or every shader compiles twice */
const carCol={x1:0,x2:0,z1:0,z2:0};
/* ---- collision: see physics.js. Builders push padded boxes into `colliders` (ground), `solids` (rooftops) and `cols` (the mansion) ---- */
// where feet cannot be: storeys without a floor, the stone base, the edge of a roof, the sea and the end of the map
function edge(x,z,y=0){if(G.away)return G.away.edge(x,z,y);if(y<2.6&&z<18&&inGar(x,z))return false;if(z<30){if(edge2(x,z,y))return true;if(inPool0(x,z)&&y>1){const b=y<B0-.6?.28:0;return b>0&&!(inPool0(x-b,z)&&inPool0(x+b,z)&&inPool0(x,z-b)&&inPool0(x,z+b))}if(y>2.6)return false}else if(y>2.6&&groundY(x,z)<y-1)return deckAt(x,z,y)===null;return z<13.9||x<LIM.x0||x>LIM.x&&!(onCape(x,z)?capeOk(x,z):seaside(x,z))||z>LIM.z}
const world=makeWorld(edge,(x,z,y)=>groundAt(x,z,y)),known=[0,0,0];
function newBoxes(){for(;known[0]<colliders.length;known[0]++){const c=colliders[known[0]],y=c.y0??groundY((c.x1+c.x2)/2,Math.max(14.2,(c.z1+c.z2)/2));world.add(c,.25,.05,c.y0??y-4,c.y1??y+2.6)}for(;known[1]<solids.length;known[1]++)world.add(solids[known[1]],.25,.1,3,30);for(;known[2]<cols.length;known[2]++)world.add(cols[known[2]],cols[known[2]].trim??.2,.2)}
function blocked(x,z,pad=0,y=0){if(known[0]<colliders.length||known[1]<solids.length||known[2]<cols.length)newBoxes();return edge(x,z,y)||world.point(x,z,pad,y)}
function setCarCol(){world.remove(carCol);if(!driving){const c=Math.abs(Math.cos(pcar.h)),q=Math.abs(Math.sin(pcar.h)),a=pc.wide/2+.34,b=pc.len/2+.3,w=a*c+b*q,d=b*c+a*q;carCol.x1=pcar.x-w;carCol.x2=pcar.x+w;carCol.z1=pcar.z-d;carCol.z2=pcar.z+d;const y=groundY(pcar.x,pcar.z);world.add(carCol,.3,.05,y-1,y+1.4)}}
/* she can sit behind the wheel of any of her cars: the body, the springs and the engine change together */
function setCar(c,x,z,h){pc=c;gfx.hero=c;pcar.g=c.g;pcar.wh=c.wh;pcar.sw=c.sw;phys.setup(c.spec);phys.place(x,z,h);phys.steer=0;pcar.x=x;pcar.z=z;pcar.h=h;pcar.v=0;pcar.sig=0;chase=null;setCarCol()}
function enterCar(){if(sitting)stand();driving=true;me.g.visible=false;for(const k in keys)keys[k]=0;setCarCol();ctx();sfx('car_door',{v:.6});chase=null;say(TOUCH?'engine on. steer with the wheel':'engine on. W and S drive, space is the handbrake, Z and X signal, L lights'+(pc.plain?'':', C roof'))}
function exitCar(){driving=false;phys.vx=phys.vz=0;pcar.v=0;engine(false,phys);sfx('car_door',{v:.6,rate:.96});setCarCol();const A=pc.wide/2+1.2,B=pc.len/2+1.05;for(const[a,b]of[[A,0],[-A,0],[0,B],[0,-B]]){const x=pcar.x+Math.cos(pcar.h)*a+Math.sin(pcar.h)*b,z=pcar.z-Math.sin(pcar.h)*a+Math.cos(pcar.h)*b;P.x=x;P.z=z;if(world.fits(x,z,groundAt(x,z,pcar.y+.3)))break}P.y=groundAt(P.x,P.z,pcar.y+.5);P.vy=0;me.g.visible=true;say('you step out of the car')}
const toggleRoof=()=>{if(pc.plain)return say('this roof stays on. the Porsche has the one that slides away');const o=!save.car.open;save.car.open=o;pc.setRoof(o);keep();noise(1.6,.05,300,240,2);say(o?'the roof slides away. hello sunshine':'roof closed')};
const carItem={x:6.5,z:20,r:3.4,label:()=>driving?'door-open|get out of the car':'car|get in the '+pc.name,fn(){driving?exitCar():enterCar()},label2:()=>driving?'megaphone|honk':'spray-can|customise the car',fn2(){if(driving)horn(.42);else openGarage()}};items.push(carItem);
const bhb=document.getElementById('bHome'),bho=bhb.onclick;bhb.onclick=()=>{if(G.away)return G.away.home();if(driving)exitCar();bho()};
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
const traffic=makeTraffic(RXs,RZs);outdoors.push(...traffic.objects);traffic.honk=o=>horn(.4,.84+o.id%7*.05,[o.x,1,o.z]);
const carObst=[{x:0,z:0,r:2.3,v:0,w:1.8},{x:0,z:0,r:.4,v:0,w:1.5}];
function segHit(b,ax,ay,az,bx,by,bz){let t0=0,t1=1;for(const o of[[b.x1,b.x2,ax,bx-ax],[b.y0||0,b.h,ay,by-ay],[b.z1,b.z2,az,bz-az]]){const lo=o[0],hi=o[1],a=o[2],d=o[3];if(Math.abs(d)<1e-6){if(a<lo||a>hi)return false}else{let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const s=u;u=v;v=s}t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>t1)return false}}return true}
const drv={go:0,steer:0,hand:0,grip:1};
function drive(dt,t){carItem.x=pcar.x;carItem.z=pcar.z;carItem.bias=driving?100:0;const lit=pcar.lamps??gfx.dark;spot.intensity=driving&&lit&&gfx.dark?260:0;pc.glow(DR.cock&&driving?.42-.34*sky.night:.12);pc.update(dt);
 const st=driving?clamp((keys.a?1:0)-(keys.d?1:0)+DR.s,-1,1):0;drv.go=driving?clamp((keys.w?1:0)-(keys.s?1:0)+DR.g-DR.b,-1,1):0;drv.steer=st;drv.hand=driving?(keys[' ']||DR.h?1:0):1;drv.grip=1-.32*MU.uRain.value;
 if(driving||Math.abs(phys.v)>.05||Math.abs(phys.vy)>.01){phys.update(dt,drv);
  // other cars and the hero shove each other, with a short pause for the driver behind the wheel
  for(const c of traffic.cars){if(!c.live)continue;const dx=phys.x-c.x,dz=phys.z-c.z,d=Math.hypot(dx,dz);if(d>5||d<.01)continue;for(const e of[-1.3,1.3])for(const f of[-1.4,1.4]){const ex=phys.x+Math.sin(phys.h)*e-c.x-Math.sin(c.h)*f,ez=phys.z+Math.cos(phys.h)*e-c.z-Math.cos(c.h)*f,q=Math.hypot(ex,ez);if(q<1.85&&q>.01){const u=(1.85-q);phys.x+=ex/q*u;phys.z+=ez/q*u;const rel=(phys.vx-Math.sin(c.h)*c.v)*ex/q+(phys.vz-Math.cos(c.h)*c.v)*ez/q;if(rel<0){phys.bump(ex/q,ez/q,-rel*1.15);phys.hit=Math.max(phys.hit,-rel);c.v*=.4;c.off=1.6}}}}
  if(phys.hit>1.2){const k=Math.min(1,phys.hit/10);noise(.22,.18*k,900,160,.8);beep(70,.2,.14*k,'square')}phys.hit=0}
 /* the part of the frame that is shorter than a physics step is carried on in a straight line, so the car glides on any screen */const rem=driving?phys.rem:0;pcar.x=phys.x+phys.vx*rem;pcar.z=phys.z+phys.vz*rem;pcar.y=phys.y;pcar.h=phys.h;pcar.v=phys.v;pcar.g.position.set(pcar.x,0,pcar.z);pcar.g.rotation.y=phys.h;pc.body.position.y=phys.y;pc.body.rotation.set(-phys.pitch,0,phys.roll);MU.uCar.value.copy(pcar.g.matrixWorld).invert();
 pcar.wh.forEach((w,i)=>{w.sp.rotation.x=phys.spin[i]%6.2832;if(w.front)w.piv.rotation.y=phys.wheel[i];w.piv.position.y=w.y0+phys.y+phys.comp[i]-phys.rest+(phys.pitch*w.z0+phys.roll*w.side*w.x0)});pcar.sw.rotation.y=phys.steer*3.4;
 // indicators cancel themselves after the turn, or come on by themselves for a touch driver who turns hard
 if(TOUCH&&!pcar.sig&&Math.abs(st)>.45&&Math.abs(phys.v)<14&&driving){pcar.sig=Math.sign(st);pcar.auto=1}if(pcar.sig){if(Math.sign(st)===pcar.sig&&Math.abs(st)>.35)pcar.sigT=.9;else if(pcar.sigT>0&&(pcar.sigT-=dt)<=0||pcar.auto&&!pcar.sigT)pcar.sig=pcar.auto=pcar.sigT=0}
 const bl=(t*1.5)%1<.55,was=pcar.tick;pcar.tick=bl&&(pcar.sig||pcar.flash>0);if(driving&&pcar.sig&&pcar.tick!==was)beep(pcar.tick?1900:1500,.02,.02,'square');pcar.flash=Math.max(0,pcar.flash-dt);const fl=pcar.flash>0;pc.lights((driving&&lit)||fl,driving&&(phys.brake>0||drv.hand&&Math.abs(phys.v)>.4||Math.abs(phys.v)<.1),bl&&(pcar.sig>0||fl),bl&&(pcar.sig<0||fl));
 if(driving){P.x=pcar.x;P.z=pcar.z;engine(true,phys,DR.cock,pc.id||'porsche',dt);const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(DR.cock){const lx=fz,lz=-fx;camera.position.set(pcar.x+pc.seat.z*fx+pc.seat.x*lx,pcar.y+pc.seat.y,pcar.z+pc.seat.z*fz+pc.seat.x*lz);lookC.set(pcar.x+fx*12+lx*(phys.steer*3+.2),pcar.y+.72+phys.pitch*5,pcar.z+fz*12+lz*(phys.steer*3+.2));camera.up.set(lx*phys.roll,1,lz*phys.roll);camera.lookAt(lookC);camera.up.set(0,1,0);camera.fov=68}else chaseCam(dt,fx,fz);
  const k=Math.round(Math.abs(pcar.v)*3.6);if(kmh.last!==k){kmh.last=k;kmh.textContent=k}wasDrv=true}else if(wasDrv){wasDrv=false;hud()}}
anim.push((t,dt)=>{
 if(G.away)return updateMe(dt,t);
 const out=driving||P.z>15&&!isUp();
 if(P.z>15&&!isUp()&&!seenCity){seenCity=true;say('welcome to town! a new one is built every visit. tap the map to jump around town, your cars are in the garage beside the house')}
 const tx=driving?pcar.x:P.x,tz=driving?pcar.z:P.z;
 city.update();Object.assign(carObst[0],{x:pcar.x,z:pcar.z,v:pcar.v});Object.assign(carObst[1],driving?{x:1e5}:{x:P.x,z:P.z});traffic.update(dt,tx,tz,carObst);if(!hidTown)traffic.draw(tx,tz,QUAL.low?.7:1);drive(dt,t);heroFx(dt);
 updateMe(dt,t);
});
/* ===== the pool, painting, driving controls, minimap ===== */
(function(){
/* an easel in the music room; every picture is new */
const artC=document.createElement('canvas');artC.width=artC.height=256;const artG=artC.getContext('2d');
const PAL=[['#efe4d2','#d9a679','#b5654a','#5d6f64','#2f3e46'],['#f1e9dc','#e3b7a0','#a9708d','#56607f','#27304a'],['#eee7d6','#c9c27e','#7f9a6b','#4b7065','#26443f'],['#f3e8de','#e8c07d','#cf7f57','#7b4b56','#33293c']];
const drawArt=()=>{const g=artG,w=256,h=256,p=pick(PAL);g.fillStyle=p[0];g.fillRect(0,0,w,h);g.fillStyle=p[1];g.beginPath();g.arc(w*(.25+R()*.5),h*(.25+R()*.12),w*(.09+R()*.08),0,7);g.fill();for(let i=1;i<5;i++){const y=h*(.3+i*.14),a=R()*6,f=1+R()*1.6;g.fillStyle=p[i];g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=2)g.lineTo(x,y+Math.sin(x/w*f*5+a)*h*.06+Math.sin(x/w*13+a*2)*h*.012);g.lineTo(w,h);g.fill();g.globalAlpha=.1;for(let k=0;k<260;k++){g.fillStyle=k%2?'#fff':'#000';g.fillRect(R()*w,y+R()*h*.2,8+R()*22,1)}g.globalAlpha=1}};drawArt();
const artT=new THREE.CanvasTexture(artC);artT.colorSpace=THREE.SRGBColorSpace;{const X=-17.4,Z=-7.25;for(const s of[-.34,.34])box(X+s,Z,.045,.045,1.85,0,{y:F1,solid:false,mat:WOOD(50)});box(X,Z-.05,.95,.1,.04,0,{y:F1+.72,solid:false,mat:WOOD(50)});box(X,Z-.06,.9,.03,.9,0,{y:F1+.77,solid:false,mat:M(0xffffff,{map:artT,roughness:.9})});cols.push({x1:X-.55,x2:X+.55,z1:Z-.2,z2:Z+.3,y0:F1,y1:F1+1.8})}
items.push({x:-17.4,z:-8.2,y:F1,r:1.7,label:()=>'palette|paint a new picture',fn(){P.h=0;drawArt();artT.needsUpdate=true;beep(600,.2);say(pick(['a bold abstract masterpiece','a colorful dreamscape','your best painting yet','a portrait of Lexi, nearly perfect']))}});
const carrotLikes={popcorn:['Lexi','Hop'],duck:['Luna'],towel:[]};Object.assign(likes,carrotLikes);
mkPick('popcorn','popcorn','popcorn bucket',LA([[.001,0],[.1,0],[.14,.22],[.001,.22]],M(0xdc2626,{side:THREE.DoubleSide})),-14.2,.935,-1.9,0);
mkPick('towel','layers','towel',new THREE.Mesh(rgeo(.4,.06,.3,.02),FAB(0xffffff)),44,.4,1.9,.03);
const duck=new THREE.Group();{const ym=M(0xfacc15,{roughness:.5}),b1=new THREE.Mesh(new THREE.SphereGeometry(.16,12,10),ym),h1=new THREE.Mesh(new THREE.SphereGeometry(.1,10,8),ym),bk=new THREE.Mesh(new THREE.BoxGeometry(.1,.04,.06),M(0xf97316));b1.scale.set(1.2,.9,1);h1.position.set(.1,.18,0);bk.position.set(.2,.17,0);duck.add(b1,h1,bk)}
mkPick('duck','bird','rubber duck',duck,29.5,.16,5.1,.16);
/* toys that float: beach ball, swim ring, air mattress */
{const ballT=tex(256,128,(g,w,h)=>{const c=['#f4efe6','#d9534a','#f4efe6','#2f7fb8','#f4efe6','#e8b23c'];c.forEach((k,i)=>{g.fillStyle=k;g.fillRect(i*w/6,0,w/6+1,h)});g.fillStyle='#f4efe6';g.fillRect(0,0,w,7);g.fillRect(0,h-7,w,7)});
 const bb=new THREE.Group(),bm=new THREE.Mesh(new THREE.SphereGeometry(.25,40,28),M(0xffffff,{map:ballT,roughness:.28}));bm.rotation.z=.5;bb.add(bm);const ringT=tex(256,64,(g,w,h)=>{for(let i=0;i<16;i++){g.fillStyle=i%2?'#e58a78':'#f6eee2';g.fillRect(i*w/16,0,w/16+1,h)}});
 const rg=new THREE.Group(),rm=new THREE.Mesh(new THREE.TorusGeometry(.4,.13,24,60),M(0xffffff,{map:ringT,roughness:.25}));rm.rotation.x=PI2;rg.add(rm);const lg=new THREE.Group(),gm=new THREE.BoxGeometry(1.8,.16,.74,60,4,8),p=gm.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),e=Math.min(1,(.9-Math.abs(x))*9,(.37-Math.abs(z))*9);p.setY(i,y*(.35+.65*Math.sqrt(Math.max(0,e)))*(.86+.14*Math.abs(Math.sin(x*14)))+(x>.62?.06*(y>0?1:0):0))}gm.computeVertexNormals();lg.add(new THREE.Mesh(gm,M(0x4f9fb0,{roughness:.3})));
 for(const g of[bb,rg,lg]){g.traverse(o=>{o.castShadow=o.receiveShadow=true});scene.add(g)}addFloat(bb,.25,.25,31,-2.6,{lift:.13});addFloat(rg,.52,.13,38.4,2.6,{lift:.05});addFloat(lg,.8,.08,36,-2.4,{lift:.03})}
jumpIn=()=>{if(inPool(P.x,P.z))return say('you are already in');dancing=0;sitting=null;const z=P.z<POOL.cz?POOL.z0+1.3:POOL.z1-1.3,x=clamp(P.x,POOL.x0+4,POOL.x1-2);auto=[{x,z:P.z<POOL.cz?POOL.z0-.5:POOL.z1+.5,run:1,near:.45},{x,z,leap:1}];me.express('joy',3);say(pick(['here goes, a running jump','last one in','cannonball']))};
laps=()=>{const z=POOL.cz;auto=[];if(!inPool(P.x,P.z)){jumpIn()}for(let i=0;i<3;i++)auto.push({x:POOL.x1-1.4,z:z+1.2,near:.7},{x:POOL.x0+4.2,z:z-1.2,near:.7});say('you swim some easy laps')};
const POOLY={y:B0,pool:1,r:3.4,label2:()=>inPool(P.x,P.z)?'droplets|splash around':'waves|swim laps',fn2(){if(inPool(P.x,P.z)){splashy=1.2;me.express('joy',3);say('splash, splash, splash')}else laps()}};
for(const[x,z]of[[29,-5],[34,-5],[39,-5],[29,5],[34,5],[39,5]])items.push({...POOLY,x,z,label:()=>inPool(P.x,P.z)?'waves-ladder|swim laps':'waves-ladder|jump in the pool',fn(){inPool(P.x,P.z)?laps():jumpIn()}});items.push({...POOLY,x:34,z:0,y:B0-1.2,r:7.6,label:()=>'waves-ladder|swim laps',fn(){laps()}});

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
const DR=window.DR={g:0,b:0,s:0,h:0,cock:false},whl=document.getElementById('wheel');let wdg=0,drag=null,a0=0,w0=0;
const ang=e=>{const r=whl.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI};
whl.addEventListener('pointerdown',e=>{if(drag!==null)return;drag=e.pointerId;a0=ang(e);w0=wdg;whl.setPointerCapture(e.pointerId);e.preventDefault()});
whl.addEventListener('pointermove',e=>{if(e.pointerId!==drag)return;let d=ang(e)-a0;if(d>180)d-=360;if(d<-180)d+=360;wdg=clamp(w0+d,-120,120)});
['pointerup','pointercancel','lostpointercapture'].forEach(ev=>whl.addEventListener(ev,e=>{if(e.pointerId===drag)drag=null}));
[['pGas','g'],['pBrake','b'],['pHand','h']].forEach(a=>{const b=document.getElementById(a[0]);b.addEventListener('pointerdown',e=>{e.preventDefault();DR[a[1]]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>{DR[a[1]]=0}))});
document.getElementById('bView').onclick=()=>{DR.cock=!DR.cock};document.getElementById('bRadio').onclick=()=>{ctx();if(radio.on)radio.next();else radio.play();say('now playing: '+radio.name)};
document.getElementById('bSigL').onclick=()=>{pcar.sig=pcar.sig===1?0:1;pcar.sigT=0};document.getElementById('bSigR').onclick=()=>{pcar.sig=pcar.sig===-1?0:-1;pcar.sigT=0};document.getElementById('bLamp').onclick=()=>{pcar.lamps=!(pcar.lamps??gfx.dark)};document.getElementById('bRoof').onclick=()=>toggleRoof();
{const j=document.getElementById('bJump');j.addEventListener('pointerdown',e=>{e.preventDefault();jumpBuf=.16})}
addEventListener('keydown',e=>{if(driving&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&keyOf(e)==='v')DR.cock=!DR.cock});
anim.push((t,dt)=>{const wh=driving||!!G.away?.ride;document.body.classList.toggle('drv',wh);if(!wh)drag=null;if(drag===null)wdg*=Math.max(0,1-7*dt);DR.s=-wdg/90;whl.style.transform='rotate('+wdg+'deg)';if(!wh)DR.g=DR.b=DR.h=0});
/* minimap */
const mc=document.getElementById('mini'),mg=mc.getContext('2d');
anim.push(()=>{const px=driving?pcar.x:P.x,pz=driving?pcar.z:P.z,s=.8,W=mc.width,H=mc.height;if(G.away)return G.away.mini(mg,W);mg.fillStyle=px>330?'#3f8fb0':'#46703a';mg.fillRect(0,0,W,H);mg.drawImage(city.map,(city.mapX-px)*s+W/2,(city.mapZ-pz)*s+H/2,city.map.width*s,city.map.height*s);mg.fillStyle='#d9d2c5';mg.fillRect((-46-px)*s+W/2,(-7-pz)*s+H/2,92*s,21*s);mg.fillStyle='#d9534a';mg.beginPath();mg.arc((pcar.x-px)*s+W/2,(pcar.z-pz)*s+H/2,7,0,7);mg.fill();mg.fillStyle='#fff';mg.beginPath();mg.arc(W/2,H/2,7,0,7);mg.fill();mg.strokeStyle='rgba(20,17,15,.7)';mg.lineWidth=2.5;mg.stroke();hooks.mini2?.(mg,x=>(x-px)*s+W/2,z=>(z-pz)*s+H/2);hooks.mini?.(mg,x=>(x-px)*s+W/2,z=>(z-pz)*s+H/2,W)});
})();
Object.defineProperties(G,{pc:{get:()=>pc},keys:{get:()=>keys},driving:{get:()=>driving},held:{get:()=>held},near:{get:()=>near},sitting:{get:()=>sitting},auto:{get:()=>auto,set:v=>{auto=v}},night:{get:()=>night},inTown:{get:()=>P.z>15&&!isUp()||driving},up:{get:()=>!driving&&isUp()},camYaw:{get:()=>camYaw,set:v=>{camYaw=v}},camPitch:{get:()=>camPitch,set:v=>{camPitch=v}},orbit:{set:v=>{orbit=v}},zoom:{get:()=>zoom,set:v=>{zoom=v}},dance:{set:v=>{dancing=v}},viewHook:{set:f=>{viewHook=f}},idle:{get:()=>idleT},hidTown:{get:()=>hidTown},room:{get:()=>driving?'':isUp()?roomAt2(P.x,P.y,P.z)?.[0]||(P.x>23&&Math.abs(P.z)<8?'pool':'terrace'):'out'}});
Object.assign(G,{beep,noise,screen,toggleMusic,scene,THREE,openGame,closeGame,burst,splash,gc,mini:gkey=>{gKeyHook=gkey},P,me,items,colliders,pets,dog,cat,bunny,shell,hamster,kiwi,parrot,pcar,phys,setCar,camera,edgeY:(x,z)=>Math.max(groundY(x,z),0),traffic,city,carItem,anim,joy:()=>joy,say,cap,seg,box,ball,lathe,plane,table,solid,M,FAB,WOOD,STONE,CARPET,surf,rgeo,tex,mkPick,take,drop,sitOn,stand,blocked:(x,z,p,y)=>blocked(x,z,p,y??(isUp()?P.y:0)),groundAt,setHour,setRain,setLamp,setNight,enterCar,exitCar,segH,TOUCH,NAMES,NAME,world,freeCol:c=>world.remove(c),edge:(...a)=>edge(...a),st,outdoors,sc5,release(it){if(held===it){held=null;it.held=false;hud()}},stopClimb(){climb=null}});
buildMansion(city.mats);setCarCol();bld.push({x1:-22.4,x2:22.4,z1:-13.4,z2:5.6,h:12},{x1:-46.4,x2:46.4,z1:-7,z2:14.2,h:3.6});life(G);const HS=finish(statics);sky.lamps=1;setHour(save.hour??10);setRain(save.rain);setTimeout(()=>say('welcome home, '+NAME+'. walk around, meet the pets and make yourself comfortable'),900);
/* ---------- input & loop ---------- */
/* the letter on the key as an English keyboard has it, so an Arabic, Greek or Cyrillic layout plays the same */
function keyOf(e){const k=(e.key||'').toLowerCase();return k.length===1&&k>'\u007f'&&/^Key[A-Z]$/.test(e.code)?e.code[3].toLowerCase():k}
const qGoal=new THREE.Quaternion(),UP=new THREE.Vector3(0,1,0),eyeP=new THREE.Vector3(),lookP=new THREE.Vector3();
// what catches her eye: the closest pet, else whatever she could use right now
function lookFor(){let b=null,bd=3;for(const p of pets){const d=Math.hypot(p.g.position.x-P.x,p.g.position.z-P.z);if(d<bd){bd=d;b=p}}if(b)return lookP.set(b.g.position.x,b.g.position.y+(b.kind==='dog'?.6:.2),b.g.position.z);if(near&&!near.p&&bd>1&&!sitting){const q=ipos(near);return lookP.set(q.x,(q.y||0)+.95,q.z)}return null}
const joy={x:0,y:0};let idleT=0;let runT=0,wake=0;const keys={w:0,a:0,s:0,d:0,shift:0,' ':0},map={arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
// a slider or a tick box keeps only the keys it needs itself; shortcuts of the browser (Ctrl, Cmd, Alt) are never game keys
const typing=e=>{const i=e.target;if(i.tagName!=='INPUT')return i.tagName==='TEXTAREA'||i.isContentEditable;return i.type==='checkbox'?e.key===' '||e.key==='Tab':i.type==='range'?/^(Arrow|Home|End|Page|Tab)/.test(e.key):true};
addEventListener('keydown',e=>{if(typing(e)||e.ctrlKey||e.metaKey||e.altKey)return;const k=keyOf(e);if(hooks.key?.(k,e)){e.preventDefault();return}if(k==='escape'&&gp.classList.contains('open')){toggleGfx();return}if(k==='g'&&!gameOpen){toggleGfx();return}if(gameOpen){if(k==='escape')closeGame();else if(gKeyHook)gKeyHook(k,1);e.preventDefault();return}if(k==='q'){drop();return}if(k===' '&&!driving&&!G.away?.ride){if(!e.repeat)jumpBuf=.16;e.preventDefault();return}if(k==='e'||k==='enter'){if(!e.repeat)doAct();e.preventDefault();return}if(k==='f'){if(!e.repeat)doAct2();return}if(driving&&!e.repeat){if(k==='z')return void(pcar.sig=pcar.sig===1?0:1,pcar.sigT=0);if(k==='x')return void(pcar.sig=pcar.sig===-1?0:-1,pcar.sigT=0);if(k==='l')return void(pcar.lamps=!(pcar.lamps??gfx.dark));if(k==='c')return toggleRoof()}if(k==='r'&&!e.repeat&&!panelOpen()){ctx();radio.play();return}if(k===' ')e.preventDefault();const m=map[k]||k;if(m in keys)keys[m]=1});
addEventListener('keyup',e=>{if(e.key==='Meta')letGo();/* a Mac reports no key up while Cmd is held */const k=keyOf(e),m=map[k]||k;if(gameOpen&&gKeyHook)gKeyHook(k,0);if(m in keys)keys[m]=0});
// a key let go while another window is in front is never reported, so let go of everything when the page loses focus
const letGo=()=>{for(const k in keys)keys[k]=0;Object.assign(window.DR,{g:0,b:0,h:0})};addEventListener('blur',letGo);document.addEventListener('visibilitychange',()=>{if(document.hidden)letGo()});
document.querySelectorAll('.pad button').forEach(b=>{const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=1});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=0))});
resize();watchSize(resize);
const clock=new THREE.Clock();camera.position.set(P.x,F1+2.4,P.z+1.4);
/* ===== cameras, realistic avatar, car effects, graphics panel ===== */
let camYaw=0,camPitch=.92,moveYaw=0,moveOn=false,orbit=0,wasOut=false,camD=10.5,lookY=0,dragging=null;
const cv0=renderer.domElement;
// every finger on the scene is tracked by its pointer id: one orbits with inertia, two pinch to zoom. The stick, wheel and pedals own their own pointers
const pointers=new Map();let zoom=1,spinY=0,spinP=0,pinch=0,movedAt=0;const look=d=>{camYaw+=d;moveYaw+=d};/* turning the view turns her path with it */
let thumb=null;cv0.addEventListener('pointerdown',e=>{if(!pointers.size&&thumb?.(e)){ctx();return}pointers.set(e.pointerId,[e.clientX,e.clientY]);cv0.setPointerCapture(e.pointerId);spinY=spinP=0;pinch=0;dragging=1;ctx()});
cv0.addEventListener('pointermove',e=>{const q=pointers.get(e.pointerId);if(!q)return;const dx=e.clientX-q[0],dy=e.clientY-q[1];q[0]=e.clientX;q[1]=e.clientY;if(pointers.size>1){const[a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom=clamp(zoom*pinch/Math.max(d,20),.5,1.9);pinch=d;return}if(viewHook&&viewHook(dx,dy,e))return;const g=TOUCH?.0075:.006,now=performance.now(),h=Math.max(.008,(now-movedAt)/1000);movedAt=now;orbit=3;look(-dx*g);camPitch=clamp(camPitch+dy*g*.65,.02,1.25);spinY+=(clamp(-dx*g/h,-7,7)-spinY)*.4;spinP+=(clamp(dy*g*.65/h,-4,4)-spinP)*.4});
for(const k of['pointerup','pointercancel','lostpointercapture'])cv0.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=0;if(!pointers.size)dragging=null;if(performance.now()-movedAt>70)spinY=spinP=0});
cv0.addEventListener('wheel',e=>{zoom=clamp(zoom*Math.exp(e.deltaY*.0011),.5,1.9);e.preventDefault()},{passive:false});cv0.addEventListener('contextmenu',e=>e.preventDefault());
let viewHook=null;function glide(dt){if(pointers.size||Math.abs(spinY)+Math.abs(spinP)<.01)return;look(spinY*dt);camPitch=clamp(camPitch+spinP*dt,.02,1.25);const k=Math.exp(-dt*4.5);spinY*=k;spinP*=k;orbit=Math.max(orbit,1.5)}
const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
// pull the camera in when a building or tree-lined wall is between it and the target
function clearCam(tx,ty,tz){let x=camera.position.x,y=camera.position.y,z=camera.position.z;for(let i=0;i<8;i++){let hit=false;for(const b of bld)if(Math.abs(b.x1-x)<40&&Math.abs(b.z1-z)<40&&segHit(b,x,y,z,tx,ty,tz)){hit=true;break}if(!hit)break;x+=(tx-x)*.2;y+=(ty-y)*.2;z+=(tz-z)*.2}
 // her own house: stay in front of the facade and its lights
 if(tz>14.9&&ty<4&&z<14.75&&y<3.9&&Math.abs(x)<46.5){const k=(tz-14.75)/(tz-z);x=tx+(x-tx)*k;y=ty+(y-ty)*k+(1-k)*.5;z=14.75}if(ty<4&&inGar(tx,tz,-.5))y=Math.min(y,z>GAR.z1-.8?GAR.dh-.55:GAR.h-.3);camera.position.set(x,Math.max(y,groundY(x,z)+.35),z)}
let airY=0,air0=0,baseY=F1;
const MX1=Math.min(...ROOMS2.map(r=>r[1])),MX2=Math.max(...ROOMS2.map(r=>r[3])),MZ1=Math.min(...ROOMS2.map(r=>r[2])),MZ2=Math.max(...ROOMS2.map(r=>r[4]));
// under the sea: the same orbiting view, kept in front of whatever stands between it and her
function awayCam(dt,moving){const A=G.away,k=1-Math.exp(-dt*4);fovC+=((A.ride?50+Math.min(12,A.rush*.8):50)-fovC)*k;camera.fov=Math.round(fovC*4)/4;orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging&&moving){const stick=joy.x||joy.y,off=Math.abs(Math.atan2(Math.sin(P.h+Math.PI-camYaw),Math.cos(P.h+Math.PI-camYaw)));if(!stick||off<1.9)camYaw=turn(camYaw,P.h+Math.PI,1-Math.exp(-dt*(stick?.45:2.1)));camPitch+=(.27-camPitch)*k*.4}
 if(Math.abs(baseY-P.y)>4)baseY=P.y;baseY+=(P.y-baseY)*Math.min(1,k*1.7);lookY+=(1.35-lookY)*k;const c=Math.cos(camPitch),dx=Math.sin(camYaw)*c,dy=Math.sin(camPitch),dz=Math.cos(camYaw)*c,ty=baseY+lookY,want=A.dist*zoom,far=Math.max(A.near,A.clear(P.x,ty,P.z,dx,dy,dz,want+.3)-.3);camD=far<camD?far:camD+(Math.min(want,far)-camD)*k;MU.uCut.value.set(P.x,0,P.z,1);camera.position.set(P.x+dx*camD,ty+dy*camD,P.z+dz*camD);camera.lookAt(P.x,ty,P.z)}
function walkCam(dt,moving){if(G.away)return awayCam(dt,moving);
 const rm2=roomAt2(P.x,P.y,P.z),out=isUp()?!rm2:P.z>15||inGar(P.x,P.z,-.5),lv=floorAt(P.x,P.z,P.y);camera.fov=50;if(out!==wasOut){wasOut=out;orbit=0;if(out)camPitch=.3}
 const k=1-Math.exp(-dt*4),shop=out&&P.y<2.6?G.shopAt?.(P.x,P.z):null;
 // the camera never turns on its own while she stands still; when she walks it swings round behind her so you see where she is going
 orbit=Math.max(0,orbit-dt);if(!orbit&&!dragging&&moving){const stick=joy.x||joy.y,off=Math.abs(Math.atan2(Math.sin(P.h+Math.PI-camYaw),Math.cos(P.h+Math.PI-camYaw)));if(!stick||off<1.9)camYaw=turn(camYaw,P.h+Math.PI,1-Math.exp(-dt*(stick?.45:2.1)));camPitch+=((shop?.34:out?.27:.3)-camPitch)*k*.4}
 camD+=((shop?5.2:out?G.scoot?7.4:6.6:rm2?.[0]==='foyer'?5.6:4.7)*zoom-camD)*k;lookY+=((out?1.35:1.22)-lookY)*k;MU.uCut.value.set(P.x,rm2?P.y:0,P.z,out?0:1);
 const c=Math.cos(camPitch)*camD,gy=lv>.2?(airY=0,(Math.abs(baseY-lv)>2.4?baseY=lv:baseY+=(lv+Math.max(0,P.y-lv)*.6-baseY)*Math.min(1,k*2.4)),baseY):(baseY=0,air0=groundY(P.x,P.z),airY+=(((h=>h>1.6?h:h>.05?h*.6:0)(P.y-air0))-airY)*k*2,air0+airY);camera.position.set(P.x+Math.sin(camYaw)*c,gy+lookY+Math.sin(camPitch)*camD,P.z+Math.cos(camYaw)*c);
 if(shop){camera.position.x=clamp(camera.position.x,Math.min(shop.x1+.5,P.x),Math.max(shop.x2-.5,P.x));if(shop.yaw)camera.position.z=Math.min(camera.position.z,Math.max(shop.z2-.5,P.z));else camera.position.z=Math.max(camera.position.z,Math.min(shop.z1+.5,P.z))}else if(out){if(P.y>2.6&&P.z<14){const c=camera.position,b=.45;/* on the terrace: slide along the outside of the house, never into it */if(P.z>MZ2){if(Math.abs(c.x)<MX2+b)c.z=Math.max(c.z,Math.min(MZ2+b,P.z))}else if(P.x>MX2){if(c.z<MZ2+b)c.x=Math.max(c.x,Math.min(MX2+b,P.x))}else if(P.x<MX1&&c.z<MZ2+b)c.x=Math.min(c.x,Math.max(MX1-b,P.x))}clearCam(P.x,gy+1.3,P.z)}else if(rm2){const m=rm2[0]==='foyer'?.5:.4,w=2.8/* walls between the camera and her fade, so it may stand a little way into the next room */,cx=clamp(camera.position.x,Math.min(Math.max(rm2[1]-w,MX1+m),P.x),Math.max(Math.min(rm2[3]+w,MX2-m),P.x)),cz=clamp(camera.position.z,Math.min(Math.max(rm2[2]-w,MZ1+m),P.z),Math.max(Math.min(rm2[4]+w,MZ2-.25),P.z)),lost=camD-Math.hypot(cx-P.x,cz-P.z);camera.position.x=cx;camera.position.z=cz;if(lost>2.2)camera.position.y=Math.min(camera.position.y+(lost-2.2)*.28,gy+3.2);/* never up through the ceiling into the roof */camera.position.y=Math.min(camera.position.y,(rm2[0]==='foyer'||P.y>F2-.6?11.1:7.38)-.22)}camera.lookAt(P.x,gy+lookY,P.z)}
let fovC=50;const lookC=new THREE.Vector3(),camP=new THREE.Vector3(),camV=new THREE.Vector3(),lookS=new THREE.Vector3(),wantC=new THREE.Vector3();
// chase camera: a critically damped spring drags it behind the car while the aim point looks ahead into the bend
function chaseCam(dt,fx,fz){orbit=Math.max(0,orbit-dt);const sp=Math.hypot(phys.vx,phys.vz),mv=sp>2&&phys.v>0?Math.atan2(phys.vx,phys.vz):pcar.h,back=pcar.h+Math.atan2(Math.sin(mv-pcar.h),Math.cos(mv-pcar.h))*.45+Math.PI,k=1-Math.exp(-dt*3.2);if(chase===null){camYaw=back;camPitch=.2}if(!orbit&&!pointers.size){camYaw=turn(camYaw,back,k);camPitch+=(.19-camPitch)*k}
 const D=(5.9+(pc.len-4.36)*.9+sp*.055)*zoom,c=Math.cos(camPitch)*D,q=clamp(sp/18,0,1);wantC.set(pcar.x+Math.sin(camYaw)*c,pcar.y+1.05+Math.sin(camPitch)*D,pcar.z+Math.cos(camYaw)*c);const ahead=1.2+sp*.16,la=phys.steer*sp*.22*(orbit?0:1);lookC.set(pcar.x+fx*ahead+fz*la,pcar.y+.92,pcar.z+fz*ahead-fx*la);
 if(chase===null){chase=1;camP.copy(wantC);camV.set(phys.vx,0,phys.vz);lookS.copy(lookC)}const w=orbit||pointers.size?22:11;for(const a of['x','y','z']){const v=a==='x'?phys.vx:a==='z'?phys.vz:0,e=camP[a]-wantC[a],r=(camV[a]-v)+w*e,x=Math.exp(-w*dt);camP[a]=wantC[a]+(e+r*dt)*x;camV[a]=v+((camV[a]-v)-w*r*dt)*x}lookS.lerp(lookC,1-Math.exp(-dt*12));
 camera.position.copy(camP);if(phys.slip>.25&&sp>6)camera.position.y+=Math.sin(gfx.t*47)*.012*phys.slip;fovC+=(50+q*13-fovC)*(1-Math.exp(-dt*3));camera.fov=Math.round(fovC*4)/4;clearCam(pcar.x,pcar.y+1.2,pcar.z);camera.lookAt(lookS)}
function updateMe(dt,t){if(driving)return;me.g.position.set(P.x,P.y,P.z);qGoal.setFromAxisAngle(UP,P.h);if(G.away?.ride)me.g.quaternion.copy(G.away.quat);else if(sitting)me.g.quaternion.copy(qGoal);else me.g.quaternion.slerp(qGoal,1-Math.exp(-dt*22));me.dance=dancing>0;me.hold=!!held;me.update(dt,jog>0?2.6:G.scoot?0:P.v,t)}
/* exhaust smoke and hot air around the car, splashes near water */
const exh=[-.47,.47].map(o=>{const s={pos:new THREE.Vector3(),r:.04,h:1.0,dens:1.2,phase:o,on:false};gfx.smoke.push(s);return{o,s}}),hot={pos:new THREE.Vector3(),r:.8,h:1.5,k:.55,on:false},hood={pos:new THREE.Vector3(),r:1,h:.9,k:.3,on:false};gfx.heat.push(hot,hood);
function heroFx(){const fx=Math.sin(pcar.h),fz=Math.cos(pcar.h);if(!driving)chase=null;for(const e of exh){e.s.on=driving;e.s.dens=.35+1.5*Math.max(0,1-Math.abs(pcar.v)/9);const o=Math.sign(e.o)*pc.pipe,b=pc.tail;e.s.pos.set(pcar.x-fx*b+fz*o,pcar.y+.25,pcar.z-fz*b-fx*o)}spot.position.set(pcar.x+fx*2,pcar.y+.9,pcar.z+fz*2);spt.position.set(pcar.x+fx*12,pcar.y,pcar.z+fz*12);hot.on=hood.on=driving;hot.pos.set(pcar.x-fx*2.1,pcar.y+.15,pcar.z-fz*2.1);hood.pos.set(pcar.x-fx*1.75,pcar.y+.6,pcar.z-fz*1.75)}
/* graphics panel */
const GN={shadows:'cascaded shadow maps',reflections:'dynamic reflections',water:'ripple simulation',pom:'parallax occlusion mapping',flake:'metal flake paint',leaf:'leaf translucency',godrays:'god rays',smoke:'volumetric smoke',haze:'heat haze',blur:'motion blur (per object)',bloom:'glow'},gp=document.getElementById('gfxp');
Object.assign(GN,{probes:'Room reflection probes',ao:'Ambient occlusion'});const nice={shadows:'Soft sun shadows',reflections:'Mirror reflections',water:'Water simulation',pom:'Deep surface relief',flake:'Metal flake paint',leaf:'Glowing leaves',godrays:'Light shafts',smoke:'Smoke',haze:'Heat haze',blur:'Motion blur',bloom:'Bloom',...{probes:GN.probes,ao:GN.ao}};
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}},qNow=store.get('quality')||'auto',cNow=store.get('controls')||'stick';
function segH(id,l,v){return `<div class="seg glass" id="${id}"><i></i>${l.map(([k,n])=>`<button data-v="${k}">${n}</button>`).join('')}</div>`}
gp.innerHTML=`<header><h2>Settings</h2><button class="ico" id="gx" aria-label="Close">${ic('x')}</button></header><h3>Graphics quality</h3>${segH('segQ',[['auto','Auto'],['high','High'],['low','Light']])}<h3>Touch controls</h3>${segH('segC',[['stick','Stick'],['pad','D-pad'],['off','Off']])}<h3>Effects</h3>`+Object.entries(nice).map(([k,n])=>`<label class="sw">${n}<input type="checkbox" data-k="${k}" ${FX[k]?'checked':''}></label>`).join('')+`<h3>Daily life</h3>`+[['routine','Follow a daily routine when idle'],['freeze','Pause the clock'],['saver','Battery saver, 30 frames per second'],['wardrobe','Change outfits automatically']].map(([k,n])=>`<label class="sw">${n}<input type="checkbox" data-s="${k}" ${save.set[k]?'checked':''}></label>`).join('')+``+(view.can?`<div class="row"><button id="bFull">${ic('maximize')}Full screen</button></div>`:'')+`<div class="row"><button id="bTown">${ic('dice-5')}Build a new town</button></div>`+'<span id="gst"></span>';gfx.cap=save.set.saver?30:0;
seg('segQ',v=>{store.set('quality',v);location.reload()})(qNow);const setC=v=>{document.body.classList.toggle('pad4',v==='pad');document.body.classList.toggle('nopad',v==='off')};seg('segC',v=>{store.set('controls',v);document.body.classList.remove('kb');setC(v)})(cNow);setC(cNow);document.body.classList.toggle('lite',QUAL.low);gfx.auto=qNow!=='high';
gp.addEventListener('change',e=>{const d=e.target.dataset;if(d.k)FX[d.k]=e.target.checked?1:0;if(d.s){save.set[d.s]=e.target.checked;keep();gfx.cap=save.set.saver?30:0}});
const toggleGfx=()=>gp.classList.toggle('open');document.getElementById('bGfx').onclick=toggleGfx;document.getElementById('gx').onclick=toggleGfx;
setInterval(()=>{if(gp.classList.contains('open'))document.getElementById('gst').textContent=Math.round(1000/gfx.frameMs)+' frames per second at '+Math.round(gfx.scale*100)+'% resolution, town '+SEED},500);
gp.addEventListener('click',e=>{const b=e.target.closest('button');if(b?.id==='bTown')location.search='?seed='+Math.floor(Math.random()*1e6);if(b?.id==='bFull')view.toggle()});
/* analog stick */
{const s=document.getElementById('stick'),k=document.getElementById('knob'),box=document.getElementById('move');let id=null;const mv=e=>{const r=s.getBoundingClientRect(),m=r.width/2-26;let x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;const l=Math.hypot(x,y);if(l>m){x*=m/l;y*=m/l}k.style.transform=`translate(${x}px,${y}px)`;joy.x=x/m;joy.y=y/m};
 const grab=e=>{id=e.pointerId;s.setPointerCapture(id);s.classList.add('held');mv(e);e.preventDefault()};s.addEventListener('pointerdown',grab);
 // sideways, the stick comes to wherever the left thumb lands and goes home when it lifts
 thumb=e=>{if(id!==null||e.pointerType!=='touch'||!view.wide||driving||gameOpen||sitting&&G.script||G.lock||e.clientX>innerWidth*.36||e.clientY<innerHeight*.34||getComputedStyle(s).display==='none'||getComputedStyle(box).display==='none')return false;document.body.classList.remove('kb');const r=box.getBoundingClientRect(),h=r.width/2,x=clamp(e.clientX,h+6,innerWidth*.4),y=clamp(e.clientY,h+6,innerHeight-h-6);box.style.transform=`translate(${x-r.left-h}px,${y-r.top-h}px)`;grab(e);return true};s.addEventListener('pointermove',e=>{if(e.pointerId===id)mv(e)});for(const n of['pointerup','pointercancel','lostpointercapture'])s.addEventListener(n,()=>{id=null;joy.x=joy.y=0;k.style.transform='';box.style.transform='';s.classList.remove('held')})}
// the stick steps aside while a keyboard is in use and returns on touch
addEventListener('keydown',e=>{if(/^(w|a|s|d|arrow.*)$/.test(keyOf(e)))document.body.classList.add('kb')});addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.remove('kb')});
document.querySelectorAll('i[data-i]').forEach(e=>{e.outerHTML=ic(e.dataset.i)});
window.__game={step(dx,dz,sec){if((dx||dz)&&sitting&&!G.script)stand();blocked(P.x,P.z);const m=Math.min(1,Math.hypot(dx,dz)),y=camYaw,l=moveYaw;camYaw=moveYaw=0;for(let i=sec/STEP|0;i--;)walk(STEP,G.lock||driving,dx,dz,m,1);camYaw=y;moveYaw=l;put(sim,P);put(prv,P);put(seen,P)},traffic,phys,sky,save,radio,setHour,setRain,get pc(){return pc},sitOn,stand,jumpIn,laps,floats,world,edge,get sitting(){return sitting},statics,MU,G,hooks,P,pcar,gfx,FX,camera,renderer,scene,city,keys,items,HS,setNight,me,pets,kiwi,enterCar,exitCar,view:(y,p)=>{camYaw=y;camPitch=p;orbit=99},get driving(){return driving}};

// skip the whole town while no window is in view, otherwise cull it piece by piece
let hidTown=false;const vdir=new THREE.Vector3();function visibility(t){const up=!driving&&isUp(),ur=up&&roomAt2(P.x,P.y,P.z);showMansion(driving?pcar.x:P.x,driving?0:P.y,driving?Math.max(pcar.z,15):P.z);gfx.up=up;gfx.lvl=up?true:undefined;camera.getWorldDirection(vdir);const hide=!!ur&&vdir.z<-.35,px=camera.position.x*.5+(driving?pcar.x:P.x)*.5,pz=camera.position.z*.5+(driving?pcar.z:P.z)*.5; // indoors, facing away from the street windows
 if(hide!==hidTown){hidTown=hide;for(const o of outdoors)if(hide){o.userData.was=o.visible;o.visible=false}else o.visible=o.userData.was!==false}cullChunks(px,pz,(QUAL.lite?ur?40:80:180)*gfx.far,!hide);if(!gfx.warming)tiny(scene,camera,QUAL.lite,driving||!isUp()&&P.z>20);
 if(!hide){cull(camera,px,pz,(ur?.55:1)*(QUAL.lite?.42:1)*gfx.far,t);city.mow(P.x,P.z)}}
// phones may take the graphics memory back while the game is in the background: save, and start afresh once it is returned
cv0.addEventListener('webglcontextlost',e=>{e.preventDefault();keep(true)});cv0.addEventListener('webglcontextrestored',()=>location.reload());
// the loop stops while the tab is hidden; time steps are clamped so nothing jumps when it comes back
{const c=save.car;pc.setPaint(c.col,c.fin,c.fade);pc.setRims(c.rim,c.rimCol);pc.setTint(c.tint);pc.setRoof(c.open)}
let paused=false,simT=0,lastF=0,raf=0;/* the frame that is waiting: a hidden tab keeps it, so coming back must replace it, not add a second loop */const pause=()=>{const p=document.hidden||view.waiting;if(p===paused)return;paused=p;hush(paused);if(paused){letGo();pointers.clear();dragging=null;keep(true)}else{clock.getDelta();lastF=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)}};document.addEventListener('visibilitychange',pause);view.onRotate.push(pause);
// where she is between two physics steps: the simulation runs at 120 steps a second, the picture shows the exact moment in between
const sim={x:0,y:0,z:0},prv={x:0,y:0,z:0},seen={x:NaN,y:0,z:0};let stepT=0,lockT=0;const put=(a,b)=>{a.x=b.x;a.y=b.y;a.z=b.z};
let swimming=false;
// one physics step: input, walking and swimming, gravity and buoyancy. Returns whether she is on the move
// which way "forward" is: always the way the camera looks at the moment a key goes down. While the same keys are held she keeps a straight line
// and the camera comes round behind her; a new key is read against the view as it is then. The stick has no "same key", so it always follows the view
let kx=0,kz=0,lateT=0;const held2=[0,0];
function steerBy(dt,dx,dz){if(joy.x||joy.y){moveOn=true;moveYaw=camYaw;kx=kz=0;return}
 if(!moveOn){moveOn=true;moveYaw=camYaw;kx=dx;kz=dz;lateT=0}else if(dx!==kx||dz!==kz){const less=Math.abs(dx)+Math.abs(dz)<Math.abs(kx)+Math.abs(kz);lateT+=dt;/* two keys are never let go at exactly the same time */if(!less||lateT>.09){moveYaw=camYaw;kx=dx;kz=dz;lateT=0}}else lateT=0;held2[0]=kx;held2[1]=kz}
function walk(dt,nm,dx,dz,mag,gait){
 // scripted walks (running jump, laps, her routine) follow way points in world space
 let run=0;if(auto&&auto.length&&!nm){const q=auto[0],ax=q.x-P.x,az=q.z-P.z,d=Math.hypot(ax,az);if(q.leap&&!q.go){q.go=1;P.vy=3.1;leapV=4.2;P.h=Math.atan2(ax,az)}if(d<(q.near||.5)||q.go&&inPool(P.x,P.z)&&P.y<B0-.4){const w=auto.shift();w.done?.();if(auto&&!auto.length)auto=null}else{dx=ax/d;dz=az/d;mag=1;run=q.run;if(q.max&&(q.tm=(q.tm||0)+dt)>q.max){auto=null;hooks.lost?.()}}}
 const moving=mag>.08&&!climb&&!G.script,wx=auto?1:0,inP=inPool(P.x,P.z),wy=inP?POOL.y+swell(P.x,P.z,gfx.t):0,sub=inP?clamp((wy-P.y)/1.62,0,1):0,deepHere=inP&&POOL.y-bed(P.x,P.z)>1.15,swim=swimming=deepHere&&sub>.55;
 if(moving){if(!wx){steerBy(dt,dx,dz);if(!joy.x&&!joy.y){dx=held2[0];dz=held2[1]}}const l=Math.hypot(dx,dz);if(!wx){const c=Math.cos(moveYaw),q=Math.sin(moveYaw),a=dx/l,b=dz/l;dx=a*c+b*q;dz=b*c-a*q}runT+=dt;dancing=0;
  // walk first, break into a run when the way is held; shift keeps walking; water holds you back
  let top=mag<.75||keys.shift?1.5:runT>.7||run?4:2;if(G.scoot)top=mag<.75||keys.shift?3:6.8;if(sub>.05)top=swim?1.45:Math.min(top,1.7*(1-sub*.6));P.v+=(top-P.v)*(1-Math.exp(-dt*(swim?1.6:5)));P.h=turn(P.h,Math.atan2(dx,dz),1-Math.exp(-dt*(swim?3.2:11)))}
 else{moveOn=false;held2[0]=held2[1]=0;runT=0;P.v*=Math.exp(-dt*(swim?.7+P.v*.9:9));if(P.v<.02)P.v=0}
 leapV*=P.y>B0+.03||!inP?1:0;if(!air&&P.vy<=0&&!inP)leapV=0;const spd=leapV||P.v*(swim||G.scoot?1:gait),still=nm||climb||G.script||sitting;
 if(!still&&!G.away?.move){world.free(P);if(!inP&&!air)world.rescue(P)}
 if(spd>.02&&!still){const s=spd*dt,got=G.away?.move?G.away.move(P,Math.sin(P.h)*s,Math.cos(P.h)*s,dt,moving?Math.atan2(dx,dz):undefined):world.move(P,Math.sin(P.h)*s,Math.cos(P.h)*s);if(G.away?.move&&P.vy>1)air=true;P.bump=got<s*.35?(P.bump||0)+dt:0;if(got<s*.35){P.v*=.97;if(inP&&P.y<B0-.5&&moving&&!auto){push+=dt;if(push>.4){push=0;const e=[[P.x-POOL.x0,-1,0],[POOL.x1-P.x,1,0],[P.z-POOL.z0,0,-1],[POOL.z1-P.z,0,1]].sort((a,b)=>a[0]-b[0])[0];if(e[0]<.6){const tx=P.x+e[1]*(e[0]+.5),tz=P.z+e[2]*(e[0]+.5);if(world.fits(tx,tz,B0)){climb={t:0,x:P.x,y:P.y,z:P.z,tx,tz};P.h=Math.atan2(e[1],e[2]);P.v=0;say('you pull yourself out, dripping wet')}}}}}else push=0}
 if(dancing>0){dancing-=dt;P.h+=dt*.8}
 // vertical motion: gravity, buoyancy and quadratic drag in the water, soft steps on land
 if(climb){climb.t+=dt/.95;const k=Math.min(1,climb.t),u=k<.6?k/.6:1,f=k<.45?0:(k-.45)/.55;P.y=climb.y+(B0-climb.y)*(u*u*(3-2*u));P.x=climb.x+(climb.tx-climb.x)*f;P.z=climb.z+(climb.tz-climb.z)*f;P.vy=0;if(k>=1){climb=null;P.y=B0}}
 else if(G.script){if(!G.script(dt))G.script=null}
 else if(!sitting){const gy=groundRay(P.x,P.z,P.y);coyote=!air&&P.y<=gy+.05&&sub<.35?.13:coyote-dt;jumpBuf-=dt;if(jumpBuf>0&&coyote>0&&!nm){jumpBuf=coyote=0;P.vy=3.35;air=true;dancing=0;me.jump=1}if(P.y<gy-.5)P.y=gy;if(P.vy>0||air||P.y>gy+.4||sub>.5){P.vy+=(G.away?-2.6:-9.8+9.8*sub/.865)*dt;P.vy-=P.vy*(sub*(1.9+Math.abs(P.vy)*1.6)+.05)*dt;P.y+=P.vy*dt;if(P.y<=gy){if(air&&sub<.2)me.land=Math.min(1,-P.vy/4);P.y=gy;P.vy=0;air=false}if(sub>.3)air=false}else{P.y+=(gy-P.y)*(1-Math.exp(-dt*16));P.vy=0}}else air=false;
 if(inP){const s2=clamp((wy-P.y)/1.62,0,1);if(wasSub<.02&&s2>=.02&&P.vy<-1.2){const w=clamp(-P.vy/3.4,.4,1.5);burst(P.x,P.z,w);noise(.55,.22*w);leapV=0;me.express('surprise',1.2)}wasSub=s2;if(s2>.15)me.soak(Math.min(1,s2*1.4));wake-=dt;if(wake<0&&s2>.03){wake=swim?.11:.16;if(P.v>.25||Math.abs(P.vy)>.25){ripplePool(P.x+Math.sin(P.h)*.4,P.z+Math.cos(P.h)*.4,-.02-.022*P.v,.24);if(swim&&P.v>.8&&R()<.5)for(let i=0;i<4;i++)drip(P.x-Math.sin(P.h)*.7+(R()-.5)*.3,B0+.12,P.z-Math.cos(P.h)*.7+(R()-.5)*.3)}else if(swim)ripplePool(P.x+(R()-.5)*.7,P.z+(R()-.5)*.7,-.012,.18)}}
 else{wasSub=0;if(me.wet>.03&&P.y>B0-.1&&P.y<B0+.2&&P.x>23&&Math.abs(P.z)<8){stepD+=P.v*dt;if(stepD>.6){stepD=0;stepS=-stepS;wetSpot(P.x+Math.cos(P.h)*.1*stepS,P.z-Math.sin(P.h)*.1*stepS,.15,Math.min(1,.35+me.wet))}if(me.wet>.75&&R()<dt*26)drip(P.x+(R()-.5)*.3,P.y+.5+R()*.7,P.z+(R()-.5)*.3)}}
 return moving}
function frame(now=0){if(paused)return;raf=requestAnimationFrame(frame);if(gfx.cap&&now-lastF<1000/gfx.cap-3)return;lastF=now;
 const dt=clamp(clock.getDelta(),.001,.05),t=simT+=dt;glide(dt);sky.update(dt,save.set.freeze);rainSound(G.away?0:sky.over,!driving&&isUp()&&!!roomAt2(P.x,P.y,P.z));const rl=skyOf();if(rl!==segs.now){segs.now=rl;skySeg()}
 const nm=gameOpen||driving||G.lock||!!G.away?.ride;let dx=nm?0:keys.d-keys.a+joy.x,dz=nm?0:keys.s-keys.w+joy.y,mag=Math.min(1,Math.hypot(dx,dz)),steer=mag>.08;if(jog>0)jog-=dt;idleT+=dt;if(steer||driving||gameOpen||G.lock||pointers.size)idleT=0;if(P.x===seen.x&&P.y===seen.y&&P.z===seen.z)put(P,sim);if(steer){auto=null;jog=0;if(sitting&&!G.script)stand()}
 if(G.lock&&Math.hypot(joy.x,joy.y)>.35)hooks.free?.();if(G.lock&&!hooks.panelOpen?.()&&!G.busy&&(keys.w||keys.a||keys.s||keys.d||Math.hypot(joy.x,joy.y)>.35)){if((lockT+=dt)>1.2){G.lock=false;lockT=0}}else lockT=0;
 blocked(P.x,P.z);const gait=me.motion();put(prv,P);stepT+=dt;let moving=false;while(stepT>=STEP){stepT-=STEP;put(prv,P);if(!G.away?.ride)moving=walk(STEP,nm,dx,dz,mag,gait)}
 put(sim,P);if(Math.hypot(sim.x-prv.x,sim.y-prv.y,sim.z-prv.z)<.4){const k=stepT/STEP;P.x=prv.x+(sim.x-prv.x)*k;P.y=prv.y+(sim.y-prv.y)*k;P.z=prv.z+(sim.z-prv.z)*k}put(seen,P);if(G.away?.ride){air=false;jumpBuf=0;G.away.drive(dt);if(G.away.ride)idleT=0;moving=G.away.rush>.6}
 if(splashy>0){splashy-=dt;if(R()<dt*7){burst(P.x+Math.sin(P.h)*.6+(R()-.5)*.5,P.z+Math.cos(P.h)*.6+(R()-.5)*.5,.3+R()*.25);noise(.25,.07)}}
 me.windy=G.away?.22:isUp()&&roomAt2(P.x,P.y,P.z)?.05:.55+sky.over*.7;me.air=air&&!sitting;me.swim=swimming&&!climb;me.swimV=P.v;me.sit=!!sitting||!!G.away?.ride;swimmer.x=inPool(P.x,P.z)?P.x:0;swimmer.z=P.z;swimmer.v=P.v;
 /* pets wander */
 const hy=me.g.position.y+1.5;if(!G.away)for(const p of pets){const g=p.g;let x=g.position.x,z=g.position.z;let want=0;if(!p.task&&!driving&&Math.abs(P.y-p.y)>2.2&&isUp()){p.far=(p.far||0)+dt;if(p.far>4+pets.indexOf(p)){for(let i=0;i<24;i++){const a=R()*6.28,r=1.2+R()*2.2,nx=P.x+Math.cos(a)*r,nz=P.z+Math.sin(a)*r,h=groundAt(nx,nz,P.y);if(Math.abs(h-P.y)<.2&&!blocked(nx,nz,.1,P.y)&&!inPool0(nx,nz)){x=p.tx=nx;z=p.tz=nz;p.y=P.y;p.far=0;p.wait=1+R()*2;g.position.set(x,p.y,z);break}}}}else p.far=0;const pd=Math.hypot(P.x-x,P.z-z);
  if(p.task)want=p.task(dt,p)||0;else if(p.wait>0)p.wait-=dt;else{const ddx=p.tx-x,ddz=p.tz-z,d=Math.hypot(ddx,ddz);
   if(d<.18){p.wait=1.5+R()*5;const U=p.y>2.6;p.tx=clamp(x+(R()-.5)*7,U?-21:-44,U?21:44);p.tz=clamp(z+(R()-.5)*7,U?-12.4:15,U?4.4:23)}
   else{const a=Math.atan2(ddx,ddz),e=Math.abs(Math.atan2(Math.sin(a-p.h),Math.cos(a-p.h)));p.h=turn(p.h,a,1-Math.exp(-dt*5));want=p.speed*(e>1?.15:1);
    const s=p.v*dt,nx=x+Math.sin(p.h)*s,nz=z+Math.cos(p.h)*s;if(!blocked(nx,nz,-.1,p.y)&&(p.y>2.6||!inPool0(nx,nz))){g.position.x=nx;g.position.z=nz;if(p.y>2.6)p.y+=((floorAt(nx,nz,p.y)??p.y)-p.y)*Math.min(1,dt*12)}else{p.v=want=0;p.wait=.3;p.tx=x+(R()-.5)*4;p.tz=z+(R()-.5)*4}}}
  p.v+=(want-p.v)*(1-Math.exp(-dt*6));g.rotation.y=p.h;if(g.visible=Math.hypot(camera.position.x-x,camera.position.z-z)<45)p.c.update(dt,p.v,pd<3.2&&!driving?eyeP.set(P.x,hy,P.z):null,p.seat??(p.wait>1.2&&p.v<.05&&(p.kind==='dog'||p.kind==='cat')?1:0))}
 if(!G.away)parrot.rotation.y=Math.sin(t*.25)*.4+.2,kiwi.update(dt,0,P.y>2.6&&P.y<5&&Math.hypot(P.x-3.1,P.z-4.25)<4?eyeP.set(P.x,hy,P.z):null);
 me.look=me.gaze==='camera'?camera.position:lookFor();updateRoom(driving?null:roomAt2(P.x,P.y,P.z),floorAt(P.x,P.z,P.y)??0);
 if(!driving)walkCam(dt,!!moving);
 if(!G.away)for(const q of screens)if(q.on&&t-q.last>.066&&Math.abs(q.x-P.x)<16){q.last=t;q.draw(t)}
 let best=null,bd=1e9;for(const it of G.away?G.away.items:items){if(it.held||it.off||Math.abs((it.p?it.p.y:it.y||0)-P.y)>1.5&&it!==carItem)continue;const q=ipos(it),d=Math.hypot(P.x-q.x,P.z-q.z)-(it.bias||(it.pick?.5:0));if(d<it.r&&d<bd){bd=d;best=it}}
 near=best;lab(act,best?best.label():'','E');lab(act2,best&&best.fn2?best.label2():'','F');
 const rn=placeName();if(rn!==placeEl.last){placeEl.last=rn;placeEl.textContent=rn}
 anim.forEach(f=>f(t,dt));G.away?.frame(dt,t);gfx.focus.set(P.x,P.y+1,P.z);camera.fov=fitFov(camera.fov,camera.aspect,dt);hooks.cam?.(dt);window.__game.cam?.(camera);camera.updateMatrixWorld();if(!G.away)visibility(t);gfx.render(dt,t);hooks.after?.()}
export const start=()=>{clock.getDelta();frame();pause()};
