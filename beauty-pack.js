/* Portable beauty packs: explicit allowlists only, never serialize the library.
   CSS and regex source are preserved verbatim. No local associations or source IDs. */
(function(root){
'use strict';
const FORMAT='violets-storybook-beauty-pack',THEME='violets-storybook-css-theme',RULE='violets-storybook-regex-rule';
const MAX_BYTES=64*1024*1024,MAX_ENTRY=5*1024*1024,MAX_ITEMS=500;
const kinds=['theme','regex'],scopes=['selected','all','books','global','all-books'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function exact(o,keys){
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!own(o,k)))throw Error('美化包字段无效或包含额外数据。');
}
function textValue(s,max,required=false){
 if(typeof s!=='string'||s.length>max||(required&&!s.trim()))throw Error('美化名称或内容格式无效、超过上限。');
 return s;
}
function themeData(t){
 return {name:textValue(t.name,160,true),type:textValue(t.type||'reading',60,true),css:textValue(t.css,MAX_ENTRY)};
}
function regexData(r){
 const name=textValue(r.name,120,true),findRegex=textValue(r.findRegex,1200,true),flags=textValue(r.flags??'',20),replaceString=textValue(r.replaceString??'',400000);
 const scope=r.scope??'all';if(!scopes.includes(scope))throw Error('正则作用范围无效。');
 if(r.enabled!==undefined&&typeof r.enabled!=='boolean')throw Error('正则开关状态无效。');
 // Match the existing regex editor's validation; never evaluate replacement code.
 let source=findRegex.trim(),f=flags.trim();const delimited=source.match(/^\/([\s\S]*)\/([dgimsuvy]*)$/);
 if(delimited){source=delimited[1];f=delimited[2]}
 if(!/^[dgimsuvy]*$/.test(f))throw Error('正则 flags 无效。');
 if(!f.includes('g')&&!f.includes('y'))f+='g';
 if(/\((?:[^()]|\\.){0,150}[+*](?:[^()]|\\.){0,150}\)\s*(?:[+*]|\{\d+,?\d*\})/.test(source))throw Error('检测到高风险嵌套量词。');
 const re=new RegExp(source,f);if(re.exec('')?.[0]==='')throw Error('正则不能匹配空字符串。');
 re.lastIndex=0;if(re.exec('a')?.[0]==='')throw Error('正则不能匹配零长度内容。');
 return {name,findRegex,flags,replaceString,scope,enabled:r.enabled!==false};
}
const filePath=(kind,index)=>(kind==='theme'?'themes/':'regex/')+String(index+1).padStart(4,'0')+'.json';
function serialize(kind,record){
 return kind==='theme'?{format:THEME,version:1,theme:themeData(record)}:{format:RULE,version:1,rule:regexData(record)};
}
function parseRecord(kind,data){
 if(kind==='theme'){
  exact(data,['format','version','theme']);if(data.format!==THEME||data.version!==1)throw Error('主题文件格式不匹配。');
  exact(data.theme,['name','type','css']);return themeData(data.theme);
 }
 exact(data,['format','version','rule']);if(data.format!==RULE||data.version!==1)throw Error('正则文件格式不匹配。');
 exact(data.rule,['name','findRegex','flags','replaceString','scope','enabled']);return regexData(data.rule);
}
function entries(selection){
 const themes=selection.themes??[],regex=selection.regex??[];
 if(!Array.isArray(themes)||!Array.isArray(regex)||!themes.length&&!regex.length||themes.length+regex.length>MAX_ITEMS)throw Error('请选择 1～500 款美化或正则。');
 const files=[],out=[];let bytes=0;
 function add(name,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});if(blob.size>MAX_ENTRY||(bytes+=blob.size)>MAX_BYTES)throw Error('美化包超过 64 MB 或单个 JSON 超过 5 MB。');out.push([name,blob])}
 for(const [kind,records] of [['theme',themes],['regex',regex]])records.forEach((record,i)=>{
  const path=filePath(kind,i);files.push({kind,path});add(path,serialize(kind,record));
 });
 add('manifest.json',{format:FORMAT,version:1,files});
 return out;
}
async function write(zip,selection){
 const blob=await zip.write(entries(selection));if(blob.size>MAX_BYTES)throw Error('美化 ZIP 超过 64 MB。');return blob;
}
async function read(zip,blob){
 const archive=await zip.read(blob,{maxBytes:MAX_BYTES,maxFiles:MAX_ITEMS+1,maxEntry:MAX_ENTRY});
 const manifest=JSON.parse(await (await archive.get('manifest.json')).text());
 exact(manifest,['format','version','files']);
 if(manifest.format!==FORMAT||manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length||manifest.files.length>MAX_ITEMS)throw Error('请选择收藏馆导出的美化 ZIP，不是完整收藏备份。');
 const seen=new Set(['manifest.json']),result=[];
 if(archive.names.length!==manifest.files.length+1)throw Error('美化包中存在未声明文件。');
 for(const item of manifest.files){
  exact(item,['kind','path']);if(!kinds.includes(item.kind)||typeof item.path!=='string'||!(item.kind==='theme'?/^themes\/\d{4}\.json$/:/^regex\/\d{4}\.json$/).test(item.path)||seen.has(item.path))throw Error('美化包文件路径或分类不正确。');
  seen.add(item.path);
  result.push({kind:item.kind,data:parseRecord(item.kind,JSON.parse(await (await archive.get(item.path)).text()))});
 }
 if(archive.names.some(n=>!seen.has(n)))throw Error('美化包包含额外文件。');
 return result;
}
// Plan both arrays without mutating current data. Identical names conflict only
// within their own type. Overwrite preserves local IDs; never auto-apply a theme
// or auto-enable imported regex. A protected active theme cannot be overwritten.
function planImport(collection,selected,policy,makeId){
 if(!['skip','copy','replace'].includes(policy))throw Error('未知重复处理方式。');
 if(!selected.length)throw Error('请至少选择一项美化。');
 const next={themes:[...(collection.themes||[])],regexRules:[...(collection.regexRules||[])]};
 const stats={themes:0,regex:0,skipped:0,protected:0};
 const active=new Set([collection.activeThemeId,...next.themes.filter(x=>x.active).map(x=>x.id)]);
 for(const item of selected){
  const kind=item.kind;if(!kinds.includes(kind))throw Error('未知美化类型。');
  const key=kind==='theme'?'themes':'regexRules',list=next[key],data=kind==='theme'?themeData(item.data):regexData(item.data);
  const matches=list.map((x,i)=>x.name===data.name?i:-1).filter(i=>i>=0);
  if(matches.length&&policy==='skip'){stats.skipped++;continue}
  if(matches.length&&policy==='replace'){
   if(matches.length!==1||(kind==='theme'&&active.has(list[matches[0]].id))){stats.skipped++;stats.protected++;continue}
   const i=matches[0],old=list[i];
   list[i]=kind==='theme'?{...old,...data,id:old.id,active:false}:{...old,...data,id:old.id,enabled:false,storyIds:old.scope===data.scope&&Array.isArray(old.storyIds)?old.storyIds.slice():[]};
  }else{
   // Use local-only identifiers so imported files cannot target other records.
   const name=matches.length?uniqueName(list,data.name):data.name;
   list.push(kind==='theme'?{...data,name,id:makeId('theme'),active:false}:{...data,name,id:makeId('rx'),enabled:false,storyIds:[]});
  }
  stats[kind==='theme'?'themes':'regex']++;
 }
 return {...next,stats};
}
function uniqueName(list,name){
 let n=2,candidate;do{const suffix='（'+n+++'）';candidate=name.slice(0,120-suffix.length)+suffix}while(list.some(x=>x.name===candidate));return candidate;
}
const api=Object.freeze({entries,write,read,planImport,MAX_BYTES,MAX_ENTRY,MAX_ITEMS});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(!root.document)return;
root.VioletBeautyPack=api;
let busy=false;
function node(tag,props={},children=[]){
 const el=document.createElement(tag);for(const [key,value] of Object.entries(props)){
  if(key==='text')el.textContent=value;else if(key==='class')el.className=value;else if(key==='type')el.type=value;else el.setAttribute(key,value)
 }el.append(...children);return el;
}
function btn(label,primary=false){return node('button',{type:'button',class:'button '+(primary?'primary':'secondary'),text:label})}
function makeDialog(title){
 if(document.getElementById('vlBeautyPack'))return null;
 const dlg=node('dialog',{id:'vlBeautyPack',class:'modal','aria-labelledby':'vlBeautyPackTitle'});
 const h=node('h2',{id:'vlBeautyPackTitle',text:title}),close=node('button',{type:'button',class:'icon-btn','aria-label':'关闭',text:'×'});
 close.onclick=()=>dlg.close();
 dlg.append(node('div',{class:'modal-head'},[h,close]));
 dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);return dlg;
}
function choices(title,items,checked){
 const field=node('fieldset',{class:'vl-pack-group'},[node('legend',{text:title+' · '+items.length+' 项'})]);
 const list=node('div',{class:'vl-pack-list'}),all=node('input',{type:'checkbox'}),selects=[];
 all.checked=checked&&items.length>0;all.disabled=!items.length;
 const allLabel=node('label',{class:'vl-pack-choice'},[all,node('span',{text:'全选 / 取消全选'})]);
 field.append(allLabel,list);
 for(const item of items){
  const input=node('input',{type:'checkbox'});input.checked=checked;selects.push({input,item});
  const name=item.data.name;list.append(node('label',{class:'vl-pack-choice'},[input,node('span',{text:name})]));
 }
 if(!items.length)list.append(node('p',{class:'muted',text:'暂无项目'}));
 const sync=()=>{all.checked=selects.length>0&&selects.every(x=>x.input.checked);all.indeterminate=!all.checked&&selects.some(x=>x.input.checked)};
 all.onchange=()=>{selects.forEach(x=>x.input.checked=all.checked);sync()};
 selects.forEach(x=>x.input.onchange=sync);
 return {field,selected:()=>selects.filter(x=>x.input.checked).map(x=>x.item)};
}
function statusNode(){return node('p',{role:'status',class:'muted','aria-live':'polite'})}
function openExport(){
 const dlg=makeDialog('批量导出美化 ZIP');if(!dlg)return;
 const themes=choices('CSS 主题',(state.themes||[]).map(data=>({kind:'theme',data})),true);
 const regex=choices('正则美化',(state.regexRules||[]).map(data=>({kind:'regex',data})),false);
 const note=node('p',{class:'muted',text:'仅打包已保存且勾选的美化源码，不含其他收藏、作品绑定、音乐或互动记录。分享前请检查源码本身是否含私人信息。'});
 const status=statusNode(),cancel=btn('取消'),submit=btn('导出美化 ZIP',true);
 cancel.onclick=()=>dlg.close();
 submit.onclick=async()=>{
  if(busy)return;busy=true;submit.disabled=true;status.textContent='正在生成美化包…';
  try{
   const blob=await api.write(VioletZip,{themes:themes.selected().map(x=>x.data),regex:regex.selected().map(x=>x.data)});
   if(!dlg.open)return;
   download('Violet-Storybook-美化合集.zip',blob);dlg.close();toast('美化合集已导出。');
  }catch(error){status.textContent=error.message}finally{busy=false;submit.disabled=false}
 };
 dlg.append(note,themes.field,regex.field,status,node('div',{class:'modal-actions'},[cancel,submit]));dlg.showModal();
}
async function openImport(file){
 if(busy)return;
 const dlg=makeDialog('导入美化 ZIP');if(!dlg)return;
 busy=true;
 const status=statusNode();status.textContent='正在校验美化包…';
 dlg.append(status);dlg.showModal();
 try{
  if(!/\.zip$/i.test(file.name))throw Error('请选择 .zip 美化包。');
  const items=await api.read(VioletZip,file);if(!dlg.open)return;
  const theme=choices('CSS 主题',items.filter(x=>x.kind==='theme'),true),regex=choices('正则美化',items.filter(x=>x.kind==='regex'),true);
  const duplicate=node('select',{name:'duplicates'},[
   node('option',{value:'skip',text:'跳过同名项目'}),node('option',{value:'copy',text:'保留两份（自动改名）'}),node('option',{value:'replace',text:'覆盖同名项目（保护当前主题及重名歧义）'})
  ]);
  const note=node('p',{class:'muted',text:'只导入勾选项目；现有正在使用的主题不会被替换。正则导入后默认停用，指定作品需重新关联。请确认来源可信。'});
  const owner=state,base=localStorage.getItem(KEY),cancel=btn('取消'),submit=btn('确认导入',true);
  cancel.onclick=()=>dlg.close();status.textContent='ZIP 校验通过，请选择要导入的项目。';
  submit.onclick=()=>{
   if(busy)return;
   try{
    if(state!==owner||localStorage.getItem(KEY)!==base)throw Error('收藏状态已变化，请关闭窗口后重新导入。');
    const next=api.planImport(owner,[...theme.selected(),...regex.selected()],duplicate.value,uid);
    const {stats}=next;
    if(stats.themes+stats.regex&&duplicate.value==='replace'&&!confirm('将替换同名美化，但不更换当前应用主题。正则会停用。继续吗？'))return;
    if(stats.themes+stats.regex){
     const oldThemes=owner.themes,oldRules=owner.regexRules;
     owner.themes=next.themes;owner.regexRules=next.regexRules;
     if(!persist(null)){owner.themes=oldThemes;owner.regexRules=oldRules;throw Error('保存失败，原有美化未覆盖，请检查存储空间。')}
    }
    dlg.close();render();toast('导入完成：主题 '+stats.themes+'，正则 '+stats.regex+'，跳过 '+stats.skipped+(stats.protected?'（保护 '+stats.protected+' 项）':'')+'。');
   }catch(error){status.textContent=error.message}
  };
  dlg.append(note,theme.field,regex.field,node('label',{},[node('span',{text:'遇到同名项目'}),duplicate]),node('div',{class:'modal-actions'},[cancel,submit]));
 }catch(error){status.textContent='导入失败：'+error.message}
 finally{busy=false}
}
function attach(){
 const toolbar=document.querySelector('#pageContent [data-action="save-theme"]')?.parentElement;
 if(!toolbar||toolbar.querySelector('#vlBeautyExport'))return;
 const exp=btn('批量导出美化 ZIP'),imp=btn('导入美化 ZIP'),file=node('input',{type:'file',accept:'.zip,application/zip',id:'vlBeautyFile',hidden:''});
 exp.id='vlBeautyExport';imp.id='vlBeautyImport';
 exp.onclick=openExport;imp.onclick=()=>file.click();
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)void openImport(f)};
 toolbar.append(imp,exp,file);
}
function install(){
 if(document.documentElement.hasAttribute('data-vl-access')||typeof render!=='function')return;
 observer.disconnect();
 const previous=render;render=function(...args){const result=previous.apply(this,args);attach();return result};attach();
}
const observer=new MutationObserver(install);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-vl-access']});install();
})(typeof window!=='undefined'?window:globalThis);
