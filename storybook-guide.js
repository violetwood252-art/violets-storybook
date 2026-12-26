/* Original, public example guide and narrowly scoped legacy demo-name migration. */
(()=>{
'use strict';
const title='Violet’s Storybook 使用指南';
const summary='从第一次收藏到离线备份：一本可翻页、查目录、练习摘星和书签的原创操作指南。';
const chapters=[
`# 欢迎来到收藏馆

> A little universe of stories.

这里是你的私人故事书架。番外、长篇聊天、角色、系列、摘录、配乐与主题都可以在一个地方整理。

## 第一次使用

- 输入访问密码；同一浏览器记住登录后，通常无需再次输入。
- 手机在顶部横向滑动导航，平板或电脑在侧栏选择板块。
- 右上角「＋」可以打开导入入口。在长篇藏书页面，它会打开 JSONL 导入。
- 示例内容只为展示功能，与自己收藏的作品可以独立整理或删除。

**本地收藏，离线优先。** 资料保存在当前浏览器及设备，并非自动同步到云端。更换设备或浏览器前，先到设置与备份导出完整 ZIP。

访问密码是网页的轻量访问门槛，不是对本地文件或网站源码的加密。`,
`# 番外收藏 · 把故事装订起来

## 导入一篇番外

1. 打开「番外收藏」→「＋ 导入番外」。
2. 选取 HTML、Markdown 或 TXT 文件，也可以直接粘贴正文。
3. 填写标题、简介、系列、关联角色、标签等；可选封面图片、本地文件、已有封面或图片 URL。
4. 确认收藏。点击卡片上的「阅读」即可开始。

## 整理与编辑

- 标题、简介、标签可以通过搜索找到。
- 封面卡片与文字卡片可以切换。
- 点「编辑」修改正文或信息；保存后才正式生效。
- 编辑窗口提供恢复草稿、撤销、重做和恢复上一正式版本。
- 若想移除封面，使用「移除当前封面」再保存，而不只是清空 URL。

**删除番外前请先确认。** 封面、正文或其他关联不会因为单纯改名而丢失。`,
`# 长篇藏书 · 导入与续更

## 从聊天文件创建藏书

1. 打开「长篇藏书」→「＋ 导入 JSONL」。
2. 选择 SillyTavern 导出的 JSONL 聊天文件，填写书名（也可沿用文件名）。
3. 选择思考内容处理与是否显示 U 楼层，按需设置原文标签瘦身。
4. 完成导入后，每条 Char 回复形成一章。

当前单个 JSONL 上限为 1 GB；实际能否成功也受设备可用空间影响。

## 聊天继续更新了怎么办？

打开已有藏书卡片的「…」→「更新藏书」，选取同一聊天的最新完整 JSONL。先查看更新预览，再确认；已有章节发生变化或文件不匹配时，不要直接覆盖。

不必为了追加聊天而另建一本同名书。

## 原文瘦身与整理

- 整理藏书：书名、简介、系列、角色、标签、封面、阅读主题、播放歌单。
- 正文瘦身：删除指定原文标签及其内部内容；可填写自定义标签名称，例如 details、memory。
- 原文瘦身针对原始聊天，不会删除主题工作室中的正则模板。先预览结果并备份，避免误删想保留的内容。

需要比对时，保留原始 JSONL 文件。`,
`# 沉浸阅读 · 翻页、目录与退出

## 长篇阅读的基本手势

- 点击正文中部，或右上角阅读工具按钮，显示/隐藏底部工具。
- 点击页面左右侧或水平滑动，翻到上一页或下一页。
- 在「排版」中可选择仿真翻页、平滑翻页或上下滚动，并调整字号与行距。
- 点击「目录」查找章节、切换正序/倒序；也可使用上一章、下一章。
- 拖动本章阅读进度条，快速跳至本章位置。

## 怎样退出正文？

**方法 A：使用阅读工具。**

长篇藏书：点击正文中部或右上角阅读工具按钮 → 底部「返回」。

番外：点击右上角关闭按钮，或滑至正文底部点「返回收藏馆」。

**方法 B：使用悬浮音乐播放器。**

1. 在阅读界面点悬浮音符按钮，展开音乐播放器。
2. 向下查看播放器底部，如果面板内容未完整显示，可在面板内向下滚动。
3. 点击「退出正文，返回收藏馆」。

「收起播放器」或播放器右上角的 × 只是收起音乐面板，不是退出阅读；收起面板也不会自动停止音乐。

返回书架后，阅读位置会在本地保存，方便下次继续。`,
`# 摘星集 · 摘录与书签

## 收藏喜欢的文字

长按选中正文里的文字，然后点击「摘星」。在长篇藏书中，先显示底部阅读工具再点「摘星」。

在摘星集可以搜索摘抄、书名与批注，添加批注、返回原文或删除摘录。删除摘录不等于删除原文。

## 保存阅读书签

1. 在长篇阅读时打开底部工具 →「更多」。
2. 点击「保存书签」，记录当前章节和位置。
3. 打开「目录」→「书签」，点击记录即可跳回。
4. 不需要时，使用书签旁的删除操作。

书签是位置记录，摘星是文字摘录。两者都可以在不修改故事正文的情况下保留阅读记忆。

> 你可以选中这一句话，实际练习一次摘星，再从目录保存一个书签。`,
`# 角色档案与故事系列

## 角色档案

新建角色 → 填写名称与简介 → 按需设置头像。每个角色可以关联多篇番外与多本长篇藏书。

关联方式：进入作品的编辑或整理藏书页面，在「关联角色」中选择角色；保存后，可回到角色档案查看关联番外、关联藏书。

角色搜索支持姓名与简介。删除角色前确认影响范围；关联的故事并不是角色档案本身。

## 故事系列

新建系列 → 输入名称 → 在番外编辑或整理藏书时选择所属系列。

点击系列名称或展开箭头，可以查看系列内的番外与藏书；系列内番外的编号可按顺序整理。

使用系列搜索快速定位，编辑可以改名，头像可单独设置。删除系列会将其关联作品移至未分类，而不是删除作品正文。

手机窄屏与平板宽屏的操作按钮位置会自适应，但功能相同。`,
`# 音乐馆 · 让故事拥有专属旋律

## 添加和管理音乐

- 「＋ 添加音乐」→ 本地音频文件或可直接播放的网络音频 URL。
- 本地文件会自动填入文件名，可自由修改；稍后也能点「改名」。
- 试听、加入歌单、删除都在全部音乐列表里。
- 新建自定义歌单，选择歌曲并调整排列顺序。

歌曲改名只改变显示名称，不改变原音频或现有歌单关联。

## 故事配乐与播放器

番外可从卡片音符或正文「配乐设置」整理配乐。长篇藏书可在「整理藏书」选择配乐歌单。列表中可以使用已有歌单。

悬浮音符按钮可以展开音乐播放器，切换歌单和曲目，使用上一首、播放/暂停、下一首与单曲循环。不想看见面板就点「收起播放器」。

如果浏览器限制自动播放，手动点击播放。网络直链可能因链接失效或网络变化而无法播放；本站不保证第三方音乐地址永久可用。

本地音频可以随完整 ZIP 备份迁移；网络音频保存的是链接。`,
`# 主题工作室 · 给书架换一种风格

## 美化主题

进入「主题工作室」，可从主题列表搜索、编辑或应用已有主题。也可以新建主题。

CSS 编辑器提供检查语法、预览、保存并应用、导入和导出美化 JSON。先预览，再应用；不要把陌生脚本当作 CSS 使用。

作品单独指定阅读主题时优先使用该主题；否则继承系列或全局阅读主题。APP 全局主题与阅读主题按已有设置管理。

## 美化正则

在主题工作室的美化正则区，可以新建规则、导入/导出正则 JSON、预览及编辑、停用、删除规则。

按规则的应用范围选择全部番外、指定番外或藏书等。复杂规则先对示例内容预览，避免把普通正文误匹配。

正则是追加式阅读美化，和修改原始聊天文件、原文瘦身不是同一件事。`,
`# 设置与备份 · 把故事安全带走

## 完整备份

进入「设置与备份」→「完整备份与存储管理」→「导出完整 ZIP」。

ZIP 可包含长篇章节、本地音频、已保存图片、番外、角色、系列、摘星、书签与主题等数据。外部资源 URL 仍是链接，不会自动下载所有外部文件。

新设备打开收藏馆后，使用「导入 ZIP / JSON」，认真阅读导入确认及模式说明。不要直接清空旧设备资料。

旧版 JSON 备份不包含完整长篇章节和本地音频；跨设备迁移优先使用 ZIP。

## 存储管理与安全清理

先查看浏览器使用量，再勾选要清除的历史版本、草稿或未引用资源。正式收藏不应当被安全清理移除；没有把握时先取消并备份。

浏览器空间和备份体积不是同一概念；完整 ZIP 当前单文件上限为 2 GB。大文件能否成功还取决于设备、浏览器和可用存储。

> 请定期备份，并保留原始聊天、音频与图片文件。不要为了获得新版而清除浏览器网站数据。

愿每一段喜欢的故事，都能在这里安心住下。`
];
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
async function migrateNames(){
 const collection=state;
 const changes=await planNames(collection);
 if(!changes.length||state!==collection||collection.demoNamesVersion===1||changes.some(c=>c.record[c.field]!==c.old||!collection[c.collection].includes(c.record)))return;
 const hadVersion=Object.hasOwn(collection,'demoNamesVersion'),previous=collection.demoNamesVersion;
 for(const c of changes)c.record[c.field]=c.value;
 collection.demoNamesVersion=1;
 if(!persist(null)){
   for(const c of changes)c.record[c.field]=c.old;
   if(hadVersion)collection.demoNamesVersion=previous;else delete collection.demoNamesVersion;
   return;
 }
 render();
 toast('自带示例名称已更新，原有作品关联保持不变。');
}
window.VioletStorybookGuide=Object.freeze({title,summary,version:1,makeFile,planNames});
function install(){
 if(document.documentElement.hasAttribute('data-vl-access')||typeof render!=='function')return;
 observer.disconnect();
 // Do not regenerate or change any user-created records.
 void migrateNames().catch(error=>console.warn('示例名称更新暂未完成：',error));
}
const observer=new MutationObserver(install);
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-vl-access']});
install();
})();
