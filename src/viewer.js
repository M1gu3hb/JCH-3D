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
let reflectionTarget,reflectionDirty=false,studioEnv=null,partyLights=null;const ENV_LEVEL=.42;
// Acabado con entorno y degradado: Salón de los Espejos. Salón Encanto conserva su iluminación original.
const rich=()=>presentation.venue==='espejos';let ready=false,framePending=false,lastFrame=0,animation=null,toastTimer=0,currentView='general';
let activeLight='studio',walk=false,yaw=0,pitch=0,walkEye=new T.Vector3(),held=new Set(),pointers=new Map(),gesture=null,lastTap=null;
const orbit={target:new T.Vector3(),theta:.65,phi:.98,radius:45};
let tourTimer=0,touring=false,tourStep=0;
let defaultRadius=45,dragged=false,contextLost=false,shadowReady=false;
const raycaster=new T.Raycaster(),pointer=new T.Vector2();
const yieldFrame=()=>new Promise(resolve=>{const timer=setTimeout(resolve,40);requestAnimationFrame(()=>{clearTimeout(timer);resolve()})});
function progress(n,message){$('progress').style.width=n+'%';$('loadLabel').textContent=message;}
function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function requestRender(){if(!framePending&&!contextLost){framePending=true;requestAnimationFrame(render);}}
function updateCamera(){
 if(walk){camera.position.copy(walkEye);const dir=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));camera.lookAt(walkEye.clone().add(dir));}
 else{const s=Math.sin(orbit.phi);camera.position.set(orbit.target.x+orbit.radius*s*Math.sin(orbit.theta),orbit.target.y+orbit.radius*Math.cos(orbit.phi),orbit.target.z+orbit.radius*s*Math.cos(orbit.theta));camera.lookAt(orbit.target);}
 $('bearing').style.transform='rotate('+((walk?yaw:orbit.theta)*180/Math.PI)+'deg)';
 camera.updateMatrixWorld();
 // El paisaje detrás de los ventanales sólo se ve desde dentro; en vistas aéreas quedaría como un cartel suelto.
 if(backdrops.length&&modelBox){const inside=camera.position.y<modelBox.max.y+.6&&activeLight!=='party';for(const m of backdrops)m.visible=inside}
}
function render(now){
 framePending=false;if(!ready||contextLost)return;
 const dt=Math.min((now-lastFrame)/1000||.016,.05);lastFrame=now;
 if(animation){const t=Math.min(1,(now-animation.start)/animation.duration),e=1-Math.pow(1-t,3);orbit.target.lerpVectors(animation.from.target,animation.to.target,e);orbit.theta=animation.from.theta+(animation.to.theta-animation.from.theta)*e;orbit.phi=animation.from.phi+(animation.to.phi-animation.from.phi)*e;orbit.radius=animation.from.radius+(animation.to.radius-animation.from.radius)*e;if(t===1)animation=null;}
 if($('auto').checked&&!walk&&pointers.size===0&&!animation)orbit.theta+=dt*(currentPoi&&currentPoi.kind!=='view'?.11:.16);
 if(walk&&held.size)moveWalk(dt);
 updateCamera();if(reflectionDirty){reflectionDirty=false;captureReflections()}renderer.render(scene,camera);
 window.__viewerStats={...stats,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,view:currentView,walk,roof:$('roof').checked,wall:$('wall').checked,clipped:$('cut').checked,cutHeight:clipPlane.constant,camera:camera.position.toArray(),target:orbit.target.toArray(),radius:orbit.radius,light:activeLight,exposure:renderer.toneMappingExposure,tour:touring,tourStep,animating:!!animation,poi:currentPoi?currentPoi.id:null,spinning:$('auto').checked,rendered:true};
 if(animation||($('auto').checked&&!walk)||(walk&&held.size))requestRender();
}
function setQuality(){const mode=$('quality').value;const ratio=mode==='low'?1:mode==='high'?Math.min(2.25,Math.max(1.5,devicePixelRatio||1)):Math.min(devicePixelRatio||1,coarse?1.5:2);renderer.setPixelRatio(ratio);renderer.setSize(stage.clientWidth,stage.clientHeight,false);requestRender();}
function resize(){if(!renderer)return;camera.aspect=stage.clientWidth/Math.max(1,stage.clientHeight);camera.updateProjectionMatrix();setQuality();if(ready&&['general','top','front','side'].includes(currentView)&&!walk&&pointers.size===0){defaultRadius=fitDistance(orbit.theta,orbit.phi,orbit.target)*(currentView==='general'?generalZoom():1);orbit.radius=defaultRadius;animation=null;}requestRender();}
function fitDistance(theta,phi,target){
 const dir=new T.Vector3(Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta));
 const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize();
 const tanV=Math.tan(T.MathUtils.degToRad(camera.fov*.5)),tanH=tanV*camera.aspect;let d=0;
 const tx=root.position.x-target.x,ty=root.position.y-target.y,tz=root.position.z-target.z;
 for(const mesh of meshes){if(mesh.userData.category==='backdrop')continue;const a=mesh.geometry.attributes.position.array;for(let i=0;i<a.length;i+=3){const x=a[i]+tx,y=a[i+1]+ty,z=a[i+2]+tz;const depth=x*dir.x+y*dir.y+z*dir.z,h=Math.abs(x*right.x+y*right.y+z*right.z)/tanH,v=Math.abs(x*up.x+y*up.y+z*up.z)/tanV;d=Math.max(d,depth+Math.max(h,v));}}
 return d*(coarse?1.04:1.08)+.5;
}
// Ángulo de la vista general: el del punto "Vista general" del salón si lo define; en vertical se mira a lo largo.
function generalAngles(){const g=pois.find(p=>p.id==='p-general');if(!g)return [.65,.98];const off=g.position.clone().sub(g.target),r=off.length()||1;return [Math.atan2(off.x,off.z),T.MathUtils.clamp(Math.acos(off.y/r),.55,1.05)]}
const generalZoom=()=>pois.some(p=>p.id==='p-general')?.76:1;
function stopTour(){clearTimeout(tourTimer);tourTimer=0;touring=false;$('tour').setAttribute('aria-pressed','false');$('tour').querySelector('span').textContent='Recorrido';requestRender()}
function cancelMotion(){stopTour();animation=null;$('auto').checked=false;syncSpin();}
function tween(to,duration){const from={target:orbit.target.clone(),theta:orbit.theta,phi:orbit.phi,radius:orbit.radius};while(to.theta-from.theta>Math.PI)to.theta-=Math.PI*2;while(to.theta-from.theta<-Math.PI)to.theta+=Math.PI*2;if(reduced){orbit.target.copy(to.target);Object.assign(orbit,{theta:to.theta,phi:to.phi,radius:to.radius});}else animation={from,to,start:performance.now(),duration:duration||(touring?1800:480)};requestRender();}
function syncSpin(){const on=$('auto').checked&&!walk;$('poiSpin').setAttribute('aria-pressed',String(on));$('poiSpin').querySelector('span').textContent=on?'Detener giro':'Girar';}
function setPoi(p){currentPoi=p||null;$('poiBar').hidden=!currentPoi;document.body.classList.toggle('at-poi',!!currentPoi);if(currentPoi)$('poiName').textContent=currentPoi.label;document.querySelectorAll('[data-poi]').forEach(b=>b.setAttribute('aria-current',String(!!currentPoi&&b.dataset.poi===currentPoi.id)));syncSpin();}
function selectView(name,fromTour=false){
 if(!ready)return;if(!fromTour)cancelMotion();else{animation=null;$('auto').checked=false;}currentView=name;setPoi(null);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 walk=name==='interior';held.clear();document.body.classList.toggle('walk-mode',walk);$('walkControls').hidden=!walk;camera.fov=walk?65:45;camera.near=walk?.025:.08;camera.updateProjectionMatrix();
 if(walk){setRoof(presentation.venue==='espejos');const start=pois.find(p=>p.id==='p-entrada');if(start){walkEye.copy(start.position);const d=start.target.clone().sub(start.position);yaw=Math.atan2(d.x,-d.z);pitch=-.04;const g=walkGround();if(g!==null)walkEye.y=g+walkLift}else{if(presentation.venue==='espejos')walkEye.set(modelSize.x*.18,2.15,modelSize.z/2-1.9);else walkEye.set(1.5,1.98,10);yaw=-.035;pitch=-.025}requestRender();toast('Arrastra para mirar. Usa las flechas para recorrer el salón.');}
 else{const target=new T.Vector3(0,modelSize.y*.34,0),angles={general:generalAngles(),top:[0,.01],front:[0,1.42],side:[Math.PI/2,1.4]};const [theta,phi]=angles[name]||angles.general;if(name==='top'||rich())setRoof(false);const radius=fitDistance(theta,phi,target)*(name==='general'?generalZoom():1);defaultRadius=radius;tween({target,theta,phi,radius});}
}
function tourStops(){const places=pois.filter(p=>p.kind==='poi');return places.length?['general',...places]:['general','front','side','top']}
function startTour(){if(!ready)return;if(reduced){toast('Activa las animaciones en tu dispositivo para reproducir el recorrido. Puedes explorar con Ir a… y los botones de vista.');return}stopTour();touring=true;tourStep=0;$('tour').setAttribute('aria-pressed','true');$('tour').querySelector('span').textContent='Pausar';const stops=tourStops();function next(){if(!touring)return;const stop=stops[tourStep%stops.length];if(typeof stop==='string')selectView(stop,true);else goTo(stop,true);$('auto').checked=typeof stop!=='string'||tourStep%stops.length===0;syncSpin();tourStep++;tourTimer=setTimeout(next,typeof stop==='string'?6000:5200);requestRender()}next();toast('Recorrido automático · Toca Pausar o mueve la vista para detenerlo')}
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
const ICONS={entrada:'M4 21V4h11v17M15 4l5 2v15M11 13h1',mesa:'M4 10h16M7 10v9m10-9v9M9 6h6',pista:'M4 4h16v16H4zM4 12h16M12 4v16',escenario:'M3 18h18M5 18V9h14v9M9 9V6h6v3',dulces:'M6 12h12l-1 8H7l-1-8Zm2-3a4 4 0 0 1 8 0',fotos:'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6',juegos:'M6 9h12a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6Zm2 1v4m-2-2h4m6 0h.01',bar:'M6 4h12l-6 8-6-8Zm6 8v8m-4 0h8',mezanine:'M4 20h16M4 20V8l8-4 8 4v12M8 20v-6h8v6',general:'m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8'};
function poiIcon(p){const key=(p.icon||p.view||p.label||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();const match=Object.keys(ICONS).find(k=>key.includes(k))||(p.kind==='table'?'mesa':/top|planta/.test(key)?'pista':'general');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICONS[match]);svg.append(path);return svg}
function renderPoiLists(){
 const make=(p,cls)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.dataset.poi=p.id;b.setAttribute('aria-current','false');if(cls==='poi-btn')b.append(poiIcon(p));const s=document.createElement('span');s.textContent=p.label;b.append(s);b.onclick=()=>{goTo(p);openGoto(false)};return b};
 $('poiList').replaceChildren(...pois.map(p=>make(p,'poi-btn')));$('tableList').replaceChildren(...tablePois.map(p=>make(p,'table-btn')));$('tablesBlock').hidden=!tablePois.length;
}
function allStops(){return [...pois,...tablePois]}
window.__viewerPois=()=>allStops().map(p=>({id:p.id,label:p.label,kind:p.kind}));
function stepPoi(delta){const list=allStops();if(!list.length)return;const i=currentPoi?list.findIndex(p=>p.id===currentPoi.id):-1;goTo(list[(i+delta+list.length)%list.length])}
function goTo(p,fromTour=false){
 if(!ready||!p)return;
 if(p.kind==='view'){selectView(p.view,fromTour);setPoi(p);return}
 if(!fromTour)cancelMotion();else{animation=null;$('auto').checked=false;}
 if(walk){walk=false;held.clear();document.body.classList.remove('walk-mode');$('walkControls').hidden=true;}
 camera.fov=50;camera.near=.05;camera.updateProjectionMatrix();currentView='poi';if(rich()&&modelBox)setRoof(p.position.y<modelBox.max.y-.3);document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));
 const off=p.position.clone().sub(p.target),radius=Math.max(.5,off.length()),phi=Math.acos(T.MathUtils.clamp(off.y/radius,-1,1)),theta=Math.atan2(off.x,off.z);
 tween({target:p.target.clone(),theta,phi,radius},fromTour?1800:1100);
 setPoi(p);if(!fromTour&&!reduced&&$('poiOrbit').checked){$('auto').checked=true;syncSpin();}
 requestRender();
}
function openGoto(show){$('gotoPanel').hidden=!show;$('goto').setAttribute('aria-expanded',String(show));if(show){$('panel').hidden=true;$('settings').setAttribute('aria-expanded','false');const first=$('gotoPanel').querySelector('[aria-current=true]')||$('gotoPanel').querySelector('button.poi-btn');first?.focus({preventScroll:true});}}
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
function zoom(mult){if(!ready)return;if(walk){walkEye.add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar(mult<1?.7:-.7));const g=walkGround();if(g!==null)walkEye.y=g+walkLift;}else{cancelMotion();orbit.radius=T.MathUtils.clamp(orbit.radius*mult,.35,400);}requestRender();}
function pan(dx,dy){const worldPerPixel=2*orbit.radius*Math.tan(T.MathUtils.degToRad(camera.fov/2))/Math.max(1,stage.clientHeight);const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);orbit.target.addScaledVector(right,-dx*worldPerPixel).addScaledVector(up,dy*worldPerPixel);}
function setRoof(show){$('roof').checked=show;$('roofQuick').setAttribute('aria-pressed',String(show));$('roofQuick').querySelector('span').textContent=show?'Ocultar cubierta':'Mostrar cubierta';meshes.filter(m=>m.userData.category==='roof').forEach(m=>m.visible=show);if(renderer)renderer.shadowMap.needsUpdate=true;reflectionDirty=true;requestRender();}
function setWall(show){meshes.filter(m=>m.userData.category==='wall').forEach(m=>m.visible=show);renderer.shadowMap.needsUpdate=true;requestRender();}
function setLights(preset){
 activeLight=preset;document.querySelectorAll('[data-light]').forEach(b=>b.classList.toggle('active',b.dataset.light===preset));
 const party=preset==='party',colors=party?[0xc9b8ff,0x6f7dff,0xff8ad0]:preset==='warm'?[0xffd49a,0xffead4,0xf5dfb8]:preset==='day'?[0xfff3dc,0xe2edff,0xffffff]:[0xfffbf1,0xe8efff,0xffffff];
 key.color.setHex(colors[0]);fillLight.color.setHex(colors[1]);rim.color.setHex(colors[2]);hemi.color.setHex(party?0x5a568c:preset==='warm'?0xffecd3:0xf3f7ff);hemi.groundColor.setHex(party?0x1b1728:preset==='warm'?0xbdaa8f:0xa9ada0);
 // Con mapa de entorno la luz ambiente baja: el relleno lo dan los reflejos. "Fiesta" apaga casi todo y enciende las luces de color.
 const amount=Number($('fill').value)/100;const soft=rich();hemi.intensity=(party?.4:soft?.82:1.65)*amount;ambient.intensity=(party?.05:soft?.08:.3)*amount;key.intensity=party?.65:preset==='day'?(soft?3:3.3):(soft?2.45:2.8);fillLight.intensity=(party?.38:soft?.8:1.55)*amount;rim.intensity=(party?.45:soft?.7:1.35)*amount;renderer.toneMappingExposure=Number($('exposure').value)/100;
 if(party||partyLights)partyRig().visible=party;
 // De noche los plafones dejan de brillar por sí mismos.
 for(const m of meshes)if(m.userData.category==='roof'&&m.material.emissive){m.material.userData.glow??=m.material.emissiveIntensity;m.material.emissiveIntensity=m.material.userData.glow*(party?.07:1)}if(scene.background)setBackground();reflectionDirty=true;requestRender();
}
function setClipping(){const enabled=$('cut').checked;clipPlane.constant=Number($('cutHeight').value);renderer.clippingPlanes=enabled?[clipPlane]:[];$('cutControls').hidden=!enabled;$('cutValue').textContent=Number($('cutHeight').value).toFixed(1)+' m';renderer.shadowMap.needsUpdate=true;requestRender();}
function setShadows(){renderer.shadowMap.enabled=$('shadows').checked;key.castShadow=$('shadows').checked;meshes.forEach(m=>{const fondo=m.userData.category==='backdrop',techo=m.userData.category==='roof'&&rich();m.castShadow=$('shadows').checked&&!fondo&&!techo;m.receiveShadow=$('shadows').checked&&!fondo;});ground.visible=$('shadows').checked;renderer.shadowMap.needsUpdate=true;requestRender();}
const backgroundCache=new Map();
function gradientBackground(top,bottom){const k=top+bottom;if(!backgroundCache.has(k)){const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,top);gr.addColorStop(1,bottom);g.fillStyle=gr;g.fillRect(0,0,4,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;backgroundCache.set(k,t)}return backgroundCache.get(k)}
function setBackground(){const v=activeLight==='party'?'night':$('background').value,[top,bottom]=v==='night'?['#1a1730','#07060d']:v==='dark'?['#2c3b35','#131b18']:v==='white'?['#ffffff','#ffffff']:['#f8f6f1','#e7e3d9'];if(v!=='night'&&!rich()){scene.background=new T.Color(v==='dark'?0x1e2925:v==='white'?0xffffff:0xf4f2ed);document.body.style.background=v==='dark'?'#1e2925':v==='white'?'#fff':'#f4f2ed'}else{scene.background=v==='white'?new T.Color(0xffffff):gradientBackground(top,bottom);document.body.style.background=bottom}$('hint').style.color=v==='dark'||v==='night'?'#d1d7cd':'';requestRender();}
function moveWalk(dt){let x=0,z=0,y=0;if(held.has('forward')||held.has('w')||held.has('arrowup'))z+=1;if(held.has('back')||held.has('s')||held.has('arrowdown'))z-=1;if(held.has('left')||held.has('a')||held.has('arrowleft'))x-=1;if(held.has('right')||held.has('d')||held.has('arrowright'))x+=1;if(held.has('q'))y-=1;if(held.has('e'))y+=1;const speed=(held.has('shift')?5:2.8)*dt,n=Math.hypot(x,z)||1;walkEye.x+=(Math.sin(yaw)*z+Math.cos(yaw)*x)/n*speed;walkEye.z+=(-Math.cos(yaw)*z+Math.sin(yaw)*x)/n*speed;const g=walkGround();if(g===null)walkEye.y=T.MathUtils.clamp(walkEye.y+y*speed,.55,9);else{walkLift=T.MathUtils.clamp(walkLift+y*speed,.6,6);walkEye.y+=(g+walkLift-walkEye.y)*Math.min(1,dt*9)}}
function rebaseGesture(){const pts=[...pointers.values()];gesture=pts.length>=2?{cx:(pts[0].x+pts[1].x)/2,cy:(pts[0].y+pts[1].y)/2,distance:Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y)}:pts.length?{x:pts[0].x,y:pts[0].y}:null;}
function focusAt(x,y){
 if(walk||!ready)return;pointer.set(x/stage.clientWidth*2-1,-y/stage.clientHeight*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(meshes.filter(m=>m.visible),false).find(h=>!$('cut').checked||h.point.y<=Number($('cutHeight').value)+.01);if(!hit)return;
 const item=hit.object.userData.ranges.find(r=>hit.faceIndex>=r.start&&hit.faceIndex<r.end),name=item?item.name:'Detalle del salón';cancelMotion();currentView='detail';detailName=name==='Material'?'':name;setPoi(null);document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));tween({target:hit.point.clone(),theta:orbit.theta,phi:Math.min(orbit.phi,1.3),radius:T.MathUtils.clamp(orbit.radius*.4,2.5,10)});toast(name==='Material'?'Detalle enfocado · R para volver':name+' · R para volver');
}
function setupInteractions(){
 const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('aria-label','Arrastra para girar el modelo 3D. Usa la rueda o dos dedos para acercarte.');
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
  if(pts.length>=2){const cx=(pts[0].x+pts[1].x)/2,cy=(pts[0].y+pts[1].y)/2,d=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y);if(!walk){if(d>0&&gesture.distance>0)orbit.radius=T.MathUtils.clamp(orbit.radius*gesture.distance/d,.35,400);pan(cx-gesture.cx,cy-gesture.cy);}else{walkEye.add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar((d-gesture.distance)*.018));}gesture={cx,cy,distance:d};}
  else{const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(walk){yaw-=dx*.005;pitch=T.MathUtils.clamp(pitch-dy*.005,-1.4,1.4);}else if(old.pan||e.shiftKey)pan(dx,dy);else{orbit.theta-=dx*.006;orbit.phi=T.MathUtils.clamp(orbit.phi-dy*.006,.01,1.55);}gesture={x:e.clientX,y:e.clientY};}requestRender();
 });
 function release(e){if(!pointers.has(e.pointerId))return;const single=pointers.size===1;pointers.delete(e.pointerId);rebaseGesture();if(single&&!dragged&&e.type==='pointerup'){const now=performance.now();if(lastTap&&now-lastTap.time<330&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<28){focusAt(e.clientX,e.clientY);lastTap=null;}else lastTap={time:now,x:e.clientX,y:e.clientY};}}
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',e=>{dragged=true;release(e);});canvas.addEventListener('lostpointercapture',release);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(T.MathUtils.clamp(e.deltaY,-160,160)*.0018));},{passive:false});
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
 $('goto').onclick=()=>openGoto($('gotoPanel').hidden);$('closeGoto').onclick=()=>{openGoto(false);$('goto').focus()};$('poiPrev').onclick=()=>stepPoi(-1);$('poiNext').onclick=()=>stepPoi(1);$('poiSpin').onclick=()=>{if(reduced&&!$('auto').checked){toast('El giro está desactivado porque tu dispositivo pide reducir el movimiento.');return}stopTour();animation=null;$('auto').checked=!$('auto').checked;syncSpin();requestRender()};setupEditRequest();
 $('tour').onclick=()=>{if(touring){stopTour();$('auto').checked=false;syncSpin()}else startTour()};
 $('zoomIn').onclick=()=>zoom(.82);$('zoomOut').onclick=()=>zoom(1.22);$('roofQuick').onclick=()=>setRoof(!$('roof').checked);$('roof').onchange=()=>setRoof($('roof').checked);$('wall').onchange=()=>setWall($('wall').checked);
 const panelOpen=show=>{$('panel').hidden=!show;$('settings').setAttribute('aria-expanded',String(show));if(show)openGoto(false);};$('settings').onclick=()=>panelOpen($('panel').hidden);$('closePanel').onclick=()=>panelOpen(false);
 $('exposure').oninput=()=>{$('exposureValue').textContent=$('exposure').value+' %';setLights(activeLight);};$('fill').oninput=()=>{$('fillValue').textContent=$('fill').value+' %';setLights(activeLight);};document.querySelectorAll('[data-light]').forEach(b=>b.onclick=()=>setLights(b.dataset.light));
 $('shadows').onchange=setShadows;$('cut').onchange=setClipping;$('cutHeight').oninput=setClipping;$('auto').onchange=()=>{if(walk&&$('auto').checked){$('auto').checked=false;toast('El giro automático está disponible en las vistas exteriores.');}syncSpin();requestRender();};$('grid').onchange=()=>{grid.visible=$('grid').checked;requestRender();};$('quality').onchange=setQuality;$('background').onchange=setBackground;
 const clean=show=>{document.body.classList.toggle('clean',show);panelOpen(false);openGoto(false);};$('clean').onclick=()=>clean(true);$('restoreUI').onclick=()=>clean(false);
 async function fullscreen(){try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{clean(true);toast('Vista a pantalla completa. Pulsa Mostrar controles para volver.');}}catch(e){clean(true);toast('Vista limpia activada. Puedes seguir explorando.');}}
 $('fullscreen').onclick=fullscreen;
 $('capture').onclick=()=>{panelOpen(false);updateCamera();renderer.render(scene,camera);try{renderer.domElement.toBlob(blob=>{if(blob){saveBlob(blob,JCHShare.filename(presentation.title)+'_Vista_3D.png');toast('Imagen lista para guardar.');}else toast('El navegador no pudo crear la imagen.');},'image/png');}catch(e){toast('No se pudo guardar la imagen: '+e.message);}};
 $('downloadGLB').onclick=()=>saveBlob(new Blob([glbBytes],{type:'model/gltf-binary'}),JCHShare.filename(presentation.title)+'_3D.glb');
 $('reset').onclick=()=>{setRoof(false);$('wall').checked=true;setWall(true);$('cut').checked=false;setClipping();$('grid').checked=false;grid.visible=false;$('exposure').value=100;$('fill').value=100;$('exposureValue').textContent='100 %';$('fillValue').textContent='100 %';$('shadows').checked=!coarse;setShadows();$('background').value='ivory';setBackground();$('quality').value='auto';setQuality();setLights('studio');selectView('general');toast('Vista y ajustes restablecidos.');};
 // A short press must move even when a slow device has not drawn its next frame.
 document.querySelectorAll('[data-move]').forEach(b=>{b.addEventListener('pointerdown',e=>{if(!walk)return;if(e.pointerType==='mouse')e.preventDefault();b.setPointerCapture(e.pointerId);held.add(b.dataset.move);moveWalk(.05);requestRender();});const stop=()=>held.delete(b.dataset.move);b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',stop);b.addEventListener('lostpointercapture',stop);});
 window.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||$('editDialog').open)return;const k=e.key.toLowerCase();if(k==='escape'){clean(false);panelOpen(false);openGoto(false);if(walk)selectView('general');}else if(k==='h')clean(!document.body.classList.contains('clean'));else if(k==='f')fullscreen();else if(k==='r')selectView('general');else if(k==='+'||k==='=')zoom(.82);else if(k==='-')zoom(1.22);else if(walk&&['w','a','s','d','q','e','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();if(!held.has(k)){held.add(k);moveWalk(.05);}requestRender();}});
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
function applyPresentation(){const venue=venueName(),date=formatDate(presentation.date);document.title=presentation.title+' · '+venue+' · JCH 3D';$('brandTitle').textContent=presentation.title;$('brandSub').textContent=presentation.title===venue?(date||'Jardines Club Hípico · Presentación 3D'):[venue,date].filter(Boolean).join(' · ');$('loadTitle').textContent=presentation.title;$('loadSub').textContent=presentation.title===venue?'Jardines Club Hípico · Presentación 3D':venue+' · Jardines Club Hípico';stage.setAttribute('aria-label','Modelo 3D interactivo: '+presentation.title+', '+venue);const s=presentation.settings||{};if(s.light)activeLight=s.light;for(const k of ['exposure','fill','background','quality'])if(s[k]!==undefined)$(k).value=s[k];}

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
// Luces de color sobre la pista para el ambiente "Fiesta". Sin sombras: cuestan poco incluso en teléfono.
function partyRig(){
 if(!partyLights){partyLights=new T.Group();partyLights.name='Luces de fiesta';for(const c of [0xff2f9a,0x3d6bff,0xffa23a,0x9a4dff]){const l=new T.PointLight(c,34,17,2);partyLights.add(l)}scene.add(partyLights)}
 const pista=pois.find(p=>p.id==='p-pista'),c=pista?pista.target:new T.Vector3(0,0,0),r=modelSize?Math.min(5.5,Math.max(3,Math.min(modelSize.x,modelSize.z)*.16)):4,h=(modelBox?modelBox.min.y:0)+3.3;
 partyLights.children.forEach((l,i)=>{const a=i*Math.PI/2+.6;l.position.set(c.x+Math.cos(a)*r,h,c.z+Math.sin(a)*r)});return partyLights;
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
 try{progress(3,'Iniciando la vista 3D…');await yieldFrame();if(!T)throw new Error('El motor 3D no pudo iniciarse.');buildScene();await decodeModel();if(rich()){studioEnv=studioEnvironment();scene.environment=studioEnv}progress(92,'Encendiendo las luces del salón…');setRoof(!!presentation.settings?.roof);$('shadows').checked=presentation.settings?.shadows??!coarse;setShadows();setBackground();setLights(activeLight);$('exposureValue').textContent=$('exposure').value+' %';$('fillValue').textContent=$('fill').value+' %';ready=true;currentView='general';orbit.target.set(0,modelSize.y*.34,0);defaultRadius=fitDistance(orbit.theta,orbit.phi,orbit.target);orbit.radius=defaultRadius;updateCamera();buildPois();if(activeLight==='party')setLights('party');{const [th,ph]=generalAngles();orbit.theta=th;orbit.phi=ph;defaultRadius=fitDistance(th,ph,orbit.target)*generalZoom();orbit.radius=defaultRadius;updateCamera()}await yieldFrame();renderer.render(scene,camera);progress(100,'Listo para explorar');window.__viewerReady=true;$('status').textContent='Modelo listo';loading.hidden=true;document.body.classList.add('model-ready');requestRender();}
 catch(err){console.error(err);const webgl=/WebGL|context|Error creating/.test(String(err));window.__showViewerError(webgl?'Este navegador no pudo activar la vista 3D. Abre el archivo descargado con Chrome, Edge, Firefox o Safari y activa la aceleración gráfica.':('No se pudo abrir el salón. '+err.message));}
}
if(location.protocol.startsWith('http')&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
init();
})();
