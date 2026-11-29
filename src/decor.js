/* JCH 3D · Montaje de mesas (mantel, camino, centro, vajilla y servilleta).
 * Script clásico: depende sólo de window.THREE (build global r160) y expone window.JCHDecor.
 * Coordenadas: locales de la mesa, origen en el centro de la mesa a nivel de piso, Y arriba, metros.
 * Todo lo repetido (flores, vajilla, cubiertos, copas) va instanciado; geometrías y texturas de canvas
 * se cachean a nivel de módulo y nunca se liberan en dispose(). */
(()=>{'use strict';
const THREE=window.THREE;
const UP=new THREE.Vector3(0,1,0);
const HEX=/^#[0-9a-f]{6}$/i;

/* ------------------------------------------------------------------------------------------
 * 1. Datos: valores por defecto, catálogo y validación
 * ---------------------------------------------------------------------------------------- */
const defaults={
 mantel:{on:true,color:'#a9c9e8',tipo:'satin',caida:'piso'},
 camino:{on:true,tipo:'seda',color:'#c9a24a',color2:'#ffffff',ancho:.38},
 centro:{on:true,tipo:'torre-flores',color:'#ffffff',color2:'#b9a0d8',follaje:'#4f7a45',metal:'plata',altura:1},
 vajilla:{on:true,tipo:'clasica',base:true,copas:2,cubiertos:true},
 servilleta:{on:true,color:'#ffffff',doblez:'abanico'},
 numero:{on:true}
};
const ENUMS={
 manteles:[['liso','Liso (tela mate)'],['satin','Satín'],['damasco','Damasco']],
 caidas:[['piso','Hasta el piso'],['media','Media caída'],['corta','Caída corta (25 cm)']],
 caminos:[['seda','Seda',false],['lentejuela','Lentejuela',false],['cuadros','Cuadros vichy',true],['rayas','Rayas',true],['yute','Yute',false],['encaje','Encaje',false]],
 centros:[['torre-flores','Torre con flores',true,true],['ramo-bajo','Ramo bajo',true,true],['esfera-flores','Esfera de flores',true,true],['candelabro','Candelabro de 5 brazos',true,true],['velas-flotantes','Velas flotantes',true,false],['arbol-cristal','Árbol de cristal',true,true],['ninguno','Sin centro',false,false]],
 metales:[['plata','Plata','#d8dadd'],['oro','Oro','#d6b05c'],['rosa','Oro rosa','#f2c7b8'],['negro','Negro','#2c2c2f']],
 vajillas:[['clasica','Clásica (base dorada)'],['dorada','Dorada'],['plata','Plata'],['moderna','Moderna (negro mate)'],['rustica','Rústica (ratán)']],
 dobleces:[['abanico','Abanico'],['rectangular','Rectangular'],['aro','Con aro']]
};
const ids=list=>list.map(v=>v[0]);
const SPEC={
 mantel:{on:'bool',color:'color',tipo:ids(ENUMS.manteles),caida:ids(ENUMS.caidas)},
 camino:{on:'bool',tipo:ids(ENUMS.caminos),color:'color',color2:'color',ancho:[.15,.6]},
 centro:{on:'bool',tipo:ids(ENUMS.centros),color:'color',color2:'color',follaje:'color',metal:ids(ENUMS.metales),altura:[.6,1.4]},
 vajilla:{on:'bool',tipo:ids(ENUMS.vajillas),base:'bool',copas:'copas',cubiertos:'bool'},
 servilleta:{on:'bool',color:'color',doblez:ids(ENUMS.dobleces)},
 numero:{on:'bool'}
};
const SECTION_NAMES={mantel:'mantel',camino:'camino',centro:'centro de mesa',vajilla:'vajilla',servilleta:'servilleta',numero:'número de mesa'};

function clone(o){return JSON.parse(JSON.stringify(o))}
// Valida un estilo (parcial o completo) y devuelve uno completo, plano y nuevo. Las claves desconocidas se ignoran.
function normalize(d){
 if(d===undefined||d===null)return clone(defaults);
 if(typeof d!=='object'||Array.isArray(d))throw Error('El estilo de montaje debe ser un objeto');
 return mergeInto(clone(defaults),d);
}
function mergeInto(base,d){
 for(const sec of Object.keys(SPEC)){
  const v=d[sec];if(v===undefined)continue;
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Sección de '+SECTION_NAMES[sec]+' no válida');
  for(const [k,rule] of Object.entries(SPEC[sec])){
   if(v[k]===undefined)continue;const x=v[k],where=' ('+SECTION_NAMES[sec]+'.'+k+')';
   if(rule==='bool'){if(typeof x!=='boolean')throw Error('Se esperaba sí/no'+where);base[sec][k]=x}
   else if(rule==='color'){if(typeof x!=='string'||!HEX.test(x))throw Error('Color no válido, usa #rrggbb'+where);base[sec][k]=x.toLowerCase()}
   else if(rule==='copas'){if(!Number.isInteger(x)||x<0||x>3)throw Error('El número de copas debe ser 0, 1, 2 o 3'+where);base[sec][k]=x}
   else if(Array.isArray(rule)&&typeof rule[0]==='number'){if(typeof x!=='number'||!Number.isFinite(x)||x<rule[0]||x>rule[1])throw Error('Valor fuera de rango '+rule[0]+'–'+rule[1]+where);base[sec][k]=Math.round(x*1000)/1000}
   else{if(!rule.includes(x))throw Error('Opción no válida «'+String(x).slice(0,30)+'»'+where);base[sec][k]=x}
  }
 }
 return base;
}
// Estilo global + override parcial de una mesa → estilo completo normalizado.
function merge(global,override){
 const base=normalize(global);
 if(override===undefined||override===null)return base;
 if(typeof override!=='object'||Array.isArray(override))throw Error('El estilo propio de la mesa debe ser un objeto');
 return mergeInto(base,override);
}

const paletas=[
 ['xv-azul-oro','XV azul y oro',{}],
 ['boda-blanco-verde','Boda blanco y verde',{mantel:{color:'#f6f4ee',tipo:'damasco',caida:'piso'},camino:{tipo:'seda',color:'#9db596'},centro:{tipo:'ramo-bajo',color:'#fbfaf5',color2:'#e9efe0',follaje:'#3f6b3a',metal:'oro'},vajilla:{tipo:'dorada',copas:3},servilleta:{color:'#9db596',doblez:'rectangular'}}],
 ['rosa-palo','Rosa palo y oro rosa',{mantel:{color:'#ecccc6',tipo:'satin'},camino:{tipo:'lentejuela',color:'#d9a59a'},centro:{tipo:'esfera-flores',color:'#f3d3d3',color2:'#fbf7f2',follaje:'#5a7f52',metal:'rosa'},vajilla:{tipo:'clasica'},servilleta:{color:'#f6e7e4',doblez:'aro'}}],
 ['vino-dorado','Vino y dorado',{mantel:{color:'#5a1724',tipo:'damasco'},camino:{tipo:'seda',color:'#c9a24a'},centro:{tipo:'candelabro',color:'#7c1529',color2:'#efe2cf',follaje:'#3d5a33',metal:'oro'},vajilla:{tipo:'dorada'},servilleta:{color:'#f0e6d2',doblez:'abanico'}}],
 ['negro-elegante','Negro elegante',{mantel:{color:'#1c1c1f',tipo:'satin'},camino:{tipo:'lentejuela',color:'#c4c5ca'},centro:{tipo:'arbol-cristal',color:'#ffffff',color2:'#e4e4e4',follaje:'#3f5f3a',metal:'plata',altura:1.1},vajilla:{tipo:'moderna'},servilleta:{color:'#ffffff',doblez:'rectangular'}}],
 ['rustico-yute','Rústico yute',{mantel:{color:'#eee4cf',tipo:'liso',caida:'media'},camino:{tipo:'yute',color:'#b99a6c'},centro:{tipo:'ramo-bajo',color:'#f4ecdb',color2:'#dba98d',follaje:'#5f7c4b',metal:'negro'},vajilla:{tipo:'rustica',copas:1},servilleta:{color:'#cdbb9b',doblez:'aro'}}],
 ['lila-plata','Lila y plata',{mantel:{color:'#dccfe9',tipo:'satin'},camino:{tipo:'encaje',color:'#ffffff'},centro:{tipo:'torre-flores',color:'#ffffff',color2:'#9a7bc6',follaje:'#4e7446',metal:'plata'},vajilla:{tipo:'plata'},servilleta:{color:'#ffffff',doblez:'abanico'}}],
 ['campestre-vichy','Campestre vichy',{mantel:{color:'#fbfaf6',tipo:'liso',caida:'corta'},camino:{tipo:'cuadros',color:'#5f86b5',color2:'#ffffff',ancho:.42},centro:{tipo:'velas-flotantes',color:'#ffffff',color2:'#f2c84b',follaje:'#5b7f45'},vajilla:{tipo:'rustica'},servilleta:{color:'#5f86b5',doblez:'rectangular'}}]
].map(([id,label,partial])=>({id,label,estilo:normalize(partial)}));

const catalog={
 manteles:ENUMS.manteles.map(([id,label])=>({id,label})),
 caidas:ENUMS.caidas.map(([id,label])=>({id,label})),
 caminos:ENUMS.caminos.map(([id,label,usaColor2])=>({id,label,usaColor2})),
 centros:ENUMS.centros.map(([id,label,usaColor2,usaMetal])=>({id,label,usaColor2,usaMetal})),
 metales:ENUMS.metales.map(([id,label,color])=>({id,label,color})),
 vajillas:ENUMS.vajillas.map(([id,label])=>({id,label})),
 dobleces:ENUMS.dobleces.map(([id,label])=>({id,label})),
 paletas
};
const METAL=Object.fromEntries(ENUMS.metales.map(([id,,c])=>[id,c]));

/* ------------------------------------------------------------------------------------------
 * 2. Utilidades: azar con semilla, cachés, fusión de geometrías
 * ---------------------------------------------------------------------------------------- */
function rand(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const sharedGeo=new WeakSet(),sharedTex=new WeakSet(),geoCache=new Map(),texCache=new Map();
function cachedGeo(key,make){let g=geoCache.get(key);if(!g){g=make();g.computeBoundingSphere();sharedGeo.add(g);geoCache.set(key,g)}return g}
function cachedTex(key,make){let t=texCache.get(key);if(!t){t=make();sharedTex.add(t);texCache.set(key,t)}return t}

// Fusiona geometrías (ya transformadas) en una indexada con position/normal/uv[/color]. Libera las fuentes.
function mergeGeos(list){
 let nv=0,ni=0;const hasColor=list.some(g=>g.attributes.color);
 for(const g of list){nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
 const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),uv=new Float32Array(nv*2),col=hasColor?new Float32Array(nv*3):null,idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
 let vo=0,io=0;
 for(const g of list){
  const n=g.attributes.position.count;if(!g.attributes.normal)g.computeVertexNormals();
  pos.set(g.attributes.position.array,vo*3);nor.set(g.attributes.normal.array,vo*3);
  if(g.attributes.uv)uv.set(g.attributes.uv.array,vo*2);
  if(col){if(g.attributes.color)col.set(g.attributes.color.array,vo*3);else col.fill(1,vo*3,(vo+n)*3)}
  if(g.index){const a=g.index.array;for(let i=0;i<a.length;i++)idx[io++]=a[i]+vo}else for(let i=0;i<n;i++)idx[io++]=vo+i;
  vo+=n;g.dispose();
 }
 const out=new THREE.BufferGeometry();
 out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 if(col)out.setAttribute('color',new THREE.BufferAttribute(col,3));
 out.setIndex(new THREE.BufferAttribute(idx,1));return out;
}
// Pinta un atributo de color con una función de la posición (sombreado "horneado" en flores y hojas).
function paint(g,fn){const p=g.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const v=fn(p.getX(i),p.getY(i),p.getZ(i));c[i*3]=c[i*3+1]=c[i*3+2]=v}g.setAttribute('color',new THREE.BufferAttribute(c,3));return g}
const lathe=(pts,segs)=>new THREE.LatheGeometry(pts.map(([r,y])=>new THREE.Vector2(r,y)),segs);
const M4=()=>new THREE.Matrix4();
function compose(x,y,z,q,s){return M4().compose(new THREE.Vector3(x,y,z),q||new THREE.Quaternion(),typeof s==='number'?new THREE.Vector3(s,s,s):(s||new THREE.Vector3(1,1,1)))}
// Cuaternión que lleva +Y hacia dir, con giro propio "twist" alrededor de dir.
function alignY(dir,twist=0){const q=new THREE.Quaternion().setFromUnitVectors(UP,dir.clone().normalize());if(twist)q.multiply(new THREE.Quaternion().setFromAxisAngle(UP,twist));return q}
function jitter(hex,r,dl=.06,dh=.015,ds=.05){const c=new THREE.Color(hex),hsl={};c.getHSL(hsl);return new THREE.Color().setHSL((hsl.h+(r()-.5)*2*dh+1)%1,THREE.MathUtils.clamp(hsl.s+(r()-.5)*2*ds,0,1),THREE.MathUtils.clamp(hsl.l+(r()-.5)*2*dl,0,1))}

/* ------------------------------------------------------------------------------------------
 * 3. Texturas de canvas (todas cacheadas; las de tela son grises y se tiñen con material.color)
 * ---------------------------------------------------------------------------------------- */
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]}
function toTex(c,srgb){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=8;return t}
// Ruido de valor periódico (período 1 en u y v).
function noiseFn(r,cells){const g=Array.from({length:cells*cells},r);const at=(i,j)=>g[((j%cells+cells)%cells)*cells+((i%cells+cells)%cells)];
 return(u,v)=>{const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);return at(i,j)*(1-sx)*(1-sy)+at(i+1,j)*sx*(1-sy)+at(i,j+1)*(1-sx)*sy+at(i+1,j+1)*sx*sy}}
// Campo de alturas (Float32Array size²) → canvas de normal map (convención OpenGL).
function normalCanvas(h,size,strength){const [c,g]=canvas(size),img=g.createImageData(size,size),d=img.data;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const l=h[y*size+(x-1+size)%size],rr=h[y*size+(x+1)%size],u=h[((y-1+size)%size)*size+x],dn=h[((y+1)%size)*size+x];let nx=(l-rr)*strength,ny=(dn-u)*strength,nz=1;const k=1/Math.hypot(nx,ny,nz);const i=(y*size+x)*4;d[i]=(nx*k*.5+.5)*255;d[i+1]=(ny*k*.5+.5)*255;d[i+2]=(nz*k*.5+.5)*255;d[i+3]=255}
 g.putImageData(img,0,0);return c}
function grayCanvas(f,size){const [c,g]=canvas(size),img=g.createImageData(size,size),d=img.data;for(let i=0;i<f.length;i++){const v=Math.max(0,Math.min(255,f[i]*255));d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255}g.putImageData(img,0,0);return c}
function field(size,fn){const f=new Float32Array(size*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++)f[y*size+x]=fn(x,y);return f}

// Entorno equirectangular de salón (techo claro, ventanales, lámparas) para metales, vidrio y porcelana.
const envTex=()=>cachedTex('env',()=>{const [c,g]=canvas(1024,512);
 let gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#f6f1e8');gr.addColorStop(.2,'#c9c2b6');gr.addColorStop(.4,'#8f877b');gr.addColorStop(.5,'#6f675d');gr.addColorStop(.53,'#5d554d');gr.addColorStop(1,'#463f39');g.fillStyle=gr;g.fillRect(0,0,1024,512);
 for(let i=0;i<7;i++){g.fillStyle='#ffffff';g.fillRect(i*146+20,150,46,100);g.fillStyle='#d8d2c6';g.fillRect(i*146+70,150,30,100)}
 const r=rand(7);for(let i=0;i<26;i++){const x=r()*1024,y=20+r()*110,rad=4+r()*7,rg=g.createRadialGradient(x,y,0,x,y,rad*3);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.3,'rgba(255,246,220,.9)');rg.addColorStop(1,'rgba(255,240,210,0)');g.fillStyle=rg;g.fillRect(x-rad*3,y-rad*3,rad*6,rad*6)}
 g.fillStyle='rgba(150,120,95,.6)';for(let i=0;i<5;i++)g.fillRect(80+i*200,275,140,40);
 const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;return t});

// Tejido fino (liso, servilletas): hilos de trama/urdimbre + irregularidades suaves.
const weaveTex=()=>cachedTex('weave',()=>{const S=256,r=rand(11),n=noiseFn(r,16),slub=noiseFn(r,64);
 const h=field(S,(x,y)=>{const fx=((x%4)+.5)/4,fy=((y%4)+.5)/4,over=((x>>2)+(y>>2))&1;const a=Math.sin(Math.PI*fx),b=Math.sin(Math.PI*fy);return (over?.65*b+.35*a:.65*a+.35*b)*.55+n(x/S,y/S)*.6+slub(x/S*.25,y/S)*.25});
 return toTex(normalCanvas(h,S,2.2))});
// Arrugas suaves de satín.
const satinTex=()=>cachedTex('satin',()=>{const S=256,r=rand(5),n1=noiseFn(r,4),n2=noiseFn(r,9);
 const h=field(S,(x,y)=>{const u=x/S,v=y/S;return Math.sin((u*3+n1(u,v)*1.8)*Math.PI*2)*.35+n2(u,v)*.9});return toTex(normalCanvas(h,S,6))});
// Damasco: motivo ornamental tono sobre tono (albedo casi blanco + rugosidad + relieve).
function drawDamask(g,S,fill,bg){
 g.fillStyle=fill;
 const motif=(cx,cy,s)=>{g.save();g.translate(cx,cy);g.scale(s,s);
  for(const sx of [1,-1]){g.save();g.scale(sx,1);g.beginPath();
   g.moveTo(0,-118);g.bezierCurveTo(26,-90,40,-62,18,-30);g.bezierCurveTo(52,-48,82,-22,64,10);g.bezierCurveTo(56,-12,36,-14,22,0);g.bezierCurveTo(46,22,58,62,26,92);g.bezierCurveTo(30,66,18,40,6,30);g.lineTo(6,120);g.lineTo(0,126);g.closePath();g.fill();
   g.beginPath();g.ellipse(50,-74,10,26,.6,0,Math.PI*2);g.fill();g.beginPath();g.ellipse(70,52,8,20,-.5,0,Math.PI*2);g.fill();
   g.beginPath();g.arc(88,-6,6,0,Math.PI*2);g.fill();g.restore()}
  g.fillStyle=bg;g.beginPath();g.ellipse(0,-6,9,16,0,0,Math.PI*2);g.fill();g.fillStyle=fill;g.restore()};
 for(const [x,y] of [[0,0],[S,0],[0,S],[S,S],[S/2,S/2]])motif(x,y,S/520);
 for(const [x,y] of [[S/2,0],[S/2,S],[0,S/2],[S,S/2]]){g.beginPath();g.arc(x,y,S*.018,0,Math.PI*2);g.fill()}
}
const damaskTex=()=>cachedTex('damask',()=>{const S=512;
 const [a,ga]=canvas(S);ga.fillStyle='#ffffff';ga.fillRect(0,0,S,S);drawDamask(ga,S,'#ececec','#ffffff');
 const [rgh,gr]=canvas(S);gr.fillStyle='#ffffff';gr.fillRect(0,0,S,S);drawDamask(gr,S,'#6a6a6a','#ffffff');
 const [b,gb]=canvas(S);gb.fillStyle='#000';gb.fillRect(0,0,S,S);gb.filter='blur(2px)';drawDamask(gb,S,'#ffffff','#000000');
 return {map:toTex(a,true),rough:toTex(rgh),bump:toTex(b)}});
// Seda: vetas longitudinales (v = a lo largo del camino) para albedo y rugosidad.
const silkTex=()=>cachedTex('silk',()=>{const S=256,r=rand(21),n=noiseFn(r,32),m=noiseFn(r,6);
 const f=field(S,(x,y)=>{const u=x/S,v=y/S;return .9+.07*n(u,v*.08)+.025*Math.sin((u*40+m(u,v)*3)*Math.PI)});
 const rg=field(S,(x,y)=>{const u=x/S,v=y/S;return .7+.3*n(u+.3,v*.08)});
 return {map:toTex(grayCanvas(f,S),true),rough:toTex(grayCanvas(rg,S))}});
// Lentejuela: escamas circulares en tresbolillo con inclinación aleatoria (destellos).
const sequinTex=()=>cachedTex('sequin',()=>{const S=512,N=16,P=S/N,r=rand(33);
 const [a,ga]=canvas(S),[nm,gn]=canvas(S),[rg,gr]=canvas(S);
 ga.fillStyle='#3a3a3a';ga.fillRect(0,0,S,S);gn.fillStyle='rgb(128,128,255)';gn.fillRect(0,0,S,S);gr.fillStyle='#d0d0d0';gr.fillRect(0,0,S,S);
 for(let j=-1;j<=N;j++)for(let i=-1;i<=N;i++){const x=(i+(j&1?.5:0))*P,y=j*P*.88,b=150+r()*105,tx=(r()-.5)*.8,ty=(r()-.5)*.8,nz=Math.sqrt(1-Math.min(.9,tx*tx+ty*ty));
  for(const [ox,oy] of [[0,0],[S,0],[0,S],[S,S],[-S,0],[0,-S]]){ga.fillStyle=`rgb(${b},${b},${b})`;ga.beginPath();ga.arc(x+ox,y+oy,P*.47,0,7);ga.fill();ga.fillStyle='#555';ga.beginPath();ga.arc(x+ox,y+oy,P*.07,0,7);ga.fill();
   gn.fillStyle=`rgb(${(tx*.5+.5)*255|0},${(ty*.5+.5)*255|0},${(nz*.5+.5)*255|0})`;gn.beginPath();gn.arc(x+ox,y+oy,P*.47,0,7);gn.fill();
   gr.fillStyle='#3a3a3a';gr.beginPath();gr.arc(x+ox,y+oy,P*.45,0,7);gr.fill()}}
 return {map:toTex(a,true),normal:toTex(nm),rough:toTex(rg)}});
// Vichy y rayas: dependen de los dos colores → caché por par de colores.
function threadNoise(g,S,alpha){const r=rand(3);for(let i=0;i<S*6;i++){g.fillStyle=r()>.5?`rgba(255,255,255,${alpha})`:`rgba(0,0,0,${alpha})`;const x=r()*S,y=r()*S;g.fillRect(x,y,r()>.5?6:1,r()>.5?1:6)}}
const ginghamTex=(c1,c2)=>cachedTex('vichy'+c1+c2,()=>{const S=256,[c,g]=canvas(S);g.fillStyle=c2;g.fillRect(0,0,S,S);g.globalAlpha=.58;g.fillStyle=c1;
 for(let i=0;i<4;i+=2){g.fillRect(i*S/4,0,S/4,S);g.fillRect(0,i*S/4,S,S/4)}g.globalAlpha=1;threadNoise(g,S,.06);return toTex(c,true)});
const stripeTex=(c1,c2)=>cachedTex('rayas'+c1+c2,()=>{const S=256,[c,g]=canvas(S);g.fillStyle=c2;g.fillRect(0,0,S,S);g.fillStyle=c1;
 for(const [x,w] of [[0,70],[96,14],[122,14],[148,14],[186,70]])g.fillRect(x,0,w,S);threadNoise(g,S,.05);return toTex(c,true)});
// Yute: trama gruesa irregular.
const juteTex=()=>cachedTex('yute',()=>{const S=256,r=rand(44),n=noiseFn(r,32),k=noiseFn(r,128);
 const h=field(S,(x,y)=>{const fx=((x%16)+.5)/16,fy=((y%16)+.5)/16,over=((x>>4)+(y>>4))&1,a=Math.sin(Math.PI*fx),b=Math.sin(Math.PI*fy);return (over?b*.8+a*.2:a*.8+b*.2)*(.75+.5*n(x/S,y/S))+k(x/S,y/S)*.35});
 const alb=field(S,(x,y)=>.55+h[y*S+x]*.4);return {map:toTex(grayCanvas(alb,S),true),normal:toTex(normalCanvas(h,S,3.5))}});
// Encaje: máscara alfa (u 0–1 = ancho completo con festón en ambos bordes; v se repite).
const laceTex=()=>cachedTex('encaje',()=>{const S=512,[c,g]=canvas(S);g.fillStyle='#000';g.fillRect(0,0,S,S);g.strokeStyle='#fff';g.fillStyle='#fff';
 g.lineWidth=2.2;for(let i=-S;i<2*S;i+=14){g.beginPath();g.moveTo(i,0);g.lineTo(i+S,S);g.stroke();g.beginPath();g.moveTo(i,S);g.lineTo(i+S,0);g.stroke()}
 const flower=(x,y,s)=>{for(let k=0;k<6;k++){const a=k*Math.PI/3;g.beginPath();g.ellipse(x+Math.cos(a)*s*.55,y+Math.sin(a)*s*.55,s*.42,s*.24,a,0,7);g.fill()}g.save();g.globalCompositeOperation='destination-out';g.beginPath();g.arc(x,y,s*.18,0,7);g.fill();for(let k=0;k<6;k++){const a=k*Math.PI/3;g.beginPath();g.ellipse(x+Math.cos(a)*s*.6,y+Math.sin(a)*s*.6,s*.2,s*.07,a,0,7);g.fill()}g.restore();g.beginPath();g.arc(x,y,s*.09,0,7);g.fill()};
 for(const y of [0,S/2,S]){flower(S/2,y,90);flower(S*.22,y+S/4,52);flower(S*.78,y+S/4,52)}
 g.lineWidth=6;for(const y of [S/4,S*.75])for(const sx of [-1,1]){g.beginPath();g.moveTo(S/2+sx*40,y-S/4+60);g.quadraticCurveTo(S/2+sx*120,y,S/2+sx*40,y+S/4-60);g.stroke()}
 // festón: fuera de los arcos queda transparente; banda sólida a lo largo del borde
 g.save();g.globalCompositeOperation='destination-out';for(let j=0;j<=8;j++){for(const x of [0,S]){g.beginPath();g.arc(x,j*S/8,S*.05,0,7);g.fill()}}g.restore();
 g.lineWidth=7;for(let j=0;j<=8;j++)for(const x of [0,S]){g.beginPath();g.arc(x,j*S/8,S*.05+5,0,7);g.stroke()}
 g.lineWidth=5;for(const x of [S*.1,S*.9]){g.beginPath();g.moveTo(x,0);g.lineTo(x,S);g.stroke()}
 return toTex(c)});
// Plato base: cuentas en el borde (relieve) y ratán (albedo + relieve). Proyección cenital (uv planar).
const beadTex=()=>cachedTex('cuentas',()=>{const S=512,[c,g]=canvas(S);g.fillStyle='#808080';g.fillRect(0,0,S,S);const R=S/2,rr=R*.925;
 for(let i=0;i<64;i++){const a=i/64*Math.PI*2,x=R+Math.cos(a)*rr,y=R+Math.sin(a)*rr,gr=g.createRadialGradient(x,y,0,x,y,7);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#808080');g.fillStyle=gr;g.beginPath();g.arc(x,y,7,0,7);g.fill()}
 g.strokeStyle='#5a5a5a';g.lineWidth=3;g.beginPath();g.arc(R,R,R*.865,0,7);g.stroke();const t=toTex(c);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t});
const rattanTex=()=>cachedTex('ratan',()=>{const S=512,[c,g]=canvas(S),[b,gb]=canvas(S),R=S/2;g.fillStyle='#c79a5e';g.fillRect(0,0,S,S);gb.fillStyle='#000';gb.fillRect(0,0,S,S);const r=rand(9);
 for(let k=0;k<30;k++){const rad=R*(k+.5)/30;for(let i=0;i<Math.max(8,k*6);i++){const a0=(i+(k&1)*.5)/Math.max(8,k*6)*Math.PI*2,a1=a0+Math.PI*2/Math.max(8,k*6)*.8;const sh=170+r()*60;g.strokeStyle=`rgb(${sh},${sh*.78|0},${sh*.5|0})`;g.lineWidth=R/30*.8;g.beginPath();g.arc(R,R,rad,a0,a1);g.stroke();gb.strokeStyle='#fff';gb.lineWidth=R/30*.6;gb.beginPath();gb.arc(R,R,rad,a0,a1);gb.stroke()}}
 const m=toTex(c,true),bm=toTex(b);for(const t of [m,bm])t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return {map:m,bump:bm}});
const rimTex=()=>cachedTex('filo-oro',()=>{const S=256,[c,g]=canvas(S),[m,gm]=canvas(S),R=S/2;g.fillStyle='#ffffff';g.fillRect(0,0,S,S);gm.fillStyle='#000';gm.fillRect(0,0,S,S);
 for(const [gg,col] of [[g,'#e2bd6a'],[gm,'#fff']]){gg.strokeStyle=col;gg.lineWidth=R*.06;gg.beginPath();gg.arc(R,R,R*.955,0,7);gg.stroke();gg.lineWidth=R*.012;gg.beginPath();gg.arc(R,R,R*.86,0,7);gg.stroke()}
 const a=toTex(c,true),b=toTex(m);for(const t of [a,b])t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return {map:a,metal:b}});
function planarUV(g,radius){const p=g.attributes.position,uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/(2*radius)+.5;uv[i*2+1]=.5-p.getZ(i)/(2*radius)}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));return g}

/* ------------------------------------------------------------------------------------------
 * 4. Materiales (se crean por mesa: son baratos y así cada mesa tiene sus colores)
 * ---------------------------------------------------------------------------------------- */
function metalMat(id,extra={}){const env=envTex();
 const base={plata:{roughness:.18},oro:{roughness:.24},rosa:{roughness:.22,envMapIntensity:1.5},negro:{roughness:.38,metalness:.55}}[id]||{roughness:.2};
 return new THREE.MeshStandardMaterial({color:METAL[id]||id,metalness:1,envMap:env,envMapIntensity:1.15,...base,...extra})}
function glassMat(extra={}){return new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:.03,transparent:true,opacity:.2,envMap:envTex(),envMapIntensity:1.6,specularIntensity:1,clearcoat:1,clearcoatRoughness:.02,depthWrite:false,side:THREE.DoubleSide,...extra})}
function clothMaterial(m,repeatScale){
 const c=new THREE.Color(m.color);
 if(m.tipo==='satin'){const sheen=c.clone().lerp(new THREE.Color(1,1,1),.55);return new THREE.MeshPhysicalMaterial({color:c,roughness:.36,metalness:0,sheen:.8,sheenColor:sheen,sheenRoughness:.35,clearcoat:.12,clearcoatRoughness:.35,normalMap:satinTex(),normalScale:new THREE.Vector2(.14,.14),envMap:envTex(),envMapIntensity:.45,side:THREE.DoubleSide})}
 if(m.tipo==='damasco'){const d=damaskTex();return new THREE.MeshStandardMaterial({color:c,map:d.map,roughness:.95,roughnessMap:d.rough,bumpMap:d.bump,bumpScale:.35,envMap:envTex(),envMapIntensity:.35,side:THREE.DoubleSide})}
 return new THREE.MeshStandardMaterial({color:c,roughness:.92,normalMap:weaveTex(),normalScale:new THREE.Vector2(.55,.55),side:THREE.DoubleSide});
}
const CLOTH_TILE={liso:.06,satin:1.3,damasco:.36};

/* ------------------------------------------------------------------------------------------
 * 5. Mantel: tapa + borde redondeado + falda con pliegues (redonda) o caída con esquinas (rectangular)
 * ---------------------------------------------------------------------------------------- */
function buildCloth(t,m,q,seed){
 const round=t.shape==='round',hi=q==='alta',r=rand(seed);
 const y0=t.tableHeight+.035,gap=.003,e=.016,yt=y0+gap;
 const ax=t.w/2+gap+.004-e,az=(round?t.w/2:t.d/2)+gap+.004-e;            // "núcleo": donde empieza a doblar
 const yTop=yt-e,yBot=m.caida==='piso'?.02:m.caida==='media'?t.tableHeight*.5:y0-.25,drop=Math.max(.06,yTop-yBot);
 const amp={piso:.042,media:.026,corta:.015}[m.caida],tile=CLOTH_TILE[m.tipo];
 const ph1=r()*6.28,ph2=r()*6.28;
 // --- columnas alrededor del perímetro ---
 const cols=[];
 if(round){const k=Math.max(12,Math.round(2*Math.PI*ax/.2)),N=hi?176:96;
  for(let i=0;i<=N;i++){const th=i/N*Math.PI*2;cols.push({th,s:th*ax,k})}}
 else{const arcN=hi?16:8,step=hi?.03:.06;
  const sideLen=[2*ax,2*az,2*ax,2*az];
  for(let side=0;side<4;side++){const n=Math.max(4,Math.ceil(sideLen[side]/step));for(let i=0;i<n;i++)cols.push({side,f:i/n});for(let i=0;i<arcN;i++)cols.push({corner:side,f:i/arcN})}
  cols.push({...cols[0],last:true});
 }
 // posición del núcleo y normal hacia afuera para una columna, con radio de esquina rc
 const rcTop=.004;
 function core(c,rc){
  if(round)return {x:Math.sin(c.th)*ax,z:Math.cos(c.th)*ax,nx:Math.sin(c.th),nz:Math.cos(c.th)};
  const hx=ax-rc,hz=az-rc;
  if(c.side!==undefined){const f=c.f;
   if(c.side===0)return {x:-hx+2*hx*f,z:az,nx:0,nz:1};
   if(c.side===1)return {x:ax,z:hz-2*hz*f,nx:1,nz:0};
   if(c.side===2)return {x:hx-2*hx*f,z:-az,nx:0,nz:-1};
   return {x:-ax,z:-hz+2*hz*f,nx:-1,nz:0}}
  const psi=(c.corner+c.f)*Math.PI/2,sx=[1,1,-1,-1][c.corner],sz=[1,-1,-1,1][c.corner],nx=Math.sin(psi),nz=Math.cos(psi);
  return {x:sx*hx+rc*nx,z:sz*hz+rc*nz,nx,nz}}
 // arco de longitud (para uv y fase de pliegues) medido en el núcleo superior
 if(!round){let s=0,prev=null;for(const c of cols){const p=core(c,rcTop);if(prev)s+=Math.hypot(p.x-prev.x,p.z-prev.z);c.s=c.last?s:s;prev=p}}
 const P=cols[cols.length-1].s;
 // desplazamiento hacia afuera y caída extra según columna y altura relativa tt∈[0,1]
 const cornerDropMax=m.caida==='piso'?0:m.caida==='media'?.16:.09;
 function shape(c,tt){
  if(round){const th=c.th,f=Math.sin(c.k*th+.9*Math.sin(3*th+ph1))*(.72+.28*Math.sin(5*th+ph2));
   return {out:.045*Math.pow(tt,1.6)*(m.caida==='piso'?1:.5)+amp*Math.pow(tt,1.35)*f,extra:.006*f*tt}}
  if(c.corner!==undefined){const g=Math.sin(Math.PI*c.f),fold=Math.sin(Math.PI*2*c.f*1.5+.3);
   const want=(m.caida==='piso'?.0:cornerDropMax)*Math.pow(g,1.5);
   return {out:Math.pow(tt,1.15)*(.055*g+.022*fold*g)+(m.caida==='piso'?.03*Math.pow(tt,2)*g:0),extra:want*tt}}
  const s=c.s,f=Math.sin(s/.36*Math.PI*2+1.6*Math.sin(s/.83*Math.PI*2+ph1));
  return {out:.012*Math.pow(tt,1.5)+amp*.55*Math.pow(tt,1.4)*f,extra:.004*f*tt}}
 // --- vértices ---
 const pos=[],uv=[],idx=[];const nr=hi?4:2,ns=hi?20:10,nc=cols.length;
 // tapa en abanico desde el centro
 pos.push(0,yt,0);uv.push(0,0);
 for(const c of cols){const p=core(c,rcTop);pos.push(p.x,yt,p.z);uv.push(p.x/tile,p.z/tile)}
 for(let i=0;i<nc-1;i++)idx.push(0,1+i,2+i);
 const base=1+nc,rowCount=nr+1+ns,hull=[];
 for(let j=0;j<rowCount;j++){
  const rounding=j<=nr,phi=rounding?j/nr*Math.PI/2:Math.PI/2,tt=rounding?0:(j-nr)/ns;
  const rc=round?0:rcTop+(.075-rcTop)*Math.pow(tt,.8);const row=[];
  for(const c of cols){const p=core(c,rc),sh=shape(c,tt);let x,y,z,vv;
   if(rounding){x=p.x+p.nx*e*Math.sin(phi);z=p.z+p.nz*e*Math.sin(phi);y=yTop+e*Math.cos(phi);vv=e*phi}
   else{let dropC=drop+sh.extra;if(yTop-dropC<.004)dropC=yTop-.004;y=yTop-tt*dropC;const o=e+sh.out;x=p.x+p.nx*o;z=p.z+p.nz*o;vv=e*Math.PI/2+(yTop-y)}
   pos.push(x,y,z);uv.push(c.s/tile,-vv/tile);row.push(x,y,z)}
  hull.push(row);
 }
 for(let j=0;j<rowCount-1;j++)for(let i=0;i<nc-1;i++){const a=base+j*nc+i,b=a+1,c2=a+nc,d=c2+1;idx.push(a,c2,b,b,c2,d)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 // costura: promedia normales de la primera y última columna; la tapa queda con normal hacia arriba
 const n=g.attributes.normal;for(let j=0;j<rowCount;j++){const a=base+j*nc,b=a+nc-1;const v=new THREE.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}
 for(let i=0;i<=nc;i++)n.setXYZ(i,0,1,0);
 const mesh=new THREE.Mesh(g,clothMaterial(m));mesh.name='Mantel';mesh.castShadow=true;mesh.receiveShadow=true;
 return {mesh,yt,e,ax,az,yTop,drop,hull:hull.slice(nr+1),hullDrop:drop,ns,P};
}
// Distancia máxima hacia afuera (en x, lado sx) del mantel a la altura y, para |z−c|<dz. Sirve al camino.
function clothReach(cloth,y,c,dz,sx){
 const tt=THREE.MathUtils.clamp((cloth.yTop-y)/cloth.hullDrop,0,1)*cloth.ns,j0=Math.min(cloth.ns-1,Math.floor(tt)),f=tt-j0,A=cloth.hull[j0],B=cloth.hull[Math.min(cloth.ns,j0+1)]||A;
 let best=-Infinity;for(let i=0;i<A.length;i+=3){if(A[i]*sx<=0||Math.abs(A[i+2]-c)>dz)continue;const x=(A[i]*(1-f)+B[i]*f)*sx;if(x>best)best=x}return best}

/* ------------------------------------------------------------------------------------------
 * 6. Camino de mesa: tira a lo largo de X que dobla sobre el borde y cuelga por ambos extremos
 * ---------------------------------------------------------------------------------------- */
function runnerMaterial(cm){
 const c=new THREE.Color(cm.color),side=THREE.DoubleSide;
 switch(cm.tipo){
  case 'seda':{const s=silkTex();return new THREE.MeshPhysicalMaterial({color:c,map:s.map,roughness:.3,roughnessMap:s.rough,metalness:0,sheen:1,sheenColor:c.clone().lerp(new THREE.Color(1,1,.95),.6),sheenRoughness:.25,anisotropy:.6,clearcoat:.25,clearcoatRoughness:.25,envMap:envTex(),envMapIntensity:.9,side})}
  case 'lentejuela':{const s=sequinTex();return new THREE.MeshStandardMaterial({color:c,map:s.map,normalMap:s.normal,normalScale:new THREE.Vector2(1,1),roughness:.6,roughnessMap:s.rough,metalness:.85,envMap:envTex(),envMapIntensity:1.4,side})}
  case 'cuadros':return new THREE.MeshStandardMaterial({map:ginghamTex(cm.color,cm.color2),roughness:.85,normalMap:weaveTex(),normalScale:new THREE.Vector2(.5,.5),side});
  case 'rayas':return new THREE.MeshStandardMaterial({map:stripeTex(cm.color,cm.color2),roughness:.8,normalMap:weaveTex(),normalScale:new THREE.Vector2(.5,.5),side});
  case 'yute':{const s=juteTex();return new THREE.MeshStandardMaterial({color:c,map:s.map,normalMap:s.normal,normalScale:new THREE.Vector2(1.2,1.2),roughness:.97,side})}
  default:return new THREE.MeshStandardMaterial({color:c,alphaMap:laceTex(),alphaTest:.5,roughness:.75,side});
 }
}
const RUNNER_TILE={seda:.5,lentejuela:.1,cuadros:.05,rayas:null,yute:.05,encaje:null};
function buildRunner(t,cm,q,cloth){
 const hi=q==='alta',round=t.shape==='round',hw=cm.ancho/2,gr=.0025;
 const y0=t.tableHeight+.035;
 // perfil del borde que sigue el camino
 const e=cloth?cloth.e:.004,yt=cloth?cloth.yt:y0,X0=cloth?cloth.ax:t.w/2-.004,er=e+gr,yTop=yt-e;
 let hang=round?.35:.3;if(cloth)hang=Math.min(hang,cloth.drop-.03);
 const st=[];// estaciones a lo largo: {x,y,a(longitud de arco)}
 const nTop=Math.max(4,Math.ceil(2*X0/(hi?.08:.16))),nr=hi?5:3,nh=hi?12:6;
 const side=sx=>{const a=[];for(let j=1;j<=nr;j++){const p=j/nr*Math.PI/2;a.push({x:sx*(X0+er*Math.sin(p)),y:yTop+er*Math.cos(p),hang:false})}for(let j=1;j<=nh;j++)a.push({x:sx*(X0+er),y:yTop-j/nh*hang,hang:true,sx});return a};
 for(const p of side(-1).reverse())st.push(p);for(let i=0;i<=nTop;i++)st.push({x:-X0+2*X0*i/nTop,y:yt+gr,hang:false});for(const p of side(1))st.push(p);
 // empuja la parte colgante para que quede fuera del mantel plisado y nunca "se meta" al subir
 const nc=hi?9:5;
 for(const sx of [-1,1]){let prev=X0+er;const list=st.filter(p=>p.hang&&p.sx===sx);for(const p of list){let need=X0+er;if(cloth){const reach=clothReach(cloth,p.y,0,hw+.02,sx);if(reach>-Infinity)need=Math.max(need,reach+.004)}prev=Math.max(prev,need);p.x=sx*prev}}
 let a=0;st.forEach((p,i)=>{if(i)a+=Math.hypot(p.x-st[i-1].x,p.y-st[i-1].y);p.a=a});const mid=st[st.length-1].a/2;
 const tile=RUNNER_TILE[cm.tipo],pos=[],uv=[],idx=[];
 for(const p of st)for(let k=0;k<nc;k++){const c=-hw+2*hw*k/(nc-1);pos.push(p.x,p.y,c);
  if(cm.tipo==='encaje')uv.push(k/(nc-1),(p.a-mid)/(cm.ancho*1.1));
  else if(cm.tipo==='rayas')uv.push(k/(nc-1),(p.a-mid)/.2);
  else if(cm.tipo==='seda')uv.push(k/(nc-1)*cm.ancho/tile*.5,(p.a-mid)/tile*.6);
  else uv.push(c/tile,(p.a-mid)/tile)}
 for(let j=0;j<st.length-1;j++)for(let k=0;k<nc-1;k++){const i=j*nc+k;idx.push(i,i+nc,i+1,i+1,i+nc,i+nc+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const mesh=new THREE.Mesh(g,runnerMaterial(cm));mesh.name='Camino de mesa';mesh.receiveShadow=true;mesh.castShadow=false;
 return {mesh,top:yt+gr+.0008,hw,X0};
}

/* ------------------------------------------------------------------------------------------
 * 7. Flores, follaje y ramos (geometrías cacheadas; posiciones/colores por instancia)
 * ---------------------------------------------------------------------------------------- */
// Pétalo: plano curvado (cóncavo hacia el centro, punta abierta hacia afuera).
function petal(w,h,cup,open,seg){const g=new THREE.PlaneGeometry(w,h,seg,seg+1);g.translate(0,h/2,0);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i);const s=y/h;x*=.45+.55*Math.sin(Math.PI*(.18+.8*s));p.setXYZ(i,x,y,-cup*(x*x)/w+open*s*s*h)}g.computeVertexNormals();return g}
const roseGeo=q=>cachedGeo('rosa'+q,()=>{const hi=q==='alta',parts=[],seg=hi?3:2;
 const bud=new THREE.SphereGeometry(.012,hi?10:6,hi?8:4);bud.scale(1,1.25,1);bud.translate(0,.016,0);parts.push(paint(bud,()=>.8));
 // anillos: [pétalos, radio, ancho, alto, apertura, desfase]; los interiores casi verticales, los exteriores abiertos
 const rings=hi?[[3,.008,.02,.024,.2,0],[5,.012,.026,.026,.42,.4],[5,.016,.031,.025,.72,.2],[6,.019,.033,.022,1.1,.6]]:[[4,.009,.024,.026,.3,0],[5,.016,.032,.025,.9,.3]];
 for(const [n,rad,w,h,open,rot] of rings)for(let i=0;i<n;i++){const g=petal(w,h,1.5,open*.006/h,seg),a=(i+rot)/n*Math.PI*2;
  paint(g,(x,y)=>.74+.26*Math.min(1,Math.max(0,y/h))**.6);
  g.rotateX(.08+open*.6);g.translate(0,0,rad);g.rotateY(a);g.translate(0,.002,0);parts.push(g)}
 // normales "de cúpula": toda la rosa se ilumina como una bola suave (ver petalMaterial), y los
 // pétalos se leen por su silueta y el degradado horneado, sin anillos negros entre capas
 const g=mergeGeos(parts),p=g.attributes.position,n=g.attributes.normal,v=new THREE.Vector3();
 for(let i=0;i<p.count;i++){v.set(p.getX(i),p.getY(i)+.012,p.getZ(i)).normalize();v.y+=.55;v.normalize();n.setXYZ(i,v.x,v.y,v.z)}
 return g});
// Material de pétalos: doble cara sin invertir la normal en la cara trasera (las normales ya apuntan
// "hacia afuera" de la flor), con un emisivo tenue que imita la translucidez del pétalo.
function petalMaterial(hex){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,side:THREE.DoubleSide,emissive:new THREE.Color(hex).multiplyScalar(.1)});
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0','1.0'))};
 m.customProgramCacheKey=()=>'petalo-jch';return m}
// Florecita de 4 pétalos (hortensia, cascada, nube).
const floretGeo=()=>cachedGeo('florecita',()=>{const N=16,pos=[0,.002,0],idx=[];
 for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,rr=.0085*(.42+.58*Math.pow(Math.abs(Math.cos(2*a)),.6));pos.push(Math.cos(a)*rr,.0035*(rr/.0085)**2,Math.sin(a)*rr)}
 for(let i=1;i<=N;i++)idx.push(0,i+1,i);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();paint(g,(x,y,z)=>.72+.28*Math.min(1,Math.hypot(x,z)/.006));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));return g});
// Núcleo irregular bajo cada hortensia para que no se vea a través.
const coreGeo=()=>cachedGeo('nucleo',()=>{const g=new THREE.SphereGeometry(1,12,8),p=g.attributes.position,n=noiseFn(rand(4),6);
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=.88+.22*n(Math.atan2(z,x)/6.283+.5,y*.5+.5);p.setXYZ(i,x*s,y*s,z*s)}
 g.computeVertexNormals();return paint(g,(x,y)=>.78+.2*Math.max(0,y))});
// Hoja lanceolada con nervio y caída.
const leafGeo=q=>cachedGeo('hoja'+q,()=>{const g=new THREE.PlaneGeometry(1,1,2,q==='alta'?6:3);g.translate(0,.5,0);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),w=.36*Math.pow(Math.sin(Math.PI*Math.min(1,y*1.02)),.75);p.setXYZ(i,x*w,y,-Math.abs(x)*w*.35+.25*y*y)}g.computeVertexNormals();return paint(g,(x,y)=>.7+.3*Math.min(1,y*1.5)-(Math.abs(x)<.01?.12:0))});

// Colector de instancias: kind → {m:[], c:[]} y al final crea un InstancedMesh por tipo.
function makeBag(){return {k:{},add(kind,m,c){const b=this.k[kind]||(this.k[kind]={m:[],c:[]});b.m.push(m);b.c.push(c||new THREE.Color(1,1,1))}}}
function instanced(geo,mat,list,name,{cast=false,receive=true}={}){
 const n=list.m.length,mesh=new THREE.InstancedMesh(geo,mat,n);mesh.name=name;
 for(let i=0;i<n;i++){mesh.setMatrixAt(i,list.m[i]);mesh.setColorAt(i,list.c[i])}
 mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.castShadow=cast;mesh.receiveShadow=receive;mesh.computeBoundingSphere();return mesh}

// Base de leaf orientada: crece hacia dir, cara hacia "arriba" relativa.
function leafMatrix(pos,dir,len,roll){const y=dir.clone().normalize();let z=UP.clone().sub(y.clone().multiplyScalar(UP.dot(y)));if(z.lengthSq()<1e-4)z.set(1,0,0);z.normalize();const x=new THREE.Vector3().crossVectors(y,z);
 const q=new THREE.Quaternion().setFromRotationMatrix(M4().makeBasis(x,y,z));if(roll)q.multiply(new THREE.Quaternion().setFromAxisAngle(UP,roll));return M4().compose(pos,q,new THREE.Vector3(len,len,len))}

// Ramo: casquete esférico de rosas (color) y hortensias (color2) con follaje y nube de florecitas.
// o: {c:centro, r:radio, polarMax, color, color2, follaje, r:rand, q, hydra, cascade, leaves}
function bouquet(bag,o){
 const rnd=o.rng,hi=o.q==='alta',dens=hi?1:.6,dirs=(N,maxP,rot)=>{const out=[];const z0=Math.cos(maxP);for(let i=0;i<N;i++){const y=1-(1-z0)*(i+.5)/N,p=Math.acos(Math.max(-1,Math.min(1,y))),az=i*2.39996+rot;out.push(new THREE.Vector3(Math.sin(p)*Math.cos(az),Math.cos(p),Math.sin(p)*Math.sin(az)))}return out};
 const area=2*Math.PI*o.r*o.r*(1-Math.cos(o.polarMax));
 // hortensias
 const nH=Math.max(1,Math.round(area*(o.hydra??.5)/.0145)),heads=dirs(nH,o.polarMax*.92,rnd()*6).map(d=>d.applyAxisAngle(UP,rnd()*.3));
 const rh=.058*(o.scale||1);
 for(const d of heads){const hc=o.c.clone().addScaledVector(d,o.r*.93);
  bag.add('core',compose(hc.x,hc.y,hc.z,null,rh*.74),new THREE.Color(o.color2).multiplyScalar(.97));
  const nF=Math.round(95*dens);
  for(const p of dirs(nF,2.1,rnd()*6)){const pp=p.clone().applyQuaternion(alignY(d));const at=hc.clone().addScaledVector(pp,rh*(.9+rnd()*.16));
   bag.add('floret',compose(at.x,at.y,at.z,alignY(pp,rnd()*6),1.05+rnd()*.4),jitter(o.color2,rnd,.07,.02,.08))}}
 // rosas donde no hay hortensia
 const rr=.031*(o.scale||1),nR=Math.round(area/(Math.PI*rr*rr*1.15)*(1-(o.hydra??.5)*.85));
 for(const d of dirs(nR,o.polarMax,rnd()*6)){if(heads.some(h=>h.angleTo(d)<rh/o.r*1.05))continue;const at=o.c.clone().addScaledVector(d,o.r*(.97+rnd()*.05));
  const tilt=d.clone().add(new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(.35)).normalize();
  bag.add('rose',compose(at.x,at.y,at.z,alignY(tilt,rnd()*6),(.85+rnd()*.35)*(o.scale||1)),jitter(o.color,rnd,.05,.01,.04))}
 // follaje en el borde y algunas puntas entre las flores
 const nL=Math.round((o.leaves??26)*dens);
 for(let i=0;i<nL;i++){const az=i/nL*Math.PI*2+rnd()*.3,p=o.polarMax-.08+rnd()*.16,d=new THREE.Vector3(Math.sin(p)*Math.cos(az),Math.cos(p),Math.sin(p)*Math.sin(az));
  const at=o.c.clone().addScaledVector(d,o.r*.82),dir=d.clone().add(new THREE.Vector3(0,-.35-rnd()*.3,0)).normalize();
  bag.add('leaf',leafMatrix(at,dir,(.07+rnd()*.04)*(o.scale||1),(rnd()-.5)*.8),jitter(o.follaje,rnd,.07,.02,.08))}
 // pocas puntas de hoja asomando entre las flores (hundidas para que sólo se vea la punta)
 for(let i=0;i<Math.round(nL*.15);i++){const d=new THREE.Vector3(rnd()-.5,rnd()*.8+.1,rnd()-.5).normalize();if(d.angleTo(UP)>o.polarMax)continue;const at=o.c.clone().addScaledVector(d,o.r*.86);bag.add('leaf',leafMatrix(at,d,.055+rnd()*.025,rnd()*3),jitter(o.follaje,rnd,.05,.02,.06).offsetHSL(0,0,.04))}
 // nube (gypsophila) sobre el ramo
 for(let i=0;i<Math.round(area*900*dens*(o.cloud??1));i++){const d=new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize();if(d.angleTo(UP)>o.polarMax)continue;const at=o.c.clone().addScaledVector(d,o.r*(1.03+rnd()*.06));bag.add('floret',compose(at.x,at.y,at.z,alignY(d,rnd()*6),.42+rnd()*.2),jitter('#fbfbf6',rnd,.03,.01,.02))}
 // cascadas colgantes (como el centro real del salón)
 for(let s=0;s<(o.cascade||0);s++){const az=s/o.cascade*Math.PI*2+rnd()*.5,p=o.polarMax-.12,d=new THREE.Vector3(Math.sin(p)*Math.cos(az),Math.cos(p),Math.sin(p)*Math.sin(az));
  const start=o.c.clone().addScaledVector(d,o.r*.95),out=new THREE.Vector3(Math.cos(az),0,Math.sin(az)),len=.2+rnd()*.16,steps=Math.round(len/.011*dens);
  for(let k=0;k<steps;k++){const f=k/steps,at=start.clone().addScaledVector(out,.04*Math.sin(f*Math.PI*.8)+.015).add(new THREE.Vector3(0,-len*f,0)),side=new THREE.Vector3(-out.z,0,out.x).multiplyScalar((k%2?1:-1)*.008*(1-f*.5));at.add(side);
   const dir=out.clone().multiplyScalar(.6).add(side.clone().normalize().multiplyScalar(.5)).add(new THREE.Vector3(0,-.2,0)).normalize();
   bag.add('floret',compose(at.x,at.y,at.z,alignY(dir,rnd()*6),1.05-f*.45),jitter(o.color,rnd,.04,.01,.03));
   if(k%4===2)bag.add('leaf',leafMatrix(at,out.clone().add(new THREE.Vector3(0,-.6,0)).normalize(),.035,rnd()*2),jitter(o.follaje,rnd,.06,.02,.06))}}
}
function flowerMeshes(bag,q,group,cfg){
 const k=bag.k;
 // emisivo tenue del color propio: simula la luz que atraviesa los pétalos y evita centros negros
 const petals=petalMaterial(cfg.color),leafMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,side:THREE.DoubleSide,emissive:new THREE.Color(cfg.follaje).multiplyScalar(.18)}),coreMat=petalMaterial(cfg.color2);coreMat.side=THREE.FrontSide;
 // las flores proyectan sombra pero no la reciben (evita acné de sombra dentro de los pétalos; el
 // sombreado interno ya va horneado en el color de vértice)
 if(k.rose)group.add(instanced(roseGeo(q),petals,k.rose,'Rosas',{cast:true,receive:false}));
 if(k.floret){const fm=petalMaterial(cfg.color2);group.add(instanced(floretGeo(),fm,k.floret,'Florecitas',{cast:q==='alta',receive:false}))}
 if(k.core)group.add(instanced(coreGeo(),coreMat,k.core,'Base de hortensias',{cast:true,receive:false}));
 if(k.leaf)group.add(instanced(leafGeo(q),leafMat,k.leaf,'Follaje',{cast:q==='alta',receive:false}));
}

/* ------------------------------------------------------------------------------------------
 * 8. Centros de mesa (estructuras metálicas/vidrio cacheadas por tipo, altura y calidad)
 * ---------------------------------------------------------------------------------------- */
const FOOTPRINT={'torre-flores':.11,'ramo-bajo':.15,'esfera-flores':.09,candelabro:.09,'velas-flotantes':.21,'arbol-cristal':.14,ninguno:0};
const segs=q=>q==='alta'?32:16;
function tube(points,r,q,closedEnds=true){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return new THREE.TubeGeometry(curve,q==='alta'?16:8,r,q==='alta'?8:5,false)}
// Torre: pie redondo, tubo delgado con nudos (como el del video) y copa que recibe el ramo.
const towerGeo=(H,q)=>cachedGeo('torre'+H+q,()=>lathe([[0,0],[.11,0],[.112,.005],[.106,.011],[.085,.016],[.06,.024],[.04,.036],[.024,.052],[.016,.07],[.026,.08],[.026,.09],[.012,.1],[.0095,.14],[.0095,H*.42],[.02,H*.44],[.022,H*.46],[.02,H*.48],[.0095,H*.5],[.0095,H*.76],[.016,H*.78],[.0095,H*.8],[.011,H-.1],[.02,H-.05],[.04,H-.018],[.058,H-.004],[.06,H],[.052,H-.002],[0,H-.03]],segs(q)));
const urnGeo=q=>cachedGeo('urna'+q,()=>lathe([[0,0],[.06,0],[.062,.006],[.05,.012],[.022,.022],[.018,.035],[.03,.042],[.016,.05],[.03,.06],[.06,.075],[.082,.095],[.09,.115],[.094,.125],[.088,.126],[0,.11]],segs(q)));
const pedestalGeo=(H,q)=>cachedGeo('pedestal'+H+q,()=>lathe([[0,0],[.09,0],[.092,.005],[.07,.012],[.035,.025],[.014,.045],[.008,.07],[.008,H*.55],[.016,H*.57],[.008,H*.59],[.008,H-.04],[.03,H-.01],[.045,H],[.04,H+.002],[0,H-.01]],segs(q)));
const candelabraGeo=q=>cachedGeo('candelabro'+q,()=>{const s=segs(q),parts=[lathe([[0,0],[.09,0],[.092,.006],[.075,.014],[.045,.026],[.025,.05],[.014,.08],[.024,.1],[.012,.12],[.011,.3],[.03,.31],[.032,.325],[.012,.34],[.011,.47],[.022,.48],[.03,.5],[.028,.503],[0,.495]],s)];
 for(let i=0;i<4;i++){const a=i/4*Math.PI*2+Math.PI/4,c=Math.cos(a),z=Math.sin(a);parts.push(tube([[0,.32,0],[c*.07,.30,z*.07],[c*.15,.33,z*.15],[c*.17,.38,z*.17],[c*.17,.41,z*.17]],.0075,q));
  const cup=lathe([[0,0],[.022,0],[.03,.006],[.028,.009],[.012,.006],[.012,.02],[0,.02]],s/2|0);cup.translate(c*.17,.405,z*.17);parts.push(cup)}
 return mergeGeos(parts)});
const CANDLE_TIPS=(()=>{const a=[[0,.5,0]];for(let i=0;i<4;i++){const t=i/4*Math.PI*2+Math.PI/4;a.push([Math.cos(t)*.17,.425,Math.sin(t)*.17])}return a})();
const candleGeo=(h,q)=>cachedGeo('vela'+h+q,()=>{const g=lathe([[0,0],[.0105,0],[.0105,h-.006],[.008,h],[.0012,h+.001],[0,h+.012]],q==='alta'?14:8);return g});
const flameGeo=()=>cachedGeo('llama',()=>lathe([[0,0],[.004,.005],[.0055,.012],[.004,.02],[0,.032]],8));
// Cilindro de vidrio abierto con fondo grueso (altura 1, se escala en Y).
const glassCylGeo=q=>cachedGeo('cilindro'+q,()=>lathe([[0,0],[.05,0],[.05,1],[.047,1],[.047,.04],[0,.04]],q==='alta'?28:16));
const mirrorGeo=q=>cachedGeo('espejo'+q,()=>lathe([[0,0],[.21,0],[.212,.003],[.209,.006],[0,.006]],q==='alta'?48:24));
// Árbol de ramas metálicas (recursivo, semilla fija) y puntos de cuelgue para cristales.
const treeData=q=>cachedGeo('arbol'+q,()=>{const r=rand(77),parts=[],tips=[];
 const grow=(p,dir,len,rad,depth)=>{const end=p.clone().addScaledVector(dir,len),mid=p.clone().lerp(end,.5).add(new THREE.Vector3(r()-.5,r()*.3,r()-.5).multiplyScalar(len*.25));parts.push(tube([p.toArray(),mid.toArray(),end.toArray()],rad,q));
  if(depth===0){tips.push(end);return}const n=depth===3?4:2+(r()<.5?1:0);for(let i=0;i<n;i++){const az=i/n*Math.PI*2+r()*.9,el=depth===3?.55:.35+r()*.4;const d=new THREE.Vector3(Math.cos(az)*Math.cos(el),Math.sin(el),Math.sin(az)*Math.cos(el)).lerp(dir,.25).normalize();
   if(depth<3)tips.push(p.clone().lerp(end,.6));grow(end,d,len*(.62+r()*.12),rad*.62,depth-1)}};
 grow(new THREE.Vector3(0,0,0),UP.clone(),.32,.012,q==='alta'?3:2);
 const g=mergeGeos(parts);g.userData.tips=tips;return g});
const crystalGeo=()=>cachedGeo('cristal',()=>{const o=new THREE.OctahedronGeometry(.011,0);o.scale(.7,1.7,.7);o.translate(0,-.032,0);const th=new THREE.CylinderGeometry(.0005,.0005,.014,3,1,true);th.translate(0,-.007,0);return mergeGeos([o,th])});

function buildCenter(cfg,q,seed,baseY){
 const g=new THREE.Group();g.name='Centro de mesa · '+cfg.tipo;g.position.y=baseY;
 const rng=rand(seed),bag=makeBag(),metal=metalMat(cfg.metal),s=cfg.altura,col={color:cfg.color,color2:cfg.color2,follaje:cfg.follaje,q,rng};
 const add=(geo,mat,name,cast=true,y=0,scale)=>{const m=new THREE.Mesh(geo,mat);m.name=name;m.castShadow=cast;m.receiveShadow=true;m.position.y=y;if(scale)m.scale.copy(scale);g.add(m);return m};
 switch(cfg.tipo){
  case 'torre-flores':{const H=Math.round(.75*s*100)/100;add(towerGeo(H,q),metal,'Torre metálica');bouquet(bag,{...col,c:new THREE.Vector3(0,H+.045,0),r:.2,polarMax:1.72,hydra:.32,cascade:q==='alta'?7:5,leaves:30});break}
  case 'ramo-bajo':{add(urnGeo(q),metal,'Jarrón bajo');bouquet(bag,{...col,c:new THREE.Vector3(0,.13,0),r:.13,polarMax:1.85,hydra:.45,leaves:22,scale:.9});break}
  case 'esfera-flores':{const H=Math.round(.5*s*100)/100;add(pedestalGeo(H,q),metal,'Pedestal');bouquet(bag,{...col,c:new THREE.Vector3(0,H+.14,0),r:.15,polarMax:Math.PI,hydra:.4,leaves:14,cloud:.6});break}
  case 'candelabro':{const sub=new THREE.Group();sub.scale.setScalar(s);g.add(sub);const c=new THREE.Mesh(candelabraGeo(q),metal);c.castShadow=true;c.name='Candelabro';sub.add(c);
   const candleMat=new THREE.MeshStandardMaterial({color:0xf7f0e1,roughness:.55}),flameMat=new THREE.MeshBasicMaterial({color:0xffc46b}),cg=candleGeo(.2,q);
   const cm=new THREE.InstancedMesh(cg,candleMat,5),fm=new THREE.InstancedMesh(flameGeo(),flameMat,5);cm.name='Velas';fm.name='Llamas';cm.castShadow=true;
   CANDLE_TIPS.forEach(([x,y,z],i)=>{cm.setMatrixAt(i,compose(x,y,z));fm.setMatrixAt(i,compose(x,y+.212,z))});cm.computeBoundingSphere();fm.computeBoundingSphere();sub.add(cm,fm);
   // corona de flores alrededor del pie
   for(let i=0;i<14;i++){const a=i/14*Math.PI*2,d=new THREE.Vector3(Math.cos(a)*.7,.55,Math.sin(a)*.7).normalize(),p=new THREE.Vector3(Math.cos(a)*.1,.035,Math.sin(a)*.1);
    if(i%3===1){for(let k=0;k<Math.round((q==='alta'?40:22));k++){const u=new THREE.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize();if(u.dot(d)<-.2)continue;const at=p.clone().addScaledVector(u,.035);bag.add('floret',compose(at.x,at.y,at.z,alignY(u,rng()*6),.85+rng()*.3),jitter(cfg.color2,rng,.06,.02,.06))}}
    else bag.add('rose',compose(p.x,p.y,p.z,alignY(d,rng()*6),.9+rng()*.25),jitter(cfg.color,rng,.05,.01,.04));
    bag.add('leaf',leafMatrix(new THREE.Vector3(Math.cos(a+.2)*.12,.02,Math.sin(a+.2)*.12),new THREE.Vector3(Math.cos(a+.2),-.15,Math.sin(a+.2)),.075,rng()),jitter(cfg.follaje,rng,.06,.02,.06))}
   break}
  case 'velas-flotantes':{const mirror=metalMat('plata',{color:0xeef2f4,roughness:.03,envMapIntensity:1.3});add(mirrorGeo(q),mirror,'Espejo redondo',false);
   const glass=glassMat({opacity:.18}),water=new THREE.MeshPhysicalMaterial({color:0xcfe6ea,transparent:true,opacity:.32,roughness:.05,envMap:envTex(),envMapIntensity:1,depthWrite:false});
   const candleMat=new THREE.MeshStandardMaterial({color:0xfbf6ec,roughness:.5}),flameMat=new THREE.MeshBasicMaterial({color:0xffc46b});
   [[.3,0],[.4,2.1],[.5,4.2]].forEach(([h,a],i)=>{h*=s;const x=Math.cos(a)*.085,z=Math.sin(a)*.085,wl=h*.68;
    const gm=add(glassCylGeo(q),glass,'Cilindro de vidrio',false,.006,new THREE.Vector3(1,h,1));gm.position.x=x;gm.position.z=z;gm.renderOrder=2;
    const w=add(glassCylGeo(q),water,'Agua',false,.006+.04*h,new THREE.Vector3(.93,wl-.04*h,.93));w.position.x=x;w.position.z=z;w.renderOrder=1;
    const cnd=new THREE.Mesh(new THREE.CylinderGeometry(.034,.034,.028,q==='alta'?20:12),candleMat);cnd.position.set(x,.006+wl,z);cnd.name='Vela flotante';g.add(cnd);
    const f=new THREE.Mesh(flameGeo(),flameMat);f.position.set(x,.006+wl+.016,z);g.add(f)});
   for(let i=0;i<(q==='alta'?40:20);i++){const a=rng()*Math.PI*2,rr=.15+rng()*.05;bag.add('floret',compose(Math.cos(a)*rr,.0075,Math.sin(a)*rr,new THREE.Quaternion().setFromAxisAngle(UP,rng()*6),1.3+rng()*.6),jitter(cfg.color2,rng,.08,.02,.06))}
   for(let i=0;i<5;i++){const a=i/5*Math.PI*2+.3;bag.add('rose',compose(Math.cos(a)*.185,.01,Math.sin(a)*.185,alignY(new THREE.Vector3(Math.cos(a)*.5,1,Math.sin(a)*.5)),.8),jitter(cfg.color,rng,.05,.01,.04))}
   break}
  case 'arbol-cristal':{const sub=new THREE.Group();sub.scale.setScalar(s*1.05);g.add(sub);const tg=treeData(q),tree=new THREE.Mesh(tg,metal);tree.castShadow=true;tree.name='Árbol metálico';sub.add(tree);
   const crys=glassMat({opacity:.55,roughness:0,ior:2.2,iridescence:.4,flatShading:true,envMapIntensity:2.4,side:THREE.FrontSide,depthWrite:true});
   const tips=tg.userData.tips,cm=new THREE.InstancedMesh(crystalGeo(),crys,tips.length);cm.name='Cristales';tips.forEach((p,i)=>cm.setMatrixAt(i,compose(p.x,p.y,p.z,new THREE.Quaternion().setFromAxisAngle(UP,i),.85+(i%3)*.15)));cm.computeBoundingSphere();sub.add(cm);
   add(mirrorGeo(q),metalMat('plata',{color:0xeef2f4,roughness:.03}),'Espejo',false).scale.set(.75,1,.75);
   bouquet(bag,{...col,c:new THREE.Vector3(0,-.035,0),r:.13,polarMax:1.15,hydra:.35,leaves:18,cloud:.5});break}
 }
 flowerMeshes(bag,q,g,cfg);return g;
}

/* ------------------------------------------------------------------------------------------
 * 9. Vajilla: plato base, trinche, ensalada, cubiertos, copas y servilleta por comensal
 * ---------------------------------------------------------------------------------------- */
const plateGeo=(q,scale=1)=>cachedGeo('plato'+q+scale,()=>planarUV(lathe([[0,.0045],[.07,.0045],[.075,.001],[.08,0],[.085,.0015],[.125,.012],[.132,.0155],[.135,.0172],[.1335,.0186],[.128,.0182],[.1,.0102],[.09,.0078],[.06,.0076],[0,.0076]].map(([r,y])=>[r*scale,y]),q==='alta'?44:24),.135*scale));
const chargerGeo=q=>cachedGeo('base'+q,()=>planarUV(lathe([[0,.001],[.14,.001],[.15,0],[.158,.002],[.165,.006],[.1655,.0095],[.162,.0128],[.155,.0135],[.149,.0115],[.143,.0075],[.13,.0066],[.08,.0066],[0,.0066]],q==='alta'?48:28),.17));
// Siluetas de cubiertos extruidas (grosor 2.2 mm), mango hacia el comensal.
function cutleryShape(kind){const s=new THREE.Shape();
 if(kind==='tenedor'||kind==='tenedorChico'){const L=kind==='tenedor'?.19:.17,tw=.0036,n=4,W=.0112,gw=(2*W-n*tw)/(n-1),base=L-.045;
  s.moveTo(-.009,.004);s.quadraticCurveTo(0,-.004,.009,.004);s.lineTo(.0115,.035);s.lineTo(.0042,L-.075);s.quadraticCurveTo(.004,L-.06,W,L-.048);
  let x=W;for(let i=0;i<n;i++){s.lineTo(x,L-(i===0||i===n-1?.002:0));s.lineTo(x-tw,L);x-=tw;if(i<n-1){s.lineTo(x,base+.002);s.quadraticCurveTo(x-gw/2,base-.001,x-gw,base+.002);x-=gw}}
  s.lineTo(-W,L-.048);s.quadraticCurveTo(-.004,L-.06,-.0042,L-.075);s.lineTo(-.0115,.035);s.closePath();return s}
 if(kind==='cuchillo'){const L=.215;s.moveTo(-.0085,.004);s.quadraticCurveTo(0,-.004,.0085,.004);s.lineTo(.0095,.09);s.lineTo(.006,.1);s.lineTo(.0065,L-.012);s.quadraticCurveTo(.006,L,-.001,L);s.quadraticCurveTo(-.009,L-.03,-.0095,L-.06);s.lineTo(-.0085,.1);s.lineTo(-.0055,.095);s.lineTo(-.0095,.09);s.closePath();return s}
 const L=.18;s.moveTo(-.0095,.004);s.quadraticCurveTo(0,-.005,.0095,.004);s.lineTo(.0105,.04);s.lineTo(.0034,.108);s.absellipse(0,.143,.0205,.034,-Math.PI/2+.17,Math.PI*1.5-.17,false);s.lineTo(-.0034,.108);s.lineTo(-.0105,.04);s.closePath();return s}
function cutleryPiece(kind,q,x){const g=new THREE.ExtrudeGeometry(cutleryShape(kind),{depth:.0022,bevelEnabled:false,curveSegments:q==='alta'?8:4}),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i);let z=p.getZ(i);if(Y<.05)z+=.005*Math.pow(1-Y/.05,2);if(kind==='cuchara'&&Y>.108){const d=(X/.0205)**2+((Y-.143)/.034)**2;if(d<1)z-=.006*(1-d)}p.setZ(i,z)}
 g.computeVertexNormals();g.rotateX(-Math.PI/2);g.translate(x,.0012,.115);return g}
const cutleryGeo=(mode,q)=>cachedGeo('cubiertos'+mode+q,()=>{const list=mode==='completo'?[['tenedor',-.197],['tenedorChico',-.226],['cuchillo',.197],['cuchara',.227]]:mode==='estrecho'?[['tenedor',-.182],['cuchillo',.182],['cuchara',.208]]:[['tenedor',-.152],['cuchillo',.152]];
 return mergeGeos(list.map(([k,x])=>cutleryPiece(k,q,x)))});
// Copa (perfil Lathe con pared exterior e interior). h altura total, stem altura del tallo.
function gobletPts(h,foot,stem,bowl,rim,peak,K){const pts=[[0,0],[foot,0],[foot+.001,.0018],[foot*.85,.0038],[foot*.45,.007],[.0075,.012],[.0042,.02],[.0042,stem-.012],[.0065,stem]];const b=h-stem,R=s=>s<peak?Math.max(.0065,bowl*Math.pow(Math.sin(s/peak*Math.PI/2),.75)):bowl+(rim-bowl)*Math.pow((s-peak)/(1-peak),1.4);
 for(let k=1;k<=K;k++){const s=k/K;pts.push([R(s),stem+s*b])}pts.push([rim-.0012,h]);for(let k=K;k>=1;k--){const s=k/K;if(s<.08)break;pts.push([Math.max(.002,R(s)-.0016),stem+s*b-.0006])}pts.push([0,stem+.012]);return pts}
const GLASS={agua:[.2,.037,.088,.043,.038,.55,[.155,-.21]],vino:[.195,.034,.095,.039,.031,.5,[.235,-.15]],flauta:[.225,.031,.105,.024,.022,.4,[.075,-.245]]};
const glassesGeo=(n,mode,q)=>cachedGeo('copas'+n+mode+q,()=>{const K=q==='alta'?8:5,S=q==='alta'?18:12,list=mode==='compacto'?['agua']:['agua','vino','flauta'].slice(0,n);
 return mergeGeos(list.map(k=>{const [h,f,st,b,r,pk,[x,z]]=GLASS[k],g=lathe(gobletPts(h,f,st,b,r,pk,K),S);g.translate(mode==='compacto'?.115:mode==='estrecho'?x*.85:x,0,mode==='compacto'?-.185:z);return g}))});
// Servilletas
const fanGeo=q=>cachedGeo('abanico'+q,()=>{const A=q==='alta'?72:36,Rn=q==='alta'?4:2,pos=[],idx=[],uv=[],pl=14;
 for(let j=0;j<=Rn;j++)for(let i=0;i<=A;i++){const th=i/A*Math.PI,r=.02+j/Rn*.11,tri=Math.abs((i/A*pl*2)%2-1)*2-1;pos.push(Math.cos(th)*r,Math.sin(th)*r*1.05,tri*.011*(r/.13));uv.push(i/A*3,j/Rn)}
 for(let j=0;j<Rn;j++)for(let i=0;i<A;i++){const a=j*(A+1)+i;idx.push(a,a+1,a+A+1,a+1,a+A+2,a+A+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.rotateX(-.18);return g});
// Servilleta rectangular: dos capas finas con el doblez redondeado visible a la izquierda.
const rectNapGeo=()=>cachedGeo('servRect',()=>{const a=new THREE.BoxGeometry(.115,.0025,.2);a.translate(0,.00125,0);const b=new THREE.BoxGeometry(.108,.0022,.196);b.translate(.0035,.0036,0);
 const fold=new THREE.CylinderGeometry(.0024,.0024,.2,8,1,true);fold.rotateX(Math.PI/2);fold.translate(-.0565,.0025,0);return mergeGeos([a,b,fold])});
const rollGeo=q=>cachedGeo('rollo'+q,()=>{const g=lathe([[0,-.1],[.027,-.1],[.029,-.096],[.024,-.085],[.019,-.06],[.018,0],[.019,.06],[.024,.085],[.029,.096],[.027,.1],[0,.1]],q==='alta'?20:10);g.rotateZ(Math.PI/2);return g});
const ringGeo=q=>cachedGeo('aro'+q,()=>{const g=new THREE.TorusGeometry(.0215,.004,q==='alta'?8:5,q==='alta'?24:12);g.rotateY(Math.PI/2);return g});

const VAJ={
 clasica:{charger:()=>metalMat('oro',{roughness:.3,bumpMap:beadTex(),bumpScale:3}),plate:'white',cut:'plata'},
 dorada:{charger:()=>metalMat('oro',{roughness:.16,bumpMap:beadTex(),bumpScale:3}),plate:'gold',cut:'oro'},
 plata:{charger:()=>metalMat('plata',{roughness:.2,bumpMap:beadTex(),bumpScale:3}),plate:'white',cut:'plata'},
 moderna:{charger:()=>new THREE.MeshStandardMaterial({color:0x1d1d20,roughness:.62,metalness:.25,envMap:envTex(),envMapIntensity:.6}),plate:'white',cut:'negro'},
 rustica:{charger:()=>{const t=rattanTex();return new THREE.MeshStandardMaterial({map:t.map,bumpMap:t.bump,bumpScale:2,roughness:.85})},plate:'stone',cut:'bronce'}
};
function plateMat(kind){
 if(kind==='stone')return new THREE.MeshPhysicalMaterial({color:0xebe3d3,roughness:.45,clearcoat:.4,clearcoatRoughness:.3,envMap:envTex(),envMapIntensity:.6});
 const o={color:0xfbfaf6,roughness:.2,clearcoat:.8,clearcoatRoughness:.08,envMap:envTex(),envMapIntensity:.8};if(kind==='gold'){const t=rimTex();Object.assign(o,{color:0xffffff,map:t.map,metalnessMap:t.metal,metalness:1})}
 return new THREE.MeshPhysicalMaterial(o)}
function cutleryMat(kind){if(kind==='bronce')return metalMat('#a98652',{roughness:.38});if(kind==='negro')return metalMat('negro',{roughness:.42});return metalMat(kind,{roughness:kind==='plata'?.14:.2})}

// Puntos de cada puesto: borde de la mesa frente a cada silla, con orientación hacia el comensal.
function placeSettings(t,chairs){
 const round=t.shape==='round',R=t.w/2,hx=t.w/2,hz=round?R:t.d/2,hits=[];
 for(const c of chairs||[]){if(!c||!Number.isFinite(c.x)||!Number.isFinite(c.z)||!Number.isFinite(c.angle))continue;const ox=Math.sin(c.angle),oz=Math.cos(c.angle),dx=-ox,dz=-oz;let s;
  if(round){const b=c.x*dx+c.z*dz,cc=c.x*c.x+c.z*c.z-R*R,disc=b*b-cc;if(disc<0)continue;s=-b-Math.sqrt(disc)}
  else{let tn=-Infinity,tf=Infinity;for(const [p,d,h] of [[c.x,dx,hx],[c.z,dz,hz]]){if(Math.abs(d)<1e-9){if(Math.abs(p)>h){tn=Infinity;break}continue}const t1=(-h-p)/d,t2=(h-p)/d;tn=Math.max(tn,Math.min(t1,t2));tf=Math.min(tf,Math.max(t1,t2))}if(tn>tf||!Number.isFinite(tn))continue;s=tn}
  if(s<0||s>1.6)continue;hits.push({x:c.x+dx*s,z:c.z+dz*s,ox,oz,a:c.angle,cx:c.x,cz:c.z})}
 let chairGap=Infinity;for(let i=0;i<hits.length;i++)for(let j=i+1;j<hits.length;j++)chairGap=Math.min(chairGap,Math.hypot(hits[i].cx-hits[j].cx,hits[i].cz-hits[j].cz));
 const centers=r=>hits.map(h=>({...h,px:h.x-h.ox*(.04+r),pz:h.z-h.oz*(.04+r)}));
 const angDiff=(a,b)=>Math.abs(((a-b)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);
 // En esquinas de mesas cuadradas/rectangulares los puestos perpendiculares chocan: se deslizan
 // (máx. 12 cm) a lo largo de su lado, alejándose de la esquina.
 const relax=list=>{for(let it=0;it<6;it++)for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const A=list[i],B=list[j];if(angDiff(A.a,B.a)<.9)continue;const d=Math.hypot(A.px-B.px,A.pz-B.pz);if(d>=.42)continue;const push=(.42-d)/2;
  for(const [P,Q] of [[A,B],[B,A]]){const rx=Math.cos(P.a),rz=-Math.sin(P.a),sg=Math.sign((P.px-Q.px)*rx+(P.pz-Q.pz)*rz)||1,k=Math.max(-.12,Math.min(.12,(P.shift||0)+sg*push)),dl=k-(P.shift||0);P.shift=k;P.px+=rx*dl;P.pz+=rz*dl}}return list};
 // separación útil: entre puestos paralelos cuenta la distancia; entre perpendiculares se da 8 cm de holgura
 const gapOf=list=>{let W=Infinity;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const d=Math.hypot(list[i].px-list[j].px,list[i].pz-list[j].pz);W=Math.min(W,angDiff(list[i].a,list[j].a)<.9?d:d+.08)}return W};
 let list=relax(centers(.165)),W=gapOf(list);
 const mode=chairGap<.55||W<.39?'compacto':W<.5?'estrecho':'completo';if(mode==='compacto')list=relax(centers(.135));
 return {list,mode,W,chairGap};
}
function buildTableware(t,st,q,ctx,surfY,runner,group){
 const v=st.vajilla,sv=st.servilleta;if(!v.on&&!sv.on)return {mode:'ninguno',n:0};
 const {list,mode,W}=placeSettings(t,ctx.chairs);if(!list.length)return {mode,n:0};
 const yOf=p=>surfY+(runner&&Math.abs(p.pz)<runner.hw+.15&&Math.abs(p.px)<runner.X0+.05?runner.top-surfY:0)+.0005;
 const base=p=>M4().compose(new THREE.Vector3(p.px,yOf(p),p.pz),new THREE.Quaternion().setFromAxisAngle(UP,p.a),new THREE.Vector3(1,1,1));
 const at=(p,x,y,z,q2)=>base(p).multiply(compose(x,y,z,q2));
 const mk=(geo,mat,name,fn,opt)=>{const bag={m:[],c:[]};list.forEach(p=>{const m=fn(p);if(m){bag.m.push(m);bag.c.push(new THREE.Color(1,1,1))}});if(bag.m.length)group.add(instanced(geo,mat,bag,name,opt))};
 const spec=VAJ[v.tipo],charger=v.on&&v.base&&mode!=='compacto',lift=charger?.0068:0;
 if(v.on){
  if(charger)mk(chargerGeo(q),spec.charger(),'Platos base',p=>base(p));
  const plates=new THREE.InstancedMesh(plateGeo(q),plateMat(spec.plate),list.length*((mode==='completo'&&q==='alta'&&v.tipo!=='moderna')?2:1));plates.name='Platos';let i=0;
  for(const p of list){plates.setMatrixAt(i++,at(p,0,lift,0));if(i<plates.count&&plates.count>list.length)plates.setMatrixAt(i++,at(p,0,lift+.0082,0,null).multiply(compose(0,0,0,null,new THREE.Vector3(.78,1,.78))))}
  plates.receiveShadow=true;plates.computeBoundingSphere();group.add(plates);
  if(v.cubiertos)mk(cutleryGeo(mode,q),cutleryMat(spec.cut),'Cubiertos',p=>base(p),{receive:true});
  const nG=mode==='compacto'?Math.min(1,v.copas):mode==='estrecho'?Math.min(2,v.copas):v.copas;
  if(nG)mk(glassesGeo(nG,mode,q),glassMat(),'Copas',p=>base(p)),group.children[group.children.length-1].renderOrder=3;
 }
 if(sv.on&&mode!=='compacto'){
  const mat=new THREE.MeshStandardMaterial({color:sv.color,roughness:.9,normalMap:weaveTex(),normalScale:new THREE.Vector2(.4,.4),side:THREE.DoubleSide});
  const top=v.on?lift+.0165:.001;
  if(sv.doblez==='abanico')mk(fanGeo(q),mat,'Servilletas en abanico',p=>at(p,0,top-.004,-.03),{cast:true});
  else if(sv.doblez==='aro'){mk(rollGeo(q),mat,'Servilletas enrolladas',p=>at(p,0,top+.017,0),{cast:true});mk(ringGeo(q),cutleryMat(spec.cut==='negro'?'negro':spec.cut),'Servilleteros',p=>at(p,0,top+.017,0))}
  else{const left=mode==='completo'&&W>=.62;mk(rectNapGeo(),mat,'Servilletas dobladas',p=>left?at(p,-.3,.003,.01):at(p,0,top+.001,.01,new THREE.Quaternion().setFromAxisAngle(UP,.0)),{cast:true})}
 }
 return {mode,n:list.length};
}

/* ------------------------------------------------------------------------------------------
 * 10. API pública
 * ---------------------------------------------------------------------------------------- */
function build(table,style,ctx={}){
 if(!table||!['round','square','rectangle'].includes(table.shape)||!(table.w>0)||!(table.tableHeight>0))throw Error('Mesa no válida para el montaje');
 const t={...table,d:table.shape==='rectangle'?table.d:table.w},st=normalize(style),q=ctx.quality==='media'?'media':'alta',seed=(Number.isFinite(table.id)?table.id:1)*7919+13;
 const group=new THREE.Group();group.name='Montaje de mesa';
 const y0=t.tableHeight+.035;let cloth=null,runner=null;
 if(st.mantel.on){cloth=buildCloth(t,st.mantel,q,seed);group.add(cloth.mesh)}
 const surfY=cloth?cloth.yt:y0;
 if(st.camino.on){runner=buildRunner(t,st.camino,q,cloth);group.add(runner.mesh)}
 const topY=runner?runner.top:surfY;
 // centro(s): en mesas largas se reparten varios a lo largo; si hay número se deja libre el centro exacto
 let centers=[];
 if(st.centro.on&&st.centro.tipo!=='ninguno'){
  const fp=FOOTPRINT[st.centro.tipo],n=t.shape==='rectangle'&&t.w>=2?Math.max(2,Math.round(t.w/1.2)):1;
  if(n>1)for(let i=0;i<n;i++)centers.push((i+.5)/n*t.w-t.w/2);else centers.push(st.numero.on?fp+.06:0);
  if(st.numero.on)centers=centers.map(x=>Math.abs(x)<fp+.05?Math.sign(x||1)*(fp+.06):x);
  centers.forEach((x,i)=>{const c=buildCenter(st.centro,q,seed+i*31,topY);c.position.x=x;group.add(c)});
 }
 const ware=buildTableware(t,st,q,ctx,surfY,runner,group);
 group.userData.decor={topY,clothTopY:surfY,numberSlot:st.numero.on?{x:0,y:topY,z:0,r:.05}:null,placeMode:ware.mode,places:ware.n,centerX:centers,quality:q};
 return group;
}
function dispose(group){
 if(!group)return;const mats=new Set(),texs=new Set();
 group.traverse(o=>{if(o.geometry&&!sharedGeo.has(o.geometry))o.geometry.dispose();if(o.isInstancedMesh)o.dispose();
  for(const m of [].concat(o.material||[])){mats.add(m);for(const k of ['map','normalMap','roughnessMap','bumpMap','alphaMap','metalnessMap','envMap'])if(m[k]&&!sharedTex.has(m[k]))texs.add(m[k])}});
 mats.forEach(m=>m.dispose());texs.forEach(t=>t.dispose());
}
window.JCHDecor={catalog,defaults:clone(defaults),normalize,merge,build,dispose};
})();
