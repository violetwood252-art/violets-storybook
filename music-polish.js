/* Music titles and responsive series controls. This module contains no
   collection data; it attaches after the existing application finishes loading. */
(()=>{
  'use strict';
  // A rename is metadata-only. Keep the existing object identity, because
  // the active Audio instance is associated with that exact track object.
  function saveTrackTitle(id,rawTitle){
    const track=state.tracks.find(t=>t.id===id),title=String(rawTitle??'').trim();
    if(!track||!title)return false;
    if(track.title===title)return true;
    const previous=track.title;track.title=title;
    if(!persist(null)){track.title=previous;return false}
    return true;
  }
  function openTrackRename(id){
    const track=state.tracks.find(t=>t.id===id);if(!track)return;
    if(document.getElementById('violetTrackRenameDialog')?.open)return;
    const dlg=document.createElement('dialog');
    dlg.id='violetTrackRenameDialog';dlg.className='modal violet-extra-dialog';
    dlg.innerHTML=`
      <div class="modal-head"><h2 id="violetTrackRenameTitle">修改音乐名称</h2><button type="button" class="icon-btn" data-violet-cancel aria-label="关闭">×</button></div>
      <form>
        <label>音乐名称<input name="title" required value="${esc(track.title)}" autofocus></label>
        <p class="muted" role="status" hidden></p>
        <div class="violet-extra-actions"><button type="button" class="button secondary" data-violet-cancel>取消</button><button class="button primary" type="submit">保存名称</button></div>
      </form>`;
    dlg.setAttribute('aria-labelledby','violetTrackRenameTitle');
    const form=dlg.querySelector('form'),input=form.elements.title,status=form.querySelector('[role="status"]');
    dlg.querySelectorAll('[data-violet-cancel]').forEach(b=>b.onclick=()=>dlg.close());
    dlg.addEventListener('close',()=>dlg.remove(),{once:true});
    document.body.append(dlg);dlg.showModal();input.focus();input.select();
    input.addEventListener('input',()=>{input.setCustomValidity('');status.hidden=true});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const title=input.value.trim();
      if(!title){input.setCustomValidity('请输入音乐名称');input.reportValidity();return}
      if(!saveTrackTitle(id,title)){
        status.hidden=false;status.textContent=lastStorageError||'名称保存失败，原名称未修改。';return;
      }
      // Patch the labels only: preserve search, fold state, the player DOM,
      // playback position and the Audio source; never load or replay the file.
      for(const row of document.querySelectorAll('#pageContent .list-row[data-track]')){
        if(row.dataset.track===id){const label=row.querySelector('.list-main strong');if(label)label.textContent=title}
      }
      $('#musicSearch')?.dispatchEvent(new Event('input'));
      const player=$('#playerPanel'),select=player?.querySelector('[data-player="track"]');
      if(select){
        for(const option of select.options)if(option.value===id)option.textContent=title;
        if(select.value===id){const heading=player.querySelector('.player-panel-head h3');if(heading)heading.textContent=title}
      }
      dlg.close();toast('音乐名称已保存');
    });
  }


  function attachMusicRename(){
    if(currentPage!=='music')return;
    for(const row of document.querySelectorAll('#pageContent .list-row[data-track]')){
      if(row.querySelector('[data-action="violet-rename-track"]'))continue;
      const play=row.querySelector('[data-action="play-track"]');if(!play)continue;
      const button=document.createElement('button');button.type='button';
      button.dataset.action='violet-rename-track';button.dataset.id=row.dataset.track;
      button.dataset.bound='1';button.textContent='改名';button.onclick=()=>openTrackRename(button.dataset.id);
      play.after(button);
    }
  }
  function install(){
    // The gate removes this attribute only after collection hydration and
    // the main application/reader scripts have completed successfully.
    if(document.documentElement.hasAttribute('data-vl-access')||typeof render!=='function')return;
    observer.disconnect();
    if(document.getElementById('violetMusicPolishStyles'))return;
    const style=document.createElement('style');style.id='violetMusicPolishStyles';
    style.textContent=`
      @media(max-width:760px){
        /* Retain the desktop action group and the original DOM. Reserve
           space on the title row for the disclosure button on narrow screens. */
        #pageContent .violet-series-header{position:relative;gap:9px 10px}
        #pageContent .violet-series-header > .list-main{flex:1 1 0;min-width:0;margin-inline-end:54px}
        #pageContent .violet-series-header .violet-series-actions{flex:0 0 100%;margin-left:0;justify-content:flex-start}
        #pageContent .violet-series-header .violet-series-toggle{position:absolute;inset-block-start:13px;inset-inline-end:0}
      }
    `;
    document.head.append(style);
    const previousRender=render;
    render=function(...args){const result=previousRender.apply(this,args);attachMusicRename();return result};
    attachMusicRename();
  }
  const observer=new MutationObserver(install);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-vl-access']});
  install();
})();
