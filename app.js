'use strict';
const APP_VERSION='1.5.2';
const $=id=>document.getElementById(id), main=$('main'), status=$('status');let db,items=[],selected=new Set(),size=19;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(s){status.textContent=localStorage.getItem('language')==='en'?s.replace('Zaimportowano:','Imported:').replace('Błąd importu:','Import error:').replace('Importowanie artykułu…','Importing article…').replace('Zapisano offline.','Saved offline.').replace('Przywrócono domyślny rozmiar tekstu.','Default text size restored.'):s}function tx(mode,fn){return new Promise((ok,no)=>{const t=db.transaction('articles',mode),r=fn(t.objectStore('articles'));t.oncomplete=()=>ok(r?.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})}async function refresh(){items=await tx('readonly',s=>s.getAll());items.sort((a,b)=>(b.added||b.saved)-(a.added||a.saved))}
function imageOK(value){
 const m=/^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value||'');
 if(!m||m[2].length%4!==0||m[2].length<16)return false;
 try{const h=atob(m[2].slice(0,24));switch(m[1]){
 case 'png':return h.startsWith('\x89PNG\r\n\x1a\n');
 case 'jpeg':return h.startsWith('\xff\xd8\xff');
 case 'gif':return h.startsWith('GIF87a')||h.startsWith('GIF89a');
 case 'webp':return h.startsWith('RIFF')&&h.slice(8,12)==='WEBP';
 }}catch{}return false;
}
function safeHTTPURL(value,base){
 try{const raw=String(value||'').trim();if(!raw)return '';const u=new URL(raw,base||undefined);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
// Template contents have an inert owner document: raw article markup is never attached to the live page.
function parseArticleHTML(html){
 const t=document.createElement('template');t.innerHTML=String(html||'');
 const doc=t.content.ownerDocument,body=doc.createElement('div');body.append(t.content);
 return {body,createElement:n=>doc.createElement(n),querySelectorAll:q=>body.querySelectorAll(q)};
}
function setTheme(choice){
 if(!['system','dark','sepia','light'].includes(choice))choice='light';
 const theme=choice==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):choice;
 document.documentElement.dataset.theme=theme;localStorage.setItem('theme',choice);
 if($('appearance'))$('appearance').value=choice;
 document.querySelectorAll('[data-theme-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeChoice===theme)));document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#18232e':'#c9c7b5'}
function applyTypography(){
 const root=document.documentElement;
 const font=localStorage.getItem('typeface'),line=localStorage.getItem('leading');
 root.dataset.face=['sans','book'].includes(font)?font:'classic';
 root.dataset.leading=['1.45','1.95'].includes(line)?line:'1.7';
}
applyTypography();
setTheme(localStorage.getItem('theme'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(localStorage.getItem('theme')==='system')setTheme('system')});
function updateReaderSize(){const value=$('font-value');if(value)value.textContent=size;const slider=$('settings-size');if(slider)slider.value=size;const label=$('settings-value');if(label)label.textContent=size+' px';const r=$('reader');if(r)r.style.fontSize=size+'px';const minus=$('font-minus'),plus=$('font-plus');if(minus)minus.disabled=size<=14;if(plus)plus.disabled=size>=30;}
function changeReaderSize(delta){size=Math.max(14,Math.min(30,size+delta));localStorage.setItem('size',String(size));updateReaderSize()}
function formatDate(value){const d=value instanceof Date?value:new Date(value);return Number.isFinite(d.getTime())?[String(d.getDate()).padStart(2,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getFullYear()).padStart(4,'0')].join('-'):''}
function formatPublished(value){const raw=String(value||'').trim();if(!raw)return '';const iso=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T|\s|$)/);if(iso){const [,y,m,d]=iso,date=new Date(`${y}-${m}-${d}T12:00:00Z`);return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===`${y}-${m}-${d}`?`${d}-${m}-${y}`:''}return formatDate(raw)}
function sourceLink(value,source='',q=''){const name=String(source||'').trim();try{const safe=safeHTTPURL(value);if(!safe)return name?esc(name):'';const u=new URL(safe);const domain=u.hostname;const label=name&&name.toLowerCase()!==domain.toLowerCase()&&name.toLowerCase()!==domain.replace(/^www\./,'').toLowerCase()?`${name} · ${domain}`:domain;return `<a class="source-link" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${highlightSearch(label,q)} · ${language==='en'?'Open original':'Otwórz oryginał'} ↗</a>`}catch{return name?esc(name):''}}

function backToLibrary(){show('library');window.scrollTo(0,0)}
let currentView=null, trail=[];function navigate(view){flushReading();if(currentView&&currentView!==view)trail.push({view:currentView,y:window.scrollY});if(trail.length>100)trail.shift();currentView=view;document.body.classList.toggle('reading',view.startsWith('read:'));document.querySelectorAll('.floating-nav button').forEach(b=>{if(b.dataset.dest===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('nav-back').disabled=!trail.length;window.scrollTo(0,0)}function goBack(){flushReading();const prev=trail.pop();if(!prev)return;currentView=null;if(prev.view.startsWith('read:')&&items.some(a=>a.id===prev.view.slice(5)))read(prev.view.slice(5));else show(prev.view.startsWith('read:')?'library':prev.view);if(!prev.view.startsWith('read:'))requestAnimationFrame(()=>window.scrollTo(0,prev.y))}function resetReading(){localStorage.removeItem('typeface');localStorage.removeItem('leading');applyTypography();setTheme('light');size=19;localStorage.setItem('size','19');updateReaderSize();renderSettings();msg(uiText('Przywrócono ustawienia czytania.','Reading settings restored.'))}function settingsSize(v){size=+v;localStorage.setItem('size',String(size));updateReaderSize()}
function cleanHTML(html, imageMode="embedded", base=""){const d=parseArticleHTML(html);d.querySelectorAll('video,audio,source,track,button,input,select,textarea,[role="dialog"],[role="alertdialog"],[aria-hidden="true"], [hidden],.video-js,[class*="vjs-"],[class*="veedmo" i],[id*="veedmo" i],.advertisement,.advert,.ad-container,.ad-slot,.adsbygoogle,nav,aside,footer,script,style,iframe,[role=advertisement],[class*=player i],[class*=related i],[class*=recommend i],[class*="reklama" i]').forEach(n=>n.remove());
for(const n of [...d.body.querySelectorAll('div,span,p,section,blockquote')].reverse()){const t=n.textContent.trim();if(/^(reklama|advertisement|advertising|materiał reklamowy)$/i.test(t)||(/Video Player is loading|Beginning of dialog window|TextColorWhiteBlackRedGreen|To watch this video please disable your adblock/i.test(t)&&!n.querySelector('h2,h3,h4,article')&&(n.children.length===0||/^(Video Player is loading|Beginning of dialog window|TextColorWhiteBlackRedGreen|To watch this video)/i.test(t))))n.remove()}
const allowed=new Set('TABLE THEAD TBODY TFOOT TR TH TD CAPTION H1 P H2 H3 H4 H5 H6 BLOCKQUOTE UL OL LI STRONG B EM I BR FIGURE FIGCAPTION IMG A PRE CODE HR DIV SPAN'.split(' '));function walk(n){if(n.nodeType===3)return esc(n.nodeValue);if(n.nodeType!==1)return '';if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','FORM','TEMPLATE','TITLE','META','LINK','BASE','NOSCRIPT','EMBED'].includes(n.tagName))return '';let inner=[...n.childNodes].map(walk).join('');if(!allowed.has(n.tagName))return inner;let t=n.tagName.toLowerCase();if(t==='img'){const src=n.getAttribute('src')||n.getAttribute('data-src')||'';const alt=esc(n.getAttribute('alt')||'');if(imageOK(src))return `<img src="${src}" alt="${alt}"/>`;if(imageMode==='embedded')return '';try{const u=new URL(src,base||undefined);if(!src||!['https:','http:'].includes(u.protocol)||u.username||u.password)return '';const safe=esc(u.href);if(imageMode==='store')return `<img src="${safe}" alt="${alt}"/>`;return `<span class="remote-image"><a href="${safe}" target="_blank" rel="noopener noreferrer" data-remote-image="${safe}">${language==='en'?'Load image online':'Wczytaj zdjęcie online'}</a>${alt?`<small>${alt}</small>`:''}</span>`}catch{return ''}}if(t==='br'||t==='hr')return `<${t}/>`;let href=t==='a'?safeHTTPURL(n.getAttribute('href'),base):'';return `<${t}${href?` href="${esc(href)}" rel="noopener noreferrer"${imageMode==='reader'?' target="_blank"':''}`:''}>${inner}</${t}>`}return [...d.body.childNodes].map(walk).join('')}
// Import cleanup: only known page furniture and standalone interface labels.
const noiseLabels=/^(?:reklama|advertisement|advertising|materiał reklamowy|treść reklamowa|czytaj także|czytaj również|zobacz także|zobacz również|polecamy również|read also|related articles|recommended articles|article continues below|ciąg dalszy (?:artykułu|tekstu) (?:pod|po) reklamie|tekst (?:czytaj )?dalej pod reklamą|wideo niedostępne|video unavailable|video player is loading\.?|beginning of dialog window\.?|end of dialog window\.?|odtwórz film|play video|skip ad|pomiń reklamę|this is a modal window\.?|this is a modal window\. this modal can be closed by pressing the escape key\.?)[.!…:]*$/i;
function cleanImportLabel(text){return String(text||'').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ').trim()}
function cleanPlainText(value){return String(value||'').split(/\r?\n/).filter(line=>!noiseLabels.test(cleanImportLabel(line))).join('\n').replace(/\n{3,}/g,'\n\n').trim()}
function stripImportNoise(doc){
 const selectors=['[role="navigation"]','[role="complementary"]','[role="advertisement"]','[data-ad-slot]','[data-ad-client]','.ad-banner','.ad-wrapper','.ad-placeholder','.advertising','.advertisement-container','.cookie-banner','.cookie-consent','.cookie-notice','#cookie-banner','#cookie-notice','#onetrust-banner-sdk','#onetrust-consent-sdk','.share-buttons','.social-share','.share-tools','.newsletter-signup','.newsletter-form','.related-articles','.related-posts','.recommended-articles','.recommendations','.video-player','.video-controls','.video-overlay','.audio-player','.player-controls','.jwplayer','.vjs-control-bar','.outbrain','.taboola','[aria-label="Advertisement" i]','[aria-label="Reklama" i]'];
 doc.body.querySelectorAll(selectors.join(',')).forEach(n=>n.remove());
 // Remove labels only if their full contents are a known interface phrase.
 // Never remove a paragraph merely because it contains words such as "reklama".
 for(const n of [...doc.body.querySelectorAll('p,span,div,section,h2,h3,h4,small')].reverse()){
  if(!n.querySelector('img,figure,table')&&noiseLabels.test(cleanImportLabel(n.textContent)))n.remove();
 }
}
function safeImageURL(value,base){
 const s=String(value||'').trim();if(!s)return '';
 if(imageOK(s))return s;
 try{const u=new URL(s,base||undefined);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function imageFromSrcset(value,base){
 // Do not split embedded data URLs on their comma; such images are handled by src.
 if(!value||/data:/i.test(value))return '';
 const list=String(value).split(',').map(part=>{
  const m=part.trim().match(/^(\S+)(?:\s+(\d+(?:\.\d+)?)(w|x))?$/);
  if(!m)return null;const url=safeImageURL(m[1],base);if(!url)return null;
  const n=Number(m[2]||1),unit=m[3]||'x';if(!Number.isFinite(n)||n<=0)return null;
  return {url,n,unit};
 }).filter(Boolean);
 if(!list.length)return '';
 const unit=list.some(a=>a.unit==='w')?'w':'x',target=unit==='w'?900:2;
 const sorted=list.filter(a=>a.unit===unit).sort((a,b)=>a.n-b.n);
 return (sorted.find(a=>a.n>=target)||sorted[sorted.length-1]).url;
}
function importImageSource(img,base){
 const src=safeImageURL(img.getAttribute('src'),base);
 const lazy=['data-src','data-lazy-src','data-original','data-original-src','data-url','data-image-src'].map(k=>safeImageURL(img.getAttribute(k),base)).find(Boolean);
 if(src.startsWith('data:')&&src.length>512)return src;
 const picks=[img.getAttribute('data-srcset'),img.getAttribute('srcset')];
 const picture=img.closest('picture');
 if(picture){
  for(const source of picture.querySelectorAll('source')){
   const type=source.getAttribute('type')||'';
   if(!type||/^image\/(?:png|jpeg|gif|webp)$/i.test(type))picks.push(source.getAttribute('data-srcset'),source.getAttribute('srcset'));
  }
 }
 const responsive=picks.map(v=>imageFromSrcset(v,base)).find(Boolean);
 return responsive||lazy||src;
}
function applyImportImages(doc,base){
 for(const img of [...doc.body.querySelectorAll('img')]){
  const w=parseFloat(img.getAttribute('width')),h=parseFloat(img.getAttribute('height'));
  // An explicit tiny tracking pixel is not an article photo.
  if((w>0&&w<=2&&h>0&&h<=2)||/^(?:tracking pixel|tracking beacon|spacer)$/i.test(cleanImportLabel(img.getAttribute('alt')))){img.remove();continue}
  const src=importImageSource(img,base);
  if(src)img.setAttribute('src',src);else img.remove();
 }
}
function preserveInlineFormatting(doc){
 // Safari/article HTML may use CSS spans rather than semantic bold/italic.
 for(const n of [...doc.body.querySelectorAll('span[style],p[style],b[style],em[style],strong[style],i[style],div[style],li[style]')]){
  const style=n.getAttribute('style')||'';
  const strong=/(?:^|;)\s*font-weight\s*:\s*(?:bold|bolder|[6-9]00)\s*(?:!important\s*)?(?:;|$)/i.test(style);
  const italic=/(?:^|;)\s*font-style\s*:\s*(?:italic|oblique)\s*(?:!important\s*)?(?:;|$)/i.test(style);
  if(!strong&&!italic)continue;
  const outer=doc.createElement(strong?'strong':'em'),inner=strong&&italic?doc.createElement('em'):outer;
  if(inner!==outer)outer.append(inner);
  while(n.firstChild)inner.append(n.firstChild);
  if(n.tagName==='SPAN')n.replaceWith(outer);else n.append(outer);
 }
}
function prepareImportHTML(html,base){
 const doc=parseArticleHTML(html);
 stripImportNoise(doc);applyImportImages(doc,base);preserveInlineFormatting(doc);
 return cleanHTML(doc.body.innerHTML,'store',base);
}
function readableText(html){
 const doc=parseArticleHTML(html);
 const block=new Set('P DIV SECTION H1 H2 H3 H4 H5 H6 BLOCKQUOTE LI UL OL FIGURE FIGCAPTION PRE TABLE TR TD TH CAPTION HR'.split(' '));
 function visit(n){
  if(n.nodeType===3)return n.nodeValue||'';
  if(n.nodeType!==1)return '';
  if(n.tagName==='BR')return '\n';
  const inner=[...n.childNodes].map(visit).join('');
  return block.has(n.tagName)?'\n'+inner+'\n':inner;
 }
 return cleanPlainText([...doc.body.childNodes].map(visit).join('').split('\n').map(s=>s.replace(/[\t\f\v ]+/g,' ').trim()).join('\n'));
}
function articleTimestamp(value){const n=typeof value==='number'?value:typeof value==='string'&&value.trim()?(Number(value)||Date.parse(value)):NaN;return Number.isFinite(n)&&n>=0&&n<=8640000000000000?n:Date.now()}
function normalize(a){
 if(!a||typeof a!=='object')throw Error(uiText('Brak treści artykułu','Missing article content'));
 const url=safeHTTPURL(a.url);
 let html=typeof a.html==='string'&&a.html.trim()?prepareImportHTML(a.html,url):'';
 const extracted=readableText(html);
 const text=extracted||cleanPlainText(typeof a.text==='string'?a.text:'');
 if(!text.trim())throw Error(uiText('Brak treści artykułu','Missing article content'));
 // If the supplied HTML only contains empty wrappers/images, keep the readable text too.
 if(!extracted&&html)html+='<p>'+esc(text).replace(/\n/g,'<br/>')+'</p>';
 const date=a.published||a.datePublished||a.date||'';
 return {id:crypto.randomUUID(),title:String(a.title||uiText('Bez tytułu','Untitled')),text,html,author:String(a.author||''),source:String(a.source||a.siteName||''),url,category:String(a.category||''),published:typeof date==='string'?date:'',saved:articleTimestamp(a.saved),added:articleTimestamp(a.added),reading:a.reading&&typeof a.reading==='object'?{position:Math.max(0,Math.min(1,Number(a.reading.position)||0)),progress:Math.max(0,Math.min(100,Number(a.reading.progress)||0))}:undefined,archived:a.archived===true}
}
function canonicalURL(value){
 try{const u=new URL(String(value||'').trim());if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';
  u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|srsltid|mkt_tok|_ga|_gl|yclid|gbraid|wbraid|vero_id|ref_src|ref_url)$/i.test(k))u.searchParams.delete(k);
  u.searchParams.sort();return u.href;
 }catch{return ''}
}
function duplicateText(value){return cleanPlainText(value).normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ').trim().toLowerCase()}
function articleKeys(a){
 const url=canonicalURL(a.url),body=duplicateText(a.text),title=duplicateText(a.title);
 // Short texts alone are not reliable identifiers; retain title as a second check.
 return [...(url?['url:'+url]:[]),...(body.length>=160?['text:'+body]:body?['short:'+title+'\u0000'+body]:[])];
}
function storeNewArticles(arr){return new Promise((resolve,reject)=>{const t=db.transaction('articles','readwrite'),st=t.objectStore('articles'),r=st.getAll();let added=0,duplicates=0;r.onsuccess=()=>{const seen=new Set(r.result.flatMap(articleKeys));for(const a of arr){const keys=articleKeys(a);if(keys.some(k=>seen.has(k))){duplicates++;continue;}st.add(a);keys.forEach(k=>seen.add(k));added++;}};t.oncomplete=()=>resolve({added,duplicates});t.onabort=()=>reject(t.error||Error('Import aborted'));t.onerror=()=>reject(t.error||Error('Import failed'));})}
function importSummary(added,duplicates,errors=0){return language==='en'?`Imported: ${added} · Duplicates skipped: ${duplicates} · Errors: ${errors}`:`Zaimportowano: ${added} · Pominięte duplikaty: ${duplicates} · Błędy: ${errors}`}
async function save(a){if(backupBusy){msg(uiText('Poczekaj na zakończenie operacji kopii.','Wait for the backup operation to finish.'));return}const result=await storeNewArticles([normalize(a)]);await refresh();show('library');msg(importSummary(result.added,result.duplicates));}
function show(tab){navigate(tab);document.querySelectorAll('nav button').forEach(b=>{if(b.dataset.action==='show-'+tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});msg('');if(tab==='home'){renderHome();return;}if(tab==='archive'){main.innerHTML='<h2>Archiwum wydań</h2><div id="editions"></div><h2>Zarchiwizowane artykuły</h2><div id="article-search"></div>';mountArticleSearch(true);loadEditions();return;}if(tab==='library'){main.innerHTML='<div class="library-heading"><h2>Biblioteka</h2><button data-action="show-archive"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12h14V8M9 12h6"/></svg>Archiwum</button></div><div id="article-search"></div>';mountArticleSearch(false);return;}if(tab==='add'){renderAdd()}if(tab==='paper'){renderPaper()}if(tab==='settings'){renderSettings()}}
function searchNorm(value){return String(value??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l');}
function searchFields(a,scope){return scope==='title'?[a.title]:[a.title,a.text,a.author,a.category,a.url,a.source];}
function searchMatches(a,q,scope){const terms=searchNorm(q).trim().split(/\s+/).filter(Boolean);const fields=searchFields(a,scope).map(searchNorm);return terms.every(t=>fields.some(f=>f.includes(t)));}
function highlightSearch(value,q){const raw=String(value??'');const terms=searchNorm(q).trim().split(/\s+/).filter(Boolean);if(!terms.length)return esc(raw);let normalized='',map=[];for(let i=0;i<raw.length;){const ch=String.fromCodePoint(raw.codePointAt(i));const n=searchNorm(ch);for(let j=0;j<n.length;j++)map.push([i,i+ch.length]);normalized+=n;i+=ch.length;}const ranges=[];for(const term of terms){let i=0;while((i=normalized.indexOf(term,i))!==-1){ranges.push([map[i][0],map[i+term.length-1][1]]);i+=term.length;}}ranges.sort((a,b)=>a[0]-b[0]);const merged=[];for(const r of ranges){const last=merged[merged.length-1];if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push(r);}let out='',pos=0;for(const [start,end] of merged){out+=esc(raw.slice(pos,start))+'<mark>'+esc(raw.slice(start,end))+'</mark>';pos=end;}return out+esc(raw.slice(pos));}
function searchSnippet(a,q){const text=String(a.text||'').replace(/\s+/g,' ');const terms=searchNorm(q).trim().split(/\s+/).filter(Boolean);const norm=searchNorm(text);const hits=terms.map(t=>norm.indexOf(t)).filter(i=>i>=0);if(!hits.length)return '';const hit=Math.min(...hits),start=Math.max(0,hit-65),end=Math.min(text.length,hit+145);return (start?'…':'')+highlightSearch(text.slice(start,end),q)+(end<text.length?'…':'');}
// Local library view preferences. Filter is remembered within the app session,
// while sort is persistent and included in full backups.
const LIBRARY_SORTS=['new','old','az','short','long'];
const LIBRARY_FILTERS=['all','unread','started','read'];
let libraryFilter='all';
function validLibrarySort(v){return LIBRARY_SORTS.includes(v)?v:'new'}
function librarySortPreference(){try{return validLibrarySort(localStorage.getItem('library-sort'))}catch{return 'new'}}
function setLibrarySort(v){try{localStorage.setItem('library-sort',validLibrarySort(v))}catch{}}
function libraryReadingStatus(a){const p=getReading(a).progress;return p>=95?'read':p>0?'started':'unread'}
function libraryAdded(a){const n=Number(a.added||a.saved);return Number.isFinite(n)?n:0}
function libraryResults(pool,q,scope,filter='all',sort='new'){
 const status=LIBRARY_FILTERS.includes(filter)?filter:'all',mode=validLibrarySort(sort);
 const found=pool.filter(a=>(status==='all'||libraryReadingStatus(a)===status)&&(!q||searchMatches(a,q,scope)));
 // Stable tie-break: newest first, then original order (stable Array.sort).
 const newest=(a,b)=>libraryAdded(b)-libraryAdded(a);
 if(mode==='short'||mode==='long'){
  const direction=mode==='short'?1:-1;
  return found.map(a=>({a,min:readingMinutes(a)})).sort((a,b)=>direction*(a.min-b.min)||newest(a.a,b.a)).map(x=>x.a);
 }
 return found.sort((a,b)=>mode==='old'?libraryAdded(a)-libraryAdded(b):mode==='az'?String(a.title||'').localeCompare(String(b.title||''),language==='en'?'en':'pl',{sensitivity:'base'})||newest(a,b):newest(a,b));
}
function libraryOptions(options,value){return options.map(([key,pl,en])=>`<option value="${key}"${key===value?' selected':''}>${uiText(pl,en)}</option>`).join('')}
function libraryControls(){
 const filter=libraryOptions([['all','Wszystkie','All'],['unread','Nieprzeczytane','Unread'],['started','W trakcie','In progress'],['read','Przeczytane','Read']],libraryFilter);
 const sort=libraryOptions([['new','Najnowsze','Newest'],['old','Najstarsze','Oldest'],['az','Tytuł A–Z','Title A–Z'],['short','Najkrótsze','Shortest'],['long','Najdłuższe','Longest']],librarySortPreference());
 const filterIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
 const sortIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 19V5m-4 4 4-4 4 4M16 5v14m-4-4 4 4 4-4"/></svg>';
 const arrow='<svg class="library-select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
 return `<div class="library-controls"><label for="library-filter"><span class="library-control-label">${filterIcon}${uiText('Filtruj','Filter')}</span><span class="library-select-wrap"><select id="library-filter">${filter}</select>${arrow}</span></label><label for="library-sort"><span class="library-control-label">${sortIcon}${uiText('Sortuj','Sort')}</span><span class="library-select-wrap"><select id="library-sort">${sort}</select>${arrow}</span></label></div>`;
}
function mountArticleSearch(archived){const root=$('article-search'),en=language==='en';root.innerHTML=`${archived?'':'<small class="library-total">'+articleCount()+uiText(' w bibliotece',' in library')+'</small>'}<div class="search-shell"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input id="article-query" type="search" autocomplete="off" placeholder="${en?'Search articles…':'Szukaj artykułów…'}" aria-label="${en?'Search articles':'Szukaj artykułów'}"><button id="article-clear" type="button" aria-label="${en?'Clear search':'Wyczyść wyszukiwanie'}" hidden>×</button></div>${archived?'':libraryControls()}<div class="search-scopes"${archived?'':' hidden'} role="group" aria-label="${en?'Search scope':'Zakres wyszukiwania'}"><button type="button" data-scope="all" aria-pressed="true">${en?'Everything':'Wszystko'}</button><button type="button" data-scope="title" aria-pressed="false">${en?'Titles':'Tytuły'}</button></div><small id="search-count" role="status" aria-live="polite"></small><div id="article-results"></div>`;const input=$('article-query'),clear=$('article-clear'),results=$('article-results'),filterControl=$('library-filter'),sortControl=$('library-sort'),scopes=root.querySelector('.search-scopes');let scope='all';
const render=()=>{
 const q=input.value.trim(),pool=items.filter(a=>!!a.archived===archived);
 if(!archived){scopes.hidden=!q;if(!q){scope='all';root.querySelectorAll('[data-scope]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.scope==='all')))}}
 const filter=archived?'all':libraryFilter;
 const found=archived?pool.filter(a=>searchMatches(a,q,scope)):libraryResults(pool,q,scope,filter,sortControl.value);
 clear.hidden=!input.value;
 const count=$('search-count'),restricted=!!q||filter!=='all';
 count.textContent=restricted?(en?`Found: ${found.length} of ${pool.length}`:`Znalezione artykuły: ${found.length} z ${pool.length}`):(archived?(en?`Articles: ${pool.length}`:`Artykuły: ${pool.length}`):'');
 count.hidden=!archived&&!restricted;
results.innerHTML='';for(const a of found){const card=document.createElement('article');const snippet=q&&scope==='all'&&!searchMatches(a,q,'title')?searchSnippet(a,q):'';const meta=[a.category,a.author,formatPublished(a.published)].filter(Boolean).join(' · ');const link=sourceLink(a.url,a.source,q);card.innerHTML=`<b>${highlightSearch(a.title,q)}</b>${readingStatusHTML(a)}<p><small>${highlightSearch(meta,q)}${meta?' · ':''}${Math.max(1,Math.ceil(String(a.text||'').trim().split(/\s+/).length/220))} min</small>${link?`<small class="article-source">${link}</small>`:''}</p>${snippet?`<p class="search-snippet"><small>${en?'Match in text:':'Dopasowanie w treści:'}</small><br>${snippet}</p>`:''}`;
const actions=document.createElement('div');actions.className='article-actions'+(archived?'':' library-actions');
const action=(label,fn,cls='',html='')=>{const b=document.createElement('button');b.type='button';if(cls)b.className=cls;if(html)b.innerHTML=html;else b.textContent=label;b.setAttribute('aria-label',label);b.addEventListener('click',fn);actions.append(b);return b;};
action(en?'Read':'Czytaj',()=>read(a.id));
if(archived){action(en?'Restore to library':'Przywróć do biblioteki',()=>archiveArticle(a.id,!archived));}
else{
action(en?'Archive':'Archiwizuj',()=>archiveArticle(a.id,!archived),'icon-action archive-action',`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12h14V8M9 12h6"/></svg>`);
action(en?'Delete':'Usuń',()=>removeArticle(a.id),'icon-action delete-action',`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>`);
}
card.append(actions);results.append(card);}if(!found.length){const p=document.createElement('p');p.className='search-empty';p.textContent=q?(en?'No matching articles. Try another word.':'Nie znaleziono artykułów. Spróbuj innego słowa.'):filter!=='all'?(en?'No articles with this reading status.':'Brak artykułów o wybranym statusie.'):(en?'No articles.':'Brak artykułów.');results.append(p);}};input.addEventListener('input',render);clear.addEventListener('click',()=>{input.value='';render();input.focus();});root.querySelectorAll('[data-scope]').forEach(b=>b.addEventListener('click',()=>{scope=b.dataset.scope;root.querySelectorAll('[data-scope]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();}));if(filterControl)filterControl.addEventListener('change',()=>{libraryFilter=LIBRARY_FILTERS.includes(filterControl.value)?filterControl.value:'all';render()});if(sortControl)sortControl.addEventListener('change',()=>{setLibrarySort(sortControl.value);render()});render();}
function read(id){let a=items.find(x=>x.id===id);if(!a)return;navigate('read:'+id);main.innerHTML=`<div class="reader-toolbar"><div class="theme-switch"><div class="font-group"><button id="font-minus" aria-label="Zmniejsz tekst" data-action="font-minus">A−</button><output id="font-value" aria-live="polite">${size}</output><button id="font-plus" aria-label="Powiększ tekst" data-action="font-plus">A+</button></div><div class="mode-group"><button data-theme-choice="light" aria-label="Tryb jasny" data-action="theme-light"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg></button><button data-theme-choice="dark" aria-label="Tryb ciemny" data-action="theme-dark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z"/></svg></button></div></div></div><h2>${esc(a.title)}</h2><small class="reader-meta">${esc([a.author,formatPublished(a.published)].filter(Boolean).join(' · '))}${sourceLink(a.url,a.source)?`<span class="article-source">${sourceLink(a.url,a.source)}</span>`:''}</small><article id="reader" style="font-size:${size}px">${a.html?cleanHTML(a.html,"reader",a.url):esc(a.text)}</article>`;main.querySelectorAll('[data-remote-image]').forEach(link=>link.addEventListener('click',async e=>{e.preventDefault();const host=link.closest('.remote-image');link.textContent=uiText('Wczytywanie zdjęcia…','Loading image…');const result=await fetchArticleImage(link.href);if(!host?.isConnected)return;if(result){const img=document.createElement('img');img.alt=host.querySelector('small')?.textContent||'';img.src=result.data;host.replaceWith(img)}else{link.textContent=uiText('Zdjęcie niedostępne – otwórz oryginał','Image unavailable – open original image');link.removeAttribute('data-remote-image')}},{once:true}));setTheme(localStorage.getItem("theme"));updateReaderSize();window.scrollTo(0,0)}async function removeArticle(id){if(backupBusy){msg(uiText('Poczekaj na zakończenie operacji kopii.','Wait for the backup operation to finish.'));return}if(!confirm(uiText('Usunąć artykuł?','Delete article?')))return;try{await tx('readwrite',s=>s.delete(id));try{localStorage.removeItem('reading:'+id)}catch{}selected.delete(id);await refresh();show('library')}catch(e){msg(uiText('Błąd usuwania: ','Delete error: ')+e.message)}}function toggle(id,v){v?selected.add(id):selected.delete(id);order()}function paperArticles(){return [...selected].map(id=>items.find(a=>a.id===id&&!a.archived)).filter(Boolean)}
function renderPaper(){const en=language==='en', pool=items.filter(a=>!a.archived);selected=new Set(paperArticles().map(a=>a.id));main.innerHTML=`<h2>${en?'New edition':'Nowe wydanie'}</h2><p>${en?'Select articles and reading order.':'Wybierz artykuły i kolejność czytania.'}</p><label class="issue-name">${uiText("Tytuł gazety","Edition title")}<input id="issue-title" maxlength="70" placeholder="${en?"My Weekly":"Mój Tygodnik"}"></label><div id="paper-choices"></div><article class="paper-summary"><h3>${en?'Table of contents':'Spis treści wydania'}</h3><p id="paper-count" role="status"></p><div id="order"></div><button id="paper-export" data-action="export-epub">${en?'Create and share EPUB':'Utwórz i udostępnij EPUB'}</button><button id="paper-pdf" data-action="export-pdf">${en?'Create and share PDF':'Utwórz i udostępnij PDF'}</button><small class="paper-note">${en?'Share or save in the selected format. Articles remain in your library.':'Udostępnij lub zapisz wydanie w wybranym formacie. Artykuły pozostaną w bibliotece.'}</small><p id="paper-status" role="status"></p></article>`;const root=$('paper-choices');for(const a of pool){const label=document.createElement('label');label.className='paper-choice';const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(a.id);input.onchange=()=>toggle(a.id,input.checked);const title=document.createElement('span');title.textContent=a.title;label.append(input,title);root.append(label)}if(!pool.length)root.textContent=en?'No articles.':'Brak artykułów.';order()}
function order(){const root=$('order');if(!root)return;const arr=paperArticles(),en=language==='en';root.replaceChildren();$('paper-count').textContent=(en?'Articles: ':'Artykuły: ')+arr.length+' · '+arr.reduce((n,a)=>n+readingMinutes(a),0)+' min';for(const id of ['paper-export','paper-pdf'])$(id).disabled=paperBusy||!arr.length;for(const [i,a] of arr.entries()){const row=document.createElement('div');row.className='paper-order-row';const title=document.createElement('span');title.textContent=(i+1)+'. '+a.title;const controls=document.createElement('div');controls.className='paper-order-controls';for(const [delta,mark] of [[-1,'↑'],[1,'↓']]){const b=document.createElement('button');b.type='button';b.innerHTML=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${delta<0?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}"/></svg>`;b.disabled=i+delta<0||i+delta>=arr.length;b.setAttribute('aria-label',(delta<0?(en?'Move up: ':'Przenieś wyżej: '):(en?'Move down: ':'Przenieś niżej: '))+a.title);b.onclick=()=>{const ids=paperArticles().map(x=>x.id);[ids[i],ids[i+delta]]=[ids[i+delta],ids[i]];selected=new Set(ids);order()};controls.append(b)}row.append(title,controls);root.append(row)}}
let importing=false;
async function importFile(el,backup){if(importing||backupBusy||!el.files.length)return;importing=true;const files=[...el.files];el.disabled=true;const report=$('import-result');try{msg(language==='en'?'Importing articles…':'Importowanie artykułów…');await refresh();const known=new Set(items.flatMap(articleKeys));let clean=[],errors=[],earlyDuplicates=0;for(const f of files){try{if(f.size>32*1024*1024)throw Error(uiText("Plik przekracza 32 MB","File exceeds 32 MB"));const data=JSON.parse(await f.text());const arr=Array.isArray(data)?data:[data];if(!arr.length)throw Error(language==='en'?'Empty file':'Pusty plik');for(const [i,a] of arr.entries()){try{const article=normalize(a),keys=articleKeys(article);if(keys.some(k=>known.has(k))){earlyDuplicates++;continue;}clean.push(backup?article:await prepareImages(article));keys.forEach(k=>known.add(k))}catch(e){errors.push(f.name+' #'+(i+1)+': '+e.message)}}}catch(e){errors.push(f.name+': '+e.message)}}const result=await storeNewArticles(clean);await refresh();const summary=importSummary(result.added,result.duplicates+earlyDuplicates,errors.length);if(backup){show('library');msg(summary+(errors.length?' — '+errors.join('; '):''));}else if(report&&report.isConnected){msg('');report.replaceChildren();const p=document.createElement('p');p.textContent=summary;report.append(p);for(const error of errors){const line=document.createElement('p');line.textContent=error;report.append(line);}if(result.added){const b=document.createElement('button');b.textContent=language==='en'?'Open library':'Otwórz bibliotekę';b.onclick=()=>show('library');report.append(b);}}else msg(summary);}catch(e){msg((language==='en'?'Import error: ':'Błąd importu: ')+e.message)}finally{el.value='';el.disabled=false;importing=false}}
function download(file){const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}async function share(file){try{if(navigator.canShare?.({files:[file]})){await navigator.share(file.type==='application/pdf'?{files:[file]}:{files:[file],title:file.name});return}}catch(e){if(e.name==='AbortError')return}download(file)}// Versioned, self-contained local backup. No network access is needed.
const BACKUP_FORMAT='moj-tygodnik-backup', BACKUP_SCHEMA=1;
let backupBusy=false, preparedBackup=null;
function backupStatus(s){const el=$('backup-status');if(el)el.textContent=s;else msg(s)}
function backupControls(){const exp=$('backup-export'),imp=$('backup-import'),out=$('backup-save');if(exp)exp.disabled=backupBusy;if(imp)imp.disabled=backupBusy;if(out)out.hidden=!preparedBackup||backupBusy}
function backupSnapshot(){return new Promise((resolve,reject)=>{
 const t=db.transaction(['articles','editions'],'readonly');
 const a=t.objectStore('articles').getAll(),e=t.objectStore('editions').getAll();
 t.oncomplete=()=>resolve({articles:a.result,editions:e.result});
 t.onabort=t.onerror=()=>reject(t.error||Error('Backup read failed'));
})}
function blobBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(reader.error);reader.onabort=()=>reject(Error('Read aborted'));reader.readAsDataURL(blob)})}
function editionType(e){return e.file.type==='application/pdf'||/\.pdf$/i.test(e.file.name||'')?'application/pdf':'application/epub+zip'}
async function backupDigest(data){const copy={...data};delete copy.checksum;const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(copy)));return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')}
async function verifyBackupDigest(data){if(data?.checksum==null){if(['1.0','1.1','1.1.1',APP_VERSION].includes(data?.appVersion))throw Error(uiText('Brak sumy kontrolnej kopii.','Backup checksum missing.'));return}if(typeof data.checksum!=='string'||!/^([a-f0-9]{64})$/.test(data.checksum)||await backupDigest(data)!==data.checksum)throw Error(uiText('Kopia jest uszkodzona lub zmieniona.','Backup is damaged or modified.'))}
function backupDate(now){return [String(now.getDate()).padStart(2,'0'),String(now.getMonth()+1).padStart(2,'0'),now.getFullYear(),String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0')+String(now.getSeconds()).padStart(2,'0')].join('-')}
async function backup(){
 if(backupBusy||importing||paperBusy)return;
 backupBusy=true;preparedBackup=null;backupControls();
 backupStatus(uiText('Przygotowywanie pełnej kopii…','Preparing full backup…'));
 try{
  flushReading();
  const snapshot=await backupSnapshot(),now=new Date();
  const articles=snapshot.articles.map(a=>({...a,reading:getReading(a)}));
  const settings={theme:localStorage.getItem('theme')||'light',typeface:document.documentElement.dataset.face,leading:document.documentElement.dataset.leading,language,size,librarySort:librarySortPreference(),issue:snapshot.editions.reduce((max,e)=>Math.max(max,e.num),Math.max(0,Number(localStorage.getItem('issue'))||0))};
  const editions=[];
  for(const e of snapshot.editions){const type=editionType(e);editions.push({num:e.num,date:e.date,createdAt:e.createdAt??null,file:{name:e.file.name||('Tygodnik-'+e.num+'.'+(type==='application/pdf'?'pdf':'epub')),type,lastModified:e.file.lastModified||0,base64:await blobBase64(e.file)}})}
  const data={format:BACKUP_FORMAT,schema:BACKUP_SCHEMA,appVersion:APP_VERSION,createdAt:now.toISOString(),articles,editions,settings};
  data.checksum=await backupDigest(data);
  preparedBackup=new File([JSON.stringify(data)],'Moj-Tygodnik-kopia-'+backupDate(now)+'.json',{type:'application/json'});
  backupStatus(uiText('Kopia gotowa: ','Backup ready: ')+articles.length+uiText(' artykułów, ',' articles, ')+editions.length+uiText(' wydań. Kliknij poniżej, aby zapisać plik.',' editions. Tap below to save the file.'));
 }catch(e){backupStatus(uiText('Błąd tworzenia kopii: ','Backup error: ')+e.message)}
 finally{backupBusy=false;backupControls()}
}
async function savePreparedBackup(){if(!preparedBackup||backupBusy)return;try{await share(preparedBackup)}catch(e){backupStatus(uiText('Błąd zapisywania: ','Save error: ')+e.message)}}
function validateFullBackup(data){
 const fail=()=>{throw Error(uiText('Nieprawidłowa lub uszkodzona kopia zapasowa.','Invalid or damaged backup.'))};
 if(!data||data.format!==BACKUP_FORMAT||data.schema!==BACKUP_SCHEMA||!Array.isArray(data.articles)||!Array.isArray(data.editions))fail();
 const s=data.settings;
 if(!s||!['pl','en'].includes(s.language)||!['light','dark','sepia','system'].includes(s.theme)||!Number.isInteger(s.size)||s.size<14||s.size>30||!Number.isSafeInteger(s.issue)||s.issue<0)fail();
 const articleIds=new Set(), editionIds=new Set();
 const articles=data.articles.map(a=>{
  if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(a.id)||articleIds.has(a.id)||typeof a.text!=='string'||!a.text.trim()||typeof a.title!=='string')fail();
  for(const k of ['html','author','source','url','category','published'])if(a[k]!=null&&typeof a[k]!=='string')fail();
  for(const k of ['saved','added'])if(a[k]!=null&&(!Number.isFinite(a[k])||a[k]<0||a[k]>8640000000000000))fail();
  if(a.archived!=null&&typeof a.archived!=='boolean')fail();
  const r=a.reading;
  if(!r||!Number.isFinite(r.position)||r.position<0||r.position>1||!Number.isFinite(r.progress)||r.progress<0||r.progress>100)fail();
  articleIds.add(a.id);
  // Preserve IDs, timestamps, formatting and progress; restrict fields to the article schema.
  return {id:a.id,title:a.title,text:a.text,html:a.html||'',author:a.author||'',source:a.source||'',url:safeHTTPURL(a.url),category:a.category||'',published:a.published||'',saved:a.saved??a.added??0,added:a.added??a.saved??0,archived:a.archived===true,reading:{position:r.position,progress:r.progress,lastRead:Number.isSafeInteger(r.lastRead)?r.lastRead:0}};
 });
 const editions=data.editions.map(e=>{
  const f=e?.file;
  if(!e||!Number.isSafeInteger(e.num)||e.num<1||editionIds.has(e.num)||typeof e.date!=='string'||(e.createdAt!=null&&!Number.isFinite(e.createdAt))||!f||typeof f.name!=='string'||!f.name||!['application/pdf','application/epub+zip'].includes(f.type)||typeof f.base64!=='string'||!f.base64||f.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(f.base64))fail();
  const raw=atob(f.base64);
  if(f.type==='application/pdf'?!raw.startsWith('%PDF-'):!raw.startsWith('PK\x03\x04'))fail();
  const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  editionIds.add(e.num);
  return {num:e.num,date:e.date,createdAt:e.createdAt,file:new File([bytes],'Tygodnik-'+e.num+(f.type==='application/pdf'?'.pdf':'.epub'),{type:f.type,lastModified:Number.isFinite(f.lastModified)?f.lastModified:0})};
 });
 return {articles,editions,settings:{theme:s.theme,typeface:["sans","book"].includes(s.typeface)?s.typeface:"classic",leading:["1.45","1.95"].includes(s.leading)?s.leading:"1.7",language:s.language,size:s.size,librarySort:validLibrarySort(s.librarySort),issue:editions.reduce((max,e)=>Math.max(max,e.num),s.issue)}};
}
function replaceBackupStores(data){return new Promise((resolve,reject)=>{
 const t=db.transaction(['articles','editions'],'readwrite');
 t.oncomplete=()=>resolve();
 t.onabort=t.onerror=()=>reject(t.error||Error('Restore failed'));
 try{const a=t.objectStore('articles'),e=t.objectStore('editions');a.clear();e.clear();for(const item of data.articles)a.add(item);for(const item of data.editions)e.add(item)}
 catch(err){t.abort();reject(err)}
})}
async function restoreBackup(el){
 if(backupBusy||importing||paperBusy||!el.files.length){el.value='';return}
 backupBusy=true;preparedBackup=null;backupControls();
 backupStatus(uiText('Sprawdzanie kopii…','Checking backup…'));
 let storesRestored=false;
 try{
  const raw=JSON.parse(await el.files[0].text());
  if(Array.isArray(raw)){
   if(!raw.length||raw.some(a=>!a||typeof a.text!=='string'||!a.text.trim()))throw Error(uiText('Nieprawidłowa starsza kopia.','Invalid legacy backup.'));
   const articles=raw.map(normalize);
   const count=await storeNewArticles(articles);await refresh();
   backupStatus(uiText('Starsza kopia: ','Legacy backup: ')+importSummary(count.added,count.duplicates));return;
  }
  await verifyBackupDigest(raw);
  const data=validateFullBackup(raw);
  const existing=await backupSnapshot();
  const info=uiText('Kopia zawiera: ','Backup contains: ')+data.articles.length+uiText(' artykułów i ',' articles and ')+data.editions.length+uiText(' wydań.',' editions.');
  const warning=uiText('Przywrócenie zastąpi wszystkie obecne artykuły, wydania i ustawienia. Obecne dane: ','Restoring replaces all current articles, editions and settings. Current data: ')+existing.articles.length+uiText(' artykułów i ',' articles and ')+existing.editions.length+uiText(' wydań. Jeśli chcesz zachować obecne zmiany, najpierw utwórz ich kopię. Czy na pewno przywrócić kopię?',' editions. To keep current changes, back them up first. Restore backup?');
  if(!confirm(info+'\n\n'+warning)){backupStatus(uiText('Anulowano. Nic nie zmieniono.','Cancelled. Nothing was changed.'));return}
  flushReading();
  await replaceBackupStores(data);storesRestored=true;
  // Reading is embedded in database records; remove superseded local overrides.
  for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(key?.startsWith('reading:'))localStorage.removeItem(key)}
  selected=new Set();trail=[];libraryFilter='all';setLibrarySort(data.settings.librarySort);
  size=data.settings.size;localStorage.setItem('size',String(size));localStorage.setItem('issue',String(data.settings.issue));
  for(const k of ['typeface','leading'])localStorage.setItem(k,data.settings[k]);
  applyTypography();setTheme(data.settings.theme);
  const changed=language!==data.settings.language;localStorage.setItem('language',data.settings.language);
  await refresh();
  if(changed){alert(data.settings.language==='en'?'Full backup restored.':'Przywrócono pełną kopię.');location.reload();return}
  show('settings');
  backupStatus(uiText('Przywrócono pełną kopię: ','Full backup restored: ')+data.articles.length+uiText(' artykułów, ',' articles, ')+data.editions.length+uiText(' wydań i ustawienia.',' editions and settings.'));
 }catch(e){
  if(storesRestored){await refresh().catch(()=>{});backupStatus(uiText('Artykuły i wydania przywrócono, ale nie udało się dokończyć ustawień: ','Articles and editions restored, but settings could not be completed: ')+e.message)}
  else backupStatus(uiText('Błąd importu kopii. Nie zastąpiono danych: ','Backup import error. Data was not replaced: ')+e.message);
 }finally{el.value='';backupBusy=false;backupControls()}
}

// ZIP store, CRC32; EPUB requires uncompressed mimetype first.
const enc=new TextEncoder();const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0});function crc(b){let c=-1;for(const x of b)c=(c>>>8)^crcTable[(c^x)&255];return(c^-1)>>>0}function zip(entries){if(entries.length>65535)throw Error(uiText('Wydanie jest za duże.','Edition is too large.'));let chunks=[],central=[],offset=0,cs=0;for(let [name,value] of entries){let n=enc.encode(name),b=value instanceof Uint8Array?value:enc.encode(value),h=new Uint8Array(30+n.length),v=new DataView(h.buffer),c=crc(b);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,c,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);if(n.length>65535||offset+h.length+b.length+cs+46+n.length+22>0xffffffff)throw Error(uiText('Wydanie jest za duże.','Edition is too large.'));let k=new Uint8Array(46+n.length),w=new DataView(k.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint32(16,c,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);k.set(n,46);chunks.push(h,b);central.push(k);offset+=h.length+b.length;cs+=k.length}let end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);return [...chunks,...central,end]}
function displayIssueDate(date){return String(date).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3-$2-$1')}
function editionCount(n,en){
 if(en)return n+(n===1?' article':' articles');
 return n+(n===1?' artykuł':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?' artykuły':' artykułów');
}
function editionRange(arr,lang){
 const days=arr.map(a=>a.added||a.saved).filter(t=>Number.isFinite(t)&&t>0).sort((a,b)=>a-b);
 if(!days.length)return '';
 const first=formatDate(days[0]),last=formatDate(days.at(-1));
 return (lang==='en'?'Saved: ':'Dodano: ')+first+(first===last?'':' – '+last);
}
function makePaper(arr,num,date,lang,uid,custom=''){
const en=lang==='en',name=custom||(en?'My Weekly':'Mój Tygodnik'),issue=String(num).padStart(3,'0'),title=name+' '+(en?'No. ':'nr ')+issue+' – '+displayIssueDate(date),total=arr.reduce((n,a)=>n+readingMinutes(a),0),toc=en?'Table of contents':'Spis treści',assets=[];
const xmlClean=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/gu,'');const xml=s=>esc(xmlClean(s));
const x=(t,b)=>`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${xml(t)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${b}</body></html>`;
const entries=[['mimetype','application/epub+zip'],['META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],['OEBPS/style.css','body{font-family:serif;line-height:1.55}h1,h2,h3{line-height:1.2}p{margin:.65em 0}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #888;padding:.3em}pre{white-space:pre-wrap}blockquote{margin:1em;padding-left:.8em;border-left:2px solid #888}.cover{text-align:center;padding:1em}.cover h1{font-size:2em}.cover hr{margin:1em 0}.meta{font-size:.85em}li{margin:.5em 0}'],['OEBPS/cover.xhtml',x(name,`<div class="cover"><p>${xml(displayIssueDate(date))}</p><hr/><h1>${xml(name.toUpperCase())}</h1><hr/><h2>${en?'Edition':'Wydanie'} ${issue}</h2><p>${editionCount(arr.length,en)} · ${total} min</p><p>${xml(editionRange(arr,lang))}</p></div>`)],['OEBPS/nav.xhtml',x(toc,`<nav epub:type="toc" id="toc"><h1>${toc}</h1><ol>${arr.map((a,i)=>`<li><a href="a${i}.xhtml">${xml(a.title)}</a><br/><span class="meta">${xml([a.author,a.source,readingMinutes(a)+" min"].filter(Boolean).join(" · "))}</span></li>`).join('')}</ol></nav>` )]];
arr.forEach((a,i)=>{let body=a.html?cleanHTML(a.html,'embedded',a.url).replace(/src="data:image\/(png|jpeg|gif|webp);base64,([^"]+)"/g,(_,type,data)=>{const name='img'+assets.length+'.'+(type==='jpeg'?'jpg':type);assets.push({name,type,bytes:Uint8Array.from(atob(data),c=>c.charCodeAt(0))});return 'src="'+name+'"'}):'';if(!body.trim())body=String(a.text||'').split(/\n+/).filter(Boolean).map(p=>`<p>${xml(p)}</p>`).join('');body=xmlClean(body);const meta=[a.author,formatPublished(a.published),readingMinutes(a)+' min'].filter(Boolean).join(' · ');let source='';try{const u=new URL(safeHTTPURL(a.url));source=`<p class="meta">${en?'Source':'Źródło'}: <a href="${xml(u.href)}">${xml(a.source||u.hostname)}</a></p>`}catch{}entries.push([`OEBPS/a${i}.xhtml`,x(a.title,`<h1>${xml(a.title)}</h1><p class="meta">${xml(meta)}</p>${body}${source}`)])});
for(const a of assets)entries.push(['OEBPS/'+a.name,a.bytes]);
entries.push(['OEBPS/content.opf',`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${xml(uid)}</dc:identifier><dc:title>${xml(title)}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/,'Z')}</meta></metadata><manifest><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="style" href="style.css" media-type="text/css"/>${arr.map((a,i)=>`<item id="a${i}" href="a${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}${assets.map((a,i)=>`<item id="img${i}" href="${a.name}" media-type="image/${a.type}"/>`).join('')}</manifest><spine><itemref idref="cover"/><itemref idref="nav"/>${arr.map((a,i)=>`<itemref idref="a${i}"/>`).join('')}</spine></package>`]);return new File(zip(entries),`Tygodnik-${issue}-${date}.epub`,{type:'application/epub+zip'})}
let paperBusy=false;
async function exportPaper(format="epub"){if(paperBusy||backupBusy)return;const arr=paperArticles(),en=language==='en';if(!arr.length)return;paperBusy=true;let generated=null;const say=s=>{const el=$('paper-status');if(el)el.textContent=s;};for(const id of ["paper-export","paper-pdf"])if($(id))$(id).disabled=true;try{const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');const last=Number(localStorage.getItem('issue')),num=(Number.isSafeInteger(last)&&last>=0?last:0)+1;if(!Number.isSafeInteger(num))throw Error(uiText('Nieprawidłowy numer wydania.','Invalid edition number.'));const custom=$( "issue-title" )?.value.trim().slice(0,70)||"";const file=generated=format==="pdf"?makePDF(arr,num,date,language,custom):makePaper(arr,num,date,language,crypto.randomUUID(),custom);localStorage.setItem('issue',String(num));const saving=saveEdition(file,num,date,now.getTime());const sharing=share(file);await Promise.all([saving,sharing]);say(en?'Edition saved in archive.':'Wydanie zapisano w archiwum.');const slot=$('paper-status');if(slot){const retry=document.createElement('button');retry.type='button';retry.textContent=en?'Download file':'Pobierz plik';retry.onclick=()=>download(file);slot.append(document.createElement('br'),retry);}}catch(e){say((en?'Export error: ':'Błąd eksportu: ')+e.message);await syncIssueCounter().catch(()=>{});const slot=$('paper-status');if(generated&&slot){const retry=document.createElement('button');retry.type='button';retry.textContent=uiText('Pobierz plik','Download file');retry.onclick=()=>download(generated);slot.append(document.createElement('br'),retry)}}finally{paperBusy=false;for(const id of ['paper-export','paper-pdf'])if($(id))$(id).disabled=!paperArticles().length}}
(async()=>{try{size=Math.max(14,Math.min(30,Math.round(+localStorage.getItem('size')||19)));db=await new Promise((ok,no)=>{let r=indexedDB.open('tygodnik',2);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('articles'))r.result.createObjectStore('articles',{keyPath:'id'});if(!r.result.objectStoreNames.contains('editions'))r.result.createObjectStore('editions',{keyPath:'num'})};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();msg(uiText('Zamknij i otwórz aplikację ponownie.','Close and reopen the app.'))};ok(r.result)};r.onblocked=()=>msg(uiText('Zamknij inne karty aplikacji.','Close other app tabs.'));r.onerror=()=>no(r.error)});await refresh();await syncIssueCounter().catch(()=>{});show('home');refreshStorageStatus(true);if('serviceWorker'in navigator)initUpdates().catch(e=>msg('Offline aplikacji: '+e.message))}catch(e){msg(e.message)}})();

function editionTx(mode,fn){return new Promise((ok,no)=>{let t=db.transaction('editions',mode),r=fn(t.objectStore('editions'));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error||Error('Edition transaction aborted'))})}function saveEdition(file,num,date,createdAt){return editionTx('readwrite',s=>s.add({file,num,date,createdAt}))}
async function syncIssueCounter(){const all=await editionTx('readonly',s=>s.getAllKeys());const stored=Number(localStorage.getItem('issue'));const current=Number.isSafeInteger(stored)&&stored>=0?stored:0;const max=all.reduce((n,k)=>Number.isSafeInteger(k)&&k>n?k:n,current);localStorage.setItem('issue',String(max));return max}
function editionDate(a){const m=String(a.date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);const d=m?`${m[3]}-${m[2]}-${m[1]}`:String(a.date||'');const t=typeof a.createdAt==='number'?new Date(a.createdAt):null;return d+(t&&Number.isFinite(t.getTime())?' · '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0'):'')}
async function loadEditions(){const el=$('editions'),en=language==='en';if(!el)return;let all;try{all=await editionTx('readonly',s=>s.getAll())}catch(e){if(el.isConnected)el.textContent=uiText('Nie udało się odczytać wydań: ','Could not read editions: ')+e.message;return}if(!el.isConnected)return;el.replaceChildren();for(const a of all.reverse()){const row=document.createElement('div');row.className='edition-row';const b=document.createElement('button');b.type='button';b.className='edition-open';const pdf=a.file.type==='application/pdf'||/\.pdf$/i.test(a.file.name||'');const title=document.createElement('span');title.textContent=(en?'Edition ':'Wydanie ')+a.num+' · '+(pdf?'PDF':'EPUB');const date=document.createElement('small');date.textContent=editionDate(a);b.append(title,date);b.onclick=()=>share(new File([a.file],a.file.name||`Tygodnik-${a.num}-${a.date}.${pdf?'pdf':'epub'}`,{type:pdf?'application/pdf':'application/epub+zip'}));const del=document.createElement('button');del.type='button';del.className='edition-delete';del.setAttribute('aria-label',(en?'Delete edition ':'Usuń wydanie ')+a.num);del.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>';del.onclick=async()=>{if(!confirm((en?'Delete edition ':'Usunąć wydanie ')+a.num+'? '+(en?'Articles will remain in the library.':'Artykuły pozostaną w bibliotece.')))return;del.disabled=true;try{await editionTx('readwrite',s=>s.delete(a.num));await loadEditions()}catch(e){del.disabled=false;msg((en?'Delete error: ':'Błąd usuwania: ')+e.message)}};row.append(b,del);el.append(row)}if(!all.length)el.textContent=en?'No editions.':'Brak wydań.'}


const dictionary = {"Mój Tygodnik": "My Weekly", "Wersja 1.5.2": "Version 1.5.2", "Biblioteka": "Library", "Dodaj": "Add", "Wyślij": "Send", "Wybierz i wyślij": "Select and send", "Ustawienia": "Settings", "Archiwum": "Archive", "Strona główna": "Home", "Twój tygodnik": "Your weekly", "Otwórz bibliotekę": "Open library", "Dodaj artykuł": "Add article", "Utwórz gazetę": "Create newspaper", "Archiwum wydań": "Edition archive", "Szukaj": "Search", "Import JSON ze Skrótów": "Import JSON from Shortcuts", "Tytuł": "Title", "Adres źródła": "Source URL", "Kategoria": "Category", "Treść": "Content", "Zapisz": "Save", "Nowe wydanie": "New edition", "Wybierz artykuły i kolejność czytania.": "Select articles and reading order.", "Utwórz i udostępnij EPUB": "Create and share EPUB", "Rozmiar tekstu": "Text size", "Przywróć domyślne ustawienia czytania": "Restore default reading settings", "Eksport kopii JSON": "Export JSON backup", "Import kopii": "Import backup", "Poproś o trwałą pamięć": "Request persistent storage", "Czytaj": "Read", "Usuń": "Delete", "Brak artykułów.": "No articles.", "Brak wydań.": "No editions.", "Wróć": "Back", "Główna": "Home", "Nawigacja główna": "Main navigation", "Zmniejsz tekst": "Decrease text size", "Powiększ tekst": "Increase text size", "Tryb jasny": "Light mode", "Tryb ciemny": "Dark mode", "Język aplikacji": "App language"};
let language=localStorage.getItem('language')==='en'?'en':'pl';
function articleCount(){let n=items.filter(a=>!a.archived).length;return language==='en'?`${n} saved article${n===1?'':'s'}`:`${n} ${n===1?'zapisany artykuł':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'zapisane artykuły':'zapisanych artykułów'}`}
function translateUI(){document.documentElement.lang=language; document.querySelectorAll('[data-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.language===language)));if(language!=='en')return;const roots=document.querySelectorAll('.app-header,body>small,body>nav,.floating-nav,#main');for(const root of roots){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){if(n.parentElement.closest('#article-search,#reader,article b,article h3:not(:first-child),#order,.paper-choice span,svg')|| (currentView?.startsWith('read:')&&n.parentElement.matches('h2,small')))continue;let t=n.nodeValue.trim();if(Object.prototype.hasOwnProperty.call(dictionary,t))n.nodeValue=n.nodeValue.replace(t,dictionary[t]);}for(const el of root.querySelectorAll('[placeholder],[aria-label]'))for(const attr of ['placeholder','aria-label']){let v=el.getAttribute(attr);if(Object.prototype.hasOwnProperty.call(dictionary,v))el.setAttribute(attr,dictionary[v]);}}}
function setLanguage(value){if(value===language)return;language=value;localStorage.setItem('language',language);location.reload()}
function switchLanguage(){setLanguage(language==='en'?'pl':'en')}
Object.assign(dictionary,{'Możesz wybrać kilka plików jednocześnie. Duplikaty zostaną pominięte.':'Select multiple files at once. Duplicates will be skipped.','Archiwizuj':'Archive article','Przywróć do biblioteki':'Restore to library','Zarchiwizowane artykuły':'Archived articles','Brak zarchiwizowanych artykułów.':'No archived articles.'});
function archiveCount(){const n=items.filter(a=>a.archived).length;return language==='en'?`${n} archived article${n===1?'':'s'}`:`${n} ${n===1?'zarchiwizowany artykuł':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'zarchiwizowane artykuły':'zarchiwizowanych artykułów'}`}
function resumeCard(){
 const entry=items.filter(a=>!a.archived).map(a=>[a,getReading(a)]).filter(([,v])=>v.progress>0&&v.progress<95).sort((a,b)=>(b[1].lastRead||0)-(a[1].lastRead||0))[0];
 if(!entry)return '';
 const [a,v]=entry;
 return `<hr><button class="resume" data-action="resume" data-id="${esc(a.id)}"><strong>${uiText('Kontynuuj czytanie','Continue reading')} ›</strong><b>${esc(a.title)}</b><progress max="100" value="${v.progress}"></progress><small>${Math.round(v.progress)}% · ${uiText('Pozostało','Remaining')} ${Math.ceil(readingMinutes(a)*(100-v.progress)/100)} min</small></button>`;
}
function renderHome(){const latest=items.filter(a=>!a.archived).slice(0,3);const book=$('nav-library').innerHTML;const archive='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12h14V8M9 12h6"/></svg>';main.innerHTML=`<article class="home-summary"><div class="recent-heading"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.5" r=".8" fill="currentColor" stroke="none"/></svg><span>${language==='en'?'Statistics':'Statystyki'}</span></div><button type="button" class="home-stat" data-action="show-library">${book}<span>${articleCount()} ${language==='en'?'in library':'w bibliotece'}</span><svg class="stat-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button><button type="button" class="home-stat" data-action="show-archive">${archive}<span>${archiveCount()}</span><svg class="stat-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>${resumeCard()}${latest.length?`<hr><div class="recent-heading"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></svg><span>${language==='en'?'Recently added articles':'Ostatnio dodane artykuły'}</span></div><div class="recent-list">${latest.map(a=>`<a class="latest" href="#" data-recent-id="${esc(a.id)}"><span class="recent-copy"><b>${esc(a.title)}</b><small>${esc([a.author,addedLabel(a),readingMinutes(a)+' min'].filter(Boolean).join(' · '))}</small></span><svg class="recent-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></a>`).join('')}</div>`:''}</article>`;main.querySelectorAll('[data-recent-id]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();read(el.dataset.recentId)}))}
async function archiveArticle(id,value){if(backupBusy){msg(uiText('Poczekaj na zakończenie operacji kopii.','Wait for the backup operation to finish.'));return}try{const a=items.find(x=>x.id===id);if(!a)return;await tx('readwrite',s=>s.put({...a,archived:value}));selected.delete(id);await refresh();show(value?'library':'archive')}catch(e){msg(e.message)}}

const originalShow=show;show=function(tab){originalShow(tab);translateUI()};const originalRead=read;read=function(id){flushReading();originalRead(id);translateUI();startReading(id)};

let updateRegistration;
async function initUpdates(){updateRegistration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await updateRegistration.update();}
async function checkUpdates(){const say=(pl,en)=>{const el=$('update-status');if(el)el.textContent=language==='en'?en:pl;};say('Sprawdzanie aktualizacji…','Checking for updates…');if(!navigator.onLine){say('Brak internetu.','Offline.');return;}try{const r=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();if(v.version===APP_VERSION){say('Masz aktualną wersję 1.5.2.','Version 1.5.2 is current.');return;}if(updateRegistration)await updateRegistration.update();say('Dostępna wersja '+v.version+'. Zamknij całkowicie aplikację i otwórz ją ponownie, aby zaktualizować.','Version '+v.version+' available. Close the app completely and reopen it to update.');}catch(e){say('Nie udało się sprawdzić aktualizacji: '+e.message,'Update check failed: '+e.message);}}


function readingMinutes(a){return Math.max(1,Math.ceil(String(a.text||'').trim().split(/\s+/).length/220))}
function addedLabel(a){const date=new Date(Number(a.added||a.saved));if(!Number.isFinite(date.getTime()))return '';return (language==='en'?'Added ':'Dodano ')+formatDate(date)}
function getReading(a){try{const p=JSON.parse(localStorage.getItem('reading:'+a.id));if(p&&Number.isFinite(p.position)&&Number.isFinite(p.progress))return {lastRead:Number(p.lastRead)||0,position:Math.max(0,Math.min(1,p.position)),progress:Math.max(0,Math.min(100,p.progress))}}catch{}const r=a.reading;return r&&Number.isFinite(r.position)&&Number.isFinite(r.progress)?{lastRead:Number(r.lastRead)||0,position:Math.max(0,Math.min(1,r.position)),progress:Math.max(0,Math.min(100,r.progress))}:{position:0,progress:0}}
function readingStatusHTML(a){const p=getReading(a).progress,en=language==='en';return `<small class="reading-status"><span aria-hidden="true">${p>=95?'✓':p>0?'◐':'○'}</span> ${p>=95?(en?'Read':'Przeczytany'):p>0?(en?'In progress':'W trakcie')+' · '+Math.round(p)+'%':(en?'Unread':'Nieprzeczytany')}</small>`}
let activeReading=null,readingFrame=0,readingStorageWarned=false;
function readerBounds(){const r=$('reader'),bar=$('reading-meter'),nav=document.querySelector('.floating-nav');if(!r||!bar)return null;const top=r.getBoundingClientRect().top+window.scrollY, bottom=top+r.offsetHeight;const visibleBottom=nav?nav.getBoundingClientRect().top:window.innerHeight;const visibleTop=(main.querySelector('.reader-toolbar')||bar).getBoundingClientRect().bottom;return {start:Math.max(0,top-visibleTop),end:Math.max(0,bottom-visibleBottom),top,bottom,visibleBottom}}
function paintReading(){if(!activeReading)return;const p=activeReading.state.progress;const meter=$('reading-progress'),label=$('reading-label'),remaining=$('reading-remaining');if(meter)meter.value=p;if(label)label.textContent=(language==='en'?'Read ':'Przeczytano ')+Math.round(p)+'%';if(remaining)remaining.textContent=(language==='en'?'Remaining: ':'Pozostało: ')+Math.ceil(readingMinutes(activeReading.article)*(100-p)/100)+' min';}
function persistReading(){if(!activeReading)return;activeReading.state.lastRead=Date.now();activeReading.article.reading={...activeReading.state};try{localStorage.setItem('reading:'+activeReading.article.id,JSON.stringify(activeReading.state))}catch{if(!readingStorageWarned){readingStorageWarned=true;msg(uiText('Nie udało się trwale zapisać postępu czytania.','Could not save reading progress permanently.'))}}}
function measureReading(){if(!activeReading||activeReading.restoring||currentView!=='read:'+activeReading.article.id)return;const b=readerBounds();if(!b)return;const y=window.scrollY;const range=Math.max(1,b.end-b.start);activeReading.state.position=Math.max(0,Math.min(1,(y-b.start)/range));const visible=Math.max(0,Math.min(100,100*(y+b.visibleBottom-b.top)/Math.max(1,b.bottom-b.top)));activeReading.state.progress=Math.max(activeReading.state.progress,visible>=95?100:Math.floor(visible));paintReading();persistReading()}
function flushReading(){if(!activeReading)return;if(readingFrame)cancelAnimationFrame(readingFrame);readingFrame=0;measureReading();persistReading();activeReading=null}
function startReading(id){const a=items.find(x=>x.id===id),toolbar=main.querySelector('.reader-toolbar');if(!a||!toolbar)return;const meter=document.createElement('div');meter.id='reading-meter';meter.innerHTML=`<progress id="reading-progress" max="100" value="0" aria-label="${language==='en'?'Reading progress':'Postęp czytania'}"></progress><div class="reading-meter-labels"><small id="reading-label"></small><small id="reading-remaining"></small></div>`;toolbar.prepend(meter);const state=getReading(a);activeReading={article:a,state,restoring:true};const session=activeReading;paintReading();const restore=()=>{if(activeReading!==session)return;const b=readerBounds();if(b&&state.position>0)window.scrollTo(0,b.start+state.position*Math.max(0,b.end-b.start));requestAnimationFrame(()=>{if(activeReading===session){session.restoring=false;paintReading()}})};requestAnimationFrame(restore);const done=document.createElement('button');done.type='button';done.className='reading-complete';done.textContent=language==='en'?'Mark as read':'Oznacz jako przeczytany';done.onclick=()=>{if(activeReading===session){session.state.progress=100;paintReading();persistReading()}};main.append(done)}
window.addEventListener('scroll',()=>{if(activeReading&&!activeReading.restoring&&!readingFrame)readingFrame=requestAnimationFrame(()=>{readingFrame=0;measureReading()})},{passive:true});window.addEventListener('pagehide',()=>{measureReading();persistReading()});document.addEventListener('visibilitychange',()=>{if(document.hidden){measureReading();persistReading()}});
// Fetch image bytes without cookies/referrer. Enforce the size limit even if the server omits Content-Length.
async function fetchArticleImage(src,limit=2000000){
 const url=safeHTTPURL(src);if(!url||!url.startsWith('https:'))return null;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);
 try{
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,cache:'no-store',redirect:'error'});
  const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(!r.ok||!/^image\/(png|jpeg|gif|webp)$/.test(type)||Number(r.headers.get('content-length'))>limit)return null;
  let blob;
  if(r.body?.getReader){
   const reader=r.body.getReader(),chunks=[];let total=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){controller.abort();return null}chunks.push(value)}blob=new Blob(chunks,{type})}
   finally{reader.releaseLock()}
  }else{blob=await r.blob();if(blob.size>limit)return null}
  const data=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.onabort=no;reader.readAsDataURL(blob)});
  return imageOK(data)?{blob,data}:null;
 }catch{return null}finally{clearTimeout(timeout)}
}
async function prepareImages(a){
 if(!a||typeof a.html!=='string'||!a.html)return a;
 const doc=parseArticleHTML(a.html),images=[...doc.querySelectorAll('img')].slice(0,12);let bytes=0;
 await Promise.all(images.map(async img=>{
  const src=img.getAttribute('src')||'';if(imageOK(src))return;
  const result=await fetchArticleImage(src);
  if(result&&bytes+result.blob.size<=8000000){bytes+=result.blob.size;img.setAttribute('src',result.data)}
 }));
 return {...a,html:doc.body.innerHTML};
}

// Local text PDF: standard PDF fonts with explicit Polish glyph encoding.
function makePDF(arr,num,date,lang,custom=''){
 const en=lang==='en',issue=String(num).padStart(3,'0'),pages=[], W=595,H=842,margin=48;
 const chars='ĄĆĘŁŃÓŚŹŻąćęłńóśźż–—„”’…·', names='Aogonek Cacute Eogonek Lslash Nacute Oacute Sacute Zacute Zdotaccent aogonek cacute eogonek lslash nacute oacute sacute zacute zdotaccent endash emdash quotedblbase quotedblright quoteright ellipsis periodcentered';
 const map=new Map([...chars].map((c,i)=>[c,128+i]));
 const hex=t=>[...String(t).normalize('NFC')].map(c=>(map.get(c)??(c.charCodeAt(0)>=32&&c.charCodeAt(0)<127?c.charCodeAt(0):63)).toString(16).padStart(2,'0')).join('');
 const ctx=document.createElement('canvas').getContext('2d');let lines=[],y=H-margin;
 function page(){if(lines.length)pages.push(lines.join('\n'));lines=[];y=H-margin;}
 // Wrap styled runs together, preserving inline emphasis and paragraph boundaries.
 function rich(runs,size=13){
  const width=W-2*margin;let line=[],used=0,pending=null;
  const measure=(t,font)=>{ctx.font=`${font>=3?'italic ':''}${font===2||font===4?'bold ':''}${size}px Arial`;return ctx.measureText(t).width;};
  function emit(){if(!line.length)return;if(y<margin+size)page();let x=margin;for(const r of line){lines.push(`BT /F${r.font} ${size} Tf 1 0 0 1 ${x.toFixed(3)} ${y} Tm <${hex(r.t)}> Tj ET`);x+=r.w;}y-=size*1.48;line=[];used=0;}
  function push(t,font){const w=measure(t,font);const prev=line[line.length-1];if(prev&&prev.font===font){prev.t+=t;prev.w+=w;}else line.push({t,font,w});used+=w;}
  // Group adjacent styled fragments into words so inline emphasis does not create false spaces.
  let word=[];function flushWord(){if(!word.length)return;const w=word.reduce((n,r)=>n+measure(r.t,r.font),0);const sw=pending&&line.length?measure(' ',pending.font):0;if(line.length&&used+sw+w>width)emit();if(pending&&line.length)push(' ',pending.font);pending=null;for(const r of word){if(w>width){for(const c of r.t){if(line.length&&used+measure(c,r.font)>width)emit();push(c,r.font);}}else push(r.t,r.font);}word=[];}
  for(const r of runs){for(const t of r.t.normalize('NFC').split(/(\s+)/)){if(!t)continue;if(/^\s+$/.test(t)){flushWord();pending={font:r.font};}else word.push({t,font:r.font});}}flushWord();emit();y-=size*.45;
 }
 function text(t,size=13,bold=false){for(const paragraph of String(t||'').split(/\n/))rich([{t:paragraph,font:bold?2:1}],size);}
 function articleText(a){
  if(!a.html){text(a.text||'');return;}
  const d=parseArticleHTML(cleanHTML(a.html,'embedded',a.url));
  if(!d.body.textContent.trim()){text(a.text||'');return;}
  let runs=[],size=13;const blocks=new Set('P DIV SECTION ARTICLE BLOCKQUOTE UL OL LI PRE TABLE THEAD TBODY TFOOT TR FIGURE FIGCAPTION CAPTION H1 H2 H3 H4 H5 H6'.split(' '));
  function flush(){if(runs.some(r=>r.t.trim()))rich(runs,size);runs=[];}
  function walk(n,bold=false,italic=false){if(n.nodeType===3){runs.push({t:n.nodeValue,font:bold?(italic?4:2):(italic?3:1)});return;}if(n.nodeType!==1)return;const tag=n.tagName;if(tag==='BR'||tag==='HR'){flush();return;}if(tag==='IMG')return;const block=blocks.has(tag),heading=/^H[1-6]$/.test(tag),oldSize=size;if(block)flush();if(heading)size=tag==='H1'?19:16;if(tag==='LI')runs.push({t:'- ',font:1});for(const child of n.childNodes)walk(child,bold||heading||['B','STRONG','TH'].includes(tag),italic||['I','EM'].includes(tag));if(tag==='TD'||tag==='TH')runs.push({t:'   ',font:1});if(block)flush();size=oldSize;}
  for(const n of d.body.childNodes)walk(n);flush();
 }
 text(custom||(en?'MY WEEKLY':'MÓJ TYGODNIK'),30,true);text((en?'Edition ':'Wydanie ')+issue+' · '+displayIssueDate(date),18);text(editionCount(arr.length,en)+' · '+arr.reduce((n,a)=>n+readingMinutes(a),0)+' min');text(editionRange(arr,lang),12);page();text(en?'Table of contents':'Spis treści',24,true);arr.forEach((a,i)=>{text(`${i+1}. ${a.title}`,14,true);text([a.author,a.source,readingMinutes(a)+" min"].filter(Boolean).join(" · "),11)});page();
 arr.forEach((a,i)=>{text(`${i+1}. ${a.title}`,23,true);text([a.author,formatPublished(a.published),readingMinutes(a)+' min'].filter(Boolean).join(' · '),11);articleText(a);if(safeHTTPURL(a.url))text((en?'Source: ':'Źródło: ')+safeHTTPURL(a.url),10);page();});
 const objs=['',''];const add=s=>(objs.push(s),objs.length);const encId=add(`<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 ${names.split(' ').map(n=>'/'+n).join(' ')}] >>`);const mappings=[...Array.from({length:95},(_,i)=>[i+32,i+32]),...[...chars].map((c,i)=>[128+i,c.charCodeAt(0)])];const cmap='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /LocalUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n'+[mappings.slice(0,95),mappings.slice(95)].map(m=>m.length+' beginbfchar\n'+m.map(([a,b])=>`<${a.toString(16).padStart(2,'0')}> <${b.toString(16).padStart(4,'0')}>`).join('\n')+'\nendbfchar').join('\n')+'\nendcmap\nCMapName currentdict /CMap defineresource pop\nend end';const stream=s=>`<< /Length ${s.length} >>\nstream\n${s}\nendstream`;const uni=add(stream(cmap));const f1=add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding ${encId} 0 R /ToUnicode ${uni} 0 R >>`),f2=add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding ${encId} 0 R /ToUnicode ${uni} 0 R >>`);const f3=add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding ${encId} 0 R /ToUnicode ${uni} 0 R >>`),f4=add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding ${encId} 0 R /ToUnicode ${uni} 0 R >>`);const ids=pages.map((s,i)=>{const c=add(stream(s+`\nBT /F1 10 Tf 1 0 0 1 285 25 Tm (${i+1}) Tj ET`));return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >> >> /Contents ${c} 0 R >>`)});objs[0]='<< /Type /Catalog /Pages 2 0 R >>';objs[1]=`<< /Type /Pages /Count ${ids.length} /Kids [${ids.map(i=>i+' 0 R').join(' ')}] >>`;let out='%PDF-1.4\n',offsets=[0];objs.forEach((o,i)=>{offsets.push(out.length);out+=`${i+1} 0 obj\n${o}\nendobj\n`});const x=out.length;out+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;return new File([out],`Tygodnik-${issue}-${date}.pdf`,{type:'application/pdf'});
}

// Compact add and settings panels; all content and backups remain local.
function uiText(pl,en){return language==='en'?en:pl}
const panelIcons={book:'<path d="M12 5v16M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2z"/>',shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 3M19 16a8 8 0 0 1-13 3l-2-3"/>',file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',edit:'<path d="M12 20H4V4h10M10 14l1-4 8-8 3 3-8 8-4 1z"/>'};
function panelIcon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${panelIcons[name]}</svg>`}
function panelHeading(icon,pl,en){return `<h3 class="recent-heading panel-heading">${panelIcon(icon)}<span>${uiText(pl,en)}</span></h3>`}
function renderAdd(){main.innerHTML=`<h2>${uiText('Dodaj artykuł','Add article')}</h2><article class="settings-panel">${panelHeading('file','Import artykułów','Import articles')}<label class="file-trigger panel-button">${panelIcon('upload')}<span>${uiText('Wybierz pliki JSON','Choose JSON files')}</span><input type="file" multiple accept=".json,application/json" data-change="import-articles" aria-label="${uiText('Wybierz pliki JSON','Choose JSON files')}"></label><p class="panel-note">${uiText('Możesz wybrać kilka plików jednocześnie. Duplikaty zostaną pominięte.','Select multiple files at once. Duplicates will be skipped.')}</p><div id="import-result" role="status" aria-live="polite"></div></article><details class="manual-add"><summary>${panelIcon('edit')}<span>${uiText('Dodaj ręcznie','Add manually')}</span><svg class="manual-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="manual-fields"><label>${uiText('Tytuł','Title')}<input id="title"></label><label>${uiText('Adres źródła','Source URL')}<input id="url"></label><label>${uiText('Kategoria','Category')}<input id="category"></label><label>${uiText('Treść','Content')}<textarea id="text" rows="12"></textarea></label><button class="panel-button" data-action="save-article">${uiText('Zapisz artykuł','Save article')}</button></div></details>`}
let storageState='checking', storageTask=null, storageRequested=false;
function paintStorageStatus(){const el=$('storage-status');if(!el)return;const labels={checking:['Sprawdzanie stanu pamięci…','Checking storage…'],granted:['Trwała pamięć aktywna','Persistent storage active'],notgranted:['Trwała pamięć nie została przyznana','Persistent storage not granted'],unsupported:['Przeglądarka nie udostępnia informacji o trwałej pamięci','Persistent storage status unavailable'],error:['Nie udało się sprawdzić stanu pamięci','Unable to check storage status']};const pair=labels[storageState];el.textContent=uiText(...pair);el.dataset.state=storageState;}
async function refreshStorageStatus(request=false){if(storageTask){await storageTask;paintStorageStatus();return;}storageTask=(async()=>{try{const storage=navigator.storage;if(typeof storage?.persisted!=='function'){storageState='unsupported';return;}let granted=await storage.persisted();if(!granted&&request&&!storageRequested&&typeof storage.persist==='function'){storageRequested=true;try{await storage.persist()}catch{}granted=await storage.persisted();}storageState=granted?'granted':'notgranted';}catch{storageState='error'}finally{paintStorageStatus()}})();try{await storageTask}finally{storageTask=null}}
// Set at release time only after checking the exact signed file.
const reviewedShortcutSHA256='511debe8546e8ee8994e704d85353957170c45e40e66a1475f3335c4c3d06b3d';
function guidePanel(){
 return `<article class="settings-panel">${panelHeading('book','Instrukcja obsługi','User guide')}
 <button type="button" class="panel-button" data-action="download-guide">${panelIcon('download')}${uiText('Pobierz instrukcję PDF','Download PDF guide')}</button>
 <p class="panel-note" id="guide-status" role="status" aria-live="polite"></p></article>`;
}
async function downloadGuide(){
 const button=document.querySelector('[data-action="download-guide"]'),status=$('guide-status');
 if(!button||button.disabled||!status)return;
 const name=uiText('Mój Tygodnik - Instrukcja.pdf','My Weekly - Guide.pdf');
 button.disabled=true;
 status.textContent=uiText('Pobieranie…','Downloading…');
 try{
  // GitHub Pages can serve either composed or decomposed Polish filenames.
  for(const path of new Set([name.normalize('NFD'),name.normalize('NFC')])){
   const response=await fetch(new URL(path,document.baseURI),{credentials:'same-origin',mode:'same-origin'});
   if(!response.ok)continue;
   const pdf=await response.blob();
   if(await pdf.slice(0,5).text()!=='%PDF-')continue;
   if(!status.isConnected)return;
   download(new File([pdf],name,{type:'application/pdf'}));
   status.textContent=uiText('Jeśli otworzy się podgląd, wybierz Udostępnij › Zachowaj w Plikach.','If a preview opens, tap Share › Save to Files.');
   return;
  }
  throw Error('PDF unavailable');
 }catch{
  status.textContent=uiText('Nie udało się pobrać instrukcji. Sprawdź połączenie i spróbuj ponownie.','Could not download the guide. Check your connection and try again.');
 }finally{button.disabled=false}
}
function shortcutPanel(){
 if(!/^[a-f0-9]{64}$/.test(reviewedShortcutSHA256))return '';
 return `<article class="settings-panel">${panelHeading('download','Skrót Apple','Apple Shortcut')}
 <p class="panel-note">${uiText('Zapisuj artykuły z Safari na iPhonie i iPadzie.','Save articles from Safari on iPhone and iPad.')}</p>
 <button type="button" class="panel-button" data-action="download-shortcut">${panelIcon('download')}${uiText('Pobierz Skrót Apple','Download Apple Shortcut')}</button>
 <p class="panel-note" id="shortcut-status" role="status" aria-live="polite"></p>
 <details><summary>${uiText('Jak używać skrótu','How to use the shortcut')}</summary><ol>
 <li>${uiText('Otwórz pobrany plik w aplikacji Pliki, sprawdź czynności i wybierz „Dodaj skrót”.','Open the download in Files, review its actions and tap Add Shortcut.')}</li>
 <li>${uiText('W Safari otwórz artykuł i wybierz skrót w menu udostępniania. Zapisz plik JSON.','Open an article in Safari and select the shortcut in the share sheet. Save the JSON file.')}</li>
 <li>${uiText('Wróć do aplikacji i wybierz Dodaj → Wybierz pliki JSON. Wskaż zapisany artykuł.','Return to the app and select Add → Choose JSON files. Select the saved article.')}</li>
 </ol></details></article>`;
}
async function downloadShortcut(){
 const b=document.querySelector('[data-action="download-shortcut"]'),status=$('shortcut-status');
 if(!b||b.disabled||!status||!/^[a-f0-9]{64}$/.test(reviewedShortcutSHA256))return;
 b.disabled=true;status.textContent=uiText('Sprawdzanie pliku…','Checking file…');
 try{
  const name='Moj-Tygodnik-3.0.shortcut';
  const r=await fetch('./'+name,{mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error();
  const bytes=await r.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  if(digest!==reviewedShortcutSHA256){status.textContent=uiText('Plik różni się od sprawdzonej wersji. Pobieranie przerwano.','The file differs from the reviewed version. Download cancelled.');return}
  if(!status.isConnected)return;
  download(new File([bytes],name,{type:'application/octet-stream'}));
  status.textContent=uiText('Otwórz pobrany plik w aplikacji Pliki i wybierz „Dodaj skrót”.','Open the downloaded file in Files and tap Add Shortcut.');
 }catch{status.textContent=uiText('Nie udało się pobrać skrótu. Sprawdź połączenie i spróbuj ponownie.','Could not download the shortcut. Check your connection and try again.')}
 finally{b.disabled=false}
}

function readingOptions(){
 const row=(id,label,options,val)=>`<label class="pref">${label}<select id="${id}">${libraryOptions(options,val)}</select></label>`;
 return row('typeface',uiText('Krój pisma','Typeface'),[['classic','Georgia','Georgia'],['book','Palatino','Palatino'],['sans','Systemowy','System']],document.documentElement.dataset.face)
 +row('leading',uiText('Interlinia','Line spacing'),[['1.45','Zwarta','Compact'],['1.7','Standardowa','Standard'],['1.95','Luźna','Relaxed']],document.documentElement.dataset.leading)
 +row('appearance',uiText('Motyw','Theme'),[['light','Jasny','Light'],['dark','Ciemny','Dark'],['sepia','Sepia','Sepia'],['system','Systemowy','System']],localStorage.getItem('theme'));
}
document.addEventListener('change',e=>{
 const {id,value}=e.target;
 if(id==='appearance')setTheme(value);
 if(['typeface','leading'].includes(id)){localStorage.setItem(id,value);applyTypography()}
});
function privacyPanel(){
 const rows=[
 ['Na urządzeniu','On this device','Artykuły, wydania, postęp i ustawienia pozostają w pamięci przeglądarki. Aplikacja nie wymaga konta i nie zawiera reklam ani analityki.','Articles, editions, progress and settings stay in browser storage. The app has no accounts, ads or analytics.'],
 ['Połączenia z internetem','Network connections','GitHub Pages dostarcza aplikację, aktualizacje, instrukcję i skrót. GitHub zapisuje adresy IP odwiedzających w celach bezpieczeństwa. Przy imporcie artykułów i ręcznym wczytywaniu zdjęć serwery obrazów mogą otrzymać Twój adres IP i adres żądanego obrazu. Otwarcie linku prowadzi do zewnętrznej strony.','GitHub Pages hosts the app, updates, PDF guide and shortcut. GitHub logs visitor IP addresses for security. When you import articles or load images, image hosts may receive your IP and the requested image URL. Links open external sites.'],
 ['Skrót i eksport','Shortcut and export','Skrót odczytuje otwartą stronę Safari i zapisuje jej treść oraz pełny adres w JSON. Sprawdź adres przed udostępnieniem. Pliki zapisane w chmurze lub wysłane do Kindle podlegają zasadom wybranej usługi. Kopia zapasowa nie jest szyfrowana.','The shortcut reads the open Safari page and saves its content and full URL in JSON. Check the URL before sharing. Your provider’s terms apply to cloud storage and Kindle. Backups are unencrypted.'],
 ['Usuwanie','Deletion','Artykuły i wydania usuwa się osobno. Wyczyszczenie danych witryny może usunąć całą lokalną bibliotekę. Pobrane pliki i kopie usuń oddzielnie.','Delete articles and editions separately. Clearing site data can erase your local library. Delete downloaded files and backups separately.']];
 return `<article class="settings-panel"><details class="privacy"><summary>${panelIcon('shield')}${uiText('Prywatność','Privacy')}</summary>${rows.map(([a,b,c,d])=>`<p><strong>${uiText(a,b)}</strong><br>${uiText(c,d)}</p>`).join('')}<a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">${uiText('Polityka prywatności GitHub','GitHub Privacy Statement')}</a></details></article>`;
}
function renderSettings(){main.innerHTML=`<h2>${uiText('Ustawienia','Settings')}</h2><article class="settings-panel">${panelHeading('book','Czytanie','Reading')}<label class="size-label">${uiText('Rozmiar czcionki','Font size')} <output id="settings-value">${size} px</output><input id="settings-size" type="range" min="14" max="30" value="${size}" data-input="font-size"></label>${readingOptions()}<button class="panel-button" data-action="reset-reading">${uiText('Przywróć domyślne ustawienia czytania','Restore default reading settings')}</button></article>${shortcutPanel()}${guidePanel()}<article class="settings-panel">${panelHeading('shield','Kopia zapasowa','Backup')}<button class="panel-button" id="backup-export" data-action="backup">${panelIcon('download')}${uiText('Utwórz pełną kopię','Create full backup')}</button><label class="file-trigger panel-button">${panelIcon('upload')}<span>${uiText('Przywróć kopię','Restore backup')}</span><input type="file" accept=".json,application/json" id="backup-import" data-change="restore-backup" aria-label="${uiText('Przywróć kopię','Restore backup')}"></label><p class="panel-note">${uiText('Artykuły, archiwum wydań (EPUB/PDF), postęp czytania i ustawienia w jednym pliku. Plik nie jest szyfrowany. Zapisz go w iCloud Drive lub na urządzeniu.','Articles, edition archive (EPUB/PDF), reading progress and settings in one file. The file is not encrypted. Save it to iCloud Drive or your device.')}</p><p id="backup-status" role="status" aria-live="polite"></p><button id="backup-save" class="panel-button" data-action="save-backup" hidden>${panelIcon('download')}${uiText('Zapisz lub udostępnij kopię','Save or share backup')}</button></article><article class="settings-panel">${panelHeading('database','Pamięć lokalna','Local storage')}<p id="storage-status" role="status" aria-live="polite"></p><p class="panel-note">${uiText('Artykuły są przechowywane lokalnie. Trwała pamięć nie zastępuje kopii zapasowej.','Articles are stored locally. Persistent storage does not replace a backup.')}</p></article><article class="settings-panel">${panelHeading('refresh','Aktualizacje','Updates')}<p>1.5.2</p><button class="panel-button" data-action="updates">${uiText('Sprawdź aktualizacje','Check for updates')}</button><p id="update-status" role="status" aria-live="polite"></p></article>${privacyPanel()}`;paintStorageStatus();refreshStorageStatus(false);backupControls()}

// The CSP disallows inline event handlers; only these explicit actions are dispatched.
const actions={
 resume:()=>read(main.querySelector('.resume').dataset.id),
 'download-guide':()=>downloadGuide(),
 'download-shortcut':()=>downloadShortcut(),
 back:()=>goBack(),'language-pl':()=>setLanguage('pl'),'language-en':()=>setLanguage('en'),
 'theme-light':()=>setTheme('light'),'theme-dark':()=>setTheme('dark'),
 'show-home':()=>show('home'),'show-library':()=>show('library'),'show-add':()=>show('add'),'show-paper':()=>show('paper'),'show-archive':()=>show('archive'),'show-settings':()=>show('settings'),
 'font-minus':()=>changeReaderSize(-1),'font-plus':()=>changeReaderSize(1),'reset-reading':()=>resetReading(),
 backup:()=>backup(),'save-backup':()=>savePreparedBackup(),updates:()=>checkUpdates(),
 'export-epub':()=>exportPaper(),'export-pdf':()=>exportPaper('pdf'),
 'save-article':()=>save({title:$('title').value,url:$('url').value,category:$('category').value,text:$('text').value})
};
document.addEventListener('click',e=>{const b=e.target.closest?.('button[data-action]');if(!b||b.disabled)return;const key=b.dataset.action;if(!Object.prototype.hasOwnProperty.call(actions,key))return;try{Promise.resolve(actions[key]()).catch(x=>msg(x.message))}catch(x){msg(x.message)}});
document.addEventListener('change',e=>{if(e.target.dataset.change==='import-articles')importFile(e.target,false);else if(e.target.dataset.change==='restore-backup')restoreBackup(e.target)});
document.addEventListener('input',e=>{if(e.target.dataset.input==='font-size')settingsSize(e.target.value)});
