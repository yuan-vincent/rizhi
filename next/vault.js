'use strict';
// Offline first. No record or draft is ever sent by this module.
const Vault=(()=>{
  const dbName='rizhi-next-2';
  let conn;
  const result=req=>new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  async function open(){
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>{
      for(const name of ['meta','entries','drafts','snapshots']) request.result.createObjectStore(name);
    };
    request.onblocked=()=>showWarn('请先关闭其他旧版日知预览窗口，再刷新。');
    conn=await result(request);
    conn.onversionchange=()=>{conn.close();showWarn('数据库已升级，请导出当前编辑内容后刷新。')};
  }
  async function tx(stores,mode,run){
    const tr=conn.transaction(stores,mode);
    const finished=new Promise((ok,no)=>{
      tr.oncomplete=ok;
      tr.onabort=()=>no(tr.error||new Error('写入中止'));
    });
    try{
      const value=await run(name=>tr.objectStore(name));
      await finished;
      return value;
    }catch(e){
      try{tr.abort()}catch{}
      await finished.catch(()=>{});
      throw e;
    }
  }
  async function load(){
    return tx(['meta','entries'],'readonly',async os=>{
      const [meta,records]=await Promise.all([result(os('meta').get('workspace')),result(os('entries').getAll())]);
      if(!meta)return null;
      const index=new Map(records.map(r=>[r.id,r]));
      if(records.length!==meta.ids.length||meta.ids.some(id=>!index.has(id)))throw new Error('记录索引与内容不一致');
      return {data:{...meta.settings,items:meta.ids.map(id=>index.get(id))},rev:meta.rev};
    })
  }
  async function write(prev,next,rev,options={}){
    // Run the same integrity checks for every write, including first launch and undo.
    try{validateBackup(next)}catch(e){throw Error('INVALID',{cause:e})}
    return tx(['meta','entries','drafts','snapshots'],'readwrite',async os=>{
      const meta=await result(os('meta').get('workspace'));
      if((meta?.rev||0)!==rev)throw new Error('STALE');
      if(options.draftKey)await checkDraft(os('drafts'), options.draftKey, options.draftRevision);
      const {items,...settings}=next;
      const before=new Map((prev?.items||[]).map(r=>[r.id,r]));
      const ids=items.map(r=>r.id);
      for(const r of items){
        if(!before.has(r.id)||JSON.stringify(before.get(r.id))!==JSON.stringify(r))os('entries').put(r,r.id);
        before.delete(r.id)
      }
      for(const id of before.keys())os('entries').delete(id);
      os('meta').put({ids,settings,rev:rev+1},'workspace');
      if(options.draftKey)os('drafts').delete(options.draftKey);
      if(prev){
        const snaps=os('snapshots'), keys=await result(snaps.getAllKeys());
        const item={ts:Date.now(),data:prev,title:options.title||'操作前'};
        const put=(pre,name,max)=>{
          const k=pre+name;
          if(keys.includes(k))return;
          snaps.put(item,k);
          const group=keys.filter(x=>x.startsWith(pre)).sort();
          while(group.length>=max)snaps.delete(group.shift());
        };
        put('day-',day(),7);
        if(options.protect)put('safe-',String(rev).padStart(12,'0'),4);
        if(!options.noUndo)put('undo-',String(rev).padStart(12,'0'),6);
        if(options.consume)snaps.delete(options.consume);
      }
      return rev+1;
    })
  }
  const read=(store,id)=>tx([store],'readonly',os=>result(os(store).get(id)));
  const all=store=>tx([store],'readonly',os=>result(os(store).getAll()));
  const keys=store=>tx([store],'readonly',os=>result(os(store).getAllKeys()));
  // Workspace revision and draft revision are independent. A missing row is
  // different from an older, unversioned draft left by an earlier preview.
  async function checkDraft(store,key,expected){
    if(!key||versionOfDraft(await result(store.get(key)))!==expected)throw Error('DRAFT_STALE')
  }
  async function draft(d,expected=d.revision??''){
    const next={...d,revision:uid()};
    await tx(['drafts'],'readwrite',async os=>{
      const store=os('drafts');
      await checkDraft(store,d.key,expected);
      store.put(next,d.key);
    });
    d.revision=next.revision;
    return d.revision
  }
  const drop=(k,expected=draftRevision(k))=>tx(['drafts'],'readwrite',async os=>{
    const store=os('drafts');
    await checkDraft(store,k,expected);
    store.delete(k);
  });
  const clearSnaps=()=>tx(['snapshots'],'readwrite',os=>{os('snapshots').clear()});
  return {open,load,write,read,all,keys,draft,drop,clearSnaps};
})();
let rev=0,busy=false,undoKey='',stale=false,localDrafts=[],undoTimer;
const versionOfDraft=d=>d?(d.revision??'legacy'):'';
function draftRevision(key){return versionOfDraft(localDrafts.find(d=>d.key===key))}
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('rizhi-next-local'):null;
function showSaveError(msg){
  showWarn(msg);
  if(stale&&!dlg.open)$('warn').querySelector('.warn')?.insertAdjacentHTML('beforeend',btn('vault-refresh','载入最新记录','outline tiny'));
  if($('editorState')){$('editorState').textContent=msg;$('editorState').classList.add('red')}
  else if(dlg.open){let box=$('formError');if(!box){box=document.createElement('div');box.id='formError';box.className='warn';dlg.querySelector('.pane').prepend(box)}box.textContent=msg;dlg.scrollTop=0;}
}
async function persistChange(fn,options={}){
  if(busy)return false;
  busy=true;
  const next=structuredClone(db);
  try{
    fn(next);
    const nextRev=await Vault.write(db,next,rev,{...options,draftRevision:options.draftRevision??draftRevision(options.draftKey)});
    db=next;
    rev=nextRev;stale=false;
    if(options.draftKey)localDrafts=localDrafts.filter(d=>d.key!==options.draftKey);
    if(options.noUndo)undoKey='';
    else undoKey='undo-'+String(rev-1).padStart(12,'0');
    channel?.postMessage({rev});
    showWarn('');
    return true;
  }catch(err){
    console.warn('Save',err.name,err.message);
    if(err.message==='STALE'){
      stale=true;
      showSaveError('其他窗口已更新。请保留当前草稿，载入最新版本后再处理。');
    }else if(err.message==='DRAFT_STALE')showSaveError('另一窗口已改动这份草稿。请导出当前内容，再从草稿箱查看最新版本。');
    else if(err.message==='INVALID')showSaveError('未写入。'+(err.cause?.message||'请检查日期和字段。'));
    else showSaveError('未保存。请先复制或导出当前内容，再检查本机空间并重试。');
    return false;
  }finally{busy=false}
}
function announced(title){
  const el=$('toast');
  clearTimeout(timer);clearTimeout(undoTimer);
  el.innerHTML=esc(title)+(undoKey?btn('undoLast:'+undoKey,'撤销','undoBtn'):'');
  timer=setTimeout(()=>{el.innerHTML=''},5000)
}
async function refreshFromDisk({renderPage=true,force=false}={}){
  if(!db||busy||dlg.open)return false;
  const saved=await Vault.load();
  if(!saved||saved.rev<rev)return false;
  // A dialog may have opened during the IndexedDB read. In particular,
  // never replace its base revision after a backup preview was built.
  if(busy||dlg.open)return false;
  if(saved.rev===rev&&!stale&&!force)return true;
  if(!force&&renderPage&&$('draft')&&document.activeElement===$('draft')){
    stale=true;showSaveError('其他窗口已更新。随手记内容保留，可载入最新记录。');
    return false;
  }
  validateBackup(saved.data);
  db=saved.data;rev=saved.rev;stale=false;undoKey='';
  if(draftArea&&!area(draftArea))draftArea='';
  if(filter&&!area(filter))filter='';
  if(!area(page)&&!custom(page)&&!Object.hasOwn(modules,page)&&!['settings','desk'].includes(page))page='today';
  showWarn('');
  if(renderPage)render();
  return true
}
async function reloadWorkspace(){
  if(!db||busy||dlg.open)return;
  try{
    if(draft.trim()&&!await flushDraft(false))return showSaveError('请先复制随手记原文，草稿尚未存好。');
    if(await refreshFromDisk({force:true}))toast('已载入最新记录')
  }catch{showSaveError('载入失败，当前输入已保留。请导出后重试。')}
}
if(channel)channel.onmessage=e=>{
  if(e.data.rev<=rev)return;
  stale=true;
  if(dlg.open||busy||document.activeElement===$('draft'))showSaveError('其他窗口已更新。当前编辑不会覆盖新版。');
  else refreshFromDisk().catch(()=>showWarn('刷新失败，请重新打开。'));
};
async function startApp(){
  try{
    await Vault.open();
    let saved=await Vault.load();
    if(!saved){
      try{await Vault.write(null,seed(),0)}catch(e){if(e.message!=='STALE')throw e}
      saved=await Vault.load();
    }
    validateBackup(saved.data);
    db=saved.data;rev=saved.rev;
    localDrafts=(await Vault.all('drafts')).sort((a,b)=>b.ts-a.ts);
    render();
  }catch(e){
    console.error(e);
    $('page').innerHTML='<section class="box"><h2>无法打开本机工作台</h2><p>请检查浏览器是否允许站点存储，再刷新重试。没有写入示例来替换你的资料。</p>'+btn('reload','重新打开','primary')+'</section>'
  }
}
async function undoLast(k){
  if(k!==undoKey||dlg.open||busy)return;
  const baseRev=rev;
  const snap=await Vault.read('snapshots',k);
  if(!snap||baseRev!==rev||k!==undoKey||dlg.open||busy||stale)return;
  if(await persistChange(n=>Object.assign(n,snap.data),{noUndo:true,consume:k})){
    toast('已撤销');if(!Object.hasOwn(modules,page)&&!custom(page)&&!area(page))page='today';render()
  }
}
function downloadText(name,contents,type='text/plain'){
  let u=URL.createObjectURL(new Blob([contents],{type:type+';charset=utf-8'})),a=document.createElement('a');
  a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)
}
function backup(data=db){
  const when=new Date().toISOString().replaceAll(':','-').slice(0,19);
  downloadText('日知备份-'+when+'.json',JSON.stringify(data,null,2),'application/json')
}
let pendingImport=null;
function validateBackup(data){
  if(data?.version!==1)throw Error('不支持此备份版本。请选择日知导出的版本 1 数据文件。');
  const forbidden=new Set(['__proto__','constructor','prototype']);
  const clean=(v,depth=0)=>{
    if(!v||typeof v!=='object')return;
    if(depth>16)throw Error('备份结构过深。');
    if(Array.isArray(v)){for(const item of v)clean(item,depth+1);return}
    for(const [k,x] of Object.entries(v)){
      if(forbidden.has(k))throw Error('字段名无效');
      clean(x,depth+1)
    }
  };
  clean(data);
  if(!valid(data))throw Error('备份格式、日期或记录编号有误。请选择日知导出的 JSON。');
  data.custom??=[];
  const fieldId=k=>typeof k==='string'&&/^[\w-]{1,80}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&!forbidden.has(k);
  const checkFields=fields=>{
    if(fields===undefined)return;
    if(!Array.isArray(fields)||fields.some(f=>!f||!fieldId(f.id)||typeof f.name!=='string'||
      !['text','number','date','select','rating'].includes(f.type)||
      (f.archived!==undefined&&typeof f.archived!=='boolean')||
      (f.options!==undefined&&(!Array.isArray(f.options)||f.options.some(v=>typeof v!=='string'))))||
      new Set(fields.map(f=>f.id)).size!==fields.length)throw Error('模板字段定义无效或编号重复。');
  };
  const byId=new Map(data.items.map(r=>[r.id,r]));
  const areas=new Set(data.areas.map(a=>a.id)),templates=new Set(data.custom.map(m=>m.id));
  const flags=['deleted','demo','pin','milestone'];
  for(const r of data.items){
    if(!r.created||!r.updated||!r.title.trim()||flags.some(k=>r[k]!==undefined&&typeof r[k]!=='boolean'))throw Error('记录标题、日期或状态有误');
    if(r.links.some(id=>!byId.has(id)||id===r.id)||new Set(r.links).size!==r.links.length)throw Error('有关联指向缺失的记录或重复，未导入。');
    if(r.goal&&(r.type!=='task'||byId.get(r.goal)?.type!=='goal'))throw Error('行动所属目标无效');
    if(r.area&&!areas.has(r.area))throw Error('领域不存在');
    if(r.module&&!templates.has(r.module))throw Error('模板不存在');
    if(r.days.includes('')||new Set(r.days).size!==r.days.length)throw Error('打卡日期缺失或重复');
    if(r.values!=null&&(Array.isArray(r.values)||typeof r.values!=='object'||Object.entries(r.values).some(([k,v])=>!fieldId(k)||typeof v!=='string')))throw Error('自定义字段数据有误');
    checkFields(r.archivedFields);
    if(r.modifiedAt!=null&&!Number.isFinite(r.modifiedAt))throw Error('记录时间无效');
    if(r.sheetYear!=null&&(!Number.isInteger(r.sheetYear)||r.sheetYear<1000||r.sheetYear>9999))throw Error('一页纸年份无效');
    if(r.horizon!=null&&typeof r.horizon!=='string')throw Error('目标周期无效');
  }
  for(const m of data.custom)checkFields(m.fields);
  if(data.areas.some(a=>Object.hasOwn(modules,a.id)||a.id==='settings'||a.id==='desk'))throw Error('领域名称与内置功能冲突');
  return data;
}
function combine(original,incoming){
  const merged=structuredClone(original),other=structuredClone(incoming);
  const used=new Set([...merged.items,...merged.custom,...merged.areas].map(r=>r.id));
  const reserved=new Set([...used,...other.items.map(r=>r.id),...other.areas.map(a=>a.id),...other.custom.map(m=>m.id)]);
  const remap=new Map(),queue=[];
  const copyId=(old,prefix='')=>{
    let next;
    do{next=prefix+uid()}while(reserved.has(next));
    reserved.add(next);remap.set(old,next);queue.push(old);
    return next
  };
  let conflicts=0,added=0,skipped=0,dependent=0;
  for(const key of ['areas','custom']){
    const existing=new Map(merged[key].map(v=>[v.id,v]));
    const names=new Set(merged[key].map(v=>v.name));
    for(const r of other[key]){
      const exists=existing.get(r.id);
      if(exists&&JSON.stringify(exists)===JSON.stringify(r))continue;
      if(used.has(r.id))r.id=copyId(r.id,key==='custom'?'m_':'');
      const base=r.name;
      for(let i=1;names.has(r.name);i++)r.name=base+' · 导入'+(i===1?'':i);
      names.add(r.name);merged[key].push(r)
    }
  }
  const idx=new Map(original.items.map(r=>[r.id,r]));
  // A byte-identical child is no longer identical if its goal, link, area
  // or template points at a copy. Propagate through chains and cycles once.
  const dependents=new Map();
  for(const r of other.items){
    const prev=idx.get(r.id);
    if(!used.has(r.id)){added++;continue}
    if(!prev||JSON.stringify(prev)!==JSON.stringify(r)){copyId(r.id);conflicts++;continue}
    for(const id of [r.area,r.module,r.goal,...r.links]){
      if(!id)continue;
      if(!dependents.has(id))dependents.set(id,[]);
      dependents.get(id).push(r.id)
    }
  }
  for(let i=0;i<queue.length;i++){
    for(const id of dependents.get(queue[i])||[]){
      if(remap.has(id))continue;
      copyId(id);conflicts++;dependent++
    }
  }
  const dest=id=>remap.get(id)||id;
  for(const r of other.items){
    if(used.has(r.id)&&!remap.has(r.id)){skipped++;continue}
    if(remap.has(r.id))r.title+=' · 导入副本';
    r.id=dest(r.id);r.goal=dest(r.goal);r.area=dest(r.area);
    if(r.module)r.module=dest(r.module);
    r.links=r.links.map(dest);
    merged.items.push(r)
  }
  return {merged,added,skipped,conflicts,dependent,copies:[...remap.keys()].filter(id=>idx.has(id))};
}
function diffList(data,copies){
  if(!copies.length)return '';
  const local=new Map(db.items.map(r=>[r.id,r])),incoming=new Map(data.items.map(r=>[r.id,r]));
  const row=(r,label)=>'<b>'+label+' · '+esc(r.updated)+'　'+esc(r.title)+(r.deleted?'（已移入回收站）':'')+'</b>'+
    '<p>'+esc(r.body.slice(0,130))+(r.body.length>130?'…':'')+'</p>';
  const names={area:'领域',date:'安排日期',tags:'标签',links:'关联',pin:'置顶',goal:'目标',done:'完成时间',days:'打卡',values:'自定义字段',milestone:'里程碑',module:'模块',horizon:'目标周期',deleted:'回收状态',title:'标题',body:'正文'};
  const records=copies.filter(id=>incoming.has(id));
  if(!records.length)return '';
  return '<details><summary>对照本机与备份的内容</summary><div class="diffList">'+records.slice(0,50).map(id=>{
    const a=local.get(id),b=incoming.get(id);
    const fields=Object.keys(names).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(k=>names[k]);
    return '<div class="diffItem">'+row(a,'本机')+row(b,'备份')+'<small>'+(fields.length?'差异涉及'+fields.join('、'):'关联对象或其他属性有变化')+'</small></div>'
  }).join('')+(records.length>50?'<small>仅展示前 50 组对照</small>':'')+'</div></details>'
}
function previewBackup(input,source){
  pendingImport=null;
  if(stale||busy)return showSaveError('当前库正在更新，请载入最新记录后重新选择备份。');
  try{
    let sourceData=validateBackup(input);
    const {merged,added,skipped,conflicts,dependent,copies}=combine(db,sourceData);
    validateBackup(merged);
    pendingImport={sourceData,merged,rev,source};
    popup('检查备份', '<p class="muted">'+esc(source)+' · 共 '+sourceData.items.length+' 条（含回收站）</p>'+
      '<div class="cards">'+[[added,'可新增'],[conflicts,'需另存副本'],[skipped,'内容相同']].map(([a,b])=>'<div class="box"><b class="stat">'+a+'</b><div class="sub">'+b+'</div></div>').join('')+'</div>'+
      (dependent?'<p class="sub">其中 '+dependent+' 条记录的关联对象有变化，将一并复制以保留原有关系。</p>':'')+
      diffList(sourceData,copies)+'<p>合并保留本机设置。有差异的记录另存为导入副本，重复导入相同的冲突文件可能再次生成副本。整库恢复会替换当前库，包括设置与回收站。</p>'+
      '<div class="install-tip">当前库会在操作前自动留一份本机快照。未提交草稿单独保留。为防浏览器数据被清除，建议先导出到设备之外。</div>'+
      '<div class="row wrap">'+btn('backup','导出当前库','outline')+btn('import-replace','整库恢复','outline red')+btn('import-merge','合并保留两份','primary')+'</div>')
  }catch(e){alert('未导入。'+e.message)}
}
async function applyBackup(replace){
  const p=pendingImport;if(!p||busy)return;
  if(p.rev!==rev||stale)return showSaveError('资料已更新，请重新打开备份。');
  if(replace&&!confirm('确定以所选备份替换当前库？原库会保留一份本机快照。'))return;
  const incoming=replace?p.sourceData:p.merged;
  try{validateBackup(incoming)}catch(e){showSaveError(e.message);return}
  if(!await persistChange(n=>{Object.keys(n).forEach(k=>delete n[k]);Object.assign(n,structuredClone(incoming))},{protect:true,title:'导入前',noUndo:true}))return;
  pendingImport=null;close();draftArea=focusId='';go('today');toast('已写入，原库可从快照找回');
}
async function showHistory(){
  const keys=(await Vault.keys('snapshots')).reverse();
  const titles={'safe':'导入前','day':'当日首次操作前','undo':'近期改动前'};
  const rows=await Promise.all(keys.map(async k=>{
    const v=await Vault.read('snapshots',k);
    if(!v)return '';
    return '<div class="item wrap"><div class="grow">'+titles[k.split('-')[0]]+' · '+v.data.items.length+' 条<div class="sub">'+stamp(v.ts)+'</div></div>'+btn('snap-load:'+k,'预览恢复','outline tiny')+btn('snap-export:'+k,'导出','tiny')+'</div>'
  }));
  popup('本机历史快照','<p class="sub">保留最近 7 个有操作的日期、6 次近期改动和 4 次导入前的状态。快照可能保留已删除内容。换机前请另存 JSON 备份。</p>'+ (rows.join('')||empty('完成一次编辑后会自动留存'))+(rows.length?btn('snap-clear','清空全部历史快照','red tiny'):''));
}
const stamp=ts=>new Date(ts).toLocaleString('zh-CN',{hour12:false});
async function backupAction(a,x){
  switch(a){
    case 'backup':return backup();
    case 'restore':return $('upload').click();
    case 'import-old':{
      let old;
      try{old=localStorage.getItem('rizhi.life.v1');if(old)return previewBackup(JSON.parse(old),'本浏览器的日知 V1.1 · 只读导入')}catch{}
      return alert('此浏览器未找到可读的正式版数据。可从正式版「管理与备份」导出 JSON，再在此导入。')
    }
    case 'import-replace':case 'import-merge':return applyBackup(a==='import-replace');
    case 'snap-list':return showHistory();
    case 'snap-clear':{
      if(!confirm('清空所有历史快照？这将无法撤销。不会删除当前记录。'))return;
      await Vault.clearSnaps();undoKey='';close();return toast('快照已清空')
    }
    case 'snap-export':case 'snap-load':{
      const snapshot=await Vault.read('snapshots',x);
      if(!snapshot)return showSaveError('快照已过期');
      return a==='snap-load'?previewBackup(snapshot.data,'本机快照 · '+stamp(snapshot.ts)):backup(snapshot.data)
    }
  }
}
$('upload').addEventListener('change',async e=>{
  let f=e.target.files[0];e.target.value='';if(!f)return;
  try{previewBackup(JSON.parse(await f.text()),f.name)}catch{alert('文件无法读取，原库保持不变。')}
});
