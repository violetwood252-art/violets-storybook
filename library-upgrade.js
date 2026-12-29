/* Violet's Storybook · collection extension. The original collection remains in its existing storage slot. */
(()=>{
'use strict';
const DB='violet-storybook-books-v1', RICH=KEY+'-rich-chat-v1', DRAFT=KEY+'-draft-';
const MAX_LINE=8*1024*1024, MAX_IMPORT=1024*1024*1024;
const dialog=$('#readerDialog'), B=()=>state.books||(state.books=[]), S=()=>state.stars||(state.stars=[]);
let dbPromise,session=null,job=0,activeWorker=null,importBusy=false,backupBusy=false,bookListSeq=0;
const bytes=x=>new TextEncoder().encode(typeof x==='string'?x:JSON.stringify(x)).length;
const human=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_.-]{1,150}$/.test(id)&&!['__proto__','constructor','prototype','.','..'].includes(id);
const bookBy=id=>B().find(b=>b.id===id);
const bookDataId=b=>b?.chapterStorageId||b?.id;
const resolveBookData=id=>bookDataId(bookBy(id))||id;
let publishingBookUpdate=false;
const basePersist=persist;
persist=function(msg){
 if(!publishingBookUpdate){
   try{const saved=JSON.parse(localStorage.getItem(KEY)||'{}'),current=new Map((saved.books||[]).map(b=>[b.id,b]));
     if(B().some(b=>current.has(b.id)&&(bookDataId(current.get(b.id))!==bookDataId(b)||!bookSourcePolicyMatches(current.get(b.id),b)||(current.get(b.id).chapterCount!==b.chapterCount)||Number(current.get(b.id).bodyRevision||0)!==Number(b.bodyRevision||0)))){toast('另一页面已更新藏书或清理设置，请刷新后再保存。若有未保存文字，请先复制。');return false}
   }catch{}
 }
 return basePersist(msg);
};
function bookDB(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>{const db=req.result;for(const name of ['chapters','toc']){const store=db.createObjectStore(name,{keyPath:['bookId','number']});store.createIndex('bookId','bookId')}};
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null};resolve(db)};
    req.onerror=()=>{dbPromise=null;reject(req.error)};
    req.onblocked=()=>toast('请关闭其他收藏馆页面后重试数据库操作。');
  });
  return dbPromise;
}
function req(r){return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function done(tx){return new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(tx.error||Error('数据库写入失败'))})}
async function writeChapters(rows){
  const db=await bookDB(),tx=db.transaction(['chapters','toc'],'readwrite'),end=done(tx),c=tx.objectStore('chapters'),t=tx.objectStore('toc');
  for(const row of rows){c.put(row);t.put({bookId:row.bookId,number:row.number,title:row.title,words:row.words,date:row.date,excerpt:row.excerpt})}
  await end;
  for(const row of rows)chapterCache.delete(row.bookId+'#'+row.number);
}
const chapterCache=new Map();
async function chapter(id,n){
  id=resolveBookData(id);const key=id+'#'+n;if(chapterCache.has(key)){const value=chapterCache.get(key);chapterCache.delete(key);chapterCache.set(key,value);return value}
  const db=await bookDB(),row=await req(db.transaction('chapters').objectStore('chapters').get([id,n]));
  if(row){chapterCache.set(key,row);while(chapterCache.size>3)chapterCache.delete(chapterCache.keys().next().value)}return row;
}
async function toc(id){const db=await bookDB();return req(db.transaction('toc').objectStore('toc').index('bookId').getAll(resolveBookData(id)))}
async function physicalRows(id,first,last){const db=await bookDB();return req(db.transaction('chapters').objectStore('chapters').getAll(IDBKeyRange.bound([id,first],[id,last])))}
async function eraseBook(id){
  const db=await bookDB(),tx=db.transaction(['chapters','toc'],'readwrite'),end=done(tx);
  for(const name of ['chapters','toc'])tx.objectStore(name).delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
  await end;
  for(const k of chapterCache.keys())if(k.startsWith(id+'#'))chapterCache.delete(k);
}
async function* lines(file,maxLine=MAX_LINE){
  const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest='',line=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;rest+=value;
      let i;while((i=rest.indexOf('\n'))>=0){const next=rest.slice(0,i);rest=rest.slice(i+1);if(next.length>maxLine)throw Error('第 '+(line+1)+' 行过大');yield [++line,next.replace(/\r$/,'')]}
      if(rest.length>maxLine)throw Error('聊天记录单行超过大小上限');
    }
    if(rest.length>maxLine)throw Error('聊天记录单行超过大小上限');if(rest.trim())yield [++line,rest];
  }finally{await reader.cancel().catch(()=>{})}
}
// Clean only explicitly chosen, complete source tags; no regex supplied by the user is executed.
const THINKING_TAGS=['thinking','think','reasoning'];
const TAG_NAME=/^[\p{L}_][\p{L}\p{N}_.:-]{0,63}$/u;
function normalizeCleanTags(input){
 const parts=Array.isArray(input)?input:String(input||'').split(/[,，、;；\s]+/u);
 const tags=[...new Set(parts.map(value=>String(value).trim().replace(/^<([^<>]+)>$/u,'$1').toLowerCase()).filter(Boolean))];
 if(tags.length>32||tags.some(tag=>!TAG_NAME.test(tag)))throw Error('请输入最多 32 个标签名称，用逗号分隔，例如 details, memory；不要输入正则或 HTML 属性。');
 return tags;
}
function bookCleanTags(b){try{return normalizeCleanTags(b?.cleanTags||[])}catch{return []}}
function bookSourcePolicyMatches(a,b){return (a?.thinking||'hide')===(b?.thinking||'hide')&&JSON.stringify(bookCleanTags(a).sort())===JSON.stringify(bookCleanTags(b).sort())}
function cleanTagStats(){return {cleaned:0,unclosed:0,removedChars:0,fieldsRemoved:0,examples:[]}}
function stripTaggedBlocks(text,names,stats){
 const value=String(text??''),selected=new Set(names);if(!selected.size||!value.includes('<'))return value;
 // Match tag names exactly, including custom Unicode names. Skip code fences, inline code,
 // HTML comments and raw-text examples; never parse attributes as independent tags.
 const tokens=/(^[ \t]{0,3}(`{3,}|~{3,})[^\r\n]*(?=\r?$))|(`+)|<!--|<(\/?)([\p{L}_][\p{L}\p{N}_.:-]*)(?=[\s/>])/gmu;
 let m,stack=[],from=0,out='',start=0,invalid=false;
 const addInvalid=()=>{if(stats)stats.unclosed=(stats.unclosed||0)+1};
 const removed=(a,b,tag)=>{
   out+=value.slice(from,a);from=b;
   if(stats){stats.cleaned=(stats.cleaned||0)+1;let count=0;for(const ch of value.slice(a,b))count++;stats.removedChars=(stats.removedChars||0)+count;
     if(Array.isArray(stats.examples)&&stats.examples.length<3)stats.examples.push({tag,text:value.slice(a,Math.min(b,a+200)),truncated:b-a>200})}
 };
 while((m=tokens.exec(value))){
   if(m[2]){
     const fence=m[2],closing=/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*(?=\r?$)/gm;closing.lastIndex=tokens.lastIndex;let end;
     while((end=closing.exec(value)))if(end[1][0]===fence[0]&&end[1].length>=fence.length)break;
     tokens.lastIndex=end?closing.lastIndex:value.length;continue;
   }
   if(m[3]){
     // Match the same backtick run within this paragraph. An unclosed example is retained.
     const inline=/`+|\r?\n[ \t]*\r?\n/g;inline.lastIndex=tokens.lastIndex;let end;
     while((end=inline.exec(value)))if(end[0][0]!=='`'||end[0].length===m[3].length)break;
     tokens.lastIndex=end?inline.lastIndex:value.length;continue;
   }
   if(m[0]==='<!--'){const end=value.indexOf('-->',tokens.lastIndex);tokens.lastIndex=end<0?value.length:end+3;continue}
   let escapes=0;for(let i=m.index-1;i>=0&&value[i]==='\\';i--)escapes++;if(escapes%2)continue;
   // Read the whole tag with quoted attributes (including > or < inside quotes).
   let i=tokens.lastIndex,quote='',end=-1;
   for(;i<value.length;i++){const c=value[i];if(quote){if(c===quote)quote='';continue}if(c==='"'||c==="'"){quote=c;continue}if(c==='>'){end=i+1;break}if(c==='<')break}
   if(end<0){if(selected.has(m[5].toLowerCase())&&!m[4])addInvalid();if(stack.length)invalid=true;if(quote){tokens.lastIndex=value.length;break}tokens.lastIndex=Math.max(i,tokens.lastIndex);continue}
   const rest=value.slice(tokens.lastIndex,end-1),name=m[5].toLowerCase(),close=!!m[4],self=!close&&/\/\s*$/.test(rest);
   tokens.lastIndex=end;
   if(!selected.has(name)){
     // Literal HTML code/pre and raw-text containers can contain tag examples.
     if(!close&&!self&&['pre','code','textarea','script','style'].includes(name)){const ending=new RegExp('</'+name+'\\s*>','gi');ending.lastIndex=end;const literal=ending.exec(value);tokens.lastIndex=literal?ending.lastIndex:value.length}
     continue;
   }
   if(close){
     if(!stack.length)continue;
     if(rest.trim()||stack[stack.length-1]!==name){invalid=true;continue}
     const root=stack[0];stack.pop();
     if(!stack.length){if(invalid)addInvalid();else removed(start,end,root);invalid=false}
   }else if(self){continue}
   else{if(!stack.length){start=m.index;invalid=false}stack.push(name)}
 }
 if(stack.length)addInvalid();
 return out+value.slice(from);
}
function stripThinking(text,stats){return stripTaggedBlocks(text,THINKING_TAGS,stats)}
function removeThinkingFields(obj,stats){
 const drop=()=>{if(stats)stats.fieldsRemoved=(stats.fieldsRemoved||0)+1};
 function cleanExtra(value){
   if(Array.isArray(value))return value.map(cleanExtra);
   if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>{const keep=!/^reasoning(?:_|$)|^thinking(?:_|$)|^thoughts?$/i.test(key);if(!keep)drop();return keep}).map(([key,v])=>[key,cleanExtra(v)]));
   return value;
 }
 for(const field of ['thinking','reasoning'])if(Object.hasOwn(obj,field)){delete obj[field];drop()}
 if(obj.extra&&typeof obj.extra==='object')obj.extra=cleanExtra(obj.extra);
 if(Array.isArray(obj.swipe_info))obj.swipe_info=cleanExtra(obj.swipe_info);
 return obj;
}
// Operate on saved source strings only, before rendering or applying beautification.
function cleanSourceMessage(m,mode,tags,stats){
 const obj={...m},names=[...new Set([...(mode==='remove'?THINKING_TAGS:[]),...tags])],strip=v=>stripTaggedBlocks(v,names,stats);
 if(Array.isArray(obj.swipes)){obj.swipes=obj.swipes.map(strip);if(obj.swipes[obj.swipe_id]!==undefined)obj.mes=obj.swipes[obj.swipe_id];else obj.mes=strip(obj.mes)}
 else obj.mes=strip(obj.mes);
 if(mode==='remove')removeThinkingFields(obj,stats);
 return obj;
}
function cleanMessage(m,mode,stats,tags=[]){
 const obj={name:String(m.name||''),is_user:!!m.is_user,mes:String(m.mes??''),send_date:String(m.send_date||''),is_system:!!m.is_system};
 if(Array.isArray(m.swipes))obj.swipes=m.swipes.map(String);
 if(Number.isInteger(m.swipe_id))obj.swipe_id=m.swipe_id;
 if(m.extra&&typeof m.extra==='object')obj.extra=m.extra;
 if(Array.isArray(m.swipe_info))obj.swipe_info=m.swipe_info;
 if(typeof m.reasoning==='string')obj.reasoning=m.reasoning;
 if(typeof m.thinking==='string')obj.thinking=m.thinking;
 for(const k of ['title','gen_started','gen_finished','force_avatar','original_avatar'])if(m[k]!==undefined)obj[k]=m[k];
 return cleanSourceMessage(obj,mode,tags,stats);
}
function currentChapterText(row){return typeof row.revisedText==='string'?row.revisedText:row.message.mes}
function currentChapterMessage(row){
 const m={...row.message,mes:currentChapterText(row)};
 if(typeof row.revisedText==='string'){
   const cleanDisplay=extra=>{if(!extra||typeof extra!=='object')return extra;const result={...extra};delete result.display_text;delete result.token_count;return result};
   if(m.extra)m.extra=cleanDisplay(m.extra);
   if(Array.isArray(m.swipes)&&m.swipes.length){
     m.swipe_id=Number.isInteger(m.swipe_id)&&m.swipe_id>=0&&m.swipe_id<m.swipes.length?m.swipe_id:Math.max(0,m.swipes.indexOf(row.message.mes));
     m.swipes=[...m.swipes];m.swipes[m.swipe_id]=m.mes;
     if(Array.isArray(m.swipe_info)){m.swipe_info=[...m.swipe_info];const info=m.swipe_info[m.swipe_id];if(info)m.swipe_info[m.swipe_id]={...info,extra:cleanDisplay(info.extra)}}
   }
 }
 return m;
}
function chapterMetrics(row,mode){const text=readingText(currentChapterMessage(row),mode);row.excerpt=plain(text).slice(0,100);row.words=plain(text).replace(/\s/g,'').length;return row}
function reviseChapter(row,text,mode){
 const result={...row};const prior=currentChapterText(row);delete result.draftText;
 if(text!==prior){result.previousText=prior;if(text===row.message.mes)delete result.revisedText;else result.revisedText=text}
 return chapterMetrics(result,mode);
}
function readingText(m,mode){return mode==='keep'?m.mes:stripThinking(m.mes)}
function titleOf(t,n){const m=String(t).match(/^\s{0,3}#{1,6}\s+([^\n]+)|<!--\s*\[?opening_title::\s*([^\n<>]+?)\s*-->/m);return (m?.[1]||m?.[2]||'第 '+n+' 章').trim().slice(0,120)}
function chapterDisplay(n,title){const prefix='第 '+n+' 章',name=String(title||'').trim();if(!name)return prefix;const ordinal=name.match(/^第\s*(\d+)\s*章(?:\s*[:：·、.－—-]\s*|\s+|$)/u);if(ordinal&&+ordinal[1]===Number(n)){const rest=name.slice(ordinal[0].length).trim();return rest?prefix+' · '+rest:prefix}return prefix+' · '+name}
function plain(t){return String(t).replace(/<!--[\s\S]*?-->/g,'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()}
function chapterRow(id,n,msg,before,mode){
  const text=readingText(msg,mode),excerpt=plain(text).slice(0,100);
  return {bookId:id,number:n,title:titleOf(text,n),words:plain(text).replace(/\s/g,'').length,date:msg.send_date,excerpt,message:msg,before};
}
function modal(id,title,markup){
  let d=document.getElementById(id);if(d?.open)d.close();d?.remove();
  d=document.createElement('dialog');d.id=id;d.className='modal violet-library-modal';
  d.innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button type="button" class="icon-btn" aria-label="关闭">×</button></div>'+markup;
  document.body.append(d);d.querySelector('.modal-head button').onclick=()=>d.close();d.addEventListener('close',()=>{d.remove()},{once:true});d.showModal();return d;
}
function msgError(error){console.error(error);toast(error?.message||'操作失败，未修改原有收藏。')}
async function stageBook(file,opts,progress){
  if(!/\.jsonl$/i.test(file.name)||file.size>MAX_IMPORT||!file.size)throw Error('请选择 1 GB 以内的 SillyTavern JSONL 文件。');
  const id=uid('book'),stats=cleanTagStats(),cleanTags=normalizeCleanTags(opts.cleanTags||[]);let before=[],rows=[],n=0,words=0,seen=0,header={},lastName='',batchChars=0;
  try{
    for await(const [line,raw] of lines(file)){
      if(!raw.trim())continue;
      let m;try{m=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('JSONL 第 '+line+' 行格式错误，未导入不完整藏书。')}
      if(!m||typeof m!=='object'||Array.isArray(m))throw Error('JSONL 第 '+line+' 行不是消息对象。');
      if(!Object.hasOwn(m,'mes')){if(!seen)header={name:m.character_name||'',user:m.user_name||'',chatHeader:{user_name:String(m.user_name||'unused'),character_name:String(m.character_name||'unused'),...(typeof m.create_date==='string'?{create_date:m.create_date}:{}),chat_metadata:m.chat_metadata&&typeof m.chat_metadata==='object'&&!Array.isArray(m.chat_metadata)?m.chat_metadata:{}}};continue}
      if(typeof m.mes!=='string')throw Error('第 '+line+' 行正文不是文字。');
      seen++;
      const clean=cleanMessage(m,opts.thinking,stats,cleanTags);
      if(clean.is_user||clean.is_system){before.push(clean);batchChars+=raw.length;continue}
      lastName=clean.name||lastName;const row=chapterRow(id,++n,clean,before,opts.thinking);before=[];words+=row.words;rows.push(row);batchChars+=raw.length;
      if(rows.length>=48||batchChars>=4*1024*1024){await writeChapters(rows);rows=[];batchChars=0;progress?.(n);await new Promise(r=>setTimeout(r,0))}
    }
    if(!n)throw Error('没有找到 Char 回复，未创建空藏书。');
    if(rows.length)await writeChapters(rows);
    const book={id,title:opts.title||file.name.replace(/\.jsonl$/i,''),summary:'',seriesId:'',characterIds:[],characterName:header.name||lastName,chatHeader:header.chatHeader||{user_name:header.user||'unused',character_name:header.name||lastName||'unused',chat_metadata:{}},tags:[],cover:'',coverUrl:'',themeId:'',chapterCount:n,words,thinking:opts.thinking,cleanTags,showUser:opts.showUser,tail:before,createdAt:Date.now(),updatedAt:Date.now(),position:{chapter:1,page:0,ratio:0},mode:'curl'};
    return {book,stats};
  }catch(err){await eraseBook(id).catch(console.warn);throw err}
}
async function importBook(file,opts,progress){
 const {book,stats}=await stageBook(file,opts,progress),previous=B();
 state.books=[book,...previous];
 if(!persist(null)){state.books=previous;await eraseBook(book.id).catch(console.warn);throw Error('收藏元数据保存失败，已保留原收藏。')}
 await askForPersistentStorage();toast('已导入 '+book.chapterCount+' 章。'+slimStatsLabel(stats));return book;
}
// Compare full saved message data, not chapter names or filenames. Object key order is irrelevant.
function stableMessage(value){
 if(Array.isArray(value))return '['+value.map(stableMessage).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stableMessage(value[k])).join(',')+'}';
 return JSON.stringify(value);
}
function sameMessages(a,b){return stableMessage(a)===stableMessage(b)}
// Compare original cleaned chat payload, never the local display text alone.
function messageIdentity(m){return {name:String(m.name||''),mes:String(m.mes??''),is_user:!!m.is_user,is_system:!!m.is_system,send_date:String(m.send_date||''),...(Array.isArray(m.swipes)?{swipes:m.swipes,swipe_id:Number.isInteger(m.swipe_id)?m.swipe_id:0}:{})}}
const identityList=rows=>rows.map(messageIdentity);
function sameChatMessages(a,b){return sameMessages(identityList(a),identityList(b))}
function sourceMatch(row,after){return sameChatMessages([...(row.before||[]),row.message],[...(after.before||[]),after.message])}
async function rowDigest(row,message=row.message){const payload=stableMessage(identityList([...(row.before||[]),message]));const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')}
async function matchesAppendPrefix(old,row,after){
 if(sourceMatch(row,after))return true;
 if(typeof row.revisedText==='string'){
   const cleaned=cleanSourceMessage(currentChapterMessage(row),old.thinking,bookCleanTags(old));
   if(sameChatMessages([...(row.before||[]),cleaned],[...(after.before||[]),after.message]))return true;
 }
 return Array.isArray(row.exportHashes)&&row.exportHashes.length>0&&row.exportHashes.includes(await rowDigest(after));
}
function assertBookCurrent(b){
 const saved=JSON.parse(localStorage.getItem(KEY)||'{}').books?.find(x=>x.id===b.id);
 if(!saved||bookDataId(saved)!==bookDataId(b)||saved.chapterCount!==b.chapterCount||!bookSourcePolicyMatches(saved,b)||Number(saved.bodyRevision||0)!==Number(b.bodyRevision||0))throw Error('藏书在其他页面已变化，请刷新后再试。');
}
const withBookWrite=fn=>navigator.locks?.request?navigator.locks.request('violet-storybook-book-write',fn):fn();
// Stage a complete generation; overwrite ONLY the staged prefix with the exact current rows,
// including polish, titles, drafts and history. Publish the generation via one metadata write.
async function compareBookUpdate(old,next,progress){
 if(next.chapterCount<old.chapterCount)throw Error('新文件只有 '+next.chapterCount+' 章，比当前 '+old.chapterCount+' 章短。为保护已有章节，已停止更新。');
 const oldId=bookDataId(old),newId=next.id,diff={added:next.chapterCount-old.chapterCount,changed:0,polished:0,tailChanged:false};
 let words=0;
 for(let first=1;first<=old.chapterCount;first+=48){
   const last=Math.min(old.chapterCount,first+47),a=await physicalRows(oldId,first,last),b=await physicalRows(newId,first,last);
   if(a.length!==last-first+1||b.length!==a.length)throw Error('章节记录缺失，已停止更新。');
   for(let i=0;i<a.length;i++){
     const before=a[i],after=b[i];if(before.number!==after.number||before.number!==first+i)throw Error('章节序号异常，已停止更新。');
     if(!await matchesAppendPrefix(old,before,after))throw Error('第 '+before.number+' 章与原始聊天或已导出的润色版不一致，可能发生了修改、删除或顺序发生移动。已停止续更，请另行导入为新藏书。');
     if(typeof before.revisedText==='string')diff.polished++;
     words+=before.words;
   }
   progress?.(last);
 }
 const tail=old.tail||[],incoming=diff.added?(await physicalRows(newId,old.chapterCount+1,old.chapterCount+1))[0]?.before||[]:next.tail||[];
 if(incoming.length<tail.length||!sameChatMessages(tail,incoming.slice(0,tail.length)))throw Error('已有末尾聊天内容发生变化，已停止续更。');
 diff.tailChanged=!diff.added&&incoming.length>tail.length;
 for(let first=old.chapterCount+1;first<=next.chapterCount;first+=48)for(const row of await physicalRows(newId,first,Math.min(next.chapterCount,first+47)))words+=row.words;
 diff.words=words;
 return diff;
}
async function preserveAppendPrefix(old,next){
 for(let first=1;first<=old.chapterCount;first+=48){
   const last=Math.min(old.chapterCount,first+47),rows=await physicalRows(bookDataId(old),first,last);
   if(rows.length!==last-first+1||rows.some((row,i)=>row.number!==first+i))throw Error('原藏书章节缺失，未更新。');
   await writeChapters(rows.map(row=>({...row,bookId:next.id})));
 }
}
function updateBookDialog(b){
 if(importBusy||backupBusy)return;let staged=null,diff=null,busy=false,initialMain=null;
 const d=modal('bookUpdate','更新藏书',`<p class="vl-update-bookname">${esc(b.title)}</p><form><label>最新聊天文件<input type="file" accept=".jsonl,application/jsonl,text/plain" name="file" required></label><p class="muted">沿用这本藏书的思考、自定义标签清理及阅读设置。先检查章节，确认后才更新；封面、关联、阅读进度和摘星保留。</p><div id="vlUpdatePreview" hidden></div><p role="status" id="vlUpdateStatus" class="muted"></p><div class="modal-actions"><button class="button primary" type="submit">检查更新</button></div></form>`);
 const f=d.querySelector('form'),file=f.elements.file,btn=f.querySelector('button[type=submit]'),status=d.querySelector('#vlUpdateStatus'),preview=d.querySelector('#vlUpdatePreview'),close=d.querySelector('.modal-head button');
 const cleanup=async()=>{const id=staged?.id;staged=null;if(id)await eraseBook(id).catch(console.warn)};
 d.addEventListener('close',()=>{void cleanup()},{once:true});
 const lock=e=>{if(busy)e.preventDefault()};d.addEventListener('cancel',lock);
 f.onsubmit=async e=>{
   e.preventDefault();if(busy||importBusy||backupBusy)return;
   busy=true;importBusy=true;btn.disabled=true;close.disabled=true;
   try{
     if(!staged){
       initialMain=localStorage.getItem(KEY);assertBookCurrent(b);status.textContent='正在整理新聊天…';
       const result=await stageBook(file.files[0],{title:b.title,thinking:b.thinking,cleanTags:bookCleanTags(b),showUser:b.showUser},n=>status.textContent='已整理 '+n+' 章…');staged=result.book;
       diff=await compareBookUpdate(b,staged,n=>status.textContent='已核对原有 '+n+' 章…');
       if(!diff.added&&!diff.changed&&!diff.tailChanged){await cleanup();status.textContent='内容完全相同，无需更新。';return}
       preview.innerHTML=`<div class="vl-update-counts"><div><small>原有章节</small><strong>${b.chapterCount}</strong></div><div><small>新增章节</small><strong>+${diff.added}</strong></div><div><small>更新后</small><strong>${staged.chapterCount}</strong></div></div><p class="muted">已有章节保持原样，保留 ${diff.polished} 章润色正文。${diff.tailChanged?'仅追加末尾聊天。':'仅追加新内容。'}旧章节副本可在存储管理中清理。</p>`;
       preview.hidden=false;file.disabled=true;btn.textContent='确认更新';status.textContent='检查完成，尚未修改原藏书。';return;
     }
     if(localStorage.getItem(KEY)!==initialMain||bookBy(b.id)!==b)throw Error('检查期间收藏发生变化，请关闭此窗口后重新检查。');
     await withBookWrite(async()=>{
     assertBookCurrent(b);
     await preserveAppendPrefix(b,staged);
     if(localStorage.getItem(KEY)!==initialMain||bookBy(b.id)!==b)throw Error('检查期间收藏发生变化，请重新检查。');
     const previous=B(),retired=state.retiredBookData,oldPhysical=bookDataId(b);
     const replacement={...b,chapterStorageId:staged.id,chapterCount:staged.chapterCount,words:diff.words,tail:staged.tail,updatedAt:Date.now()};
     state.books=previous.map(book=>book.id===b.id?replacement:book);
     state.retiredBookData=[...(Array.isArray(retired)?retired:[]),{id:oldPhysical,bookId:b.id,count:b.chapterCount}];
     let saved=false;publishingBookUpdate=true;try{saved=persist(null)}finally{publishingBookUpdate=false}
     if(!saved){state.books=previous;if(retired===undefined)delete state.retiredBookData;else state.retiredBookData=retired;throw Error('藏书更新保存失败，原藏书未修改。')}
     // Publish finished data via one metadata write. Old physical records are retained until explicit safe cleanup.
     staged=null;cache.clear();chapterCache.clear();d.close();go('books');toast('藏书已更新：新增 '+diff.added+' 章，已有正文全部保留。');
     });
   }catch(error){await cleanup();diff=null;preview.hidden=true;preview.replaceChildren();file.disabled=false;btn.textContent='检查更新';status.textContent=error.message;toast(error.message)}
   finally{busy=false;importBusy=false;btn.disabled=false;close.disabled=false}
 };
}
function slimStatsLabel(stats){return '移除 '+Number(stats.cleaned||0).toLocaleString()+' 个标签区块、'+Number(stats.removedChars||0).toLocaleString()+' 个字符（含标签）'+(stats.fieldsRemoved?'；清除 '+stats.fieldsRemoved+' 个独立思考字段':'')+(stats.unclosed?'；保留 '+stats.unclosed+' 处未闭合或异常标签':'')+'。'}
function slimTagFields(existing=[]){return `<fieldset class="vl-slim-fields"><legend>原文标签瘦身（可选）</legend><label class="vl-check"><input type="checkbox" name="trimDetails" ${existing.includes('details')?'checked disabled':''}> 删除原文中的 details 折叠内容</label><label>${existing.length?'新增自定义标签':'自定义删除标签'}<input name="cleanTags" maxlength="2200" placeholder="memory, summary, 时间栏"></label>${existing.length?`<p class="muted">已清理的标签：${esc(existing.join('、'))}（继续保留规则）</p>`:''}<p class="muted">填写标签名称，以逗号分隔；仅删除完整配对的原始消息区块，不处理正则生成的 HTML。</p></fieldset>`}
function readSlimTags(form,existing=[]){const tags=normalizeCleanTags([...existing,...(form.elements.trimDetails.checked?['details']:[]),...normalizeCleanTags(form.elements.cleanTags.value)]);if(tags.some(x=>THINKING_TAGS.includes(x)))throw Error('思考标签请使用模型思考内容设置，不必在自定义标签中重复填写。');return tags}
// Build a private staged copy, preserving logical chapter numbers and manual titles.
// The live book and its bookmarks are not touched until the user confirms.
async function stageSlimBook(b,mode,tags,progress){
 const oldId=bookDataId(b),id=uid('book'),stats=cleanTagStats(),affected=[];let changed=0,words=0;
 try{
   for(let first=1;first<=b.chapterCount;first+=48){
     const last=Math.min(b.chapterCount,first+47),rows=await physicalRows(oldId,first,last);
     if(rows.length!==last-first+1||rows.some((row,i)=>row.number!==first+i))throw Error('原藏书章节缺失，未进行清理。请先核对备份。');
     const next=rows.map(row=>{
       const message=cleanSourceMessage(row.message,mode,tags,stats),before=(row.before||[]).map(m=>cleanSourceMessage(m,mode,tags,stats));
       const data=chapterRow(id,row.number,message,before,mode),custom=row.title!==titleOf(readingText(row.message,b.thinking),row.number);
       if(custom||typeof row.revisedText==='string')data.title=row.title;
       const result={...row,...data},names=[...new Set([...(mode==='remove'?THINKING_TAGS:[]),...tags])];
       for(const k of ['revisedText','previousText','draftText'])if(typeof row[k]==='string')result[k]=stripTaggedBlocks(row[k],names,stats);
       if(result.revisedText===message.mes)delete result.revisedText;
       if(!sameMessages([message,before,result.revisedText,result.previousText,result.draftText],[row.message,row.before||[],row.revisedText,row.previousText,row.draftText])){changed++;if(affected.length<8)affected.push(row.number)}
       chapterMetrics(result,mode);words+=result.words;return result;
     });
     await writeChapters(next);progress?.(last);await new Promise(r=>setTimeout(r,0));
   }
   const tail=(b.tail||[]).map(m=>cleanSourceMessage(m,mode,tags,stats)),tailChanged=!sameMessages(tail,b.tail||[]);
   const dataChanged=changed>0||tailChanged;
   // No text matches: store only the selected rules at confirmation, no redundant version.
   if(!dataChanged)await eraseBook(id);
   return {id:dataChanged?id:null,words,tail,mode,tags,stats,changed,affected,tailChanged,dataChanged};
 }catch(err){await eraseBook(id).catch(console.warn);throw err}
}
function slimBookDialog(b){
 if(importBusy||backupBusy)return;
 const existing=bookCleanTags(b);let staged=null,initialMain=null,busy=false;
 const d=modal('bookSlim','正文瘦身',`<p class="vl-update-bookname">${esc(b.title)}</p><form>${b.thinking==='remove'?'<p class="muted">已启用模型思考内容瘦身。</p>':'<label class="vl-check"><input type="checkbox" name="removeThinking"> 同时删除已保留的模型思考内容</label>'}${slimTagFields(existing)}<p class="muted">先预览，确认后仅清理这本书的原始消息。章数、关联、书签与摘录不删除；若删去正文，原来的具体阅读位置可能偏移。</p><div id="vlSlimPreview" hidden></div><p role="status" class="muted" id="vlSlimStatus"></p><div class="modal-actions"><button class="button primary" type="submit">预览瘦身</button></div></form>`);
 const f=d.querySelector('form'),btn=f.querySelector('button[type=submit]'),status=d.querySelector('#vlSlimStatus'),preview=d.querySelector('#vlSlimPreview'),close=d.querySelector('.modal-head button'),fields=[...f.querySelectorAll('fieldset input,[name=removeThinking]')],locked=fields.filter(x=>x.disabled);
 const cleanup=async()=>{const id=staged?.id;staged=null;if(id)await eraseBook(id).catch(console.warn)};
 d.addEventListener('close',()=>{void cleanup()},{once:true});d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 f.onsubmit=async e=>{
   e.preventDefault();if(busy||importBusy||backupBusy)return;
   busy=true;importBusy=true;btn.disabled=true;close.disabled=true;
   try{
     if(!staged){
       const tags=readSlimTags(f,existing),mode=f.elements.removeThinking?.checked?'remove':b.thinking;
       if(!tags.length&&mode===b.thinking)throw Error('请选择或填写要清理的标签。');
       initialMain=localStorage.getItem(KEY);assertBookCurrent(b);
       status.textContent='正在扫描原始章节…';fields.forEach(x=>x.disabled=true);
       staged=await withBookWrite(()=>stageSlimBook(b,mode,tags,n=>status.textContent='已检查 '+n+' / '+b.chapterCount+' 章…'));
       const st=staged.stats,examples=st.examples.map(x=>`<pre class="vl-slim-example">${esc(x.text)}${x.truncated?'…':''}</pre>`).join('');
       preview.innerHTML=`<div class="vl-update-counts"><div><small>受影响章节</small><strong>${staged.changed}</strong></div><div><small>删除区块</small><strong>${st.cleaned}</strong></div><div><small>移除字符</small><strong>${st.removedChars.toLocaleString()}</strong></div></div><p>${esc(slimStatsLabel(st))}</p>${staged.affected.length?`<p class="muted">涉及第 ${staged.affected.join('、')} 章${staged.changed>staged.affected.length?' 等':''}。${staged.tailChanged?'末尾聊天也会清理。':''}</p>`:staged.tailChanged?'<p class="muted">末尾聊天会清理。</p>':''}${examples?`<details><summary>待移除的原文片段（节选）</summary>${examples}</details>`:''}<p class="muted">${staged.dataChanged?'清理前的章节版本暂时保留，确认无误后可在「设置与备份 → 安全清理」中释放旧版章节的空间。':'未匹配到可清理的内容；仅保存所选设置供下次更新。'}</p><label class="vl-check"><input type="checkbox" name="acceptSlim" required> 已检查预览，确认清理原始正文及润色、历史、草稿中匹配的标签</label>`;
       preview.hidden=false;fields.forEach(x=>x.disabled=true);btn.textContent='确认瘦身';status.textContent='预览完成，原书尚未修改。';return;
     }
     if(localStorage.getItem(KEY)!==initialMain||bookBy(b.id)!==b)throw Error('预览期间收藏发生变化，请重新预览。');
     await withBookWrite(async()=>{assertBookCurrent(b);if(localStorage.getItem(KEY)!==initialMain)throw Error('预览期间收藏发生变化，请重新预览。');
     const previous=B(),retired=state.retiredBookData,oldPhysical=bookDataId(b);
     const replacement={...b,thinking:staged.mode,cleanTags:staged.tags,updatedAt:Date.now()};
     if(staged.dataChanged){replacement.chapterStorageId=staged.id;replacement.words=staged.words;replacement.tail=staged.tail;state.retiredBookData=[...(Array.isArray(retired)?retired:[]),{id:oldPhysical,bookId:b.id,count:b.chapterCount}]}
     state.books=previous.map(book=>book.id===b.id?replacement:book);
     let saved=false;publishingBookUpdate=true;try{saved=persist(null)}finally{publishingBookUpdate=false}
     if(!saved){state.books=previous;if(retired===undefined)delete state.retiredBookData;else state.retiredBookData=retired;throw Error('瘦身保存失败，原藏书未修改。')}
     const message=slimStatsLabel(staged.stats);staged=null;cache.clear();chapterCache.clear();d.close();render();toast('瘦身完成。'+message);
     });
   }catch(err){await cleanup();preview.hidden=true;preview.replaceChildren();fields.forEach(x=>x.disabled=locked.includes(x));btn.textContent='预览瘦身';status.textContent=err.message;toast(err.message)}
   finally{busy=false;importBusy=false;btn.disabled=false;close.disabled=false}
 };
}
function importDialog(){
  if(importBusy)return;
  const d=modal('bookImport','导入长篇藏书',`<form><label>聊天文件<input type="file" accept=".jsonl,application/jsonl,text/plain" required name="file"></label><label>书名（可选）<input name="title" maxlength="160" placeholder="默认使用文件名"></label><label>模型思考内容<select name="thinking"><option value="remove">导入时删除明确的思考内容（瘦身）</option><option value="hide">保留内容，阅读时隐藏</option><option value="keep">保留并显示</option></select></label>${slimTagFields()}<label class="vl-check"><input name="showUser" type="checkbox"> 阅读时显示 U 的回复</label><p class="muted">每条 Char 回复为一章，默认使用当前选中的回复，其他 Swipe 保留。原 JSONL 文件不受影响。</p><p role="status" class="muted" id="importStatus"></p><div class="modal-actions"><button class="button primary" type="submit">导入藏书</button></div></form>`);
  const f=d.querySelector('form');f.onsubmit=async e=>{e.preventDefault();if(importBusy)return;importBusy=true;const btn=f.querySelector('button[type="submit"]');btn.disabled=true;d.querySelector('.modal-head button').disabled=true;const lock=e=>e.preventDefault();d.addEventListener('cancel',lock);
    try{await importBook(f.elements.file.files[0],{title:f.elements.title.value.trim(),thinking:f.elements.thinking.value,cleanTags:readSlimTags(f),showUser:f.elements.showUser.checked},n=>d.querySelector('#importStatus').textContent='已整理 '+n+' 章…');d.close();resetBookFilters();go('books')}
    catch(err){d.querySelector('#importStatus').textContent=err.message;msgError(err)}
    finally{importBusy=false;btn.disabled=false;d.querySelector('.modal-head button').disabled=false;d.removeEventListener('cancel',lock)}
  };
}
let bookRoleFilter='',bookSeriesValue='',bookQueryValue='';
let guideBusy=false;
const GUIDE_COVER='https://violet196.x02.me/i/m5D2tAh.jpg';
const existingGuide=()=>B().find(b=>b.builtInGuide===1);
const bookCoverSource=b=>safeImageSource(b.builtInGuide===1?GUIDE_COVER:b.coverUrl||b.cover);
function guideCard(){
 const g=window.VioletStorybookGuide;
 if(!g||existingGuide())return '';
 return '<article id="vlGuideCard" class="panel" style="margin-bottom:14px"><div class="list-row"><div class="list-icon">▤</div><div class="list-main"><strong>'+esc(g.title)+'</strong><small>'+esc(g.summary)+'</small></div><button type="button" class="pill" data-vl="read-guide">阅读指南</button></div></article>';
}
// Update only the built-in guide on its next open. Keep the logical book ID,
 // chapter numbering, bookmarks, user metadata, and all customized editions.
async function refreshGuide(b){
 const g=window.VioletStorybookGuide;
 if(!g||b.builtInGuide!==1||Number(b.guideContentVersion||1)>=g.contentVersion||guideBusy||importBusy||backupBusy)return b;
 guideBusy=importBusy=true;
 const owner=state;
 let staged=null;
 try{return await withBookWrite(async()=>{
   assertBookCurrent(b);
   const oldId=bookDataId(b),initial=localStorage.getItem(KEY);
   // A user who appended or removed chapters has made a different edition.
   const file=g.makeFile();
   const desiredCount=(await file.text()).trim().split('\n').length-1;
   if(b.chapterCount!==desiredCount)return b;
   const source=await physicalRows(oldId,1,b.chapterCount);
   if(source.length!==desiredCount)return b;
   const replace=[];
   for(const row of source){
     if(row.number!==replace.length+1)throw Error('指南章节序号不完整，原版保留。');
     const original=row.message;
     const custom=['revisedText','previousText','draftText','exportHashes'].some(k=>Object.hasOwn(row,k))||(row.before||[]).length||original?.swipes?.length||original?.name!=='Storybook Guide';
     replace.push(!custom&&await g.isLegacyChapter(row.number,original?.mes));
   }
   if(!replace.some(Boolean))return b;
   ({book:staged}=await stageBook(file,{title:g.title,thinking:'hide',showUser:false,cleanTags:[]}));
   const next=await physicalRows(staged.id,1,desiredCount);
   if(next.length!==desiredCount)throw Error('新版指南写入不完整。');
   const rows=source.map((row,i)=>{
     if(!replace[i])return {...row,bookId:staged.id};
     const fresh=next[i],defaultTitle=titleOf(row.message.mes,row.number);
     return {...fresh,title:row.title===defaultTitle?fresh.title:row.title};
   });
   await writeChapters(rows);
   // No metadata or generation may have moved while the new guide was staged.
   if(state!==owner||bookBy(b.id)!==b||localStorage.getItem(KEY)!==initial)throw Error('收藏已变化，请稍后重新打开指南。');
   assertBookCurrent(b);
   const previous=B(),retired=state.retiredBookData;
   const updated={...b,chapterStorageId:staged.id,guideContentVersion:g.contentVersion,words:rows.reduce((sum,row)=>sum+row.words,0),bodyRevision:Number(b.bodyRevision||0)+1,coverUrl:GUIDE_COVER};
   if(b.summary==='从第一次收藏到离线备份：一本可翻页、查目录、练习摘星和书签的原创操作指南。')updated.summary=g.summary;
   state.books=previous.map(x=>x===b?updated:x);
   state.retiredBookData=[...(Array.isArray(retired)?retired:[]),{id:oldId,bookId:b.id,count:b.chapterCount}];
   let saved=false;publishingBookUpdate=true;try{saved=persist(null)}finally{publishingBookUpdate=false}
   if(!saved){state.books=previous;if(retired===undefined)delete state.retiredBookData;else state.retiredBookData=retired;throw Error('指南更新未保存，旧版仍可阅读。')}
   staged=null;cache.clear();chapterCache.clear();render();
   toast(replace.every(Boolean)?'使用指南已经更新。':'使用指南已更新，已保留你修改过的章节。');
   return updated;
 })}catch(error){if(staged)await eraseBook(staged.id).catch(console.warn);console.warn('指南更新暂未完成：',error);toast('指南更新暂未完成，已保留旧版。');return b}
 finally{guideBusy=importBusy=false}
}
async function openGuide(button){
 if(guideBusy||importBusy||backupBusy)return;
 const existing=existingGuide();if(existing){await openBook(existing);return}
 const g=window.VioletStorybookGuide;if(!g)return;
 guideBusy=true;importBusy=true;button.disabled=true;const owner=state;
 try{
   const {book}=await stageBook(g.makeFile(),{title:g.title,thinking:'hide',showUser:false,cleanTags:[]});
   if(state!==owner){await eraseBook(book.id);throw Error('收藏已变更，请重新打开指南。')}
   if(existingGuide()){await eraseBook(book.id);return}
   Object.assign(book,{summary:g.summary,tags:['使用指南','示例'],builtInGuide:g.version,guideContentVersion:g.contentVersion,coverUrl:GUIDE_COVER});
   const previous=B();state.books=[book,...previous];
   if(!persist(null)){state.books=previous;await eraseBook(book.id).catch(console.warn);throw Error('指南保存失败，原有收藏未被修改。')}
   if(currentPage==='books'&&!dialog.open){render();await openBook(book)}
   else toast('使用指南已加入长篇藏书。');
 }catch(error){msgError(error)}
 finally{guideBusy=false;importBusy=false;button.disabled=false}
}

function bookRoleNames(b){return state.characters.filter(c=>(b.characterIds||[]).includes(c.id)).map(c=>c.name)}
function bookRoleLabel(b){const names=bookRoleNames(b);if(names.length)return names.join('、');const raw=String(b.characterName||'').trim();return raw&&!/^(unused|undefined|null)$/i.test(raw)?raw:'未关联角色'}
function resetBookFilters(){bookRoleFilter='';bookSeriesValue='';bookQueryValue=''}
function bookCards(){
  const area=$('#bookGrid');if(!area)return;
  bookQueryValue=$('#bookQuery')?.value||'';bookSeriesValue=$('#bookSeriesFilter')?.value||'';
  const q=bookQueryValue.trim().toLowerCase(),layout=state.settings.bookLayout||'cover',series=bookSeriesValue;
  const list=B().filter(b=>(!bookRoleFilter||(b.characterIds||[]).includes(bookRoleFilter))&&(!series||b.seriesId===series)&&[b.title,b.summary,bookRoleLabel(b),seriesName(b.seriesId),...(b.tags||[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.updatedAt-a.updatedAt);
  area.className='vl-book-grid '+(layout==='list'?'vl-list':'');
   const guide=$('#vlGuideCard');if(guide)guide.hidden=!!bookRoleFilter||!!series||(!!q&&!guide.textContent.toLowerCase().includes(q));
  area.innerHTML=list.map(b=>{const img=bookCoverSource(b);return `<article class="vl-book-card" data-book-id="${esc(b.id)}"><button class="vl-book-cover" data-vl="read" data-id="${esc(b.id)}" aria-label="阅读 ${esc(b.title)}">${img?`<img loading="lazy" src="${esc(img)}" alt="">`:'<span>✧<br>Violet’s<br>Storybook</span>'}</button><div class="vl-book-info"><button data-vl="read" data-id="${esc(b.id)}" class="vl-book-title">${esc(b.title)}</button><small>${b.chapterCount} 章 · ${Number(b.words||0).toLocaleString()} 字</small><small class="vl-book-roles">${esc(bookRoleLabel(b))} · ${Math.floor(((b.position?.chapter||1)-1+(b.position?.ratio||0))/Math.max(1,b.chapterCount)*100)}%</small>${b.seriesId&&state.series.some(series=>series.id===b.seriesId)?`<small class="vl-book-series">${esc(seriesName(b.seriesId))}</small>`:''}<button data-vl="manage" data-id="${esc(b.id)}" class="pill" aria-label="管理 ${esc(b.title)}">···</button></div></article>`}).join('')||'<div class="empty"><strong>这里还没有符合条件的藏书</strong>'+ (bookRoleFilter||q||series?'请调整筛选条件。':'导入一份酒馆聊天记录，开始阅读。')+'</div>';
}
function renderBooks(){
  const role=state.characters.find(c=>c.id===bookRoleFilter);if(!role)bookRoleFilter='';
  if(bookSeriesValue&&!state.series.some(s=>s.id===bookSeriesValue))bookSeriesValue='';
  const area=$('#pageContent');area.innerHTML=headerSection('长篇藏书','', '<button class="button primary" data-vl="import">＋ 导入 JSONL</button>')+
    (role?`<div class="toolbar vl-book-role-filter"><span>正在查看「${esc(role.name)}」明确关联的藏书</span><button type="button" class="pill" data-vl="all-books">查看全部藏书</button></div>`:'')+
    `<div class="toolbar"><input id="bookQuery" placeholder="搜索书名、角色、标签"><select id="bookSeriesFilter" class="select"><option value="">全部系列</option>${state.series.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select><button class="pill" data-vl="layout">${state.settings.bookLayout==='list'?'切换封面':'切换列表'}</button></div>${guideCard()}<div id="bookGrid"></div>`;
  $('#bookQuery').value=bookQueryValue;$('#bookSeriesFilter').value=bookSeriesValue;$('#bookQuery').oninput=bookCards;$('#bookSeriesFilter').onchange=bookCards;bookCards();
}
function enhanceBookRelations(){
 if(currentPage==='characters'){
   $$('#pageContent [data-action="character-stories"]').forEach(button=>{
     const id=button.dataset.id,panel=button.closest('.panel'),role=state.characters.find(c=>c.id===id);if(!panel||!role)return;
     const stories=state.stories.filter(st=>(st.characterIds||[]).includes(id)).length,books=B().filter(b=>(b.characterIds||[]).includes(id)).length;
     const count=panel.querySelector(':scope > p');if(count)count.textContent='关联番外：'+stories+' 篇 · 关联藏书：'+books+' 本';
     button.textContent='查看关联番外';const actions=document.createElement('div');actions.className='vl-role-reading-actions';button.before(actions);actions.append(button);
     const link=document.createElement('button');link.type='button';link.className='button secondary';link.dataset.vl='character-books';link.dataset.id=id;link.textContent='查看关联藏书';actions.append(link);
   });
   const message=$('#pageContent .section-head p');if(message)message.textContent='角色档案可与番外、长篇藏书多对多关联。';
   const rule=[...$$('#pageContent .panel')].find(p=>p.querySelector('h3')?.textContent==='角色关联规则');if(rule)rule.querySelector('p').textContent='同一角色可关联多篇番外或多本藏书，作品也可关联多个角色。角色主题音乐仍可作为番外默认配乐。';
 }else if(currentPage==='series'){
   $$('#pageContent [data-action="edit-series"]').forEach(button=>{
     const id=button.dataset.id,row=button.closest('.list-row'),panel=row?.parentElement,contents=panel?.querySelector('.violet-series-contents');if(!contents)return;
     const stories=state.stories.filter(st=>st.seriesId===id),books=B().filter(b=>b.seriesId===id).sort((a,b)=>b.updatedAt-a.updatedAt);
     const count=row.querySelector('.list-main small');if(count)count.textContent=stories.length+' 篇番外 · '+books.length+' 本藏书';
     if(!books.length)return;
     const group=document.createElement('section');group.className='vl-series-book-group';
     group.innerHTML='<h3 class="vl-series-group-heading">长篇藏书</h3>'+books.map(b=>{const cover=bookCoverSource(b);return `<div class="list-row vl-series-book" data-book-id="${esc(b.id)}"><div class="list-icon vl-series-book-icon">${cover?`<img src="${esc(cover)}" alt="" loading="lazy">`:'▤'}</div><div class="list-main"><strong>${esc(b.title)}</strong><small>${b.chapterCount} 章 · ${Number(b.words||0).toLocaleString()} 字</small></div><button type="button" data-vl="read" data-id="${esc(b.id)}" aria-label="阅读 ${esc(b.title)}">阅读</button></div>`}).join('');
     if(stories.length){const heading=document.createElement('h3');heading.className='vl-series-group-heading';heading.textContent='番外收藏';contents.prepend(heading)}
     contents.prepend(group);
   });
 }
}
function bookMenu(b){
 const d=modal('bookMenu','管理藏书',`<p class="vl-update-bookname">${esc(b.title)}</p><div class="vl-book-menu"><button class="pill" data-vl="update-book" data-id="${esc(b.id)}">更新藏书</button><button class="pill" data-vl="edit-book" data-id="${esc(b.id)}">整理藏书</button><button class="pill" data-vl="slim-book" data-id="${esc(b.id)}">正文瘦身</button><button class="pill" data-vl="export-book" data-id="${esc(b.id)}">导出 JSONL</button><button class="pill" data-vl="delete-book" data-id="${esc(b.id)}">删除藏书</button></div>`);return d;
}
function manageBook(b){
 const d=modal('bookManage','整理藏书',`<form><label>书名<input name="title" required maxlength="160" value="${esc(b.title)}"></label><label>简介<textarea name="summary" rows="3">${esc(b.summary||'')}</textarea></label><label>系列<select name="seriesId"><option value="">未分类</option>${state.series.map(s=>`<option value="${esc(s.id)}" ${b.seriesId===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><fieldset class="vl-role-selection"><legend>关联角色</legend><div class="vl-role-options">${state.characters.map(c=>`<label class="vl-role-option"><input type="checkbox" name="characters" value="${esc(c.id)}" ${(b.characterIds||[]).includes(c.id)?'checked':''}><span>${esc(c.name)}</span></label>`).join('')||'<span class="muted">请先在角色档案中新建角色</span>'}</div></fieldset><label>标签<input name="tags" value="${esc((b.tags||[]).join('，'))}"></label><label>阅读主题<select name="themeId"><option value="">继承系列 / 全局</option>${state.themes.map(t=>`<option value="${esc(t.id)}" ${b.themeId===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label><label>配乐歌单<select name="playlistId"><option value="">保持当前音乐</option>${state.playlists.map(p=>`<option value="${esc(p.id)}" ${b.playlistId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><div class="modal-actions"><button type="button" class="pill" data-vl="delete-book" data-id="${esc(b.id)}">删除藏书</button><button class="button primary" type="submit">保存</button></div></form>`);
 const f=d.querySelector('form');if(b.builtInGuide!==1){ensureStoryCoverFields(f);fillReusableCovers(f,b.id)}else{const note=document.createElement('p');note.className='muted';note.textContent='使用指南采用固定封面。';f.querySelector('.modal-actions').before(note)}
 f.onsubmit=async e=>{e.preventDefault();const task=formSave(f);if(!task)return;const old=structuredClone(b);
    try{const {cover,coverUrl}=b.builtInGuide===1?{cover:'',coverUrl:GUIDE_COVER}:await resolveFormCover(f,b);
      Object.assign(b,{title:f.elements.title.value.trim(),summary:f.elements.summary.value,seriesId:f.elements.seriesId.value,characterIds:[...f.querySelectorAll('[name=characters]:checked')].map(x=>x.value),tags:f.elements.tags.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean),themeId:f.elements.themeId.value,playlistId:f.elements.playlistId.value,cover,coverUrl,updatedAt:Date.now()});
     task.show('正在保存…');if(!await persistLarge(null)){Object.assign(b,old);task.error(lastStorageError);return}d.close();render();toast('藏书已保存');
   }catch(err){Object.assign(b,old);task.error(err.message||'保存失败，请重试。')}finally{task.finish()}
 };
}
async function deleteBook(b){
  if(!confirm('删除「'+b.title+'」及其章节？摘录内容仍保留，请先备份。'))return;
  const old=B();state.books=old.filter(x=>x.id!==b.id);if(!persist(null)){state.books=old;return}
  await eraseBook(bookDataId(b)).catch(msgError);$('#bookManage')?.close();$('#bookMenu')?.close();render();toast('藏书已删除');
}
function workerCall(payload,timeout=650){
  return new Promise((resolve,reject)=>{
    const worker=new Worker('book-worker.js');activeWorker=worker;
    let settled=false;const finish=(fn,v)=>{if(settled)return;settled=true;clearTimeout(timer);worker.terminate();if(activeWorker===worker)activeWorker=null;fn(v)};
    const timer=setTimeout(()=>finish(reject,Error('美化正则超时，已跳过')),timeout);
    worker.onmessage=e=>e.data.error?finish(reject,Error(e.data.error)):finish(resolve,e.data);
    worker.onerror=()=>finish(reject,Error('美化处理失败'));worker.postMessage(payload);
  });
}
function bookRules(book,rules=state.regexRules||[]){return rules.filter(r=>r.enabled!==false&&!r.promptOnly&&(r.scope==='global'||r.scope==='all-books'||r.scope==='books'&&(r.storyIds||[]).includes(book.id)))}
const cache=new Map();
async function prepared(book,row,version,showUser,rules){
  const ruleList=bookRules(book,rules),key=JSON.stringify([book.id,row.number,version,showUser,book.thinking,ruleList]);
  if(cache.has(key)){const value=cache.get(key);cache.delete(key);cache.set(key,value);return value}
  const current=currentChapterMessage(row),msg={...current,mes:version>=0&&current.swipes?.[version]!==undefined?current.swipes[version]:current.mes};
  const messages=[...(showUser?row.before.filter(m=>!m.is_system):[]),msg];
  let html='',widgets=[],failed=false;const deadline=performance.now()+3500;
  for(let i=0;i<messages.length;i++){
    const m=messages[i];let source=readingText(m,book.thinking),result={source,widgets:[]};
    if(ruleList.some(r=>window.violetBookRendering.isRich(r))&&source.length<=3000000&&performance.now()<deadline)try{result=await workerCall({type:'rich',source,rules:ruleList,key:book.id+'--ch-'+row.number+'--m-'+i});if(result.errors?.length)failed=true}catch{failed=true}
    // Unique markers across U and Char messages.
    const prefix=widgets.length;
    const replacements=new Map(result.widgets.map((w,j)=>[w.marker,'VIOLETRICHWIDGET'+(prefix+j)+'END']));
    result.source=result.source.replace(/VIOLETRICHWIDGET\d+END/g,m=>replacements.get(m)||m);
    widgets.push(...result.widgets.map(w=>({...w,marker:replacements.get(w.marker)})));
    const root=document.createElement('div');root.innerHTML=bodyHTML({body:result.source});
    for(const rule of ruleList.filter(r=>!window.violetBookRendering.isRich(r))){
      if(performance.now()>=deadline){failed=true;break}
      const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
      while((node=walker.nextNode()))if(node.nodeValue?.trim()&&!node.parentElement?.closest('script,style,pre,code,textarea,svg,math,noscript,a,[data-violet-regex-skip]'))nodes.push(node);
      try{const res=await workerCall({type:'text',nodes:nodes.map(n=>n.nodeValue),rules:[rule]});
        for(const {j,parts} of res.changes){const fragment=document.createDocumentFragment();for(const p of parts){if(p.text!==undefined)fragment.append(document.createTextNode(p.text));else{const t=document.createElement('template');t.innerHTML=safeHtml(p.html.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,''));fragment.append(t.content)}}nodes[j]?.replaceWith(fragment)}
      }catch{failed=true}
    }
    html+=(showUser&&m!==msg?'<div class="vl-user-label">U · '+esc(m.name)+'</div>':'')+root.innerHTML;
  }
  const value={html,widgets,failed};cache.set(key,value);while(cache.size>3)cache.delete(cache.keys().next().value);return value;
}
window.violetBookPreview=async (id,rules)=>{const book=bookBy(id),row=book&&await chapter(id,1);if(!row)throw Error('藏书章节缺失');return prepared(book,row,-1,book.showUser,rules)};
// An isolated rich template cannot bubble pointer events to the book. Install
// the book-only bridge before its sandbox is attached, without editing the
// template, original content, or the shared rich-interaction/storage bridge.
const readerGestureFrames=new Map();
function richReaderGesture(token){
 const CHANNEL='violet-storybook-page-gesture-v1';
 let pointer=null,tap=null,suppressUntil=0;
 const controls='a,button,input,select,textarea,label,summary,iframe,video,audio,canvas,[contenteditable]:not([contenteditable=false]),[role=button],[role=link],[role=slider],[role=checkbox],[role=tab],[role=switch],[role=menuitem],[tabindex],[data-no-page-turn],[draggable=true]';
 function protectedTarget(target){
   for(let n=target;n instanceof Element;n=n.parentElement){
     if(n.matches(controls)||n.onclick||n.onpointerdown||n.onpointerup||n.ontouchstart||n.ontouchend||n.onmousedown||n.onmouseup)return true;
     const css=getComputedStyle(n);
     if(/^(pointer|grab|grabbing|move|zoom-in|zoom-out|[ew]-resize|col-resize)$/.test(css.cursor))return true;
     if(/auto|scroll/.test(css.overflowX)&&n.scrollWidth>n.clientWidth+2)return true;
   }
   return false;
 }
 const selected=()=>Boolean(getSelection()?.toString());
 const send=(kind,p,dx=0)=>parent.postMessage({channel:CHANNEL,token,kind,x:p.x/Math.max(1,innerWidth),y:p.y/Math.max(1,innerHeight),dx},'*');
 // Secondary fingers, cancelled touches, keyboard clicks, and scripted clicks
 // are never navigation. Preserve native vertical scroll and text selection.
 window.addEventListener('pointerdown',e=>{pointer=null;tap=null;if(!e.isPrimary)suppressUntil=performance.now()+350},true);
 window.addEventListener('pointerdown',e=>{
   if(!e.isTrusted||!e.isPrimary||e.button!==0||e.defaultPrevented||selected()||protectedTarget(e.target)||performance.now()<suppressUntil)return;
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),type:e.pointerType,horizontal:false};
 });
 window.addEventListener('pointermove',e=>{
   if(!pointer||e.pointerId!==pointer.id)return;
   const p=pointer,dx=e.clientX-p.x,dy=e.clientY-p.y,ax=Math.abs(dx),ay=Math.abs(dy);
   if(e.defaultPrevented||selected()||(!p.horizontal&&(ay>14&&ay>ax||p.type!=='mouse'&&performance.now()-p.start>380))){pointer=null;return}
   if(ax>=12&&ax>ay*1.25)p.horizontal=true;
 });
 window.addEventListener('pointercancel',()=>{pointer=null;tap=null},true);
 window.addEventListener('pointerup',e=>{
   const p=pointer;pointer=null;tap=null;
   if(!p||p.id!==e.pointerId||e.defaultPrevented||selected())return;
   const dx=e.clientX-p.x,dy=e.clientY-p.y,ax=Math.abs(dx),elapsed=Math.max(1,performance.now()-p.start);
   if(p.horizontal||ax>=12&&ax>Math.abs(dy)*1.25){
     if(ax>Math.abs(dy)*1.25){
       const threshold=Math.min(85,Math.max(40,innerWidth*.095));
       if(ax>=threshold||ax>=26&&ax/elapsed>.42){
         suppressUntil=performance.now()+350;
         send('swipe',p,dx);return;
       }
     }
     return;
   }
   if(ax<12&&Math.abs(dy)<12&&elapsed<380&&!protectedTarget(e.target))tap=p;
 });
 // A genuine short tap is handled after custom template click listeners.
 // Delegated handlers can opt out with preventDefault/stopPropagation or
 // data-no-page-turn; known native/custom controls are excluded up front.
 window.addEventListener('click',e=>{
   if(e.isTrusted&&performance.now()<suppressUntil){e.preventDefault();return}
   const p=tap;tap=null;
   if(!p||!e.isTrusted||e.detail===0||e.defaultPrevented||selected()||protectedTarget(e.target)||performance.now()-p.start>800)return;
   setTimeout(()=>{if(!e.defaultPrevented&&!selected())send('tap',p)},0);
 });
 // Suppress a compatibility click after a committed drag, before it reaches
 // template handlers; normal taps and controls remain entirely native.
 window.addEventListener('click',e=>{
   if(e.isTrusted&&performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation()}
 },true);
}
function mountReaderWidgets(body,result,s){
 readerGestureFrames.clear();
 const stage=document.createElement('div');stage.innerHTML='<h2 class="vl-chapter-title">'+esc(s.row.title)+'</h2>'+result.html;
 window.violetBookRendering.mount(stage,result.widgets,false);
 if(getMode(s)!=='scroll')for(const frame of stage.querySelectorAll('.violet-rich-widget > iframe.violet-rich-frame')){
   // The renderer supplies a fixed head before the authored template body.
   // Inject only into its generated sandboxed srcdoc, not arbitrary iframes.
   const src=frame.srcdoc,headEnd=src.indexOf('</head><body>');
   if(headEnd<0||frame.getAttribute('sandbox')!=='allow-scripts'||!src.includes('<script>window.__storybookBoot='))continue;
   const token=uid('page-gesture');
   const injection='<style>html{touch-action:pan-y pinch-zoom}</style><script>('+richReaderGesture.toString()+')('+JSON.stringify(token)+');<\/script>';
   frame.srcdoc=src.slice(0,headEnd)+injection+src.slice(headEnd);
   readerGestureFrames.set(token,frame);
 }
 const fragment=document.createDocumentFragment();while(stage.firstChild)fragment.append(stage.firstChild);body.replaceChildren(fragment);
}
function onReaderFrameGesture(e){
 const d=e.data,s=session;
 if(!d||d.channel!=='violet-storybook-page-gesture-v1'||typeof d.token!=='string'||!s||s.loading||s.turning||s.mode==='scroll'||!dialog.open||document.querySelector('dialog[open]:not(#readerDialog)')||pointer?.moved||s.suppressClick||getSelection()?.toString())return;
 const frame=readerGestureFrames.get(d.token),vp=$('#vlViewport');
 if(!frame||!frame.isConnected||!vp?.contains(frame)||e.source!==frame.contentWindow||!(d.kind==='tap'||d.kind==='swipe')||!Number.isFinite(d.x)||!Number.isFinite(d.y)||d.x<0||d.x>1||d.y<0||d.y>1)return;
 const f=frame.getBoundingClientRect(),r=vp.getBoundingClientRect(),x=f.left+f.width*d.x,y=f.top+f.height*d.y;
 // Ignore stale, offscreen, obscured, or background frame messages. Only the
 // currently visible page can trigger a single bounded navigation action.
 if(x<r.left||x>=r.right||y<r.top||y>=r.bottom||document.elementFromPoint(x,y)!==frame||performance.now()-(s.lastRichTurn??-1000)<250)return;
 let dir=0;
 if(d.kind==='swipe'){
   if(!Number.isFinite(d.dx)||Math.abs(d.dx)<26||Math.abs(d.dx)>2*Math.max(f.width,r.width))return;
   dir=d.dx<0?1:-1;
 }else{
   const ratio=(x-r.left)/r.width;dir=ratio<.34?-1:ratio>.66?1:0;
 }
 if(dir){s.lastRichTurn=performance.now();turn(dir)}
 // Center taps inside templates are deliberately left to the template.
}
function bookUI(){
  if($('#vlReader'))return $('#vlReader');
  const el=document.createElement('section');el.id='vlReader';
  el.innerHTML=`<header class="vl-reader-head"><span id="vlBookTitle"></span><button class="pill" data-vl="tools" aria-label="阅读工具">☰</button></header><div id="vlViewport"><article id="vlBody" class="reader-body story-body"></article><div id="vlCurl" hidden></div></div><footer class="vl-reader-foot"><span id="vlProgress"></span><span id="vlPercent"></span></footer><div id="vlTools" hidden><div class="vl-toolrow"><button data-vl="close-reader">返回</button><button data-vl="toc">目录</button><button data-vl="prev-ch">上一章</button><button data-vl="next-ch">下一章</button><button data-vl="prefs">排版</button><button data-vl="star">摘星</button><button data-vl="more">更多</button></div><div class="vl-jump-label"><label for="vlJump">本章阅读进度</label><output id="vlJumpValue" for="vlJump"></output></div><input id="vlJump" type="range" min="0" max="0" value="0" aria-label="本章阅读进度"></div>`;
  dialog.append(el);const vp=el.querySelector('#vlViewport');
  vp.addEventListener('pointerdown',pointerDown);vp.addEventListener('pointermove',pointerMove);vp.addEventListener('pointerup',pointerUp);vp.addEventListener('pointercancel',cancelGesture);vp.addEventListener('lostpointercapture',e=>{if(e.target===vp&&pointer?.id===e.pointerId)cancelGesture()});
  vp.addEventListener('click',e=>{
    if(!session||session.turning||session.suppressClick)return;
    if(interactiveReaderTarget(e.target)||getSelection()?.toString())return;
    const r=vp.getBoundingClientRect(),ratio=(e.clientX-r.left)/r.width;
    if(session.mode!=='scroll'&&ratio<.34)turn(-1);
    else if(session.mode!=='scroll'&&ratio>.66)turn(1);
    else $('#vlTools').hidden=!$('#vlTools').hidden;
  });
  vp.addEventListener('scroll',()=>{if(session?.mode==='scroll'&&!session.loading){session.page=0;updateProgress();schedulePosition()}},{passive:true});
  $('#vlJump').oninput=e=>{if(!session)return;if(session.mode==='scroll'){vp.scrollTop=(vp.scrollHeight-vp.clientHeight)*Number(e.target.value)/100;updateProgress()}else showPage(+e.target.value);schedulePosition()};
  return el;
}
function applyBookTheme(b){
 const active=state.themes.find(t=>t.id===b.themeId)||state.themes.find(t=>t.id===state.series.find(s=>s.id===b.seriesId)?.themeId);
 const css=(active?.css||getActiveTheme()?.css||'');if(css){const style=document.createElement('style');style.id='vlBookTheme';style.textContent=css.replace(/#readerBody\b/g,'#vlBody');document.head.append(style)}
}
function closeBookTheme(){document.getElementById('vlBookTheme')?.remove()}
async function openBook(b,n=b.position?.chapter||1,location=null){
 if(!b)return;
 if(b.builtInGuide===1&&Number(b.guideContentVersion||1)<(window.VioletStorybookGuide?.contentVersion||1)){
   if(guideBusy)return;
   const owner=state;b=await refreshGuide(b);if(state!==owner||!bookBy(b.id))return;
 }

 const el=bookUI();if(session)savePosition();
 closeBookTheme();applyBookTheme(b);
 session={book:b,number:0,page:0,mode:b.mode||'curl',version:-1,loading:true,turning:false,ratio:0,seq:++job};
 dialog.classList.add('vl-book-open');el.hidden=false;
 readerId=b.id;$('#vlBookTitle').textContent=b.title;$('#vlTools').hidden=true;
 if(!dialog.open)dialog.showModal();enterReaderPlayerLayer();
 // Reusing the existing player avoids duplicate audio objects or restarting the same track.
 if(b.playlistId&&state.playlists.some(p=>p.id===b.playlistId)&&state.player.playlistId!==b.playlistId){
   state.player.playlistId=b.playlistId;const tracks=activePlayerTrackList();
   if(state.settings.autoPlay&&tracks.length)void playTrack(tracks[0].id);
 }
 await loadChapter(n,location?.ratio??(n===b.position?.chapter?b.position?.ratio||0:0),Number.isInteger(location?.version)?location.version:-1);
 if(location?.text&&session?.book.id===b.id)locateExcerpt($('#vlBody'),location.text,true);
}
function getMode(s){return s.book.mode||'curl'}
function layoutReader(ratio=0){
 if(!session)return;const s=session,vp=$('#vlViewport'),body=$('#vlBody');
 s.mode=getMode(s);$('#vlJump').style.setProperty('--vl-jump-ink',getComputedStyle(body).color);const w=Math.max(1,vp.clientWidth),h=Math.max(1,vp.clientHeight);
 vp.classList.toggle('vl-scroll',s.mode==='scroll');vp.classList.toggle('vl-paged',s.mode!=='scroll');
 body.style.setProperty('--vl-width',w+'px');body.style.setProperty('--vl-height',h+'px');
 body.style.fontSize=(s.book.fontSize||state.settings.fontSize||17)+'px';body.style.lineHeight=String(s.book.lineHeight||state.settings.lineHeight||1.95);
 // Constrain only oversized components, not the entire chapter. Scroll
 // within a tall interactive card; its sandbox keeps the original content.
 const bodyStyle=getComputedStyle(body);
 const available=Math.max(1,h-(parseFloat(bodyStyle.paddingTop)||0)-(parseFloat(bodyStyle.paddingBottom)||0)-32);
 body.style.setProperty('--vl-block-height',available+'px');
 body.querySelectorAll('.violet-rich-widget > iframe').forEach(frame=>{
   const scrolling=s.mode==='scroll'?'no':'auto';
   if(frame.getAttribute('scrolling')!==scrolling)frame.setAttribute('scrolling',scrolling);
 });
 // A scroll container is monolithic in CSS columns; it will move to the
 // next page rather than fragment. Restore the normal flow in scroll mode.
 for(const block of [...body.querySelectorAll('table,pre,details,.violet-rich-widget')].reverse()){
   block.classList.remove('vl-scroll-block');
   if(s.mode!=='scroll'&&Math.max(block.getBoundingClientRect().height,block.scrollHeight)>available)block.classList.add('vl-scroll-block');
 }
 if(s.mode!=='scroll')vp.scrollTop=0;
 if(s.mode==='scroll'){body.style.transform='';vp.scrollLeft=0;vp.scrollTop=Math.max(0,(vp.scrollHeight-vp.clientHeight)*ratio);s.page=0;updateProgress()}
 else{s.pages=Math.max(1,Math.ceil((body.scrollWidth-1)/w));showPage(Math.round(Math.min(1,Math.max(0,ratio))*(s.pages-1)))}
}
function showPage(page){
 const s=session;if(!s)return;s.page=Math.max(0,Math.min(s.pages-1,page));$('#vlViewport').scrollLeft=s.page*$('#vlViewport').clientWidth;updateProgress();
}
function updateProgress(){
 const s=session;if(!s)return;
 const vp=$('#vlViewport'),den=vp.scrollHeight-vp.clientHeight;
 s.ratio=s.mode==='scroll'?(den>0?Math.min(1,vp.scrollTop/den):1):s.pages>1?s.page/(s.pages-1):1;
 $('#vlProgress').textContent='第 '+s.number+' 章 · '+(s.mode==='scroll'?Math.floor(s.ratio*100)+'%':(s.page+1)+' / '+s.pages+' 页');
 $('#vlPercent').textContent=Math.floor((s.number-1+s.ratio)/s.book.chapterCount*100)+'%';
 const range=$('#vlJump');range.max=s.mode==='scroll'?100:Math.max(0,s.pages-1);range.value=s.mode==='scroll'?Math.round(s.ratio*100):s.page;
 const progress=Number(range.max)>0?Number(range.value)/Number(range.max)*100:100;range.style.setProperty('--vl-jump-fill',progress+'%');range.disabled=s.mode==='scroll'?den<=0:s.pages<=1;
 const position=s.mode==='scroll'?Math.floor(s.ratio*100)+'%':(s.page+1)+' / '+s.pages+' 页';$('#vlJumpValue').textContent=position;range.setAttribute('aria-valuetext',position);
}
let posTimer,resizeTimer;
function scheduleReaderLayout(s=session,delay=120){
 clearTimeout(resizeTimer);
 if(!s)return;
 resizeTimer=setTimeout(()=>{
   if(session!==s||s.loading)return;
   if(s.turning||pointer?.moved){scheduleReaderLayout(s,100);return}
   layoutReader(s.ratio);
 },delay);
}
function savePosition(){
 clearTimeout(posTimer);if(!session||session.loading||session.turning||!session.number)return;const s=session;
 s.book.position={chapter:s.number,page:s.page,ratio:s.ratio};s.book.updatedAt=Date.now();persist(null);
}
function schedulePosition(){clearTimeout(posTimer);posTimer=setTimeout(savePosition,250)}
async function loadChapter(n,ratio=0,version=-1){
 const s=session;if(!s||n<1||n>s.book.chapterCount)return;
 const seq=++job;s.loading=true;s.turning=false;s.oversizeNotice=false;cancelCurl();readerGestureFrames.clear();$('#vlBody').textContent='正在打开章节…';
 try{
  const row=await chapter(s.book.id,n);if(seq!==job||session!==s)return;if(!row)throw Error('章节记录缺失，请检查备份');
  s.row=row;s.number=n;s.version=version;
  const result=await prepared(s.book,row,version,!!s.book.showUser);if(seq!==job||session!==s)return;
  const body=$('#vlBody');
  mountReaderWidgets(body,result,s);
  s.loading=false;layoutReader(ratio);savePosition();if(result.failed)toast('部分美化规则超时或失败，已保留可读原文。');
  // Reflow after images/iframe heights settle. On every reflow retain relative position.
  if(s.observer)s.observer.disconnect();
  s.observer=new ResizeObserver(()=>scheduleReaderLayout(s,100));
  s.observer.observe($('#vlViewport'));
  body.querySelectorAll('img,iframe,.violet-rich-widget,table,pre,details').forEach(e=>s.observer.observe(e));
  // Prefetch adjacent raw records, not live DOM/frames; IndexedDB buffers them independently.
  for(const i of [n-1,n+1])if(i>0&&i<=s.book.chapterCount)void chapter(s.book.id,i).catch(()=>{});
 }catch(err){if(session===s&&seq===job){s.loading=false;$('#vlBody').textContent=err.message;msgError(err)}}
}
function bookBookmarks(id){return S().filter(x=>x.kind==='book'&&x.type==='bookmark'&&x.sourceId===id)}
function bookmarkRatio(item){return Math.min(1,Math.max(0,Number(item.ratio)||0))}
function bookmarkVersion(item){return Number.isInteger(item.version)&&item.version>=0?item.version:-1}
function deleteStarRecord(item){
 if(!item||!confirm('删除这条'+(item.type==='bookmark'?'书签':'摘录')+'？不会删除原文。'))return false;
 const old=S();state.stars=old.filter(x=>x.id!==item.id);if(!persist(null)){state.stars=old;return false}
 expandedStars.delete(item.id);toast(item.type==='bookmark'?'书签已删除':'摘录已删除');return true;
}
function openDir(){
 const s=session;if(!s||s.loading)return;
 const d=modal('bookDirectory','章节目录',`<div class="vl-directory-tabs" aria-label="目录与书签"><button type="button" id="dirChapterTab" aria-pressed="true" aria-controls="dirChapterPane">目录</button><button type="button" id="dirBookmarkTab" aria-pressed="false" aria-controls="dirBookmarkPane">书签 (${bookBookmarks(s.book.id).length})</button></div><div id="dirChapterPane"><div class="toolbar"><input type="search" id="dirQuery" placeholder="章节号、标题、正文"><button class="pill" id="dirSort">倒序</button></div><p class="muted" id="dirCount">读取目录中…</p><div class="vl-directory" id="dirWindow" tabindex="0"><div id="dirSpace"></div></div></div><div id="dirBookmarkPane" hidden><div class="vl-bookmark-list" id="dirBookmarks"></div></div>`);
 let all=[],shown=[],desc=false,seq=0,bookmarkLimit=80,bookmarkView=false,loaded=false;
 const win=d.querySelector('#dirWindow'),space=d.querySelector('#dirSpace'),query=d.querySelector('#dirQuery'),rowH=72,marks=d.querySelector('#dirBookmarks'),chapterPane=d.querySelector('#dirChapterPane'),bookmarkPane=d.querySelector('#dirBookmarkPane'),chapterTab=d.querySelector('#dirChapterTab'),bookmarkTab=d.querySelector('#dirBookmarkTab');
 function paint(){
   if(bookmarkView)return;
   const start=Math.max(0,Math.floor(win.scrollTop/rowH)-5),end=Math.min(shown.length,start+Math.ceil(win.clientHeight/rowH)+12);
   space.style.height=shown.length*rowH+'px';space.innerHTML=shown.slice(start,end).map((r,i)=>`<button class="vl-dir-row ${r.number===s.number?'current':''}" style="top:${(start+i)*rowH}px" data-number="${r.number}"><span>${esc(chapterDisplay(r.number,r.title))}</span><small>${r.words} 字 · ${esc(r.excerpt||'')}</small></button>`).join('');
 }
 function setRows(list,locate=false){shown=desc?[...list].reverse():list;d.querySelector('#dirCount').textContent='共 '+shown.length+' 章';space.style.height=shown.length*rowH+'px';if(!bookmarkView){win.scrollTop=locate?Math.max(0,shown.findIndex(r=>r.number===s.number)*rowH-rowH):0;paint()}}
 function paintBookmarks(){
   const items=bookBookmarks(s.book.id).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)),names=new Map(all.map(r=>[r.number,r.title]));bookmarkTab.textContent='书签 ('+items.length+')';
   marks.innerHTML=items.slice(0,bookmarkLimit).map(m=>`<div class="vl-bookmark-row" data-bookmark-id="${esc(m.id)}"><button type="button" class="vl-bookmark-open" data-bookmark-open="${esc(m.id)}"><strong>${esc(chapterDisplay(m.chapter,names.get(m.chapter)))}</strong><small>本章进度 ${Math.round(bookmarkRatio(m)*100)}%${m.note?' · '+esc(m.note):''}</small></button><button type="button" class="pill vl-bookmark-delete" data-bookmark-delete="${esc(m.id)}" aria-label="删除第 ${esc(m.chapter)} 章的这条书签">删除</button></div>`).join('')||'<div class="empty">还没有书签</div>';
   if(items.length>bookmarkLimit)marks.insertAdjacentHTML('beforeend','<button type="button" class="pill" id="dirBookmarkMore">显示更多书签</button>');
 }
 function switchTab(showMarks){
   bookmarkView=showMarks;chapterPane.hidden=showMarks;bookmarkPane.hidden=!showMarks;chapterTab.setAttribute('aria-pressed',String(!showMarks));bookmarkTab.setAttribute('aria-pressed',String(showMarks));
   if(showMarks){paintBookmarks();return}
   if(!loaded)return;setRows(desc?[...shown].reverse():shown,true);
 }
 chapterTab.onclick=()=>switchTab(false);bookmarkTab.onclick=()=>switchTab(true);
 marks.onclick=e=>{
   if(e.target.closest('#dirBookmarkMore')){bookmarkLimit+=80;paintBookmarks();return}
   const target=e.target.closest('[data-bookmark-open],[data-bookmark-delete]');if(!target)return;
   const m=bookBookmarks(s.book.id).find(x=>x.id===(target.dataset.bookmarkOpen||target.dataset.bookmarkDelete));if(!m)return;
   if(target.dataset.bookmarkDelete){if(deleteStarRecord(m))paintBookmarks();return}
   if(!Number.isInteger(m.chapter)||m.chapter<1||m.chapter>s.book.chapterCount){toast('书签指向的章节已不存在。');return}
   d.close();$('#vlTools').hidden=true;void loadChapter(m.chapter,bookmarkRatio(m),bookmarkVersion(m));
 };
 win.onscroll=paint;win.onclick=e=>{const b=e.target.closest('[data-number]');if(b){d.close();$('#vlTools').hidden=true;void loadChapter(+b.dataset.number)}};
 d.querySelector('#dirSort').onclick=()=>{desc=!desc;d.querySelector('#dirSort').textContent=desc?'正序':'倒序';void search()};
 async function search(){
  const token=++seq,q=query.value.trim().toLowerCase();if(!q){setRows(all,true);return}
  if(/^\d+$/.test(q)){setRows(all.filter(x=>x.number===+q));return}
  const found=[];
  for(const r of all){if(token!==seq||!d.open)return;if((r.title+' '+r.excerpt).toLowerCase().includes(q))found.push(r);
    else{const c=await chapter(s.book.id,r.number);if(c&&readingText(currentChapterMessage(c),s.book.thinking).toLowerCase().includes(q))found.push(r)}}
  if(token===seq&&d.open)setRows(found);
 }
 let timer;query.oninput=()=>{clearTimeout(timer);seq++;timer=setTimeout(search,250);d.querySelector('#dirCount').textContent='搜索中…'};
 d.addEventListener('close',()=>{seq++;clearTimeout(timer)});
 toc(s.book.id).then(rows=>{if(d.open){loaded=true;all=rows.sort((a,b)=>a.number-b.number);if(query.value.trim())void search();else setRows(all,true);if(bookmarkView)paintBookmarks()}}).catch(msgError);
}
function prefs(){
 const s=session;if(!s)return;const b=s.book;
 const d=modal('bookPrefs','阅读设置',`<form><label>阅读方式<select name="mode"><option value="curl">仿真翻页</option><option value="slide">平滑翻页</option><option value="scroll">上下滚动</option></select></label><label>字号<input name="font" type="number" min="12" max="36" value="${b.fontSize||state.settings.fontSize||17}"></label><label>行距<input name="line" type="number" min="1.1" max="3" step=".05" value="${b.lineHeight||state.settings.lineHeight||1.95}"></label><label><input type="checkbox" name="showUser" ${b.showUser?'checked':''}> 显示 U 的回复</label><label>阅读主题<select name="themeId"><option value="">继承系列 / 全局</option>${state.themes.map(t=>`<option value="${esc(t.id)}" ${b.themeId===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label><div class="modal-actions"><button class="button primary">应用设置</button></div></form>`);
 const f=d.querySelector('form');f.elements.mode.value=b.mode||'curl';f.onsubmit=e=>{e.preventDefault();const old=structuredClone(b);Object.assign(b,{mode:f.elements.mode.value,fontSize:+f.elements.font.value,lineHeight:+f.elements.line.value,showUser:f.elements.showUser.checked,themeId:f.elements.themeId.value});if(!persist(null)){Object.assign(b,old);return}d.close();closeBookTheme();applyBookTheme(b);void loadChapter(s.number,s.ratio,s.version)};
}
// All formal edits preserve the imported, already slimmed message. Drafts and
// previous versions are optional fields on the existing chapter, not extra copies of the book.
function validateChapterEdition(row){
 for(const key of ['revisedText','previousText','draftText'])if(row[key]!==undefined&&(typeof row[key]!=='string'||row[key].length>MAX_LINE))throw Error('章节编辑数据无效：'+key);
 if(row.exportHashes!==undefined&&(!Array.isArray(row.exportHashes)||row.exportHashes.some(h=>typeof h!=='string'||!/^[0-9a-f]{64}$/.test(h))))throw Error('章节导出识别信息无效');
}
async function saveChapterRow(b,expected,next){
 return withBookWrite(async()=>{
   assertBookCurrent(b);
   const live=(await physicalRows(bookDataId(b),expected.number,expected.number))[0];
   if(!live||!sameMessages(live,expected))throw Error('这章已在另一页面修改，请保留编辑文字并重新打开。');
   validateChapterEdition(next);
   await writeChapters([next]);
   try{assertBookCurrent(b)}catch(err){await writeChapters([live]);throw err}
   const oldWords=b.words,oldRevision=b.bodyRevision;
   b.words=Math.max(0,Number(b.words||0)+Number(next.words||0)-Number(live.words||0));b.bodyRevision=Number(oldRevision||0)+1;
   let ok=false;publishingBookUpdate=true;try{ok=persist(null)}finally{publishingBookUpdate=false}
   if(!ok){b.words=oldWords;if(oldRevision===undefined)delete b.bodyRevision;else b.bodyRevision=oldRevision;await writeChapters([live]);throw Error('正文保存失败，正式正文未改变。')}
   cache.clear();return next;
 });
}
async function chapterEditor(s){
 if(!s||!s.row||importBusy||backupBusy)return;
 const b=s.book;let current;
 try{assertBookCurrent(b);current=(await physicalRows(bookDataId(b),s.number,s.number))[0];if(!current)throw Error('找不到章节');}
 catch(err){return msgError(err)}
 if(session!==s)return;
 const d=modal('bookChapterEdit','编辑本章正文',`<form class="vl-chapter-edit"><p class="muted">${esc(chapterDisplay(current.number,current.title))} · 编辑当前选中回复；其他 Swipe 与 U 回复保留。</p><label>正文<textarea name="body" rows="14" maxlength="${MAX_LINE}"></textarea></label><div class="toolbar vl-chapter-edit-tools"><button type="button" class="pill" data-edit="draft">恢复草稿</button><button type="button" class="pill" data-edit="undo">撤销</button><button type="button" class="pill" data-edit="redo">重做</button><button type="button" class="pill" data-edit="previous">恢复上一正式版本</button><button type="button" class="pill" data-edit="original">恢复导入正文</button><button type="button" class="pill" data-edit="preview">预览正文</button></div><div class="preview-box story-body vl-chapter-preview" hidden></div><p class="muted">恢复操作只改变编辑框，点击保存才修改正式正文。预览支持 Markdown / HTML；互动正则在正式阅读时渲染。</p><p role="status" id="vlChapterEditStatus"></p><div class="modal-actions"><button class="button primary" type="submit">保存本章</button></div></form>`);
 const f=d.querySelector('form'),body=f.elements.body,status=d.querySelector('#vlChapterEditStatus'),preview=d.querySelector('.vl-chapter-preview'),submit=f.querySelector('[type=submit]'),close=d.querySelector('.modal-head button');
 body.value=currentChapterText(current);
 let snapshots=[body.value],redos=[],timer,pending=Promise.resolve(),saving=false,saved=false,draftError=null;
 const foundDraft=typeof current.draftText==='string'?current.draftText:null;let dirty=false;
 if(foundDraft!==null)status.textContent='这章有未保存草稿，可点击恢复草稿。';
 const record=text=>{if(snapshots.at(-1)!==text){snapshots.push(text);while(snapshots.length>25||snapshots.length>2&&snapshots.reduce((n,v)=>n+v.length,0)>4*1024*1024)snapshots.shift();redos=[]}};
 const enqueueDraft=text=>{
   pending=pending.catch(()=>{}).then(async()=>{
     const next={...current};if(text===currentChapterText(current))delete next.draftText;else next.draftText=text;
     if(sameMessages(next,current)){draftError=null;return}
     try{current=await saveChapterRow(b,current,next);draftError=null;if(d.open&&!saving)status.textContent='草稿已自动保存。';}
     catch(err){draftError=err;if(d.open)status.textContent='草稿未保存：'+err.message;}
   });return pending;
 };
 function schedule(){dirty=true;clearTimeout(timer);timer=setTimeout(()=>enqueueDraft(body.value),650)}
 function setText(value,remember=true){if(remember)record(value);body.value=value;preview.hidden=true;schedule()}
 body.oninput=()=>{record(body.value);preview.hidden=true;schedule()};
 f.querySelector('.vl-chapter-edit-tools').onclick=e=>{
   const k=e.target.closest('[data-edit]')?.dataset.edit;if(!k||saving)return;
   if(k==='draft'){const text=current.draftText??foundDraft;if(typeof text!=='string')return toast('没有未保存草稿');setText(text)}
   if(k==='undo'&&snapshots.length>1){redos.push(snapshots.pop());setText(snapshots.at(-1),false)}
   if(k==='redo'&&redos.length){const text=redos.pop();snapshots.push(text);setText(text,false)}
   if(k==='previous'){if(typeof current.previousText!=='string')return toast('没有上一正式版本');setText(current.previousText)}
   if(k==='original')setText(current.message.mes);
   if(k==='preview'){if(body.value.length>1500000)return toast('正文较长，请保存后在阅读器中预览。');preview.innerHTML=bodyHTML({body:body.value});preview.hidden=false;}
 };
 f.onsubmit=async e=>{
   e.preventDefault();if(saving)return;saving=true;submit.disabled=close.disabled=true;body.readOnly=true;clearTimeout(timer);
   try{await pending;if(draftError){assertBookCurrent(b);draftError=null}
     const next=reviseChapter(current,body.value,b.thinking);if(!sameMessages(next,current))current=await saveChapterRow(b,current,next);
     saved=true;d.close();await loadChapter(s.number,s.ratio,-1);toast('本章已保存');
   }catch(err){status.textContent=err.message;toast(err.message)}
   finally{saving=false;submit.disabled=close.disabled=false;body.readOnly=false}
 };
 d.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
 d.addEventListener('close',()=>{clearTimeout(timer);if(!saved&&dirty)void enqueueDraft(body.value)},{once:true});
}

function exportChatHeader(b){
 const h=b.chatHeader&&typeof b.chatHeader==='object'?b.chatHeader:{};
 const metadata=h.chat_metadata&&typeof h.chat_metadata==='object'&&!Array.isArray(h.chat_metadata)?{...h.chat_metadata}:{};
 // A regenerated chat must not carry the original file's integrity or branch pointers.
 for(const key of ['integrity','tainted','main_chat','checkpoint','lastInContextMessageId'])delete metadata[key];
 return {user_name:String(h.user_name||'unused'),character_name:String(h.character_name||b.characterName||'unused'),...(typeof h.create_date==='string'?{create_date:h.create_date}:{}),chat_metadata:metadata};
}
async function buildChatJSONL(b,polished,progress){
 const chunks=[];let buffer=[],chars=0,total=0;const fingerprints=[];
 const add=m=>{const line=JSON.stringify(m)+'\n';if(line.length>MAX_LINE+1)throw Error('导出存在超过 8 MB 的单条消息，请缩短该章后重试。');buffer.push(line);chars+=line.length;if(chars>=4*1024*1024||buffer.length>=96)flush()};
 const flush=()=>{if(!buffer.length)return;const part=new Blob(buffer);total+=part.size;if(total>MAX_IMPORT)throw Error('导出超过 1 GB，无法按当前导入上限往返。');chunks.push(part);buffer=[];chars=0};
 add(exportChatHeader(b));
 for(let first=1;first<=b.chapterCount;first+=48){
   const last=Math.min(b.chapterCount,first+47),rows=await physicalRows(bookDataId(b),first,last);
   if(rows.length!==last-first+1||rows.some((r,i)=>r.number!==first+i))throw Error('章节记录缺失，未导出不完整聊天。');
   for(const row of rows){
     for(const m of row.before||[])add(m);
     const message=polished?currentChapterMessage(row):row.message;add(message);
     if(polished&&typeof row.revisedText==='string'){
       const clean=cleanSourceMessage(message,b.thinking,bookCleanTags(b));
       const hash=await rowDigest(row,clean);if(!row.exportHashes?.includes(hash))fingerprints.push({number:row.number,hash});
     }
   }
   progress?.(last);
 }
 for(const m of b.tail||[])add(m);flush();
 return {blob:new Blob(chunks,{type:'application/jsonl;charset=utf-8'}),fingerprints};
}
async function exportBookDialog(b){
 if(importBusy||backupBusy)return;
 const d=modal('bookExport','导出 JSONL',`<form><label>导出版本<select name="version"><option value="polished">润色版 JSONL</option><option value="original">瘦身版原始 JSONL</option></select></label><p class="muted">保留 U、Char、系统回复及已有 Swipe，不包含 Storybook 书签、主题或配乐。请在酒馆对应角色的聊天管理中作为新聊天导入。旧藏书可能缺少原文件的部分元数据。</p><p role="status" id="vlExportStatus"></p><div class="modal-actions"><button class="button primary" type="submit">导出</button></div></form>`);
 const f=d.querySelector('form'),btn=f.querySelector('button'),status=d.querySelector('#vlExportStatus'),close=d.querySelector('.modal-head button');
 let busy=false;d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 f.onsubmit=async e=>{
   e.preventDefault();if(busy||importBusy||backupBusy)return;busy=backupBusy=true;btn.disabled=close.disabled=true;
   try{await withBookWrite(async()=>{
     assertBookCurrent(b);const polished=f.elements.version.value==='polished';
     const result=await buildChatJSONL(b,polished,n=>status.textContent='已整理 '+n+' / '+b.chapterCount+' 章…');
     assertBookCurrent(b);
     // Persist compact accepted versions only for exported edited chapters.
     // No raw copies are retained; later imports can recognize an older export.
     for(let i=0;i<result.fingerprints.length;i+=48){
       const updates=[];for(const {number,hash} of result.fingerprints.slice(i,i+48)){
         const row=(await physicalRows(bookDataId(b),number,number))[0];if(!row)throw Error('导出期间章节变化，请重试');
         updates.push({...row,exportHashes:[...new Set([...(row.exportHashes||[]),hash])]});
       }await writeChapters(updates);
     }
     download(String(b.title||'藏书').replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+'-'+(polished?'润色版':'瘦身版')+'.jsonl',result.blob);
   });d.close();toast('JSONL 已导出。')}
   catch(err){status.textContent=err.message;toast(err.message)}
   finally{busy=backupBusy=false;btn.disabled=close.disabled=false}
 };
}

function moreBook(){
 const s=session;if(!s||s.loading||!s.row)return;const d=modal('bookMore','本章',`<div class="toolbar"><button class="pill" id="vlBookmark">保存书签</button><button class="pill" id="vlRename">修改章名</button><button class="pill" id="vlRaw">查看正文源码</button><button class="pill" id="vlEditChapter">编辑本章正文</button><button class="pill" id="vlSource">关闭美化阅读</button></div>${s.row?.message.swipes?.length>1?`<label>查看其他回复版本<select id="vlSwipe"><option value="-1">原选中回复</option>${s.row.message.swipes.map((x,i)=>`<option value="${i}">版本 ${i+1}</option>`).join('')}</select></label>`:''}`);
 d.querySelector('#vlBookmark').onclick=()=>{if(addBookmark())d.close()};
 d.querySelector('#vlRename').onclick=async()=>{const t=prompt('章节标题',s.row.title);if(!t?.trim())return;try{const current=(await physicalRows(bookDataId(s.book),s.number,s.number))[0];if(!current)throw Error('找不到章节');await saveChapterRow(s.book,current,{...current,title:t.trim().slice(0,120)});d.close();await loadChapter(s.number,s.ratio,s.version)}catch(err){msgError(err)}};
 d.querySelector('#vlRaw').onclick=()=>{modal('bookSource','章节源码','<pre class="source-box">'+esc(currentChapterText(s.row))+'</pre>')};
 d.querySelector('#vlSource').onclick=()=>{d.close();$('#vlBody').innerHTML=bodyHTML({body:readingText(currentChapterMessage(s.row),s.book.thinking)});layoutReader(s.ratio)};
 d.querySelector('#vlEditChapter').onclick=()=>{d.close();void chapterEditor(s)};
 const swipe=d.querySelector('#vlSwipe');if(swipe){swipe.value=String(s.version);swipe.onchange=()=>{d.close();void loadChapter(s.number,0,+swipe.value)}}
}
// Page curl: foreground clipping + curved fold lighting, with a faded mirrored back face.
// No live iframe is copied into the temporary turn surface.
let drag=null;
function canTurn(dir){const s=session;return s&&!s.loading&&!s.turning&&s.mode!=='scroll'&&((dir>0?s.page<s.pages-1:s.page>0))}
function opaquePageColor(vp){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return '#fffdf8';
 ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,1,1);const parents=[];for(let el=vp;el;el=el.parentElement)parents.unshift(el);
 for(const el of parents){ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1)}const [r,g,b]=ctx.getImageData(0,0,1,1).data;return 'rgb('+r+', '+g+', '+b+')';
}
function startCurl(dir){
 const s=session,vp=$('#vlViewport'),body=$('#vlBody'),overlay=$('#vlCurl');if(!canTurn(dir))return false;
 s.turning=true;const old=s.page,w=vp.clientWidth,h=vp.clientHeight;
 const clone=body.cloneNode(true);const originalMedia=[...body.querySelectorAll('iframe,video,audio,script,style')];clone.removeAttribute('id');clone.className='reader-body story-body vl-curl-copy';
 clone.querySelectorAll('iframe,video,audio,script,style').forEach((e,i)=>{const p=document.createElement('div');p.style.height=(originalMedia[i]?.getBoundingClientRect().height||0)+'px';e.replaceWith(p)});
 clone.style.transform='translateX('+(-old*w)+'px)';clone.style.width=w+'px';clone.style.height=h+'px';
 const face=document.createElement('div');face.className='vl-curl-face';face.append(clone);
 const fold=document.createElement('div');fold.className='vl-curl-fold';
 const back=document.createElement('div');back.className='vl-curl-back';const backClone=clone.cloneNode(true);backClone.style.transform='translateX('+(-old*w)+'px)';back.append(backClone);fold.append(back);
 overlay.style.setProperty('--vl-curl-paper',opaquePageColor(vp));overlay.replaceChildren(face,fold);overlay.hidden=false;overlay.dataset.dir=String(dir);
 drag={dir,old,target:old+dir,w,h,progress:0,face,fold,overlay};showPage(old+dir);overlay.style.left=vp.scrollLeft+'px';overlay.style.right='auto';overlay.style.width=w+'px';drawCurl(0);return true;
}
function drawCurl(p){
 if(!drag)return;const d=drag;d.progress=Math.min(1,Math.max(0,p));const p0=d.progress,top=100*(1-Math.max(0,(p0-.22)/.78)),bottom=100*(1-Math.min(1,p0/.82));
 const x=d.dir>0?(top+bottom)/2:100-(top+bottom)/2;
 const angle=Math.atan((top-bottom)*d.w/(100*d.h))*180/Math.PI;
 d.face.style.clipPath=d.dir>0?`polygon(0 0,${top}% 0,${bottom}% 100%,0 100%)`:`polygon(${100-top}% 0,100% 0,100% 100%,${100-bottom}% 100%)`;
 d.fold.style.left=x+'%';d.fold.style.width=Math.sin(Math.PI*p0)*Math.min(d.w*.42,180)+'px';d.fold.style.transform=`translateX(-50%) rotate(${d.dir*angle}deg)`;d.fold.style.opacity=d.progress===0||d.progress===1?'0':'1';
}
function endCurl(commit){
 if(!drag)return;const d=drag,start=d.progress,target=commit?1:0,t0=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:220;
 function tick(t){if(drag!==d)return;const k=Math.min(1,(t-t0)/duration);drawCurl(start+(target-start)*(1-(1-k)**3));
  if(k<1)requestAnimationFrame(tick);else{if(!commit)showPage(d.old);d.overlay.hidden=true;d.overlay.replaceChildren();drag=null;if(session){session.turning=false;schedulePosition()}}}
 requestAnimationFrame(tick);
}
function cancelCurl(){if(!drag)return;const d=drag;d.overlay.hidden=true;d.overlay.replaceChildren();drag=null;if(session){session.turning=false;showPage(d.old)}}
function turn(dir){
 const s=session;if(!s||s.loading||s.turning)return;
 if(s.mode==='scroll'||dir>0&&s.page>=s.pages-1||dir<0&&s.page===0){const next=s.number+dir;if(next>=1&&next<=s.book.chapterCount)void loadChapter(next,dir<0?1:0);else toast(dir>0?'已经是最后一章':'已经是第一章');return}
 if(s.mode==='curl'&&startCurl(dir)){endCurl(true);return}
 showPage(s.page+dir);schedulePosition();
}
let pointer=null;
function interactiveReaderTarget(target){
 if(target.closest?.('a,button,input,select,textarea,label,summary,iframe,video,audio,[contenteditable=true],[role=button],[data-no-page-turn]'))return true;
 // Tall native blocks can still scroll vertically, but a horizontal reading
 // gesture on their noninteractive area remains valid. Keep horizontal
 // scrollers native rather than stealing their own movement.
 for(let n=target;n instanceof Element&&n.id!=='vlViewport';n=n.parentElement){
   if(/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth+2)return true;
 }
 return false;
}
function pointerDown(e){
 if(!session||session.loading||session.turning||session.mode==='scroll'||!e.isPrimary||e.button!==0||interactiveReaderTarget(e.target)||getSelection()?.toString())return;
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),dir:0,moved:false,type:e.pointerType};
}
function pointerMove(e){
 if(!pointer||pointer.id!==e.pointerId||!session)return;
 const p=pointer,dx=e.clientX-p.x,dy=e.clientY-p.y,absX=Math.abs(dx);p.lastX=e.clientX;
 if(!p.moved){
   // Horizontal intent from anywhere. A long press or vertical movement belongs to native selection/scroll.
   if(getSelection()?.toString()||p.type!=='mouse'&&performance.now()-p.start>380||Math.abs(dy)>14&&Math.abs(dy)>absX){pointer=null;return}
   if(absX<12||absX<Math.abs(dy)*1.25)return;
   p.dir=dx<0?1:-1;p.moved=true;const vp=$('#vlViewport');vp.classList.add('vl-gesture-active');
   try{vp.setPointerCapture(e.pointerId)}catch{}if(session.mode==='curl')startCurl(p.dir);
 }
 if(p.moved){if(e.cancelable)e.preventDefault();if(drag)drawCurl((p.x-e.clientX)*p.dir/Math.max(110,drag.w*.55))}
}
function pointerUp(e){
 if(!pointer||pointer.id!==e.pointerId)return;
 const p=pointer;pointer=null;$('#vlViewport').classList.remove('vl-gesture-active');if(!p.moved)return;
 if(session){session.suppressClick=true;setTimeout(()=>{if(session)session.suppressClick=false},250)}
 const dx=(p.x-(p.lastX??e.clientX))*p.dir,w=$('#vlViewport').clientWidth,elapsed=Math.max(1,performance.now()-p.start);
 const threshold=Math.min(85,Math.max(40,w*.095)),commit=dx>=threshold||dx>=26&&dx/elapsed>.42;
 if(drag)endCurl(commit);else if(commit)turn(p.dir);
}
function cancelGesture(){pointer=null;$('#vlViewport')?.classList.remove('vl-gesture-active');cancelCurl()}
function locateExcerpt(root,quote,book=false){
 if(!root||!quote)return;
 const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node,all='';
 while((node=walker.nextNode())){if(node.parentElement?.closest('script,style'))continue;nodes.push({node,start:all.length});all+=node.nodeValue}
 const needle=String(quote).trim(),start=all.indexOf(needle);if(start<0){toast('摘录原文已修改，已返回对应故事或章节。');return}
 const a=nodes.findLast(x=>x.start<=start),z=nodes.findLast(x=>x.start<=start+needle.length-1);if(!a||!z)return;
 const range=document.createRange();range.setStart(a.node,start-a.start);range.setEnd(z.node,start+needle.length-z.start);
 const rect=range.getBoundingClientRect();
 if(book&&session){const vp=$('#vlViewport'),vr=vp.getBoundingClientRect();if(session.mode==='scroll')vp.scrollTop+=rect.top-vr.top-20;else showPage(Math.floor((rect.left-vr.left+vp.scrollLeft)/Math.max(1,vp.clientWidth)));schedulePosition()}
 else a.node.parentElement?.scrollIntoView({block:'center'});
 if(window.CSS?.highlights&&typeof Highlight==='function'){CSS.highlights.set('violet-excerpt',new Highlight(range));setTimeout(()=>CSS.highlights.delete('violet-excerpt'),3200)}
}
function addBookmark(){
 const s=session;if(!s||s.loading||s.turning||!s.row)return false;
 const ratio=bookmarkRatio(s),version=bookmarkVersion(s);
 const existing=bookBookmarks(s.book.id).some(m=>m.chapter===s.number&&bookmarkVersion(m)===version&&Math.abs(bookmarkRatio(m)-ratio)<(s.mode==='scroll'?.001:.000001));
 if(existing){toast('当前位置已有书签，可在目录 → 书签查看。');return true}
 const item={id:uid('star'),kind:'book',type:'bookmark',sourceId:s.book.id,chapter:s.number,ratio,version,text:'书签 · '+s.row.title,note:'',title:s.book.title,createdAt:Date.now()},old=S();
 state.stars=[item,...old];if(!persist(null)){state.stars=old;return false}toast('书签已保存 · 目录 → 书签');return true;
}
function addStar(kind,id,n,text){
 if(!text?.trim())return toast('请先长按选择要收藏的文字');
 const d=modal('starAdd','收藏到摘星集',`<blockquote>${esc(text.slice(0,12000))}</blockquote><form><label>批注（可选）<textarea name="note" rows="3"></textarea></label><div class="modal-actions"><button class="button primary">摘星</button></div></form>`);
 d.querySelector('form').onsubmit=e=>{e.preventDefault();const item={id:uid('star'),kind,sourceId:id,chapter:n||0,ratio:kind==='book'?session?.ratio||0:0,text:text.slice(0,12000),note:e.currentTarget.elements.note.value,createdAt:Date.now(),title:kind==='book'?bookBy(id)?.title:state.stories.find(x=>x.id===id)?.title};const old=S();state.stars=[item,...old];if(!persist(null)){state.stars=old;return}d.close();toast('已收藏这颗星星')};
}
let selectedText='';
document.addEventListener('selectionchange',()=>{const sel=getSelection();if(sel?.toString().trim()&&(sel.anchorNode?.parentElement?.closest('#vlBody,#readerBody')))selectedText=sel.toString()});
const expandedStars=new Set();
let starQuery='',starSource='',starKind='';
function resetStarFilters(){starQuery='';starSource='';starKind=''}
function starSourceKey(x){return x.kind+':'+x.sourceId}
function starTitle(x){return (x.kind==='book'?bookBy(x.sourceId)?.title:state.stories.find(st=>st.id===x.sourceId)?.title)||x.title||'已删除的来源'}
function renderStars(){
 const sources=new Map(S().map(x=>[starSourceKey(x),starTitle(x)]));if(!sources.has(starSource))starSource='';
 $('#pageContent').innerHTML=headerSection('摘星集','收藏故事里想留住的片段。')+`<div class="toolbar vl-star-toolbar"><input type="search" id="starQuery" placeholder="搜索摘录、书名、批注" aria-label="搜索摘星"><select id="starSource" aria-label="按作品筛选"><option value="">全部作品</option>${[...sources].map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('')}</select></div><div class="vl-star-kinds" aria-label="摘星类型"><button type="button" data-star-kind="">全部</button><button type="button" data-star-kind="excerpt">摘录</button><button type="button" data-star-kind="bookmark">书签</button></div><div id="starGrid" class="vl-star-grid"></div>`;
 const query=$('#starQuery'),source=$('#starSource'),grid=$('#starGrid');query.value=starQuery;source.value=starSource;
 const paint=()=>{
   const q=query.value.trim().toLowerCase();starQuery=query.value;starSource=source.value;
   $$('#pageContent [data-star-kind]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.starKind===starKind)));
   const shown=S().filter(x=>(!starKind||(x.type==='bookmark'?'bookmark':'excerpt')===starKind)&&(!starSource||starSourceKey(x)===starSource)&&[x.text,x.note,starTitle(x)].join(' ').toLowerCase().includes(q));
   grid.innerHTML=shown.map(x=>{
     const text=String(x.text||''),bookmark=x.type==='bookmark',long=!bookmark&&(text.length>420||text.split('\n').length>8),expanded=expandedStars.has(x.id);
     const label=(bookmark?'《':'摘自《')+starTitle(x)+'》'+(x.chapter?' · 第 '+x.chapter+' 章':'');
     return `<article class="panel vl-star-card${bookmark?' vl-star-bookmark':''}" data-star-id="${esc(x.id)}"><div class="vl-star-source">${esc(label)}</div><div class="vl-star-text${long&&!expanded?' vl-star-collapsed':''}">${esc(text)}</div>${long?`<button class="vl-star-expand" type="button" data-star-expand="${esc(x.id)}" aria-expanded="${expanded}">${expanded?'收起':'展开全文'}</button>`:''}${x.note?.trim()?`<div class="vl-star-note">${esc(x.note)}</div>`:''}<div class="vl-star-actions"><button type="button" class="vl-star-action" data-vl="star-open" data-id="${esc(x.id)}" title="返回原文" aria-label="返回原文">↗ 原文</button><button type="button" class="vl-star-action" data-vl="star-edit" data-id="${esc(x.id)}" title="编辑批注" aria-label="编辑批注">✎ 批注</button><details class="vl-star-more"><summary class="vl-star-action" aria-label="更多操作" title="更多操作">···</summary><button type="button" class="vl-star-action vl-star-delete" data-vl="star-delete" data-id="${esc(x.id)}">删除</button></details></div></article>`;
   }).join('')||'<div class="empty">'+(S().length?'没有符合条件的记录':'这里还没有摘录或书签')+'</div>';
 };
 query.oninput=paint;source.onchange=paint;$$('#pageContent [data-star-kind]').forEach(btn=>btn.onclick=()=>{starKind=btn.dataset.starKind;paint()});
 grid.onclick=e=>{const btn=e.target.closest('[data-star-expand]');if(!btn)return;const id=btn.dataset.starExpand,expanded=expandedStars.has(id);if(expanded)expandedStars.delete(id);else expandedStars.add(id);btn.setAttribute('aria-expanded',String(!expanded));btn.textContent=expanded?'展开全文':'收起';btn.closest('.vl-star-card').querySelector('.vl-star-text').classList.toggle('vl-star-collapsed',expanded)};
 paint();
}
function closeSession(){
 if(!session)return;clearTimeout(resizeTimer);savePosition();session.observer?.disconnect();job++;cache.clear();chapterCache.clear();cancelGesture();readerGestureFrames.clear();session=null;closeBookTheme();dialog.classList.remove('vl-book-open');if($('#vlReader')){$('#vlReader').hidden=true;$('#vlBody').replaceChildren()}selectedText='';if(currentPage==='books')render();
}
dialog.addEventListener('close',closeSession);
window.addEventListener('resize',()=>scheduleReaderLayout());
window.addEventListener('message',onReaderFrameGesture);
window.addEventListener('pagehide',savePosition);
document.addEventListener('keydown',e=>{if(session&&dialog.open&&!document.querySelector('dialog[open]:not(#readerDialog)')&&!e.target.closest?.('input,textarea,select')){if(e.key==='ArrowRight'){e.preventDefault();turn(1)}else if(e.key==='ArrowLeft'){e.preventDefault();turn(-1)}}});
/* Backup: validate archive before state switch. New media/chapter IDs are staged; old
   records are deliberately not pruned on restore, so failure cannot destroy old resources. */
function localExtras(includeDrafts=true){
 const extra={};
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k===ACTIVE_THEME_KEY||k===PLAYER_DOCK_KEY||k===RICH||includeDrafts&&k.startsWith(DRAFT))extra[k]=localStorage.getItem(k)}
 return extra;
}
function validateState(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.hasOwn(raw,'__proto__')||!Array.isArray(raw.stories)||!Array.isArray(raw.series))throw Error('备份缺少有效番外/系列数据');
 delete raw.retiredBookData;for(const b of Array.isArray(raw.books)?raw.books:[])if(b&&typeof b==='object')delete b.chapterStorageId;
 const arrays={stories:'title',series:'name',characters:'name',tracks:'title',playlists:'name',themes:'name',regexRules:'name',books:'title',stars:'text'};
 for(const [key,field] of Object.entries(arrays)){
   if(raw[key]===undefined)continue;if(!Array.isArray(raw[key]))throw Error('无效 '+key+' 数据');
   const seen=new Set();for(const item of raw[key]){
     if(!item||!safeId(item.id)||seen.has(item.id)||typeof item[field]!=='string')throw Error('备份存在无效/重复 ID：'+key);seen.add(item.id);
     for(const f of ['tags','characterIds','trackIds','history','storyIds'])if(item[f]!==undefined&&!Array.isArray(item[f]))throw Error('无效 '+key+' '+f);
     if(key==='books'&&(!Number.isSafeInteger(item.chapterCount)||item.chapterCount<1||item.chapterCount>100000))throw Error('藏书章节数无效');
     if(key==='themes'&&typeof item.css!=='string')throw Error('主题 CSS 无效');
   }
 }
 if(raw.coverAssets!==undefined){if(!raw.coverAssets||typeof raw.coverAssets!=='object'||Array.isArray(raw.coverAssets))throw Error('封面资源无效');for(const [id,v] of Object.entries(raw.coverAssets))if(!safeId(id)||typeof v!=='string'||!/^data:image\/(?:jpeg|png|gif|webp|avif);base64,/i.test(v))throw Error('封面资源无效')}
 for(const x of [...raw.stories,...(raw.books||[])])if(String(x.cover||'').startsWith('cover-ref:')&&!raw.coverAssets?.[x.cover.slice(10)])throw Error('缺少封面资源');
 return {...structuredClone(seed),...raw,settings:{...seed.settings,...(raw.settings||{})},player:{...seed.player,...(raw.player||{}),isPlaying:false},books:raw.books||[],stars:raw.stars||[],regexRules:raw.regexRules||[],themes:raw.themes?.length?raw.themes:structuredClone(seed.themes)};
}
async function exportFull(options={}){
 const original=localStorage.getItem(KEY),packed=stateForStorage(),entries=[],manifest={format:'violets-storybook-full',version:1,createdAt:new Date().toISOString(),media:[],books:[]};
 delete packed.retiredBookData;packed.books=(packed.books||[]).map(({chapterStorageId,...b})=>b);
 if(options.history===false)packed.stories=packed.stories.map(x=>({...x,history:[]}));
 entries.push(['state.json',JSON.stringify(packed)],['local.json',JSON.stringify(localExtras(options.drafts!==false))]);
 for(const t of packed.tracks||[]){if(t.kind!=='file')continue;const record=await getAudioRecord(t.id);if(!record?.blob){manifest.media.push({id:t.id,missing:true});continue}
   const path='audio/'+t.id+'.bin';manifest.media.push({id:t.id,path,name:record.name,type:record.type,size:record.blob.size});entries.push([path,record.blob])}
 for(const b of packed.books||[]){
   const path='books/'+b.id+'.jsonl',chunks=[];let texts=[],chars=0;for(let i=1;i<=b.chapterCount;i++){const row=await chapter(b.id,i);if(!row)throw Error('藏书章节缺失：'+b.title+' 第 '+i+' 章，未生成不完整备份');const copy={...row,bookId:b.id};if(options.history===false)delete copy.previousText;if(options.drafts===false)delete copy.draftText;const line=JSON.stringify(copy)+'\n';texts.push(line);chars+=line.length;if(texts.length>=24||chars>=4*1024*1024){chunks.push(new Blob(texts));texts=[];chars=0}}if(texts.length)chunks.push(new Blob(texts));
   entries.push([path,new Blob(chunks,{type:'application/jsonl'})]);manifest.books.push({id:b.id,path,count:b.chapterCount});
 }
 entries.push(['manifest.json',JSON.stringify(manifest)]);
 const zip=await VioletZip.write(entries);if(localStorage.getItem(KEY)!==original)throw Error('备份期间收藏发生变化，请重试以获得一致备份。');return {zip,missing:manifest.media.filter(x=>x.missing).length};
}
function backupDialog(){
 const d=modal('fullBackup','完整 ZIP 备份',`<form><label class="vl-check"><input type="checkbox" name="history" checked> 包含历史版本</label><label class="vl-check"><input type="checkbox" name="drafts" checked> 包含未保存草稿</label><p class="muted">包含番外、藏书、摘星、封面、已保存音频、主题及美化互动。外部直链只保存链接。ZIP 上限 2 GB。</p><p role="status" id="vlBackupStatus"></p><div class="modal-actions"><button class="button primary">导出 ZIP</button></div></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(backupBusy)return;backupBusy=true;const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;d.querySelector('#vlBackupStatus').textContent='正在打包，请勿关闭页面…';
  try{const result=await exportFull({history:f.elements.history.checked,drafts:f.elements.drafts.checked});download('Violets-Storybook-full-'+new Date().toISOString().slice(0,10)+'.zip',result.zip);d.close();toast('完整 ZIP 已导出'+(result.missing?'；'+result.missing+' 个音频文件已缺失，已标注':'。'))}
  catch(err){msgError(err);d.querySelector('#vlBackupStatus').textContent=err.message}finally{backupBusy=false;b.disabled=false}
 };
}
async function parseArchive(file){
 if(/\.json$/i.test(file.name)){const raw=validateState(JSON.parse(await file.text()));if(raw.books.length)throw Error('此 JSON 包含藏书索引但不含章节，请使用完整 ZIP');return {raw,local:{},manifest:{media:[],books:[]},zip:null}}
 const zip=await VioletZip.read(file);
 const manifest=JSON.parse(await (await zip.get('manifest.json')).text());
 if(manifest.format!=='violets-storybook-full'||manifest.version!==1||!Array.isArray(manifest.media)||!Array.isArray(manifest.books))throw Error('不支持的备份版本');
 const raw=validateState(JSON.parse(await (await zip.get('state.json')).text())),local=JSON.parse(await (await zip.get('local.json')).text());
 if(!local||typeof local!=='object'||Array.isArray(local))throw Error('独立数据格式错误');
 for(const [key,value] of Object.entries(local))if((key!==ACTIVE_THEME_KEY&&key!==PLAYER_DOCK_KEY&&key!==RICH&&!key.startsWith(DRAFT))||typeof value!=='string')throw Error('独立数据路径不安全');
 if(local[RICH]){const r=JSON.parse(local[RICH]);if(!r||typeof r!=='object'||Array.isArray(r))throw Error('互动数据格式错误')}
 const seen=new Set();for(const m of manifest.books){if(!safeId(m.id)||seen.has(m.id)||m.path!=='books/'+m.id+'.jsonl'||!raw.books.some(b=>b.id===m.id&&b.chapterCount===m.count))throw Error('藏书清单无效');seen.add(m.id)}
 if(seen.size!==raw.books.length)throw Error('缺少藏书章节清单');
 const mediaSeen=new Set();for(const m of manifest.media){if(!safeId(m.id)||mediaSeen.has(m.id)||!raw.tracks.some(t=>t.id===m.id&&t.kind==='file')||(!m.missing&&(m.path!=='audio/'+m.id+'.bin'||!Number.isSafeInteger(m.size)||m.size<0)))throw Error('音频清单无效');mediaSeen.add(m.id)}
 return {raw,local,manifest,zip};
}
function mergeUnique(old,incoming){const ids=new Set(old.map(x=>x.id));return [...old,...incoming.filter(x=>!ids.has(x.id))]}
function restoreDialog(){
 const d=modal('fullRestore','导入备份',`<form><label>选择备份 ZIP 或旧版 JSON<input required type="file" name="file" accept=".zip,.json,application/zip,application/json"></label><label>恢复方式<select name="mode"><option value="merge">合并（已有 ID 保留，不覆盖）</option><option value="replace">完整恢复（替换收藏索引）</option><option value="select">选择性恢复（合并）</option></select></label><div id="vlCategories" hidden><label><input type="checkbox" name="stories" checked> 番外、角色、系列</label><label><input type="checkbox" name="books" checked> 长篇藏书</label><label><input type="checkbox" name="stars" checked> 摘星、书签</label><label><input type="checkbox" name="themes" checked> 主题、美化规则</label><label><input type="checkbox" name="music" checked> 音乐、歌单</label><label><input type="checkbox" name="settings" checked> 阅读设置</label></div><p class="muted">合并遇到同 ID 时保留当前内容；完整恢复会替换正式收藏索引。旧 JSON 没有音频文件本体。执行前建议先导出 ZIP。</p><p id="vlRestoreStatus" role="status"></p><div class="modal-actions"><button class="button primary">检查并恢复</button></div></form>`);
 const f=d.querySelector('form');f.elements.mode.onchange=()=>d.querySelector('#vlCategories').hidden=f.elements.mode.value!=='select';
 f.onsubmit=async e=>{e.preventDefault();if(backupBusy)return;backupBusy=true;const btn=f.querySelector('button');btn.disabled=true;d.querySelector('.modal-head button').disabled=true;const lock=e=>e.preventDefault();d.addEventListener('cancel',lock);
   const status=d.querySelector('#vlRestoreStatus');status.textContent='正在验证文件…';
   try{const a=await parseArchive(f.elements.file.files[0]);const mode=f.elements.mode.value;if(!confirm('已识别 '+a.raw.stories.length+' 篇番外、'+a.raw.books.length+' 本藏书。'+(mode==='replace'?'确认替换当前收藏索引？':'确认合并？')))return;
     const cats=Object.fromEntries(['stories','books','stars','themes','music','settings'].map(k=>[k,mode!=='select'||f.elements[k].checked]));
     status.textContent='正在恢复并校验资源…';await restoreArchive(a,mode,cats);d.close();render();toast('备份恢复成功。');
   }catch(err){status.textContent=err.message;msgError(err)}finally{backupBusy=false;btn.disabled=false;d.querySelector('.modal-head button').disabled=false;d.removeEventListener('cancel',lock)}
 };
}
async function restoreArchive(a,mode,cats){
 const {raw,manifest,zip}=a,replace=mode==='replace',old=state,oldExtras=localExtras(),initialMain=localStorage.getItem(KEY),incoming=structuredClone(raw),stagedBooks=[],stagedAudio=[];
 let extras=Object.create(null),newState;
 const ids=new Map(),audioIds=new Map();
 try{
   if(cats.books)for(const item of manifest.books){
     const book=incoming.books.find(b=>b.id===item.id),originId=book.originId||item.id;
     const existing=B().find(x=>x.id===item.id||(x.originId||x.id)===originId);
     if(!replace&&existing){ids.set(item.id,existing.id);book.id=existing.id;continue}
     // Preserve original logical IDs on a fresh device; stage collision replacements under new IDs.
     const alreadyStored=bookBy(item.id)||await chapter(item.id,1);
     const newId=alreadyStored?uid('book'):item.id;ids.set(item.id,newId);book.id=newId;book.originId=originId;stagedBooks.push(newId);
     const file=await zip.get(item.path);let count=0,batch=[],batchChars=0;
     for await(const [,line] of lines(file,64*1024*1024)){if(!line.trim())continue;const row=JSON.parse(line);if(row.bookId!==item.id||row.number!==++count||!row.message||typeof row.message.mes!=='string'||typeof row.title!=='string'||!Array.isArray(row.before))throw Error('藏书章节数据损坏');
       validateChapterEdition(row);row.bookId=newId;batch.push(row);batchChars+=line.length;if(batch.length>=48||batchChars>=4*1024*1024){await writeChapters(batch);batch=[];batchChars=0}}
     if(batch.length)await writeChapters(batch);if(count!==item.count)throw Error('藏书章节数不符');
   }
   if(cats.music)for(const m of manifest.media){
     const t=incoming.tracks.find(t=>t.id===m.id),originId=t.originId||m.id;
     const existing=old.tracks.find(x=>x.id===m.id||(x.originId||x.id)===originId);
     if(!replace&&existing){audioIds.set(m.id,existing.id);t.id=existing.id;continue}
     if(m.missing){if(await getAudioRecord(m.id)){const id=uid('track');audioIds.set(m.id,id);t.id=id}t.originId=originId;t.audioStored=false;continue}
     const blob=await zip.get(m.path);if(blob.size!==m.size)throw Error('音频大小校验失败');
     const newId=await getAudioRecord(m.id)?uid('track'):m.id;audioIds.set(m.id,newId);stagedAudio.push(newId);t.id=newId;t.originId=originId;
     await saveAudioRecord(newId,new File([blob],String(m.name||'audio'),{type:String(m.type||'application/octet-stream')}));t.audioStored=true;
   }
   if(cats.music&&!zip)for(const t of incoming.tracks)if(t.kind==='file')t.audioStored=!!(await getAudioRecord(t.id));
   const remapAudio=x=>audioIds.get(x)||x,remapBook=x=>ids.get(x)||x;
   const remapMusic=obj=>{if(Array.isArray(obj?.trackIds))obj.trackIds=obj.trackIds.map(remapAudio)};
   incoming.playlists.forEach(remapMusic);for(const x of [...incoming.stories,...incoming.series,...incoming.characters]){remapMusic(x.music);remapMusic(x.defaultMusic);remapMusic(x)}
   incoming.player.trackId=remapAudio(incoming.player.trackId);
   incoming.regexRules.forEach(r=>{if(r.scope==='books')r.storyIds=(r.storyIds||[]).map(remapBook)});
   incoming.stars.forEach(x=>{if(x.kind==='book')x.sourceId=remapBook(x.sourceId)});
   // Merge cover dictionaries without risking a collision with the current asset.
   const coverAssets=Object.assign(Object.create(null),replace?{}:old.coverAssets||{}),coverMap=new Map();
   for(const [id,value] of Object.entries(incoming.coverAssets||{})){let dest=id;if(Object.hasOwn(coverAssets,id)&&coverAssets[id]!==value)dest=uid('cover');coverAssets[dest]=value;coverMap.set(id,dest)}
   for(const entry of [...incoming.stories,...incoming.books])if(String(entry.cover||'').startsWith('cover-ref:'))entry.cover='cover-ref:'+(coverMap.get(entry.cover.slice(10))||entry.cover.slice(10));
   newState=replace?incoming:{...old};
   if(!replace){
     for(const [group,keys] of Object.entries({stories:['stories','characters','series'],books:['books'],stars:['stars'],themes:['themes','regexRules'],music:['tracks','playlists']}))if(cats[group])for(const k of keys)newState[k]=mergeUnique(old[k]||[],incoming[k]||[]);
     // Selective book import retains required role/series metadata and selected rule scopes only if requested.
     if(cats.books){newState.characters=mergeUnique(newState.characters||old.characters,incoming.characters||[]);newState.series=mergeUnique(newState.series||old.series,incoming.series||[])}
     if(cats.settings)newState.settings={...old.settings,...incoming.settings};
   }
   newState.coverAssets=coverAssets;if(replace&&Array.isArray(old.retiredBookData))newState.retiredBookData=old.retiredBookData;
   if(!newState.themes.some(x=>x.id===newState.activeThemeId)){newState.activeThemeId=newState.themes.find(x=>x.active)?.id||newState.themes[0].id}
   if(replace)newState.themes=newState.themes.map(x=>({...x,active:x.id===newState.activeThemeId}));
   // Original extras are retained for merge. Full restore removes only known slots after staging.
   if(replace&&zip){for(const [k,v] of Object.entries(a.local))extras[k]=v}
   else {
     extras={...oldExtras};
     if(cats.stories)for(const [k,v] of Object.entries(a.local))if(k.startsWith(DRAFT)&&!Object.hasOwn(extras,k)&&!old.stories.some(x=>DRAFT+x.id===k))extras[k]=v;
   }
   if(zip&&(cats.stories||cats.books)){
     const imported=JSON.parse(a.local[RICH]||'{}'),current=replace?{}:JSON.parse(oldExtras[RICH]||'{}');
     for(const [k,v] of Object.entries(imported)){
       let out=k;const oldBook=[...ids.keys()].find(id=>k.startsWith(id+'--ch-'));
       if(oldBook)out=ids.get(oldBook)+k.slice(oldBook.length);
       if(!Object.hasOwn(current,out))Object.defineProperty(current,out,{value:v,enumerable:true,writable:true,configurable:true});
     }
     extras[RICH]=JSON.stringify(current);
   }
   if(replace){const theme=newState.themes.find(t=>t.id===newState.activeThemeId);extras[ACTIVE_THEME_KEY]=JSON.stringify(theme)}
   const beforeMain=localStorage.getItem(KEY);
   if(beforeMain!==initialMain||JSON.stringify(localExtras())!==JSON.stringify(oldExtras))throw Error('恢复期间收藏数据在其他页面发生变化；已取消恢复，请关闭其他页面后重试。');
   const packed=stateForStorage(newState);let extrasTouched=false;
   await VioletCollection.save(packed,{beforeCommit(){
     if(localStorage.getItem(KEY)!==initialMain||JSON.stringify(localExtras())!==JSON.stringify(oldExtras))throw Error('恢复期间收藏发生变化，已取消恢复。');
     extrasTouched=true;
     if(replace&&zip)for(const k of Object.keys(oldExtras))if(!Object.hasOwn(extras,k))localStorage.removeItem(k);
     for(const [k,v] of Object.entries(extras))localStorage.setItem(k,v);
   },rollback(){
     if(!extrasTouched)return;
     for(const k of Object.keys(extras))if(!Object.hasOwn(oldExtras,k))localStorage.removeItem(k);
     for(const [k,v] of Object.entries(oldExtras))localStorage.setItem(k,v);
   }});adoptPacked(newState,packed);
 }catch(err){for(const id of stagedBooks)await eraseBook(id).catch(console.warn);for(const id of stagedAudio)await deleteAudioRecord(id).catch(console.warn);throw err}
 // Old audio and chapters intentionally survive replacement; never prune them inside import.
 audio.pause();localTrackUrls.forEach(url=>URL.revokeObjectURL(url));localTrackUrls.clear();
 state=newState;cache.clear();chapterCache.clear();applyActiveTheme(getActiveTheme());await initializePersistentAudio();
}
async function chapterWaste(){
 const result={history:0,historyBytes:0,drafts:0,draftBytes:0};
 for(const b of B())for(let first=1;first<=b.chapterCount;first+=48){
   for(const row of await physicalRows(bookDataId(b),first,Math.min(first+47,b.chapterCount))){
     if(typeof row.previousText==='string'){result.history++;result.historyBytes+=bytes(row.previousText)}
     if(typeof row.draftText==='string'){result.drafts++;result.draftBytes+=bytes(row.draftText)}
   }
 }return result;
}
async function clearChapterWaste(history,drafts){
 if(!history&&!drafts)return;
 await withBookWrite(async()=>{
   for(const b of B())assertBookCurrent(b);
   for(const b of B()){
     let removed=false;
     for(let first=1;first<=b.chapterCount;first+=48){
       const rows=await physicalRows(bookDataId(b),first,Math.min(first+47,b.chapterCount)),updates=[];
       for(const row of rows){const next={...row};
         if(history)delete next.previousText;if(drafts)delete next.draftText;
         if(!sameMessages(row,next))updates.push(next)
       }if(updates.length){await writeChapters(updates);removed=true}
     }
     if(removed){b.bodyRevision=Number(b.bodyRevision||0)+1;publishingBookUpdate=true;try{if(!persist(null))throw Error('部分废弃版本已清理，索引保存失败，请刷新核对。')}finally{publishingBookUpdate=false}}
   }
   cache.clear();
 });
}
async function storageDialog(){
 const editionWaste=await chapterWaste();
 const initialMain=localStorage.getItem(KEY),initialExtras=localExtras();
 const activeData=new Set(B().map(bookDataId)),retiredData=(Array.isArray(state.retiredBookData)?state.retiredBookData:[]).filter(x=>safeId(x?.id)&&!activeData.has(x.id));
 const histories=state.stories.filter(s=>s.history?.length),draftKeys=Object.keys(localExtras()).filter(k=>k.startsWith(DRAFT));
 const historySize=histories.reduce((n,s)=>n+bytes(s.history),0),draftSize=draftKeys.reduce((n,k)=>n+bytes(localStorage.getItem(k)||''),0);
 const packed=stateForStorage(),used=new Set();
 // Check references recursively in saved state except asset dictionary.
 const walk=x=>{if(typeof x==='string'&&x.startsWith('cover-ref:'))used.add(x.slice(10));else if(x&&typeof x==='object')Object.values(x).forEach(walk)};
 const {coverAssets,...without}=packed;walk(without);
 const orphans=Object.keys(coverAssets||{}).filter(k=>!used.has(k));
 const orphanSize=orphans.reduce((sum,id)=>sum+bytes(coverAssets[id]),0);
 let estimate='',persisted='未知',localBytes=0;try{const e=await navigator.storage.estimate();estimate='浏览器估计本站使用 '+human(e.usage||0)+'；估算可用 '+human(Math.max(0,(e.quota||0)-(e.usage||0)))+'（非保证容量）。';persisted=await navigator.storage.persisted()?'已授权':'未授权'}catch{}
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(KEY))localBytes+=bytes(localStorage.getItem(k)||'')}
 const breakdown='收藏索引及设置（localStorage 文本）：'+human(localBytes)+'；持久化存储：'+persisted+'。';
 const storyBytes=state.stories.reduce((n,s)=>n+bytes(s.body||'')+bytes(s.raw||''),0),imageBytes=Object.values(packed.coverAssets||{}).reduce((n,v)=>n+bytes(v),0)+[...(state.characters||[]),...(state.series||[])].reduce((n,v)=>n+bytes(v.avatar||''),0);
 const types='番外正文及原文 '+human(storyBytes)+' · 历史 '+human(historySize)+' · 本地图片编码 '+human(imageBytes)+' · 藏书 '+B().reduce((n,b)=>n+b.chapterCount,0)+' 章 · 音乐 '+state.tracks.filter(t=>t.kind==='file').length+' 个本地文件。逻辑大小不等于数据库实际占用。';
 let oldPayloads=[];try{oldPayloads=await VioletCollection.garbage()}catch{}const garbageSize=oldPayloads.reduce((sum,row)=>sum+row.bytes,0);
 const d=modal('storageManage','存储管理',`<p>${esc(estimate)}</p><p>${esc(breakdown)}</p><p>${esc(types)}</p><p>正式收藏、角色、音乐、摘星、互动记录及在用封面不会被安全清理。</p><form><label><input type="checkbox" name="history" ${histories.length?'':'disabled'}> 历史版本 · ${histories.reduce((n,s)=>n+s.history.length,0)} 条 · ${human(historySize)}</label><label><input type="checkbox" name="drafts" ${draftKeys.length?'':'disabled'}> 未保存草稿 · ${draftKeys.length} 条 · ${human(draftSize)}</label><label><input type="checkbox" name="chapterHistory" ${editionWaste.history?'':'disabled'}> 长篇正文历史版本 · ${editionWaste.history} 条 · ${human(editionWaste.historyBytes)}</label><label><input type="checkbox" name="chapterDrafts" ${editionWaste.drafts?'':'disabled'}> 长篇未保存草稿 · ${editionWaste.drafts} 条 · ${human(editionWaste.draftBytes)}</label><label><input type="checkbox" name="cache" ${(cache.size+chapterCache.size)?'':'disabled'}> 本次阅读临时缓存 · ${cache.size+chapterCache.size} 项</label><label><input type="checkbox" name="covers" ${orphans.length?'':'disabled'}> 未引用共享封面 · ${orphans.length} 张 · ${human(orphanSize)}</label><label><input type="checkbox" name="retiredBooks" ${retiredData.length?'':'disabled'}> 藏书续更后的旧章节数据 · ${retiredData.reduce((n,x)=>n+(x.count||0),0)} 章</label><label><input type="checkbox" name="payloads" ${oldPayloads.length?'':'disabled'}> 已替换的旧存储副本（超过 24 小时） · ${oldPayloads.length} 项 · ${human(garbageSize)}</label><p class="muted">清理旧章节和编辑版本前请关闭其他收藏馆标签页。草稿与历史删除后不可恢复，不会清除在用藏书或正式收藏。</p><p id="vlCleanEstimate">预计清理 0 B</p><div class="modal-actions"><button class="button primary">清理所选</button></div></form>`);
 const f=d.querySelector('form');f.onchange=()=>d.querySelector('#vlCleanEstimate').textContent='预计清理 '+human((f.elements.history.checked?historySize:0)+(f.elements.drafts.checked?draftSize:0)+(f.elements.chapterHistory.checked?editionWaste.historyBytes:0)+(f.elements.chapterDrafts.checked?editionWaste.draftBytes:0)+(f.elements.covers.checked?orphanSize:0)+(f.elements.payloads.checked?garbageSize:0))+'（不含内存缓存及旧章节数据）';
 f.onsubmit=async e=>{e.preventDefault();if(localStorage.getItem(KEY)!==initialMain||JSON.stringify(localExtras())!==JSON.stringify(initialExtras)){d.close();toast('收藏数据已变化，请重新打开清理预览。');return}if(![...f.querySelectorAll('input')].some(x=>x.checked))return toast('请选择要清理的项目');
   if(!confirm('确认删除所选历史、草稿或缓存等数据？清理旧藏书章节前请关闭其他收藏馆标签页，正式收藏不会受影响。'))return;
   const oldStories=state.stories,oldAssets=state.coverAssets,oldDrafts=Object.fromEntries(draftKeys.map(k=>[k,localStorage.getItem(k)]));
   try{if(f.elements.history.checked)state.stories=state.stories.map(s=>({...s,history:[]}));
     if(f.elements.covers.checked){state.coverAssets={...(state.coverAssets||{})};for(const k of orphans)delete state.coverAssets[k]}
     if(f.elements.drafts.checked)draftKeys.forEach(k=>localStorage.removeItem(k));
     if(!await persistLarge(null))throw Error(lastStorageError||'无法保存清理结果');
     if(f.elements.payloads.checked)try{await VioletCollection.cleanGarbage(oldPayloads.map(x=>x.id))}catch(error){console.warn(error);toast('部分旧副本暂未清理，请稍后重试。')}
     await clearChapterWaste(f.elements.chapterHistory.checked,f.elements.chapterDrafts.checked);
     if(f.elements.cache.checked){cache.clear();chapterCache.clear()}
     if(f.elements.retiredBooks.checked){const btn=f.querySelector('button[type=submit],button');btn.disabled=true;d.querySelector('.modal-head button').disabled=true;const removed=new Set();for(const entry of retiredData){if(B().some(b=>bookDataId(b)===entry.id))continue;try{await eraseBook(entry.id);removed.add(entry.id)}catch(err){console.warn(err)}}state.retiredBookData=(state.retiredBookData||[]).filter(x=>!removed.has(x.id));persist(null);}
     d.close();render();toast('已清理选择的数据');void storageDialog();
   }catch(err){state.stories=oldStories;state.coverAssets=oldAssets;for(const [k,v] of Object.entries(oldDrafts))if(v!==null)localStorage.setItem(k,v);msgError(err)}
 };
}
const archiveQueries={characters:'',series:'',themes:''};
function installArchiveSearch(){
 const page=currentPage;if(!Object.hasOwn(archiveQueries,page))return;
 const area=$('#pageContent'),theme=page==='themes',grid=theme?area.querySelector('#violet-fold-theme'):area.querySelector('.module-grid');if(!grid)return;
 const selector=theme?'edit-theme':page==='characters'?'character-stories':'edit-series',records=theme?state.themes:page==='characters'?state.characters:state.series;
 const items=[...grid.querySelectorAll('[data-action="'+selector+'"]')].map(button=>({node:button.closest(theme?'.list-row':'.panel'),record:records.find(r=>r.id===button.dataset.id)})).filter(x=>x.node&&x.record);
 const search=document.createElement('div');search.className='toolbar vl-archive-search';const label=theme?'搜索主题名称…':page==='characters'?'搜索角色姓名、简介…':'搜索系列名称…';
 search.innerHTML=`<input type="search" id="vlArchiveQuery" placeholder="${esc(label)}" aria-label="${esc(label)}"><button type="button" class="pill" id="vlArchiveClear" hidden>清空</button><span class="muted vl-archive-count" role="status"></span>`;
 const empty=document.createElement('div');empty.className='empty vl-archive-empty';empty.hidden=true;empty.textContent='没有符合条件的'+(theme?'主题':page==='characters'?'角色':'系列')+'。';
 if(theme){grid.prepend(search);grid.append(empty)}else{grid.before(search);grid.after(empty)}
 const input=search.querySelector('input'),clear=search.querySelector('button'),count=search.querySelector('[role=status]');input.value=archiveQueries[page];
 function paint(){archiveQueries[page]=input.value;const q=input.value.trim().toLowerCase();let matches=0;
   for(const {node,record} of items){const words=page==='characters'?[record.name,record.description]:[record.name];const show=!q||words.join(' ').toLowerCase().includes(q);node.classList.toggle('vl-archive-hidden',!show);if(show)matches++}
   clear.hidden=!input.value;count.textContent=q?matches+' / '+items.length:'共 '+items.length+(theme?' 个主题':page==='characters'?' 位角色':' 个系列');empty.hidden=!(q&&matches===0);
 }
 input.addEventListener('input',paint);clear.onclick=()=>{input.value='';paint();input.focus()};paint();
}
const legacyRender=render,legacyAction=action;
titles.books='把漫长的故事装订成书';titles.stars='把心动的瞬间收藏起来';
render=function(){
 if(currentPage==='books'||currentPage==='stars'){
   $('#pageTitle').textContent=titles[currentPage];$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===currentPage));currentPage==='books'?renderBooks():renderStars();
 }else{
   legacyRender();enhanceBookRelations();installArchiveSearch();
   if(currentPage==='settings'){
     const oldRestore=$('#restoreFile');if(oldRestore)oldRestore.closest('.panel').querySelectorAll('p').forEach(p=>{if(p.textContent.includes('不支持 ZIP'))p.textContent='完整迁移请选择 ZIP；旧 JSON 仍可兼容导入。'});
     const panel=document.createElement('section');panel.className='panel';panel.style.marginTop='16px';panel.innerHTML='<h3>完整备份与存储管理</h3><div class="toolbar"><button class="button primary" data-vl="backup">导出完整 ZIP</button><button class="button secondary" data-vl="restore">导入 ZIP / JSON</button><button class="button secondary" data-vl="storage">安全清理</button><button class="button secondary" data-lock-access>退出登录</button></div>';
     $('#pageContent').append(panel);
   }
 }
};
action=function(name,id,button){
 if(name==='import-json'){restoreDialog();return}
 if(name==='export-json'&&B().length){void (async()=>{if(!confirm('JSON 仅包含番外等旧版数据，不包含长篇章节与本地音频。建议使用完整 ZIP。仍导出 JSON？'))return;const data=stateForStorage();delete data.books;data.stars=data.stars.filter(x=>x.kind!=='book');download('Violets-Storybook-backup.json',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))})();return}
 if(name==='clear-data'&&B().length){toast('为保护长篇藏书，请使用安全清理或完整备份恢复。');return}
 return legacyAction(name,id,button);
};
const legacyOpenReader=openReader;
openReader=function(st){selectedText='';legacyOpenReader(st);let b=$('#readerStar');if(!b){b=document.createElement('button');b.id='readerStar';b.className='pill';b.textContent='摘星';$('#readerMusic').after(b)}b.onclick=()=>addStar('story',st.id,0,getSelection()?.toString()||selectedText)};
$('#quickImport').onclick=()=>currentPage==='books'?importDialog():openStory();
$('#nav [data-page=books]')?.addEventListener('click',resetBookFilters,true);
$('#nav [data-page=stars]')?.addEventListener('click',resetStarFilters,true);
for(const page of Object.keys(archiveQueries))$('#nav [data-page='+page+']')?.addEventListener('click',()=>{archiveQueries[page]=''},true);
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-vl]');if(!btn)return;const k=btn.dataset.vl,id=btn.dataset.id,b=bookBy(id),s=session,star=S().find(x=>x.id===id);
 if(k==='import')importDialog();
 else if(k==='character-books'){if(!state.characters.some(c=>c.id===id))return;resetBookFilters();bookRoleFilter=id;go('books')}
 else if(k==='all-books'){resetBookFilters();go('books')}
 else if(k==='layout'){state.settings.bookLayout=state.settings.bookLayout==='list'?'cover':'list';persist(null);render()}
 else if(k==='read'&&b)void openBook(b);
 else if(k==='read-guide')void openGuide(btn);
 else if(k==='manage'&&b)bookMenu(b);
  else if(k==='edit-book'&&b){$('#bookMenu')?.close();manageBook(b)}
  else if(k==='update-book'&&b){$('#bookMenu')?.close();updateBookDialog(b)}
  else if(k==='slim-book'&&b){$('#bookMenu')?.close();slimBookDialog(b)}
  else if(k==='export-book'&&b){$('#bookMenu')?.close();exportBookDialog(b)}
 else if(k==='delete-book'&&b)void deleteBook(b);
 else if(k==='tools')$('#vlTools').hidden=!$('#vlTools').hidden;
 else if(k==='close-reader')dialog.close();
 else if(k==='toc')openDir();
 else if(k==='prev-ch'&&s)void loadChapter(s.number-1);
 else if(k==='next-ch'&&s)void loadChapter(s.number+1);
 else if(k==='prefs')prefs();
 else if(k==='more')moreBook();
 else if(k==='star'&&s)addStar('book',s.book.id,s.number,getSelection()?.toString()||selectedText);
 else if(k==='star-open'&&star){if(star.kind==='book'){const src=bookBy(star.sourceId);if(src)void openBook(src,star.chapter,{ratio:bookmarkRatio(star),version:bookmarkVersion(star),text:star.type==='bookmark'?'':star.text});else toast('原藏书已删除，摘录仍保留。')}else{const src=state.stories.find(x=>x.id===star.sourceId);if(src){openReader(src);locateExcerpt($('#readerBody'),star.text)}else toast('原番外已删除，摘录仍保留。')}}
 else if(k==='star-edit'&&star){const text=prompt('批注',star.note||'');if(text!==null){const old=star.note;star.note=text;if(!persist(null))star.note=old;render()}}
 else if(k==='star-delete'&&star){if(deleteStarRecord(star))render()}
 else if(k==='backup')backupDialog();else if(k==='restore')restoreDialog();else if(k==='storage')void storageDialog();
});
// Existing version/draft buttons: restore into the editor, never overwrite formal content without Save.
let editSnapshots=[],editRedo=[],editApplying=false;
const oldOpenEdit=openEdit;
openEdit=function(st){oldOpenEdit(st);editSnapshots=[$('#editForm').elements.body.value];editRedo=[]};
const editBody=$('#editForm').elements.body;
editBody.addEventListener('input',()=>{if(!editApplying&&editSnapshots.at(-1)!==editBody.value){editSnapshots.push(editBody.value);if(editSnapshots.length>30)editSnapshots.shift();editRedo=[]}});
function editText(text){editApplying=true;editBody.value=text;editBody.dispatchEvent(new Event('input',{bubbles:true}));editApplying=false}
$('#restoreDraft').onclick=()=>{const draft=localStorage.getItem(DRAFT+editingId);if(draft===null)return toast('没有未保存草稿');editSnapshots.push(draft);editRedo=[];editText(draft);toast('已将草稿恢复到编辑框，保存后才覆盖正式版本。')};
$('#editUndo').onclick=()=>{if(editSnapshots.length<2)return;editRedo.push(editSnapshots.pop());editText(editSnapshots.at(-1))};
$('#editRedo').onclick=()=>{if(!editRedo.length)return;const txt=editRedo.pop();editSnapshots.push(txt);editText(txt)};
$('#restoreHistory').onclick=()=>{const st=state.stories.find(s=>s.id===editingId),v=st?.history?.at(-1);if(!v)return toast('没有上一正式版本');if(!confirm('将上一版本恢复到编辑框？正式内容需要点击保存才会改变。'))return;editSnapshots.push(v.body||'');editRedo=[];editText(v.body||'');$('#editForm').elements.title.value=v.title||st.title};
$('#clearHistory').onclick=async()=>{const st=state.stories.find(s=>s.id===editingId);if(!st?.history?.length)return toast('没有历史版本');if(!confirm('永久清除这篇番外的历史版本？不影响正式正文及原始导入内容。'))return;const prev=st.history;st.history=[];if(!await persistLarge(null)){st.history=prev;return}toast('已删除 '+prev.length+' 条历史版本')};
$('#readerOriginalView').onclick=()=>{const st=state.stories.find(s=>s.id===readerId);if(!st)return;$('#sourceTitle').textContent='原始渲染';$('#sourceText').hidden=true;$('#originalRendered').hidden=false;$('#originalRendered').innerHTML=bodyHTML({body:st.raw??st.body??''});$('#sourceDialog').showModal()};
render();
// Only cache this app's static shell, never private collections.
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('service-worker.js').catch(console.warn);
})();
