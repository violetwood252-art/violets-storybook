const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const pack=require('../beauty-pack.js');
const cx={window:{},Blob,TextEncoder,TextDecoder,DataView,ArrayBuffer,Uint8Array,Uint32Array,Map,Set,DecompressionStream,setTimeout};
vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../backup-zip.js'),'utf8'),cx);const zip=cx.window.VioletZip;
const theme={id:'LOCAL_THEME_ID',name:'草莓测试🍓',type:'reading',css:':root{--paper:#fdf5f8} .cover{background-image:url("https://example.test/cover.jpg")} @font-face{font-family:test;src:url("https://example.test/font.woff2")}',active:true,storyIds:['PRIVATE_STORY_ID'],private:'PRIVATE_THEME_FIELD'};
const regex={id:'LOCAL_RULE_ID',name:'状态栏测试',findRegex:'/<state>(.*?)<\\/state>/gs',flags:'',replaceString:'<details><summary>$1</summary><script>document.body.dataset.fixture=1</script></details>',scope:'books',enabled:true,storyIds:['PRIVATE_BOOK_ID'],interaction:'PRIVATE_INTERACTION'};
const log=s=>console.log('PASS',s);
(async()=>{
 const all={themes:[theme],regex:[regex],stories:[{title:'PRIVATE_TITLE'}],tracks:[{title:'PRIVATE_AUDIO'}],books:[{text:'PRIVATE_BOOK'}]};
 let mixed;
 for(const [label,selection,expected] of [
  ['仅主题',{...all,regex:[]},['themes/0001.json','manifest.json']],
  ['仅正则',{...all,themes:[]},['regex/0001.json','manifest.json']],
  ['混合',all,['themes/0001.json','regex/0001.json','manifest.json']]
 ]){
  const file=await pack.write(zip,selection),z=await zip.read(file);assert.deepEqual([...z.names],expected);
  const raw=await file.text();assert(!/PRIVATE_|LOCAL_(?:THEME|RULE)_ID/.test(raw));
  if(label==='仅主题')assert(!raw.includes(regex.replaceString)&&!raw.includes(regex.name)&&!raw.includes('regexRules'));
  if(label==='仅正则')assert(!raw.includes(theme.css)&&!raw.includes(theme.name)&&!raw.includes('themes/'));
  const decoded=await pack.read(zip,file);
  assert.deepEqual(decoded.map(x=>x.kind),expected.slice(0,-1).map(x=>x.startsWith('themes/')?'theme':'regex'));
  const t=decoded.find(x=>x.kind==='theme')?.data,r=decoded.find(x=>x.kind==='regex')?.data;
  if(t)assert.deepEqual(t,{name:theme.name,type:theme.type,css:theme.css});
  if(r)assert.deepEqual(r,{name:regex.name,findRegex:regex.findRegex,flags:regex.flags,replaceString:regex.replaceString,scope:regex.scope,enabled:true});
  if(label==='混合')mixed=decoded;log(label+'：真实 ZIP 目录和每项源码精准往返，不带私人字段和未选类别');
 }
 const collection={activeThemeId:theme.id,themes:[theme],regexRules:[regex],stories:[{id:'private'}]},original=structuredClone(collection);
 let ids=0,uid=p=>p+(++ids);
 const skipped=pack.planImport(collection,mixed,'skip',uid);assert.equal(skipped.stats.skipped,2);
 const copied=pack.planImport(collection,mixed,'copy',uid);assert.equal(copied.themes.length,2);assert.equal(copied.regexRules.length,2);assert(!copied.themes[1].active);assert(!copied.regexRules[1].enabled);assert.deepEqual(copied.regexRules[1].storyIds,[]);assert.notEqual(copied.themes[1].name,theme.name);assert.notEqual(copied.themes[1].id,theme.id);
 const replaced=pack.planImport(collection,mixed,'replace',uid);assert.equal(replaced.stats.protected,1);assert.equal(replaced.themes[0],theme);assert.equal(replaced.regexRules[0].id,regex.id);assert.deepEqual(replaced.regexRules[0].storyIds,regex.storyIds);assert.equal(replaced.regexRules[0].enabled,false);
 assert.deepEqual(collection,original);
 const inactive={...theme,active:false},ambiguous={themes:[inactive,{...inactive,id:'other'}],regexRules:[],activeThemeId:'different'};
 const ambiguity=pack.planImport(ambiguous,[mixed[0]],'replace',uid);assert.equal(ambiguity.stats.protected,1);assert.equal(ambiguity.themes[0],inactive);
 log('跳过/保留两份/覆盖、保护当前主题和重名歧义，原集合不修改，正则默认停用');
 assert.throws(()=>pack.entries({themes:[],regex:[]}),/请选择/);
 const good=pack.entries(all);
 const badManifest={format:'violets-storybook-beauty-pack',version:1,files:[{kind:'theme',path:'regex/0001.json'}]};
 await assert.rejects(async()=>pack.read(zip,await zip.write([['manifest.json',JSON.stringify(badManifest)],good[1]])),/分类/);
 await assert.rejects(async()=>pack.read(zip,await zip.write([...good,['state.json','PRIVATE_STATE']])),/未声明/);
 await assert.rejects(async()=>pack.read(zip,await zip.write([['state.json','{}']])),/manifest/);
 const parsedTheme=JSON.parse(await good[0][1].text());parsedTheme.theme.storyIds=['PRIVATE_STORY'];
 await assert.rejects(async()=>pack.read(zip,await zip.write([[good[0][0],JSON.stringify(parsedTheme)],...good.slice(1)])),/额外/);
 const b=await pack.write(zip,all),bytes=new Uint8Array(await b.arrayBuffer());bytes[55]^=255;
 await assert.rejects(()=>pack.read(zip,new Blob([bytes])));
 await assert.rejects(async()=>pack.read(zip,await zip.write([['large.txt',new Blob([new Uint8Array(pack.MAX_ENTRY+1)])]])),/体积/);
 await assert.rejects(()=>pack.read(zip,new Blob(['not a zip'])));
 assert.throws(()=>pack.entries({regex:[{...regex,findRegex:'('}]}));
 assert.throws(()=>pack.entries({regex:[{...regex,findRegex:'/(a+)+/'}]}),/嵌套/);
 assert.throws(()=>pack.entries({themes:[{...theme,css:'x'.repeat(pack.MAX_ENTRY+1)}]}));
 log('空选择、类型伪装、私人额外字段、整馆 ZIP、CRC 损坏、单项超限、无效与高风险正则均拒绝');
 // The default full-backup pathway remains unchanged.
 const backup=await zip.write([['state.json','中文'],['audio/fixture.bin',new Uint8Array([1,2])]]);
 assert.equal(await (await (await zip.read(backup)).get('state.json')).text(),'中文');
 assert.equal(zip.limit,2*1024**3);
 log('完整备份 ZIP 原接口与 2 GiB 上限保持不变');
})().catch(e=>{console.error(e);process.exitCode=1});
