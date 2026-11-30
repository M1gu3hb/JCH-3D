window.__viewerReady=false;window.__viewerError=null;
window.__showViewerError=function(message){window.__viewerError=String(message);document.getElementById('loading').hidden=false;document.getElementById('loadLabel').textContent=message;document.getElementById('retry').hidden=false;document.getElementById('retry').onclick=()=>location.reload()};
(function(){
'use strict';
const $=id=>document.getElementById(id), T=window.THREE;
// Número que recibe las solicitudes de edición de los clientes (único lugar donde se define).
const WHATSAPP_EDICION='525523118153';
const VENUE_NAMES={encanto:'Salón Encanto',espejos:'Salón de los Espejos'};
const VIEW_LABELS={general:'Vista general',top:'Planta',front:'Frente',side:'Lateral',interior:'Interior',detail:'Detalle'};
const MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
let pois=[],tablePois=[],currentPoi=null,glbExtras=null,modelFrame=null,detailName='';let backdrops=[];
const stage=$('stage'), loading=$('loading');
const coarse=matchMedia('(pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
let renderer,scene,camera,root,ground,grid,key,fillLight,rim,hemi,ambient;
let glbBytes,modelBox,modelSize,meshes=[],stats={},textures=[],materials=[],clipPlane;
let reflectionTarget,reflectionDirty=false,studioEnv=null;const ENV_LEVEL=.42;
// Acabado con entorno y degradado: Salón de los Espejos. Salón Encanto conserva su iluminación original.
const rich=()=>presentation.venue==='espejos';let ready=false,framePending=false,lastFrame=0,animation=null,toastTimer=0,currentView='general';
let activeLight='studio',initialLight='studio',walk=false,yaw=0,pitch=0,walkEye=new T.Vector3(),held=new Set(),pointers=new Map(),gesture=null,lastTap=null;
const orbit={target:new T.Vector3(),theta:.65,phi:.98,radius:45};
let tourTimer=0,touring=false,tourStep=0;
let defaultRadius=45,dragged=false,contextLost=false,shadowReady=false;
const raycaster=new T.Raycaster(),pointer=new T.Vector2();
const yieldFrame=()=>new Promise(resolve=>{const timer=setTimeout(resolve,40);requestAnimationFrame(()=>{clearTimeout(timer);resolve()})});
function progress(n,message){$('progress').style.width=n+'%';$('loadLabel').textContent=message;}
function toast(message,ms=3500){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,ms);}
function requestRender(){if(!framePending&&!contextLost){framePending=true;requestAnimationFrame(render);}}
function updateCamera(){
 if(walk){camera.position.copy(walkEye);const dir=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));camera.lookAt(walkEye.clone().add(dir));}
 else if(touring&&tourPose){camera.position.copy(tourPose.pos);camera.lookAt(tourPose.look);}
 else{const p=orbitPosition(orbit);if(W&&regime==='interior'){camera.position.copy(containOrbit(p));orbitEff=camera.position.distanceTo(orbit.target)}else{camera.position.copy(p);orbitEff=orbit.radius}camera.lookAt(orbit.target);}
 $('bearing').style.transform='rotate('+((walk?yaw:orbit.theta)*180/Math.PI)+'deg)';
 camera.updateMatrixWorld();
 // El paisaje detrás de los ventanales sólo se ve desde dentro; en vistas aéreas quedaría como un cartel suelto.
 if(backdrops.length&&modelBox){const inside=camera.position.y<modelBox.max.y+.6&&LOOKS[activeLight]?.scape!==null;for(const m of backdrops)m.visible=inside}
}
// ---- Salón interior (JCHVenues.walk/tour/inside): cámara contenida, caminar como en un juego y recorrido por dentro ----
// Dos regímenes de la cámara libre: 'interior' (plafones visibles, la cámara no sale del salón) y 'aerial' (sin cubierta, alejar con tope).
let chained=false,W=null,VL=null,aerialCap=400,eyeH=1.62,insideStops=[],regime=null,orbitEff=0,aerialFit=0,aerialMax=400,zoomLock=0,walkFov=65,running=false,feetY=0,blockers=[],fading=0,tourRun=null,tourPose=null,lastInside=null,containKey='',containOut=null;
const sticks={move:{x:0,y:0,id:null},look:{x:0,y:0,id:null}},stickActive=()=>!!(sticks.move.x||sticks.move.y||sticks.look.x||sticks.look.y);
const toModel=v=>modelFrame.worldToLocal(v.clone());
function insideW(v){try{const p=toModel(v);return !!JCHVenues.inside(VL,p.x,p.y,p.z)}catch{return true}}
function venueData(){
 W=null;insideStops=[];blockers=[];const l=VL=layoutForViews(),V=window.JCHVenues;if(!l||!V||typeof V.walk!=='function'||typeof V.inside!=='function'||!modelFrame)return;
 try{const w=V.walk(l);if(w&&typeof w.height==='function'&&typeof w.blocked==='function'&&w.start&&vec3(w.start.position)&&vec3(w.start.look))W=w}catch(e){console.warn('Caminar no disponible',e)}if(!W)return;eyeH=Number.isFinite(W.eye)?W.eye:1.62;
 try{insideStops=((typeof V.tour==='function'&&V.tour(l))||[]).filter(s=>s&&vec3(s.position)&&vec3(s.look)).map(s=>({pos:modelPoint(s.position),look:modelPoint(s.look),label:typeof s.label==='string'?s.label:'',pause:Number.isFinite(s.pause)?T.MathUtils.clamp(s.pause,0,8):1.2}))}catch{insideStops=[]}
 const surf=(x,z,p)=>{try{return V.surface?.(l,x,z,p||0)||0}catch{return 0}},box=(o,w,d,a,y,round)=>{const r=T.MathUtils.degToRad(a||0);blockers.push({x:o.x,z:o.z,c:Math.cos(r),s:Math.sin(r),hw:w/2,hd:d/2,y,round})};
 // Mesa: círculo (redonda) o rectángulo girado que incluye las sillas (~0.55 m); objetos con su huella de JCHProps.
 for(const t of l.tables||[])if(t&&Number.isFinite(t.x)&&Number.isFinite(t.z)){const w=(Number.isFinite(t.w)?t.w:1.2)+1.1,d=(Number.isFinite(t.d)?t.d:t.w||1.2)+1.1;box(t,w,d,t.angle,surf(t.x,t.z,t.piso),t.shape!=='rectangle')}
 for(const p of l.props||[])if(p&&Number.isFinite(p.x)&&Number.isFinite(p.z)){let f=null;try{f=window.JCHProps?.footprint?.(p)}catch{}if(f&&!f.flat&&f.w>.05&&f.d>.05)box(p,f.w,f.d,p.angle,surf(p.x,p.z,p.piso),false)}
}
// Punto libre para un caminante de radio r con pies en y (coordenadas del modelo).
function walkFree(x,z,y,r=.28){try{if(W.blocked(x,z,y,r))return false}catch{}for(const b of blockers){if(Math.abs(b.y-y)>1.1)continue;const dx=x-b.x,dz=z-b.z;if(b.round){if(Math.hypot(dx,dz)<b.hw+r)return false}else{const lx=dx*b.c-dz*b.s,lz=dx*b.s+dz*b.c;if(Math.abs(lx)<b.hw+r&&Math.abs(lz)<b.hd+r)return false}}return true}
function pathInside(a,b,step=.4){const n=Math.min(40,Math.ceil(a.distanceTo(b)/step)),v=new T.Vector3();for(let i=1;i<n;i++)if(!insideW(v.lerpVectors(a,b,i/n)))return false;return insideW(b)}
// Último punto interior en el rayo a→b: muestreo grueso y búsqueda binaria; margen de 0.25 m.
function lastInsideOn(a,b,margin=.25){const len=a.distanceTo(b);if(len<1e-4)return a.clone();const step=Math.max(.5,len/24),v=new T.Vector3();let lo=0,hi=-1;for(let s=step;;s+=step){const t=Math.min(1,s/len);if(!insideW(v.lerpVectors(a,b,t))){hi=t;break}lo=t;if(t===1)break}if(hi<0)return b.clone();for(let i=0;i<8;i++){const m=(lo+hi)/2;if(insideW(v.lerpVectors(a,b,m)))lo=m;else hi=m}return v.lerpVectors(a,b,Math.max(0,lo-margin/len)).clone()}
function containOrbit(desired){
 const key=orbit.target.toArray().concat(desired.toArray()).map(n=>n.toFixed(4)).join();if(key===containKey&&containOut)return containOut.clone();
 // Objetivo fuera (p. ej. sobre el piso de un punto de interés): si la cámara queda dentro se respeta; si no, el objetivo se acerca al interior.
 if(!insideW(orbit.target)){if(insideW(desired))return desired;if(lastInside)orbit.target.copy(lastInsideOn(lastInside,orbit.target,.1))}
 const p=lastInsideOn(orbit.target,desired);containKey=orbit.target.toArray().concat(desired.toArray()).map(n=>n.toFixed(4)).join();containOut=p.clone();if(insideW(p))lastInside=p.clone();return p;
}
// Sólo se toca la cubierta si cambia: setRoof recaptura los reflejos (6 caras del salón completo) y no debe repetirse al final de cada vuelo.
function setRegime(r){regime=r;if(W&&r&&$('roof').checked!==(r==='interior'))setRoof(r==='interior');}
function poseFrom(position,target,r,fov){const off=position.clone().sub(target),radius=Math.max(.3,off.length());return {target:target.clone(),theta:Math.atan2(off.x,off.z),phi:Math.acos(T.MathUtils.clamp(off.y/radius,-1,1)),radius,regime:r,fov}}
function orbitPosition(o){const s=Math.sin(o.phi);return new T.Vector3(o.target.x+o.radius*s*Math.sin(o.theta),o.target.y+o.radius*Math.cos(o.phi),o.target.z+o.radius*s*Math.cos(o.theta))}
function applyPose(p){orbit.target.copy(p.target);Object.assign(orbit,{theta:p.theta,phi:p.phi,radius:p.radius});setRegime(p.regime);if(p.fov){camera.fov=p.fov;camera.near=.05;camera.updateProjectionMatrix()}containKey='';updateCamera();requestRender()}
// Vista libre de inicio: dentro, del lado de la entrada, girando alrededor del centro de la pista y las mesas a ~10 m y ~2.8 m de altura.
function homePose(){
 const l=VL,V=window.JCHVenues,ts=(l.tables||[]).filter(t=>t&&Number.isFinite(t.x)&&Number.isFinite(t.z)&&!t.piso),s=W.start.position;let cx=Number.isFinite(l.floorX)?l.floorX:NaN,cz=Number.isFinite(l.floorZ)?l.floorZ:NaN;
 if(ts.length){const mx=ts.reduce((a,t)=>a+t.x,0)/ts.length,mz=ts.reduce((a,t)=>a+t.z,0)/ts.length;cx=Number.isFinite(cx)?(cx+mx)/2:mx;cz=Number.isFinite(cz)?(cz+mz)/2:mz}if(!Number.isFinite(cx)){cx=W.start.look[0];cz=W.start.look[2]}
 let base=0;try{base=V.surface?.(l,cx,cz)||0}catch{}const target=[cx,base+1.5,cz];let dx=s[0]-cx,dz=s[2]-cz;const L=Math.hypot(dx,dz)||1;dx/=L;dz/=L;let cam=null;
 // Se prueban posiciones alrededor del lado de la entrada (ángulo, distancia, altura) y gana la que tiene despejado el primer plano:
 // sin mesas ni columnas en los primeros metros dentro del campo de visión (en vertical el campo horizontal es estrecho).
 const portrait=camera.aspect<.9,fov=portrait?66:56,hf=Math.atan(Math.tan(T.MathUtils.degToRad(fov/2))*Math.max(.4,camera.aspect))*.85,a0=Math.atan2(dz,dx);let best=-1e9;
 for(let da=-1.05;da<=1.051;da+=.15)for(let R=Math.min(15,L+3);R>=5;R-=1)for(const hgt of [3.7,3.2,2.7]){
  const a=a0+da,c=[cx+Math.cos(a)*R,base+hgt,cz+Math.sin(a)*R];let ok=false;try{ok=V.inside(l,c[0],c[1],c[2])&&V.inside(l,c[0],c[1]+.3,c[2])}catch{ok=true}if(!ok)continue;
  const fwd=Math.atan2(cz-c[2],cx-c[0]);let clear=0,near=true;for(const side of [0,-hf,hf])for(const d of [.4,1.1,1.8,2.6,3.4,4.3]){const px=c[0]+Math.cos(fwd+side)*d,pz=c[2]+Math.sin(fwd+side)*d,free=walkFree(px,pz,base,d<1.5?.75:.5);if(free)clear++;else if(d<2.7)near=false}
  const score=(near?100:0)+clear*2+R*2.5-Math.abs(da)*6+hgt;if(score>best){best=score;cam=c}}
 cam??=[s[0],s[1]+.6,s[2]];const pose=poseFrom(modelPoint(cam),modelPoint(target),'interior',fov);return pose;
}
// Encuadre de la vista aérea [distancia, tope de alejamiento] como fracción de la distancia que encierra todo el modelo.
const aerialZoom=view=>W?[1,1.3]:view==='aerial'||view==='general'?[generalZoom(),.95]:[1,1.05];
// Franja libre de la pantalla, entre el encabezado y la barra inferior: fracción del alto y desplazamiento (px) de su centro.
function freeBand(){const H=Math.max(1,stage.clientHeight),tb=document.querySelector('.topbar'),dw=document.querySelector('.dock-wrap'),top=Math.min(H*.25,(tb?tb.getBoundingClientRect().bottom:0)+6),bot=Math.max(H*.6,(dw&&dw.offsetParent!==null?dw.getBoundingClientRect().top:H)-6);return {scale:Math.min(1,(bot-top)/H),shift:H/2-(top+bot)/2,H}}
// Encuadre aéreo y de planta: prueba girar 90° para que el lado largo del salón siga el de la pantalla y ajusta a la franja libre, sin cubierta.
let lastAerial=null,framePts=null;
// Muestra de vértices del salón (sin cubierta ni paisaje) para encuadrar con la caja proyectada real: todos los de triángulos grandes (pisos, terrazas) y uno de cada tres de los demás.
function samplePts(){if(framePts)return framePts;const out=[],o=root.position;for(const m of meshes){if(/^(backdrop|roof)$/.test(m.userData.category))continue;const a=m.geometry.attributes.position.array;for(let i=0,t=0;i+8<a.length;i+=9,t++){const big=Math.max(Math.abs(a[i]-a[i+3]),Math.abs(a[i+2]-a[i+5]),Math.abs(a[i]-a[i+6]),Math.abs(a[i+2]-a[i+8]),Math.abs(a[i+1]-a[i+4]))>1.2;if(big)for(let k=0;k<9;k+=3)out.push(a[i+k]+o.x,a[i+k+1]+o.y,a[i+k+2]+o.z);else if(t%3===0)out.push(a[i]+o.x,a[i+1]+o.y,a[i+2]+o.z)}}return framePts=new Float32Array(out)}
// Distancia y objetivo para que la caja proyectada ocupe la franja libre (centrada); converge en pocas pasadas.
function frameIn(theta,phi,base,band,hs){
 const P=samplePts(),dir=new T.Vector3(Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta)),right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize(),tanV=Math.tan(T.MathUtils.degToRad(camera.fov/2)),tanH=tanV*camera.aspect;
 const target=base.clone(),yHi=1-2*band.top/band.H,yLo=1-2*band.bot/band.H,bc=(yHi+yLo)/2,bh=(yHi-yLo)/2;let D=fitDistance(theta,phi,target,1,1,true);
 for(let it=0;it<8;it++){const cx=target.x+dir.x*D,cy=target.y+dir.y*D,cz=target.z+dir.z*D;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(let i=0;i<P.length;i+=3){const rx=P[i]-cx,ry=P[i+1]-cy,rz=P[i+2]-cz,z=-(rx*dir.x+ry*dir.y+rz*dir.z);if(z<.1)continue;const x=(rx*right.x+ry*right.y+rz*right.z)/(z*tanH),y=(rx*up.x+ry*up.y+rz*up.z)/(z*tanV);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const s=Math.max((x1-x0)/2/hs,(y1-y0)/2/bh);target.addScaledVector(right,(x0+x1)/2*D*tanH).addScaledVector(up,((y0+y1)/2-bc)*D*tanV);D*=s;if(Math.abs(s-1)<.01&&it>1)break}
 return {target,D};
}
function aerialPose(theta,phi,view){
 camera.fov=45;camera.updateProjectionMatrix();lastAerial={theta,phi,view};const base=new T.Vector3(0,modelSize.y*.34,0),[k,cap]=aerialZoom(view);
 if(!W){const fit=fitDistance(theta,phi,base),radius=fit*k;aerialFit=radius;aerialMax=fit*cap;return {target:base,theta,phi,radius,regime:'aerial',fov:45,view}}
 // Planta: se gira 90° si así el lado largo del salón sigue al de la pantalla. Aérea: conserva el ángulo pedido.
 const H=Math.max(1,stage.clientHeight),tb=document.querySelector('.topbar'),dw=document.querySelector('.dock-wrap'),band={H,top:Math.min(H*.25,(tb?tb.getBoundingClientRect().bottom:0)+8),bot:Math.max(H*.6,(dw&&dw.offsetParent!==null?dw.getBoundingClientRect().top:H)-8)},hs=camera.aspect<.9?.96:.86;
 let pick=null;for(const th of view==='top'?[theta,theta+Math.PI/2]:[theta]){const f=frameIn(th,phi,base,band,hs);if(!pick||f.D<pick.D*.97)pick={...f,th}}
 const radius=pick.D*k;aerialFit=radius;aerialMax=pick.D*cap;return {target:pick.target,theta:pick.th,phi,radius,regime:'aerial',fov:45,view}}
// Transición: por dentro si el tramo recto es interior; si no, fundido corto. Hacia la vista aérea, vuelo con la cubierta ya oculta.
function flyTo(pose,duration=1100){
 animation=null;const from=camera.position.clone(),dest=pose.regime==='interior'?lastInsideOn(pose.target,orbitPosition(pose)):orbitPosition(pose);
 if(!reduced&&regime==='interior'&&pose.regime==='interior'&&insideW(from)&&pathInside(from,dest)){animation={line:true,from,fromT:orbit.target.clone(),to:dest,toT:pose.target.clone(),fromFov:camera.fov,pose,start:performance.now(),duration};requestRender();return}
 if(!reduced&&pose.regime==='aerial'&&regime!==null){setRegime('aerial');if(pose.fov){camera.fov=pose.fov;camera.updateProjectionMatrix()}tween({target:pose.target,theta:pose.theta,phi:pose.phi,radius:pose.radius},duration);return}
 fade(()=>applyPose(pose));
}
function fade(apply){const f=$('fade'),id=++fading;f.style.background=document.body.style.background||'#f4f2ed';f.classList.add('on');animation=null;requestRender();setTimeout(()=>{if(id!==fading)return;apply();updateCamera();renderer.render(scene,camera);requestRender();requestAnimationFrame(()=>{f.classList.remove('on');setTimeout(()=>{if(id===fading)fading=0;requestRender()},230)})},210)}
function hintOnce(key,message){try{if(localStorage.getItem('jch-hint-'+key))return;localStorage.setItem('jch-hint-'+key,'1')}catch{}toast(message,6500)}
function goHome(){currentView='general';setPoi(null);markView('general');flyTo(homePose());}
function goAerial(theta){zoomLock=performance.now()+800;currentView='aerial';setPoi(null);markView(null);const [,phi]=generalAngles();flyTo(aerialPose(theta??orbit.theta,phi,'aerial'),900);toast('Vista aérea · Toca «Libre» para volver adentro');}
function markView(name){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name))}
// Zoom de la cámara libre: dentro, alejar contra un muro pasa a la vista aérea; en la aérea hay un tope; acercar al máximo en ella regresa adentro.
function zoomOrbit(mult){
 if(!W){orbit.radius=T.MathUtils.clamp(orbit.radius*mult,.35,400);return}
 if(regime==='interior'){const before=orbitEff||orbit.radius;orbit.radius=Math.max(.35,Math.min(orbit.radius,before)*mult);containKey='';updateCamera();if(mult>1&&orbitEff-before<.03&&performance.now()>zoomLock&&!walk&&!touring)goAerial();return}
 orbit.radius=T.MathUtils.clamp(orbit.radius*mult,.35,aerialMax);if(mult<1&&currentView==='aerial'&&orbit.radius<aerialFit*.42&&performance.now()>zoomLock){zoomLock=performance.now()+800;goHome()}
}
function walkUI(on){walk=on;held.clear();for(const s of Object.values(sticks)){s.x=s.y=0;s.id=null}document.querySelectorAll('.joy i').forEach(k=>k.style.transform='');document.body.classList.toggle('walk-mode',on);document.body.classList.toggle('fps-mode',on&&!!W);$('walkControls').hidden=!on;$('fps').hidden=!(on&&W);}
function placeWalker(pos,look){walkEye.copy(modelPoint(pos));feetY=pos[1]-eyeH;try{const h=W.height(pos[0],pos[2],feetY);if(Number.isFinite(h))feetY=h}catch{}walkEye.y=modelPoint([pos[0],feetY+eyeH,pos[2]]).y;const d=modelPoint(look).sub(walkEye);yaw=Math.atan2(d.x,-d.z);pitch=T.MathUtils.clamp(Math.atan2(d.y,Math.hypot(d.x,d.z)),-1.2,1.2);}
function enterWalk(){
 setPoi(null);markView('interior');currentView='interior';walkUI(true);walkFov=65;running=false;syncRun();
 fade(()=>{setRegime('interior');camera.fov=walkFov;camera.near=.025;camera.updateProjectionMatrix();placeWalker(W.start.position,W.start.look);});
 hintOnce('walk',coarse?'Joystick izquierdo: caminar · Derecho o arrastrar: mirar · Pellizca para acercar':'W A S D o flechas: caminar · Arrastra para mirar · Mayús: correr · Rueda: acercar');
}
function syncRun(){$('run').setAttribute('aria-pressed',String(running));}
// Deja al usuario en modo libre desde donde está, mirando hacia lo mismo.
function freeFromCamera(){
 const pos=camera.position.clone(),dir=camera.getWorldDirection(new T.Vector3());let d=.6;for(let k=1;k<=8;k++){if(!insideW(pos.clone().addScaledVector(dir,k*.5)))break;d=Math.max(.6,k*.5-.3)}
 const target=pos.clone().addScaledVector(dir,d),pose=poseFrom(pos,target,'interior',camera.fov);pose.phi=T.MathUtils.clamp(pose.phi,.05,2.2);applyPose(pose);lastInside=pos.clone();currentView='general';markView('general');
}
function exitWalk(){walkUI(false);freeFromCamera();camera.near=.05;camera.updateProjectionMatrix();requestRender();}
function walkStep(dt){
 let f=-sticks.move.y,s=sticks.move.x;if(held.has('forward')||held.has('w')||held.has('arrowup'))f+=1;if(held.has('back')||held.has('s')||held.has('arrowdown'))f-=1;if(held.has('left')||held.has('a')||held.has('arrowleft'))s-=1;if(held.has('right')||held.has('d')||held.has('arrowright'))s+=1;
 const mag=Math.min(1,Math.hypot(f,s));let p=toModel(walkEye);
 if(mag>.02){const k=mag/Math.hypot(f,s),dist=(running||held.has('shift')?3.6:1.5)*mag*dt,steps=Math.ceil(dist/.12);
  for(let i=0;i<steps;i++){const d=new T.Vector3((Math.sin(yaw)*f+Math.cos(yaw)*s)*k,0,(-Math.cos(yaw)*f+Math.sin(yaw)*s)*k).multiplyScalar(dist/steps),q=toModel(walkEye.clone().add(d)),stuck=!walkFree(p.x,p.z,feetY);let nx=p.x,nz=p.z;
   if(stuck||walkFree(q.x,q.z,feetY)){nx=q.x;nz=q.z}else if(walkFree(q.x,p.z,feetY))nx=q.x;else if(walkFree(p.x,q.z,feetY))nz=q.z;else break;
   let h=feetY;try{const g=W.height(nx,nz,feetY);if(Number.isFinite(g))h=g}catch{}if(h-feetY>.5&&!stuck)break;feetY=h;const w=modelPoint([nx,p.y,nz]);walkEye.x=w.x;walkEye.z=w.z;p=toModel(walkEye);}}
 const lx=sticks.look.x,ly=sticks.look.y,scale=walkFov/65;if(lx||ly){yaw+=lx*Math.abs(lx)*dt*2.2*scale;pitch=T.MathUtils.clamp(pitch-ly*Math.abs(ly)*dt*1.5*scale,-1.2,1.2)}
 const eyeY=modelPoint([p.x,feetY+eyeH,p.z]).y;walkEye.y+=(eyeY-walkEye.y)*Math.min(1,dt*10);if(Math.abs(eyeY-walkEye.y)<.003)walkEye.y=eyeY;
 if(Math.abs(camera.fov-walkFov)>.01){camera.fov+=(walkFov-camera.fov)*Math.min(1,dt*12);if(Math.abs(camera.fov-walkFov)<.05)camera.fov=walkFov;camera.updateProjectionMatrix()}
 return mag>.02||!!(lx||ly)||Math.abs(eyeY-walkEye.y)>.003||camera.fov!==walkFov;
}
function setWalkFov(f){walkFov=T.MathUtils.clamp(f,35,75);requestRender()}
// ---- Recorrido por dentro: spline centrípeta por las paradas; tramo recto si una muestra sale del salón ----
function buildInsideTour(){
 const pts=insideStops.map(s=>s.pos),n=pts.length,curve=new T.CatmullRomCurve3(pts,false,'centripetal'),segs=[];
 for(let i=0;i<n-1;i++){const a=pts[i],b=pts[i+1],N=Math.max(6,Math.ceil(a.distanceTo(b)/.25));let samples=[];for(let k=0;k<=N;k++)samples.push(k===0?a.clone():k===N?b.clone():curve.getPoint((i+k/N)/(n-1)));
  if(samples.some((v,k)=>k>0&&k<N&&!insideW(v)))samples=samples.map((_,k)=>a.clone().lerp(b,k/N));const cum=[0];for(let k=1;k<=N;k++)cum.push(cum[k-1]+samples[k].distanceTo(samples[k-1]));segs.push({samples,cum,len:cum[N]||.001})}
 return {segs,seg:0,s:0,v:0,wait:true};
}
// Para pruebas: valida toda la trayectoria del recorrido (muestras cada ~0.25 m) contra inside().
window.__viewerTourCheck=()=>{if(!W||insideStops.length<2)return null;const run=buildInsideTour();let samples=0,outside=0;for(const g of run.segs)for(const v of g.samples){samples++;if(!insideW(v))outside++}return {stops:insideStops.length,samples,outside,length:run.segs.reduce((a,g)=>a+g.len,0)}};
function tourAt(run){const g=run.segs[run.seg],c=g.cum;let k=1;while(k<c.length-1&&c[k]<run.s)k++;const t=T.MathUtils.clamp((run.s-c[k-1])/Math.max(1e-6,c[k]-c[k-1]),0,1),pos=g.samples[k-1].clone().lerp(g.samples[k],t),u=T.MathUtils.clamp(run.s/g.len,0,1),e=u*u*(3-2*u),look=insideStops[run.seg].look.clone().lerp(insideStops[run.seg+1].look,e);return {pos,look}}
function tourShow(i){const s=insideStops[i];tourStep=i;if(s.label){const match=pois.find(p=>p.label===s.label);setPoi({id:match?match.id:'tour-'+i,label:s.label,kind:'tour'})}}
function tourArrive(i){const run=tourRun;run.wait=true;tourShow(i);tourPose={pos:insideStops[i].pos.clone(),look:insideStops[i].look.clone()};requestRender();
 tourTimer=setTimeout(()=>{if(!touring||tourRun!==run)return;if(i>=insideStops.length-1){fade(()=>{run.seg=0;run.s=0;run.v=0;tourArrive(0)});return}run.seg=i;run.s=0;run.v=0;run.wait=false;lastFrame=performance.now();requestRender()},Math.max(300,insideStops[i].pause*1000));}
function tourAdvance(dt){const run=tourRun;if(!run||run.wait)return;const g=run.segs[run.seg],rest=g.len-run.s,acc=.9,top=Math.min(1.8,Math.sqrt(2*acc*Math.max(rest,0))+.06);run.v=run.v<top?Math.min(top,run.v+acc*dt):top;run.s=Math.min(g.len,run.s+run.v*dt);tourPose=tourAt(run);if(g.len-run.s<.004){tourArrive(run.seg+1)}}
// Orden de la interfaz en un salón interior: Libre · Caminar · Recorrido, y después las vistas aéreas.
function setupInside(){
 document.body.classList.add('inside-venue');Object.assign(VIEW_LABELS,{general:'Dentro del salón',interior:'Caminando por el salón',aerial:'Vista aérea',tour:'Recorrido'});
 const g=document.querySelector('[data-view=general]'),wb=document.querySelector('[data-view=interior]'),tour=$('tour');g.lastChild.textContent='Libre';wb.lastChild.textContent='Caminar';wb.querySelector('svg').innerHTML='<circle cx="13" cy="4.5" r="1.8"/><path d="m8 21 3-6.5 3 2.5v4m-6-9 3-3.5 3 1.5 1.5 3H18m-7 3-1-4"/>';
 g.title='Moverte libremente dentro del salón';wb.title='Caminar como en un juego';tour.title='Recorrido guiado por dentro';g.after(wb);tour.classList.remove('text-btn');tour.classList.add('view-btn','tour-btn');wb.after(tour);
 // Ambiente e Ir a… pasan a la barra de modos; Vista limpia, a la columna del zoom. Frente y Lateral quedan ocultas: los lugares del salón las sustituyen.
 const dock=document.querySelector('.dock');for(const id of ['look','goto']){const b=$(id);b.classList.remove('text-btn');b.classList.add('view-btn');dock.append(b)}$('clean').classList.add('icon-btn');$('clean').title='Vista limpia (H)';$('clean').setAttribute('aria-label','Vista limpia');document.querySelector('.zoom-tools').append($('clean'));buildPlaces();
 const [th,ph]=generalAngles();camera.fov=45;camera.updateProjectionMatrix();aerialCap=aerialMax=fitDistance(th,ph,new T.Vector3(0,modelSize.y*.34,0))*.95;
 applyPose(homePose());lastInside=camera.position.clone();currentView='general';markView('general');
}
function startInsideTour(){
 const run=tourRun;const resume=run&&run.paused&&run.at&&camera.position.distanceTo(run.at)<.02&&!walk;stopTour();if(walk)walkUI(false);animation=null;$('auto').checked=false;syncSpin();
 touring=true;$('tour').setAttribute('aria-pressed','true');$('tour').querySelector('span').textContent='Pausar';markView(null);currentView='tour';setRegime('interior');camera.fov=60;camera.near=.05;camera.updateProjectionMatrix();
 if(resume){tourRun=run;run.paused=false;tourPose=run.pose;if(run.wait)tourArrive(run.seg+(run.s>0?1:0));else{tourShow(run.seg);lastFrame=performance.now();requestRender()}}
 else{tourRun=buildInsideTour();fade(()=>tourArrive(0))}
 hintOnce('tour','Recorrido por el salón · Toca la vista para tomar el control');
}
function render(now){
 framePending=false;if(!ready||contextLost)return;
 // Caminar y el recorrido usan el tiempo real (hasta 0.25 s) para no ir en cámara lenta en equipos lentos; el primer cuadro tras una pausa cuenta como uno normal.
 const raw=chained?(now-lastFrame)/1000||.016:.016,dt=Math.min(raw,.05),walkDt=Math.min(raw,.25);lastFrame=now;
 if(animation&&animation.line){const a=animation,t=Math.min(1,(now-a.start)/a.duration),e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,pos=a.from.clone().lerp(a.to,e),tg=a.fromT.clone().lerp(a.toT,e),p=poseFrom(pos,tg,'interior');Object.assign(orbit,{theta:p.theta,phi:p.phi,radius:p.radius});orbit.target.copy(tg);if(a.pose.fov){camera.fov=a.fromFov+(a.pose.fov-a.fromFov)*e;camera.updateProjectionMatrix()}if(t===1){animation=null;applyPose(a.pose)}}
 else if(animation){const t=Math.min(1,(now-animation.start)/animation.duration),e=1-Math.pow(1-t,3);orbit.target.lerpVectors(animation.from.target,animation.to.target,e);orbit.theta=animation.from.theta+(animation.to.theta-animation.from.theta)*e;orbit.phi=animation.from.phi+(animation.to.phi-animation.from.phi)*e;orbit.radius=animation.from.radius+(animation.to.radius-animation.from.radius)*e;if(t===1)animation=null;}
 if($('auto').checked&&!walk&&pointers.size===0&&!animation)orbit.theta+=dt*(currentPoi&&currentPoi.kind!=='view'?.11:.16);
 let moving=false;if(walk&&W)moving=walkStep(walkDt);else if(walk&&held.size)moveWalk(dt);
 if(touring&&tourRun)tourAdvance(walkDt);
 const lightsMoving=motionOn();if(lightsMoving)animateRig(now/1000);
 updateCamera();syncPlaces();if(reflectionDirty){reflectionDirty=false;captureReflections()}renderer.render(scene,camera);
 window.__viewerStats={...stats,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,view:currentView,walk,mode:walk?'walk':touring?'tour':'free',regime,inside:W?insideW(camera.position):null,insideVenue:!!W,maxRadius:W&&regime==='aerial'?aerialMax:null,fov:camera.fov,roof:$('roof').checked,wall:$('wall').checked,clipped:$('cut').checked,cutHeight:clipPlane.constant,camera:camera.position.toArray(),target:orbit.target.toArray(),radius:orbitEff||orbit.radius,light:activeLight,lightName:LOOKS[activeLight].name,motion:lightsMoving,accents:rigLights?rigLights.filter(l=>l.intensity>0).length:0,place:placeKey,exposure:renderer.toneMappingExposure,tour:touring,tourStep,tourLabel:touring&&insideStops[tourStep]?insideStops[tourStep].label:null,tourWaiting:!!(tourRun&&tourRun.wait),animating:!!animation||!!fading,poi:currentPoi?currentPoi.id:null,spinning:$('auto').checked,rendered:true};
 chained=!!(animation||($('auto').checked&&!walk)||(walk&&held.size)||moving||lightsMoving||(touring&&tourRun&&!tourRun.wait&&!fading));if(chained)requestRender();
}
function setQuality(){const mode=$('quality').value;const ratio=mode==='low'?1:mode==='high'?Math.min(2.25,Math.max(1.5,devicePixelRatio||1)):Math.min(devicePixelRatio||1,coarse?1.5:2);renderer.setPixelRatio(ratio);renderer.setSize(stage.clientWidth,stage.clientHeight,false);requestRender();}
function resize(){if(!renderer)return;camera.aspect=stage.clientWidth/Math.max(1,stage.clientHeight);camera.updateProjectionMatrix();setQuality();if(W){if(ready&&lastAerial&&['aerial','top','front','side'].includes(currentView)&&!walk&&!touring&&!fading&&pointers.size===0){const p=aerialPose(lastAerial.theta,lastAerial.phi,currentView);orbit.target.copy(p.target);Object.assign(orbit,{theta:p.theta,phi:p.phi,radius:p.radius});defaultRadius=p.radius;animation=null}containKey='';requestRender();return}if(ready&&['general','top','front','side'].includes(currentView)&&!walk&&pointers.size===0){defaultRadius=fitDistance(orbit.theta,orbit.phi,orbit.target)*(currentView==='general'?generalZoom():1);orbit.radius=defaultRadius;animation=null;}requestRender();}
function fitDistance(theta,phi,target,vScale=1,hScale=1,noRoof=false){
 const dir=new T.Vector3(Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta));
 const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize();
 const tanV=Math.tan(T.MathUtils.degToRad(camera.fov*.5))*vScale,tanH=Math.tan(T.MathUtils.degToRad(camera.fov*.5))*camera.aspect*hScale;let d=0;
 const tx=root.position.x-target.x,ty=root.position.y-target.y,tz=root.position.z-target.z;
 for(const mesh of meshes){if(mesh.userData.category==='backdrop'||(noRoof&&mesh.userData.category==='roof'))continue;const a=mesh.geometry.attributes.position.array;for(let i=0;i<a.length;i+=3){const x=a[i]+tx,y=a[i+1]+ty,z=a[i+2]+tz;const depth=x*dir.x+y*dir.y+z*dir.z,h=Math.abs(x*right.x+y*right.y+z*right.z)/tanH,v=Math.abs(x*up.x+y*up.y+z*up.z)/tanV;d=Math.max(d,depth+Math.max(h,v));}}
 return d*(coarse?1.04:1.08)+.5;
}
// Ángulo de la vista general: el del punto "Vista general" del salón si lo define; en vertical se mira a lo largo.
function generalAngles(){const g=pois.find(p=>p.id==='p-general');if(!g)return [.65,.98];const off=g.position.clone().sub(g.target),r=off.length()||1;return [Math.atan2(off.x,off.z),T.MathUtils.clamp(Math.acos(off.y/r),.55,1.05)]}
const generalZoom=()=>pois.some(p=>p.id==='p-general')?.76:1;
function stopTour(){clearTimeout(tourTimer);tourTimer=0;const wasInside=touring&&!!tourRun;touring=false;if(wasInside){if(fading){fading=0;$('fade').classList.remove('on')}if(tourPose){camera.position.copy(tourPose.pos);camera.lookAt(tourPose.look);camera.updateMatrixWorld();tourRun.pose=tourPose;tourRun.paused=true;tourPose=null;freeFromCamera();tourRun.at=camera.position.clone()}else tourRun=null;if(currentPoi&&currentPoi.kind==='tour')setPoi(null);}$('tour').setAttribute('aria-pressed','false');$('tour').querySelector('span').textContent='Recorrido';requestRender()}
function cancelMotion(){stopTour();animation=null;$('auto').checked=false;syncSpin();}
function tween(to,duration){const from={target:orbit.target.clone(),theta:orbit.theta,phi:orbit.phi,radius:orbit.radius};while(to.theta-from.theta>Math.PI)to.theta-=Math.PI*2;while(to.theta-from.theta<-Math.PI)to.theta+=Math.PI*2;if(reduced){orbit.target.copy(to.target);Object.assign(orbit,{theta:to.theta,phi:to.phi,radius:to.radius});}else animation={from,to,start:performance.now(),duration:duration||(touring?1800:480)};requestRender();}
function syncSpin(){const on=$('auto').checked&&!walk;$('poiSpin').setAttribute('aria-pressed',String(on));$('poiSpin').querySelector('span').textContent=on?'Detener giro':'Girar';}
function setPoi(p){currentPoi=p||null;$('poiBar').hidden=!currentPoi;document.body.classList.toggle('at-poi',!!currentPoi);if(currentPoi)$('poiName').textContent=currentPoi.label;document.querySelectorAll('[data-poi]').forEach(b=>b.setAttribute('aria-current',String(!!currentPoi&&b.dataset.poi===currentPoi.id)));syncSpin();}
function selectView(name,fromTour=false){
 if(!ready)return;if(!fromTour)cancelMotion();else{animation=null;$('auto').checked=false;}currentView=name;setPoi(null);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 if(W){if(name==='interior'){enterWalk();return}if(walk){walkUI(false);camera.near=.05;camera.updateProjectionMatrix()}if(name==='general'){flyTo(homePose());hintOnce('free','Estás dentro del salón · Arrastra para girar y acerca o aleja; al alejarte más lo ves desde arriba');return}const a={top:[0,.01],front:[0,1.42],side:[Math.PI/2,1.4]}[name]||generalAngles();flyTo(aerialPose(a[0],a[1],name));return}
 walk=name==='interior';held.clear();document.body.classList.toggle('walk-mode',walk);$('walkControls').hidden=!walk;camera.fov=walk?65:45;camera.near=walk?.025:.08;camera.updateProjectionMatrix();
 if(walk){setRoof(presentation.venue==='espejos');const start=pois.find(p=>p.id==='p-entrada');if(start){walkEye.copy(start.position);const d=start.target.clone().sub(start.position);yaw=Math.atan2(d.x,-d.z);pitch=-.04;const g=walkGround();if(g!==null)walkEye.y=g+walkLift}else{if(presentation.venue==='espejos')walkEye.set(modelSize.x*.18,2.15,modelSize.z/2-1.9);else walkEye.set(1.5,1.98,10);yaw=-.035;pitch=-.025}requestRender();toast('Arrastra para mirar. Usa las flechas para recorrer el salón.');}
 else{const target=new T.Vector3(0,modelSize.y*.34,0),angles={general:generalAngles(),top:[0,.01],front:[0,1.42],side:[Math.PI/2,1.4]};const [theta,phi]=angles[name]||angles.general;if(name==='top'||rich())setRoof(false);const radius=fitDistance(theta,phi,target)*(name==='general'?generalZoom():1);defaultRadius=radius;tween({target,theta,phi,radius});}
}
function tourStops(){const places=pois.filter(p=>p.kind==='poi');return places.length?['general',...places]:['general','front','side','top']}
function startTour(){if(!ready)return;if(reduced){toast('Activa las animaciones en tu dispositivo para reproducir el recorrido. Puedes explorar con Ir a… y los lugares y vistas de abajo.');return}if(W&&insideStops.length>1){startInsideTour();return}stopTour();touring=true;tourStep=0;$('tour').setAttribute('aria-pressed','true');$('tour').querySelector('span').textContent='Pausar';const stops=tourStops();function next(){if(!touring)return;const stop=stops[tourStep%stops.length];if(typeof stop==='string')selectView(stop,true);else goTo(stop,true);$('auto').checked=typeof stop!=='string'||tourStep%stops.length===0;syncSpin();tourStep++;tourTimer=setTimeout(next,typeof stop==='string'?6000:5200);requestRender()}next();toast('Recorrido automático · Toca Pausar o mueve la vista para detenerlo')}
// ---- Puntos de interés ("Ir a…") ----
function vec3(a){return Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)}
function modelPoint(a){return modelFrame.localToWorld(new T.Vector3(a[0],a[1],a[2]))}
function layoutForViews(){if(presentation.layout)return presentation.layout;const l=glbExtras&&glbExtras.layout;if(!l||!Array.isArray(l.tables))return null;try{return window.JCHModel?JCHModel.validate({...l,venue:l.venue||presentation.venue}):l}catch{return null}}
function buildPois(){
 const layout=layoutForViews();let list=[];
 try{if(layout&&window.JCHVenues&&typeof JCHVenues.views==='function')list=(JCHVenues.views(layout)||[]).filter(v=>v&&typeof v.label==='string'&&vec3(v.target)&&vec3(v.position)).map((v,i)=>({id:'p-'+String(v.id??i),label:v.label,icon:typeof v.icon==='string'?v.icon:'',kind:'poi',target:modelPoint(v.target),position:modelPoint(v.position)}))}catch(e){console.warn('Puntos de interés no disponibles',e);list=[]}
 pois=list.length?list:Object.entries(VIEW_LABELS).filter(([k])=>k!=='detail').map(([view,label])=>({id:'v-'+view,label,kind:'view',view}));
 tablePois=[];const tables=layout&&Array.isArray(layout.tables)?layout.tables.filter(t=>t&&Number.isFinite(t.x)&&Number.isFinite(t.z)):[];
 if(tables.length){let cx=0,cz=0;try{const m=window.JCHVenues&&JCHVenues.metrics(layout);if(m){cx=m.W/2;cz=m.D/2}}catch{}if(!cx&&!cz){cx=tables.reduce((a,t)=>a+t.x,0)/tables.length;cz=tables.reduce((a,t)=>a+t.z,0)/tables.length}
  tables.forEach((t,i)=>{let base=0;try{base=window.JCHVenues?.surface?(JCHVenues.surface(layout,t.x,t.z)||0):0}catch{}let dx=cx-t.x,dz=cz-t.z,len=Math.hypot(dx,dz);if(len<.5){dx=0;dz=1;len=1}const top=base+(Number.isFinite(t.tableHeight)?t.tableHeight:.77);tablePois.push({id:'t-'+t.id,label:'Mesa '+(i+1)+(t.label?' · '+String(t.label).slice(0,30):''),kind:'table',target:modelPoint([t.x,top,t.z]),position:modelPoint([t.x+dx/len*3.2,base+1.6,t.z+dz/len*3.2])})})}
 renderPoiLists();
}
const ICONS={entrada:'M4 21V4h11v17M15 4l5 2v15M11 13h1',mesa:'M4 10h16M7 10v9m10-9v9M9 6h6',pista:'M4 4h16v16H4zM4 12h16M12 4v16',escenario:'M3 18h18M5 18V9h14v9M9 9V6h6v3',dulces:'M6 12h12l-1 8H7l-1-8Zm2-3a4 4 0 0 1 8 0',fotos:'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6',juegos:'M6 9h12a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6Zm2 1v4m-2-2h4m6 0h.01',bar:'M6 4h12l-6 8-6-8Zm6 8v8m-4 0h8',mezanine:'M4 20h16M4 20V8l8-4 8 4v12M8 20v-6h8v6',general:'m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8',principal:'m12 4 2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8Z',planta:'M4 4h16v16H4zM10 4v16M10 13h10',drag:'M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.4-1.8L9 15',zoom:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8M8 10.5h5M10.5 8v5',pin:'M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',light:'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z'};
function poiIcon(p){const key=(p.icon||p.view||p.label||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();const match=Object.keys(ICONS).find(k=>key.includes(k))||(p.kind==='table'?'mesa':/top|planta/.test(key)?'pista':'general');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICONS[match]);svg.append(path);return svg}
function renderPoiLists(){
 const make=(p,cls)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.dataset.poi=p.id;b.setAttribute('aria-current','false');if(cls==='poi-btn')b.append(poiIcon(p));const s=document.createElement('span');s.textContent=p.label;b.append(s);b.onclick=()=>{goTo(p);openGoto(false)};return b};
 $('poiList').replaceChildren(...pois.map(p=>make(p,'poi-btn')));$('tableList').replaceChildren(...tablePois.map(p=>make(p,'table-btn')));$('tablesBlock').hidden=!tablePois.length;
}
// ---- Lugares del salón (barra deslizable en salones interiores) ----
const PLACES=[['p-entrada','Entrada','entrada'],['p-pista','Pista','pista'],['p-escenario','Escenario y DJ','escenario'],['p-principal','Mesa principal','principal'],['p-mesas','Mesas','mesa'],['p-dulces','Mesa de dulces','dulces'],['p-fotos','Cabina de fotos','fotos'],['p-juegos','Juegos','juegos'],['p-bar','Bar','bar'],['p-mezanine','Mezanine','mezanine'],['aerial','Aérea','general'],['top','Planta','planta']];
let placeKey=null,placeLabels=[];const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
function svgIcon(d){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);return svg}
function buildPlaces(){
 const strip=$('places'),items=PLACES.filter(([id])=>id==='aerial'||id==='top'||pois.some(p=>p.id===id));placeLabels=items.filter(([id])=>id.startsWith('p-')).map(([id])=>[id,norm(pois.find(p=>p.id===id).label)]);
 strip.replaceChildren(...items.map(([id,label,icon])=>{const b=document.createElement('button');b.type='button';b.className='place';b.dataset.place=id;const p=pois.find(q=>q.id===id);b.title=p?p.label:id==='top'?'Planta del salón, vista desde arriba':'Vista aérea sin cubierta';b.append(svgIcon(ICONS[icon]||ICONS.general));const s=document.createElement('span');s.textContent=label;b.append(s);b.onclick=()=>goPlace(id);return b}));
 strip.hidden=!items.length;strip.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&strip.scrollWidth>strip.clientWidth+2){strip.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});
}
function goPlace(id){dismissCoach();openLook(false);openGoto(false);if(id==='top'){selectView('top');return}if(id==='aerial'){cancelMotion();if(walk){walkUI(false);camera.near=.05;camera.updateProjectionMatrix()}goAerial(generalAngles()[0]);return}const p=pois.find(q=>q.id===id);if(p)goTo(p)}
// Resalta el lugar actual (también las paradas del recorrido con nombre parecido) y lo centra en la barra.
function syncPlaces(){
 let k=null;if(currentPoi){k=currentPoi.id;if(!PLACES.some(p=>p[0]===k)){const n=norm(currentPoi.label);k=(placeLabels.find(([,l])=>l===n)||placeLabels.find(([,l])=>l.includes(n)||n.includes(l.split(' ')[0]))||[null])[0]}}else if(currentView==='aerial'||currentView==='top')k=currentView;
 if(k===placeKey)return;placeKey=k;const strip=$('places');strip.querySelectorAll('.place').forEach(b=>{const on=b.dataset.place===k;if(on)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');if(on&&strip.scrollWidth>strip.clientWidth+2)strip.scrollTo({left:b.offsetLeft-(strip.clientWidth-b.offsetWidth)/2,behavior:reduced?'auto':'smooth'})});
}
// ---- Ambiente a la mano: botón con muestra de color y panel con todos los ambientes ----
const lookSwatch=k=>{const s=LOOKS[k].sw;return 'linear-gradient(135deg,'+s[0]+' 0%,'+s[0]+' 35%,'+s[1]+' 100%)'};
function buildLooks(){
 const btn=(k,cls,attr)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.dataset[attr]=k;b.onclick=()=>{setLights(k);if(attr==='look')toastLook()};return b};
 $('looks').replaceChildren(...LOOK_ORDER.map(k=>{const b=btn(k,'look','look'),i=document.createElement('i'),s=document.createElement('span');i.style.background=lookSwatch(k);s.textContent=LOOKS[k].name;b.setAttribute('aria-pressed','false');b.append(i,s);return b}));
 $('presets').replaceChildren(...LOOK_ORDER.map(k=>{const b=btn(k,'preset','light');b.textContent=LOOKS[k].name;return b}));
}
function toastLook(){if(LOOKS[activeLight].move&&!$('motion').checked&&!reduced)hintOnce('motion','Activa «Luces en movimiento» para ver las luces bailar');}
function syncLook(){const L=LOOKS[activeLight];if(!L||!$('look'))return;$('lookSwatch').style.background=lookSwatch(activeLight);$('lookName').textContent=L.name;$('look').title='Ambiente de luz: '+L.name;$('motionRow').hidden=!L.move;}
function openLook(show,focus=false){$('lookPanel').hidden=!show;$('look').setAttribute('aria-expanded',String(show));if(show){openGoto(false);$('panel').hidden=true;$('settings').setAttribute('aria-expanded','false');dismissCoach();if(focus)($('looks').querySelector('[aria-pressed=true]')||$('looks').firstChild)?.focus({preventScroll:true})}}
// ---- Ayuda breve la primera vez ----
function showCoach(){try{if(localStorage.getItem('jch-coach-v1'))return}catch{}const inside=!!W,lines=[[ICONS.drag,inside?'Arrastra para mirar alrededor':'Arrastra para girar el salón'],[ICONS.zoom,coarse?'Pellizca para acercar o alejar':'Rueda o + − para acercar'],[ICONS.pin,inside?'Toca un lugar abajo para ir directo':'«Ir a…» te lleva a cada zona y a tu mesa'],[ICONS.light,'«Ambiente» cambia la luz del salón']];
 $('coachList').replaceChildren(...lines.map(([d,t])=>{const li=document.createElement('li');li.append(svgIcon(d));const s=document.createElement('span');s.textContent=t;li.append(s);return li}));$('coach').hidden=false;requestAnimationFrame(()=>$('coach').classList.add('on'));coachTimer=setTimeout(dismissCoach,16000)}
let coachTimer=0;function dismissCoach(){const c=$('coach');if(!c||c.hidden)return;clearTimeout(coachTimer);try{localStorage.setItem('jch-coach-v1','1');localStorage.setItem('jch-hint-free','1')}catch{}c.classList.remove('on');setTimeout(()=>{c.hidden=true},reduced?0:250)}
function allStops(){return [...pois,...tablePois]}
window.__viewerPois=()=>allStops().map(p=>({id:p.id,label:p.label,kind:p.kind}));
function stepPoi(delta){const list=allStops();if(!list.length)return;const i=currentPoi?list.findIndex(p=>p.id===currentPoi.id):-1;goTo(list[(i+delta+list.length)%list.length])}
function goTo(p,fromTour=false){
 if(!ready||!p)return;
 if(p.kind==='view'){selectView(p.view,fromTour);setPoi(p);return}
 if(!fromTour)cancelMotion();else{animation=null;$('auto').checked=false;}
 if(walk)walkUI(false);
 if(W){currentView='poi';markView(null);flyTo(poseFrom(p.position,p.target,insideW(p.position)?'interior':'aerial',50),fromTour?1800:1100);if(regime==='aerial'||!insideW(p.position)){const r=p.position.distanceTo(p.target);aerialMax=Math.max(aerialCap,r*1.3);aerialFit=0}setPoi(p);if(!fromTour&&!reduced&&$('poiOrbit').checked){$('auto').checked=true;syncSpin();}requestRender();return}
 camera.fov=50;camera.near=.05;camera.updateProjectionMatrix();currentView='poi';if(rich()&&modelBox)setRoof(p.position.y<modelBox.max.y-.3);document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));
 const off=p.position.clone().sub(p.target),radius=Math.max(.5,off.length()),phi=Math.acos(T.MathUtils.clamp(off.y/radius,-1,1)),theta=Math.atan2(off.x,off.z);
 tween({target:p.target.clone(),theta,phi,radius},fromTour?1800:1100);
 setPoi(p);if(!fromTour&&!reduced&&$('poiOrbit').checked){$('auto').checked=true;syncSpin();}
 requestRender();
}
function openGoto(show){$('gotoPanel').hidden=!show;$('goto').setAttribute('aria-expanded',String(show));if(show){$('panel').hidden=true;$('settings').setAttribute('aria-expanded','false');$('lookPanel').hidden=true;$('look').setAttribute('aria-expanded','false');dismissCoach();const first=$('gotoPanel').querySelector('[aria-current=true]')||$('gotoPanel').querySelector('button.poi-btn');first?.focus({preventScroll:true});}}
function currentViewLabel(){if(currentPoi)return currentPoi.label;if(currentView==='detail'&&detailName)return 'Detalle: '+detailName;return VIEW_LABELS[currentView]||'Vista general'}
function formatDate(iso){if(typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(iso))return '';const [y,m,d]=iso.split('-').map(Number);return MONTHS[m-1]?d+' de '+MONTHS[m-1]+' de '+y:''}
function venueName(){return (window.JCHVenues&&JCHVenues.names&&JCHVenues.names[presentation.venue])||VENUE_NAMES[presentation.venue]||'Jardines Club Hípico'}
// ---- Solicitar edición por WhatsApp ----
function editMessage(text,chips,attach){const lines=['Hola, les escribo desde la presentación 3D de mi evento. Me gustaría solicitar un cambio en el montaje.','','Evento: '+presentation.title+(presentation.date?' ('+formatDate(presentation.date)+')':''),'Salón: '+venueName(),'Presentación: '+location.href.split('#')[0]];if(chips.length)lines.push('Tipo de cambio: '+chips.join(', '));if(attach)lines.push('Vista que estoy viendo: '+currentViewLabel());lines.push('','Cambio solicitado:',text);return lines.join('\n')}
function editURL(text,chips,attach){return 'https://wa.me/'+WHATSAPP_EDICION+'?text='+encodeURIComponent(editMessage(text,chips,attach))}
function setupEditRequest(){
 const dialog=$('editDialog'),text=$('editText'),error=$('editError');
 const chips=()=>[...dialog.querySelectorAll('.chip[aria-pressed=true]')].map(b=>b.dataset.chip);
 const close=()=>{if(dialog.open)dialog.close()};
 $('requestEdit').onclick=()=>{openGoto(false);$('panel').hidden=true;$('settings').setAttribute('aria-expanded','false');error.textContent='';$('editViewName').textContent=currentViewLabel();if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');setTimeout(()=>text.focus(),30)};
 dialog.querySelectorAll('.chip').forEach(b=>b.onclick=()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true')));
 $('editClose').onclick=close;$('editCancel').onclick=close;const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};let downOutside=false;dialog.addEventListener('pointerdown',e=>{downOutside=outside(e)});dialog.addEventListener('click',e=>{if(downOutside&&outside(e))close();downOutside=false});
 text.addEventListener('input',()=>{if(text.value.trim().length>=3){error.textContent='';text.removeAttribute('aria-invalid')}});
 $('editForm').addEventListener('submit',e=>{e.preventDefault();const value=text.value.trim();if(value.length<3){error.textContent='Escribe qué te gustaría cambiar para poder enviarlo.';text.setAttribute('aria-invalid','true');text.focus();return}
  const url=editURL(value,chips(),$('editAttach').checked);window.__lastEditRequest=url;const tab=window.open(url,'_blank');if(tab){try{tab.opener=null}catch{}}else location.href=url;close();toast('Abrimos WhatsApp con tu mensaje. Sólo falta enviarlo.')});
}
// Altura del piso bajo la cámara al recorrer salones con desniveles (null si el salón es plano o no hay datos).
let walkLift=1.62;
function walkGround(){const layout=presentation.layout;if(!layout||layout.venue!=='espejos'||!window.JCHVenues||!modelFrame)return null;try{const p=modelFrame.worldToLocal(walkEye.clone()),h=JCHVenues.surface(layout,p.x,p.z);return Number.isFinite(h)?modelFrame.localToWorld(new T.Vector3(p.x,h,p.z)).y:null}catch{return null}}
function zoom(mult){if(!ready)return;if(walk&&W){setWalkFov(walkFov*Math.pow(mult,.8));return}if(walk){walkEye.add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar(mult<1?.7:-.7));const g=walkGround();if(g!==null)walkEye.y=g+walkLift;}else{cancelMotion();zoomOrbit(mult);}requestRender();}
function pan(dx,dy){const worldPerPixel=2*(W?orbitEff||orbit.radius:orbit.radius)*Math.tan(T.MathUtils.degToRad(camera.fov/2))/Math.max(1,stage.clientHeight);const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1),old=orbit.target.clone();orbit.target.addScaledVector(right,-dx*worldPerPixel).addScaledVector(up,dy*worldPerPixel);
 // Salón interior: el objetivo no sale del salón (dentro) ni se aleja del modelo (vista aérea).
 if(W){if(regime==='interior'){if(!insideW(orbit.target))orbit.target.copy(old)}else if(modelBox)orbit.target.clamp(modelBox.min.clone().subScalar(1),modelBox.max.clone().addScalar(1))}}
function setRoof(show){$('roof').checked=show;$('roofQuick').setAttribute('aria-pressed',String(show));$('roofQuick').querySelector('span').textContent=show?'Ocultar cubierta':'Mostrar cubierta';meshes.filter(m=>m.userData.category==='roof').forEach(m=>m.visible=show);if(renderer)renderer.shadowMap.needsUpdate=true;reflectionDirty=true;requestRender();}
function setWall(show){meshes.filter(m=>m.userData.category==='wall').forEach(m=>m.visible=show);renderer.shadowMap.needsUpdate=true;requestRender();}
// ---- Ambientes de luz ----
// Ambiente completo: key/fill/rim [color, intensidad], hemi [cielo, suelo, intensidad], amb, fondo [arriba, abajo], exp (exposición relativa),
// roof (brillo de plafones), scape (tinte del paisaje de ventanales; null lo oculta), keyPos y acc: luces de acento [ancla, color, intensidad, alcance].
// move: admite "Luces en movimiento". Estudio, Luz natural y Cálida conservan su iluminación original; Fiesta, su anillo de color sobre la pista.
const LOOKS={
 gala:{name:'Gala dorada',sw:['#f7d993','#8a5a24'],key:[0xffbd70,1.5],fill:[0xffc27a,.5],rim:[0xffdcae,.45],hemi:[0xffd394,0x4a3420,.62],amb:.05,env:.85,bg:['#3b2c1d','#120d08'],roof:.32,scape:null,acc:[['pista',0xffa53a,40,14],['dulces',0xffc76e,20,8],['dj',0xff8a24,30,11],['main',0xffe3b0,16,9],['mesasA',0xffcf8a,20,13],['mesasB',0xffb85c,20,13]]},
 noche:{name:'Noche azul',sw:['#5fd0ff','#1b2a6b'],key:[0x9fb6ff,.55],fill:[0x5a7dff,.35],rim:[0x40d8ff,.5],hemi:[0x5f7fff,0x0a1030,.38],amb:.04,env:.6,exp:1.05,bg:['#0d1a3a','#03060f'],roof:.06,scape:null,move:true,acc:[['pistaA',0x18c8ff,40,13],['pistaB',0x2f4dff,40,13],['dj',0x5a6bff,34,11],['main',0xdfe9ff,16,9],['mesasA',0xe6efff,18,13],['mesasB',0xbcd4ff,18,13]]},
 rosa:{name:'Rosa',sw:['#ffc6d9','#c66f90'],key:[0xffc4d4,1.2],fill:[0xffa8c4,.5],rim:[0xffd2b8,.45],hemi:[0xffc0d6,0x5a2a3c,.55],amb:.05,env:.8,bg:['#4a2433','#170a10'],roof:.3,scape:0xd9a0b8,acc:[['pista',0xff5fa6,40,14],['dulces',0xffa6c6,20,8],['dj',0xff5fb0,30,11],['main',0xffd2b0,16,9],['mesasA',0xffb39a,20,13],['mesasB',0xff8fb8,20,13]]},
 esmeralda:{name:'Esmeralda',sw:['#5fe0a8','#0f5c3d'],key:[0xffd890,1.1],fill:[0x4fd89a,.3],rim:[0xffd080,.4],hemi:[0xc8f0dc,0x0c2a1c,.45],amb:.04,env:.7,bg:['#0f2e22','#04100b'],roof:.2,scape:null,acc:[['pistaA',0x00c070,40,13],['pistaB',0x2fe0a0,34,13],['dj',0x00a868,34,11],['main',0xffd27a,18,9],['mesasA',0xffdc96,18,13],['mesasB',0x38d098,22,13]]},
 atardecer:{name:'Atardecer',sw:['#ffb35c','#e0567f'],key:[0xff8a3c,2.4],keyPos:[-25,9,8],fill:[0xff6f9a,.55],rim:[0xffb060,.5],hemi:[0xff9a6a,0x5a2050,.55],amb:.05,env:.85,bg:['#ff9a5c','#5a2a4a'],roof:.35,scape:0xffa070,acc:[['pistaA',0xff6a28,28,13],['pistaB',0xff4f86,28,13],['dj',0xff5a3c,26,11],['main',0xffbe80,15,9],['mesasA',0xff9a5c,18,13],['mesasB',0xff7090,18,13]]},
 velas:{name:'Velas',sw:['#ffcf7a','#5a3412'],key:[0xffa050,.25],fill:[0xff9048,.12],rim:[0xffb070,.1],hemi:[0xffb070,0x1c1008,.2],amb:.02,env:.5,exp:1.15,bg:['#1c120b','#060403'],roof:0,scape:null,acc:[['pista',0xff9a40,14,10],['dulces',0xffa850,12,7],['dj',0xff8030,10,9],['main',0xffb060,11,7],['mesasA',0xffa040,16,10],['mesasB',0xff9438,16,10]]},
 neon:{name:'Neón',sw:['#20e3ff','#ff2bd6'],key:[0x7a5cff,.3],fill:[0xff2fc0,.35],rim:[0x18e0ff,.45],hemi:[0x4a2cff,0x080214,.2],amb:.02,env:.55,bg:['#1a0630','#05010c'],roof:0,scape:null,move:true,acc:[['pistaA',0x00e5ff,48,13],['pistaB',0xff1fd0,48,13],['dj',0x7a1fff,40,11],['main',0xff3ca0,16,9],['mesasA',0x00e0ff,28,13],['mesasB',0xa020ff,26,13]]},
 party:{name:'Fiesta',sw:['#ff4fae','#4b5bff'],scape:null,move:true,acc:[['ring0',0xff2f9a,34,17],['ring1',0x3d6bff,34,17],['ring2',0xffa23a,34,17],['ring3',0x9a4dff,34,17]]},
 studio:{name:'Estudio',sw:['#ffffff','#cfd5dc']},day:{name:'Luz natural',sw:['#fff3d6','#a9cdf2']},warm:{name:'Cálida',sw:['#ffd7a0','#c59a68']},
};
const LOOK_ORDER=(window.JCHShare&&JCHShare.lights||[]).map(l=>l[0]).filter(k=>LOOKS[k]).concat(Object.keys(LOOKS)).filter((k,i,a)=>a.indexOf(k)===i);
let rigLights=null,rigAnchors=null,keyHome=null;const RIG_SIZE=6;
// Seis luces de acento fijas, sin sombras: cambiar de ambiente sólo las recoloca (apagada = intensidad 0) y no recompila sombreadores.
function rig(){if(!rigLights){rigLights=[];const g=new T.Group();g.name='Luces de acento';for(let i=0;i<RIG_SIZE;i++){const l=new T.PointLight(0xffffff,0,12,2);l.userData.base=new T.Vector3();rigLights.push(l);g.add(l)}scene.add(g)}return rigLights}
// Puntos de luz del salón (mundo): anillo de Fiesta sobre la pista, pista, DJ, mesa principal y dos zonas de mesas, con alternativas si faltan datos.
function anchors(){
 if(rigAnchors)return rigAnchors;const A={},P=id=>pois.find(p=>p.id===id),l=layoutForViews(),V=window.JCHVenues,low=modelBox.min.y,up=(v,dy)=>v.clone().add(new T.Vector3(0,dy,0));
 const pista=P('p-pista'),c=pista?pista.target:new T.Vector3(0,0,0),r=Math.min(5.5,Math.max(3,Math.min(modelSize.x,modelSize.z)*.16));for(let i=0;i<4;i++){const a=i*Math.PI/2+.6;A['ring'+i]=new T.Vector3(c.x+Math.cos(a)*r,low+3.3,c.z+Math.sin(a)*r)}A.ring=new T.Vector3(c.x,low+3.3,c.z);
 const surf=(x,z,p)=>{try{return V?.surface?.(l,x,z,p||0)||0}catch{return 0}},at=(x,z,dy,p)=>modelPoint([x,surf(x,z,p)+dy,z]),props=(l&&l.props)||[],prop=t=>props.find(p=>p&&p.type===t&&Number.isFinite(p.x)&&Number.isFinite(p.z));
 const tables=(l&&l.tables||[]).filter(t=>t&&Number.isFinite(t.x)&&Number.isFinite(t.z)),main=tables.find(t=>t.principal),rest=tables.filter(t=>!t.principal&&!t.piso).sort((a,b)=>a.z-b.z);
 const mean=list=>[list.reduce((s,t)=>s+t.x,0)/list.length,list.reduce((s,t)=>s+t.z,0)/list.length];let f=Number.isFinite(l?.floorX)&&Number.isFinite(l?.floorZ)?[l.floorX,l.floorZ]:null;
 if(!f&&tables.length&&modelFrame)f=mean(tables);
 if(f){A.pista=at(f[0],f[1],3.1);A.pistaA=at(f[0]-1.8,f[1]-1.4,3);A.pistaB=at(f[0]+1.8,f[1]+1.4,3)}else{A.pista=new T.Vector3(0,low+3.1,0);A.pistaA=new T.Vector3(-2,low+3,-1.5);A.pistaB=new T.Vector3(2,low+3,1.5)}
 const dj=prop('dj-completo');A.dj=dj&&f?at(dj.x+(f[0]-dj.x)*.25,dj.z+(f[1]-dj.z)*.25,2.4,dj.piso):P('p-escenario')?up(P('p-escenario').target,1.6):up(A.pista,.2).add(new T.Vector3(0,0,modelSize.z*.25));
 A.main=main&&f?at(main.x+(f[0]-main.x)*.15,main.z+(f[1]-main.z)*.15,2.2,main.piso):P('p-principal')?up(P('p-principal').target,1.2):up(A.pista,0).add(new T.Vector3(-modelSize.x*.25,0,0));
 if(rest.length>1){const h=Math.ceil(rest.length/2),[ax,az]=mean(rest.slice(0,h)),[bx,bz]=mean(rest.slice(h));A.mesasA=at(ax,az,2.7);A.mesasB=at(bx,bz,2.7)}else{A.mesasA=new T.Vector3(-modelSize.x*.22,low+2.7,modelSize.z*.2);A.mesasB=new T.Vector3(modelSize.x*.22,low+2.7,modelSize.z*.2)}
 const dl=prop('mesa-dulces');A.dulces=dl?at(dl.x,dl.z,2.3,dl.piso):P('p-dulces')?up(P('p-dulces').target,1.4):A.pistaB.clone();A.bar=P('p-bar')?up(P('p-bar').target,1.6):A.pistaA.clone();
 A.center=A.pista.clone();return rigAnchors=A;
}
function applyRig(L,amount=1){const acc=(L&&L.acc)||[];if(!acc.length&&!rigLights)return;const A=anchors();rig().forEach((l,i)=>{const a=acc[i];if(!a){l.intensity=0;return}l.color.setHex(a[1]);l.userData.power=a[2]*(rich()||!L.key?1:1.4)*amount;l.intensity=l.userData.power;l.distance=a[3];l.userData.anchor=a[0];l.userData.base.copy(A[a[0]]||A.pista);l.position.copy(l.userData.base)})}
// Luces en movimiento (ambientes de fiesta): barrido lento alrededor de la pista y pulso suave del resto. Sólo con el interruptor encendido.
const motionOn=()=>!!(ready&&$('motion').checked&&LOOKS[activeLight]?.move&&rigLights&&!document.hidden&&!contextLost);
function animateRig(t){const A=anchors(),c=/^ring/.test(rigLights[0].userData.anchor||'')?A.ring:A.center;rigLights.forEach((l,i)=>{const k=l.userData.anchor||'',b=l.userData.base;if(!l.userData.power)return;if(/^(ring|pista)/.test(k)){const a=t*(i%2?.42:-.36),dx=b.x-c.x,dz=b.z-c.z,s=Math.sin(a),co=Math.cos(a);l.position.set(c.x+dx*co-dz*s,b.y,c.z+dx*s+dz*co);l.intensity=l.userData.power*(.85+.15*Math.sin(t*2.1+i))}else l.intensity=l.userData.power*(.8+.2*Math.sin(t*1.3+i*1.7))})}
function stillRig(){if(!rigLights)return;rigLights.forEach(l=>{l.position.copy(l.userData.base);l.intensity=l.userData.power||0})}
function setLights(preset){
 if(!LOOKS[preset])preset='studio';activeLight=preset;document.querySelectorAll('[data-light]').forEach(b=>b.classList.toggle('active',b.dataset.light===preset));document.querySelectorAll('[data-look]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.look===preset)));syncLook();
 const L=LOOKS[preset];keyHome??=key.position.clone();key.position.copy(L.keyPos?new T.Vector3(...L.keyPos):keyHome);key.target.updateMatrixWorld();
 // Reflejos del entorno: los ambientes oscuros los bajan para que el salón no se vea lavado (los espejos conservan los suyos).
 for(const m of materials)if(!/^Espejo ·/.test(m.name))m.envMapIntensity=ENV_LEVEL*(L.env??1);
 if(L.key){const amount=Number($('fill').value)/100,soft=rich(),m=soft?1:1.8;key.color.setHex(L.key[0]);key.intensity=L.key[1]*(soft?1:1.15);fillLight.color.setHex(L.fill[0]);fillLight.intensity=L.fill[1]*m*amount;rim.color.setHex(L.rim[0]);rim.intensity=L.rim[1]*m*amount;hemi.color.setHex(L.hemi[0]);hemi.groundColor.setHex(L.hemi[1]);hemi.intensity=L.hemi[2]*m*amount;ambient.intensity=(L.amb+(soft?0:.15))*amount;renderer.toneMappingExposure=Number($('exposure').value)/100*(L.exp||1);applyRig(L,amount);
  for(const m of meshes)if(m.userData.category==='roof'&&m.material.emissive){m.material.userData.glow??=m.material.emissiveIntensity;m.material.emissiveIntensity=m.material.userData.glow*L.roof}
  tintScape(L.scape);if(scene.background)setBackground();reflectionDirty=true;requestRender();return}
 tintScape(L.scape);const party=preset==='party',colors=party?[0xc9b8ff,0x6f7dff,0xff8ad0]:preset==='warm'?[0xffd49a,0xffead4,0xf5dfb8]:preset==='day'?[0xfff3dc,0xe2edff,0xffffff]:[0xfffbf1,0xe8efff,0xffffff];
 key.color.setHex(colors[0]);fillLight.color.setHex(colors[1]);rim.color.setHex(colors[2]);hemi.color.setHex(party?0x5a568c:preset==='warm'?0xffecd3:0xf3f7ff);hemi.groundColor.setHex(party?0x1b1728:preset==='warm'?0xbdaa8f:0xa9ada0);
 // Con mapa de entorno la luz ambiente baja: el relleno lo dan los reflejos. "Fiesta" apaga casi todo y enciende las luces de color.
 const amount=Number($('fill').value)/100;const soft=rich();hemi.intensity=(party?.4:soft?.82:1.65)*amount;ambient.intensity=(party?.05:soft?.08:.3)*amount;key.intensity=party?.65:preset==='day'?(soft?3:3.3):(soft?2.45:2.8);fillLight.intensity=(party?.38:soft?.8:1.55)*amount;rim.intensity=(party?.45:soft?.7:1.35)*amount;renderer.toneMappingExposure=Number($('exposure').value)/100;
 applyRig(L);
 // De noche los plafones dejan de brillar por sí mismos.
 for(const m of meshes)if(m.userData.category==='roof'&&m.material.emissive){m.material.userData.glow??=m.material.emissiveIntensity;m.material.emissiveIntensity=m.material.userData.glow*(party?.07:1)}if(scene.background)setBackground();reflectionDirty=true;requestRender();
}
function setClipping(){const enabled=$('cut').checked;clipPlane.constant=Number($('cutHeight').value);renderer.clippingPlanes=enabled?[clipPlane]:[];$('cutControls').hidden=!enabled;$('cutValue').textContent=Number($('cutHeight').value).toFixed(1)+' m';renderer.shadowMap.needsUpdate=true;requestRender();}
function setShadows(){renderer.shadowMap.enabled=$('shadows').checked;key.castShadow=$('shadows').checked;meshes.forEach(m=>{const fondo=m.userData.category==='backdrop',techo=m.userData.category==='roof'&&rich();m.castShadow=$('shadows').checked&&!fondo&&!techo;m.receiveShadow=$('shadows').checked&&!fondo;});ground.visible=$('shadows').checked;renderer.shadowMap.needsUpdate=true;requestRender();}
const backgroundCache=new Map();
function gradientBackground(top,bottom){const k=top+bottom;if(!backgroundCache.has(k)){const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,top);gr.addColorStop(1,bottom);g.fillStyle=gr;g.fillRect(0,0,4,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;backgroundCache.set(k,t)}return backgroundCache.get(k)}
// Paisaje de los ventanales: tinte del ambiente (atardecer, rosa) o color original.
function tintScape(c){for(const m of backdrops){const mat=m.material;if(!mat||!mat.color)continue;mat.userData.base??=mat.color.getHex();mat.color.setHex(typeof c==='number'?c:mat.userData.base)}}
function setBackground(){const own=LOOKS[activeLight]?.bg;if(own){scene.background=gradientBackground(own[0],own[1]);document.body.style.background=own[1];$('hint').style.color='#d1d7cd';requestRender();return}const v=activeLight==='party'?'night':$('background').value,[top,bottom]=v==='night'?['#1a1730','#07060d']:v==='dark'?['#2c3b35','#131b18']:v==='white'?['#ffffff','#ffffff']:['#f8f6f1','#e7e3d9'];if(v!=='night'&&!rich()){scene.background=new T.Color(v==='dark'?0x1e2925:v==='white'?0xffffff:0xf4f2ed);document.body.style.background=v==='dark'?'#1e2925':v==='white'?'#fff':'#f4f2ed'}else{scene.background=v==='white'?new T.Color(0xffffff):gradientBackground(top,bottom);document.body.style.background=bottom}$('hint').style.color=v==='dark'||v==='night'?'#d1d7cd':'';requestRender();}
function moveWalk(dt){if(W){walkStep(dt);return}let x=0,z=0,y=0;if(held.has('forward')||held.has('w')||held.has('arrowup'))z+=1;if(held.has('back')||held.has('s')||held.has('arrowdown'))z-=1;if(held.has('left')||held.has('a')||held.has('arrowleft'))x-=1;if(held.has('right')||held.has('d')||held.has('arrowright'))x+=1;if(held.has('q'))y-=1;if(held.has('e'))y+=1;const speed=(held.has('shift')?5:2.8)*dt,n=Math.hypot(x,z)||1;walkEye.x+=(Math.sin(yaw)*z+Math.cos(yaw)*x)/n*speed;walkEye.z+=(-Math.cos(yaw)*z+Math.sin(yaw)*x)/n*speed;const g=walkGround();if(g===null)walkEye.y=T.MathUtils.clamp(walkEye.y+y*speed,.55,9);else{walkLift=T.MathUtils.clamp(walkLift+y*speed,.6,6);walkEye.y+=(g+walkLift-walkEye.y)*Math.min(1,dt*9)}}
function rebaseGesture(){const pts=[...pointers.values()];gesture=pts.length>=2?{cx:(pts[0].x+pts[1].x)/2,cy:(pts[0].y+pts[1].y)/2,distance:Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y)}:pts.length?{x:pts[0].x,y:pts[0].y}:null;}
function focusAt(x,y){
 if(walk||!ready)return;pointer.set(x/stage.clientWidth*2-1,-y/stage.clientHeight*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(meshes.filter(m=>m.visible),false).find(h=>!$('cut').checked||h.point.y<=Number($('cutHeight').value)+.01);if(!hit)return;
 const item=hit.object.userData.ranges.find(r=>hit.faceIndex>=r.start&&hit.faceIndex<r.end),name=item?item.name:'Detalle del salón';cancelMotion();currentView='detail';detailName=name==='Material'?'':name;setPoi(null);document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));const focus=hit.point.clone();if(W&&regime==='interior'){focus.addScaledVector(raycaster.ray.direction,-.35);if(!insideW(focus))focus.copy(lastInsideOn(camera.position,focus,.1))}tween({target:focus,theta:orbit.theta,phi:Math.min(orbit.phi,1.3),radius:T.MathUtils.clamp((W?orbitEff||orbit.radius:orbit.radius)*.4,2.5,10)});toast(name==='Material'?'Detalle enfocado · R para volver':name+' · R para volver');
}
function setupInteractions(){
 buildLooks();const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('aria-label','Arrastra para girar el modelo 3D. Usa la rueda o dos dedos para acercarte.');
 // Some mobile browsers suppress the next compatibility click after a 3D drag.
 // Activate a stationary touch on release, and discard only its duplicate click.
 // The same applies to elements that appear under the finger (Ir a…, dialogs): the late click is dropped.
 const controlTouches=new Map(),activatedControls=new WeakMap();let lastTouchActivation=null;
 function touchControl(target){const button=target.closest('button');if(button&&!button.dataset.move)return {element:button,area:button};const input=target.closest('input[type="checkbox"]');if(input)return {element:input,area:input.closest('label')||input};const label=target.closest('label'),check=label&&label.querySelector('input[type="checkbox"]');return check?{element:check,area:label}:null;}
 document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;const control=touchControl(e.target);if(control&&!control.element.disabled)controlTouches.set(e.pointerId,{...control,x:e.clientX,y:e.clientY});},true);
 document.addEventListener('pointerup',e=>{const control=controlTouches.get(e.pointerId);controlTouches.delete(e.pointerId);if(!control||Math.hypot(e.clientX-control.x,e.clientY-control.y)>12)return;const r=control.area.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;activatedControls.set(control.element,performance.now());lastTouchActivation={time:performance.now(),x:e.clientX,y:e.clientY};control.element.click();},true);
 document.addEventListener('pointercancel',e=>controlTouches.delete(e.pointerId),true);
 document.addEventListener('click',e=>{const control=touchControl(e.target);const ghost=e.isTrusted&&e.detail>0&&lastTouchActivation&&performance.now()-lastTouchActivation.time<700&&Math.hypot(e.clientX-lastTouchActivation.x,e.clientY-lastTouchActivation.y)<30;if(ghost||(control&&e.isTrusted&&e.detail>0&&performance.now()-(activatedControls.get(control.element)||-10000)<700)){e.preventDefault();e.stopImmediatePropagation();}},true);
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{if(!ready)return;if(e.pointerType==='mouse')e.preventDefault();cancelMotion();if(!pointers.size)dragged=false;else dragged=true;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:e.button,pan:e.button===2||e.button===1||e.shiftKey});rebaseGesture();});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!gesture)return;if(e.pointerType==='mouse')e.preventDefault();const old=pointers.get(e.pointerId);if(Math.hypot(e.clientX-old.x,e.clientY-old.y)>2)dragged=true;pointers.set(e.pointerId,{...old,x:e.clientX,y:e.clientY});const pts=[...pointers.values()];
  if(pts.length>=2){const cx=(pts[0].x+pts[1].x)/2,cy=(pts[0].y+pts[1].y)/2,d=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y);if(!walk){if(d>0&&gesture.distance>0)zoomOrbit(gesture.distance/d);pan(cx-gesture.cx,cy-gesture.cy);}else if(W){if(d>0&&gesture.distance>0)setWalkFov(walkFov*gesture.distance/d);}else{walkEye.add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar((d-gesture.distance)*.018));}gesture={cx,cy,distance:d};}
  else{const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(walk){const k=W?walkFov/65:1;yaw-=dx*.005*k;pitch=T.MathUtils.clamp(pitch-dy*.005*k,W?-1.2:-1.4,W?1.2:1.4);}else if(old.pan||e.shiftKey)pan(dx,dy);else{orbit.theta-=dx*.006;orbit.phi=T.MathUtils.clamp(orbit.phi-dy*.006,.01,W&&regime==='interior'?2.2:1.55);}gesture={x:e.clientX,y:e.clientY};}requestRender();
 });
 function release(e){if(!pointers.has(e.pointerId))return;const single=pointers.size===1;pointers.delete(e.pointerId);rebaseGesture();if(single&&!dragged&&e.type==='pointerup'){const now=performance.now();if(lastTap&&now-lastTap.time<330&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<28){focusAt(e.clientX,e.clientY);lastTap=null;}else lastTap={time:now,x:e.clientX,y:e.clientY};}}
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',e=>{dragged=true;release(e);});canvas.addEventListener('lostpointercapture',release);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(T.MathUtils.clamp(e.deltaY,-160,160)*.0018));},{passive:false});
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
 $('goto').onclick=()=>openGoto($('gotoPanel').hidden);$('closeGoto').onclick=()=>{openGoto(false);$('goto').focus()};$('poiPrev').onclick=()=>stepPoi(-1);$('poiNext').onclick=()=>stepPoi(1);$('poiSpin').onclick=()=>{if(reduced&&!$('auto').checked){toast('El giro está desactivado porque tu dispositivo pide reducir el movimiento.');return}stopTour();animation=null;$('auto').checked=!$('auto').checked;syncSpin();requestRender()};setupEditRequest();
 $('tour').onclick=()=>{if(touring){stopTour();$('auto').checked=false;syncSpin()}else startTour()};
 $('zoomIn').onclick=()=>zoom(.82);$('zoomOut').onclick=()=>zoom(1.22);$('roofQuick').onclick=()=>setRoof(!$('roof').checked);$('roof').onchange=()=>setRoof($('roof').checked);$('wall').onchange=()=>setWall($('wall').checked);
 const panelOpen=show=>{$('panel').hidden=!show;$('settings').setAttribute('aria-expanded',String(show));if(show){openGoto(false);openLook(false);dismissCoach()}};
 $('look').onclick=e=>openLook($('lookPanel').hidden,e.detail===0);$('closeLook').onclick=()=>{openLook(false);$('look').focus()};$('coachOk').onclick=dismissCoach;
 $('motion').checked=!coarse&&!reduced;$('motion').onchange=()=>{if(!$('motion').checked)stillRig();requestRender()};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#coach'))dismissCoach()},true);canvas.addEventListener('wheel',dismissCoach,{passive:true});$('settings').onclick=()=>panelOpen($('panel').hidden);$('closePanel').onclick=()=>panelOpen(false);
 $('exposure').oninput=()=>{$('exposureValue').textContent=$('exposure').value+' %';setLights(activeLight);};$('fill').oninput=()=>{$('fillValue').textContent=$('fill').value+' %';setLights(activeLight);};document.querySelectorAll('[data-light]').forEach(b=>b.onclick=()=>setLights(b.dataset.light));
 $('shadows').onchange=setShadows;$('cut').onchange=setClipping;$('cutHeight').oninput=setClipping;$('auto').onchange=()=>{if(walk&&$('auto').checked){$('auto').checked=false;toast('El giro automático está disponible en las vistas exteriores.');}syncSpin();requestRender();};$('grid').onchange=()=>{grid.visible=$('grid').checked;requestRender();};$('quality').onchange=setQuality;$('background').onchange=setBackground;
 const clean=show=>{document.body.classList.toggle('clean',show);panelOpen(false);openGoto(false);openLook(false);};$('clean').onclick=()=>clean(true);$('restoreUI').onclick=()=>clean(false);
 async function fullscreen(){try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{clean(true);toast('Vista a pantalla completa. Pulsa Mostrar controles para volver.');}}catch(e){clean(true);toast('Vista limpia activada. Puedes seguir explorando.');}}
 $('fullscreen').onclick=fullscreen;
 $('capture').onclick=()=>{panelOpen(false);updateCamera();renderer.render(scene,camera);try{renderer.domElement.toBlob(blob=>{if(blob){saveBlob(blob,JCHShare.filename(presentation.title)+'_Vista_3D.png');toast('Imagen lista para guardar.');}else toast('El navegador no pudo crear la imagen.');},'image/png');}catch(e){toast('No se pudo guardar la imagen: '+e.message);}};
 $('downloadGLB').onclick=()=>saveBlob(new Blob([glbBytes],{type:'model/gltf-binary'}),JCHShare.filename(presentation.title)+'_3D.glb');
 $('reset').onclick=()=>{setRoof(false);$('wall').checked=true;setWall(true);$('cut').checked=false;setClipping();$('grid').checked=false;grid.visible=false;$('exposure').value=100;$('fill').value=100;$('exposureValue').textContent='100 %';$('fillValue').textContent='100 %';$('shadows').checked=!coarse;setShadows();$('background').value='ivory';setBackground();$('quality').value='auto';setQuality();setLights(initialLight);selectView('general');toast('Vista y ajustes restablecidos.');};
 // A short press must move even when a slow device has not drawn its next frame.
 document.querySelectorAll('[data-move]').forEach(b=>{b.addEventListener('pointerdown',e=>{if(!walk)return;if(e.pointerType==='mouse')e.preventDefault();b.setPointerCapture(e.pointerId);held.add(b.dataset.move);moveWalk(.05);requestRender();});const stop=()=>held.delete(b.dataset.move);b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',stop);b.addEventListener('lostpointercapture',stop);});
 // Joysticks virtuales (Caminar en salón interior): el izquierdo camina y el derecho mira; más empuje = más rápido.
 for(const [id,key] of [['joyMove','move'],['joyLook','look']]){const el=$(id),knob=el.querySelector('i'),st=sticks[key];
  const set=e=>{const r=el.getBoundingClientRect(),R=r.width*.34;let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);const len=Math.hypot(dx,dy);if(len>R){dx*=R/len;dy*=R/len}knob.style.transform='translate('+dx+'px,'+dy+'px)';const m=Math.min(1,len/R);st.x=m<.1?0:dx/R;st.y=m<.1?0:dy/R;requestRender()};
  const end=e=>{if(st.id!==e.pointerId)return;st.id=null;st.x=st.y=0;knob.style.transform='';requestRender()};
  el.addEventListener('pointerdown',e=>{if(!walk||!W)return;e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch{}st.id=e.pointerId;set(e)});el.addEventListener('pointermove',e=>{if(st.id===e.pointerId)set(e)});el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',end);}
 $('run').onclick=()=>{running=!running;syncRun();toast(running?'Corriendo':'Caminando',1200);requestRender()};$('walkExit').onclick=()=>{if(walk)exitWalk()};
 window.addEventListener('keydown',e=>{if($('editDialog').open||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();
  // Esc cierra paneles aunque el foco esté en una casilla o un control deslizante; las demás teclas se ignoran al escribir o elegir.
  if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&k!=='escape')return;if(k==='escape'){clean(false);panelOpen(false);openGoto(false);openLook(false);dismissCoach();if(walk&&W)exitWalk();else if(walk)selectView('general');}else if(k==='h')clean(!document.body.classList.contains('clean'));else if(k==='f')fullscreen();else if(k==='r')selectView('general');else if(k==='+'||k==='=')zoom(.82);else if(k==='-')zoom(1.22);else if(walk&&['w','a','s','d','q','e','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();if(!held.has(k)){held.add(k);moveWalk(.05);}requestRender();}});
 window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{held.clear();pointers.clear();gesture=null;});document.addEventListener('visibilitychange',()=>{held.clear();if(document.hidden)stopTour();if(!document.hidden)requestRender();});window.addEventListener('resize',resize);if(window.visualViewport)visualViewport.addEventListener('resize',resize);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;window.__showViewerError('La memoria gráfica del navegador se liberó. Pulsa Volver a intentar para recargar el modelo.');});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function buildScene(){
 renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.localClippingEnabled=true;stage.appendChild(renderer.domElement);
 scene=new T.Scene();scene.background=new T.Color(0xf4f2ed);camera=new T.PerspectiveCamera(45,stage.clientWidth/stage.clientHeight,.08,900);root=new T.Group();root.name='Salón Encanto';scene.add(root);
 ambient=new T.AmbientLight(0xffffff,.3);hemi=new T.HemisphereLight(0xf3f7ff,0xa9ada0,1.65);key=new T.DirectionalLight(0xfffbf1,2.8);key.position.set(-15,30,18);key.target.position.set(0,0,0);fillLight=new T.DirectionalLight(0xe8efff,1.55);fillLight.position.set(18,13,-6);rim=new T.DirectionalLight(0xffffff,1.35);rim.position.set(-6,14,-22);scene.add(ambient,hemi,key,key.target,fillLight,rim);
 key.shadow.mapSize.set(coarse?1024:2048,coarse?1024:2048);Object.assign(key.shadow.camera,{left:-27,right:27,top:27,bottom:-27,near:1,far:80});key.shadow.bias=-.00015;key.shadow.normalBias=.03;key.shadow.radius=3;
 ground=new T.Mesh(new T.PlaneGeometry(160,160),new T.ShadowMaterial({opacity:.16}));ground.rotation.x=-Math.PI/2;ground.position.y=-.012;ground.receiveShadow=true;ground.visible=false;scene.add(ground);
 grid=new T.GridHelper(80,80,0x9c9e91,0xd1d2c8);grid.position.y=-.006;grid.material.transparent=true;grid.material.opacity=.38;grid.visible=false;scene.add(grid);clipPlane=new T.Plane(new T.Vector3(0,-1,0),2.5);
 setQuality();setupInteractions();
}

let presentation={title:'Salón Encanto',date:'',venue:'encanto',settings:{}};
async function fromLayout(){progress(8,'Armando el montaje de tu evento…');await JCHModel.ready(presentation.venue);const venue=JCHModel.createVenue(presentation.layout);try{progress(16,'Colocando mesas y objetos…');await venue.settled?.(15000);glbBytes=new Uint8Array(venue.glb())}finally{venue.dispose()}return null}
async function loadModelSource(){
 // Orden: visor offline (GLB incluido) · #presentationData (enlace corto) · #jch= (enlaces anteriores) · ?salon= · propuesta.
 const embedded=$('modelData'),config=$('presentationData');if(embedded){if(config)presentation=JCHShare.validatePresentation(JSON.parse(config.textContent));applyPresentation();return embedded.textContent.trim()}
 if(config){let raw;try{raw=JSON.parse(config.textContent)}catch{throw Error('La presentación incluida está dañada.')}presentation=JCHShare.validatePresentation(raw);if(!presentation.layout)throw Error('La presentación no incluye la distribución.');applyPresentation();return fromLayout()}
 const hash=location.hash;if(hash.startsWith('#jch=')){
  presentation=await JCHShare.decode(hash.slice(5));applyPresentation();return fromLayout();
 }
 if(new URLSearchParams(location.search).get('salon')==='espejos'){const r=await fetch('/assets/models/espejos-propuesta.json');if(!r.ok)throw Error('No se pudo abrir Espejos');presentation={version:1,venue:'espejos',title:'Salón de los Espejos',date:'',settings:{},layout:JCHModel.validate(await r.json())};await JCHModel.ready('espejos');const venue=JCHModel.createVenue(presentation.layout);try{progress(16,'Colocando mesas y objetos…');await venue.settled?.(15000);glbBytes=new Uint8Array(venue.glb())}finally{venue.dispose()}applyPresentation();return null}
 const response=await fetch('/assets/models/encanto-propuesta.glb.gz');if(!response.ok)throw Error('No se pudo abrir la propuesta del salón');if(typeof DecompressionStream==='undefined')throw Error('Actualiza tu navegador para abrir el modelo');glbBytes=new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());applyPresentation();return null;
}
function applyPresentation(){const venue=venueName(),date=formatDate(presentation.date);document.title=presentation.title+' · '+venue+' · JCH 3D';$('brandTitle').textContent=presentation.title;$('brandSub').textContent=presentation.title===venue?(date||'Jardines Club Hípico · Presentación 3D'):[venue,date].filter(Boolean).join(' · ');$('loadTitle').textContent=presentation.title;$('loadSub').textContent=presentation.title===venue?'Jardines Club Hípico · Presentación 3D':venue+' · Jardines Club Hípico';stage.setAttribute('aria-label','Modelo 3D interactivo: '+presentation.title+', '+venue);const s=presentation.settings||{};activeLight=initialLight=LOOKS[s.light]?s.light:(window.JCHShare?.lightDefault?.(presentation.venue)||'studio');for(const k of ['exposure','fill','background','quality'])if(s[k]!==undefined)$(k).value=s[k];}

async function decodeModel(){
 const data=await loadModelSource();if(data===null)return decodeGLB();const total=data.length;glbBytes=new Uint8Array(Math.floor(total*3/4));let dest=0;
 for(let p=0;p<total;p+=1048576){const decoded=atob(data.slice(p,p+1048576));for(let n=0;n<decoded.length;n++)glbBytes[dest++]=decoded.charCodeAt(n);progress(5+Math.round(p/total*20),'Abriendo el modelo incluido…');if(p%3145728===0)await yieldFrame();}
 glbBytes=glbBytes.subarray(0,dest);$('modelData')?.remove();return decodeGLB();}
async function decodeGLB(){const dest=glbBytes.length;const dv=new DataView(glbBytes.buffer,glbBytes.byteOffset,glbBytes.byteLength);
 if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==dest)throw new Error('El GLB incluido no es válido.');
 let json,bin;for(let offset=12;offset<dest;){const len=dv.getUint32(offset,true),type=dv.getUint32(offset+4,true);offset+=8;if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(glbBytes.subarray(offset,offset+len)).trim());else if(type===0x004e4942)bin=glbBytes.subarray(offset,offset+len);offset+=len;}
 if(!json||!bin)throw new Error('Faltan datos en el modelo.');glbExtras=json.extras||null;if((json.extensionsRequired||[]).length)throw new Error('Esta versión no admite extensiones adicionales del GLB.');
 progress(30,'Preparando las texturas originales…');await loadTextures(json,bin);progress(48,'Construyendo el espacio y sus detalles…');await yieldFrame();
 const componentTypes={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},itemSizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
 const accessorCache=new Map();
 function attr(index){if(accessorCache.has(index))return accessorCache.get(index);const a=json.accessors[index],v=json.bufferViews[a.bufferView],Ctor=componentTypes[a.componentType],size=itemSizes[a.type];if(!Ctor||!size)throw new Error('Formato de geometría no compatible.');const offset=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||size*Ctor.BYTES_PER_ELEMENT;let array;if(stride===size*Ctor.BYTES_PER_ELEMENT&&offset%Ctor.BYTES_PER_ELEMENT===0)array=new Ctor(bin.buffer,offset,a.count*size);else{array=new Ctor(a.count*size);for(let i=0;i<a.count;i++)array.set(new Ctor(bin.buffer.slice(offset+i*stride,offset+i*stride+size*Ctor.BYTES_PER_ELEMENT)),i*size);}const result=new T.BufferAttribute(array,size,!!a.normalized);accessorCache.set(index,result);return result;}
 const materialKeys=new Map();materials=(json.materials||[]).map((m,index)=>{const keyString=JSON.stringify({...m,name:undefined});if(materialKeys.has(keyString))return materialKeys.get(keyString);const p=m.pbrMetallicRoughness||{},c=p.baseColorFactor||[1,1,1,1],mat=new T.MeshStandardMaterial({color:new T.Color().fromArray(c),opacity:c[3],metalness:p.metallicFactor===undefined?1:p.metallicFactor,roughness:p.roughnessFactor===undefined?1:p.roughnessFactor,side:m.doubleSided?T.DoubleSide:T.FrontSide,transparent:m.alphaMode==='BLEND',alphaTest:m.alphaMode==='MASK'?(m.alphaCutoff===undefined?.5:m.alphaCutoff):0,depthWrite:m.alphaMode!=='BLEND'});if(p.baseColorTexture)mat.map=textures[p.baseColorTexture.index];if(p.metallicRoughnessTexture){const tex=textures[p.metallicRoughnessTexture.index].clone();tex.colorSpace=T.NoColorSpace;mat.roughnessMap=tex;mat.metalnessMap=tex;}if(m.emissiveFactor)mat.emissive.fromArray(m.emissiveFactor);if(m.emissiveTexture)mat.emissiveMap=textures[m.emissiveTexture.index];if(m.normalTexture){mat.normalMap=textures[m.normalTexture.index];const scale=m.normalTexture.scale||1;mat.normalScale.set(scale,scale);}mat.envMapIntensity=ENV_LEVEL;mat.name=m.name||'Material';materialKeys.set(keyString,mat);return mat;});
 const buckets=new Map(),tintedCache=new Map();let verts=0,sourceMeshes=0;
 // Las instancias con color propio (flores, vajilla) llegan con COLOR_0: una sola malla por material con colores por vértice.
 function tintedMaterial(mat){if(!tintedCache.has(mat)){const m=mat.clone();m.name=mat.name;m.vertexColors=true;tintedCache.set(mat,m);materials.push(m)}return tintedCache.get(mat)}
 function category(matName){if(/cubierta|techo/i.test(matName))return 'roof';if(/muro de fondo/i.test(matName))return 'wall';return 'main';}
 function node(index,parentMatrix){const n=json.nodes[index],matrix=new T.Matrix4();if(n.matrix)matrix.fromArray(n.matrix);else matrix.compose(new T.Vector3().fromArray(n.translation||[0,0,0]),new T.Quaternion().fromArray(n.rotation||[0,0,0,1]),new T.Vector3().fromArray(n.scale||[1,1,1]));matrix.premultiply(parentMatrix);if(n.mesh!==undefined){for(let p of json.meshes[n.mesh].primitives){if(p.mode!==undefined&&p.mode!==4)throw new Error('La geometría debe estar formada por triángulos.');let g=new T.BufferGeometry();for(let [k,v] of Object.entries(p.attributes)){const name={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color'}[k];if(name)g.setAttribute(name,attr(v));}if(p.indices!==undefined){g.setIndex(attr(p.indices));g=g.toNonIndexed();}if(!g.attributes.normal)g.computeVertexNormals();if(!matrix.equals(new T.Matrix4())){g=g.clone();g.applyMatrix4(matrix);}const mat=materials[p.material]||new T.MeshStandardMaterial({color:0xe8dfce,roughness:.85,side:T.DoubleSide}),matName=(json.materials[p.material]||{}).name||n.name||'Detalle',cat=n.extras?.category||category(matName),tinted=!!g.attributes.color,key=mat.uuid+'|'+cat+'|'+!!g.attributes.uv+'|'+tinted;let bucket=buckets.get(key);if(!bucket){bucket={material:tinted?tintedMaterial(mat):mat,category:cat,parts:[],count:0,ranges:[]};buckets.set(key,bucket);}const count=g.attributes.position.count;bucket.parts.push(g);bucket.ranges.push({start:bucket.count/3,end:(bucket.count+count)/3,name:matName});bucket.count+=count;verts+=count;sourceMeshes++;}}for(let child of n.children||[])node(child,matrix);}
 const mainScene=json.scenes[json.scene||0];for(let ni of mainScene.nodes)node(ni,new T.Matrix4());
 let done=0;for(let bucket of buckets.values()){const g=new T.BufferGeometry(),pos=new Float32Array(bucket.count*3),norm=new Float32Array(bucket.count*3),hasUV=!!bucket.parts[0].attributes.uv,uv=hasUV?new Float32Array(bucket.count*2):null,hasColor=!!bucket.parts[0].attributes.color,col=hasColor?new Float32Array(bucket.count*3):null;let offset=0;for(let part of bucket.parts){const n=part.attributes.position.count;pos.set(part.attributes.position.array,offset*3);norm.set(part.attributes.normal.array,offset*3);if(uv)uv.set(part.attributes.uv.array,offset*2);if(col){const c=part.attributes.color;for(let i=0;i<n;i++){col[(offset+i)*3]=c.getX(i);col[(offset+i)*3+1]=c.getY(i);col[(offset+i)*3+2]=c.getZ(i)}}offset+=n;}g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3));if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));if(col)g.setAttribute('color',new T.BufferAttribute(col,3));g.computeBoundingBox();g.computeBoundingSphere();const mesh=new T.Mesh(g,bucket.material);mesh.name=bucket.category;mesh.userData={category:bucket.category,ranges:bucket.ranges};root.add(mesh);meshes.push(mesh);if(++done%6===0){progress(55+Math.round(done/buckets.size*30),'Optimizando los detalles para tu dispositivo…');await yieldFrame();}}
 backdrops=meshes.filter(m=>m.userData.category==='backdrop');const solid=meshes.filter(m=>m.userData.category!=='backdrop'),boxOf=()=>{const b=new T.Box3();root.updateMatrixWorld(true);for(const m of solid)b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));return b};const originalBox=boxOf(),center=originalBox.getCenter(new T.Vector3());root.position.set(-center.x,-originalBox.min.y,-center.z);root.updateMatrixWorld(true);modelBox=boxOf();modelSize=modelBox.getSize(new T.Vector3());modelFrame=new T.Group();modelFrame.name='Coordenadas del montaje';modelFrame.scale.z=-1;root.add(modelFrame);root.updateMatrixWorld(true);stats={sourceMeshes,renderMeshes:meshes.length,vertices:verts,textureCount:textures.length,modelBytes:glbBytes.length};$('modelInfo').textContent=sourceMeshes+' elementos · '+Math.round(verts/3).toLocaleString('es-MX')+' triángulos · '+(glbBytes.length/1048576).toFixed(1)+' MB de modelo original.';
}
async function loadTextures(json,bin){
 const images=await Promise.all((json.images||[]).map((img,index)=>new Promise((resolve,reject)=>{if(img.bufferView===undefined){reject(new Error('Las texturas externas no están incluidas.'));return;}const view=json.bufferViews[img.bufferView],bytes=bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength),url=URL.createObjectURL(new Blob([bytes],{type:img.mimeType||'image/png'})),image=new Image();const timer=setTimeout(()=>{URL.revokeObjectURL(url);reject(new Error('Una textura no respondió. Vuelve a abrir el archivo en Chrome o Safari.'));},20000);image.onload=()=>{clearTimeout(timer);URL.revokeObjectURL(url);resolve(image);};image.onerror=()=>{clearTimeout(timer);URL.revokeObjectURL(url);reject(new Error('No se pudo abrir la textura '+(index+1)+'.'));};image.src=url;})));
 textures=(json.textures||[]).map(t=>{const tex=new T.Texture(images[t.source]),sam=(json.samplers||[])[t.sampler]||{};tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;const wrap={33071:T.ClampToEdgeWrapping,33648:T.MirroredRepeatWrapping,10497:T.RepeatWrapping},filter={9728:T.NearestFilter,9729:T.LinearFilter,9984:T.NearestMipmapNearestFilter,9985:T.LinearMipmapNearestFilter,9986:T.NearestMipmapLinearFilter,9987:T.LinearMipmapLinearFilter};tex.wrapS=wrap[sam.wrapS||10497];tex.wrapT=wrap[sam.wrapT||10497];tex.magFilter=filter[sam.magFilter||9729];tex.minFilter=filter[sam.minFilter||9987];tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());tex.needsUpdate=true;return tex;});
}
// ---- Acabado: entorno para reflejos y ambiente de fiesta ----
// Escena mínima de estudio (cuarto claro con paneles de luz) filtrada con PMREM: da reflejos suaves a pisos, metales y cristal.
function studioEnvironment(){
 const s=new T.Scene(),B=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b),side:T.BackSide});
 s.add(new T.Mesh(new T.BoxGeometry(40,18,40),[B(.62,.6,.56),B(.62,.6,.56),B(1.5,1.46,1.38),B(.26,.25,.23),B(.7,.68,.64),B(.7,.68,.64)]));
 const panel=(w,h,x,y,z,v)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(v,v*.97,v*.9),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 panel(16,6,-19,3,4,5);panel(10,5,19,4,-8,3.2);panel(12,4,2,8.8,0,6);panel(8,4,6,3,19,2.4);
 const pm=new T.PMREMGenerator(renderer),tex=pm.fromScene(s,.03).texture;pm.dispose();s.traverse(o=>{if(o.geometry){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())}});return tex;
}
function captureReflections(){
 if(presentation.venue!=='espejos'||!modelBox)return;const mirrored=meshes.filter(o=>/^Espejo ·/.test(o.material.name));if(!mirrored.length)return;
 reflectionTarget??=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});const cube=new T.CubeCamera(.1,100,reflectionTarget);cube.position.set(0,1.7,0);
 const saved=meshes.filter(o=>mirrored.includes(o)||o.userData.category==='roof').map(o=>[o,o.visible]);for(const [o]of saved)o.visible=!mirrored.includes(o);scene.updateMatrixWorld(true);const old=renderer.getRenderTarget();scene.environment=studioEnv;
 // El cubo capturado desde el centro del salón sirve a los espejos y, filtrado, de entorno para todo lo demás:
 // el piso pulido refleja los ventanales reales y las luces del ambiente elegido.
 try{cube.update(renderer,scene);mirrored.forEach(o=>{o.material.envMap=reflectionTarget.texture;o.material.envMapIntensity=1;o.material.needsUpdate=true});scene.environment=reflectionTarget.texture}finally{saved.forEach(([o,v])=>o.visible=v);renderer.setRenderTarget(old)}
}
async function init(){
 try{progress(3,'Iniciando la vista 3D…');await yieldFrame();if(!T)throw new Error('El motor 3D no pudo iniciarse.');buildScene();await decodeModel();if(rich()){studioEnv=studioEnvironment();scene.environment=studioEnv}progress(92,'Encendiendo las luces del salón…');setRoof(!!presentation.settings?.roof);$('shadows').checked=presentation.settings?.shadows??!coarse;setShadows();setBackground();setLights(activeLight);$('exposureValue').textContent=$('exposure').value+' %';$('fillValue').textContent=$('fill').value+' %';ready=true;currentView='general';orbit.target.set(0,modelSize.y*.34,0);defaultRadius=fitDistance(orbit.theta,orbit.phi,orbit.target);orbit.radius=defaultRadius;updateCamera();buildPois();{const [th,ph]=generalAngles();orbit.theta=th;orbit.phi=ph;defaultRadius=fitDistance(th,ph,orbit.target)*generalZoom();orbit.radius=defaultRadius;updateCamera()}venueData();if(W)setupInside();rigAnchors=null;setLights(activeLight);await yieldFrame();renderer.render(scene,camera);progress(100,'Listo para explorar');window.__viewerReady=true;$('status').textContent='Modelo listo';loading.hidden=true;document.body.classList.add('model-ready');requestRender();setTimeout(showCoach,reduced?0:700);}
 catch(err){console.error(err);const webgl=/WebGL|context|Error creating/.test(String(err));window.__showViewerError(webgl?'Este navegador no pudo activar la vista 3D. Abre el archivo descargado con Chrome, Edge, Firefox o Safari y activa la aceleración gráfica.':('No se pudo abrir el salón. '+err.message));}
}
if(location.protocol.startsWith('http')&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
init();
})();
