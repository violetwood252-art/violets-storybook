/* Convenience gate for a public, static GitHub Pages site, NOT server authentication.
   Only the salted PBKDF2 verifier is published; the plaintext password is never shipped.
   Someone with developer tools can bypass this gate. Do not reuse personal passwords. */
(()=>{
  'use strict';
  const SALT='7ddddef73261e17d9e7145ba53fcf650';
  const VERIFIER='45ba3d6f633a42fcdd6d3c87565665fa5b9c779d76dc5e8be50046da6c46c55d';
  const ITERATIONS=600000;
  const REMEMBER_KEY='violet-storybook-gate-v1';
  const REMEMBER_VALUE='unlocked:'+VERIFIER.slice(0,24);
  const RETRY_KEY=REMEMBER_KEY+'-retry';
  const gate=document.getElementById('accessGate');
  const form=document.getElementById('accessForm');
  const password=document.getElementById('accessPassword');
  const status=document.getElementById('accessStatus');
  const submit=document.getElementById('accessSubmit');
  const toggle=document.getElementById('accessToggle');
  let loading=false,unlocked=false,attempts=0,until=0,interval=null;
  const read=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
  const write=(key,value)=>{try{localStorage.setItem(key,value);return true}catch{return false}};
  const remove=(key)=>{try{localStorage.removeItem(key)}catch{}};
  const fromHex=hex=>Uint8Array.from(hex.match(/.{2}/g)||[],x=>parseInt(x,16));
  async function verify(value){
    if(!globalThis.crypto?.subtle)throw new Error('当前浏览器不支持密码校验。请使用 HTTPS 正常打开收藏馆。');
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:fromHex(SALT),iterations:ITERATIONS,hash:'SHA-256'},key,256);
    const actual=new Uint8Array(bits),expected=fromHex(VERIFIER);
    let diff=actual.length^expected.length;
    for(let i=0;i<expected.length;i++)diff|=actual[i]^expected[i];
    return diff===0;
  }
  // Keep all deferred application scripts on the same release as this gate.
  // A previous Service Worker must not supply an unversioned cached script.
  const shellRelease=new URL(document.currentScript.src,document.baseURI).searchParams.get('v')||'15';
  function appendScript(src){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');const url=new URL(src,document.baseURI);url.searchParams.set('v',shellRelease);script.src=url.href;script.async=false;
      script.onload=resolve;script.onerror=()=>reject(new Error('收藏馆资源加载失败，请刷新重试。'));document.body.appendChild(script);
    });
  }
  function lock(){
    // Remove only the remembered gate token. Never clear localStorage,
    // IndexedDB, media files, reading positions, themes or collection data.
    remove(REMEMBER_KEY);
    location.reload();
  }
  async function enter(){
    if(unlocked)return;
    unlocked=true;loading=true;submit.disabled=true;status.textContent='正在打开收藏馆…';
    try{
      await appendScript('collection-storage.js');
      status.textContent='正在检查本地收藏存储，请勿关闭页面…';
      window.violetInitialCollection=await VioletCollection.load();
      for(const src of ['app.js','backup-zip.js','library-upgrade.js'])await appendScript(src);
      document.documentElement.removeAttribute('data-vl-access');
      gate.hidden=true;
      document.body.removeAttribute('aria-busy');
      document.addEventListener('click',event=>{
        const button=event.target.closest?.('[data-lock-access]');
        if(button){event.preventDefault();if(confirm('退出私人收藏馆？已保存的故事与资源不会被删除。'))lock()}
      });
    }catch(error){
      // Scripts may have partially loaded; do not execute them a second time in this document.
      unlocked=false;status.textContent=error.message;submit.disabled=true;
      const retry=document.createElement('button');retry.type='button';retry.className='access-submit';retry.textContent='重新加载';retry.onclick=()=>location.reload();form.appendChild(retry);
    }finally{loading=false}
  }
  function storeRetry(){
    write(RETRY_KEY,JSON.stringify({attempts,until}));
  }
  function tick(){
    const remaining=Math.ceil((until-Date.now())/1000);
    if(remaining<=0){clearInterval(interval);interval=null;if(until){until=0;attempts=0;remove(RETRY_KEY);status.textContent='可以重新输入密码。'}if(!loading)submit.disabled=false;return}
    submit.disabled=true;status.textContent='请稍后重试（'+remaining+' 秒）。';
  }
  function startCooldown(){
    if(interval)clearInterval(interval);tick();if(until>Date.now())interval=setInterval(tick,1000);
  }
  try{const r=JSON.parse(read(RETRY_KEY)||'{}');attempts=Number(r.attempts)||0;until=Number(r.until)||0}catch{}
  toggle.addEventListener('click',()=>{
    const visible=password.type==='password';password.type=visible?'text':'password';
    toggle.textContent=visible?'隐藏':'显示';toggle.setAttribute('aria-pressed',String(visible));password.focus();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(loading||unlocked||until>Date.now()||!password.value)return;
    if(password.value.length>256){status.textContent='密码长度无效。';return}
    loading=true;submit.disabled=true;status.textContent='正在验证…';
    try{
      if(await verify(password.value)){
        password.value='';remove(RETRY_KEY);attempts=0;until=0;
        write(REMEMBER_KEY,REMEMBER_VALUE);
        await enter();
      }else{
        password.value='';attempts++;
        if(attempts>=5){until=Date.now()+30000;storeRetry();loading=false;startCooldown()}
        else{storeRetry();status.textContent='密码不正确，请再试一次。';password.focus()}
      }
    }catch(error){password.value='';status.textContent=error.message}
    finally{loading=false;if(!unlocked&&until<=Date.now()&&!gate.querySelector('button.access-submit[type=button]'))submit.disabled=false}
  });
  // A captured old document from the back/forward cache must not stay open after logout.
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&unlocked&&read(REMEMBER_KEY)!==REMEMBER_VALUE)location.reload();
  });
  window.addEventListener('storage',event=>{
    if(event.key===REMEMBER_KEY&&unlocked&&event.newValue!==REMEMBER_VALUE)location.reload();
  });
  if(read(REMEMBER_KEY)===REMEMBER_VALUE)void enter();
  else{if(until>Date.now())startCooldown();else if(until){attempts=0;until=0;remove(RETRY_KEY)}password.focus({preventScroll:true})}
})();
