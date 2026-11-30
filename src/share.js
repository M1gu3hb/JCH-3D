(()=>{'use strict';
const MAX_BYTES=180000,MAX_TOKEN=32000;
const SETTINGS={light:'studio',exposure:100,fill:100,background:'ivory',quality:'auto',roof:false,shadows:true};
// Ambientes de luz de la vista del cliente [clave, nombre]. Los enlaces guardados conservan el suyo; sin valor se usa Estudio.
const LIGHTS=[['gala','Gala dorada'],['noche','Noche azul'],['rosa','Rosa'],['esmeralda','Esmeralda'],['atardecer','Atardecer'],['velas','Velas'],['neon','Neón'],['party','Fiesta'],['studio','Estudio'],['day','Luz natural'],['warm','Cálida']];
// Ambiente por defecto de las presentaciones nuevas: Espejos se ve mejor con Gala dorada; Encanto conserva Estudio.
const lightDefault=venue=>venue==='espejos'?'gala':'studio',defaultsFor=venue=>({...SETTINGS,light:lightDefault(venue)});
function settings(value={}){return {light:LIGHTS.some(l=>l[0]===value.light)?value.light:'studio',exposure:clamp(value.exposure,35,200,100),fill:clamp(value.fill,20,200,100),background:['ivory','white','dark'].includes(value.background)?value.background:'ivory',quality:['auto','high','low'].includes(value.quality)?value.quality:'auto',roof:!!value.roof,shadows:value.shadows!==false}}
function clamp(v,min,max,fallback){return typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback}
function validatePresentation(value){if(!value||value.version!==1||!['encanto','espejos'].includes(value.venue))throw Error('Esta presentación no es compatible con JCH 3D');const p={version:1,venue:value.venue,title:typeof value.title==='string'&&value.title.trim()?value.title.slice(0,100):(window.JCHVenues?.names?.[value.venue]||'Salón Encanto'),date:typeof value.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)?value.date:'',settings:settings(value.settings)};if(value.layout){if(!window.JCHModel)throw Error('No se pudo iniciar el motor del salón');if(value.layout.venue&&value.layout.venue!==value.venue)throw Error('El salón y la distribución no coinciden');p.layout=JCHModel.validate({...value.layout,venue:value.venue})}return p}
function b64(bytes){let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(out)}
function unb64(str){if(!/^[A-Za-z0-9_-]+$/.test(str))throw Error('El enlace está incompleto o fue modificado');const raw=atob(str.replaceAll('-','+').replaceAll('_','/')),a=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);return a}
async function encode(value){const p=validatePresentation(value);if(!p.layout)throw Error('La presentación necesita una distribución');let bytes=new TextEncoder().encode(JSON.stringify(p));if(bytes.length>MAX_BYTES)throw Error('La distribución supera el tamaño admitido');let prefix='u.';if(typeof CompressionStream!=='undefined'){bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());prefix='d.'}const token=prefix+b64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');if(token.length>MAX_TOKEN)throw Error('Esta distribución es demasiado grande para un enlace. Descarga el visor HTML.');return token}
async function decode(token){if(typeof token!=='string'||token.length>MAX_TOKEN||!/^([du])\./.test(token))throw Error('El enlace de presentación no es válido');let bytes=unb64(token.slice(2));if(token[0]==='d'){if(typeof DecompressionStream==='undefined')throw Error('Actualiza tu navegador para abrir este enlace, o usa el visor HTML');const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),chunks=[];let length=0;try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_BYTES){await reader.cancel();throw Error('La presentación supera el tamaño admitido')}chunks.push(value)}}finally{reader.releaseLock()}bytes=new Uint8Array(length);let pos=0;for(const part of chunks){bytes.set(part,pos);pos+=part.length}}if(bytes.length>MAX_BYTES)throw Error('La presentación supera el tamaño admitido');const p=validatePresentation(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));if(!p.layout)throw Error('Falta la distribución en el enlace');return p}
async function link(value){return new URL('/presentacion/',location.origin).href+'#jch='+await encode(value)}
let templatePromise;
async function template(){if(!templatePromise)templatePromise=fetch('/assets/viewer.template.html').then(r=>{if(!r.ok)throw Error('No se pudo preparar el visor offline');return r.text()}).catch(e=>{templatePromise=null;throw e});return templatePromise}
function safeJSON(value){return JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')}
async function html(bytes,value){const p=validatePresentation(value);delete p.layout;const base=await template();return base.replace('__JCH_MODEL_DATA__',b64(bytes)).replace('__JCH_PRESENTATION_DATA__',safeJSON(p))}
function save(data,name,type){const blob=data instanceof Blob?data:new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function filename(title){return (title||'Salon_Encanto').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,70)||'Salon_Encanto'}
async function downloadViewer(bytes,p){save(await html(bytes,p),filename(p.title)+'_Visor_3D_Offline.html','text/html;charset=utf-8')}
// ---- Enlaces cortos (jch3d.vercel.app/<nombre>) ----
// Punto único de configuración del backend en el navegador. window.JCH_RPC_URL lo sobrescribe (pruebas/local).
const RPC_URL='https://vuzyhbiwnnngeohysxcw.supabase.co/rest/v1/rpc/jch3d_rpc';
const RPC_PUBLIC_KEY='sb_publishable_26WQI_ceor1wl2Nk43BR1A_NH1zJYDK'; // llave publicable: pública por diseño
const SITE_URL='https://jch3d.vercel.app';
const RESERVED=['presentacion','assets','api','sw','index','editor','favicon','robots','admin','login','static','public','media','img','js','css','sitemap']; // igual que c_reservados del SQL, api/_config.js y vercel.json
const SLUG_RE=/^[a-z0-9][a-z0-9-]{1,59}$/;
const MAX_IMAGE_BYTES=300*1024; // WhatsApp descarta imágenes de tarjeta de más de ~300 KB
const MESSAGES={clave_requerida:'Escribe tu clave de administrador.',clave_incorrecta:'La clave no es correcta.',bloqueado:'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.',slug_invalido:'Ese nombre de enlace no es válido.',presentacion_invalida:'El montaje no tiene un formato válido.',slug_ocupado:'Ya existe un enlace con ese nombre.',no_encontrado:'No encontramos ese enlace.',muy_grande:'El montaje o la imagen son demasiado grandes.',clave_debil:'La clave debe tener al menos 6 caracteres.',red:'No hay conexión con el servidor de enlaces. Revisa tu internet e inténtalo de nuevo.',servidor:'El servidor de enlaces no respondió bien. Inténtalo de nuevo en un momento.'};
function remoteError(code,message){const e=Error(message||MESSAGES[code]||'No se pudo completar la operación.');e.code=code||'error';return e}
async function rpc(op,args={}){
 const url=window.JCH_RPC_URL||RPC_URL,controller=typeof AbortController!=='undefined'?new AbortController():null,timer=controller&&setTimeout(()=>controller.abort(),25000);let response,data;
 try{response=await fetch(url,{method:'POST',headers:{apikey:RPC_PUBLIC_KEY,Authorization:'Bearer '+RPC_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_op:op,p_args:args}),signal:controller?.signal,cache:'no-store'})}catch{throw remoteError('red')}finally{if(timer)clearTimeout(timer)}
 try{data=await response.json()}catch{data=null}
 if(data&&data.ok===false)throw remoteError(data.error,data.mensaje);
 if(!response.ok)throw remoteError('servidor',MESSAGES.servidor+' (HTTP '+response.status+')');
 if(!data||data.ok!==true)throw remoteError('servidor');
 return data;
}
function slugify(text){let s=String(text||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');if(s.length===1)s+='-evento';if(RESERVED.includes(s))s+='-evento';return s}
function slugProblem(slug){if(!slug)return 'Escribe un nombre para el enlace.';if(slug.length<2)return 'Usa al menos 2 caracteres.';if(slug.length>60)return 'Usa como máximo 60 caracteres.';if(!/^[a-z0-9-]+$/.test(slug))return 'Usa sólo minúsculas, números y guiones (sin espacios ni acentos).';if(!/^[a-z0-9]/.test(slug))return 'Debe empezar con una letra o un número.';if(RESERVED.includes(slug))return 'Ese nombre está reservado. Elige otro.';return SLUG_RE.test(slug)?'':'Ese nombre de enlace no es válido.'}
function siteOrigin(){if(window.JCH_SITE_URL)return String(window.JCH_SITE_URL).replace(/\/+$/,'');try{if(/^https?:$/.test(location.protocol)&&/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))return location.origin}catch{}return SITE_URL}
function urlDe(slug){return siteOrigin()+'/'+encodeURIComponent(slug)}
function checkSlug(slug){const problem=slugProblem(slug);if(problem)throw remoteError('slug_invalido',problem)}
function base64Image(img){if(img==null||img==='')return null;if(typeof img!=='string')throw Error('La imagen debe ir en base64');const i=img.indexOf('base64,'),b=i>=0?img.slice(i+7):img;if(!/^\/9j\/[A-Za-z0-9+\/]*={0,2}$/.test(b))throw remoteError('muy_grande','La imagen de vista previa debe ser un JPEG válido.');return b}
const remote={
 estado:()=>rpc('estado',{}),
 async guardar({slug,clave,titulo,fecha,venue,presentacion,imagen=null,sobrescribir=false}={}){checkSlug(slug);if(!clave)throw remoteError('clave_requerida');const p=validatePresentation(presentacion);if(!p.layout)throw Error('La presentación necesita una distribución');if(new TextEncoder().encode(JSON.stringify(p)).length>MAX_BYTES)throw remoteError('muy_grande','El montaje supera el tamaño admitido para un enlace.');const image=base64Image(imagen);if(image&&image.length*3/4>MAX_IMAGE_BYTES)throw remoteError('muy_grande','La imagen de vista previa supera 400 KB.');return rpc('guardar',{slug,clave,titulo:String(titulo??p.title).slice(0,100),fecha:fecha??p.date??'',venue:venue||p.venue,presentacion:p,imagen:image,sobrescribir:!!sobrescribir})},
 async obtener(slug){checkSlug(slug);return rpc('obtener',{slug})},
 async imagen(slug){checkSlug(slug);return rpc('imagen',{slug})},
 async listar(clave){if(!clave)throw remoteError('clave_requerida');const r=await rpc('listar',{clave});r.enlaces=Array.isArray(r.enlaces)?r.enlaces:[];return r},
 async borrar(slug,clave){checkSlug(slug);if(!clave)throw remoteError('clave_requerida');return rpc('borrar',{slug,clave})},
 // cambiarClave(clave, nueva) o cambiarClave({clave, nueva})
 async cambiarClave(clave,nueva){if(clave&&typeof clave==='object')({clave,nueva}=clave);if(!clave)throw remoteError('clave_requerida');if(typeof nueva!=='string'||nueva.length<6)throw remoteError('clave_debil');return rpc('cambiar_clave',{clave,nueva})},
 slugify,slugProblem,urlDe,rpc,reserved:RESERVED.slice(),get endpoint(){return window.JCH_RPC_URL||RPC_URL}
};
// Carga diferida del diálogo: al editor le basta con llamar JCHShare.openShareUI({...}).
let uiPromise;
function loadShareUI(){if(window.JCHShareUI)return Promise.resolve(window.JCHShareUI);if(!uiPromise)uiPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/assets/share-ui.js';s.onload=()=>window.JCHShareUI?resolve(window.JCHShareUI):reject(Error('No se pudo abrir el diálogo de compartir'));s.onerror=()=>{uiPromise=null;s.remove();reject(Error('No se pudo cargar el diálogo de compartir. Revisa tu conexión.'))};document.head.appendChild(s)});return uiPromise}
async function openShareUI(options){return (await loadShareUI()).open(options)}
window.JCHShare={encode,decode,link,html,downloadViewer,validatePresentation,settings,defaults:SETTINGS,defaultsFor,lightDefault,lights:LIGHTS,save,filename,safeJSON,remote,slugify,urlDe,openShareUI,loadShareUI};
})();
