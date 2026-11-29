// Capturas del demo de montaje: node tools/decor-shot.cjs [media]
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
(async()=>{
 const q=process.argv[2]==='media'?'media':'alta',out=path.join(__dirname,'out');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files']});
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1}),errors=[];
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.type()+': '+m.text())});page.on('pageerror',e=>errors.push('pageerror: '+e.message));
 await page.goto('file://'+path.join(__dirname,'decor-demo.html')+(q==='media'?'?q=media':''));
 await page.waitForFunction(()=>window.ready===true,null,{timeout:120000});
 const only=process.argv.slice(3);
 for(const cam of ['general','cenital','puesto','centro','cuadradas','rect','redondas','detalle','metal','completo','candelabro','esfera','velas','arbol']){if(only.length&&!only.includes(cam))continue;
  const info=await page.evaluate(c=>{const r=window.setCam(c);return {calls:r.calls,triangles:r.triangles}},cam);
  await page.screenshot({path:path.join(out,`decor-${cam}${q==='media'?'-media':''}.png`)});console.log(cam,JSON.stringify(info))}
 // Comprobaciones del contrato de la API
 console.log('api',JSON.stringify(await page.evaluate(()=>{const D=JCHDecor,r={},err=f=>{try{f();return 'SIN ERROR'}catch(e){return e.message}};
  r.defaultsIguales=JSON.stringify(D.normalize({}))===JSON.stringify(D.defaults)&&JSON.stringify(D.normalize())===JSON.stringify(D.defaults);
  r.ignoraDesconocidas=!('x' in D.normalize({x:1,mantel:{zz:2}}))&&!('zz' in D.normalize({mantel:{zz:2}}).mantel);
  r.colorMalo=err(()=>D.normalize({mantel:{color:'azul'}}));r.copasMalas=err(()=>D.normalize({vajilla:{copas:4}}));r.tipoMalo=err(()=>D.normalize({centro:{tipo:'x'}}));r.alturaMala=err(()=>D.normalize({centro:{altura:2}}));r.seccionMala=err(()=>D.merge({},{camino:5}));
  const m=D.merge(D.catalog.paletas[3].estilo,{centro:{altura:1.2},mantel:{on:false}});r.merge=m.centro.altura===1.2&&m.mantel.on===false&&m.centro.tipo==='candelabro';
  r.serializable=JSON.stringify(JSON.parse(JSON.stringify(D.normalize({}))))===JSON.stringify(D.normalize({}));
  r.paletas=D.catalog.paletas.length;r.mutacionDefaults=(()=>{const a=D.normalize({});a.mantel.color='#000000';return D.normalize({}).mantel.color})();
  const t={shape:'round',w:1.8,d:1.8,tableHeight:.77,seats:0};const g=D.build(t,{mantel:{on:false},camino:{on:false},centro:{on:false},vajilla:{on:false},servilleta:{on:false}},{chairs:[]});r.vacio=g.children.length;D.dispose(g);
  for(const tipo of D.catalog.centros.map(c=>c.id))for(const q of ['alta','media']){const g2=D.build(t,{centro:{tipo}},{chairs:[],quality:q});D.dispose(g2)}r.todosLosCentros=true;
  for(const tipo of D.catalog.caminos.map(c=>c.id))for(const shape of ['round','rectangle']){const g2=D.build({...t,shape,w:2.4,d:1},{camino:{tipo},mantel:{caida:'corta'}},{chairs:[]});D.dispose(g2)}r.todosLosCaminos=true;
  return r})));
 console.log('stats',JSON.stringify(await page.evaluate(()=>window.decorStats)));
 console.log('desglose mesa 2',JSON.stringify(await page.evaluate(()=>window.breakdown(2))));
 console.log('build ms',JSON.stringify(await page.evaluate(()=>window.decorTimings.map(v=>Math.round(v)))));
 console.log(errors.length?'CONSOLA:\n'+errors.join('\n'):'Sin errores de consola');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
