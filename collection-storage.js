/* Large payload storage: immutable IndexedDB records + a small, atomically published
   localStorage index. No pointer is published before its payload is written and verified. */
(function(){
'use strict';
const KEY='violets-storybook-v1',DB='violets-storybook-payloads-v1',STORE='payloads',MARK='_vlPayloads',VERSION=1;
let observed=null,loaded=false,busy=false,dbPromise=null,memo=new Map(),warning='';
const image=v=>typeof v==='string'&&/^data:image\/(?:jpeg|png|gif|webp|avif);base64,/i.test(v);
const key=(kind,id)=>JSON.stringify([kind,String(id)]);
const fail=msg=>new Error(msg);
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||fail('读取收藏数据库失败'))});
const done=t=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>{try{t.abort()}catch{}reject(fail('收藏数据库操作超时，未发布新索引。'))},30000);t.oncomplete=()=>{clearTimeout(timer);resolve()};t.onabort=t.onerror=()=>{clearTimeout(timer);reject(t.error||fail('收藏数据库写入失败'))}});
function db(){
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1);let abandoned=false;
  const timeout=setTimeout(()=>{abandoned=true;reject(fail('收藏数据库打开超时，请关闭其他收藏馆页面后重试。'))},15000);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'})};
  r.onsuccess=()=>{clearTimeout(timeout);if(abandoned){r.result.close();return}const d=r.result;d.onversionchange=()=>{d.close();dbPromise=null};resolve(d)};
  r.onerror=()=>{clearTimeout(timeout);reject(r.error||fail('无法打开收藏数据库'))};
  r.onblocked=()=>{clearTimeout(timeout);abandoned=true;reject(fail('请关闭其他收藏馆页面后重试数据库操作。'))};
 }).catch(e=>{dbPromise=null;throw e});return dbPromise;
}
function equal(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
function fresh(){return 'p-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2))}
function pack(source){
 const assets=Object.assign(Object.create(null),source.coverAssets||{}),refs=new Map(Object.entries(assets).map(([id,val])=>[val,id]));
 const story=s=>{const v=s.coverUrl||s.cover||'';if(!image(v))return s;let id=refs.get(v);if(!id){id='cover-'+fresh();assets[id]=v;refs.set(v,id)}return {...s,cover:'cover-ref:'+id,coverUrl:''}};
 const out={...source,coverAssets:assets,stories:(source.stories||[]).map(story),books:(source.books||[]).map(story),tracks:(source.tracks||[]).map(({file,blobUrl,...metadata})=>metadata)};
 delete out[MARK];return out;
}
// Enumerate payloads without changing the live collection. The same logical keys
// are used on hydration, so missing or mismatched records can never yield empty text.
function plan(source,stage){
 const out={...source,coverAssets:{...(source.coverAssets||{})}},refs=Object.create(null),next=new Map(),writes=[];
 function move(k,value,apply){
  const old=memo.get(k);let rec=old&&equal(old.value,value)?old:null;
  if(!rec&&stage){rec={id:fresh(),key:k,value:structuredClone(value),createdAt:Date.now()};writes.push(rec)}
  if(!rec)return;
  refs[k]=rec.id;next.set(k,rec);apply(rec.id);
 }
 out.stories=(source.stories||[]).map(s=>{const row={...s},data={};for(const f of ['body','raw','history'])if(Object.hasOwn(row,f))data[f]=row[f];
  if(Object.keys(data).length)move(key('story',s.id),data,()=>{for(const f of Object.keys(data))delete row[f]});return row});
 for(const [id,value] of Object.entries(out.coverAssets))if(image(value))move(key('cover',id),value,ref=>{out.coverAssets[id]='idb:'+ref});
 for(const [kind,field] of [['characters','avatar'],['series','avatar'],['playlists','cover']]){
  if(!Array.isArray(source[kind]))continue;out[kind]=source[kind].map(s=>{const row={...s};if(image(row[field]))move(key(kind,s.id),row[field],()=>{delete row[field]});return row})
 }
 out[MARK]={version:VERSION,refs};return {out,next,writes};
}
async function getMany(ids){
 if(!ids.length)return [];
 const d=await db(),tx=d.transaction(STORE,'readonly'),end=done(tx),s=tx.objectStore(STORE);
 const p=Promise.all(ids.map(id=>request(s.get(id))));const [rows]=await Promise.all([p,end]);return rows;
}
async function writeRecords(rows){
 if(!rows.length)return;
 const d=await db(),tx=d.transaction(STORE,'readwrite'),end=done(tx),s=tx.objectStore(STORE);
 try{for(const row of rows)s.add(row)}catch(e){try{tx.abort()}catch{}await end.catch(()=>{});throw e}
 await end;
 const check=await getMany(rows.map(r=>r.id));
 if(check.length!==rows.length||check.some((r,i)=>!r||r.id!==rows[i].id||r.key!==rows[i].key||!equal(r.value,rows[i].value)))throw fail('收藏数据校验失败，旧收藏未更改。');
}
async function deleteRecords(ids){
 if(!ids.length)return;const d=await db(),tx=d.transaction(STORE,'readwrite'),end=done(tx),s=tx.objectStore(STORE);
 for(const id of ids)s.delete(id);await end;
}
function verifyCurrent(){if(!loaded)throw fail('收藏尚未加载');if(localStorage.getItem(KEY)!==observed)throw fail('另一页面已修改收藏，请先复制未保存文字，再关闭其他页面并刷新。')}
function publish(p){verifyCurrent();const raw=JSON.stringify(p.out);localStorage.setItem(KEY,raw);observed=raw;memo=p.next}
function saveSync(packed){
 if(busy)throw fail('另一项收藏操作正在保存，请稍后重试。');
 verifyCurrent();publish(plan(packed,false));return true;
}
async function save(packed,options={}){
 if(busy)throw fail('另一项收藏操作正在保存，请稍后重试。');
 verifyCurrent();busy=true;let p,committed=false,hookStarted=false;
 try{
  p=plan(packed,true);
  // Bounded transactions and verification: never materialize a whole library twice.
  for(let i=0;i<p.writes.length;i+=8){await writeRecords(p.writes.slice(i,i+8));options.progress?.(Math.min(i+8,p.writes.length),p.writes.length)}
  verifyCurrent();
  if(options.beforeCommit){hookStarted=true;options.beforeCommit()}
  publish(p);committed=true;return true;
 }catch(e){
  if(hookStarted&&!committed)try{options.rollback?.()}catch(rollback){console.error('恢复独立设置失败',rollback)}
  // Newly allocated IDs belong only to this failed operation; no existing payload is deleted.
  if(p&&!committed)await deleteRecords(p.writes.map(r=>r.id)).catch(console.warn);
  throw e;
 }finally{busy=false}
}
async function hydrate(data){
 const marker=data[MARK];if(!marker)return data;
 if(marker.version!==VERSION||!marker.refs||typeof marker.refs!=='object'||Array.isArray(marker.refs))throw fail('收藏索引格式不受支持，未改动任何数据。');
 const refs=Object.entries(marker.refs),records=[];
 for(let i=0;i<refs.length;i+=16)records.push(...await getMany(refs.slice(i,i+16).map(x=>x[1])));
 const stories=new Map((data.stories||[]).map(s=>[String(s.id),s]));
 for(let i=0;i<refs.length;i++){
  const [k,id]=refs[i],record=records[i];if(!record||record.id!==id||record.key!==k)throw fail('收藏资源缺失或校验失败，请保留网站数据并尝试从完整备份恢复。');
  const [kind,entity]=JSON.parse(k),v=record.value;
  if(kind==='story'){const row=stories.get(entity);if(!row||!v||typeof v!=='object')throw fail('番外存储索引失效');for(const f of ['body','raw','history'])if(Object.hasOwn(v,f))row[f]=structuredClone(v[f])}
  else if(kind==='cover'){if(!Object.hasOwn(data.coverAssets||{},entity)||data.coverAssets[entity]!=='idb:'+id||!image(v))throw fail('封面存储索引失效');data.coverAssets[entity]=v}
  else if(['characters','series','playlists'].includes(kind)){const row=data[kind]?.find(x=>String(x.id)===entity);if(!row||!image(v))throw fail('图片存储索引失效');row[kind==='playlists'?'cover':'avatar']=v}
  else throw fail('收藏资源类型不受支持');
  memo.set(k,record);
 }
 delete data[MARK];return data;
}
async function load(){
 observed=localStorage.getItem(KEY);loaded=true;memo=new Map();
 if(observed===null)return null;
 let data;try{data=JSON.parse(observed)}catch{throw fail('收藏索引无法读取，请勿清除网站数据。')}
 if(!data||!Array.isArray(data.stories)||!Array.isArray(data.series))throw fail('收藏索引格式异常，未覆盖原数据。');
 const old=!data[MARK];data=await hydrate(data);verifyCurrent();
 const packed=pack(data);
 if(old||plan(packed,true).writes.length){
  try{await save(packed);data=packed}catch(e){warning='大容量存储迁移暂未完成，旧收藏仍保留：'+(e.message||e.name);console.warn(warning)}
 }
 return data;
}
// Only the current published reference set is authoritative. Recent orphaned
// records may be a different tab's staged write; never collect those.
async function garbage(){
 verifyCurrent();const d=await db(),t=d.transaction(STORE,'readonly'),end=done(t),s=t.objectStore(STORE),active=new Set([...memo.values()].map(r=>r.id)),cutoff=Date.now()-86400000,result=[];
 await Promise.all([new Promise((resolve,reject)=>{const r=s.openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c){resolve();return}const v=c.value;if(!active.has(v.id)&&v.createdAt<cutoff)result.push({id:v.id,bytes:new TextEncoder().encode(JSON.stringify(v.value)).length});c.continue()}}),end]);
 verifyCurrent();return result;
}
async function cleanGarbage(ids){
 if(busy)throw fail('收藏正在保存，暂不能清理。');busy=true;
 try{const safe=await garbage(),allowed=new Set(safe.map(r=>r.id));verifyCurrent();await deleteRecords(ids.filter(id=>allowed.has(id)))}finally{busy=false}
}
window.VioletCollection={load,save,saveSync,pack,garbage,cleanGarbage,get warning(){return warning},get busy(){return busy},get observed(){return observed}};
})();
