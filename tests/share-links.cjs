// Enlaces cortos + vista de cliente. Uso: node tests/share-links.cjs
// Levanta scripts/dev.mjs en un puerto libre con el mock RPC (JCH_RPC_URL=/__mock/rpc) y prueba todo el flujo.
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),net=require('net'),{spawn}=require('child_process');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'artifacts','share-links');
const tests=[];function check(label,value){assert(value,label);tests.push(label);console.log('  ✓ '+label)}
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.unref();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port))})});
async function startServer(port){
 const child=spawn(process.execPath,['scripts/dev.mjs'],{cwd:ROOT,env:{...process.env,PORT:String(port),JCH_RPC_URL:'/__mock/rpc'},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
 for(let i=0;i<300;i++){if(log.includes('JCH 3D: http'))return child;if(child.exitCode!==null)throw Error('El servidor terminó:\n'+log);await new Promise(r=>setTimeout(r,200))}
 child.kill();throw Error('El servidor no arrancó:\n'+log);
}
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 const port=await freePort(),base='http://127.0.0.1:'+port,server=await startServer(port);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 const newPage=async(viewport,opts={})=>{const ctx=await browser.newContext({viewport,...opts});const p=await ctx.newPage();p.setDefaultNavigationTimeout(120000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());return p};
 try{
  // ---------- Editor + diálogo de compartir ----------
  // Anfitrión del diálogo: el editor real (propuesta de 23 mesas) o, si el editor no arranca, una página mínima
  // con los mismos módulos y la misma propuesta. Expone window.__presentation() y window.__capture().
  async function prepareHost(p,title,date){
   await p.goto(base+'/');
   const editor=await p.waitForFunction(()=>!!window.JCHStudio&&!!window.JCHShare?.remote,null,{timeout:20000}).then(()=>true,()=>false);
   if(editor){try{
    await p.evaluate(()=>document.getElementById('loadProposal').click());await p.waitForFunction(()=>encanto.state.tables.length===23,null,{timeout:20000});
    await p.evaluate(({title,date})=>{JCHStudio.setMeta({title,date,settings:JCHShare.defaults});window.__presentation=()=>JCHStudio.presentation();window.__capture=()=>new Promise(r=>{const c=(encanto.renderer&&encanto.renderer.domElement)||document.querySelector('canvas');c.toBlob(r,'image/png')})},{title,date});
    if((await p.evaluate(()=>window.__presentation().title))===title)return 'editor';
   }catch(e){console.log('  (flujo del editor no disponible: '+e.message.split('\n')[0]+')')}}
   console.log('  (el editor no arrancó; el diálogo se prueba en una página anfitriona mínima)');
   await p.route(base+'/__anfitrion',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="es"><head><meta charset="utf-8"><script>window.JCH_RPC_URL="/__mock/rpc"</script></head><body style="margin:0;height:100vh;background:#e9e4d8"><script src="/assets/vendor/three.min.js"></script><script src="/assets/venues.js"></script><script src="/assets/model.js"></script><script src="/assets/share.js"></script></body></html>'}));
   await p.goto(base+'/__anfitrion');await p.waitForFunction(()=>!!window.JCHModel&&!!window.JCHShare?.remote);
   await p.evaluate(async ({title,date})=>{const layout=await (await fetch('/assets/models/encanto-propuesta.json')).json();window.__presentation=()=>({version:1,venue:'encanto',title,date,settings:JCHShare.defaults,layout:structuredClone(layout)});
    window.__capture=async()=>{const c=document.createElement('canvas');c.width=1600;c.height=1000;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,1600,1000);gr.addColorStop(0,'#f4f2ed');gr.addColorStop(1,'#6f8f73');g.fillStyle=gr;g.fillRect(0,0,1600,1000);g.fillStyle='#344a3e';for(let i=0;i<23;i++){g.beginPath();g.arc(300+(i%6)*200,250+Math.floor(i/6)*170,55,0,7);g.fill()}g.font='60px Georgia';g.fillText('Render de prueba',520,960);return c.toDataURL('image/png')}},{title,date});
   return 'anfitrion';
  }
  const page=await newPage({width:1280,height:800});
  await prepareHost(page,'XV Valeria','2026-11-15');
  const openShare=()=>page.evaluate(()=>{window.__toasts=[];window.__shareClosed=null;JCHShare.openShareUI({presentation:()=>window.__presentation(),capture:()=>window.__capture(),toast:t=>window.__toasts.push(t)}).then(s=>s.closed.then(v=>window.__shareClosed=v))});
  await openShare();
  const dlg=page.locator('dialog.jsu');await dlg.waitFor();
  await dlg.getByText('Crea tu clave de administrador (sólo la primera vez)').waitFor({timeout:10000});
  check('Primera vez: el diálogo pide crear la clave con confirmación',await dlg.locator('.jsu-key input[type=password]').count()===2);
  check('El nombre del enlace se prellena con slugify(título)',await dlg.locator('input.jsu-input').first().inputValue()==='xv-valeria');
  check('Vista previa en vivo del enlace',(await dlg.locator('.jsu-urlpreview').innerText()).includes('/xv-valeria'));
  await dlg.locator('.jsu-card-img').waitFor({state:'visible',timeout:20000});
  const meta=await dlg.locator('.jsu-meta').innerText();
  check('Miniatura 1200×630 JPEG ≤ 300 KB',/1200 × 630/.test(meta)&&Number(meta.match(/(\d+) KB/)[1])<=300);
  await dlg.locator('input.jsu-input').first().fill('Mi Evento!');
  check('Validación inmediata del nombre (normaliza mientras escribes)',await dlg.locator('input.jsu-input').first().inputValue()==='mi-evento');
  await dlg.locator('input.jsu-input').first().fill('api');
  check('Nombres reservados se rechazan al momento',(await dlg.locator('.jsu-help').first().innerText()).includes('reservado'));
  await dlg.locator('input.jsu-input').first().fill('xv-valeria');
  await page.screenshot({path:path.join(OUT,'compartir-crear-clave-1280.png')});
  const [k1,k2]=[dlg.locator('.jsu-key input[type=password]').nth(0),dlg.locator('.jsu-key input[type=password]').nth(1)];
  await k1.fill('secreta1');await k2.fill('otra-cosa');await dlg.locator('.jsu-main').click();
  check('Las claves que no coinciden muestran error visible',(await dlg.locator('.jsu-error').first().innerText()).includes('no coinciden'));
  await k2.fill('secreta1');await dlg.locator('.jsu-main').click();
  await dlg.locator('.jsu-done').waitFor({state:'visible',timeout:20000});
  const created=(await dlg.locator('.jsu-url').innerText()).trim();
  check('Crear enlace muestra el enlace corto',created.endsWith('/xv-valeria')||(console.log('    enlace mostrado: '+JSON.stringify(created)),false));
  check('La clave queda recordada en este dispositivo',await page.evaluate(()=>localStorage.getItem('jch3d-share-key-v1')==='secreta1'));
  check('Botones Copiar, WhatsApp y Abrir',await dlg.getByRole('button',{name:'Copiar'}).isVisible()&&await dlg.getByRole('button',{name:'Enviar por WhatsApp'}).isVisible()&&await dlg.getByRole('link',{name:'Abrir'}).getAttribute('href')===base+'/xv-valeria');
  await page.evaluate(()=>{window.__opened=[];window.open=u=>{window.__opened.push(u);return {}}});
  await dlg.getByRole('button',{name:'Enviar por WhatsApp'}).click();
  const wa=decodeURIComponent((await page.evaluate(()=>window.__opened[0])).split('text=')[1]);
  check('Enviar por WhatsApp lleva título y enlace',wa.includes('XV Valeria')&&wa.includes(base+'/xv-valeria'));
  await page.screenshot({path:path.join(OUT,'compartir-listo-1280.png')});
  // Colisión + sobrescribir
  await dlg.getByRole('button',{name:'Crear otro enlace'}).click();
  check('Con la clave guardada ya no se pide escribirla',await dlg.locator('.jsu-keyok').isVisible()&&await dlg.locator('.jsu-key input[type=password]').count()===0);
  await dlg.locator('.jsu-main').click();
  await dlg.getByText('¿Actualizarlo con este montaje?').waitFor({timeout:10000});
  check('Slug existente pregunta si actualizarlo',true);
  await page.screenshot({path:path.join(OUT,'compartir-colision-1280.png')});
  await dlg.getByRole('button',{name:'Sí, actualizar'}).click();
  await dlg.getByText('¡Enlace actualizado!').waitFor({timeout:10000});
  check('Sobrescribir actualiza el enlace',true);
  await dlg.locator('.jsu-x').click();await page.waitForFunction(()=>window.__shareClosed==='xv-valeria');
  check('Cerrar el diálogo lo retira del DOM',await page.locator('dialog.jsu').count()===0);
  // Clave incorrecta (guardada y escrita)
  await page.evaluate(()=>localStorage.setItem('jch3d-share-key-v1','equivocada'));
  await openShare();await dlg.waitFor();await dlg.locator('input.jsu-input').first().fill('otro-evento');
  await dlg.locator('.jsu-main').click();
  await dlg.getByText('La clave guardada ya no es válida').waitFor({timeout:10000});
  check('Clave guardada incorrecta: se olvida y se pide de nuevo',await page.evaluate(()=>localStorage.getItem('jch3d-share-key-v1')===null)&&await dlg.locator('.jsu-key input[type=password]').count()===1);
  await dlg.locator('.jsu-key input[type=password]').fill('mala-clave');await dlg.locator('.jsu-main').click();
  await page.waitForFunction(()=>/no es correcta/.test(document.querySelector('dialog.jsu .jsu-error').textContent));
  check('Clave incorrecta muestra el mensaje del servidor',true);
  await dlg.locator('.jsu-key input[type=password]').fill('secreta1');await dlg.locator('.jsu-main').click();
  await dlg.locator('.jsu-done').waitFor({state:'visible',timeout:10000});
  check('Con la clave correcta se crea el segundo enlace',(await dlg.locator('.jsu-url').innerText()).endsWith('/otro-evento'));
  // Mis enlaces
  await dlg.getByRole('tab',{name:'Mis enlaces'}).click();
  await dlg.locator('.jsu-item').nth(1).waitFor({timeout:10000});
  check('Mis enlaces lista los enlaces con vistas',await dlg.locator('.jsu-item').count()===2&&(await dlg.locator('.jsu-views').first().innerText()).includes('vista'));
  await page.screenshot({path:path.join(OUT,'compartir-mis-enlaces-1280.png')});
  await dlg.locator('.jsu-item[data-slug="otro-evento"]').getByRole('button',{name:'Borrar'}).click();
  await dlg.locator('.jsu-item[data-slug="otro-evento"]').getByRole('button',{name:'Sí, borrar'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('dialog.jsu .jsu-item').length===1);
  check('Borrar (con confirmación) quita el enlace',true);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('dialog.jsu'));
  check('Esc cierra el diálogo',true);
  // Tablet
  const tablet=await newPage({width:820,height:1180},{hasTouch:true,isMobile:true});
  await prepareHost(tablet,'Boda Ana & Luis','2027-02-14');
  await tablet.evaluate(()=>JCHShare.openShareUI({presentation:()=>window.__presentation(),capture:()=>window.__capture()}));
  await tablet.locator('dialog.jsu .jsu-card-img').waitFor({state:'visible',timeout:20000});
  await tablet.locator('dialog.jsu .jsu-key input[type=password]').waitFor();
  await tablet.screenshot({path:path.join(OUT,'compartir-tablet-820.png')});
  const small=await tablet.evaluate(()=>[...document.querySelectorAll('dialog.jsu button, dialog.jsu a.jsu-btn, dialog.jsu input.jsu-input')].filter(e=>e.offsetParent).filter(e=>{const r=e.getBoundingClientRect();return r.height<44}).map(e=>e.textContent||e.id));
  check('Objetivos táctiles del diálogo ≥ 44 px',small.length===0||(console.log(small),false));
  await tablet.close();

  // ---------- HTTP: página del cliente, OG, 404 ----------
  const res=await fetch(base+'/xv-valeria'),html=await res.text();
  check('/<slug> responde 200 con HTML',res.status===200&&/text\/html/.test(res.headers.get('content-type')));
  check('Cache-Control de la página del cliente',res.headers.get('cache-control')==='public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  const ogImage=(html.match(/<meta property="og:image" content="([^"]+)"/)||[])[1]||'';
  check('Metatags Open Graph completos',html.includes('<meta property="og:title" content="XV Valeria">')&&html.includes('og:description" content="Recorre en 3D el montaje de tu evento · Jardines Club Hípico')&&html.includes('<meta property="og:type" content="website">')&&html.includes('<meta property="og:url" content="'+base+'/xv-valeria">')&&/\/api\/og\?slug=xv-valeria&amp;v=\d{9,}/.test(ogImage)&&html.includes('og:image:width" content="1200"')&&html.includes('og:image:height" content="630"')&&html.includes('og:image:type" content="image/jpeg"')&&html.includes('twitter:card" content="summary_large_image"')&&html.includes('<link rel="canonical" href="'+base+'/xv-valeria">')&&html.includes('name="robots" content="noindex'));
  check('Presentación embebida y slug en la página',html.includes('<script id="presentationData" type="application/json">')&&html.includes('window.__JCH_SLUG="xv-valeria"')&&!/<script id="presentationData"[^>]*>[^<]*<\/(?!script)/.test(html));
  const og=await fetch(ogImage.replace(/&amp;/g,'&'));const ogBytes=Buffer.from(await og.arrayBuffer());
  check('/api/og devuelve image/jpeg inmutable',og.status===200&&og.headers.get('content-type')==='image/jpeg'&&og.headers.get('cache-control')==='public, max-age=31536000, immutable'&&ogBytes[0]===0xff&&ogBytes[1]===0xd8);
  const ogMissing=await fetch(base+'/api/og?slug=no-existe-aun&v=1',{redirect:'manual'});
  check('/api/og sin imagen redirige a la imagen por defecto',ogMissing.status===302&&ogMissing.headers.get('location')==='/assets/og-default.jpg'&&(await fetch(base+'/assets/og-default.jpg')).headers.get('content-type')==='image/jpeg');
  const missing=await fetch(base+'/no-existe-aun');
  check('Slug inexistente → 404 real con página amable',missing.status===404&&(await missing.text()).includes('No encontramos este enlace'));
  check('Rutas inventadas → 404 real',(await fetch(base+'/algo/que/no/existe')).status===404&&(await fetch(base+'/Mayusculas')).status===404&&(await fetch(base+'/assets/nada.js')).status===404);
  const statics=await Promise.all(['/','/presentacion/','/sw.js','/assets/viewer.js','/assets/share-ui.js','/assets/share-ui.css'].map(u=>fetch(base+u).then(r=>r.status)));
  check('El estático sigue igual (/, /presentacion/, /sw.js, /assets/*)',statics.every(s=>s===200));

  // ---------- Vista de cliente ----------
  const viewer=await newPage({width:1280,height:800});
  await viewer.goto(base+'/xv-valeria');
  await viewer.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  check('El visor abre la presentación del enlace corto',await viewer.evaluate(()=>window.__viewerReady&&!window.__viewerError));
  check('Encabezado con título del evento y nombre real del salón',await viewer.locator('.brand strong').innerText()==='XV Valeria'&&(await viewer.locator('#brandSub').innerText()).toLowerCase().includes('salón encanto')&&await viewer.locator('.monogram').first().innerText()==='JCH');
  const poiInfo=await viewer.evaluate(()=>window.__viewerPois());
  check('"Ver mi mesa" tiene un punto por mesa (23)',poiInfo.filter(p=>p.kind==='table').length===23&&poiInfo.some(p=>p.label==='Mesa 1'));
  check('Sin "Descargar visor HTML" en el visor',await viewer.locator('#downloadHTML').count()===0);
  await viewer.locator('#goto').click();await viewer.locator('#gotoPanel').waitFor();
  await viewer.screenshot({path:path.join(OUT,'visor-ir-a-1280.png')});
  await viewer.locator('#tableList button',{hasText:/^Mesa 5$/}).click();
  await viewer.waitForFunction(()=>window.__viewerStats&&window.__viewerStats.poi&&window.__viewerStats.poi.startsWith('t-')&&!window.__viewerStats.animating,null,{timeout:15000});
  check('Ir a Mesa 5 mueve la cámara y gira alrededor',await viewer.evaluate(()=>__viewerStats.spinning&&!document.getElementById('poiBar').hidden&&document.getElementById('poiName').textContent==='Mesa 5'));
  const cam=await viewer.evaluate(()=>{const s=__viewerStats;return {d:Math.hypot(s.camera[0]-s.target[0],s.camera[2]-s.target[2]),h:s.camera[1]-s.target[1]}});
  check('Cámara de mesa a ~3.2 m y por encima de la tapa',Math.abs(cam.d-3.2)<.6&&cam.h>.5&&cam.h<1.2);
  await viewer.waitForTimeout(500);await viewer.screenshot({path:path.join(OUT,'visor-mesa-1280.png')});
  await viewer.mouse.move(640,500);await viewer.mouse.down();await viewer.mouse.move(700,520);await viewer.mouse.up();
  check('Tocar la vista detiene el giro',await viewer.evaluate(()=>!__viewerStats.spinning||!document.getElementById('auto').checked));
  // Solicitar edición
  await viewer.evaluate(()=>{window.__opened=[];window.open=u=>{window.__opened.push(u);return {}}});
  await viewer.locator('#requestEdit').click();await viewer.locator('#editDialog').waitFor();
  await viewer.locator('#editSend').click();
  check('Solicitar edición exige escribir el cambio',(await viewer.locator('#editError').innerText()).length>0&&await viewer.evaluate(()=>window.__opened.length===0));
  await viewer.locator('.chip',{hasText:'Mover una mesa'}).click();
  await viewer.locator('#editText').fill('Acercar la mesa 5 a la pista, por favor.');
  await viewer.screenshot({path:path.join(OUT,'visor-solicitar-edicion-1280.png')});
  await viewer.locator('#editSend').click();
  const editURL=await viewer.evaluate(()=>window.__opened[0]||'');
  const editText=decodeURIComponent(editURL.split('?text=')[1]||'');
  check('Solicitar edición abre wa.me/525523118153 con el mensaje completo',editURL.startsWith('https://wa.me/525523118153?text=')&&editText.includes('Hola')&&editText.includes('XV Valeria')&&editText.includes(base+'/xv-valeria')&&editText.includes('Mover una mesa')&&editText.includes('Vista que estoy viendo: Mesa 5')&&editText.includes('Acercar la mesa 5 a la pista'));
  // Recorrido por los puntos
  await viewer.locator('#tour').click();await viewer.waitForTimeout(300);
  check('El recorrido arranca',await viewer.evaluate(()=>__viewerStats.tour));
  await viewer.locator('#tour').click();
  check('Pausar el recorrido detiene también el giro',await viewer.evaluate(()=>!document.getElementById('auto').checked));
  // Esta página ya no se usa: se cierra para que no compita por la CPU con las siguientes (WebGL por software).
  await viewer.close();
  // Tablet vertical
  const tv=await newPage({width:820,height:1180},{hasTouch:true,isMobile:true});
  await tv.goto(base+'/xv-valeria');await tv.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  await tv.screenshot({path:path.join(OUT,'visor-tablet-820.png')});
  await tv.locator('#goto').tap();await tv.locator('#gotoPanel').waitFor();await tv.screenshot({path:path.join(OUT,'visor-tablet-ir-a-820.png')});
  await tv.locator('#tableList button').nth(2).tap();await tv.waitForTimeout(1400);await tv.screenshot({path:path.join(OUT,'visor-tablet-mesa-820.png')});
  await tv.locator('#requestEdit').tap();await tv.locator('#editDialog').waitFor();await tv.screenshot({path:path.join(OUT,'visor-tablet-edicion-820.png')});
  const tooSmall=await tv.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.closest('.walk-controls')).filter(b=>{const r=b.getBoundingClientRect();return r.height<44&&r.width<44}).map(b=>b.id||b.textContent));
  check('Botones del visor en tablet ≥ 44 px',tooSmall.length===0||(console.log(tooSmall),false));
  await tv.close();
  // Celular vertical
  const phone=await newPage({width:390,height:844},{hasTouch:true,isMobile:true});
  await phone.goto(base+'/xv-valeria');await phone.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  await phone.locator('#tableList').evaluate(()=>0);await phone.locator('#goto').tap();await phone.waitForTimeout(200);await phone.screenshot({path:path.join(OUT,'visor-celular-ir-a-390.png')});
  await phone.locator('#poiList button').first().tap();await phone.waitForTimeout(1300);await phone.screenshot({path:path.join(OUT,'visor-celular-390.png')});
  await phone.close();

  // ---------- Compatibilidad ----------
  const oldLink=await page.evaluate(()=>JCHShare.link(window.__presentation()));
  const old=await newPage({width:1280,height:800});await old.goto(oldLink.replace(/^https?:\/\/[^/]+/,base));
  await old.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  check('Enlace viejo #jch= sigue abriendo',await old.evaluate(()=>window.__viewerReady&&!window.__viewerError)&&await old.locator('.brand strong').innerText()==='XV Valeria');
  await old.goto(base+'/presentacion/?salon=espejos');await old.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  const offlineHTML=await page.evaluate(async()=>{const p=window.__presentation();await JCHModel.ready(p.venue);const v=JCHModel.createVenue(p.layout);try{return await JCHShare.html(new Uint8Array(v.glb()),p)}finally{v.dispose()}});
  const off=await newPage({width:1024,height:700});await off.route('**/*',r=>r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
  await off.setContent(offlineHTML,{waitUntil:'domcontentloaded'});await off.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  check('Visor HTML offline (descarga existente) abre sin red y sin scripts externos',!/<script src=/.test(offlineHTML)&&await off.evaluate(()=>window.__viewerReady&&!window.__viewerError&&document.querySelector('.brand strong').textContent==='XV Valeria'));
  await off.close();
  check('?salon=espejos sigue abriendo',await old.locator('.brand strong').innerText()==='Salón de los Espejos');
  await old.screenshot({path:path.join(OUT,'visor-espejos-1280.png')});
  await old.close();
  // Puntos de interés de JCHVenues.views: se sustituyen por una lista fija (con uno inválido) para probar al visor, no al salón
  const poiPage=await newPage({width:1280,height:800});
  await poiPage.route('**/assets/venues.js',async route=>{const r=await route.fetch();route.fulfill({response:r,body:(await r.text())+"\n;JCHVenues.views=(l=>l.venue!=='espejos'?[]:[{id:'entrada',label:'Entrada',icon:'entrada',target:[11,1.2,2],position:[11,1.7,-4]},{id:'pista',label:'Pista de baile',icon:'pista',target:[l.floorX,0,l.floorZ],position:[l.floorX+5,4,l.floorZ+5]},{id:'malo',label:'Inválido',target:[1,2],position:[0,0,0]}]);"})});
  await poiPage.goto(base+'/presentacion/?salon=espejos');await poiPage.waitForFunction(()=>window.__viewerReady||window.__viewerError,null,{timeout:120000,polling:200});
  const vp=await poiPage.evaluate(()=>window.__viewerPois());
  check('Ir a… usa JCHVenues.views (y descarta puntos inválidos)',vp.filter(p=>p.kind==='poi').map(p=>p.label).join('|')==='Entrada|Pista de baile'&&vp.some(p=>p.kind==='table'));
  await poiPage.locator('#goto').click();await poiPage.locator('#poiList button',{hasText:'Pista de baile'}).click();
  await poiPage.waitForFunction(()=>__viewerStats.poi==='p-pista'&&!__viewerStats.animating,null,{timeout:15000});
  const pista=await poiPage.evaluate(()=>{const s=__viewerStats;return {dx:s.camera[0]-s.target[0],dy:s.camera[1]-s.target[1],dz:s.camera[2]-s.target[2],theta:0}});
  check('Coordenadas del modelo → mundo con escala z = −1',Math.abs(pista.dy-4)<.05&&Math.abs(Math.hypot(pista.dx,pista.dz)-Math.hypot(5,5))<.3&&pista.dx>4&&pista.dz<-4);
  // La captura se toma con la vista en reposo: con WebGL por software, el giro continuo de Espejos no deja cuadros libres.
  await poiPage.waitForTimeout(900);await poiPage.evaluate(()=>{const a=document.getElementById('auto');if(a.checked)a.click()});await poiPage.waitForFunction(()=>!__viewerStats.spinning&&!__viewerStats.animating,null,{timeout:60000});
  await poiPage.screenshot({path:path.join(OUT,'visor-espejos-pista-1280.png'),timeout:120000});
  // Con recorrido interior (JCHVenues.tour) la primera parada se muestra en la barra; sin él, el recorrido visita los puntos de interés.
  await poiPage.locator('#tour').click();await poiPage.waitForFunction(()=>__viewerStats.poi==='p-entrada'||(__viewerStats.tour&&!!__viewerStats.tourLabel&&!document.getElementById('poiBar').hidden),null,{timeout:90000});
  check('El recorrido pasa por los puntos de interés',true);
  await poiPage.locator('#tour').click();
  check('Sin errores de JavaScript en las páginas',errors.length===0||(console.log(errors),false));
  console.log('\n'+tests.length+' comprobaciones de enlaces cortos superadas. Capturas: artifacts/share-links/');
 }finally{await browser.close();server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
