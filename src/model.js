(()=>{'use strict';
const THREE=window.THREE;
const muralTexture=new THREE.Texture();muralTexture.colorSpace=THREE.SRGBColorSpace;
const assetsReady=new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{muralTexture.image=img;muralTexture.needsUpdate=true;resolve()};img.onerror=()=>reject(new Error('No se pudo cargar la textura del salón'));img.src='/assets/textures/encanto-mural.jpg'});
assetsReady.catch(()=>{});
const tableDefaults={shape:'round',w:1.8,d:1.8,seats:10,angle:0,chairGap:.08,chairWidth:.42,chairDepth:.42,tableHeight:.77,tableColor:'#f4eee1',chairColor:'#eee9dc',cushionColor:'#fffdf4',label:'',chairMode:'auto',chairSides:[0,0,0,0],customChairs:[],chairArcStart:0,chairArcSpan:360};
function createTiffanyGeometry(){
 const pieces=[];
 function rod(a,b,r=.014){a=new THREE.Vector3(...a);b=new THREE.Vector3(...b);const g=new THREE.CylinderGeometry(r,r,a.distanceTo(b),6);const m=new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()),new THREE.Vector3(1,1,1));pieces.push(g.toNonIndexed().applyMatrix4(m));g.dispose()}
 for(const x of [-.19,.19]){rod([x,0,-.19],[x,.45,-.19],.017);rod([x,0,.19],[x,.99,.19],.017);rod([x,.2,-.19],[x,.2,.19]);}
 for(const z of [-.19,.19])rod([-.19,.2,z],[.19,.2,z]);
 for(const y of [.48,.68,.82,.96])rod([-.19,y,.19],[.19,y,.19],y===.96?.02:.014);
 for(const x of [-.095,0,.095])rod([x,.48,.19],[x,.96,.19],.01);
 for(const x of [-.19,.19])for(const y of [.57,.75,.91]){const g=new THREE.SphereGeometry(.023,6,4).toNonIndexed();g.translate(x,y,.19);pieces.push(g)}
 const g=new THREE.BufferGeometry();for(const key of ['position','normal','uv']){const length=pieces.reduce((n,p)=>n+p.attributes[key].array.length,0),a=new Float32Array(length);let offset=0;for(const p of pieces){a.set(p.attributes[key].array,offset);offset+=p.attributes[key].array.length}g.setAttribute(key,new THREE.BufferAttribute(a,key==='uv'?2:3))}pieces.forEach(p=>p.dispose());return g;
}
// Geometrías comunes a todas las instancias (editor, visor, exportación). Nunca se liberan.
const SHARED={box:new THREE.BoxGeometry(1,1,1),round:new THREE.CylinderGeometry(.5,.5,.07,48),chair:createTiffanyGeometry(),plane:new THREE.PlaneGeometry(1,1)};
for(const g of Object.values(SHARED))g.userData.shared=true;
const OPTIONAL_TABLE_KEYS=['piso','principal','centerGap','decor'];
function plainObject(v){return !!v&&typeof v==='object'&&!Array.isArray(v)}
function jsonClone(v,limit=20000){const s=JSON.stringify(v);if(s.length>limit)throw Error('Datos demasiado grandes');return JSON.parse(s)}
// Estilo propio de una mesa: se guarda sólo lo que cambia respecto al estilo general.
function normalizeDecorOverride(o){
 if(!plainObject(o))throw Error('El montaje propio de la mesa no es válido');
 const D=window.JCHDecor;if(!D)return Object.keys(o).length?jsonClone(o,6000):null;
 const full=D.merge(D.defaults,o),out={};
 for(const sec of Object.keys(D.defaults)){if(!plainObject(o[sec]))continue;for(const k of Object.keys(D.defaults[sec]))if(o[sec][k]!==undefined)(out[sec]||(out[sec]={}))[k]=full[sec][k]}
 return Object.keys(out).length?out:null;
}
// Estilo general del montaje. `oculto` guarda el botón "Ver sin montaje" sin perder la configuración.
function normalizeDecor(d){
 if(!plainObject(d))throw Error('El estilo de montaje no es válido');
 const D=window.JCHDecor,out=D?D.normalize(d):jsonClone(d,8000);if(d.oculto===true)out.oculto=true;else delete out.oculto;return out;
}
function normalizeProp(p){
 if(window.JCHProps)return JCHProps.normalize(p);
 // Sin catálogo (p. ej. un visor antiguo): se conserva el objeto tras una validación básica.
 if(!plainObject(p)||!Number.isSafeInteger(p.id)||p.id<1||typeof p.type!=='string'||!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Objeto no válido');return jsonClone(p,2000);
}
function normalizeVenueOptions(venue,o){
 if(!plainObject(o))throw Error('Opciones del salón no válidas');
 if(typeof JCHVenues.normalizeOptions==='function')return JCHVenues.normalizeOptions(venue,o);
 const out={};for(const [k,v] of Object.entries(o).slice(0,30))if(/^[\w-]{1,40}$/.test(k)&&['string','boolean','number'].includes(typeof v))out[k]=typeof v==='string'?v.slice(0,60):v;return out;
}
function normalizeTable(t){
 if(!t||!Number.isSafeInteger(t.id)||t.id<1||!['round','rectangle','square'].includes(t.shape))throw Error('Mesa no válida');
 const result={...tableDefaults,...t};
 for(const [key,min,max]of [['x',0,40],['z',0,60],['w',.6,4],['d',.6,4],['seats',0,16],['chairGap',0,1.2],['chairWidth',.3,.65],['chairDepth',.3,.65],['tableHeight',.6,1.2],['angle',-3600,3600]])if(!Number.isFinite(result[key])||result[key]<min||result[key]>max)throw Error('Medida no válida: '+key);
 if(!Number.isInteger(result.seats))throw Error('El número de sillas debe ser entero');
 for(const key of ['chairColor','tableColor','cushionColor'])if(typeof result[key]!=='string'||!/^#[\da-f]{6}$/i.test(result[key]))throw Error('Color no válido');
 if(typeof result.label!=='string'||result.label.length>40)throw Error('El nombre admite hasta 40 caracteres');
 if(!['auto','front','right','back','left','opposite','sides','manual'].includes(result.chairMode))throw Error('Distribución de sillas no válida');
 if(!Array.isArray(result.chairSides)||result.chairSides.length!==4||result.chairSides.some(n=>!Number.isInteger(n)||n<0||n>16)||result.chairSides.reduce((a,b)=>a+b,0)>16)throw Error('Reparte como máximo 16 sillas entre los cuatro lados');
 if(!Array.isArray(result.customChairs)||result.customChairs.length>16)throw Error('Posiciones de sillas no válidas');
 result.customChairs=result.customChairs.map(p=>{if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||Math.abs(p.x)>6||Math.abs(p.z)>6||!Number.isFinite(p.angle)||Math.abs(p.angle)>3600)throw Error('Posición de silla no válida');return {x:p.x,z:p.z,angle:normalizeAngle(p.angle)}});
 for(const [k,min,max] of [['chairArcStart',0,360],['chairArcSpan',30,360]])if(!Number.isFinite(result[k])||result[k]<min||result[k]>max)throw Error('Arco de sillas no válido');
 if(result.chairMode==='sides'&&result.shape!=='round')result.seats=result.chairSides.reduce((a,b)=>a+b,0);
 result.angle=normalizeAngle(result.angle);if(t.chairGap===undefined)result.chairGap=.22;if(result.shape!=='rectangle')result.d=result.w;
 const out=Object.fromEntries(['id','shape','x','z','w','d','seats','angle','chairGap','chairWidth','chairDepth','tableHeight','tableColor','chairColor','cushionColor','label','chairMode','chairSides','customChairs','chairArcStart','chairArcSpan'].map(k=>[k,result[k]]));
 // Campos opcionales: sólo se escriben cuando tienen valor, así los JSON anteriores no cambian.
 if(t.piso!==undefined&&t.piso!==0){if(t.piso!==1)throw Error('Nivel de mesa no válido');out.piso=1}
 if(t.principal!==undefined&&t.principal!==false){if(t.principal!==true)throw Error('Valor de mesa principal no válido');out.principal=true}
 if(t.centerGap!==undefined&&t.centerGap!==0){if(!Number.isFinite(t.centerGap)||t.centerGap<0||t.centerGap>2)throw Error('Hueco central de sillas no válido');out.centerGap=Math.round(t.centerGap*100)/100}
 if(t.decor!==undefined&&t.decor!==null){const d=normalizeDecorOverride(t.decor);if(d)out.decor=d}
 return out;
}
function chairLayout(t){
 const n=t.seats,offset=t.chairDepth/2+t.chairGap,positions=[],mode=t.chairMode||'auto';
 if(mode==='manual'){const fallback=chairLayout({...t,chairMode:'auto'});return Array.from({length:n},(_,i)=>{const p=t.customChairs?.[i];return p?{x:p.x,z:p.z,angle:THREE.MathUtils.degToRad(p.angle)}:fallback[i]})}
 if(t.shape==='round'){const side={front:0,right:90,back:180,left:270},span=side[mode]!==undefined?90:(t.chairArcSpan??360),start=side[mode]!==undefined?side[mode]-span/2:(t.chairArcStart??0);for(let i=0;i<n;i++){const a=THREE.MathUtils.degToRad(start+(span===360?i/n: n===1?.5:i/(n-1))*span);positions.push({x:Math.sin(a)*(t.w/2+offset),z:Math.cos(a)*(t.w/2+offset),angle:a})}return positions}
 const lengths=[t.w,t.d,t.w,t.d],total=2*(t.w+t.d),expected=lengths.map(l=>n*l/total);let counts;
 const side=['front','right','back','left'].indexOf(mode);
 if(side>=0){counts=[0,0,0,0];counts[side]=n}
 else if(mode==='sides')counts=[...t.chairSides];
 else if(mode==='opposite'){counts=t.w>=t.d?[Math.ceil(n/2),0,Math.floor(n/2),0]:[0,Math.ceil(n/2),0,Math.floor(n/2)]}
 else{counts=expected.map(v=>Math.max(n>=4?1:0,Math.floor(v)));while(counts.reduce((a,b)=>a+b,0)<n){let best=0;counts.forEach((v,i)=>{if(expected[i]-v>expected[best]-counts[best])best=i});counts[best]++}while(counts.reduce((a,b)=>a+b,0)>n){let best=-1;counts.forEach((v,i)=>{if(v>(n>=4?1:0)&&(best<0||v-expected[i]>counts[best]-expected[best]))best=i});counts[best]--}}
 for(let side=0;side<4;side++)for(let i=0;i<counts[side];i++){const c=counts[side],L=lengths[side],gap=side%2===0&&c>=2&&t.centerGap>0?Math.min(t.centerGap,L-.4):0,h1=Math.ceil(c/2),half=(L-gap)/2,along=gap>0?(i<h1?-L/2+(i+.5)*half/h1:gap/2+(i-h1+.5)*half/(c-h1)):((i+.5)/c-.5)*L,a=side*Math.PI/2;positions.push({x:side===1?t.w/2+offset:side===3?-t.w/2-offset:side===0?along:-along,z:side===0?t.d/2+offset:side===2?-t.d/2-offset:side===1?-along:along,angle:a})}
 return positions;
}
// La mesa principal no cuenta en la numeración M1…Mn.
function tableNumber(layout,t){const id=typeof t==='object'?t.id:t;let n=0;for(const v of layout.tables){if(v.principal){if(v.id===id)return 0;continue}n++;if(v.id===id)return n}return 0}
function tableName(layout,t){const v=typeof t==='object'?t:layout.tables.find(x=>x.id===t);if(!v)return '';return v.principal?'Principal':'M'+tableNumber(layout,v)}
function badgeTexture(text){const c=document.createElement('canvas');c.width=256;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#fffdf4';ctx.fillRect(0,0,256,128);ctx.strokeStyle='#b79b54';ctx.lineWidth=7;ctx.strokeRect(5,5,246,118);ctx.fillStyle='#304b37';ctx.font=(text.length>4?'bold 46px':'bold 76px')+' Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,70);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;return map}
// Placa plana con el número. `number` puede ser un número (M3) o un texto ("Principal").
function addTableBadge(group,t,number,y=t.tableHeight+.039,owner=group){const text=typeof number==='number'?'M'+number:String(number);const mat=new THREE.MeshStandardMaterial({map:badgeTexture(text),roughness:.85,side:THREE.DoubleSide});const badge=new THREE.Mesh(SHARED.plane,mat);badge.scale.set(text.length>4?.42:.36,.18,1);badge.rotation.x=-Math.PI/2;badge.position.y=y;badge.name='Número de mesa '+text;group.add(badge);(owner.userData.materials||(owner.userData.materials=[])).push(mat);return badge}
// Portanúmero de pie (tarjeta en tienda) para cuando hay centro de mesa. Coordenadas sin espejo.
function addTentCard(parent,text,x,y,z,owner){const mat=new THREE.MeshStandardMaterial({map:badgeTexture(text),roughness:.7}),card=new THREE.Group();card.name='Portanúmero '+text;card.position.set(x,y,z);const w=text.length>4?.15:.11,h=.075,tilt=.26;for(const side of [1,-1]){const face=new THREE.Mesh(SHARED.plane,mat);face.scale.set(w,h,1);face.rotation.set(-tilt,side>0?0:Math.PI,0,'YXZ');face.position.set(0,h/2*Math.cos(tilt),side*h/2*Math.sin(tilt));face.castShadow=true;face.name='Portanúmero';card.add(face)}parent.add(card);(owner.userData.materials||(owner.userData.materials=[])).push(mat);return card}
// Contorno en planta de la mesa con sus sillas (coordenadas locales). Lo usan colisiones y selección.
function convexHull(points){const sorted=points.slice().sort((a,b)=>a.x-b.x||a.z-b.z),cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);let lo=[],hi=[];for(const p of sorted){while(lo.length>=2&&cross(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p)}for(const p of sorted.slice().reverse()){while(hi.length>=2&&cross(hi.at(-2),hi.at(-1),p)<=0)hi.pop();hi.push(p)}return lo.slice(0,-1).concat(hi.slice(0,-1))}
function tableHull(t){const points=[];if(t.shape==='round'){for(let i=0;i<32;i++){const a=i/32*Math.PI*2;points.push({x:Math.cos(a)*(t.w/2+.02),z:Math.sin(a)*(t.w/2+.02)})}}else for(const x of [-t.w/2,t.w/2])for(const z of [-t.d/2,t.d/2])points.push({x,z});for(const p of chairLayout(t))for(const x of [-t.chairWidth/2,t.chairWidth/2])for(const z of [-t.chairDepth/2,t.chairDepth/2+.025])points.push({x:p.x+Math.cos(p.angle)*x+Math.sin(p.angle)*z,z:p.z-Math.sin(p.angle)*x+Math.cos(p.angle)*z});return convexHull(points)}
// Anillo dorado de selección alrededor de un contorno convexo local.
function selectionRing(hull,y=.03){const c=hull.reduce((a,p)=>({x:a.x+p.x/hull.length,z:a.z+p.z/hull.length}),{x:0,z:0}),out=hull.map(p=>{const dx=p.x-c.x,dz=p.z-c.z,l=Math.hypot(dx,dz)||1;return {x:p.x+dx/l*.09,z:p.z+dz/l*.09}}),shape=new THREE.Shape(out.map(p=>new THREE.Vector2(p.x,p.z)));shape.holes.push(new THREE.Path(hull.map(p=>new THREE.Vector2(p.x,p.z)).reverse()));const g=new THREE.ShapeGeometry(shape);g.rotateX(Math.PI/2);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xc9a13b,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.95}));m.position.y=y;m.renderOrder=95;m.visible=false;m.name='Selección';m.userData.noExport=true;m.userData.selectionRing=true;return m}
function validate(s){
 if(!s||s.version!==1||!['inside','outside'].includes(s.extent)||!Array.isArray(s.tables)||s.tables.length>100)throw Error('Archivo de distribución no válido');
 const venue=s.venue??'encanto';if(typeof venue!=='string'||!Object.prototype.hasOwnProperty.call(JCHVenues.names,venue))throw Error('Salón no válido');
 for(const [k,min,max] of [['stageH',.1,1.5],['rampL',2,7],['floorX',0,40],['floorZ',0,60]])if(!Number.isFinite(s[k])||s[k]<min||s[k]>max)throw Error('Medida no válida: '+k);
 // Salones con pista fija (arquitectura) aceptan e ignoran las medidas editables de archivos anteriores.
 const fixed=!!JCHVenues.metrics({...JCHVenues.defaults(venue),venue}).fixedFloor;
 const extra={};if(venue==='espejos'){if(s.extent!=='inside')throw Error('Espejos tiene un recinto cerrado');for(const [k,min,max,fallback] of [['hallW',12,24,16],['hallD',18,40,28],['floorW',2,10,5.8],['floorD',2,16,12]]){const v=s[k]??fallback;if(!fixed&&(!Number.isFinite(v)||v<min||v>max))throw Error('Medida no válida: '+k);if(!fixed)extra[k]=v}}
 let venueOptions;if(s.venueOptions!==undefined)venueOptions=normalizeVenueOptions(venue,s.venueOptions);
 const m=JCHVenues.metrics({...s,venue,...extra,...(venueOptions?{venueOptions}:{})}),tables=s.tables.map(normalizeTable),ids=new Set();for(const t of tables){if(ids.has(t.id))throw Error('ID de mesa duplicado');if(t.x>m.W||t.z>m.D)throw Error('La mesa queda fuera de las coordenadas del salón');ids.add(t.id)}
 const angle=s.floorAngle===undefined?0:s.floorAngle;if(!Number.isFinite(angle)||Math.abs(angle)>3600)throw Error('Ángulo de pista no válido');
 if(!fixed){const b=floorBounds(angle,{...s,venue,...extra});if(s.floorX<m.minX+b.x-1e-6||s.floorX>m.W-b.x+1e-6||s.floorZ<b.z-1e-6||s.floorZ>m.D-b.z+1e-6)throw Error(venue==='espejos'?'La pista debe quedar dentro del salón':'La pista debe quedar dentro del área de pasto')}
 const out={version:1,venue,extent:s.extent,stageH:s.stageH,rampL:s.rampL,floorX:s.floorX,floorZ:s.floorZ,floorAngle:normalizeAngle(angle),...extra,tables};
 if(s.props!==undefined){if(!Array.isArray(s.props)||s.props.length>200)throw Error('Se admiten hasta 200 objetos');const pids=new Set();out.props=s.props.map(normalizeProp);for(const p of out.props){if(pids.has(p.id))throw Error('ID de objeto duplicado');pids.add(p.id)}}
 if(s.decor!==undefined&&s.decor!==null)out.decor=normalizeDecor(s.decor);
 if(venueOptions)out.venueOptions=venueOptions;
 return out;
}
// Campos opcionales del layout; al restaurar un archivo hay que borrarlos antes de copiar el nuevo.
const OPTIONAL_LAYOUT_KEYS=['hallW','hallD','floorW','floorD','props','decor','venueOptions'];
function normalizeAngle(a){return Math.round(((a%360)+360)%360*100)/100}
function floorBounds(angle,layout=JCHVenues.defaults()){const a=THREE.MathUtils.degToRad(angle),m=JCHVenues.metrics(layout);return {x:Math.abs(Math.cos(a))*m.floorW/2+Math.abs(Math.sin(a))*m.floorD/2,z:Math.abs(Math.sin(a))*m.floorW/2+Math.abs(Math.cos(a))*m.floorD/2}}
function exportGLB(model,state,groups={}){
model.updateMatrixWorld(true);let chunks=[],offset=0;const data={asset:{version:'2.0',generator:JCHVenues.names[state.venue||'encanto']+', escala en metros'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}],buffers:[{byteLength:0}],bufferViews:[],accessors:[],extras:{unit:'meters',layout:{...state,tables:state.tables.map(t=>({...t}))},tableLayout:state.tables.map(t=>({...t})),danceFloorPlacement:{x:state.floorX,z:state.floorZ,angleDegrees:state.floorAngle},venue:state.venue||'encanto',confirmedDimensions:state.venue==='espejos'?{}:{venue:[state.extent==='inside'?20:23,20],danceFloor:[7.3,5],stage:[3,20]},estimatedDimensions:state.venue==='espejos'?{venue:[state.hallW,state.hallD],danceFloor:[state.floorW,state.floorD]}:{},approximate:state.venue==='espejos'?['all architectural dimensions','levels','object positions','mirror reflections']:['stage height','ramp dimensions','roof','entry dimensions','object positions']}};const mm=new Map(),tm=new Map();
function bytesView(bytes,target){const copy=new Uint8Array((bytes.length+3)&~3);copy.set(bytes);const entry={buffer:0,byteOffset:offset,byteLength:bytes.length};if(target)entry.target=target;const id=data.bufferViews.push(entry)-1;chunks.push(copy);offset+=copy.length;return id}
function arr(a,type,count,min,max){let bv=bytesView(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),34962),ac={bufferView:bv,componentType:5126,count,type};if(min)ac.min=min;if(max)ac.max=max;return data.accessors.push(ac)-1}
// mask: la textura es un alphaMap (gris); se escribe como blanco con canal alfa para usarla con alphaMode MASK.
// Las texturas opacas grandes (fotos, objetos GLB) van en JPEG: pesan y tardan mucho menos que en PNG.
function tex(map,mask=false,alpha=false){const key=map.uuid+(mask?'|m':alpha?'|a':'');if(tm.has(key))return tm.get(key);const img=map.image;if(!img||!img.width||img.data)return null;const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d',{willReadFrequently:mask});try{ctx.drawImage(img,0,0);if(mask){const d=ctx.getImageData(0,0,c.width,c.height),a=d.data;for(let i=0;i<a.length;i+=4){const v=a[i+1];a[i]=a[i+1]=a[i+2]=255;a[i+3]=v}ctx.putImageData(d,0,0)}}catch{return null}const mime=!mask&&!alpha&&img.width*img.height>=262144?'image/jpeg':'image/png',encoded=c.toDataURL(mime,.9).split(',')[1],str=atob(encoded),bytes=new Uint8Array(str.length);for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);let view=bytesView(bytes),imageIndex=data.images.push({bufferView:view,mimeType:mime})-1;let index=data.textures.push({sampler:0,source:imageIndex})-1;tm.set(key,index);return index}
// Recorre el modelo y escribe cada malla. Las mallas instanciadas (vajilla, flores) se expanden
// y se agrupan por color de instancia; lo marcado con userData.noExport (selección) no se exporta.
const espejos=state.venue==='espejos';
const skipped=o=>{for(let p=o;p;p=p.parent)if(p.userData.noExport||/^Cargando /.test(p.name||''))return true;return false};
function flip(g){for(const attr of Object.values(g.attributes)){for(let i=0;i<attr.count;i+=3){for(let j=0;j<attr.itemSize;j++){let a=(i+1)*attr.itemSize+j,b=(i+2)*attr.itemSize+j,v=attr.array[a];attr.array[a]=attr.array[b];attr.array[b]=v}}}}
function materialIndex(o,mi,tint){const key=tint?mi.uuid+'|'+tint.getHexString():mi.uuid;if(mm.has(key))return mm.get(key);let c=(mi.color||new THREE.Color(0xffffff)).clone();if(tint)c.multiply(tint);let parent=o;while(parent&&parent.userData.tableId===undefined)parent=parent.parent;const table=parent&&state.tables.find(t=>t.id===parent.userData.tableId);if(table&&mi===parent.userData.topMaterial)c=new THREE.Color(table.tableColor);let m={name:o.name||'Material',pbrMetallicRoughness:{baseColorFactor:[c.r,c.g,c.b,mi.opacity??1],metallicFactor:mi.metalness??0,roughnessFactor:mi.roughness??.85},doubleSided:!(espejos&&/^Exterior/.test(o.name))};if(mi.transparent)m.alphaMode='BLEND';if(mi.emissive)m.emissiveFactor=mi.emissive.clone().multiplyScalar(mi.emissiveIntensity??1).toArray();// Material sin iluminación (paisaje de los ventanales): su textura va como emisiva y el color base en negro,
 // así el visor lo muestra tal cual, sin lavarlo con las luces de la escena.
 if(mi.isMeshBasicMaterial){m.emissiveFactor=c.toArray();m.pbrMetallicRoughness.roughnessFactor=1;if(mi.map){const index=tex(mi.map);if(index!==null){m.emissiveTexture={index};m.pbrMetallicRoughness.baseColorFactor=[0,0,0,mi.opacity??1]}}}if(mi.name)m.name=mi.name;const cut=mi.alphaTest>0&&!mi.transparent;if(mi.map){let index=tex(mi.map,false,cut||mi.transparent);if(index!==null)m.pbrMetallicRoughness.baseColorTexture={index}}else if(mi.alphaMap){let index=tex(mi.alphaMap,true);if(index!==null)m.pbrMetallicRoughness.baseColorTexture={index}}if(cut){m.alphaMode='MASK';m.alphaCutoff=mi.alphaTest}mm.set(key,data.materials.length);data.materials.push(m);return mm.get(key)}
// tints: un color por parte (instancias con color propio). Se escribe como COLOR_0 por vértice, de modo que
// todas las instancias de un material viajan en una sola malla sin importar cuántos tonos tengan.
function emit(o,mi,parts,tints){const list=[],tl=[];parts.forEach((g,i)=>{if(g.attributes.position&&g.attributes.normal){list.push(g);if(tints)tl.push(tints[i])}});if(!list.length)return;const count=list.reduce((n,g)=>n+g.attributes.position.count,0),pos=new Float32Array(count*3),nor=new Float32Array(count*3),tmap=mi.map||mi.alphaMap,hasUV=!!(tmap&&list.every(g=>g.attributes.uv)),uvs=hasUV?new Float32Array(count*2):null,col=tints?new Float32Array(count*3):null;let k=0;list.forEach((g,gi)=>{const n=g.attributes.position.count;pos.set(g.attributes.position.array,k*3);nor.set(g.attributes.normal.array,k*3);if(uvs)uvs.set(g.attributes.uv.array,k*2);if(col){const t=tl[gi];for(let v=k;v<k+n;v++){col[v*3]=t.r;col[v*3+1]=t.g;col[v*3+2]=t.b}}k+=n;g.dispose()});
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<count;i++)for(let j=0;j<3;j++){let v=pos[i*3+j];min[j]=Math.min(min[j],v);max[j]=Math.max(max[j],v)}let attributes={POSITION:arr(pos,'VEC3',count,min,max),NORMAL:arr(nor,'VEC3',count)};if(uvs){const flipY=tmap.flipY!==false;for(let i=0;i<count;i++){uvs[i*2]*=tmap.repeat.x;uvs[i*2+1]=flipY?1-uvs[i*2+1]*tmap.repeat.y:uvs[i*2+1]*tmap.repeat.y}attributes.TEXCOORD_0=arr(uvs,'VEC2',count)}if(col)attributes.COLOR_0=arr(col,'VEC3',count);
 let mesh=data.meshes.push({name:o.name||'Elemento',primitives:[{attributes,material:materialIndex(o,mi,null)}]})-1,node=data.nodes.push({name:o.name||'Elemento',mesh,extras:{category:(espejos&&groups.roofGroup?hasParent(o,groups.roofGroup):/Cubierta|Techo/i.test(o.name))?'roof':/Muro de fondo|Mural de fondo/.test(o.name)?'wall':espejos&&/^Exterior/.test(o.name)?'backdrop':'main'}})-1;data.scenes[0].nodes.push(node)}
function placed(source,matrix){const g=source.clone().applyMatrix4(matrix);if(matrix.determinant()<0)flip(g);return g}
// Las flores tienen cientos de instancias por mesa. Para que el GLB del visor no crezca sin límite,
// por encima de ~250 000 vértices se conserva una fracción uniforme de esas instancias.
const DENSE=30,BUDGET=groups.denseBudget??250000;let dense=0;model.traverse(o=>{if(o.isInstancedMesh&&o.count>DENSE&&!skipped(o))dense+=o.count*(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)});const keepRatio=Math.min(1,BUDGET/Math.max(1,dense));
// Los GLB optimizados (meshopt) traen atributos cuantizados (Int16/Uint16 normalizados). Antes de
// transformarlos hay que pasarlos a flotantes: aplicar una matriz sobre enteros destruye la malla.
function floats(g){for(const k of Object.keys(g.attributes)){const a=g.attributes[k];if(a.array instanceof Float32Array&&!a.isInterleavedBufferAttribute)continue;const n=a.itemSize,out=new Float32Array(a.count*n);for(let i=0;i<a.count;i++){out[i*n]=a.getX(i);if(n>1)out[i*n+1]=a.getY(i);if(n>2)out[i*n+2]=a.getZ(i);if(n>3)out[i*n+3]=a.getW(i)}g.setAttribute(k,new THREE.BufferAttribute(out,n))}return g}
const quantized=g=>Object.values(g.attributes).some(a=>!(a.array instanceof Float32Array)||a.isInterleavedBufferAttribute);
model.traverse(o=>{if(!o.isMesh||!o.geometry||skipped(o))return;let source=o.geometry.index?o.geometry.toNonIndexed():o.geometry;if(quantized(source))source=floats(source===o.geometry?source.clone():source);const mi=Array.isArray(o.material)?o.material[0]:o.material;
 if(o.isInstancedMesh){const parts=[],tints=o.instanceColor?[]:null,m=new THREE.Matrix4(),c=new THREE.Color(),ratio=o.count>DENSE?keepRatio:1;for(let i=0;i<o.count;i++){if(ratio<1&&Math.floor((i+1)*ratio)===Math.floor(i*ratio))continue;o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);parts.push(placed(source,m));if(tints){o.getColorAt(i,c);tints.push(c.clone())}}emit(o,mi,parts,tints)}
 else emit(o,mi,[placed(source,o.matrixWorld)],null);
 if(source!==o.geometry)source.dispose()});
data.buffers[0].byteLength=offset;let json=new TextEncoder().encode(JSON.stringify(data)),jlen=(json.length+3)&~3,total=12+8+jlen+8+offset,buf=new ArrayBuffer(total),v=new DataView(buf);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,total,true);v.setUint32(12,jlen,true);v.setUint32(16,0x4e4f534a,true);let jb=new Uint8Array(buf,20,jlen);jb.fill(32);jb.set(json);let bo=20+jlen;v.setUint32(bo,offset,true);v.setUint32(bo+4,0x004e4942,true);let pos=bo+8;for(const c of chunks){new Uint8Array(buf,pos,c.length).set(c);pos+=c.length}return buf}
function hasParent(o,p){while(o){if(o===p)return true;o=o.parent}return false}

// Crea el salón con mesas, montaje y objetos. Lo usan el editor (options.live: dibuja directamente
// sobre el layout que edita, con etiquetas flotantes) y el visor/exportación (copia validada).
function createVenue(layout,options={}){
 const checked=validate(layout),state=options.live?layout:checked,scene=options.scene||new THREE.Scene();
 let model,roofGroup,dimGroup,tableGroup,propGroup,floorGroup,floorDims,floorSelection,selected=null;
 const materials={},sharedBox=SHARED.box,sharedRound=SHARED.round,chairGeometry=SHARED.chair,quality=()=>options.quality||(options.live&&state.tables.length<=12?'alta':'media');
 const flushTables=()=>{},updateStatus=()=>{};
 // Estilo efectivo de montaje de una mesa, o null si no hay montaje (o está oculto).
function tableStyle(t){const D=window.JCHDecor;if(!D||!state.decor||state.decor.oculto)return null;try{return D.merge(state.decor,t.decor)}catch(e){console.warn(e);return null}}
function makeTable(t){
 const group=new THREE.Group(),name=tableName(state,t);group.position.set(t.x,JCHVenues.surface(state,t.x,t.z,t.piso||0),t.z);group.rotation.y=THREE.MathUtils.degToRad(t.angle);group.userData.tableId=t.id;group.name='Mesa '+name;
 const style=tableStyle(t),cloth=!!(style&&style.mantel.on);
 const topMat=mat(t.tableColor),chairMat=mat(t.chairColor,{roughness:.45}),cushionMat=mat(t.cushionColor);group.userData.topMaterial=topMat;group.userData.materials=[topMat,chairMat,cushionMat];
 // Con mantel no se dibuja la tapa (la cubre la tela) ni las patas si la caída llega al piso.
 const legs=!cloth||style.mantel.caida!=='piso';
 if(t.shape==='round'){if(!cloth){const top=new THREE.Mesh(sharedRound,topMat);top.position.y=t.tableHeight;top.scale.set(t.w,1,t.w);top.name='Mesa redonda';top.castShadow=true;top.receiveShadow=true;group.add(top)}if(legs)box(.12,t.tableHeight-.035,.12,0,(t.tableHeight-.035)/2,0,materials.steel,group)}else{if(!cloth)box(t.w,.07,t.d,0,t.tableHeight,0,topMat,group,'Mesa '+t.shape);if(legs)for(const x of [-t.w*.4,t.w*.4])for(const z of [-t.d*.36,t.d*.36])box(.07,t.tableHeight-.035,.07,x,(t.tableHeight-.035)/2,z,materials.steel,group)}
 const chairs=chairLayout(t);chairs.forEach((p,i)=>{const chair=new THREE.Group();chair.name='Silla Tiffany '+(i+1);chair.userData.chairIndex=i;chair.position.set(p.x,0,p.z);chair.rotation.y=p.angle;chair.scale.set(t.chairWidth/.42,1,t.chairDepth/.42);const frame=new THREE.Mesh(chairGeometry,chairMat);frame.name='Estructura Tiffany';frame.castShadow=true;chair.add(frame);box(.4,.06,.4,0,.45,0,cushionMat,chair,'Cojín Tiffany');group.add(chair)});
 if(style){
  // El montaje se diseña en coordenadas normales; el salón está espejado en Z, así que va en un
  // envoltorio con scale.z=-1 y las sillas se convierten a ese sistema.
  const wrap=new THREE.Group();wrap.scale.z=-1;wrap.name='Montaje';wrap.userData.decorWrap=true;group.add(wrap);let info=null;
  try{const d=JCHDecor.build(t,style,{chairs:chairs.map(p=>({x:p.x,z:-p.z,angle:Math.PI-p.angle})),quality:quality()});wrap.add(d);info=d.userData.decor||null}catch(e){console.warn('Montaje no disponible',e)}
  if(style.numero.on){const centro=style.centro.on&&style.centro.tipo!=='ninguno',top=info?.topY??t.tableHeight+.035;if(centro){const s=info?.numberSlot||{x:0,z:.3};addTentCard(wrap,name,s.x||0,top,s.z||0,group)}else addTableBadge(wrap,t,name,top+.004,group)}
 }else addTableBadge(group,t,name);
 if(options.labels){const tag=label(name+(t.label?' · '+t.label:''),0,Math.max(1.23,t.tableHeight+.4),0,.3,'#304b37',group);tag.userData.tableLabel=true;tag.visible=options.showLabels?!!options.showLabels():true}
 const ring=selectionRing(tableHull(t));group.add(ring);ring.visible=isSelected('table',t.id);
 tableGroup.add(group);return group;
}
function makeProp(p){
 const P=window.JCHProps;if(!P||!P.byId(p.type))return null;let g;try{g=P.build(p)}catch(e){console.warn(e);return null}
 g.position.set(p.x,JCHVenues.surface(state,p.x,p.z,p.piso||0),p.z);g.rotation.y=THREE.MathUtils.degToRad(p.angle||0);g.userData.propId=p.id;
 const f=P.footprint(p),ring=selectionRing([{x:-f.w/2,z:-f.d/2},{x:f.w/2,z:-f.d/2},{x:f.w/2,z:f.d/2},{x:-f.w/2,z:f.d/2}]);g.add(ring);ring.visible=isSelected('prop',p.id);
 propGroup.add(g);return g;
}
function isSelected(kind,id){const s=options.selection?.();return !!s&&s.kind===kind&&s.id===id}
function disposeTable(g){g.traverse(o=>{if(o.userData.decorWrap)for(const c of o.children)if(c.name==='Montaje de mesa')window.JCHDecor?.dispose(c);if(o.isSprite){o.material.map?.dispose();o.material.dispose()}if(o.userData.selectionRing){o.geometry.dispose();o.material.dispose()}});for(const m of g.userData.materials||[]){m.map?.dispose();m.dispose()}}
function disposeProp(g){if(window.JCHProps)JCHProps.dispose(g)}
// Redibuja sólo las mesas u objetos indicados (todos si no se indica ninguno).
function rebuild(group,list,key,make,dispose,ids){const wanted=ids?new Set(ids):null;for(const g of [...group.children])if(!wanted||wanted.has(g.userData[key])){dispose(g);group.remove(g)}for(const v of list)if(!wanted||wanted.has(v.id))make(v);group.updateMatrixWorld(true)}
function rebuildTables(ids){rebuild(tableGroup,state.tables,'tableId',makeTable,disposeTable,ids)}
function rebuildProps(ids){rebuild(propGroup,state.props||[],'propId',makeProp,disposeProp,ids)}
function setSelection(){for(const g of tableGroup.children)for(const o of g.children)if(o.userData.selectionRing)o.visible=isSelected('table',g.userData.tableId);for(const g of propGroup.children)for(const o of g.children)if(o.userData.selectionRing)o.visible=isSelected('prop',g.userData.propId)}
// Espera a que los modelos GLB de los objetos terminen de cargar (o 12 s como máximo).
function settled(timeout=12000){return new Promise(resolve=>{const start=performance.now();const pending=()=>{let n=0;propGroup.traverse(o=>{if(/^Cargando /.test(o.name||''))n++});model.traverse(o=>{const m=o.material;if(!m||Array.isArray(m))return;for(const k of ['map','alphaMap']){const t=m[k];if(t&&!t.isCanvasTexture&&!t.isDataTexture&&!(t.image&&(t.image.width||t.image.data)))n++}});return n};const tick=()=>{if(!pending()||performance.now()-start>timeout)resolve();else setTimeout(tick,120)};tick()})}
function mat(color,other={}){return new THREE.MeshStandardMaterial({color,roughness:.85,...other})}
const C={grass:0x648044,stone:0xe5e3d7,stage:0xa87757,cream:0xf2f0e7,white:0xeceee7,red:0xb52b39,teal:0x1693a3,yellow:0xefd535,dark:0x252a2b,steel:0xe8e9df};
function texture(kind){const c=document.createElement('canvas');c.width=c.height=512;let g=c.getContext('2d');let seed=38;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};if(kind==='grass'){g.fillStyle='#5b793f';g.fillRect(0,0,512,512);for(let i=0;i<26000;i++){let v=rand();g.strokeStyle=v>.5?'rgba(170,180,100,.2)':'rgba(36,57,27,.23)';g.beginPath();let x=rand()*512,y=rand()*512;g.moveTo(x,y);g.lineTo(x+rand()*3-1.5,y-2-rand()*5);g.stroke()}}else{g.fillStyle='#dddccf';g.fillRect(0,0,512,512);for(let row=0;row<9;row++){for(let col=-1;col<8;col++){let x=col*75+(row%2?30:0),y=row*60;g.fillStyle=['#484b46','#636760','#757871','#525751'][Math.floor(rand()*4)];g.beginPath();g.moveTo(x+5,y+5);g.lineTo(x+67,y+2+rand()*8);g.lineTo(x+72,y+47);g.lineTo(x+40,y+57);g.lineTo(x+3,y+49);g.closePath();g.fill()}}}let t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.repeat.set(kind==='grass'?8:7,kind==='grass'?8:2);return t}
function box(w,h,d,x,y,z,m,parent=model,name=''){let o=new THREE.Mesh(sharedBox,m);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;o.name=name;parent.add(o);return o}
function beam(a,b,r,m,parent=model){a=new THREE.Vector3(...a);b=new THREE.Vector3(...b);let o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,a.distanceTo(b),8),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.sub(a).normalize());o.castShadow=true;parent.add(o);return o}
function label(text,x,y,z,size=1,color='#3b5041',parent=dimGroup){const c=document.createElement('canvas');c.width=1024;c.height=160;const g=c.getContext('2d');g.fillStyle='rgba(250,250,242,.94)';g.fillRect(0,0,1024,160);g.fillStyle=color;g.font='500 66px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(text,512,84);let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const o=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false}));o.position.set(x,y,z);o.scale.set(size*5.4,size*.84,1);o.renderOrder=100;parent.add(o);return o}
function line(a,b,color=0x3d5140,parent=dimGroup){let g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a),new THREE.Vector3(...b)]);parent.add(new THREE.Line(g,new THREE.LineBasicMaterial({color})))}
function dim(a,b,text,pos,parent=dimGroup){line(a,b,0x3d5140,parent);const along=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();let cross=new THREE.Vector3(-along.z,0,along.x).multiplyScalar(.17);for(const p of [a,b])line([p[0]+cross.x,p[1],p[2]+cross.z],[p[0]-cross.x,p[1],p[2]-cross.z],0x3d5140,parent);label(text,...pos,1,'#3b5041',parent)}
function archBoard(x,z){const sh=new THREE.Shape();sh.moveTo(-1.95,0);sh.lineTo(-1.95,3.8);sh.lineTo(1.95,3.8);sh.lineTo(1.95,0);sh.lineTo(1.35,0);sh.lineTo(1.35,1.0);sh.quadraticCurveTo(1.35,2.05,.55,2.05);sh.lineTo(-.55,2.05);sh.quadraticCurveTo(-1.35,2.05,-1.35,1);sh.lineTo(-1.35,0);sh.closePath();let o=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.12,bevelEnabled:false}),materials.teal);o.position.set(x,1.2,z);o.name='Arco decorativo de trajinera';model.add(o);beam([x-1.95,1.2,z-.02],[x-1.95,5,z-.02],.06,materials.yellow);beam([x+1.95,1.2,z-.02],[x+1.95,5,z-.02],.06,materials.yellow);beam([x-1.95,5,z-.02],[x+1.95,5,z-.02],.06,materials.yellow);
const c=document.createElement('canvas');c.width=1024;c.height=180;let ctx=c.getContext('2d');ctx.fillStyle='#166c80';ctx.fillRect(0,0,1024,180);ctx.strokeStyle='#e5c834';ctx.lineWidth=18;ctx.strokeRect(7,7,1010,166);ctx.fillStyle='#f6f0dd';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 69px Georgia';ctx.fillText('XOCHIMILCO MÁGICO',512,95);let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;let s=new THREE.Mesh(new THREE.PlaneGeometry(3.6,.65),new THREE.MeshStandardMaterial({map:t,side:THREE.DoubleSide}));s.position.set(x,4.62,z-.04);s.rotation.y=0;model.add(s);
const c2=document.createElement('canvas');c2.width=1024;c2.height=250;let q=c2.getContext('2d');q.fillStyle='#578258';q.fillRect(0,0,1024,250);q.fillStyle='#faf2d4';q.font='bold 160px Georgia';q.textAlign='center';q.textBaseline='middle';q.fillText('AMELIA',512,137);let t2=new THREE.CanvasTexture(c2);t2.colorSpace=THREE.SRGBColorSpace;s=new THREE.Mesh(new THREE.PlaneGeometry(2.65,.72),new THREE.MeshStandardMaterial({map:t2,side:THREE.DoubleSide}));s.position.set(x,3.75,z-.045);s.rotation.y=0;model.add(s);}
function foliage(x,z,h=2.2){let g=new THREE.Group();g.position.set(x,0,z);model.add(g);box(.25,h,.25,0,h/2,0,materials.wood,g);let o=new THREE.Mesh(new THREE.IcosahedronGeometry(.9,1),materials.leaf);o.scale.set(1,h*.58,1);o.position.y=h*.77;g.add(o)}
function ramp(){let z1=18-state.rampL,z2=18,x1=3,x2=4.4,h=state.stageH;let pts=[x1,0,z1,x2,0,z1,x1,h,z2,x2,h,z2,x1,0,z2,x2,0,z2];let ix=[0,2,1,1,2,3,0,4,2,1,3,5,2,4,3,3,4,5,0,1,4,1,5,4];let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(ix);g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1,0,1,1,1],2));g.computeVertexNormals();let o=new THREE.Mesh(g,materials.grass);o.castShadow=true;o.receiveShadow=true;o.name='Rampa lateral izquierda aproximada';model.add(o);box(1.4,h,1.2,3.7,h/2,18.6,materials.stage);for(const x of [3.05,4.35]){beam([x,.85,z1],[x,h+.85,z2],.035,materials.steel);for(let i=0;i<4;i++){let t=i/3,z=z1+(z2-z1)*t,base=h*t;beam([x,base,z],[x,base+.85,z],.025,materials.steel)}}}
function build(){flushTables();model=new THREE.Group();model.scale.z=-1;scene.add(model);roofGroup=new THREE.Group();dimGroup=new THREE.Group();tableGroup=new THREE.Group();tableGroup.name='Mesas';propGroup=new THREE.Group();propGroup.name='Objetos';model.add(roofGroup,dimGroup,tableGroup,propGroup);if(state.venue==='espejos'){({floorGroup,floorDims,floorSelection}=JCHVenues.buildEspejos({s:state,model,roofGroup,dimGroup,tableGroup,propGroup,mat,box,beam,label,dim,makeTable,makeProp}));roofGroup.visible=!!options.roof;dimGroup.visible=!!options.dimensions;
 // El constructor del salón puede o no dibujar mesas y objetos; se completa lo que falte.
 if(!tableGroup.children.length)state.tables.forEach(makeTable);if(!propGroup.children.length)(state.props||[]).forEach(makeProp);return}const W=state.extent==='inside'?20:23,cx=(W+3)/2;
box(W,.3,20,W/2,-.18,10,materials.base,model,'Base '+W+' × 20 m');box(W-3,.045,20,(W+3)/2,.012,10,materials.grass,model,'Pasto');box(3,state.stageH,20,1.5,state.stageH/2,10,materials.stage,model,'Escenario 3 × 20 m');box(.1,state.stageH+.12,20,3,state.stageH/2,10,materials.stone);box(.2,.8,20,W-.1,.4,10,materials.stone);box(.2,.8,20,.1,.4,10,materials.stone);box(W,3.35,.22,W/2,1.67,20.08,materials.cream,model,'Muro de fondo');
const mural=new THREE.Mesh(new THREE.PlaneGeometry(W-3.4,2.8),materials.mural);mural.position.set((W+3)/2,1.58,19.945);mural.rotation.y=0;mural.name='Mural de fondo';model.add(mural);
for(let x=4;x<W-.7;x+=1.25){box(.6,.34,.5,x,.18,19.55,materials.wood);let p=new THREE.Mesh(new THREE.ConeGeometry(.31,.78,6),materials.leaf);p.position.set(x,.72,19.55);model.add(p)}
floorGroup=new THREE.Group();floorGroup.name='Pista móvil';floorGroup.userData.isFloor=true;model.add(floorGroup);floorDims=new THREE.Group();dimGroup.add(floorDims);
box(7.3,.12,5,0,.1,0,materials.floor,floorGroup,'Pista 7.30 × 5.00 m');for(let i=1;i<5;i++)line([-3.65+i*7.3/5,.164,-2.5],[-3.65+i*7.3/5,.164,2.5],0xc3c6bc,floorGroup);for(let i=1;i<4;i++)line([-3.65,.164,-2.5+i*1.25],[3.65,.164,-2.5+i*1.25],0xc3c6bc,floorGroup);
for(let i=0;i<12;i++)box(.61,.045,.035,-3.65+i*.61+.305,.093,-2.52,[materials.red,materials.teal,materials.floor][i%3],floorGroup);
floorSelection=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(7.36,.15,5.06)),new THREE.LineBasicMaterial({color:0xb89737,depthTest:false}));floorSelection.position.y=.11;floorSelection.renderOrder=90;floorGroup.add(floorSelection);
dim([-3.65,.23,-3],[3.65,.23,-3],'7.30 m',[0,.85,-3.15],floorDims);dim([4.1,.23,-2.5],[4.1,.23,2.5],'5.00 m',[4.5,.9,0],floorDims);label('PISTA',0,.6,0,.7,'#3b5041',floorDims);updateFloorTransform();ramp();
// Speakers at the rear end of the left stage, as in the reference.
box(.65,1.2,.6,1.1,state.stageH+.6,16.4,materials.dark,model,'Bocina');box(.65,1.2,.6,2.1,state.stageH+.6,18.7,materials.dark);beam([.65,state.stageH,17.6],[.65,3.4,17.6],.055,materials.steel);beam([2.4,state.stageH,17.6],[2.4,3.4,17.6],.055,materials.steel);beam([.65,3.4,17.6],[2.4,3.4,17.6],.055,materials.steel);
// Open tent structure. Roof is hidden by default for event layout.
const eave=3.8,ridge=6.3;for(const z of [.1,5,10,15,19.9]){for(const x of [.18,W-.18]){box(.22,eave,.22,x,eave/2,z,materials.steel,roofGroup);beam([x,eave,z],[W/2,ridge,z],.065,materials.steel,roofGroup)}beam([0,eave,z],[W,eave,z],.045,materials.steel,roofGroup);beam([W*.3,eave,z],[W/2,ridge,z],.033,materials.steel,roofGroup);beam([W*.7,eave,z],[W/2,ridge,z],.033,materials.steel,roofGroup)}beam([W/2,ridge,0],[W/2,ridge,20],.065,materials.steel,roofGroup);
for(let side=0;side<2;side++){let a=side?W:0;let geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([a,eave,0,W/2,ridge,0,a,eave,20,W/2,ridge,20],3));geo.setIndex([0,1,2,1,3,2]);geo.computeVertexNormals();let o=new THREE.Mesh(geo,materials.roof);o.name='Cubierta a dos aguas aproximada';roofGroup.add(o)}
for(const x of [W*.27,W*.73])for(const z of [5,14]){beam([x,4.5,z],[x,3.05,z],.018,materials.dark,roofGroup);let wheel=new THREE.Mesh(new THREE.TorusGeometry(.65,.045,6,24),materials.dark);wheel.rotation.x=Math.PI/2;wheel.position.set(x,3.05,z);roofGroup.add(wheel);for(let a=0;a<Math.PI*2;a+=Math.PI/6)beam([x,3.05,z],[x+Math.cos(a)*.65,3.05,z+Math.sin(a)*.65],.012,materials.dark,roofGroup)}
// Trajinera-themed entry bridge outside the measured square. No car.
box(3,.07,5.8,cx,0,-2.9,materials.terracotta,model,'Pasillo de acceso aproximado');for(const x of [cx-1.65,cx+1.65]){box(.24,.4,4.8,x,.2,-2.6,materials.red);for(const z of [-.7,-4.6]){box(.12,3.6,.12,x,1.8,z,materials.yellow);box(.38,.25,.6,x,.52,z,materials.red);let plant=new THREE.Mesh(new THREE.IcosahedronGeometry(.27,1),materials.leaf);plant.position.set(x,.83,z);model.add(plant)}beam([x,3.6,-.7],[x,3.6,-4.6],.04,materials.teal)}archBoard(cx,-4.7);foliage(cx-4.1,-2.5,3.3);foliage(cx+4.1,-2.5,3.3);box(4,.035,5,cx-4.15,-.015,-2.5,materials.grass);box(4,.035,5,cx+4.15,-.015,-2.5,materials.grass);
dim([0,.07,-.6],[W,.07,-.6],W.toFixed(0)+' m',[W/2,.65,-.9]);dim([W+.7,.07,0],[W+.7,.07,20],'20 m',[W+1.1,.65,10]);label('ESCENARIO · 20 × 3 m',1.5,state.stageH+1.0,9,1.2);label('RAMPA',4.1,state.stageH+1.1,17.1,.65);label('ENTRADA',cx,.65,-6.2,.9);roofGroup.visible=!!options.roof;dimGroup.visible=!!options.dimensions;
state.tables.forEach(makeTable);(state.props||[]).forEach(makeProp);updateStatus();}
function updateFloorTransform(){for(const group of [floorGroup,floorDims]){group.position.set(state.floorX,0,state.floorZ);group.rotation.y=THREE.MathUtils.degToRad(state.floorAngle);group.updateMatrixWorld(true)}floorSelection.visible=selected==='floor'}
for(const [k,v]of Object.entries(C))materials[k]=mat(v);materials.base=mat(0xc0c6b0);materials.wood=mat(0x9a7052);materials.leaf=mat(0x416035);materials.floor=mat(0xf4f3ea);materials.chair=mat(0xf6f1df);materials.terracotta=mat(0xb66d56);materials.grass=mat(0xffffff,{map:texture('grass')});materials.stone=mat(C.stone,{map:texture('stone')});materials.roof=mat(0xf1f0e8,{side:THREE.DoubleSide});materials.mural=mat(0x6f8a57,{side:THREE.DoubleSide});materials.mural.map=muralTexture;materials.mural.color.set(0xffffff);
 build();model.updateMatrixWorld(true);
 // Libera lo propio de esta instancia. Mesas, montaje y objetos tienen su propia liberación;
 // los recursos marcados userData.shared (GLB, texturas, geometrías comunes) se conservan.
 function dispose(){for(const g of [...tableGroup.children]){disposeTable(g);tableGroup.remove(g)}for(const g of [...propGroup.children]){disposeProp(g);propGroup.remove(g)}const photos=Object.values(JCHVenues.photos||{}),geoms=new Set(),mats=new Set(),maps=new Set();model.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)geoms.add(o.geometry);if(o.material){for(const m of (Array.isArray(o.material)?o.material:[o.material])){if(m.userData.shared)continue;mats.add(m);if(m.map&&!m.map.userData.shared&&m.map!==muralTexture&&!photos.includes(m.map))maps.add(m.map)}}});for(const m of Object.values(materials))if(!m.userData.shared)mats.add(m);geoms.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());model.userData.reflectionTarget?.dispose();scene.remove(model)}
 return {model,roofGroup,dimGroup,tableGroup,propGroup,floorGroup,floorDims,floorSelection,materials,dispose,makeTable,makeProp,rebuildTables,rebuildProps,setSelection,settled,tableStyle,glb:()=>exportGLB(model,state,{roofGroup}),layout:state};
}

function reflections(model,scene,renderer){
 const mirrored=[];model.traverse(o=>{if(o.isMesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>/^Espejo ·/.test(m.name)))mirrored.push(o)});if(!mirrored.length)return;
 const rt=model.userData.reflectionTarget||(model.userData.reflectionTarget=new THREE.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter})),cam=new THREE.CubeCamera(.1,100,rt),box=new THREE.Box3().setFromObject(model),center=box.getCenter(new THREE.Vector3());cam.position.set(center.x,box.min.y+1.7,center.z);
 const saved=[];model.traverse(o=>{if(mirrored.includes(o)||o.isSprite||o===model.children.find(v=>v.type==='Group'&&v.children.some(c=>c.isLine))){saved.push([o,o.visible]);o.visible=false}});scene.updateMatrixWorld(true);const oldTarget=renderer.getRenderTarget();try{cam.update(renderer,scene);mirrored.forEach(o=>{for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(/^Espejo ·/.test(m.name)){m.envMap=rt.texture;m.envMapIntensity=.85;m.needsUpdate=true}})}finally{saved.forEach(([o,v])=>o.visible=v);renderer.setRenderTarget(oldTarget)}
}
// Entorno de estudio para reflejos (PMREM de un cuarto claro con paneles de luz). `level` atenúa su aporte de luz.
function studioEnvironment(renderer,level=1){
 const s=new THREE.Scene(),B=(r,g,b)=>new THREE.MeshBasicMaterial({color:new THREE.Color(r*level,g*level,b*level),side:THREE.BackSide});
 s.add(new THREE.Mesh(new THREE.BoxGeometry(40,18,40),[B(.62,.6,.56),B(.62,.6,.56),B(1.5,1.46,1.38),B(.26,.25,.23),B(.7,.68,.64),B(.7,.68,.64)]));
 const panel=(w,h,x,y,z,v)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(v*level,v*.97*level,v*.9*level),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 panel(16,6,-19,3,4,5);panel(10,5,19,4,-8,3.2);panel(12,4,2,8.8,0,6);panel(8,4,6,3,19,2.4);
 const pm=new THREE.PMREMGenerator(renderer),tex=pm.fromScene(s,.03).texture;pm.dispose();s.traverse(o=>{if(o.geometry){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())}});return tex;
}
window.JCHModel={studioEnvironment,createVenue,exportGLB,validate,normalizeTable,chairLayout,tableNumber,tableName,tableHull,addTableBadge,OPTIONAL_LAYOUT_KEYS,assetsReady,ready:venue=>venue==='espejos'?JCHVenues.ready(venue):assetsReady,defaultLayout:JCHVenues.defaults,floorBounds,reflections};
})();
