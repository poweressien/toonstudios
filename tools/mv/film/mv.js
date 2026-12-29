import * as T from 'three';
import {Font} from 'a/loaders/FontLoader.js';
import {GLTFLoader} from 'a/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'a/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'a/environments/RoomEnvironment.js';
import {EffectComposer} from 'a/postprocessing/EffectComposer.js';
import {RenderPass} from 'a/postprocessing/RenderPass.js';
import {BokehPass} from 'a/postprocessing/BokehPass.js';
import {OutputPass} from 'a/postprocessing/OutputPass.js';
import {clone} from 'a/utils/SkeletonUtils.js';
import {TextGeometry} from 'a/geometries/TextGeometry.js';
import {RoundedBoxGeometry} from 'a/geometries/RoundedBoxGeometry.js';
const BPM=86.13,B=60/BPM,B_=B,BAR=4*B,DUR=67.76;
const R=new T.WebGLRenderer({antialias:true});R.setSize(1280,720);R.toneMapping=T.ACESFilmicToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const out=document.getElementById('o').getContext('2d');
const S=new T.Scene(),C=new T.PerspectiveCamera(45,16/9,.1,900);
const hemi=new T.HemisphereLight(0xbfd8ff,0x443355,1.6),sun=new T.DirectionalLight(0xffe0b0,2.4);sun.position.set(6,12,4);S.add(hemi,sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,far:40});sun.shadow.bias=-.002;
S.environment=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;S.environmentIntensity=.45;
const L=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),G={};
await Promise.all(['driver','passenger','sportscar','tower-a','tower-b','streetlight','tree','bld-1','bld-2','bld-3','bld-4','bld-5','bld-6','street','set-rooftop','set-desk','set-stage'].map(async n=>{G[n]=(await L.loadAsync(`mv-${n}.glb`)).scene;G[n].traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.receiveShadow=true;o.castShadow=!/tower|tree|bld|street/.test(n)}})}));
const put=(p,n,x=0,y=0,z=0,sc=1,ry=0)=>{const o=G[n].clone();o.position.set(x,y,z);o.scale.setScalar(sc);o.rotation.y=ry;p.add(o);return o};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const M=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.55,...o});
const glow=(c,i=1.6)=>M(c,{emissive:c,emissiveIntensity:i});
function add(p,g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){const k=new T.Mesh(g,m);k.position.set(x,y,z);k.rotation.set(rx,ry,rz);p.add(k);return k}
const box=(w,h,d,r=0)=>r?new RoundedBoxGeometry(w,h,d,4,r):new T.BoxGeometry(w,h,d);
const sph=r=>new T.SphereGeometry(r,24,18),cyl=(a,b,h,n=20)=>new T.CylinderGeometry(a,b,h,n),cap=(r,l)=>new T.CapsuleGeometry(r,l,6,16);
const group=(p,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);p.add(g);return g};
/* ---- characters ---- */
const gold=M(0xffc83d,{metalness:.9,roughness:.25});
const V3=(x,y,z)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
function guy(kind){
 const g=new T.Group(),m=clone(G[kind]);g.add(m);const B={},morph=[];
 m.traverse(o=>{if(o.isMesh)for(const q of[].concat(o.material))if(/head|body/i.test(q.name)&&!q.userData.lit){q.userData.lit=1;q.color.multiplyScalar(1.3);q.roughness=.6}});m.traverse(o=>{const n=o.name.replace(/[ _]/g,'').replace('Bip01','');if(o.isBone||/^(Head|Pelvis)$/.test(n))B[n]=B[n]||o;if(o.morphTargetDictionary)morph.push(o)});
 const rest=new Map();m.traverse(o=>rest.set(o,o.quaternion.clone()));
 m.traverse(o=>{if(/headband/i.test(o.name))o.visible=false});g.updateMatrixWorld(true);const hip=B.Pelvis.getWorldPosition(V3(0,0,0)).y;
 g.userData={B,rest,morph,hip,m};return g}
/* rotate a bone so that bone->child points along dir (in the character's own frame) */
function aim(g,b,c,dir){g.updateMatrixWorld(true);const a=b.getWorldPosition(V3()),e=c.getWorldPosition(V3()),gq=g.getWorldQuaternion(Q());
 const cur=e.sub(a).normalize(),to=dir.clone().normalize().applyQuaternion(gq),d=Q().setFromUnitVectors(cur,to),w=b.getWorldQuaternion(Q()),p=b.parent.getWorldQuaternion(Q());
 b.quaternion.copy(p.invert().multiply(d.multiply(w)))}
function turn(g,b,x,y,z){g.updateMatrixWorld(true);const gq=g.getWorldQuaternion(Q()),d=Q().setFromEuler(new T.Euler(x,y,z));const wd=gq.clone().multiply(d).multiply(gq.clone().invert()),w=b.getWorldQuaternion(Q()),p=b.parent.getWorldQuaternion(Q());b.quaternion.copy(p.invert().multiply(wd.multiply(w)))}
const CLIP={};for(const f of[1,2,3])(await L.loadAsync(`anim_m_${f}.glb`)).animations.forEach(a=>CLIP[a.name]=a);
const NM=n=>n.replace(/ /g,'_');
function prep(g){const u=g.userData,nodes={};u.m.traverse(o=>nodes[o.name]=o);u.tr={};
 for(const[n,c] of Object.entries(CLIP))u.tr[n]=c.tracks.map(k=>{const i=k.name.lastIndexOf('.'),o=nodes[k.name.slice(0,i)],prop=k.name.slice(i+1);if(!o||prop==='scale')return null;const root=/^Bip01(_Pelvis)?$/.test(o.name);if(prop==='position'&&!/^Bip01_Pelvis$/.test(o.name))return null;
   const ip=k.createInterpolant();return{o,prop,root,ip,first:Array.from(ip.evaluate(0)),upper:/Spine|Neck|Head|Clavicle|UpperArm|Forearm|Hand|Finger/.test(o.name)}}).filter(Boolean);u.restP=new Map();u.m.traverse(o=>u.restP.set(o,o.position.clone()))}
/* motion capture: sample a clip at time t, blend weight w, upper body only when seated */
function mocap(g,name,t,w,upperOnly){const u=g.userData;if(!u.tr)prep(g);const c=CLIP[name],tm=((t%c.duration)+c.duration)%c.duration;
 for(const k of u.tr[name]){if(upperOnly&&!k.upper)continue;const v=k.ip.evaluate(tm);
  if(k.prop==='quaternion'){const q=Q().fromArray(v);if(k.root){q.premultiply(Q().fromArray(k.first).invert()).premultiply(u.rest.get(k.o))}k.o.quaternion.slerp(q,w)}
  else{const p=u.restP.get(k.o).clone().add(V3(v[0]-k.first[0],v[1]-k.first[1],v[2]-k.first[2]));k.o.position.lerp(p,w)}}}
/* two-bone reach: put the hand on a point (car space) */
function reach(g,side,target){const B=g.userData.B,U=B[side+'UpperArm'],F=B[side+'Forearm'],H=B[side+'Hand'];g.updateMatrixWorld(true);
 const a=U.getWorldPosition(V3()),b=F.getWorldPosition(V3()),c=H.getWorldPosition(V3()),l1=a.distanceTo(b),l2=b.distanceTo(c),gq=g.parent.getWorldQuaternion(Q()),T1=g.parent.localToWorld(target.clone()),d=T1.clone().sub(a);
 const dist=Math.min(d.length(),(l1+l2)*.98);d.normalize();const x=(l1*l1-l2*l2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,l1*l1-x*x));
 const pole=V3(side==='L'?1:-1,-1,0).applyQuaternion(gq);pole.addScaledVector(d,-pole.dot(d)).normalize();const elbow=a.clone().addScaledVector(d,x).addScaledVector(pole,h);
 const inv=g.getWorldQuaternion(Q()).invert();aim(g,U,F,elbow.clone().sub(a).applyQuaternion(inv));g.updateMatrixWorld(true);aim(g,F,H,T1.sub(F.getWorldPosition(V3())).applyQuaternion(inv))}
const DANCE=['dancing_cool','dancing_neutral','claphands_01','dancing_cool','dancing_silly','cheer_01'];
function face(g,t,talk,mood,k){const u=g.userData,blink=((t+k*1.7)%3.3)<.14?1:0,beat=Math.pow(1-(t/B_)%1,3);
 for(const o of u.morph){o.morphTargetInfluences.fill(0);for(const[n,i] of Object.entries(o.morphTargetDictionary)){let v=0;
  if(/EyeBlink/.test(n))v=blink;else if(/JawOpen/.test(n))v=talk*.35;else if(/VI_10_aa|viseme_aa/i.test(n))v=talk*.55;
  else if(/MouthSmile/.test(n))v=mood==='sad'?0:.3+.25*beat;else if(/BrowOuterUp/.test(n))v=mood==='sad'?0:beat*.45;else if(/BrowInnerUp/.test(n))v=mood==='sad'?.8:0;else if(/BrowDown/.test(n))v=mood==='sad'?.25:0;
  o.morphTargetInfluences[i]=v}}}
function pose(g,t,mode,amp,talk){const u=g.userData,B=u.B,ph=(t/B_)%1,nod=Math.pow(1-ph,2.5),sw=Math.sin(t/B_*Math.PI);
 if(!u.tr)prep(g);u.rest.forEach((q,o)=>o.quaternion.copy(q));u.restP.forEach((p,o)=>o.position.copy(p));
 const sit=!(mode==='stand'||mode==='cheer'),k=g.id%2;
 /* crossfade between clips every two bars */
 const blend=(list,rate,w=1,up=sit)=>{const s=BAR*2,i=Math.floor(t/s),f=Math.min(1,(t-i*s)/.5);mocap(g,list[(i+list.length-1)%list.length],t*rate,w,up);mocap(g,list[i%list.length],t*rate,w*f,up)};
 if(mode==='vibe')blend(DANCE,.95,.9);
 else if(mode==='cheer')blend(k?['dancing_cool','cheer_01','dancing_aggressive']:['dancing_neutral','cheer_03','dancing_cool'],1,1);
 else if(mode==='drive')blend(['dancing_neutral','sit_chair_idle_look_around'],.8,.3);
 else if(mode==='work')blend(['sit_table_idle_neutral_01','sit_table_gestic_thoughtful'],1);
 else if(mode==='sad')blend(['sit_chair_idle_nervous_01'],.6);
 else mocap(g,'idle_roll_head_01',t*.6,.7,false);
 if(sit)for(const[side,s] of[['L',1],['R',-1]]){aim(g,B[side+'Thigh'],B[side+'Calf'],V3(s*.12,-.04,1));aim(g,B[side+'Calf'],B[side+'Foot'],V3(0,-1,.45))}
 if(mode==='work')for(const[side,s] of[['L',1],['R',-1]]){aim(g,B[side+'UpperArm'],B[side+'Forearm'],V3(s*.15,-.8,.55));aim(g,B[side+'Forearm'],B[side+'Hand'],V3(-s*.2,-.05+Math.sin(t*9+s*2)*.05,1))}
 const droop=mode==='sad'?.3:0,a=mode==='sad'?0:amp;
 turn(g,B.Spine1,droop*.5+nod*.05*a,0,sw*.04*a);turn(g,B.Head,droop+nod*.17*a-.04,mode==='drive'?Math.max(0,Math.sin(t*.7))*-.45:sw*.06*a,sw*.05*a);
 if(mode==='drive'){reach(g,'L',V3(.56,.93,.27));reach(g,'R',V3(.25,.93,.27));if(Math.floor(t/BAR)%4===3){reach(g,'R',V3(.12,1.25+nod*.1,.3))}}
 face(g,t,talk,mode==='sad'?'sad':'happy',k);
 g.position.y=u.base-(sit?nod*.012*amp:0)}
const drv=()=>guy('driver'),pas=()=>guy('passenger');
function seat(g,x,y,z,ry=0){g.userData.base=y-g.userData.hip;g.position.set(x,g.userData.base,z);g.rotation.y=ry}
function stand(g,x,z,ry=0){g.userData.base=0;g.position.set(x,0,z);g.rotation.y=ry}
/* ---- car ---- */
G.sportscar.traverse(o=>{if(o.isMesh&&o.material.name==='Glass'){o.material.opacity=.12;o.material.depthWrite=false}});
const car=new T.Group();S.add(car);const shell=group(car);shell.add(G.sportscar);
const wheels=['wheel_fl','wheel_fr','wheel_rl','wheel_rr'].map(n=>{const w=G.sportscar.getObjectByName(n);w.rotation.order='YXZ';return w});
const A=drv(),P=pas();car.add(A,P);seat(A,.4,.66,-.2);seat(P,-.4,.66,-.2);
/* ---- traffic (same direction on the hero's right, oncoming on the left) ---- */
const traffic=group(S),TR=[];
{const spec=[['kn-car-taxi',4.4,-90],['danfo-bus',5.4,90],['kv-sedan',4.4,0],['ferrari-458',4.4,180],['kn-car-suv-luxury',4.6,0],['kv-sedan-sports',4.4,0]];
 const protos=[];for(const[n,len] of spec){const o=(await L.loadAsync(n+'.glb')).scene;o.updateMatrixWorld(true);let bb=new T.Box3().setFromObject(o),sz=bb.getSize(V3());
   const inner=new T.Group(),h=new T.Group();inner.add(o);if(sz.x>sz.z)inner.rotation.y=Math.PI/2;inner.updateMatrixWorld(true);h.add(inner);h.scale.setScalar(len/Math.max(sz.x,sz.z));h.updateMatrixWorld(true);bb=new T.Box3().setFromObject(h);const c=bb.getCenter(V3());inner.position.x-=c.x/h.scale.x;inner.position.z-=c.z/h.scale.x;inner.position.y-=bb.min.y/h.scale.x;
   h.traverse(m=>{if(m.isMesh){if(n==='ferrari-458'&&/body|paint/i.test(m.material.name)){m.material=m.material.clone();m.material.color.set(0xe8ecf4)}m.castShadow=false;m.receiveShadow=true}});protos.push(h)}
 for(let i=0;i<12;i++){const w=new T.Group(),onc=i%2===0;w.add(clone(protos[[0,1,2,3,4,5,1,2,3,0,5,4][i]]));w.rotation.y=onc?Math.PI:0;traffic.add(w);TR.push({w,onc,base:(i>>1)*23+(onc?5:14)})}}
function moveTraffic(t,z){for(const c of TR){const v=c.onc?-27:-4.5,rel=(((c.base+v*t)%138)+138)%138-48;c.w.position.set(c.onc?4.7:-4.7,0,z+rel)}}
/* ---- worlds ---- */
function world(sky,build,road=true){const g=new T.Group();S.add(g);g.userData={sky:new T.Color(sky)};
 if(road){add(g,box(14,.1,1600),M(0x23242c,{roughness:.8}),0,-.06,600);for(let z=-200;z<1400;z+=7){add(g,box(.14,.02,3),glow(0xffd34d,.5),2.35,.01,z);add(g,box(.14,.02,3),M(0xf0f0f4),-2.35,.01,z);for(const x of[-6.4,6.4])add(g,box(.14,.02,6),M(0xe8e8f0),x,.01,z)}}
 build(g);return g}
function skyline(g,x0,z0,z1,step){for(let z=z0;z<z1;z+=step)for(const s of[-1,1])put(g,'bld-'+(1+(rnd()*6|0)),s*(x0+rnd()*2),0,z+rnd()*2,.85+rnd()*.3,s>0?-Math.PI/2:Math.PI/2)}
const city=world(0x6a4a78,g=>{add(g,box(400,.1,1600),M(0x2a2833),0,-.2,600);skyline(g,23,-70,540,19);
 for(let z=-60;z<540;z+=26)for(const s of[-1,1])put(g,'bld-'+(1+(rnd()*6|0)),s*(48+rnd()*10),0,z+rnd()*8,1.3+rnd()*.5,rnd()*6);
 for(let z=-70;z<540;z+=20)put(g,'street',0,0,z);
 for(let z=-40;z<540;z+=20)for(const s of[-1,1])put(g,'streetlight',s*8.6,0,z,1,s>0?Math.PI:0)});
const bridge=world(0xff8a5c,g=>{add(g,box(900,.1,1600),M(0x1c5d8c,{metalness:.6,roughness:.25}),0,-14,600);const red=M(0xd9402b);
 for(const s of[-1,1]){add(g,box(.3,.9,1600),red,s*7.4,.45,600);for(let z=-100;z<900;z+=90){add(g,box(1.2,34,1.6),red,s*8.3,3,z);for(let i=1;i<30;i++){const u=i/30,y=3+17*Math.pow(2*u-1,2);add(g,cyl(.05,.05,y),red,s*7.8,y/2,z+u*90)}
   const pts=[];for(let i=0;i<=30;i++){const u=i/30;pts.push(new T.Vector3(s*7.8,3+17*Math.pow(2*u-1,2),z+u*90))}add(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),40,.18,8),red)}}
 for(let z=-100;z<900;z+=90)add(g,box(18,1.2,1.2),red,0,18,z);add(g,sph(26),glow(0xffc36b,1.2),-120,8,420)});
const forest=world(0x9fd8c4,g=>{add(g,box(300,.1,1600),M(0x2f6b35),0,-.2,600);
 for(let z=-40;z<520;z+=4.5)for(const s of[-1,1])put(g,'tree',s*(9.5+rnd()*5),0,z,.9+rnd()*.7,rnd()*6);
 for(let z=-30;z<520;z+=9)for(const s of[-1,1])put(g,'tree',s*(19+rnd()*14),0,z,1.3+rnd(),rnd()*6);
 const ray=new T.MeshBasicMaterial({color:0xfff2b0,transparent:true,opacity:.07,depthWrite:false,blending:T.AdditiveBlending});for(let z=0;z<500;z+=22)add(g,cyl(.3,2.2,26,10),ray,(rnd()-.5)*18,10,z,0,0,.5)});
/* flashbacks */
const two=(g,fn)=>{const a=drv(),b=pas();g.add(a,b);fn(a,b);g.userData.p=[a,b]};
const roofBuild=g=>{put(g,'set-rooftop');for(let z=16;z<140;z+=19)for(const x of[-44,-22,0,22,44])put(g,'bld-'+(1+(rnd()*6|0)),x+rnd()*4,-24-rnd()*10,z+rnd()*5,.9+rnd()*.3,Math.PI);two(g,(a,b)=>{stand(a,-.55,1.1);stand(b,.55,1.1)})};
const roof=world(0x141a45,g=>{roofBuild(g);add(g,sph(2.4),glow(0xfff1c9,1),-14,24,70)},false);
const hard=world(0x1a2030,g=>{put(g,'set-rooftop');for(let z=16;z<140;z+=19)for(const x of[-44,-22,0,22,44])put(g,'bld-'+(1+(rnd()*6|0)),x+rnd()*4,-24-rnd()*10,z+rnd()*5,.9+rnd()*.3,Math.PI);two(g,(a,b)=>{seat(a,-.55,.55,0);seat(b,.55,.55,0)});for(const x of[-.55,.55])add(g,box(.6,.5,.5,.06),M(0x333040),x,.22,-.05);
 g.userData.f=[];const r=new T.MeshBasicMaterial({color:0x9fc4ff,transparent:true,opacity:.45});for(let i=0;i<500;i++)g.userData.f.push(add(g,box(.008,.22,.008),r,(rnd()-.5)*10,rnd()*5,(rnd()-.5)*8))},false);
const studio=world(0x140c14,g=>{add(g,box(12,.2,10),M(0x2b1d22),0,-.12,0);add(g,box(12,5,.2),M(0x3a2540),0,2.5,-2);put(g,'set-desk');for(const x of[-.75,.75])add(g,box(.5,.5,.45,.08),M(0x222230),x,.26,.75);two(g,(a,b)=>{seat(a,-.75,.62,.7,Math.PI);seat(b,.75,.62,.7,Math.PI)})},false);
const party=world(0x2a0b33,g=>{put(g,'set-stage');two(g,(a,b)=>{stand(a,-.65,0);stand(b,.65,0)});
 g.userData.f=[];for(let i=0;i<220;i++)g.userData.f.push(add(g,box(.09,.008,.05),i%3?gold:M(0x39d98a),(rnd()-.5)*8,rnd()*5,(rnd()-.5)*4))},false);
/* ---- smoke, 3D type ---- */
const smokeM=new T.MeshBasicMaterial({color:0xf1eef5,transparent:true,opacity:.22,depthWrite:false});
const smoke=[...Array(110)].map(()=>add(S,sph(1),smokeM));
const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new T.Color(0x14205a)},mid:{value:new T.Color(0x8a4f9e)},low:{value:new T.Color(0xffa066)}},
 vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 top,mid,low;varying vec3 p;void main(){float h=clamp(normalize(p).y,0.,1.);vec3 c=h<.18?mix(low,mid,h/.18):mix(mid,top,clamp((h-.18)/.5,0.,1.));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'});
const sky=new T.Mesh(new T.SphereGeometry(600,32,16),skyMat);S.add(sky);
const skyScene=new T.Scene();skyScene.add(new T.Mesh(new T.SphereGeometry(100,32,16),skyMat));const duskEnv=new T.PMREMGenerator(R).fromScene(skyScene,.02).texture,roomEnv=S.environment;
const comp=new EffectComposer(R),bokeh=new BokehPass(S,C,{focus:4,aperture:.0016,maxblur:.008});comp.addPass(new RenderPass(S,C));comp.addPass(bokeh);comp.addPass(new OutputPass());
const bar=n=>n*BAR;const fill=new T.DirectionalLight(0xf4f4ff,1.2);S.add(fill,fill.target);
const SC=[[0,city],[bar(4),city],[bar(5),hard],[bar(6),roof],[bar(7),bridge],[bar(11),studio],[bar(12),bridge],[bar(14),forest],[bar(18),party],[bar(19),city],[bar(22),bridge],[DUR+1,null]];

const V=(x,y,z)=>new T.Vector3(x,y,z),ease=u=>u*u*(3-2*u);
let env=[];window.setEnv=e=>env=e;
window.draw=(t)=>{
 let i=0;while(t>=SC[i+1][0])i++;const w=SC[i][1],flash=w===roof||w===studio||w===party||w===hard;
 for(const x of[city,bridge,forest,roof,studio,party,hard])x.visible=x===w;S.background=w.userData.sky;S.fog=new T.Fog(w.userData.sky,flash?30:w===city?70:45,flash?110:w===city?380:260);sky.visible=w===city||w===roof;sky.position.copy(C.position);
 const dusk=sky.visible;S.environment=dusk?duskEnv:roomEnv;S.environmentIntensity=dusk?1.1:.45;
 const talk=Math.max(0,Math.min(1,(env[Math.floor(t*24)]||0)*1.3-.25));
 const lt=t-SC[i][0],z=(t*19)%360+(w===forest?0:10);car.visible=!flash;hemi.intensity=flash?3.4:1.6;sun.position.z=flash?-6:6;
 const drifting=w===bridge,dr=drifting?Math.sin(t/BAR*Math.PI*1):0;
 car.position.set(dr*.7,0,z);car.rotation.y=dr*.36+(w===forest?Math.sin(t*.9)*.08:0);if(w===forest)car.position.x=Math.sin(t*.9)*.6;
 shell.rotation.z=-dr*.045;shell.position.y=Math.pow(1-(t/B)%1,3)*.025;
 wheels.forEach(q=>q.rotation.x=t*26);wheels[0].rotation.y=wheels[1].rotation.y=-dr*.5;
 car.updateMatrixWorld(true);traffic.visible=!flash;moveTraffic(t,z);pose(A,t,'drive',.8,talk*(Math.floor(t/BAR)%4===3?.8:0));pose(P,t,'vibe',1,talk);
 smoke.forEach((s,k)=>{s.visible=drifting&&Math.abs(dr)>.3;if(!s.visible)return;const age=((t*1.4+k/110)%1),side=k%2?1:-1,back=V(side*1.05,.3,-1.6).applyEuler(car.rotation).add(car.position);
  s.position.set(back.x-dr*age*3+Math.sin(k*9)*age,.2+age*1.6+Math.sin(k*5)*.2,back.z-age*9);s.scale.setScalar((.12+age*.9)*Math.min(1,Math.abs(dr)*1.3))});
 /* camera */
 sun.position.set(car.position.x+6,12,car.position.z+4);sun.target.position.copy(car.position);if(flash){sun.position.set(3,8,6);sun.target.position.set(0,0,0)}
 if(flash){const u=lt/BAR;const[a,b]=w.userData.p;
  pose(a,t,w===party?'cheer':w===studio?'work':w===hard?'sad':'stand',w===hard?.15:.8,0);pose(b,t,w===party?'cheer':w===studio?'work':w===hard?'sad':'stand',w===hard?.15:.9,w===party?talk:0);
  if(w===roof){C.position.set(2.2-u*1.6,2.1,-2.9+u*.5);C.lookAt(0,1.5,3)}
  else if(w===hard){w.userData.f.forEach((m,k)=>m.position.y=((k*.37-t*7)%5+5)%5);C.position.set(-1.6+u*.9,1.4,3.1-u*.5);C.lookAt(0,1,0)}
  else if(w===studio){C.position.set(-2.4+u*1.5,2.2,3.2);C.lookAt(0,1.05,0)}
  else{w.userData.f.forEach((m,k)=>{m.position.y=((k*.37-t*1.6)%5+5)%5;m.rotation.set(t*3+k,t*2,k)});C.position.set(Math.sin(u*1.4-.7)*4,1.7,Math.cos(u*1.4-.7)*4);C.lookAt(0,1.2,0)}
  C.fov=45}
 else{const bi=Math.floor(t/BAR),shot=[0,1,2,3,1,4,2,5][bi%8],u=ease((t%BAR)/BAR),p=car.position;let pos,look=V(0,1.3,-.1),fov=40;
  if(shot===0){pos=V(-2.9,1.65,2.6-u*2.2);look=V(0,1.25,-.1);fov=42}
  else if(shot===1){pos=V(.8-u*1.6,1.75,3.6-u*.7);fov=34}
  else if(shot===2){pos=V(-1.25+u*.5,1.65,1.9-u*.2);look=V(-.38,1.38,-.2);fov=38}
  else if(shot===3){pos=V(2.3-u*.4,1.6,1.9-u*.5);look=V(.3,1.3,-.2);fov=40}
  else if(shot===4){pos=V(-2.2+u*4.4,2.7,-5.4);look=V(0,1.1,3);fov=45}
  else{const a=-.9+u*1.8;pos=V(Math.sin(a)*3,1.9,Math.cos(a)*4.6);fov=38}
  C.position.set(Math.max(-3.2,Math.min(3.2,p.x*.5+pos.x)),pos.y,p.z+pos.z);look.add(V(p.x,0,p.z));C.lookAt(look);
  C.fov=fov-Math.pow(1-(t/B)%1,4)*(t%BAR<B?3:.6)}
 C.updateProjectionMatrix();
 if(!flash&&w===city&&t<bar(2)){const k=ease(t/bar(2)),p=car.position;C.position.set(3-k*2,13-k*11,p.z+22-k*18);C.lookAt(p.x,5-k*4,p.z+6-k*6);C.fov=50;C.updateProjectionMatrix()}
 if(t>DUR-BAR*2){const p=car.position,k=ease((t-(DUR-BAR*2))/(BAR*2));C.position.set(p.x*.4+k*4,2.2+k*11,p.z-7-k*14);C.lookAt(p.x*.6,1+k*1.5,p.z+8+k*8);C.fov=48+k*8;C.updateProjectionMatrix()}
 sky.position.copy(C.position);
 fill.position.copy(C.position).add(V3(0,.6,0));fill.target.position.copy(flash?V3(0,1,0):car.position.clone().add(V3(0,1,0)));bokeh.uniforms.focus.value=flash?C.position.distanceTo(V3(0,1.2,0)):C.position.distanceTo(car.position.clone().add(V3(0,1.3,0)));sky.visible&&sky.position.copy(C.position);comp.render();
 out.filter=flash?'sepia(.55) saturate(1.25) contrast(1.08)':'saturate(1.12) contrast(1.05)';out.drawImage(R.domElement,0,0);out.filter='none';
 const v=out.createRadialGradient(640,360,300,640,360,760);v.addColorStop(0,'#0000');v.addColorStop(1,flash?'#000c':'#0007');out.fillStyle=v;out.fillRect(0,0,1280,720);
 out.fillStyle='#000';out.fillRect(0,0,1280,46);out.fillRect(0,674,1280,46);
 let near=9;for(let k=1;k<SC.length-1;k++){if(SC[k][1]!==SC[k-1][1])near=Math.min(near,Math.abs(t-SC[k][0]))}
 const fl=Math.max(0,1-near/.16);if(fl>0){out.fillStyle=`rgba(255,245,230,${fl})`;out.fillRect(0,0,1280,720)}
 const fade=Math.min(1,t/.8,(DUR-t)/1);if(fade<1){out.fillStyle=`rgba(0,0,0,${1-Math.max(0,fade)})`;out.fillRect(0,0,1280,720)}
 return document.getElementById('o').toDataURL('image/jpeg',.9)};
window.ready=true;
