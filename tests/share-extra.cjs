// Enlaces cortos: comprobaciones extra (contrato del RPC igual al SQL, listas de nombres reservados, inyección, metatags). Uso: node tests/share-extra.cjs
// Levanta su propio scripts/dev.mjs en un puerto libre con el mock (JCH_RPC_URL=/__mock/rpc). Nunca toca la base real.
const {chromium}=require('playwright');
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),net=require('net'),{spawn}=require('child_process');
const ROOT=path.resolve(__dirname,'..');
const check=(label,value)=>{assert(value,label);console.log('  ✓ '+label)};
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.unref();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port))})});
async function startServer(port){
 const child=spawn(process.execPath,['scripts/dev.mjs'],{cwd:ROOT,env:{...process.env,PORT:String(port),JCH_RPC_URL:'/__mock/rpc'},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
 for(let i=0;i<300;i++){if(log.includes('JCH 3D: http'))return child;if(child.exitCode!==null)throw Error('El servidor terminó:\n'+log);await new Promise(r=>setTimeout(r,200))}
 child.kill();throw Error('El servidor no arrancó:\n'+log);
}
// JPEG mínimo válido en cabecera (FF D8 FF …) y un PNG para comprobar el rechazo.
const JPEG=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(200,1)]).toString('base64');
const PNG=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3,4]).toString('base64');
const LS=String.fromCharCode(0x2028),PS=String.fromCharCode(0x2029);
const pres=(over={})=>({version:1,venue:'encanto',title:'Prueba',date:'2026-11-15',layout:{},...over});
(async()=>{
 const port=await freePort(),base='http://127.0.0.1:'+port,server=await startServer(port);
 const rpc=async(p_op,p_args={})=>(await fetch(base+'/__mock/rpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_op,p_args})})).json();
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const errors=[];
 try{
  console.log('Listas de nombres reservados (cliente, función, SQL, vercel.json)');
  const list=s=>s.split(',').map(x=>x.replace(/['"\s]/g,'')).filter(Boolean).sort().join(',');
  const sql=fs.readFileSync(path.join(ROOT,'supabase/migrations/20261129190221_jch3d_enlaces.sql'),'utf8').match(/c_reservados constant text\[\] := array\[([^\]]*)\]/)[1];
  const cfg=fs.readFileSync(path.join(ROOT,'api/_config.js'),'utf8').match(/const RESERVED = \[([^\]]*)\]/)[1];
  const cli=fs.readFileSync(path.join(ROOT,'src/share.js'),'utf8').match(/const RESERVED=\[([^\]]*)\]/)[1];
  const vj=JSON.parse(fs.readFileSync(path.join(ROOT,'vercel.json'),'utf8')).rewrites[0].source.match(/\(\?!([^)]*)\)/)[1].replace(/\$/g,'').split('|').join(',');
  check('api/_config.js usa la misma lista que el SQL',list(cfg)===list(sql));
  check('src/share.js usa la misma lista que el SQL',list(cli)===list(sql));
  check('vercel.json excluye los mismos nombres que el SQL',list(vj)===list(sql));

  console.log('Contrato del RPC (el simulador se comporta como el SQL)');
  check('Operación desconocida → op_invalida',(await rpc('nada')).error==='op_invalida');
  check('Guardar con contenido inválido NO fija la clave (nombre reservado)',(await rpc('guardar',{slug:'admin',clave:'secreta1',presentacion:pres()})).error==='slug_invalido'&&(await rpc('estado')).clave_configurada===false);
  check('Guardar con montaje inválido no fija la clave',(await rpc('guardar',{slug:'ok-1',clave:'secreta1',presentacion:{version:1}})).error==='presentacion_invalida'&&(await rpc('estado')).clave_configurada===false);
  check('Imagen que no es JPEG → imagen_invalida y no fija la clave',(await rpc('guardar',{slug:'ok-1',clave:'secreta1',presentacion:pres(),imagen:PNG})).error==='imagen_invalida'&&(await rpc('estado')).clave_configurada===false);
  check('Primera clave débil → clave_debil',(await rpc('guardar',{slug:'ok-1',clave:'123',presentacion:pres(),imagen:JPEG})).error==='clave_debil');
  check('Listar sin clave configurada → clave_requerida',(await rpc('listar',{clave:'secreta1'})).error==='clave_requerida');
  const first=await rpc('guardar',{slug:' Mi-Boda ',clave:'secreta1',titulo:'Boda',fecha:'no-es-fecha',presentacion:pres({venue:'espejos'}),imagen:JPEG});
  check('Guardar normaliza el nombre (minúsculas, sin espacios) y crea',first.ok&&first.slug==='mi-boda'&&first.creado===true);
  check('Obtener acepta mayúsculas (se normaliza)',(await rpc('obtener',{slug:'MI-BODA'})).ok===true);
  const got=await rpc('obtener',{slug:'mi-boda'});
  check('La fecha inválida se guarda vacía y el salón sale del montaje',got.fecha===''&&got.venue==='espejos'&&got.tiene_imagen===true);
  check('Nombre existente sin sobrescribir → slug_ocupado',(await rpc('guardar',{slug:'mi-boda',clave:'secreta1',presentacion:pres(),imagen:JPEG})).error==='slug_ocupado');
  check('Sobrescribir sin imagen conserva la anterior',(await rpc('guardar',{slug:'mi-boda',clave:'secreta1',presentacion:pres(),sobrescribir:true})).creado===false&&(await rpc('imagen',{slug:'mi-boda'})).ok===true);
  check('Listar incluye tiene_imagen',(await rpc('listar',{clave:'secreta1'})).enlaces[0].tiene_imagen===true);
  check('Cambiar clave exige 6+ caracteres',(await rpc('cambiar_clave',{clave:'secreta1',nueva:'123'})).error==='clave_debil');
  check('Borrar un enlace inexistente → no_encontrado',(await rpc('borrar',{slug:'no-existe',clave:'secreta1'})).error==='no_encontrado');
  for(let i=0;i<8;i++)await rpc('listar',{clave:'mala-'+i});
  const locked=await rpc('listar',{clave:'secreta1'});
  check('Tras 8 claves incorrectas, ni la correcta pasa (bloqueado)',locked.error==='bloqueado');

  console.log('Página del enlace: metatags e inyección');
  const hostile='</script><!-- '+LS+PS+' "x" \'y\' <img src=x onerror=alert(1)>&amp;';
  // El mock está bloqueado por el freno: se reinicia el servidor para seguir guardando.
  server.kill();await new Promise(r=>setTimeout(r,300));
  const port2=await freePort(),base2='http://127.0.0.1:'+port2,server2=await startServer(port2);
  const rpc2=async(p_op,p_args={})=>(await fetch(base2+'/__mock/rpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_op,p_args})})).json();
  try{
   check('Guardar enlace con título hostil',(await rpc2('guardar',{slug:'hostil',clave:'secreta1',titulo:hostile,fecha:'2026-11-15',presentacion:pres({title:hostile}),imagen:JPEG})).ok);
   const res=await fetch(base2+'/hostil'),html=await res.text();
   check('Responde 200 text/html con noindex',res.status===200&&/text\/html/.test(res.headers.get('content-type'))&&res.headers.get('x-robots-tag')==='noindex');
   const data=html.match(/<script id="presentationData" type="application\/json">([^]*?)<\/script>/);
   check('El JSON embebido no puede cerrar el <script> ni abrir comentarios ni usar U+2028/9',data&&!/<|>|&/.test(data[1])&&!data[1].includes(LS)&&!data[1].includes(PS));
   check('El JSON embebido conserva el título original',JSON.parse(data[1]).title===hostile);
   const head=html.slice(0,html.indexOf('</head>'));
   check('Atributos y <title> sin etiquetas ni comillas sueltas',!/<img|<!--/.test(head)&&(head.match(/<title>/g)||[]).length===1&&(head.match(/<meta property="og:title"/g)||[]).length===1&&head.includes('content="'+hostile.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')+'"'));
   const meta=n=>((html.match(new RegExp('<meta (?:property|name)="'+n+'" content="([^"]*)"'))||[])[1]||'').replace(/&amp;/g,'&');
   check('og:image absoluta con ancho, alto y tipo',/^http:\/\/127\.0\.0\.1:\d+\/api\/og\?slug=hostil&v=\d+$/.test(meta('og:image'))&&meta('og:image:width')==='1200'&&meta('og:image:height')==='630'&&meta('og:image:type')==='image/jpeg');
   check('og:url y twitter:card',meta('og:url')===base2+'/hostil'&&meta('twitter:card')==='summary_large_image'&&meta('twitter:image')===meta('og:image'));
   const og=await fetch(meta('og:image').replace(/^http:\/\/127\.0\.0\.1:\d+/,base2));const bytes=Buffer.from(await og.arrayBuffer());
   check('La imagen es JPEG real (FF D8 FF), ≤ 300 KB y con caché inmutable',og.headers.get('content-type')==='image/jpeg'&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff&&bytes.length<=300*1024&&/immutable/.test(og.headers.get('cache-control')));
   check('Ruta con % mal formado → 400 (no 500)',(await fetch(base2+'/%E0%A4%A')).status===400);
   check('Nombre reservado y mayúsculas → 404',(await fetch(base2+'/admin')).status===404&&(await fetch(base2+'/Hostil')).status===404);

   console.log('Cliente: JCHShare.remote');
   const p=await (await browser.newContext()).newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base2+'/presentacion/');await p.waitForFunction(()=>!!window.JCHShare?.remote);
   check('slugProblem rechaza los nombres reservados del SQL (admin, login, sw…)',await p.evaluate(()=>['admin','login','static','sw','css','sitemap'].every(n=>!!JCHShare.remote.slugProblem(n))&&JCHShare.slugify('Admin')==='admin-evento'));
   const rej=await p.evaluate(async pngB64=>{const out={};const layout=await (await fetch('/assets/models/encanto-propuesta.json')).json();const base={slug:'prueba-x',clave:'secreta1',presentacion:{version:1,venue:'encanto',title:'T',layout}};try{await JCHShare.remote.guardar({...base,imagen:'data:image/png;base64,'+pngB64})}catch(e){out.png=e.message}return out},PNG);
   check('guardar() rechaza en el cliente una imagen que no es JPEG',/JPEG/.test(rej.png||''));
  }finally{server2.kill()}

  console.log('Diálogo: doble clic en Crear enlace guarda una sola vez');
  const port3=await freePort(),base3='http://127.0.0.1:'+port3,server3=await startServer(port3);
  try{
   const ctx=await browser.newContext({viewport:{width:1280,height:800}}),page=await ctx.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   let guardados=0;page.on('request',r=>{if(r.url().includes('__mock/rpc')&&JSON.parse(r.postData()||'{}').p_op==='guardar')guardados++});
   await page.goto(base3+'/');await page.waitForFunction(()=>window.JCHStudio&&window.encanto);
   await page.evaluate(()=>document.getElementById('loadProposal').click());await page.waitForFunction(()=>encanto.state.tables.length===23);
   await page.click('#shareOpen');const dlg=page.locator('dialog.jsu');await dlg.waitFor();
   await dlg.getByText('Crea tu clave').waitFor();
   await dlg.locator('input.jsu-input').first().fill('admin');
   check('El diálogo avisa que "admin" está reservado',(await dlg.locator('.jsu-help').first().innerText()).includes('reservado'));
   await dlg.locator('input.jsu-input').first().fill('doble-clic');
   await dlg.locator('.jsu-card-img').waitFor({state:'visible'});
   await dlg.locator('.jsu-key input[type=password]').nth(0).fill('secreta1');await dlg.locator('.jsu-key input[type=password]').nth(1).fill('secreta1');
   await dlg.locator('.jsu-main').dblclick();await dlg.locator('.jsu-url').waitFor();
   check('Una sola llamada guardar',guardados===1);
  }finally{server3.kill()}
  check('Sin errores de JavaScript',errors.length===0||(console.log(errors),false));
  console.log('share-extra: todo en orden');
 }catch(e){console.error('FALLÓ:',e.message);process.exitCode=1}
 finally{await browser.close();server.kill()}
})();
