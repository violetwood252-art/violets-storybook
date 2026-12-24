/* Matching runs off the UI thread. No source code, network, or DOM access. */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function regex(rule){
  let source=String(rule.findRegex||'').trim(),flags=String(rule.flags||'');
  const delimited=source.match(/^\/([\s\S]*)\/([dgimsuvy]*)$/);
  if(delimited){source=delimited[1];flags=delimited[2]}
  if(!source||source.length>1200||!/^[dgimsuvy]*$/.test(flags))throw Error('无效正则');
  if(!flags.includes('g')&&!flags.includes('y'))flags+='g';
  return new RegExp(source,flags);
}
function replacement(template,m){
  return String(template).replace(/\$\$|\$&|\$0|\$(\d{1,2})|\$<([^>]+)>|\{\{\s*(match|\d+)\s*\}\}/gi,(token,n,g,curly)=>{
    if(token==='$$')return '$';
    if(token==='$&'||token==='$0'||String(curly).toLowerCase()==='match')return esc(m[0]);
    const pos=n!==undefined?Number(n):/^\d+$/.test(curly||'')?Number(curly):null;
    if(pos!==null)return esc(m[pos]??'');
    if(g!==undefined)return esc(m.groups?.[g]??'');
    return token;
  });
}
function rich(rule){return /<style\b|<script\b|<\/?(?:div|section|article|main|table|form|button|input|textarea|select|figure|header|footer|details)\b|\bon(?:click|input|change|submit|keydown)\s*=/i.test(rule.replaceString||'')}
self.onmessage=e=>{
  const {type,source,nodes,rules,key}=e.data;
  try{
    if(type==='rich'){
      let output=source,widgets=[],errors=[];
      for(const r of rules.filter(rich)){
        if(output.length>3000000||widgets.length>=25)break;
        try{
          const re=regex(r),parts=[],pending=[];let i=0,m;
          while(widgets.length+pending.length<25&&(m=re.exec(output))){
            if(!m[0]){re.lastIndex=Math.max(re.lastIndex+1,m.index+1);continue}
            const marker='VIOLETRICHWIDGET'+(widgets.length+pending.length)+'END';
            const html=replacement(r.replaceString,m);
            if(html.length>500000)throw Error('美化替换过长');
            parts.push(output.slice(i,m.index),'\n\n'+marker+'\n\n');i=m.index+m[0].length;
            pending.push({marker,key:[key,r.id,widgets.length+pending.length].map(x=>String(x).replace(/[^a-zA-Z0-9_-]/g,'_')).join('__'),ruleName:r.name,html});
          }
          parts.push(output.slice(i));output=parts.join('');widgets.push(...pending);
        }catch(err){errors.push(r.name)}
      }
      self.postMessage({source:output,widgets,errors});
    }else{
      // One ordinary rule per call; return only changed text-node fragments.
      const rule=rules[0],re=regex(rule),changes=[];let count=0;
      for(let j=0;j<nodes.length&&count<300;j++){
        const value=nodes[j];if(value.length>15000)continue;
        let m,i=0,parts=[],local=0;re.lastIndex=0;
        while(count<300&&local<80&&(m=re.exec(value))){
          if(!m[0]){re.lastIndex=Math.max(re.lastIndex+1,m.index+1);continue}
          const html=replacement(rule.replaceString,m);
          if(html.length>500000)throw Error('美化替换过长');
          parts.push({text:value.slice(i,m.index)},{html});i=m.index+m[0].length;local++;count++;
        }
        if(local){parts.push({text:value.slice(i)});changes.push({j,parts})}
      }
      self.postMessage({changes});
    }
  }catch(error){self.postMessage({error:String(error.message||error)})}
};
