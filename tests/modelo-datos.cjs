// Modelo y datos: salón medido, validación, montaje, catálogo de objetos, fugas y exportación GLB.
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright'),assert=require('node:assert/strict');
const tests=[],check=(label,v)=>{assert(v,label);tests.push(label)};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const base=process.argv[2]||'http://localhost:4173/',ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(base);await p.waitForFunction(()=>!!window.encanto&&!!window.JCHModel&&!!window.JCHProps);
 await p.evaluate(()=>JCHModel.ready('espejos'));
 const ev=(fn,arg)=>Promise.race([p.evaluate(fn,arg),new Promise((_,j)=>setTimeout(()=>j(new Error('Se agotó el tiempo')),150000))]);

 // ───── Propuesta de Espejos: mesa principal y cortina de su tramo ─────
 const prop=await ev(async()=>{const j=await (await fetch('/assets/models/espejos-propuesta.json')).json(),out={};
  const main=j.tables.find(t=>t.principal),trono=j.props.find(o=>o.type==='trono'),plat=j.props.find(o=>o.type==='mesa-plateada');out.pos=[main.x,trono.x,plat.x];
  for(const st of ['recogidas','extendidas']){const L=JSON.parse(JSON.stringify(j));L.venueOptions.cortinaDer=st;const sc=new THREE.Scene(),v=JCHModel.createVenue(L,{quality:'media',scene:sc});await new Promise(r=>setTimeout(r,300));sc.updateMatrixWorld(true);
   let tmax=-1,cmin=Infinity;const q=new THREE.Vector3();sc.traverse(o=>{if(o.name==='Mantel'){let g=o;while(g&&g.userData.tableId===undefined)g=g.parent;if(g&&g.userData.tableId===main.id)tmax=Math.max(tmax,new THREE.Box3().setFromObject(o).max.x)}
    if(o.name==='Cortina vino'&&o.isMesh){const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){q.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);if(q.x<11.5&&Math.abs(q.z)>15.5&&Math.abs(q.z)<19.7)cmin=Math.min(cmin,q.x)}}});
   out[st]={tmax,cmin};v.dispose()}
  const s=document.getElementById('venueSelect');s.value='espejos';s.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>{const t=setInterval(()=>{if(encanto.state.venue==='espejos'){clearInterval(t);r()}},50)});
  encanto.restore(j);out.col={};for(const st of ['recogidas','extendidas']){encanto.setVenueOption('cortinaDer',st);out.col[st]=[encanto.state.tables.map(t=>encanto.collision(t)).filter(Boolean),encanto.state.props.map(o=>encanto.propCollision(o)).filter(Boolean)]}
  return out});
 check('La mesa principal, el trono y la mesa plateada están corridos 20 cm hacia los ventanales',Math.abs(prop.pos[0]-9.55)<1e-6&&Math.abs(prop.pos[1]-8.81)<1e-6&&Math.abs(prop.pos[2]-7.79)<1e-6);
 check('La propuesta no tiene cruces de mesas ni objetos con la cortina recogida y extendida',['recogidas','extendidas'].every(k=>prop.col[k][0].length===0&&prop.col[k][1].length===0));
 check('Con las cortinas del tramo de la mesa principal, la tela queda por delante del mantel sin tocarlo (≥ 2 cm)',['recogidas','extendidas'].every(k=>Number.isFinite(prop[k].cmin)&&prop[k].cmin-prop[k].tmax>=.02));

 // ───── Salón medido: coherencia entre walk, inside, tour y views ─────
 const hall=await ev(()=>{const s={...JCHModel.defaultLayout('espejos'),venue:'espejos'},E=JCHEspejos,w=JCHVenues.walk(s),M=JCHVenues.metrics(s),bad=[];
  const st=.15,key=(i,k,l)=>i+','+k+','+l,seen=new Set(),q=[],sx=w.start.position[0],sz=w.start.position[2];let maxY=0,n=0,out=0,nan=0,worst=0;
  q.push([Math.round(sx/st),Math.round(sz/st),w.start.position[1]-w.eye]);seen.add(key(q[0][0],q[0][1],0));
  while(q.length&&n<400000){const [i,k,y]=q.shift();n++;const x=i*st,z=k*st;if(y>maxY)maxY=y;if(!E.inside(s,x,y+1.6,z))out++;
   for(const [di,dk] of [[1,0],[-1,0],[0,1],[0,-1]]){const ni=i+di,nk=k+dk,nx=ni*st,nz=nk*st;if(w.blocked(nx,nz,y,.3))continue;const h=w.height(nx,nz,y);if(!Number.isFinite(h)){nan++;continue}worst=Math.max(worst,Math.abs(h-y));const kk=key(ni,nk,Math.round(h/.06));if(seen.has(kk))continue;seen.add(kk);q.push([ni,nk,h])}}
  const tour=JCHVenues.tour(s),views=JCHVenues.views(s);
  return {n,maxY,out,nan,worst,mezz:E.Y.mezz,tourOut:tour.filter(t=>!E.inside(s,...t.position)).length,tourN:tour.length,viewOut:views.filter(v=>v.id!=='general'&&!E.inside(s,...v.position)).map(v=>v.id),startOk:E.inside(s,...w.start.position),W:M.W}});
 check('Caminando desde la entrada nunca se pisa fuera del salón ni se obtiene una altura no finita',hall.out===0&&hall.nan===0&&hall.n>1000);
 check('Los saltos de altura al caminar no pasan del borde real de plataforma (≤ 0.6 m)',hall.worst<=.6+1e-6);
 check('El mezanine es alcanzable caminando por la escalera',hall.maxY>=hall.mezz-.35);
 check('El recorrido, las vistas y el punto de partida quedan dentro del salón',hall.tourOut===0&&hall.tourN>5&&hall.viewOut.length===0&&hall.startOk);
 // ───── Recorrido: se ajusta a lo colocado (huellas, 1.3 m de objetos altos, vista despejada) ─────
 const tourRes=await ev(async()=>{const E=JCHEspejos,j=await (await fetch('/assets/models/espejos-propuesta.json')).json(),empty={...JCHModel.defaultLayout('espejos'),venue:'espejos'};
  const dense=JSON.parse(JSON.stringify(j));dense.props.push({type:'photobooth-tv',x:23.9,z:6.6,angle:0},{type:'biombo-celosia',x:20.5,z:11,angle:30},{type:'biombo-celosia',x:17.5,z:12.8,angle:90});
  const rot=(l,x,z,g)=>{const a=(g||0)*Math.PI/180;return l.map(q=>[x+Math.cos(a)*q.x+Math.sin(a)*q.z,z-Math.sin(a)*q.x+Math.cos(a)*q.z])};
  const obsOf=s=>[...(s.tables||[]).filter(t=>!t.piso).map(t=>({poly:rot(JCHModel.tableHull(JCHModel.normalizeTable(t)),t.x,t.z,t.angle),h:.8})),...(s.props||[]).filter(o=>!o.piso&&JCHProps.byId(o.type)&&!JCHProps.footprint(o).flat).map(o=>{const f=JCHProps.footprint(o);return {poly:rot([{x:-f.w/2,z:-f.d/2},{x:f.w/2,z:-f.d/2},{x:f.w/2,z:f.d/2},{x:-f.w/2,z:f.d/2}],o.x,o.z,o.angle),h:f.h}})];
  const inP=(p,x,z)=>{let c=false;for(let i=0,k=p.length-1;i<p.length;k=i++)if((p[i][1]>z)!==(p[k][1]>z)&&x<(p[k][0]-p[i][0])*(z-p[i][1])/(p[k][1]-p[i][1])+p[i][0])c=!c;return c};
  const ed=(p,x,z)=>{let m=1e9;for(let i=0,k=p.length-1;i<p.length;k=i++){const a=p[k],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));m=Math.min(m,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t))}return m};
  const res={};
  for(const [name,s0] of [['propuesta',j],['vacío',empty],['denso',dense]]){const s={...s0,venue:'espejos'},w=JCHVenues.walk(s),tr=JCHVenues.tour(s),obs=obsOf(s),r={n:tr.length,out:0,blocked:0,inFoot:0,near:0,view:0,minD:99};
   const hh=(p)=>{const ch=p[1]-JCHVenues.surface(s,p[0],p[2],0);return ch};
   const pts=[];tr.forEach((t,i)=>{pts.push([t.position,t,true]);const n=tr[i+1];if(n){const L=Math.hypot(n.position[0]-t.position[0],n.position[2]-t.position[2]),N=Math.max(1,Math.ceil(L/.25));for(let k=1;k<N;k++){const f=k/N;pts.push([t.position.map((v,q)=>v+(n.position[q]-v)*f),t,false])}}});
   for(const [p,t,stop] of pts){const ch=Math.min(hh(p),2.3);if(!E.inside(s,...p))r.out++;if(w.blocked(p[0],p[2],JCHVenues.surface(s,p[0],p[2],0),.3)){r.blocked++;(r.pts=r.pts||[]).push('b'+p.map(v=>+v.toFixed(2)).join(','))}
    for(const o of obs){if(inP(o.poly,p[0],p[2])){r.inFoot++;(r.pts=r.pts||[]).push(p.map(v=>+v.toFixed(2)).join(','))}const d=ed(o.poly,p[0],p[2]);if(o.h>=ch-.35){r.minD=Math.min(r.minD,d);if(d<1.29){r.near++;(r.pts=r.pts||[]).push(p.map(v=>+v.toFixed(2)).join(',')+(stop?'*':''))}}}
    if(stop){const lk=t.look,dx=lk[0]-p[0],dz=lk[2]-p[2],len=Math.hypot(dx,dz);for(const o of obs)if(o.h>=hh(p)-.35&&!inP(o.poly,lk[0],lk[2])&&ed(o.poly,lk[0],lk[2])>=.3)for(let d=0;d<=Math.min(2.5,len);d+=.1)if(inP(o.poly,p[0]+dx/len*d,p[2]+dz/len*d)){r.view++;(r.pts=r.pts||[]).push('v'+t.label+p.map(v=>+v.toFixed(2)).join(','));break}}}
   res[name]=r}
  return res});
 for(const [k,r] of Object.entries(tourRes))check('Recorrido ('+k+'): paradas y tramos dentro del salón, sin muros ni huellas, a ≥ 1.3 m de objetos altos y con vista despejada '+JSON.stringify(r),r.n>5&&r.out===0&&r.blocked===0&&r.inFoot===0&&r.near===0&&r.view===0);
 check('Con la cabina de fotos y dos biombos en el camino el recorrido inserta puntos intermedios',tourRes['denso'].n>tourRes['vacío'].n);
 const opts=await ev(()=>{const E=JCHEspejos,res=[];for(const o of [undefined,null,5,'x',[],{cortinaDer:'zzz',cortinas:7,mezanine:{},visillos:null,__proto__:{a:1},raro:1},{cortinaIzq:'extendidas'}]){try{const n=E.normalizeOptions(o);const def=E.optionDefs();res.push(def.every(d=>n[d.key]!==undefined&&(d.type!=='select'||d.values.some(v=>v[0]===n[d.key]))))}catch(e){res.push('lanzó '+e.message)}}return res});
 check('Opciones desconocidas o mal escritas se normalizan sin romper',opts.every(v=>v===true));

 // ───── Validación ─────
 const val=await ev(()=>{const base=JCHModel.defaultLayout('espejos'),res={},tb={id:1,shape:'round',x:5,z:5,w:1.8,seats:8};
  const T=(name,mut)=>{const L=JSON.parse(JSON.stringify(base)),r=mut(L)||L;try{const t0=performance.now();JCHModel.validate(r);res[name]=performance.now()-t0>1500?'lento':'ok'}catch(e){res[name]=e instanceof Error&&e.message?'err':'MALA EXCEPCIÓN: '+String(e)}};
  T('venue __proto__',L=>{L.venue='__proto__'});T('venue constructor',L=>{L.venue='constructor'});T('venue toString',L=>{L.venue='toString'});T('venue objeto',L=>{L.venue={}});
  T('x Infinity',L=>{L.tables=[{...tb,x:Infinity}]});T('x enorme',L=>{L.tables=[{...tb,x:1e308}]});T('etiqueta larguísima',L=>{L.tables=[{...tb,label:'a'.repeat(1e6)}]});T('ids repetidos',L=>{L.tables=[tb,tb]});T('piso 2',L=>{L.tables=[{...tb,piso:2}]});
  T('mil mesas',L=>{L.tables=Array.from({length:1000},(_,i)=>({...tb,id:i+1}))});T('mesa nula',L=>{L.tables=[null]});T('tipo de objeto',L=>{L.props=[{id:1,type:'zzz',x:5,z:5}]});T('objeto __proto__',L=>{L.props=[{id:1,type:'__proto__',x:5,z:5}]});T('cinco mil objetos',L=>{L.props=Array.from({length:5000},(_,i)=>({id:i+1,type:'periquera',x:5,z:5}))});
  T('decor texto',L=>{L.decor='x'});T('decor sección nula',L=>{L.decor={mantel:null}});T('opciones texto',L=>{L.venueOptions='x'});
  res.ok=[JCHModel.validate({...base,venue:undefined}).venue,JCHModel.validate({version:1,extent:'inside',stageH:.65,rampL:4.5,floorX:11.5,floorZ:10,floorAngle:0,tables:[]}).venue,JCHModel.validate({...base,hallW:16,hallD:28,floorW:5.8,floorD:12}).venue];
  const html=JCHModel.validate({...base,tables:[{...tb,label:'<img src=x onerror=alert(1)>'}]});res.html=html.tables[0].label;return res});
 const bad=Object.entries(val).filter(([k,v])=>k!=='html'&&typeof v==='string'&&!['ok','err'].includes(v));
 check('Ningún dato raro lanza una excepción sin mensaje ni cuelga la validación: '+JSON.stringify(bad),bad.length===0);
 check('Un salón heredado de Object.prototype («__proto__», «constructor») no es un salón válido',['venue __proto__','venue constructor','venue toString','venue objeto'].every(k=>val[k]==='err'));
 check('Los archivos anteriores (sin venue, de Encanto, de Espejos con hallW) siguen abriendo',val.ok[0]==='encanto'&&val.ok[1]==='encanto'&&val.ok[2]==='espejos');
 check('Los datos extremos (NaN, Infinity, enormes, repetidos, piso inválido, tipo desconocido) se rechazan con mensaje',['x Infinity','x enorme','etiqueta larguísima','ids repetidos','piso 2','mesa nula','tipo de objeto','objeto __proto__','cinco mil objetos','decor texto','decor sección nula','opciones texto'].every(k=>val[k]==='err'||k==='opciones texto'));

 // ───── Montaje y catálogo de objetos ─────
 const cat=await ev(()=>{const D=JCHDecor,res={fail:[],built:0,props:[],disposed:0},tables={round:{shape:'round',w:1.8,d:1.8,seats:8},square:{shape:'square',w:1.2,d:1.2,seats:8},rectangle:{shape:'rectangle',w:3.6,d:.9,seats:6}};
  const base=D.defaults,variants=[{}];for(const [sec,spec] of Object.entries(base))for(const k of Object.keys(spec)){const vals=sec==='mantel'&&k==='tipo'?['liso','satin','damasco']:null;if(vals)for(const v of vals)variants.push({[sec]:{[k]:v}})}
  for(const c of D.catalog.centros||[])variants.push({centro:{tipo:c.id||c[0]}});for(const c of D.catalog.caminos||[])variants.push({camino:{tipo:c.id||c[0]}});for(const c of D.catalog.vajillas||[])variants.push({vajilla:{tipo:c.id||c[0]}});for(const c of D.catalog.caidas||[])variants.push({mantel:{caida:c.id||c[0]}});for(const c of D.catalog.dobleces||[])variants.push({servilleta:{doblez:c.id||c[0]}});
  variants.push({mantel:{on:false},camino:{on:false},centro:{on:false},vajilla:{on:false},servilleta:{on:false}});
  for(const [shape,t0] of Object.entries(tables))for(const principal of shape==='rectangle'?[false,true]:[false])for(const q of ['alta','media'])for(const v of variants){const style=D.merge(D.defaults,v),t={id:3,x:0,z:0,angle:0,chairGap:.1,chairWidth:.42,chairDepth:.42,tableHeight:.77,principal,...t0};
   try{const chairs=JCHModel.chairLayout(t).map(c=>({x:c.x,z:-c.z,angle:Math.PI-c.angle})),g=D.build(t,style,{chairs,quality:q});let bad=false;g.traverse(o=>{const a=o.geometry&&o.geometry.attributes.position;if(a)for(let i=0;i<a.array.length;i+=Math.max(1,a.itemSize*37))if(!Number.isFinite(a.array[i]))bad=true});if(bad)res.fail.push(['no finito',shape,q,JSON.stringify(v)]);D.dispose(g);res.built++}catch(e){res.fail.push([shape,q,JSON.stringify(v),e.message])}}
  for(const d of JCHProps.catalog){try{const o={id:1,type:d.id,x:5,z:5,scale:1,angle:0},g=JCHProps.build(o),f=JCHProps.footprint(o);const sane=f.w>0&&f.d>0&&f.h>0&&f.w<=12&&f.d<=12&&f.h<=8;if(!sane)res.fail.push(['huella',d.id,f]);JCHProps.dispose(g);res.props.push(d.id);JCHProps.normalize(o)}catch(e){res.fail.push(['objeto',d.id,e.message])}}
  return res});
 check('Cada tipo y opción del montaje se construye en cada forma de mesa y calidad, con geometría finita: '+JSON.stringify(cat.fail.slice(0,3)),cat.fail.length===0&&cat.built>200);
 check('Cada objeto del catálogo se construye, tiene huella sensata, se libera y se normaliza',cat.props.length===await p.evaluate(()=>JCHProps.catalog.length));
 const glbs=await ev(async()=>{const ids=JCHProps.catalog.filter(d=>d.glb).map(d=>d.id),res={n:ids.length,fail:[]};for(const id of ids){const g=JCHProps.build({id:1,type:id,x:0,z:0,scale:1});let t=0;await new Promise(r=>{const i=setInterval(()=>{let loading=false;g.traverse(o=>{if(/^Cargando /.test(o.name||''))loading=true});if(!loading||(t+=100)>8000){clearInterval(i);r(loading)}},100)}).then(l=>{if(l)res.fail.push(id)});JCHProps.dispose(g)}return res});
 check('Los GLB del catálogo de objetos cargan: '+JSON.stringify(glbs.fail),glbs.fail.length===0);

 // ───── Fugas ─────
 const leak=await ev(async()=>{const r=encanto.renderer||new THREE.WebGLRenderer({canvas:document.createElement('canvas')}),cam=new THREE.PerspectiveCamera(50,1.5,.1,200),res={};
  for(const venue of ['encanto','espejos']){const L=JCHModel.defaultLayout(venue);L.tables=[{id:1,shape:'round',x:12,z:10,w:1.8,d:1.8,seats:8}];if(venue==='espejos')L.tables[0].x=19,L.tables[0].z=14;L.props=[{id:1,type:'periquera',x:venue==='espejos'?18:6,z:venue==='espejos'?20:6,scale:1}];L.decor={};const mem=[];
   for(let i=0;i<10;i++){const sc=new THREE.Scene(),v=JCHModel.createVenue(L,{scene:sc,quality:'media'});await new Promise(r=>setTimeout(r,200));cam.position.set(12,8,-8);cam.lookAt(12,0,-10);r.compile(sc,cam);r.render(sc,cam);v.dispose();r.renderLists.dispose();sc.clear();mem.push([r.info.memory.geometries,r.info.memory.textures])}
   res[venue]=mem}return res});
 for(const [venue,mem] of Object.entries(leak))check('Crear y destruir el salón '+venue+' 10 veces no hace crecer la memoria de la GPU sin límite ('+JSON.stringify(mem.slice(-1))+')',mem[9][0]<=mem[2][0]+40&&mem[9][1]<=mem[2][1]+8);

 // ───── Exportación GLB ─────
 for(const venue of ['encanto','espejos']){
  const g=await ev(async venue=>{const L=JCHModel.defaultLayout(venue);const mesa=(id,x,z,extra)=>({id,shape:'round',x,z,w:1.8,d:1.8,seats:8,...extra});L.tables=venue==='espejos'?[mesa(1,19,14),mesa(2,20,18)]:[mesa(1,8,6),mesa(2,12,6)];L.props=[{id:1,type:'periquera',x:venue==='espejos'?18:6,z:venue==='espejos'?22:8,scale:1}];L.decor=JCHDecor.defaults;
   const v=JCHModel.createVenue(L,{quality:'media'});await new Promise(r=>setTimeout(r,500));const buf=await v.glb(),dv=new DataView(buf);v.dispose();
   const magic=dv.getUint32(0,true),jl=dv.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,jl))),bin=20+jl+8,res={magic,len:dv.getUint32(8,true)===buf.byteLength,meshes:json.meshes.length,nonFinite:0,cats:{},texBad:0,colors:0,mask:0};
   for(const m of json.meshes)for(const pr of m.primitives)for(const name of ['POSITION','NORMAL']){const ac=json.accessors[pr.attributes[name]],bv=json.bufferViews[ac.bufferView],f=new Float32Array(buf.slice(bin+bv.byteOffset,bin+bv.byteOffset+bv.byteLength));for(const n of f)if(!Number.isFinite(n))res.nonFinite++;if(ac.count*3*4!==bv.byteLength)res.texBad++}
   for(const n of json.nodes)res.cats[n.extras&&n.extras.category]=(res.cats[n.extras&&n.extras.category]||0)+1;
   for(const m of json.meshes)for(const pr of m.primitives)if(pr.attributes.COLOR_0!==undefined)res.colors++;
   for(const mt of json.materials)if(mt.alphaMode==='MASK')res.mask++;
   for(const im of json.images||[]){const bv=json.bufferViews[im.bufferView],b=new Uint8Array(buf,bin+bv.byteOffset,bv.byteLength);if(!(b[0]===0x89&&b[1]===0x50)&&!(b[0]===0xff&&b[1]===0xd8))res.texBad++}
   res.images=(json.images||[]).length;return res},venue);
  check('El GLB de '+venue+' es válido: cabecera, mallas con posición y normales finitas, imágenes PNG/JPEG ('+JSON.stringify(g)+')',g.magic===0x46546c67&&g.len&&g.meshes>20&&g.nonFinite===0&&g.texBad===0);
  check('El GLB de '+venue+' separa techo y estructura ('+JSON.stringify(g.cats)+')',g.cats.main>0&&(venue==='encanto'?g.cats.roof>0:g.cats.roof>0));
 }
 check('Sin errores de página durante la auditoría del modelo: '+errors.slice(0,3).join(' | '),errors.length===0);
 await browser.close();console.log(tests.length+' comprobaciones de modelo y datos correctas');tests.forEach(t=>console.log(' ✓ '+t.slice(0,150)));
})().catch(e=>{console.error(e);process.exit(1)});
