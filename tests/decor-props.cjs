// Objetos (catálogo), montaje de mesas, mesa principal y compatibilidad de datos en el editor.
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const tests=[],check=(label,value)=>{assert(value,label);tests.push(label)};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const base=process.argv[2]||'http://localhost:4173/',ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(base);await p.waitForFunction(()=>!!window.JCHEvents);
 fs.mkdirSync('artifacts',{recursive:true});
 const state=()=>p.evaluate(()=>structuredClone(encanto.state));
 // Los paneles se refrescan agrupados en el siguiente cuadro de animación: antes de leer el DOM hay que esperarlo.
 const settle=(page=p)=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const screen=(x,y,z)=>p.evaluate(([x,y,z])=>{const v=new THREE.Vector3(x,y,-z).project(encanto.camera),r=document.querySelector('#viewport canvas').getBoundingClientRect();return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2}},[x,y,z]);
 async function drag(from,dx,dy){await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(from.x+dx,from.y+dy,{steps:6});await p.mouse.up()}
 check('Catálogo de objetos y módulo de montaje cargados',await p.evaluate(()=>!!window.JCHProps&&!!window.JCHDecor&&JCHProps.catalog.length>5));

 // ───── Objetos ─────
 await p.evaluate(()=>{const L=JCHModel.defaultLayout('encanto');L.tables=[{id:1,shape:'round',x:7,z:4,w:1.8,d:1.8,seats:10,angle:0},{id:2,shape:'round',x:11,z:4,w:1.8,d:1.8,seats:10,angle:0},{id:3,shape:'round',x:15,z:4,w:1.8,d:1.8,seats:10,angle:0}];encanto.restore(L)});
 await p.locator('#tab-objetos').click();check('La pestaña Objetos muestra tarjetas por categoría',await p.locator('#propCatalog .prop-card').count()>=10&&await p.locator('#propCats button').count()>=3);
 await p.locator('#propCats button',{hasText:'Lounge'}).click();check('Filtrar por categoría',await p.locator('#propCatalog .prop-card').count()>0&&await p.evaluate(()=>[...document.querySelectorAll('#propCatalog .prop-card')].every(b=>JCHProps.byId(b.dataset.prop).cat==='Lounge')));
 await p.locator('.prop-card[data-prop="periquera"]').click();await p.evaluate(()=>encanto.flushTables());
 let s=await state();check('Tocar una tarjeta agrega el objeto y lo deja seleccionado',s.props.length===1&&s.props[0].type==='periquera'&&await p.evaluate(()=>encanto.selectedProp===encanto.state.props[0].id&&encanto.propGroup.children.length===1));
 check('El objeto nuevo cae en un lugar libre',await p.evaluate(()=>encanto.propCollision(encanto.state.props[0])===''));
 check('Panel del objeto y barra de acciones visibles',await p.locator('#propEditor').isVisible()&&await p.locator('#tableActions').isVisible()&&await p.locator('#quickLock').isVisible());
 await p.locator('#top').click();await p.waitForTimeout(150);let o=(await state()).props[0];await drag(await screen(o.x,1.1,o.z),30,24);s=await state();check('Arrastrar el objeto con el ratón lo mueve',s.props[0].x!==o.x||s.props[0].z!==o.z);
 await p.locator('#quickTableRight').click();check('Girar 15° desde la barra rápida',(await state()).props[0].angle===15);await p.locator('#prop90').click();check('Girar 90° desde el panel',(await state()).props[0].angle===105);
 await p.locator('#propScaleRange').evaluate(e=>{e.value='150';e.dispatchEvent(new Event('input',{bubbles:true}))});await p.evaluate(()=>encanto.flushTables());check('Escala del objeto entre 50 y 200 %',(await state()).props[0].scale===1.5);
 await p.locator('#propLabel').fill('Periquera VIP');await p.waitForFunction(()=>document.getElementById('propList').innerText.includes('Periquera VIP'));check('Nombre del objeto visible en la lista',(await state()).props[0].label==='Periquera VIP'&&await p.locator('#propList').innerText().then(t=>t.includes('Periquera VIP')));
 await p.locator('#propDuplicate').click();await p.evaluate(()=>encanto.flushTables());s=await state();check('Duplicar crea otro objeto con otro id y en otro lugar',s.props.length===2&&s.props[1].id!==s.props[0].id&&(s.props[1].x!==s.props[0].x||s.props[1].z!==s.props[0].z)&&s.props[1].scale===1.5);
 await p.locator('#propLock').click();o=(await state()).props[1];check('Fijar marca el objeto',o.fijo===true);const cam=await p.evaluate(()=>encanto.camera.position.toArray());await drag(await screen(o.x,1.1,o.z),40,30);check('Un objeto fijado no se arrastra por accidente',JSON.stringify((await state()).props[1])===JSON.stringify(o));
 await p.locator('#propLock').click();check('Quitar fijado',(await state()).props[1].fijo===undefined);
 await p.locator('#propList button').first().click();check('Buscar y seleccionar desde la lista de objetos colocados',await p.evaluate(()=>encanto.selectedProp===encanto.state.props[0].id));
 await p.locator('#propSearch').fill('zzz');check('El buscador filtra la lista',await p.locator('#propList .empty').count()===1);await p.locator('#propSearch').fill('');
 await p.locator('#propDelete').click();await p.evaluate(()=>encanto.flushTables());check('Borrar objeto',(await state()).props.length===1);
 await p.locator('#undo').click();check('Deshacer recupera el objeto borrado',(await state()).props.length===2&&await p.evaluate(()=>encanto.propGroup.children.length===2));await p.locator('#redo').click();check('Rehacer vuelve a borrarlo',(await state()).props.length===1);
 await p.evaluate(()=>{const t=encanto.state.tables[0];encanto.editProp(encanto.state.props[0].id,{x:t.x+.3,z:t.z})});check('Un objeto encima de una mesa genera aviso de cruce',await p.evaluate(()=>encanto.propCollision(encanto.state.props[0])!==''&&document.getElementById('status').classList.contains('warning')));
 await p.evaluate(()=>{const t=encanto.state.tables[0];encanto.addProp('alfombra-roja',{x:t.x,z:t.z+3,exact:true})});check('La alfombra (objeto plano) no cuenta como cruce',await p.evaluate(()=>{const a=encanto.state.props.find(p=>p.type==='alfombra-roja');return !!a&&encanto.propCollision(a)===''}));
 await p.evaluate(()=>encanto.deleteProp(encanto.state.props.find(p=>p.type==='alfombra-roja').id));

 // ───── Montaje ─────
 await p.evaluate(()=>encanto.clearSelection());await p.locator('#iso').click();await p.locator('#tab-montaje').click();
 const meshes=()=>p.evaluate(()=>{let n=0;encanto.tableGroup.traverse(o=>{if(o.isMesh)n++});return n});const plain=await meshes();
 check('Sin montaje no hay estilo guardado',!(await state()).decor&&!(await p.locator('#decorShow').isChecked()));
 await p.locator('label.switch-row',{has:p.locator('#decorShow')}).click();await p.evaluate(()=>encanto.flushTables());check('Activar montaje dibuja manteles, vajilla y centros',!!(await state()).decor&&await meshes()>plain+20&&await p.evaluate(()=>encanto.tableGroup.children.every(g=>g.children.some(c=>c.userData.decorWrap))));
 check('El montaje va en un envoltorio con espejo en Z',await p.evaluate(()=>encanto.tableGroup.children.every(g=>g.children.find(c=>c.userData.decorWrap).scale.z===-1)));
 check('Con mantel hasta el piso no se dibujan la tapa ni las patas',await p.evaluate(()=>encanto.tableGroup.children.every(g=>!g.children.some(c=>c.name==='Mesa redonda'))));
 const shot=()=>p.evaluate(()=>{encanto.render();return encanto.renderer.domElement.toDataURL('image/png')});const before=await shot();
 const pal=await p.evaluate(()=>JCHDecor.catalog.paletas.find(x=>x.id==='vino-dorado'));await p.locator('[data-k="pal.vino-dorado"]').click();await p.evaluate(()=>encanto.flushTables());
 check('Una paleta cambia todo el estilo general',(await state()).decor.mantel.color===pal.estilo.mantel.color&&(await state()).decor.centro.tipo===pal.estilo.centro.tipo);check('La paleta cambia el render',before!==await shot());
 await p.locator('[data-k="sec.camino"]').click();await p.locator('[data-k="camino.tipo.cuadros"]').click();await p.evaluate(()=>encanto.flushTables());await settle();check('Elegir tipo de camino en tarjetas',(await state()).decor.camino.tipo==='cuadros'&&await p.locator('[data-k^="camino.color2."]').count()>0);
 await p.locator('[data-k="on.vajilla"]').click();await p.evaluate(()=>encanto.flushTables());check('Interruptor Con/Sin de una sección',(await state()).decor.vajilla.on===false);await p.locator('[data-k="on.vajilla"]').click();
 await p.locator('#tab-mesas').click();await p.locator('#tableSelect').selectOption('2');await p.locator('#tab-montaje').click();await p.locator('#decorScopeOne').click();await p.locator('[data-k="mantel.color.#a9c9e8"]').click();await p.evaluate(()=>encanto.flushTables());s=await state();
 check('Sólo esta mesa guarda un estilo propio parcial',s.tables[1].decor?.mantel?.color==='#a9c9e8'&&!s.tables[0].decor&&s.decor.mantel.color===pal.estilo.mantel.color);
 await p.locator('#tab-mesas').click();await settle();check('El color “Mesa” se vuelve “Mantel” con montaje',await p.locator('#tableColorLabel').textContent()==='Mantel'&&await p.locator('#tableColor').inputValue()==='#a9c9e8');await p.locator('#tab-montaje').click();
 await p.locator('#decorReset').click();await p.evaluate(()=>encanto.flushTables());check('Volver al estilo general quita el estilo propio',!(await state()).tables[1].decor);
 await p.locator('#decorToggle').click();await p.evaluate(()=>encanto.flushTables());check('Ver sin montaje oculta manteles y vajilla sin perder la configuración',(await state()).decor.oculto===true&&(await state()).decor.camino.tipo==='cuadros'&&await p.evaluate(()=>encanto.tableGroup.children.every(g=>!g.children.some(c=>c.userData.decorWrap))));
 await p.locator('#decorToggle').click();await p.evaluate(()=>encanto.flushTables());check('Ver con montaje lo recupera',!(await state()).decor.oculto&&await p.evaluate(()=>encanto.tableGroup.children.every(g=>g.children.some(c=>c.userData.decorWrap))));
 check('Con centro de mesa el número va en portanúmero de pie',await p.evaluate(()=>{let n=0;encanto.tableGroup.traverse(o=>{if(/^Portanúmero M\d/.test(o.name))n++});return n===3}));

 // ───── Mesa principal ─────
 await p.locator('#tab-mesas').click();await p.locator('#newTable').click();await p.locator('#addPrincipal').click();await p.evaluate(()=>encanto.flushTables());s=await state();const principal=s.tables.find(t=>t.principal);
 check('Agregar mesa principal (rectangular, 6 sillas de un lado)',!!principal&&principal.shape==='rectangle'&&principal.seats===6&&principal.chairMode==='sides'&&principal.chairSides.join()==='6,0,0,0');
 check('Las sillas dejan un hueco central para el trono',await p.evaluate(id=>{const t=encanto.state.tables.find(t=>t.id===id),c=encanto.chairLayout(t);return c.length===6&&c.every(q=>Math.abs(q.x)>=t.centerGap/2-.01)&&c.filter(q=>q.x<0).length===3},principal.id));
 check('La principal se rotula “Principal” y no cuenta en M1…Mn',await p.locator('#tableSelect option').allTextContents().then(t=>t.join('|')==='Ninguna|M1|M2|M3|Principal'));
 check('Se agrega el trono en el hueco',(await state()).props.some(p=>p.type==='trono'));
 await p.locator('#principalCheck').evaluate(e=>{e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}))});check('Casilla “Es la mesa principal” se puede quitar',!(await state()).tables.find(t=>t.id===principal.id).principal&&await p.locator('#tableSelect option').allTextContents().then(t=>t.includes('M4')));await p.locator('#undo').click();

 // ───── Archivos y compatibilidad ─────
 await p.locator('#tab-evento').click();const before2=await state();const dl=p.waitForEvent('download');await p.locator('#save').click();await (await dl).saveAs('artifacts/decor-props.json');const file=JSON.parse(fs.readFileSync('artifacts/decor-props.json','utf8'));
 check('El JSON exportado incluye objetos, montaje y mesa principal',file.props.length>=2&&!!file.decor&&file.tables.some(t=>t.principal));
 await p.evaluate(()=>encanto.restore(JCHModel.defaultLayout('encanto')));await p.locator('#file').setInputFiles('artifacts/decor-props.json');await p.waitForFunction(()=>(encanto.state.props||[]).length>0);check('Exportar → importar deja el estado igual',JSON.stringify(await state())===JSON.stringify(file)&&JSON.stringify(file)===JSON.stringify(before2));
 const legacy={version:1,extent:'inside',stageH:.65,rampL:4.5,floorX:11.5,floorZ:10,tables:[{id:1,shape:'round',x:6,z:3,w:1.8,d:1.8,seats:10}]};fs.writeFileSync('artifacts/legacy-sin-montaje.json',JSON.stringify(legacy));await p.locator('#file').setInputFiles('artifacts/legacy-sin-montaje.json');await p.waitForFunction(()=>encanto.state.tables.length===1);s=await state();
 check('JSON viejo sin campos nuevos abre igual y no agrega campos',!('props' in s)&&!('decor' in s)&&!('venueOptions' in s)&&!('decor' in s.tables[0])&&!('principal' in s.tables[0])&&s.tables[0].chairGap===.22);
 check('Validación rechaza objetos y estilos inválidos',await p.evaluate(()=>{const L=JCHModel.defaultLayout('encanto');let bad=0;for(const extra of [{props:[{id:1,type:'no-existe',x:1,z:1}]},{props:[{id:1,type:'puff',x:1,z:1},{id:1,type:'puff',x:2,z:2}]},{decor:{mantel:{color:'rojo'}}},{tables:[{id:1,shape:'round',x:5,z:5,w:1.8,d:1.8,seats:8,decor:{vajilla:{copas:9}}}]},{props:Array.from({length:201},(_,i)=>({id:i+1,type:'puff',x:1,z:1}))}]){try{JCHModel.validate({...L,...extra})}catch{bad++}}return bad===5}));

 // ───── Compartir: captura ─────
 await p.evaluate(()=>{encanto.restore({...JCHModel.defaultLayout('encanto'),tables:[{id:1,shape:'round',x:8,z:6,w:1.8,d:1.8,seats:10,angle:0},{id:2,shape:'round',x:12,z:6,w:1.8,d:1.8,seats:10,angle:0}],decor:JCHDecor.catalog.paletas[2].estilo,props:[{id:1,type:'periquera',x:10,z:10,angle:0}]})});
 const img=await p.evaluate(async()=>{const url=encanto.capture();const i=new Image();await new Promise(r=>{i.onload=r;i.src=url});return {type:url.slice(0,15),w:i.width,h:i.height,labels:encanto.dimGroup.visible}});check('Captura para compartir: JPEG 1200×630 sin alterar la vista',img.type==='data:image/jpeg'&&img.w===1200&&img.h===630&&img.labels===true);
 check('Compartir usa el diálogo nuevo y ya no existe el viejo',await p.locator('#shareDialog').count()===0&&await p.locator('#offlineHTML').count()===0&&await p.evaluate(()=>typeof JCHShareUI?.open==='function'));
 check('Otra instancia del salón se crea y libera sin dañar recursos compartidos',await p.evaluate(()=>{const v=JCHModel.createVenue(encanto.state);v.dispose();encanto.updateTables();encanto.updateProps();encanto.render();let ok=true;encanto.propGroup.traverse(o=>{if(o.isMesh&&!o.geometry.attributes.position)ok=false});return ok}));
 check('El GLB para la presentación incluye el montaje',await p.evaluate(()=>{const b=new Uint8Array(encanto.venue.glb()),n=new DataView(b.buffer).getUint32(12,true),j=JSON.parse(new TextDecoder().decode(b.subarray(20,20+n)));return j.meshes.some(m=>m.name==='Mantel')&&!j.meshes.some(m=>m.name==='Selección')}));

 // ───── Tablet: arrastre táctil de objeto sin mover la cámara ─────
 const tctx=await browser.newContext({viewport:{width:1180,height:820},hasTouch:true,isMobile:true}),t=await tctx.newPage();t.on('pageerror',e=>errors.push(e.message));await t.goto(base);await t.waitForFunction(()=>!!window.JCHEvents);
 await t.evaluate(()=>{encanto.restore({...JCHModel.defaultLayout('encanto'),tables:[],props:[{id:1,type:'periquera',x:10,z:8,angle:0}]});encanto.view('top')});await t.waitForTimeout(200);
 const cd=await tctx.newCDPSession(t),touch=(type,pts)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q.x,y:q.y,id:i,radiusX:5,radiusY:5}))});
 const at=await t.evaluate(()=>{const o=encanto.state.props[0],v=new THREE.Vector3(o.x,1.1,-o.z).project(encanto.camera),r=document.querySelector('#viewport canvas').getBoundingClientRect();return {x:r.x+(v.x+1)*r.width/2,y:r.y+(1-v.y)*r.height/2}}),camBefore=await t.evaluate(()=>encanto.camera.position.toArray());
 await touch('touchStart',[at]);await touch('touchMove',[{x:at.x+20,y:at.y+10}]);await touch('touchMove',[{x:at.x+40,y:at.y+25}]);await touch('touchEnd',[]);
 check('En tablet, un dedo arrastra el objeto y la cámara no se mueve',await t.evaluate(c=>{const o=encanto.state.props[0];return (o.x!==10||o.z!==8)&&JSON.stringify(encanto.camera.position.toArray())===JSON.stringify(c)},camBefore));
 for(const tab of ['mesas','montaje','objetos','salon','evento']){await t.locator('#tab-'+tab).click();await settle(t);const small=await t.evaluate(()=>[...document.querySelectorAll('.panel button,.topbar button,.quickbar button,.viewbars button')].filter(b=>b.offsetParent&&!b.classList.contains('sheet-handle')&&b.getBoundingClientRect().height<43.5).map(b=>b.id||b.textContent.trim().slice(0,20)));assert.deepEqual(small,[],'Botones menores de 44 px en '+tab)}check('En tablet los botones de todas las pestañas miden al menos 44 px',true);
 await tctx.close();

 check('Sin errores JavaScript',errors.length===0);
 fs.writeFileSync('artifacts/decor-props-tests.json',JSON.stringify({passed:tests.length,tests,errors},null,2));console.log(JSON.stringify({passed:tests.length,tests,errors},null,2));await browser.close();
})().catch(e=>{console.error(e);console.log('Pruebas antes del fallo',tests);process.exit(1)});
