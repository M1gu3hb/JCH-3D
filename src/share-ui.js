/* JCH 3D · Diálogo "Compartir" con enlaces cortos (jch3d.vercel.app/<nombre>).
   Uso: JCHShareUI.open({presentation, capture, toast, onSettings})  — o JCHShare.openShareUI({...}), que lo carga solo.
   Crea su propio <dialog>; no depende del HTML del editor. Estilos en /assets/share-ui.css (prefijo .jsu-). */
(()=>{'use strict';
const KEY_STORAGE='jch3d-share-key-v1';
const OG_W=1200,OG_H=630,OG_MAX=300*1024;
const DESCRIPTION='Recorre en 3D el montaje de tu evento · Jardines Club Hípico';
const VENUES={encanto:'Salón Encanto',espejos:'Salón de los Espejos'};
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
let current=null,uid=0;

// ---------- utilidades ----------
function h(tag,attrs={},...children){const e=document.createElement(tag);for(const [k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on')&&typeof v==='function')e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':String(v))}for(const c of children.flat()){if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}return e}
function ensureCSS(){if(document.querySelector('link[data-jsu-css]'))return;const l=h('link',{rel:'stylesheet',href:'/assets/share-ui.css','data-jsu-css':''});document.head.appendChild(l)}
const storage={get(){try{return localStorage.getItem(KEY_STORAGE)||''}catch{return ''}},set(v){try{localStorage.setItem(KEY_STORAGE,v)}catch{}},clear(){try{localStorage.removeItem(KEY_STORAGE)}catch{}}};
function host(){try{return new URL(JCHShare.urlDe('x')).host}catch{return 'jch3d.vercel.app'}}
function venueName(v){return (window.JCHVenues&&JCHVenues.names&&JCHVenues.names[v])||VENUES[v]||''}
function niceDate(iso){if(typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(iso))return '';const [y,m,d]=iso.slice(0,10).split('-').map(Number);return d+' '+MONTHS[m-1]+' '+y}
function niceDateTime(iso){const t=new Date(iso);if(isNaN(t))return '';return t.toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'})+', '+t.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})}
function kb(n){return Math.max(1,Math.round(n/1024))+' KB'}
function typingSlug(v){return String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[\s_.]+/g,'-').replace(/[^a-z0-9-]/g,'').replace(/-{2,}/g,'-').replace(/^-+/,'').slice(0,60)}
async function copyText(text,fallbackInput){try{await navigator.clipboard.writeText(text);return true}catch{if(fallbackInput){fallbackInput.value=text;fallbackInput.hidden=false;fallbackInput.select();let ok=false;try{ok=document.execCommand('copy')}catch{}fallbackInput.hidden=true;return ok}return false}}
function openExternal(url){const w=window.open(url,'_blank');if(w){try{w.opener=null}catch{}}else location.href=url}

// Reencuadra la captura a 1200×630 (tipo "cover") y ajusta la calidad JPEG para quedar ≤ 300 KB.
async function toOgJPEG(source){
 if(!source)return null;
 let img,revoke;
 if(source instanceof HTMLCanvasElement)img=source;
 else{const url=source instanceof Blob?URL.createObjectURL(source):String(source);if(source instanceof Blob)revoke=url;img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('No se pudo leer la imagen del montaje'));i.src=url})}
 try{
  const w=img.naturalWidth||img.width,hgt=img.naturalHeight||img.height;if(!w||!hgt)throw Error('La imagen del montaje está vacía');
  const c=document.createElement('canvas');c.width=OG_W;c.height=OG_H;const g=c.getContext('2d');g.fillStyle='#f4f2ed';g.fillRect(0,0,OG_W,OG_H);
  const scale=Math.max(OG_W/w,OG_H/hgt),dw=w*scale,dh=hgt*scale;g.imageSmoothingQuality='high';g.drawImage(img,(OG_W-dw)/2,(OG_H-dh)/2,dw,dh);
  let dataURL='',bytes=Infinity;for(const q of [.88,.82,.76,.7,.62,.54,.46,.38,.3]){dataURL=c.toDataURL('image/jpeg',q);const b64=dataURL.slice(dataURL.indexOf(',')+1);bytes=Math.floor(b64.length*3/4)-(b64.endsWith('==')?2:b64.endsWith('=')?1:0);if(bytes<=OG_MAX)break}
  if(!dataURL.startsWith('data:image/jpeg'))throw Error('Este navegador no pudo crear la imagen JPEG');
  if(bytes>OG_MAX)throw Error('La imagen de vista previa es demasiado pesada');
  return {dataURL,base64:dataURL.slice(dataURL.indexOf(',')+1),bytes};
 }finally{if(revoke)URL.revokeObjectURL(revoke)}
}

// ---------- diálogo ----------
function open(options={}){
 if(!window.JCHShare||!JCHShare.remote)throw Error('Falta JCHShare (src/share.js)');
 if(typeof options.presentation!=='function')throw Error('JCHShareUI.open necesita presentation()');
 ensureCSS();if(current)current.close();
 const id=p=>'jsu'+(++uid)+'-'+p;
 const toast=typeof options.toast==='function'?options.toast:()=>{};
 const remote=JCHShare.remote;
 let snapshot;try{snapshot=JCHShare.validatePresentation(options.presentation())}catch(e){toast(e.message);throw e}
 if(!snapshot.layout)throw Error('Este montaje todavía no tiene distribución para compartir');
 const st={key:storage.get(),mode:'checking',estado:null,image:null,imagePromise:null,imageError:'',overwrite:false,busy:false,result:null,slugTouched:false,links:null};
 st.mode=st.key?'stored':'checking';
 const opener=document.activeElement;
 const venue=venueName(snapshot.venue);

 // Encabezado
 const titleId=id('title');
 const closeBtn=h('button',{type:'button',class:'jsu-x','aria-label':'Cerrar'},'×');
 const head=h('div',{class:'jsu-head'},h('div',{class:'jsu-mono','aria-hidden':'true'},'JCH'),h('div',{class:'jsu-headtext'},h('p',{class:'jsu-kicker'},'Compartir con tu cliente'),h('h2',{id:titleId},snapshot.title),h('p',{class:'jsu-sub'},[venue,niceDate(snapshot.date)].filter(Boolean).join(' · '))),closeBtn);
 const tabCreate=h('button',{type:'button',role:'tab',class:'jsu-tab',id:id('tab-crear'),'aria-selected':'true'},'Crear enlace');
 const tabMine=h('button',{type:'button',role:'tab',class:'jsu-tab',id:id('tab-mis'),'aria-selected':'false',tabindex:'-1'},'Mis enlaces');
 const tabs=h('div',{class:'jsu-tabs',role:'tablist','aria-label':'Secciones'},tabCreate,tabMine);

 // --- Vista previa (tarjeta tipo WhatsApp)
 const img=h('img',{class:'jsu-card-img',alt:'Vista previa del montaje que verá tu cliente',hidden:true});
 const imgState=h('div',{class:'jsu-card-state'},'Tomando la imagen del montaje…');
 const cardTitle=h('strong',{class:'jsu-card-title'},snapshot.title);
 const cardHost=h('small',{class:'jsu-card-host'},host());
 const card=h('div',{class:'jsu-card','aria-label':'Así se verá en WhatsApp'},h('div',{class:'jsu-card-media'},img,imgState),h('div',{class:'jsu-card-body'},cardHost,cardTitle,h('span',{},DESCRIPTION)));
 const retake=h('button',{type:'button',class:'jsu-btn jsu-ghost'},h('span',{'aria-hidden':'true'},'⟳'),' Volver a tomar');
 const imgMeta=h('small',{class:'jsu-meta'},'');
 const preview=h('div',{class:'jsu-col jsu-preview'},h('p',{class:'jsu-label'},'Vista previa en WhatsApp'),card,h('div',{class:'jsu-row'},retake,imgMeta));

 // --- Nombre del enlace
 const slugInput=h('input',{id:id('slug'),class:'jsu-input',type:'text',autocomplete:'off',autocapitalize:'none',autocorrect:'off',spellcheck:'false',inputmode:'url',maxlength:'60','aria-describedby':id('slug-msg')});
 const slugPreview=h('p',{class:'jsu-urlpreview','aria-live':'polite'});
 const slugMsg=h('p',{class:'jsu-help',id:id('slug-msg')});
 const slugBlock=h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:slugInput.id},'Nombre del enlace'),slugInput,slugPreview,slugMsg);

 // --- Clave
 const keyBox=h('div',{class:'jsu-key'});
 const keyInput=h('input',{id:id('key'),class:'jsu-input',type:'password',autocomplete:'current-password',minlength:'6'});
 const key2Input=h('input',{id:id('key2'),class:'jsu-input',type:'password',autocomplete:'new-password',minlength:'6'});
 const remember=h('input',{type:'checkbox',id:id('remember'),checked:true});
 const rememberRow=h('label',{class:'jsu-check',for:remember.id},remember,h('span',{},'Recordar en este dispositivo'));
 function renderKey(){
  keyBox.replaceChildren();
  if(st.mode==='stored'){const forget=h('button',{type:'button',class:'jsu-linkbtn'},'Olvidar clave');forget.onclick=()=>{storage.clear();st.key='';st.mode=st.estado&&!st.estado.clave_configurada?'create':'enter';renderKey();keyInput.focus();toast('Clave olvidada en este dispositivo')};keyBox.append(h('p',{class:'jsu-keyok'},h('span',{class:'jsu-lock','aria-hidden':'true'},'🔒'),h('span',{},'Clave de administrador guardada en este dispositivo.'),forget));return}
  if(st.mode==='checking'){keyBox.append(h('p',{class:'jsu-help'},'Comprobando el servidor de enlaces…'));return}
  if(st.mode==='create'){keyInput.autocomplete='new-password';keyBox.append(h('p',{class:'jsu-keytitle'},'Crea tu clave de administrador (sólo la primera vez)'),h('p',{class:'jsu-help'},'Con ella crearás, actualizarás y borrarás tus enlaces. Mínimo 6 caracteres.'),h('div',{class:'jsu-two'},h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:keyInput.id},'Nueva clave'),keyInput),h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:key2Input.id},'Confirmar clave'),key2Input)),rememberRow);return}
  keyInput.autocomplete='current-password';keyBox.append(h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:keyInput.id},'Clave de administrador'),keyInput),rememberRow);
 }

 // --- Opciones de la vista (JCHShare.settings)
 const s0=JCHShare.settings(snapshot.settings);
 const optLight=h('select',{id:id('light'),class:'jsu-input'},h('option',{value:'studio'},'Estudio'),h('option',{value:'day'},'Luz natural'),h('option',{value:'warm'},'Cálida'),h('option',{value:'party'},'Fiesta (noche)'));
 const optExposure=h('input',{id:id('exposure'),type:'range',min:'35',max:'200',step:'5'}),outExposure=h('output',{});
 const optFill=h('input',{id:id('fill'),type:'range',min:'20',max:'200',step:'5'}),outFill=h('output',{});
 const optBg=h('select',{id:id('background'),class:'jsu-input'},h('option',{value:'ivory'},'Marfil'),h('option',{value:'white'},'Blanco'),h('option',{value:'dark'},'Oscuro'));
 const optQuality=h('select',{id:id('quality'),class:'jsu-input'},h('option',{value:'auto'},'Automática'),h('option',{value:'high'},'Alta · más detalle'),h('option',{value:'low'},'Ligera · más fluidez'));
 const optRoof=h('input',{type:'checkbox',id:id('roof')}),optShadows=h('input',{type:'checkbox',id:id('shadows')});
 optLight.value=s0.light;optExposure.value=s0.exposure;optFill.value=s0.fill;optBg.value=s0.background;optQuality.value=s0.quality;optRoof.checked=s0.roof;optShadows.checked=s0.shadows;
 const syncOutputs=()=>{outExposure.textContent=optExposure.value+' %';outFill.textContent=optFill.value+' %'};syncOutputs();
 function readSettings(){return JCHShare.settings({light:optLight.value,exposure:Number(optExposure.value),fill:Number(optFill.value),background:optBg.value,quality:optQuality.value,roof:optRoof.checked,shadows:optShadows.checked})}
 for(const e of [optLight,optExposure,optFill,optBg,optQuality,optRoof,optShadows])e.addEventListener(e.type==='range'?'input':'change',()=>{syncOutputs();snapshot.settings=readSettings();try{options.onSettings&&options.onSettings({...snapshot.settings})}catch{}});
 const opts=h('details',{class:'jsu-opts'},h('summary',{},'Opciones de la vista'),h('div',{class:'jsu-grid'},
  h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:optLight.id},'Luz'),optLight),
  h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:optBg.id},'Fondo'),optBg),
  h('div',{class:'jsu-field'},h('label',{class:'jsu-label jsu-spread',for:optExposure.id},'Brillo',outExposure),optExposure),
  h('div',{class:'jsu-field'},h('label',{class:'jsu-label jsu-spread',for:optFill.id},'Luz del interior',outFill),optFill),
  h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:optQuality.id},'Calidad'),optQuality),
  h('div',{class:'jsu-field jsu-checks'},h('label',{class:'jsu-check',for:optRoof.id},optRoof,h('span',{},'Mostrar techo')),h('label',{class:'jsu-check',for:optShadows.id},optShadows,h('span',{},'Sombras suaves')))),
  h('p',{class:'jsu-help'},'Es cómo se abrirá la vista; tu cliente puede cambiarla después.'));

 // --- Confirmación de sobrescritura, error y botón principal
 const confirmYes=h('button',{type:'button',class:'jsu-btn jsu-primary'},'Sí, actualizar');
 const confirmNo=h('button',{type:'button',class:'jsu-btn'},'Elegir otro nombre');
 const confirmText=h('p',{});
 const confirmBox=h('div',{class:'jsu-confirm',hidden:true,role:'alertdialog','aria-label':'El enlace ya existe'},confirmText,h('div',{class:'jsu-row'},confirmYes,confirmNo));
 const createError=h('p',{class:'jsu-error',role:'alert'});
 const mainBtn=h('button',{type:'submit',class:'jsu-btn jsu-primary jsu-main'},'Crear enlace');
 const form=h('form',{class:'jsu-form',novalidate:true},preview,h('div',{class:'jsu-col'},slugBlock,keyBox,opts,confirmBox,createError,mainBtn));

 // --- Éxito
 const doneLink=h('a',{class:'jsu-url',target:'_blank',rel:'noopener'});
 const copyState=h('p',{class:'jsu-help jsu-copied',role:'status'});
 const copyFallback=h('input',{class:'jsu-input',hidden:true,readonly:true,'aria-label':'Enlace para copiar'});
 const bCopy=h('button',{type:'button',class:'jsu-btn jsu-primary'},'Copiar');
 const bWA=h('button',{type:'button',class:'jsu-btn jsu-wa'},'Enviar por WhatsApp');
 const bOpen=h('a',{class:'jsu-btn',target:'_blank',rel:'noopener'},'Abrir');
 const bShare=h('button',{type:'button',class:'jsu-btn',hidden:typeof navigator.share!=='function'},'Compartir…');
 const doneTitle=h('h3',{},'¡Enlace listo!');
 const doneText=h('p',{class:'jsu-help'});
 const bAgain=h('button',{type:'button',class:'jsu-linkbtn'},'Crear otro enlace');
 const done=h('div',{class:'jsu-done',hidden:true},h('div',{class:'jsu-ok','aria-hidden':'true'},'✓'),doneTitle,doneText,doneLink,h('div',{class:'jsu-actions'},bCopy,bWA,bOpen,bShare),copyState,copyFallback,bAgain);
 const paneCreate=h('section',{role:'tabpanel',class:'jsu-pane',id:id('pane-crear'),'aria-labelledby':tabCreate.id},form,done);

 // --- Mis enlaces
 const listKeyInput=h('input',{id:id('listkey'),class:'jsu-input',type:'password',autocomplete:'current-password'});
 const listRemember=h('input',{type:'checkbox',id:id('listremember'),checked:true});
 const listKeyBtn=h('button',{type:'submit',class:'jsu-btn jsu-primary'},'Ver mis enlaces');
 const listKeyForm=h('form',{class:'jsu-listkey',hidden:true,novalidate:true},h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:listKeyInput.id},'Clave de administrador'),listKeyInput),h('label',{class:'jsu-check',for:listRemember.id},listRemember,h('span',{},'Recordar en este dispositivo')),listKeyBtn);
 const listInfo=h('p',{class:'jsu-help',role:'status'});
 const refreshBtn=h('button',{type:'button',class:'jsu-btn jsu-ghost'},'Actualizar lista');
 const list=h('ul',{class:'jsu-list'});
 const listError=h('p',{class:'jsu-error',role:'alert'});
 const newKey=h('input',{id:id('newkey'),class:'jsu-input',type:'password',autocomplete:'new-password',minlength:'6'}),newKey2=h('input',{id:id('newkey2'),class:'jsu-input',type:'password',autocomplete:'new-password'});
 const changeBtn=h('button',{type:'submit',class:'jsu-btn'},'Guardar nueva clave');
 const changeMsg=h('p',{class:'jsu-help',role:'status'});
 const changeForm=h('form',{novalidate:true},h('div',{class:'jsu-two'},h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:newKey.id},'Nueva clave'),newKey),h('div',{class:'jsu-field'},h('label',{class:'jsu-label',for:newKey2.id},'Confirmar'),newKey2)),changeBtn,changeMsg);
 const change=h('details',{class:'jsu-opts jsu-change',hidden:true},h('summary',{},'Cambiar clave de administrador'),changeForm);
 const listBody=h('div',{hidden:true},h('div',{class:'jsu-listhead'},listInfo,refreshBtn),list);
 const paneMine=h('section',{role:'tabpanel',class:'jsu-pane',id:id('pane-mis'),'aria-labelledby':tabMine.id,hidden:true},listKeyForm,listBody,listError,change);
 tabCreate.setAttribute('aria-controls',paneCreate.id);tabMine.setAttribute('aria-controls',paneMine.id);

 const dialog=h('dialog',{class:'jsu','aria-labelledby':titleId},head,tabs,paneCreate,paneMine);
 document.body.appendChild(dialog);

 // ---------- lógica ----------
 function setSlug(v,fromUser){slugInput.value=v;if(fromUser)st.slugTouched=true;st.overwrite=false;confirmBox.hidden=true;validateSlug()}
 function validateSlug(final){let v=slugInput.value;if(final){v=v.replace(/-+$/,'');slugInput.value=v}const problem=JCHShare.remote.slugProblem(v.replace(/-+$/,'')||v);slugPreview.replaceChildren(h('span',{class:'jsu-host'},host()+'/'),h('b',{},v||'…'));slugMsg.textContent=problem||'Así se verá el enlace que recibirá tu cliente.';slugMsg.classList.toggle('jsu-bad',!!problem);slugInput.setAttribute('aria-invalid',String(!!problem));return problem}
 slugInput.addEventListener('input',()=>{const pos=slugInput.selectionStart,before=slugInput.value,clean=typingSlug(before);if(clean!==before){slugInput.value=clean;try{const p=Math.max(0,pos-(before.length-clean.length));slugInput.setSelectionRange(p,p)}catch{}}st.slugTouched=true;st.overwrite=false;confirmBox.hidden=true;createError.textContent='';validateSlug()});
 slugInput.addEventListener('blur',()=>validateSlug(true));

 async function takeImage(){
  if(typeof options.capture!=='function'){st.image=null;img.hidden=true;imgState.hidden=false;imgState.textContent='Sin imagen del render: WhatsApp mostrará la portada de JCH 3D.';retake.hidden=true;imgMeta.textContent='';return null}
  retake.disabled=true;imgState.hidden=false;imgState.textContent='Tomando la imagen del montaje…';imgMeta.textContent='';st.imageError='';
  const run=(async()=>{try{const out=await toOgJPEG(await options.capture());st.image=out;if(out){img.src=out.dataURL;img.hidden=false;imgState.hidden=true;imgMeta.textContent='1200 × 630 · '+kb(out.bytes)}else{img.hidden=true;imgState.textContent='Sin imagen: se usará la portada de JCH 3D.'}return out}catch(e){st.image=null;st.imageError=e.message;img.hidden=true;imgState.hidden=false;imgState.textContent='No se pudo tomar la imagen ('+e.message+'). Puedes volver a intentarlo o crear el enlace sin ella.';return null}finally{retake.disabled=false}})();
  st.imagePromise=run;return run;
 }
 retake.onclick=()=>takeImage();

 function setBusy(on,label){st.busy=on;mainBtn.disabled=on;mainBtn.setAttribute('aria-busy',String(on));mainBtn.textContent=on?label:(st.overwrite?'Actualizar enlace':'Crear enlace');confirmYes.disabled=on}
 function readKey(){
  if(st.mode==='stored'&&st.key)return {key:st.key,remember:true};
  const k=keyInput.value;
  if(st.mode==='create'){if(k.length<6)return {error:'La clave debe tener al menos 6 caracteres.',focus:keyInput};if(k!==key2Input.value)return {error:'Las dos claves no coinciden.',focus:key2Input}}
  else if(!k)return {error:'Escribe tu clave de administrador.',focus:keyInput};
  return {key:k,remember:remember.checked};
 }
 function keyRejected(e){if(st.mode==='stored'){storage.clear();st.key='';st.mode='enter';renderKey();createError.textContent='La clave guardada ya no es válida. Escríbela de nuevo.'}else createError.textContent=e.message;keyInput.value='';keyInput.focus()}
 async function save(){
  if(st.busy)return;createError.textContent='';
  const problem=validateSlug(true);if(problem){createError.textContent=problem;slugInput.focus();return}
  const k=readKey();if(k.error){createError.textContent=k.error;k.focus.focus();return}
  setBusy(true,st.image||!st.imagePromise?'Guardando enlace…':'Preparando imagen…');
  try{
   if(st.imagePromise)await st.imagePromise;
   setBusy(true,st.overwrite?'Actualizando enlace…':'Guardando enlace…');
   snapshot.settings=readSettings();
   const slug=slugInput.value;
   const r=await remote.guardar({slug,clave:k.key,titulo:snapshot.title,fecha:snapshot.date,venue:snapshot.venue,presentacion:snapshot,imagen:st.image?st.image.base64:null,sobrescribir:st.overwrite});
   if(k.remember){storage.set(k.key);st.key=k.key}else if(st.mode!=='stored'){st.key=k.key}
   st.mode=k.remember?'stored':'enter';if(st.estado)st.estado.clave_configurada=true;
   showDone(r.slug||slug,!r.creado);
  }catch(e){
   if(e.code==='slug_ocupado'){st.overwrite=false;confirmText.replaceChildren('Ya existe ',h('b',{},host()+'/'+slugInput.value),'. ¿Actualizarlo con este montaje?');confirmBox.hidden=false;confirmYes.focus();return}
   if(e.code==='clave_incorrecta'||e.code==='clave_requerida'){keyRejected(e);return}
   if(e.code==='clave_debil'){createError.textContent=e.message;keyInput.focus();return}
   if(e.code==='slug_invalido'){createError.textContent=e.message;slugInput.focus();return}
   createError.textContent=e.message||'No se pudo crear el enlace.';
  }finally{setBusy(false)}
 }
 form.addEventListener('submit',e=>{e.preventDefault();save()});
 confirmYes.onclick=()=>{st.overwrite=true;confirmBox.hidden=true;save()};
 confirmNo.onclick=()=>{st.overwrite=false;confirmBox.hidden=true;slugInput.focus();slugInput.select()};

 function showDone(slug,updated){
  const url=JCHShare.urlDe(slug);st.result={slug,url};
  doneTitle.textContent=updated?'¡Enlace actualizado!':'¡Enlace listo!';
  doneText.textContent=updated?'Quien abra el enlace verá ya este montaje. La vista previa de WhatsApp puede tardar en renovarse en chats donde ya se compartió.':'Compártelo con tu cliente. Siempre mostrará la versión que acabas de guardar; puedes actualizarla desde Mis enlaces.';
  doneLink.href=url;doneLink.textContent=url.replace(/^https?:\/\//,'');bOpen.href=url;copyState.textContent='';
  form.hidden=true;done.hidden=false;bCopy.focus();st.links=null;
  toast(updated?'Enlace actualizado':'Enlace creado');
 }
 const waText=(title,url)=>title+'\nRecorre en 3D el montaje de tu evento:\n'+url;
 bCopy.onclick=async()=>{const ok=await copyText(st.result.url,copyFallback);copyState.textContent=ok?'Enlace copiado. Pégalo donde quieras.':'No se pudo copiar automáticamente: mantén pulsado el enlace y elige Copiar.';if(ok)toast('Enlace copiado')};
 bWA.onclick=()=>openExternal('https://wa.me/?text='+encodeURIComponent(waText(snapshot.title,st.result.url)));
 bShare.onclick=async()=>{try{await navigator.share({title:snapshot.title,text:'Recorre en 3D el montaje de tu evento',url:st.result.url})}catch(e){if(e&&e.name!=='AbortError')copyState.textContent='No se pudo abrir el menú de compartir.'}};
 bAgain.onclick=()=>{done.hidden=true;form.hidden=false;st.overwrite=false;setBusy(false);renderKey();slugInput.focus();slugInput.select()};

 // --- Mis enlaces
 function listKey(){return st.key||''}
 function needListKey(message){listBody.hidden=true;change.hidden=true;listKeyForm.hidden=false;listError.textContent=message||'';listKeyInput.value='';listKeyInput.focus()}
 async function loadLinks(){
  const k=listKey();if(!k){needListKey();return}
  listKeyForm.hidden=true;listBody.hidden=false;change.hidden=false;listError.textContent='';listInfo.textContent='Cargando tus enlaces…';refreshBtn.disabled=true;list.setAttribute('aria-busy','true');
  try{const r=await remote.listar(k);st.links=r.enlaces;renderLinks()}
  catch(e){if(e.code==='clave_incorrecta'||e.code==='clave_requerida'){storage.clear();st.key='';if(st.mode==='stored')st.mode='enter';needListKey(st.mode==='enter'?'La clave guardada ya no es válida. Escríbela de nuevo.':e.message)}else{listInfo.textContent='';listError.textContent=e.message}}
  finally{refreshBtn.disabled=false;list.removeAttribute('aria-busy')}
 }
 listKeyForm.addEventListener('submit',async e=>{e.preventDefault();const k=listKeyInput.value;if(!k){listError.textContent='Escribe tu clave de administrador.';listKeyInput.focus();return}listKeyBtn.disabled=true;try{const r=await remote.listar(k);st.key=k;if(listRemember.checked){storage.set(k);st.mode='stored';renderKey()}st.links=r.enlaces;listKeyForm.hidden=true;listBody.hidden=false;change.hidden=false;listError.textContent='';renderLinks()}catch(err){listError.textContent=err.message;listKeyInput.focus()}finally{listKeyBtn.disabled=false}});
 refreshBtn.onclick=()=>loadLinks();
 function renderLinks(){
  const rows=st.links||[];list.replaceChildren();
  listInfo.textContent=rows.length?(rows.length===1?'1 enlace':rows.length+' enlaces'):'Todavía no has creado enlaces. Empieza en “Crear enlace”.';
  for(const r of rows){
   const url=JCHShare.urlDe(r.slug);
   const info=[r.venue&&venueName(r.venue),r.fecha&&('Evento: '+niceDate(r.fecha)),r.actualizado_en&&('Actualizado: '+niceDateTime(r.actualizado_en))].filter(Boolean).join(' · ');
   const views=Number(r.vistas)||0;
   const status=h('p',{class:'jsu-help jsu-itemstatus',role:'status'});
   const confirm=h('div',{class:'jsu-confirm',hidden:true});
   const bOpenR=h('a',{class:'jsu-btn jsu-sm',href:url,target:'_blank',rel:'noopener'},'Abrir');
   const bCopyR=h('button',{type:'button',class:'jsu-btn jsu-sm'},'Copiar');
   const bUpd=h('button',{type:'button',class:'jsu-btn jsu-sm'},'Actualizar');
   const bDel=h('button',{type:'button',class:'jsu-btn jsu-sm jsu-danger'},'Borrar');
   const li=h('li',{class:'jsu-item','data-slug':r.slug},
    h('div',{class:'jsu-itemmain'},h('strong',{},r.titulo||r.slug),h('a',{href:url,target:'_blank',rel:'noopener',class:'jsu-itemurl'},url.replace(/^https?:\/\//,'')),h('small',{},info),h('span',{class:'jsu-views'},views===1?'1 vista':views+' vistas')),
    h('div',{class:'jsu-itemactions'},bOpenR,bCopyR,bUpd,bDel),confirm,status);
   bCopyR.onclick=async()=>{const ok=await copyText(url,copyFallback);status.textContent=ok?'Enlace copiado.':'No se pudo copiar; ábrelo y copia la dirección.';if(ok)toast('Enlace copiado')};
   const ask=(text,yesLabel,danger,action)=>{const yes=h('button',{type:'button',class:'jsu-btn jsu-sm '+(danger?'jsu-dangerfill':'jsu-primary')},yesLabel),no=h('button',{type:'button',class:'jsu-btn jsu-sm'},'Cancelar');confirm.replaceChildren(h('p',{},text),h('div',{class:'jsu-row'},yes,no));confirm.hidden=false;yes.focus();no.onclick=()=>{confirm.hidden=true;bDel.focus()};yes.onclick=async()=>{yes.disabled=no.disabled=true;status.textContent='Un momento…';try{await action();}catch(e){if(e.code==='clave_incorrecta'){storage.clear();st.key='';st.mode='enter';renderKey();needListKey('La clave guardada ya no es válida. Escríbela de nuevo.');return}status.textContent=e.message;yes.disabled=no.disabled=false}};};
   bUpd.onclick=()=>ask(h('span',{},'¿Reemplazar ',h('b',{},'/'+r.slug),' con el montaje que tienes abierto (“'+snapshot.title+'”)?'),'Sí, actualizar',false,async()=>{if(st.imagePromise)await st.imagePromise;snapshot.settings=readSettings();await remote.guardar({slug:r.slug,clave:listKey(),titulo:snapshot.title,fecha:snapshot.date,venue:snapshot.venue,presentacion:snapshot,imagen:st.image?st.image.base64:null,sobrescribir:true});toast('Enlace actualizado');await loadLinks();const again=list.querySelector('[data-slug="'+r.slug+'"] .jsu-itemstatus');if(again)again.textContent='Actualizado con el montaje actual.'});
   bDel.onclick=()=>ask(h('span',{},'¿Borrar ',h('b',{},'/'+r.slug),'? El enlace dejará de funcionar para quien lo tenga.'),'Sí, borrar',true,async()=>{await remote.borrar(r.slug,listKey());toast('Enlace borrado');st.links=(st.links||[]).filter(x=>x.slug!==r.slug);renderLinks();refreshBtn.focus()});
   list.append(li);
  }
 }
 changeForm.addEventListener('submit',async e=>{e.preventDefault();changeMsg.textContent='';changeMsg.classList.remove('jsu-bad');if(newKey.value.length<6){changeMsg.textContent='La nueva clave debe tener al menos 6 caracteres.';changeMsg.classList.add('jsu-bad');newKey.focus();return}if(newKey.value!==newKey2.value){changeMsg.textContent='Las dos claves no coinciden.';changeMsg.classList.add('jsu-bad');newKey2.focus();return}changeBtn.disabled=true;try{await remote.cambiarClave(listKey(),newKey.value);const stored=!!storage.get();st.key=newKey.value;if(stored)storage.set(newKey.value);newKey.value=newKey2.value='';changeMsg.textContent='Clave cambiada. Úsala a partir de ahora en todos tus dispositivos.';toast('Clave cambiada')}catch(err){changeMsg.textContent=err.message;changeMsg.classList.add('jsu-bad')}finally{changeBtn.disabled=false}});

 // --- pestañas
 function selectTab(which){const mine=which==='mis';tabCreate.setAttribute('aria-selected',String(!mine));tabMine.setAttribute('aria-selected',String(mine));tabCreate.tabIndex=mine?-1:0;tabMine.tabIndex=mine?0:-1;paneCreate.hidden=mine;paneMine.hidden=!mine;if(mine&&!st.links)loadLinks();else if(mine)renderLinks()}
 tabCreate.onclick=()=>selectTab('crear');tabMine.onclick=()=>selectTab('mis');
 tabs.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const next=document.activeElement===tabCreate?tabMine:tabCreate;next.focus();next.click()}});

 // --- abrir / cerrar
 let resolveClosed;const closed=new Promise(r=>resolveClosed=r);
 function close(){if(dialog.open)dialog.close();}
 dialog.addEventListener('close',()=>{dialog.remove();if(current&&current.dialog===dialog)current=null;try{opener&&opener.focus&&opener.focus({preventScroll:true})}catch{}resolveClosed(st.result?st.result.slug:null)});
 // Cerrar tocando fuera sólo si el toque empezó fuera (evita el clic fantasma táctil que abrió el diálogo).
 const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};let downOutside=false;
 dialog.addEventListener('pointerdown',e=>{downOutside=outside(e)});dialog.addEventListener('click',e=>{if(downOutside&&outside(e))close();downOutside=false});
 closeBtn.onclick=close;
 renderKey();
 setSlug(JCHShare.slugify(snapshot.title)||'');
 dialog.showModal();
 if(!slugInput.value)slugInput.focus();else{slugInput.focus();try{slugInput.setSelectionRange(slugInput.value.length,slugInput.value.length)}catch{}}
 takeImage();
 remote.estado().then(r=>{st.estado=r;if(st.mode==='checking'){st.mode=r.clave_configurada?'enter':'create';renderKey()}else if(st.mode==='stored'&&!r.clave_configurada){storage.clear();st.key='';st.mode='create';renderKey()}}).catch(e=>{if(st.mode==='checking'){st.mode='enter';renderKey()}createError.textContent='No pudimos comprobar el servidor de enlaces: '+e.message});
 current={dialog,close,closed};
 return current;
}
window.JCHShareUI={open,toOgJPEG,storageKey:KEY_STORAGE};
})();
