/* ZIP32 writer (stored) and reader (stored/deflate). CRC32 validation, no external dependencies. */
(function(){
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const LIMIT=2*1024*1024*1024,MAX_FILES=30000;
  const table=Uint32Array.from({length:256},(_,i)=>{for(let n=0;n<8;n++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
  function crcUpdate(c,bytes){for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);return c}
  async function checksumBlob(blob){let c=0xffffffff;for(let offset=0;offset<blob.size;offset+=1024*1024){c=crcUpdate(c,new Uint8Array(await blob.slice(offset,offset+1024*1024).arrayBuffer()));if(offset%(16*1024*1024)===0)await new Promise(r=>setTimeout(r,0))}return(c^0xffffffff)>>>0}
  const dataView=n=>new DataView(new ArrayBuffer(n));
  const put=(d,o,v)=>d.setUint32(o,v,true),word=(d,o,v)=>d.setUint16(o,v,true);
  const safeName=name=>typeof name==='string'&&name.length<=300&&!name.includes('\\')&&!name.startsWith('/')&&!name.split('/').some(x=>!x||x==='.'||x==='..');
  async function write(entries){
    if(entries.length>MAX_FILES)throw Error('备份文件数量过多');
    const parts=[],central=[],seen=new Set();let offset=0,centralSize=0;
    for(const [name,value] of entries){
      if(!safeName(name)||seen.has(name))throw Error('无效或重复备份路径');seen.add(name);
      const n=enc.encode(name),blob=value instanceof Blob?value:new Blob([value]),size=blob.size;
      if(offset+30+n.length+size+centralSize+46+n.length+22>LIMIT)throw Error('备份超过 2 GB，请分批备份资源。');
      const checksum=await checksumBlob(blob);
      const l=dataView(30),c=dataView(46);
      put(l,0,0x04034b50);word(l,4,20);word(l,6,2048);put(l,14,checksum);put(l,18,size);put(l,22,size);word(l,26,n.length);
      put(c,0,0x02014b50);word(c,4,20);word(c,6,20);word(c,8,2048);put(c,16,checksum);put(c,20,size);put(c,24,size);word(c,28,n.length);put(c,42,offset);
      parts.push(l.buffer,n,blob);central.push(c.buffer,n);offset+=30+n.length+size;centralSize+=46+n.length;
    }
    const eof=dataView(22);put(eof,0,0x06054b50);word(eof,8,entries.length);word(eof,10,entries.length);put(eof,12,centralSize);put(eof,16,offset);
    return new Blob([...parts,...central,eof.buffer],{type:'application/zip'});
  }
  async function read(blob,options={}){
    const maxBytes=Math.min(LIMIT,options.maxBytes??LIMIT),maxFiles=Math.min(MAX_FILES,options.maxFiles??MAX_FILES),maxEntry=Math.min(maxBytes,options.maxEntry??maxBytes);
    if(!Number.isSafeInteger(maxBytes)||maxBytes<22||!Number.isSafeInteger(maxFiles)||maxFiles<1||!Number.isSafeInteger(maxEntry)||maxEntry<1)throw Error("ZIP 限制无效");
    if(blob.size>maxBytes||blob.size<22)throw Error(maxBytes===LIMIT?'ZIP 体积无效或超过 2 GB':'ZIP 体积无效或超过允许上限');
    const tail=new Uint8Array(await blob.slice(Math.max(0,blob.size-65557)).arrayBuffer());
    const t=new DataView(tail.buffer);let e=tail.length-22;
    while(e>=0&&(t.getUint32(e,true)!==0x06054b50||e+22+t.getUint16(e+20,true)!==tail.length))e--;
    if(e<0||t.getUint16(e+4,true)||t.getUint16(e+6,true))throw Error('不支持分卷、ZIP64 或损坏 ZIP');
    const count=t.getUint16(e+10,true),length=t.getUint32(e+12,true),start=t.getUint32(e+16,true);
    if(count>maxFiles||start+length>blob.size||length>20*1024*1024)throw Error('ZIP 目录无效');
    const b=new Uint8Array(await blob.slice(start,start+length).arrayBuffer()),d=new DataView(b.buffer),entries=new Map();
    let p=0,total=0;
    for(let i=0;i<count;i++){
      if(p+46>b.length||d.getUint32(p,true)!==0x02014b50)throw Error('ZIP 目录损坏');
      const flags=d.getUint16(p+8,true),method=d.getUint16(p+10,true),checksum=d.getUint32(p+16,true),compressed=d.getUint32(p+20,true),size=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),offset=d.getUint32(p+42,true);
      if(p+46+nl+xl+cl>b.length||flags&1||![0,8].includes(method)||offset+30>start)throw Error('ZIP 条目不受支持');
      const name=dec.decode(b.slice(p+46,p+46+nl));p+=46+nl+xl+cl;
      if(!safeName(name)||entries.has(name)||size>maxEntry|| (total+=size)>maxBytes)throw Error('ZIP 路径或解压体积不安全');
      entries.set(name,{method,checksum,compressed,size,offset});
    }
    async function get(name){
      const x=entries.get(name);if(!x)throw Error('缺失备份文件：'+name);
      const d=new DataView(await blob.slice(x.offset,x.offset+30).arrayBuffer());
      if(d.getUint32(0,true)!==0x04034b50)throw Error('ZIP 局部头无效');
      const from=x.offset+30+d.getUint16(26,true)+d.getUint16(28,true);
      if(from+x.compressed>start)throw Error('ZIP 数据越界');
      const raw=blob.slice(from,from+x.compressed);
      if(x.method===0){
        if(raw.size!==x.size||await checksumBlob(raw)!==x.checksum)throw Error('ZIP 文件完整性校验失败：'+name);
        return raw;
      }
      let stream=raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const reader=stream.getReader(),parts=[];let size=0,crc=0xffffffff;
      try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>x.size||size>LIMIT)throw Error('ZIP 解压超限');crc=crcUpdate(crc,r.value);parts.push(r.value)}}finally{await reader.cancel().catch(()=>{})}
      if(size!==x.size||((crc^0xffffffff)>>>0)!==x.checksum)throw Error('ZIP 文件完整性校验失败：'+name);
      return new Blob(parts);
    }
    return {names:[...entries.keys()],get};
  }
  window.VioletZip={write,read,limit:LIMIT};
})();
