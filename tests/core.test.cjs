const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let cases=0;
function ok(name){console.log('PASS',name);cases++}
(async()=>{
 const ctx={window:{},Blob,TextEncoder,TextDecoder,DataView,ArrayBuffer,Uint8Array,Uint32Array,Map,Set,DecompressionStream};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('backup-zip.js','utf8'),ctx);
 const z=ctx.window.VioletZip;
 const payload='中文 Markdown ### **内容**\n'+('🌙'.repeat(10000));
 const zip=await z.write([['state.json',payload],['audio/test.bin',new Blob([Uint8Array.from([1,2,3,4])])]]);
 const parsed=await z.read(zip);assert.equal(await (await parsed.get('state.json')).text(),payload);assert.deepEqual([...new Uint8Array(await (await parsed.get('audio/test.bin')).arrayBuffer())],[1,2,3,4]);ok('ZIP 中文和二进制往返');
 const corrupt=new Uint8Array(await zip.arrayBuffer());corrupt[42]^=255;const damaged=await z.read(new Blob([corrupt]));await assert.rejects(()=>damaged.get('state.json'),/校验/);ok('ZIP CRC 拒绝损坏数据');
 await assert.rejects(()=>z.write([['../bad','x']]),/路径/);await assert.rejects(()=>z.write([['a','x'],['a','y']]),/路径/);ok('ZIP 路径和重复条目拒绝');
 const app=fs.readFileSync('library-upgrade.js','utf8'),test={console,window:{},KEY:'k',ACTIVE_THEME_KEY:'a',PLAYER_DOCK_KEY:'p',state:{books:[],stars:[]},$:()=>({}),TextEncoder,TextDecoderStream,Blob,File,Map,Set,Date,Math,JSON,structuredClone,uid:()=> 'book-'+Math.random(),persist:()=>true,askForPersistentStorage:async()=>{},toast:()=>{},setTimeout,clearTimeout,records:[],deleted:[]};
 vm.createContext(test);
 vm.runInContext(app.slice(0,app.indexOf('function bookUI()'))+`
 writeChapters=async rows=>records.push(...rows);eraseBook=async id=>{deleted.push(id);for(let i=records.length-1;i>=0;i--)if(records[i].bookId===id)records.splice(i,1)};
 globalThis.api={stripThinking,cleanMessage,chapterRow,importBook,readingText};})();
 `,test);
 const {stripThinking,cleanMessage,importBook,readingText}=test.api;
 assert.equal(stripThinking('a<thinking>secret<THINK>nested</THINK></thinking>b'),'ab');
 assert.equal(stripThinking('a<thinking>未闭合正文'),'a<thinking>未闭合正文');
 assert.equal(stripThinking('```html\n<think>文字</think>\n```\n正文'),'```html\n<think>文字</think>\n```\n正文');ok('thinking 嵌套、未闭合和围栏保护');
 const m=cleanMessage({name:'Char',mes:'旧',swipes:['旧','<thinking>secret</thinking>当前'],swipe_id:1,extra:{reasoning:'隐含'}},'remove',{cleaned:0,unclosed:0});assert.equal(m.mes,'当前');assert.equal(m.swipes[1],'当前');assert(!m.extra.reasoning);ok('当前 swipe 与 thinking 瘦身');
 const hidden=cleanMessage({mes:'<think>隐藏</think>正文',extra:{reasoning:'保留'}},'hide',{});assert.equal(readingText(hidden,'hide'),'正文');assert.equal(hidden.extra.reasoning,'保留');ok('仅隐藏思考、保留独立字段');
 let rows=[JSON.stringify({user_name:'U',character_name:'C',chat_metadata:{}})];for(let i=1;i<=5000;i++){rows.push(JSON.stringify({name:'U',is_user:true,mes:'U '+i}),JSON.stringify({name:'C',is_user:false,mes:'### 第 '+i+' 章\n<thinking>删除</thinking>故事 '+i}))}
 const t0=performance.now();const book=await importBook(new File([rows.join('\n')],'long.jsonl'),{title:'5000章',thinking:'remove',showUser:false});
 assert.equal(book.chapterCount,5000);assert.equal(test.records.length,5000);assert.equal(test.records[4999].before[0].mes,'U 5000');assert(!test.records[4999].message.mes.includes('thinking'));ok('5000 Char + 5000 U 楼层流式分章 '+Math.round(performance.now()-t0)+'ms（模拟存储）');
 const n=test.records.length;await assert.rejects(()=>importBook(new File([rows.slice(0,110).join('\n')+'\nINVALID'],'broken.jsonl'),{title:'损坏',thinking:'remove',showUser:false}),/格式错误/);assert.equal(test.records.length,n);assert.equal(test.state.books.length,1);ok('坏 JSONL 中途回滚');
 const workerCode=fs.readFileSync('book-worker.js','utf8');let output;
 const wc={self:{postMessage:v=>output=v}};vm.createContext(wc);vm.runInContext(workerCode,wc);
 const rules=[{id:'r',name:'状态栏',findRegex:'/<时间栏>(.*?)<\\/时间栏>/gs',replaceString:'<div>$1</div>'}];
 wc.self.onmessage({data:{type:'rich',source:'正文<时间栏>日期\n地点</时间栏>结尾',rules,key:'book--ch-1'}});assert.equal(output.widgets.length,1);assert.equal(output.widgets[0].html,'<div>日期\n地点</div>');assert(output.source.includes('正文'));ok('跨行状态栏美化匹配');
 wc.self.onmessage({data:{type:'text',nodes:['红色词','未匹配'],rules:[{findRegex:'/红色/g',replaceString:'<span style="color:red">$&</span>'}]}});assert.equal(output.changes.length,1);assert(output.changes[0].parts[1].html.includes('红色'));ok('普通 span 美化');
 wc.self.onmessage({data:{type:'rich',source:'<时间栏>未闭合',rules,key:'book--ch-1'}});assert.equal(output.widgets.length,0);assert.equal(output.source,'<时间栏>未闭合');ok('不跨楼层吞正文');
 wc.self.onmessage({data:{type:'rich',source:'<时间栏>x</时间栏>'.repeat(1000),rules,key:'book--ch-1'}});assert.equal(output.widgets.length,25);ok('复杂美化组件 25 个上限');
 console.log(cases+' core tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
