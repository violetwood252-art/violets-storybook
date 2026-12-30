const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
 const file=path.join(root,new URL(req.url,'http://localhost').pathname==='/'?'index.html':new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
});
const token=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const theme={id:'test-source-theme',name:'分享测试主题🌙',type:'reading',css:':root{--paper:#faedf0} .cover{background-image:url("https://example.test/cover.jpg")}',active:false,hiddenPrivate:'PRIVATE_THEME_EXTRA'};
const rule={id:'test-source-regex',name:'分享测试正则',findRegex:'/<test>(.*?)<\\/test>/g',flags:'',replaceString:'<span style="color:red">$1</span>',scope:'selected',storyIds:['PRIVATE_STORY_ID'],enabled:true,hiddenPrivate:'PRIVATE_RULE_EXTRA'};
const pack=require('../beauty-pack.js'),cx={window:{},Blob,TextEncoder,TextDecoder,DataView,ArrayBuffer,Uint8Array,Uint32Array,Map,Set,DecompressionStream,setTimeout};
vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(root,'backup-zip.js'),'utf8'),cx);const zip=cx.window.VioletZip;
async function setup(browser,url,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block',acceptDownloads:true});
 await ctx.addInitScript(t=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1','unlocked:'+t)},token.slice(0,24));
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('https://**',r=>r.abort());
 await p.goto(url);await p.locator('#accessGate').waitFor({state:'hidden'});await p.waitForFunction(()=>state.series.length===1&&state.stories[0].body.includes('本馆仅接受女性 U'));await p.locator('[data-page=themes]').tap();await p.locator('#vlBeautyExport').waitFor({state:'visible'});
 return {ctx,p,errors};
}
const openDlg=p=>p.locator('#vlBeautyPack');
async function exportPack(p,kind){
 const dlg=openDlg(p);await p.locator('#vlBeautyExport').tap();await dlg.waitFor({state:'visible'});
 const groups=dlg.locator('.vl-pack-group'),themeGroup=groups.nth(0),ruleGroup=groups.nth(1);
 assert(await themeGroup.locator('input').first().isChecked());
 assert.equal(await ruleGroup.locator('input:checked').count(),0,'regex defaults OFF');
 // Pick single theme; prove unchecked source themes aren't included.
 await themeGroup.locator('input').first().uncheck();
 if(kind!=='regex')await themeGroup.locator('label').filter({hasText:theme.name}).locator('input').check();
 if(kind!=='theme')await ruleGroup.locator('label').filter({hasText:rule.name}).locator('input').check();
 const [download]=await Promise.all([p.waitForEvent('download'),dlg.getByRole('button',{name:'导出美化 ZIP',exact:true}).tap()]);
 const file=fs.readFileSync(await download.path());await dlg.waitFor({state:'detached'});
 const data=await pack.read(zip,new Blob([file]));assert.deepEqual(data.map(x=>x.kind),kind==='mixed'?['theme','regex']:[kind]);
 assert(!/PRIVATE_|test-source-theme|test-source-regex/.test(file.toString('utf8')));
 return file;
}
async function importPack(p,file,{deselectRegex=false,duplicate='skip',expectFailure=false}={}){
 const dlg=openDlg(p);await p.locator('#vlBeautyFile').setInputFiles({name:'测试美化合集.zip',mimeType:'application/zip',buffer:file});
 await dlg.waitFor({state:'visible'});await dlg.getByRole('button',{name:'确认导入',exact:true}).waitFor({state:'visible'});
 if(deselectRegex)await dlg.locator('.vl-pack-group').nth(1).locator('input').first().uncheck();
 await dlg.locator('[name=duplicates]').selectOption(duplicate);
 if(duplicate==='replace')p.once('dialog',d=>d.accept());
 await dlg.getByRole('button',{name:'确认导入',exact:true}).tap();
 if(expectFailure){await dlg.getByRole('status').filter({hasText:'保存失败'}).waitFor();await dlg.getByRole('button',{name:'取消',exact:true}).tap()}
 await dlg.waitFor({state:'detached'});
}
async function snapshot(p){return p.evaluate(()=>structuredClone({themes:state.themes,regex:state.regexRules,activeThemeId:state.activeThemeId,stories:state.stories,characters:state.characters,series:state.series,books:state.books,tracks:state.tracks,stars:state.stars}))}
async function regression(browser,url,viewport){
 const src=await setup(browser,url,viewport),dst=await setup(browser,url,viewport);
 try{
  await src.p.evaluate(({theme,rule})=>{state.themes.push(theme);state.regexRules.push(rule);if(!persist(null))throw Error('fixture save');render()},{theme,rule});
  const sourceBefore=await snapshot(src.p);
  const themeFile=await exportPack(src.p,'theme'),regexFile=await exportPack(src.p,'regex'),mixedFile=await exportPack(src.p,'mixed');
  assert.deepEqual(await snapshot(src.p),sourceBefore);
  const initial=await snapshot(dst.p);
  await importPack(dst.p,themeFile);
  const imported=await snapshot(dst.p);
  assert.deepEqual(imported.regex,initial.regex);assert.equal(imported.themes.length,initial.themes.length+1);assert.equal(imported.activeThemeId,initial.activeThemeId);
  assert.equal(imported.themes.at(-1).css,theme.css);assert.equal(imported.themes.at(-1).name,theme.name);assert.equal(imported.themes.at(-1).active,false);
  // Import mixed pack, but select only theme: no regex. Duplicate skip.
  await importPack(dst.p,mixedFile,{deselectRegex:true});assert.deepEqual(await snapshot(dst.p),imported);
  // Same theme can be imported again as a separate copy.
  await importPack(dst.p,themeFile,{duplicate:'copy'});
  const copied=await snapshot(dst.p);assert.equal(copied.themes.length,imported.themes.length+1);assert.deepEqual(copied.regex,initial.regex);
  assert.notEqual(copied.themes.at(-1).name,theme.name);
  await importPack(dst.p,regexFile);
  const rx=await snapshot(dst.p);assert.deepEqual(rx.themes,copied.themes);assert.equal(rx.regex.length,initial.regex.length+1);
  assert.deepEqual(rx.regex.at(-1).storyIds,[]);assert.equal(rx.regex.at(-1).enabled,false);assert.equal(rx.regex.at(-1).replaceString,rule.replaceString);
  await importPack(dst.p,mixedFile);assert.deepEqual(await snapshot(dst.p),rx);
  // Real quota failure must leave both collections unchanged even for mixed import.
  await dst.p.evaluate(()=>{window.packStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('test quota','QuotaExceededError');return window.packStorageSet.call(this,k,v)}});
  await importPack(dst.p,mixedFile,{duplicate:'copy',expectFailure:true});
  assert.deepEqual(await snapshot(dst.p),rx);
  await dst.p.evaluate(()=>{Storage.prototype.setItem=window.packStorageSet;delete window.packStorageSet});
  // Invalid archive cannot open a confirmation or modify anything.
  const dlg=openDlg(dst.p);await dst.p.locator('#vlBeautyFile').setInputFiles({name:'损坏.zip',mimeType:'application/zip',buffer:Buffer.from('broken ZIP')});
  await dlg.getByRole('status').filter({hasText:'导入失败'}).waitFor();assert.equal(await dlg.getByRole('button',{name:'确认导入'}).count(),0);await dlg.getByRole('button',{name:'关闭',exact:true}).tap();
  assert.deepEqual(await snapshot(dst.p),rx);
  await dst.p.reload();await dst.p.locator('#accessGate').waitFor({state:'hidden'});await dst.p.locator('[data-page=themes]').tap();
  assert.deepEqual(await snapshot(dst.p),rx);
  for(const k of ['stories','characters','series','books','tracks','stars','activeThemeId'])assert.deepEqual(rx[k],initial[k]);
  assert.deepEqual(src.errors,[]);assert.deepEqual(dst.errors,[]);
  console.log('PASS',viewport.width+'px','三种真实下载、全新浏览器导入、主题唯一选择不夹带正则、同名处理、保存失败回滚、损坏文件、刷新保留及其他收藏不变');
 }finally{await src.ctx.close();await dst.ctx.close()}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{for(const viewport of [{width:390,height:780},{width:1160,height:810}])await regression(browser,url,viewport)}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
