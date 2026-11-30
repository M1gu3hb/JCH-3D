/* JCH 3D · Interfaz del estudio: pestañas, evento, historial, compartir, salón, montaje y objetos. */
(()=>{'use strict';
const $=id=>document.getElementById(id),engine=window.encanto;if(!engine)return;
const metaKey=()=>engine.state.venue==='encanto'?'jch3d-event-meta-v1':'jch3d-event-meta-espejos-v1',EVENTS_KEY='jch3d-events-v1';
const DEFAULT_TITLE='Distribución sin título';
// Apariencia inicial por salón (Espejos: Gala dorada). Un borrador que nunca cambió la apariencia toma la recomendada del salón.
const freshSettings=()=>JCHShare.defaultsFor?JCHShare.defaultsFor(engine.state.venue):{...JCHShare.defaults},untouched=s=>!s||Object.keys(JCHShare.defaults).every(k=>s[k]===undefined||s[k]===JCHShare.defaults[k]),metaSettings=s=>untouched(s)?freshSettings():JCHShare.settings(s);
let dragging=false,meta={title:DEFAULT_TITLE,date:'',settings:freshSettings()},history=[],cursor=-1,restoring=false,toastTimer=0;
try{const saved=JSON.parse(localStorage.getItem(metaKey()));if(saved&&typeof saved.title==='string')meta={title:saved.title.slice(0,100),date:typeof saved.date==='string'?saved.date:'',settings:metaSettings(saved.settings)}}catch{}
function el(tag,props={},...children){const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;else if(k==='style')e.setAttribute('style',v);else e.setAttribute(k,v===true?'':v)}for(const c of children.flat())if(c!==null&&c!==undefined&&c!==false)e.append(c);return e}
function icon(name,cls='ico'){const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),u=document.createElementNS(ns,'use');s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');u.setAttribute('href','#i-'+name);s.append(u);return s}
function message(text){$('appToast').textContent=text;$('appToast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('appToast').hidden=true,4200)}
function venueName(){return JCHVenues.names[engine.state.venue]}
function writeMeta(){try{localStorage.setItem(metaKey(),JSON.stringify(meta))}catch{message('No se pudo guardar en este dispositivo. Descarga el respaldo para conservarlo.')}$('eventTitle').textContent=meta.title||DEFAULT_TITLE;$('eventTitle').title=meta.title||DEFAULT_TITLE;$('eventSubtitle').textContent=(meta.date?formatDate(meta.date)+' · ':'')+venueName();document.title=(meta.title&&meta.title!==DEFAULT_TITLE?meta.title+' · ':'')+'JCH 3D'}
function formatDate(iso){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');if(!m)return iso;return new Date(+m[1],+m[2]-1,+m[3]).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'})}
function presentation(){engine.flushTables();return {version:1,venue:engine.state.venue,title:meta.title||venueName(),date:meta.date,layout:structuredClone(engine.state),settings:JCHShare.settings(meta.settings)}}
function dialog(id){$(id).showModal()}
function close(id){$(id).close()}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>close(b.dataset.close);
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});
function busy(button,task){return async()=>{button.disabled=true;button.setAttribute('aria-busy','true');try{await task()}catch(e){message(e.message)}finally{button.disabled=false;button.removeAttribute('aria-busy')}}}
$('eventEdit').onclick=()=>{$('eventNameInput').value=meta.title===DEFAULT_TITLE?'':meta.title;$('eventDateInput').value=meta.date;dialog('eventDialog')};
$('eventForm').onsubmit=e=>{e.preventDefault();meta.title=$('eventNameInput').value.trim()||DEFAULT_TITLE;meta.date=$('eventDateInput').value;writeMeta();close('eventDialog')};
function updateSummary(){const s=engine.state;$('tableCount').textContent=s.tables.length;$('seatCount').textContent=s.tables.reduce((a,t)=>a+t.seats,0);$('propCount').textContent=(s.props||[]).length}

/* ───────── Historial ───────── */
function record(){if(restoring||dragging)return;const value=JSON.stringify(engine.state);if(history[cursor]===value)return;history=history.slice(0,cursor+1);history.push(value);if(history.length>80)history.shift();cursor=history.length-1;syncHistory();updateSummary()}
function syncHistory(){$('undo').disabled=cursor<1;$('redo').disabled=cursor>=history.length-1}
function jump(delta){if(delta<0){dragging=false;record()}if(cursor+delta<0||cursor+delta>=history.length)return;restoring=true;cursor+=delta;engine.restore(JSON.parse(history[cursor]),true);restoring=false;syncHistory();updateSummary()}
$('undo').onclick=()=>jump(-1);$('redo').onclick=()=>jump(1);
engine.renderer.domElement.addEventListener('pointerdown',()=>dragging=true);for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,()=>{dragging=false;queueMicrotask(record)},{capture:true});
document.addEventListener('jch:change',()=>{record();scheduleRefresh()});
new MutationObserver(updateSummary).observe($('status'),{childList:true,characterData:true,subtree:true});record();
window.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();jump(e.shiftKey?1:-1)}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();jump(1)}});

/* ───────── Compartir y vista cliente ───────── */
$('shareOpen').onclick=()=>{if(!window.JCHShareUI){message('El módulo para compartir no está disponible.');return}try{JCHShareUI.open({presentation,capture:async()=>engine.capture({width:1200,height:630}),toast:message})}catch(e){message(e.message)}};
$('preview').onclick=async()=>{const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;try{const href=await JCHShare.link(presentation());if(tab)tab.location.href=href;else message('Permite las ventanas emergentes para abrir la vista cliente')}catch(e){tab?.close();message(e.message)}};

/* ───────── Mis eventos ───────── */
function events(){try{const rows=JSON.parse(localStorage.getItem(EVENTS_KEY)||'[]');return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&r.presentation).slice(0,40):[]}catch{return []}}
function putEvents(rows){localStorage.setItem(EVENTS_KEY,JSON.stringify(rows))}
function renderEvents(){const list=$('eventsList');list.replaceChildren();const rows=events();if(!rows.length)list.append(el('p',{class:'empty',text:'Aquí aparecerán los eventos que guardes en este dispositivo.'}));for(const r of rows){const p=r.presentation;const open=el('button',{type:'button',class:'btn primary small',text:'Abrir',onclick:()=>{try{const v=JCHShare.validatePresentation(p);engine.restore(v.layout,false,r.tableIdMark);meta={title:v.title,date:v.date,settings:v.settings};writeMeta();window.JCHEvents?.restore(r.administration||{});record();close('eventsDialog');message('Evento abierto')}catch(e){message(e.message)}}});const remove=el('button',{type:'button',class:'btn small danger-outline',text:'Eliminar',onclick:()=>{if(confirm('¿Eliminar este evento guardado? La distribución abierta se conserva.')){try{putEvents(events().filter(x=>x.id!==r.id));renderEvents()}catch{message('No se pudo eliminar el evento')}}}});list.append(el('article',{class:'event-card'},el('strong',{text:p.title}),el('p',{text:(p.date?formatDate(p.date)+' · ':'')+JCHVenues.names[p.venue||'encanto']+' · '+(p.layout?.tables.length||0)+' mesas'}),el('div',{class:'actions'},open,remove)))}}
$('eventsOpen').onclick=()=>{renderEvents();dialog('eventsDialog')};
$('eventSave').onclick=()=>{try{const rows=events();if(rows.length>=40)throw Error('Puedes conservar hasta 40 eventos en este dispositivo. Descarga los que quieras archivar.');rows.unshift({id:crypto.randomUUID(),savedAt:new Date().toISOString(),presentation:presentation(),tableIdMark:engine.tableIdMark,administration:window.JCHEvents?.data()||{}});putEvents(rows);message('Evento guardado en este dispositivo')}catch(e){message(e.message)}};
$('newEvent').onclick=()=>{if((engine.state.tables.length||(engine.state.props||[]).length)&&!confirm('¿Empezar una distribución vacía? Guarda o descarga la actual si quieres conservarla.'))return;engine.restore(JCHModel.defaultLayout(engine.state.venue));meta={title:DEFAULT_TITLE,date:'',settings:freshSettings()};writeMeta();window.JCHEvents?.restore({});record();message('Distribución vacía lista')};
async function fetchReference(name){const r=await fetch('/assets/models/'+name+'-propuesta.json');if(!r.ok)throw Error('No se pudo abrir el montaje de referencia');return r.json()}
$('loadProposal').onclick=busy($('loadProposal'),async()=>{if(engine.state.tables.length&&!confirm('¿Abrir el montaje de referencia? Guarda la distribución actual si quieres conservarla.'))return;const name=engine.state.venue;engine.restore(await fetchReference(name));window.JCHEvents?.restore({});meta.title='Montaje de referencia · '+JCHVenues.names[name];writeMeta();record();message('Montaje abierto: '+engine.state.tables.length+' mesas y '+engine.state.tables.reduce((n,t)=>n+t.seats,0)+' sillas')});

/* ───────── Salón ───────── */
function optionDefs(){try{return typeof JCHVenues.optionDefs==='function'?JCHVenues.optionDefs(engine.state.venue)||[]:[]}catch{return []}}
function renderVenueOptions(){const host=$('venueOptions'),defs=optionDefs(),values=engine.state.venueOptions||{};host.replaceChildren();for(const d of defs){const value=values[d.key]??d.default;if(d.type==='toggle'){const input=el('input',{type:'checkbox',role:'switch'});input.checked=!!value;input.onchange=()=>engine.setVenueOption(d.key,input.checked);host.append(el('label',{class:'switch-row'},el('span',{},el('strong',{text:d.label}),d.help?el('small',{text:d.help}):null),input))}else{const list=d.values||[],seg=el('div',{class:'seg wide',role:'group','aria-label':d.label});for(const [v,label] of list)seg.append(el('button',{type:'button','aria-pressed':String(v===value),text:label,onclick:()=>engine.setVenueOption(d.key,v)}));host.append(el('div',{class:'option-row'},el('span',{class:'field-label',text:d.label}),seg,d.help?el('p',{class:'note',text:d.help}):null))}}}
function syncVenue(){
 const v=engine.state.venue,encanto=v==='encanto',m=engine.metrics();$('venueSelect').value=v;$('venueName').textContent=venueName();
 for(const b of document.querySelectorAll('[data-venue]'))b.setAttribute('aria-pressed',String(b.dataset.venue===v));
 $('extentField').hidden=!encanto;$('encantoMeasures').hidden=!encanto;$('floorBlock').hidden=!!m.fixedFloor;
 $('venueDetails').innerHTML=encanto?'Pista móvil: <strong>7.30 × 5.00 m</strong><br>Escenario izquierdo: <strong>20.00 × 3.00 m</strong><br>Entrada al frente · Fondo al lado opuesto':'Superficie: <strong>'+m.W+' × '+m.D+' m</strong>'+(m.fixedFloor?'<br>Pista de madera fija del salón':'')+(m.hasUpper?'<br>Mezanine: selecciona una mesa u objeto sobre él y usa “Subir al mezanine”':'');
 $('venueNote').textContent=encanto?'Las medidas principales son las indicadas. Posiciones, alturas, rampa, cubierta y arco son aproximaciones de las fotografías.':'Los avisos de cruces consideran muros, columnas, escaleras, barra y desniveles del salón.';
 $('floorNote').textContent='Toca la pista en la maqueta y arrástrala, o escribe su posición. Permanece dentro del área disponible.';
 $('venueLegend').innerHTML=encanto?'<span><b style="background:#567a37"></b>Pasto</span><span><b style="background:#b67b5a"></b>Escenario elevado</span><span><b style="background:#dbdcd5"></b>Pista</span><span><b style="background:#b52437"></b>Acceso trajinera</span>':'';
 $('tx').max=m.W;$('tz').max=m.D;$('floorX').max=m.W;$('floorZ').max=m.D;$('referenceDescription').textContent=encanto?'Montaje terminado del Salón Encanto: 23 mesas y 226 sillas.':'Evento real del Salón de los Espejos para empezar con una base.';$('referenceView').href='/presentacion/'+(encanto?'':'?salon='+v);
 $('totalbadge').textContent=m.W+' × '+m.D+' m'+(encanto?' · Jardín con escenario':'');renderVenueOptions();writeMeta();
}
function loadMeta(){meta={title:DEFAULT_TITLE,date:'',settings:freshSettings()};try{const raw=JSON.parse(localStorage.getItem(metaKey()));if(raw)meta={title:typeof raw.title==='string'?raw.title.slice(0,100):meta.title,date:typeof raw.date==='string'?raw.date:'',settings:metaSettings(raw.settings)}}catch{}}
document.addEventListener('jch:venue-before',()=>{writeMeta();window.JCHEvents?.saveCurrent()});
document.addEventListener('jch:venue',()=>{loadMeta();window.JCHEvents?.loadCurrent();history=[];cursor=-1;syncHistory();syncVenue();updateSummary();queueMicrotask(record)});
document.addEventListener('jch:asset-error',e=>message(e.detail));
// Espejos usa un sistema de coordenadas nuevo: si no hay nada guardado se abre su montaje de referencia.
async function openVenue(name){let value=null;try{const raw=localStorage.getItem(engine.layoutKey(name))||(name==='encanto'?localStorage.getItem('salon-encanto-maqueta-v1'):null);if(raw){const parsed=engine.validate(JSON.parse(raw));if(parsed.venue===name)value=parsed}}catch{message('No se pudo recuperar el guardado. Abre tu respaldo JSON.')}
 let reference=false;if(!value&&name!=='encanto'){try{value=engine.validate(await fetchReference(name));reference=true}catch{}}
 engine.restore(value||JCHModel.defaultLayout(name));syncVenue();message(JCHVenues.names[name]+(reference?' · Montaje de referencia abierto':value?' · Distribución recuperada':''))}
$('venueSelect').onchange=async()=>{const name=$('venueSelect').value;try{await openVenue(name)}catch(e){$('venueSelect').value=engine.state.venue;message(e.message)}};
for(const b of document.querySelectorAll('[data-venue]'))b.onclick=()=>{if(b.dataset.venue===engine.state.venue)return;$('venueSelect').value=b.dataset.venue;$('venueSelect').dispatchEvent(new Event('change'))};
$('roofPanel').onchange=()=>{$('roofcheck').checked=$('roofPanel').checked;$('roofcheck').dispatchEvent(new Event('change'))};$('dimPanel').onchange=()=>{$('dimcheck').checked=$('dimPanel').checked;$('dimcheck').dispatchEvent(new Event('change'))};
document.addEventListener('jch:roof',()=>{$('roofPanel').checked=$('roofcheck').checked;$('dimPanel').checked=$('dimcheck').checked});
$('zoomInEditor').onclick=()=>engine.zoomBy(.85);$('zoomOutEditor').onclick=()=>engine.zoomBy(1/.85);
$('fullscreenEditor').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else document.body.classList.toggle('focus-mode')}catch{document.body.classList.toggle('focus-mode')}};

/* ───────── Pestañas y hoja inferior ───────── */
const TABS=['mesas','montaje','objetos','salon','evento'];let currentTab='mesas';
function setTab(name,{focus=false}={}){if(!TABS.includes(name))return;currentTab=name;for(const t of TABS){const b=$('tab-'+t),on=t===name;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;$('tp-'+t).hidden=!on}if(focus)$('tab-'+name).focus();$('panelBody').scrollTop=0;expandSheet(true);refreshTab()}
for(const t of TABS)$('tab-'+t).onclick=()=>setTab(t);
document.querySelector('.tabs').addEventListener('keydown',e=>{const i=TABS.indexOf(currentTab);if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setTab(TABS[(i+(e.key==='ArrowRight'?1:TABS.length-1))%TABS.length],{focus:true})}else if(e.key==='Home'||e.key==='End'){e.preventDefault();setTab(e.key==='Home'?TABS[0]:TABS.at(-1),{focus:true})}});
function expandSheet(open){$('panel').classList.toggle('collapsed',!open);$('sheetHandle').setAttribute('aria-expanded',String(open))}
$('sheetHandle').onclick=()=>expandSheet($('panel').classList.contains('collapsed'));
document.querySelectorAll('[data-open-manager]').forEach(b=>b.onclick=()=>{$('managerOpen').click();document.querySelector('[data-manager-tab="'+b.dataset.openManager+'"]')?.click()});
let lastSelection='';document.addEventListener('jch:prop-selection',()=>{const key=engine.selectedProp!==null?'p'+engine.selectedProp:engine.selected!==null?'t'+engine.selected:'';if(key===lastSelection)return;lastSelection=key;if(key.startsWith('p')&&currentTab!=='objetos')setTab('objetos');else if(key.startsWith('t')&&engine.selected!=='floor'&&currentTab==='objetos')setTab('mesas');else refreshTab()});
document.addEventListener('jch:selection',()=>{if(currentTab==='montaje')scheduleRefresh()});

/* ───────── Ayuda de gestos (primera vez) ───────── */
const COACH_KEY='jch3d-coach-v1';let coachTouches=0;
function hideCoach(){$('gestureCoach').hidden=true;try{localStorage.setItem(COACH_KEY,'1')}catch{}}
try{if(!localStorage.getItem(COACH_KEY))$('gestureCoach').hidden=false}catch{}
$('coachClose').onclick=hideCoach;engine.renderer.domElement.addEventListener('pointerup',()=>{if(!$('gestureCoach').hidden&&++coachTouches>=4)hideCoach()});

/* ───────── Selector de color ───────── */
const SWATCHES=[['#ffffff','Blanco'],['#f7f3ea','Marfil'],['#efe4cc','Champaña'],['#d6e6f3','Azul cielo'],['#a9c9e8','Azul claro'],['#5f86b5','Azul francés'],['#ecccc6','Rosa palo'],['#dccfe9','Lila'],['#7c1529','Vino'],['#9db596','Verde salvia'],['#c9a24a','Dorado'],['#c4c5ca','Plata'],['#1c1c1f','Negro']];
const GREENS=[['#4f7a45','Verde hoja'],['#3f6b3a','Verde bosque'],['#6f8f5a','Verde olivo'],['#9db596','Verde salvia'],['#2f4f3a','Verde oscuro']];
function colorPicker(label,value,onPick,list=SWATCHES,key=''){const wrap=el('div',{class:'swatches',role:'group','aria-label':label}),current=String(value||'').toLowerCase();for(const [c,name] of list)wrap.append(el('button',{type:'button',class:'swatch',style:'--c:'+c,title:name,'aria-label':label+': '+name,'aria-pressed':String(c===current),'data-k':key+c,onclick:()=>onPick(c)}));const input=el('input',{type:'color','aria-label':label+': color libre','data-k':key+'libre'});input.value=/^#[0-9a-f]{6}$/i.test(current)?current:'#ffffff';input.oninput=()=>onPick(input.value);wrap.append(el('label',{class:'swatch-custom',title:'Otro color'},input));return el('div',{class:'field'},el('span',{class:'field-label',text:label}),wrap)}

/* ───────── Montaje ───────── */
const D=window.JCHDecor;let decorScope='all';const openSections=new Set(['mantel']);
function selectedTable(){return engine.state.tables.find(t=>t.id===engine.selected)||null}
function currentStyle(){const s=engine.state;if(!D)return null;const t=decorScope==='one'?selectedTable():null;try{return t?D.merge(s.decor||D.defaults,t.decor):D.normalize(s.decor||{})}catch{return D.normalize({})}}
function applyDecor(patch){const t=decorScope==='one'?selectedTable():null;if(t)engine.setTableDecor([t.id],patch);else engine.setDecor(patch);if(!engine.decorVisible())engine.showDecor(true)}
function sameStyle(a,b){for(const k of ['mantel','camino','centro','vajilla','servilleta'])if(JSON.stringify(a[k])!==JSON.stringify(b[k]))return false;return true}
function seg(label,items,value,onPick,key){const g=el('div',{class:'seg wide',role:'group','aria-label':label});for(const [v,text] of items)g.append(el('button',{type:'button','aria-pressed':String(v===value),text,'data-k':key+v,onclick:()=>onPick(v)}));return el('div',{class:'option-row'},el('span',{class:'field-label',text:label}),g)}
function cards(label,items,value,onPick,mini,key){const g=el('div',{class:'option-cards',role:'group','aria-label':label});for(const it of items)g.append(el('button',{type:'button','aria-pressed':String(it.id===value),'data-k':key+it.id,onclick:()=>onPick(it.id)},mini(it),el('span',{text:it.label})));return el('div',{class:'option-row'},el('span',{class:'field-label',text:label}),g)}
function slider(label,min,max,step,value,format,onPick,key){const range=el('input',{type:'range',min,max,step,'aria-label':label,'data-k':key});range.value=value;const out=el('output',{text:format(value)});range.oninput=()=>{out.textContent=format(Number(range.value))};range.onchange=()=>onPick(Number(range.value));return el('div',{class:'field'},el('div',{class:'field-label'},el('span',{text:label}),out),range)}
function switchRow(label,help,checked,onPick,key){const input=el('input',{type:'checkbox',role:'switch','data-k':key});input.checked=!!checked;input.onchange=()=>onPick(input.checked);return el('label',{class:'switch-row'},el('span',{},el('strong',{text:label}),help?el('small',{text:help}):null),input)}
function miniBox(cls,c1,c2){return el('i',{class:'mini '+cls,style:'--c1:'+c1+';--c2:'+(c2||'#fff')})}
const SECTION_INFO={mantel:['Mantel','Tela que cubre la mesa'],camino:['Camino de mesa','Tira decorativa al centro'],centro:['Centro de mesa','Arreglo floral o candelabro'],vajilla:['Vajilla','Platos, copas y cubiertos'],servilleta:['Servilleta','Color y doblez'],numero:['Número de mesa','Portanúmero visible para el cliente']};
function sectionBody(sec,st){const v=st[sec],cat=D.catalog,set=(k,val)=>applyDecor({[sec]:{[k]:val}}),K=sec+'.';const body=[];
 if(sec==='mantel'){body.push(colorPicker('Color del mantel',v.color,c=>set('color',c),SWATCHES,K+'color.'));body.push(cards('Tela',cat.manteles,v.tipo,x=>set('tipo',x),it=>miniBox(it.id==='satin'?'':'yute',v.color),K+'tipo.'));body.push(seg('Caída',cat.caidas.map(c=>[c.id,c.label.replace(' (25 cm)','')]),v.caida,x=>set('caida',x),K+'caida.'))}
 else if(sec==='camino'){const tipo=cat.caminos.find(c=>c.id===v.tipo);body.push(cards('Tipo de camino',cat.caminos,v.tipo,x=>set('tipo',x),it=>miniBox(it.id,v.color,v.color2),K+'tipo.'));body.push(colorPicker('Color',v.color,c=>set('color',c),SWATCHES,K+'color.'));if(tipo?.usaColor2)body.push(colorPicker('Segundo color',v.color2,c=>set('color2',c),SWATCHES,K+'color2.'));body.push(slider('Ancho',.15,.6,.01,v.ancho,x=>Math.round(x*100)+' cm',x=>set('ancho',x),K+'ancho'))}
 else if(sec==='centro'){const tipo=cat.centros.find(c=>c.id===v.tipo);body.push(cards('Tipo de centro',cat.centros,v.tipo,x=>set('tipo',x),it=>it.id==='ninguno'?miniBox('ninguno'):el('i',{class:'mini centro',style:'--c1:'+v.color+';--c2:'+v.color2+';--c3:'+v.follaje}),K+'tipo.'));if(v.tipo!=='ninguno'){body.push(colorPicker('Flor principal',v.color,c=>set('color',c),SWATCHES,K+'color.'));if(tipo?.usaColor2)body.push(colorPicker('Flor de acento',v.color2,c=>set('color2',c),SWATCHES,K+'color2.'));body.push(colorPicker('Follaje',v.follaje,c=>set('follaje',c),GREENS,K+'follaje.'));if(tipo?.usaMetal)body.push(seg('Metal',cat.metales.map(m=>[m.id,m.label]),v.metal,x=>set('metal',x),K+'metal.'));body.push(slider('Altura',.6,1.4,.05,v.altura,x=>Math.round(x*100)+' %',x=>set('altura',x),K+'altura'))}}
 else if(sec==='vajilla'){body.push(cards('Estilo de vajilla',cat.vajillas,v.tipo,x=>set('tipo',x),it=>el('i',{class:'mini',style:'--c1:'+({clasica:'#d8c08a',dorada:'#c9a24a',plata:'#c4c5ca',moderna:'#2c2c2f',rustica:'#b99a6c'}[it.id]||'#ddd')+';border-radius:50%;width:26px;height:26px'}),K+'tipo.'));body.push(switchRow('Plato base','Plato grande debajo del plato',v.base,x=>set('base',x),K+'base'));body.push(seg('Copas por lugar',[[0,'Sin'],[1,'1'],[2,'2'],[3,'3']],v.copas,x=>set('copas',x),K+'copas.'));body.push(switchRow('Cubiertos','Tenedor, cuchillo y cuchara',v.cubiertos,x=>set('cubiertos',x),K+'cubiertos'))}
 else if(sec==='servilleta'){body.push(colorPicker('Color',v.color,c=>set('color',c),SWATCHES,K+'color.'));body.push(seg('Doblez',cat.dobleces.map(d=>[d.id,d.label]),v.doblez,x=>set('doblez',x),K+'doblez.'))}
 else if(sec==='numero')body.push(el('p',{class:'note',text:'Con centro de mesa se usa un portanúmero de pie; sin centro, una placa sobre el mantel. La mesa principal dice “Principal”.'}));
 return body}
let decorSignature='';
function renderDecor(force=false){if(!D){$('decorUnavailable').hidden=false;$('decorTools').hidden=true;return}const s=engine.state,t=selectedTable();if(decorScope==='one'&&!t)decorScope='all';const st=currentStyle(),visible=engine.decorVisible(),sig=JSON.stringify([st,decorScope,t?.id,!!t?.decor,visible,[...openSections]]);if(!force&&sig===decorSignature)return;decorSignature=sig;
 const focusKey=document.activeElement?.dataset?.k;
 $('decorShow').checked=visible;$('decorShowNote').textContent=!s.decor?'Este evento aún no tiene montaje: actívalo o elige una paleta':visible?'Manteles, vajilla y centros visibles':'Oculto: tu configuración se conserva';
 $('decorScopeAll').setAttribute('aria-pressed',String(decorScope==='all'));$('decorScopeOne').setAttribute('aria-pressed',String(decorScope==='one'));$('decorScopeOne').disabled=!t;$('decorScopeOne').textContent=t?'Sólo '+(t.principal?'la principal':'mesa '+engine.tableName(t)):'Sólo esta mesa';
 $('decorScopeNote').textContent=decorScope==='one'?(t.decor?'Esta mesa tiene un estilo propio. Lo que cambies aquí sólo la afecta a ella.':'Lo que cambies aquí sólo afectará a esta mesa.'):t?'Los cambios se aplican a todas las mesas (excepto lo que cada mesa tenga propio).':'Los cambios se aplican a todas las mesas. Selecciona una mesa para darle un estilo propio.';
 $('decorReset').classList.toggle('hidden',!(decorScope==='one'&&t?.decor));
 const pal=$('decorPalettes');pal.replaceChildren(...D.catalog.paletas.map(p=>{const e=p.estilo;return el('button',{type:'button',class:'palette','aria-pressed':String(sameStyle(e,st)),'data-k':'pal.'+p.id,onclick:()=>{if(decorScope==='one'&&t)engine.setTableDecor([t.id],{mantel:e.mantel,camino:e.camino,centro:e.centro,vajilla:e.vajilla,servilleta:e.servilleta});else engine.replaceDecor({...e,numero:st.numero});if(!engine.decorVisible())engine.showDecor(true);message('Paleta aplicada: '+p.label)}},el('i',{},...[e.mantel.color,e.camino.color,e.centro.color,e.centro.color2].map(c=>el('b',{style:'background:'+c}))),el('span',{text:p.label}))}));
 const host=$('decorSections');host.replaceChildren();
 for(const sec of Object.keys(SECTION_INFO)){const v=st[sec],open=openSections.has(sec),id='decor-'+sec,[title,help]=SECTION_INFO[sec];
  const toggle=el('button',{type:'button',class:'decor-sec-toggle','aria-expanded':String(open),'aria-controls':id,'data-k':'sec.'+sec,onclick:()=>{open?openSections.delete(sec):openSections.add(sec);renderDecor(true)}},el('span',{text:title}),v.on?null:el('small',{text:'Sin '+title.toLowerCase().replace(' de mesa','')}));
  const onoff=el('button',{type:'button',class:'onoff','aria-pressed':String(!!v.on),'aria-label':title+': '+(v.on?'con':'sin'),'data-k':'on.'+sec,text:v.on?'Con':'Sin',onclick:()=>{applyDecor({[sec]:{on:!v.on}});if(!v.on)openSections.add(sec)}});
  host.append(el('div',{class:'decor-sec'+(v.on?'':' off')},el('div',{class:'decor-sec-head'},toggle,onoff),open?el('div',{class:'decor-sec-body',id},...sectionBody(sec,st)):null))}
 if(focusKey){const f=document.querySelector('[data-k="'+CSS.escape(focusKey)+'"]');if(f&&document.activeElement===document.body)f.focus({preventScroll:true})}}
$('decorShow').onchange=()=>engine.showDecor($('decorShow').checked);
$('decorScopeAll').onclick=()=>{decorScope='all';renderDecor(true)};$('decorScopeOne').onclick=()=>{if(selectedTable()){decorScope='one';renderDecor(true)}};
$('decorReset').onclick=()=>{const t=selectedTable();if(t)engine.setTableDecor([t.id],null);message('La mesa vuelve al estilo general')};
function syncDecorToggle(){const on=engine.decorVisible();$('decorToggle').setAttribute('aria-pressed',String(on));$('decorToggle').title=on?'Quitar manteles, vajilla y centros (se conserva lo elegido)':'Poner manteles, vajilla y centros';$('decorToggle').hidden=!D}
$('decorToggle').onclick=()=>{engine.showDecor(!engine.decorVisible());message(engine.decorVisible()?'Montaje visible':'Vista sin montaje · tu configuración se conserva')};
document.addEventListener('jch:decor',()=>{syncDecorToggle();if(currentTab==='montaje')renderDecor()});

/* ───────── Objetos ───────── */
const P=window.JCHProps;let propCat='Todos',propSig='';
function propName(p){return p.label||P?.byId(p.type)?.label||'Objeto'}
function renderCatalog(){if(!P){$('propCatalog').replaceChildren(el('p',{class:'empty',text:'El catálogo de objetos no está disponible en esta versión.'}));return}const cats=['Todos',...P.categories];$('propCats').replaceChildren(...cats.map(c=>el('button',{type:'button','aria-pressed':String(c===propCat),text:c,onclick:()=>{propCat=c;renderCatalog()}})));
 $('propCatalog').replaceChildren(...P.catalog.filter(d=>propCat==='Todos'||d.cat===propCat).map(d=>el('button',{type:'button',class:'prop-card','data-prop':d.id,'aria-label':'Agregar '+d.label,onclick:()=>{const p=engine.addProp(d.id);if(p)message(d.label+' agregado. Arrástralo a su lugar.')}},el('strong',{text:d.label}),el('span',{text:d.desc||''}),el('em',{text:fmt(d.w)+' × '+fmt(d.d)+' m'}))))}
function fmt(n){return (Math.round(n*100)/100).toLocaleString('es-MX')}
function renderPlaced(){const list=engine.state.props||[],q=$('propSearch').value.trim().toLocaleLowerCase(),sig=JSON.stringify([list.map(p=>[p.id,p.label,p.type,p.fijo,p.piso]),engine.selectedProp,q]);if(sig===propSig)return;propSig=sig;$('propPlacedCount').textContent=list.length?'('+list.length+')':'';
 const rows=list.filter(p=>(propName(p)+' '+(P?.byId(p.type)?.cat||'')).toLocaleLowerCase().includes(q));$('propList').replaceChildren(...(rows.length?rows.map(p=>el('li',{},el('button',{type:'button','aria-current':String(p.id===engine.selectedProp),onclick:()=>{engine.selectProp(p.id);if(window.matchMedia('(max-width:900px),(orientation:portrait) and (max-width:1100px)').matches)expandSheet(true)}},el('span',{},propName(p)),el('small',{text:[P?.byId(p.type)?.cat,p.piso===1?'Mezanine':'',p.fijo?'Fijado':''].filter(Boolean).join(' · ')})))):[el('li',{},el('p',{class:'empty',text:list.length?'Ningún objeto coincide con la búsqueda.':'Aún no hay objetos. Toca una tarjeta para agregar uno.'}))]))}
function syncPropEditor(){const p=(engine.state.props||[]).find(p=>p.id===engine.selectedProp),box=$('propEditor');box.hidden=!p;if(!p)return;const def=P?.byId(p.type);$('propTitle').textContent=def?.label||'Objeto';
 const setVal=(id,v)=>{if(document.activeElement!==$(id))$(id).value=v};setVal('propLabel',p.label||'');setVal('propAngle',p.angle||0);setVal('propAngleRange',p.angle||0);setVal('propScale',Math.round((p.scale||1)*100));setVal('propScaleRange',Math.round((p.scale||1)*100));setVal('propX',p.x.toFixed(2));setVal('propZ',p.z.toFixed(2));
 $('propLock').setAttribute('aria-pressed',String(!!p.fijo));$('propLock').lastChild.textContent=p.fijo?'Fijado (no se arrastra)':'Fijar en su lugar';const level=engine.canChangeLevel(p.x,p.z);$('propLevel').classList.toggle('hidden',!level);$('propLevel').lastChild.textContent=p.piso===1?'Bajar a planta':'Subir al mezanine';
 const colorField=$('propColorField');colorField.hidden=!def?.color;if(def?.color){const current=p.color||def.color;const picker=colorPicker('Color',current,c=>engine.editProp(p.id,{color:c}),[[def.color,'Original'],...SWATCHES.filter(s=>s[0]!==def.color.toLowerCase())],'prop.color.');colorField.replaceChildren(...picker.childNodes)}}
const propId=()=>engine.selectedProp;
$('propLabel').oninput=()=>engine.editProp(propId(),{label:$('propLabel').value||undefined});
for(const id of ['propAngle','propAngleRange'])$(id).oninput=()=>engine.editProp(propId(),{angle:Number($(id).value)});
for(const id of ['propScale','propScaleRange'])$(id).onchange=$(id).oninput=()=>{const v=Number($(id).value);if(v>=50&&v<=200)engine.editProp(propId(),{scale:Math.round(v)/100})};
for(const [id,k] of [['propX','x'],['propZ','z']])$(id).onchange=()=>{const v=Number($(id).value),m=engine.metrics();if(Number.isFinite(v)&&v>=0&&v<=(k==='x'?m.W:m.D))engine.editProp(propId(),{[k]:v});else{$('propError').textContent='La posición debe quedar dentro del salón';syncPropEditor()}};
$('propLeft').onclick=()=>engine.turnProp(propId(),-15);$('propRight').onclick=()=>engine.turnProp(propId(),15);$('prop90').onclick=()=>engine.turnProp(propId(),90);
$('propDuplicate').onclick=()=>engine.duplicateProp(propId());$('propDelete').onclick=()=>engine.deleteProp(propId());$('propDeselect').onclick=()=>engine.clearSelection();
$('propLock').onclick=()=>{const p=engine.state.props.find(p=>p.id===propId());if(p)engine.editProp(p.id,{fijo:p.fijo?undefined:true})};$('propLevel').onclick=()=>engine.toggleLevel();
$('propSearch').oninput=renderPlaced;
document.addEventListener('jch:locked',()=>message('Este objeto está fijado. Quita “Fijar” para moverlo.'));

/* ───────── Refresco agrupado ───────── */
let refreshFrame=0;function scheduleRefresh(){if(!refreshFrame)refreshFrame=requestAnimationFrame(()=>{refreshFrame=0;refreshTab()})}
function refreshTab(){syncDecorToggle();renderVenueOptions();if(currentTab==='montaje')renderDecor();if(currentTab==='objetos'){renderPlaced();syncPropEditor()}}
renderCatalog();syncVenue();writeMeta();updateSummary();syncDecorToggle();
if(engine.state.venue!=='encanto'&&!localStorage.getItem(engine.layoutKey(engine.state.venue)))openVenue(engine.state.venue).catch(()=>{});
window.JCHStudio={presentation,history:()=>({count:history.length,cursor}),meta:()=>structuredClone(meta),message,setTab,get tab(){return currentTab},setMeta:value=>{meta={title:typeof value.title==='string'?value.title.slice(0,100):DEFAULT_TITLE,date:typeof value.date==='string'?value.date:'',settings:JCHShare.settings(value.settings)};writeMeta()}};
})();
