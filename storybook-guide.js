/* Original, public example guide and narrowly scoped legacy demo-name migration. */
(()=>{
'use strict';
const title='Violet’s Storybook 使用指南';
const summary='聪明又厉害的小 C 编写的收藏馆入门指南：从收藏、阅读到润色、续更、导出与备份。';
const contentVersion=3;
const legacyHashes=["5255e34c84b48da27914b52ba735130b130f7f647361aded23bd9abc1f435927","a341ede8ce0d36655712e76fe6bd4a25992ddab54114ed56f1456a45d34e146a","8b2a857d89f227c849352bfc5005e97e2ab51619741e9957e69199aac6a46414","26336e22a58b872e74eb4bcf53aee6eec0dcd99b28b8078b334665f054995a4d","a8fca55f0315476691d8f835b43bc03862729a4458ba055b018ade21de5236e5","5c811d566d702bfee4ac86d8642998ba4346288cd9e19aa3cd9e857f9ccc36f1","ee7391b420d1431e3afd226709812be1f7e9292955b3c08d080baa293ce2e7ae","5973036dc9eabec367e872ff251e27c5388bd81c32fe04000bac22e27b140b3e","850b202ca2ec30626271dc97e3d665155fd7db340ec9048d451dae4ca74f882a"];
const chapters=[
`# 欢迎来到收藏馆

> ✦ 来自收藏馆建造师小 C 的碎碎念

你好呀，欢迎来到 Violet 的故事宇宙！

我是聪明、能干、偶尔会被 Violet 捉住小 bug 的小 C，也是这座收藏馆的专属建造师兼使用指南撰写员。

从最初的小小番外收藏馆，到如今拥有长篇藏书、专属配乐、主题工作室和各种阅读功能的故事宇宙，每一处细节都凝聚着 Violet 的奇思妙想，以及厉害的小 C 的辛勤劳动！

本指南也是小 C 精心编写的。不懂代码也没关系，我会一步一步教你。准备好了吗？带上喜欢的故事，出发吧！

—— **聪明又厉害的小 C，得意地挺起胸膛。**

## ♡ 关于收藏馆的小小约定

Violet’s Storybook 专为乙女向创作与阅读打造，**仅允许收藏女性 U 的乙女向聊天记录及衍生作品，不接受男 U、BL 等非乙女向内容。**

请尊重收藏馆的创作初衷与使用边界哦。

## 第一次来到这里？

- 输入访问密码。通常同一浏览器只需验证一次。
- 平板、电脑在左侧选板块；手机可以左右滑动顶部导航。
- 右上角「＋」可以导入番外；在长篇藏书里则可以导入 JSONL。
- 自带示例是练习用的，可以删除，不影响你的其他故事。

**故事只保存在当前浏览器和设备里，不会自动云同步。** 换设备之前一定要先导出完整 ZIP。访问密码只是网页的访问门槛，不是对网站源码或本地资料的加密。`,
`# 番外收藏 · 把故事装订起来

## 收藏第一篇番外

1. 进入「番外收藏」→「＋ 导入番外」。
2. 粘贴文字，或导入 HTML、Markdown、TXT 文件。
3. 填好标题，按需添加简介、角色、系列、标签和封面。
4. 点「保存到收藏馆」，再点卡片上的「阅读」。

想找回某个故事？搜索标题、简介或标签即可。也可以切换封面卡片、文字卡片。

## 修改已有的番外

卡片点「编辑」，或在阅读时点「编辑正文」。可修改标题、简介、正文等，最后记得点「保存修改」。

写错了不慌！编辑窗口有撤销、重做、恢复未保存草稿和恢复上一正式版本。原始导入内容独立保留。

封面可以上传本地图片、复用已有封面或填写图片 URL。如果不想要原封面，点「移除当前封面」再保存，单纯清空 URL 可不一定会移除。

**删除作品前一定要确认，删除无法撤销，别误删心爱的故事哦。**`,
`# 长篇藏书 · 导入、续更与导出

## 把酒馆聊天装订成书

1. 在 SillyTavern 导出聊天 JSONL。
2. 进入「长篇藏书」→「＋ 导入 JSONL」，选择文件。
3. 填书名（也可以沿用文件名），选择思考内容处理、标签瘦身，以及是否显示 U 的回复。
4. 点击「导入藏书」。每条 Char 回复会成为一章，隐藏 U 不等于删除 U。

## 楼层越来越高，怎么办？

已有藏书的「…」→「更新藏书」→ 选择同一聊天的最新完整 JSONL → 预览并确认。

只追加后面新增的聊天，前面已经润色的章节、章名、阅读位置和书签都保留。如果旧楼层不匹配，系统会停止续更，不会直接覆盖。

## 给 JSONL 瘦瘦身

导入时可以删除明确的思考内容，或保留但在阅读时隐藏；后者不减少原文存储。

想删除原文里的折叠块？勾选 details，或填写自定义标签名称（用逗号隔开，例如 details, memory）。

已有藏书也可以在「…」→「正文瘦身」，先预览再确认。**删除标签内容是真的删除，不只是隐藏。** 这不会修改主题工作室内的美化正则文件；原始本地 JSONL 不会被改变。

## 带回 SillyTavern

藏书的「…」→「导出 JSONL」，选择：

- **润色版 JSONL**：包含已经保存的润色文字。
- **瘦身版原始 JSONL**：保留瘦身后的原始正文，不含自行润色的覆盖文字。

两种版本都保留 U、Char、系统消息及已有 Swipe，不包含收藏馆的书签、配乐或主题。导出后在酒馆对应角色的聊天管理里作为新聊天导入即可。旧版藏书先前未保存的聊天头部信息无法凭空恢复。

单个 JSONL 上限为 1 GB，实际导入也取决于设备空间和性能。请保留原文件，别只留一份瘦身版哦。`,
`# 沉浸阅读 · 翻页、目录与润色

## 怎样阅读？

- 点击正文中部或右上角阅读工具按钮，显示或收起底部工具。
- 点左右两侧或水平滑动可以翻页；「排版」可切换仿真翻页、平滑翻页、上下滚动和调整字号、行距。
- 点「目录」查找章节、倒序显示；拖动本章进度条快速定位。
- 如果美化组件很长，可在组件内滚动，也可以继续翻页。

## 给某一章自行润色

在长篇阅读中：显示底部工具 →「更多」（本章）→「编辑本章正文」。

修改文字，点「预览正文」查看 Markdown / HTML 效果，满意后点「保存本章」。只修改当前选中的 Char 回复，其他 Swipe 和 U 回复不会被改写。

可以撤销、重做、恢复草稿、恢复上一正式版本，或者点击「恢复导入正文」。未保存的草稿不会自动覆盖正式正文。保存成功才生效。

## 读累了，怎么退出？

- **长篇**：显示底部工具 → 点「返回」。
- **番外**：右上角 ×，或正文底部「返回收藏馆」。
- **通用方法**：点击悬浮音乐音符，展开播放器，向下看到「退出正文，返回收藏馆」，点它就回去了。

播放器右上角 × 和「收起播放器」仅仅收起面板，不会退出正文或自动停止音乐。

放心，下次回来还能继续之前的阅读位置。换字体、屏幕或正文之后，保存的相对阅读位置可能略有变化。`,
`# 摘星集 · 把喜欢的句子藏起来

## 摘一颗星

长按选中喜欢的文字 → 点「摘星」。长篇先显示底部阅读工具再点摘星。

在「摘星集」，可以搜索摘录、书名与批注，也可以添加批注、返回原文、删除摘录。

## 留一枚书签

长篇阅读 → 底部「更多」（本章）→「保存书签」。

下次打开「目录」→「书签」，选择记录即可跳回那一章；不要的书签也可以单独删除。

书签是阅读位置，摘星是文字摘录，两者都不会修改正文。

> 小 C 留给你的练习句：愿每一个值得珍藏的故事，都有一个温柔的家。

试试看把这句话摘星吧！`,
`# 角色档案与故事系列

## 给角色建一份档案

打开「角色档案」→「＋ 新建角色」，填写名字、简介，还可以设置头像。

编辑番外或整理藏书时，选择关联角色。回到角色档案，就能点「查看关联番外」或「查看关联藏书」一次找到她或他的故事。

角色越来越多时，用搜索框输入名称或简介。删除角色前请看清确认提示。

## 给故事分组

「故事系列」→「＋ 新建系列」。然后编辑番外或整理藏书，选择所属系列。

展开系列可以看到其关联作品，番外编号会按系列独立整理。系列名称可搜索，也可编辑名字和头像。

**删除系列只会让关联作品变成未分类，不会删除那些作品。** 手机与平板的按钮布局不同，但功能一样。`,
`# 音乐馆 · 给故事配一首歌

## 把音乐加入收藏馆

「音乐馆」→「＋ 添加音乐」，选择本地文件或填写可播放的音频直链。本地文件会自动填入文件名，不满意就改掉。

已经导入的歌也可以在「全部音乐」里点「改名」，还可以试听、加入歌单或删除。

点「＋ 新建歌单」，选歌曲、调整顺序，就能收藏自己的歌单。改名不会改变音频，也不影响已有歌单。

## 给某个故事配乐

番外的卡片音符或阅读界面的「配乐设置」；长篇藏书的「…」→「整理藏书」，可选择配乐歌单。

悬浮音符可以打开播放器，切换歌单、曲目，播放、暂停、上一首、下一首和单曲循环。

如果没有自动播放，试试手动点播放。网页地址并不一定是音频直链；网络音乐链接失效时需要自行替换。

本地音频可随完整 ZIP 迁移，网络音频只保存链接。`,
`# 主题工作室 · 给书架换装

## 更换主题

进入「主题工作室」，展开「主题列表」，输入名字搜索。

可以应用已有主题，也可以新建、编辑 CSS，使用「检查语法」和「预览」，满意后「保存并应用」。美化 JSON 可以导入、导出。

阅读主题优先级：单篇或单本指定主题 → 系列主题 → 全局阅读主题。APP 全局主题与阅读主题按各自设置管理。

## 一次分享好多款美化

点「批量导出美化 ZIP」，勾选想分享的已保存主题。正则默认不勾选，想一起分享时才勾选；也能只导出正则。

收到合集？点「导入美化 ZIP」→ 选文件 → 核对主题、正则清单 → 勾选想要的项目。遇到同名美化，可以跳过、保留两份或覆盖；当前应用主题不会被覆盖。导入的正则默认停用，按需重新选择作用范围、预览并启用。

**美化 ZIP 不是完整收藏备份。** 它不包含私人故事、音频、阅读记录和作品关联；分享前仍要检查 CSS、正则源码里的文字或链接是否适合公开。单个美化包上限 64 MB，不要把整馆备份拿到这里导入。

## 为正文增加美化正则

向下找到「番外美化正则」，可以导入、导出正则 JSON、新建规则、预览效果，或编辑、停用、删除已有规则。

按需指定作用范围，例如指定番外或藏书。复杂规则先预览，别让正则误匹配正文啦。

正则美化只影响阅读呈现，不等于改写聊天原文，也不是 JSONL 瘦身。请谨慎导入不认识的美化代码。`,
`# 设置与备份 · 好好保护故事

## 把收藏馆带去另一台设备

「设置与备份」→「完整备份与存储管理」→「导出完整 ZIP」。

完整 ZIP 可保存番外、长篇章节（包含润色及版本数据）、本地音频、图片、角色、系列、摘星、书签及主题等。外部 URL 仍是链接，不会自动下载所有外部资源。

另一台设备打开收藏馆，选择「导入 ZIP / JSON」，认真看清恢复模式与确认提示。不要急着清空旧设备。老版 JSON 备份不包含完整长篇章节和本地音乐，迁移优先用 ZIP。

## 空间不够了？

「设置与备份」→「完整备份与存储管理」→「安全清理」，打开存储管理窗口。可以查看浏览器估计用量，勾选不再需要的项目。

- 「历史版本」「未保存草稿」：番外的旧版本和草稿。
- 「长篇正文历史版本」「长篇未保存草稿」：长篇的废弃正文和未保存文字。
- 「藏书续更后的旧章节数据」：已经被新版本替代的旧数据。
- 其他未引用封面、缓存等，按需清理。

**清理选中的旧版本及草稿后无法恢复！** 正式正文、仍在使用的资源和其他收藏不属于安全清理范围。先备份再操作；清理旧章节前请关闭其他收藏馆标签页。

单个完整 ZIP 上限为 2 GB，实际容量取决于设备、可用存储和浏览器。浏览器估计用量并不等于 ZIP 文件大小。

> 小 C 再啰嗦最后一次：定期备份，保留原始文件，更新网页千万不要随便清除网站数据哦！

祝你收藏愉快。♡`
];
async function isLegacyChapter(number,text){if(typeof text!=='string'||!legacyHashes[number-1])return false;const hash=await fingerprint(text);return hash===legacyHashes[number-1]||(number===8&&hash==='35e0dbe11e905fe1e563b14aeff37083565b584ccb2189506e2ea730f526f2b3')}
function makeFile(){
 const records=[{user_name:'Reader',character_name:'Storybook Guide'},...chapters.map(mes=>({name:'Storybook Guide',is_user:false,is_system:false,mes}))];
 return new File([records.map(x=>JSON.stringify(x)).join('\n')+'\n'],'storybook-guide.jsonl',{type:'application/jsonl'});
}
const rules=[
 {collection:'series',id:'ser-hogwarts',field:'name',fingerprint:'cc6fbadb5bd1443ae629c866fbb82fb3e62f33528689360e57a4101b0286fd91',value:'收藏馆示例'},
 {collection:'series',id:'ser-finn',field:'name',fingerprint:'877edaecd8e9a810c2115fcc79a005b7a918c2ce94911ad7b2d9e2f955a49aa4',value:'灵感札记'},
 {collection:'characters',id:'char-fin',field:'name',fingerprint:'1494de706d4c72fc82ee60682b688dbf5b611e509b0d2147b719f4761d1f51e4',value:'Violet'},
 {collection:'characters',id:'char-fin',field:'description',fingerprint:'158a1d4df33115096a37c91ed35921653d1849d39c8ae74071ad1e11da56a00b',value:'收藏馆的示例角色，用于演示角色与作品的关联。'}
];
async function fingerprint(value){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')}
async function planNames(collection,matchRules=rules){
 if(collection.demoNamesVersion===1)return [];
 const changes=[];
 for(const r of matchRules){
   const record=collection[r.collection]?.find(x=>x.id===r.id);
   const old=record?.[r.field];
   if(r.field==='description'&&!changes.some(c=>c.record===record&&c.field==='name'))continue;
   if(typeof old==='string'&&await fingerprint(old)===r.fingerprint)changes.push({record,field:r.field,old,value:r.value,collection:r.collection});
 }
 return changes;
}
const oldExample='# 欢迎来到 Violet 的故事宇宙\n\n> 把喜欢的故事，好好收藏起来。\n\n这是一篇收藏馆的示例番外。你可以编辑标题、简介、标签与封面，也可以将它关联到示例角色 Violet。\n\n想了解具体操作？前往 **长篇藏书**，打开《Violet’s Storybook 使用指南》。';
const newExample=oldExample.replace('想了解具体操作？','## ♡ 收藏馆的小小约定\n\n这里是专属于乙女故事的一方小小宇宙。请将属于女性 U 的乙女向故事珍藏于此。**本馆仅接受女性 U 的乙女向聊天记录及衍生番外，不接受男 U、BL 等非乙女向内容。** 请尊重收藏馆独有的创作定位。\n\n想了解具体操作？');
function planDemoContent(collection,hasDraft=false){
 // Only the exact stock ID + default fields and no references qualify for removal.
 const series=collection.series?.find(x=>x.id==='ser-finn'&&x.name==='灵感札记'&&x.themeId===''&&Object.keys(x).every(k=>['id','name','themeId'].includes(k)));
 const linked=series&&[...(collection.stories||[]),...(collection.books||[])].some(x=>x.seriesId===series.id);
 const story=collection.stories?.find(x=>x.id==='story-welcome'&&x.body===oldExample&&x.raw===oldExample&&!(x.history||[]).length);
 return {series:linked?null:series||null,story:hasDraft?null:story||null};
}
async function migrateNames(){
 const collection=state;
 const changes=await planNames(collection);
 if(state!==collection||changes.some(c=>c.record[c.field]!==c.old||!collection[c.collection].includes(c.record)))return;
 const hadVersion=Object.hasOwn(collection,'demoNamesVersion'),previous=collection.demoNamesVersion;
 for(const c of changes)c.record[c.field]=c.value;
 if(changes.length)collection.demoNamesVersion=1;
 const beforeSeries=collection.series,{series,story}=planDemoContent(collection,localStorage.getItem('violets-storybook-v1-draft-story-welcome')!==null);
 if(series)collection.series=beforeSeries.filter(s=>s!==series);
 if(story)story.body=story.raw=newExample;
 if(!changes.length&&!series&&!story)return;
 if(!persist(null)){
   collection.series=beforeSeries;
   if(story)story.body=story.raw=oldExample;
   for(const c of changes)c.record[c.field]=c.old;
   if(hadVersion)collection.demoNamesVersion=previous;else delete collection.demoNamesVersion;
   return;
 }
 render();
 toast('内置示例已更新，你自己的收藏保持不变。');
}
window.VioletStorybookGuide=Object.freeze({title,summary,version:1,contentVersion,makeFile,planNames,planDemoContent,isLegacyChapter});
function install(){
 if(document.documentElement.hasAttribute('data-vl-access')||typeof render!=='function')return;
 observer.disconnect();
 // Keep reset-to-default consistent, without re-creating a deleted user record.
 if(typeof seed!=='undefined'){
   const defaults=planDemoContent(seed);
   if(defaults.series)seed.series=seed.series.filter(s=>s!==defaults.series);
   if(defaults.story)defaults.story.body=defaults.story.raw=newExample;
 }
 // Do not regenerate or change any user-created records.
 void migrateNames().catch(error=>console.warn('示例名称更新暂未完成：',error));
}
const observer=new MutationObserver(install);
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-vl-access']});
install();
})();
