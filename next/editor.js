'use strict';
let editKey='',quickKey=uid(),quickId=uid(),draftTick,editedBase='',hydrated=false,writeChain=Promise.resolve(),persisted=false;
let originalLinks=[],editGeneration=0;
const editorData=()=>{
  let r={...editing};
  r.title=$('title').value;r.area=$('ar').value;r.body=$('body').value;
  if($('date'))r.date=$('date').value;
  if($('horizon'))r.horizon=$('horizon').value;
  if($('parent'))r.goal=$('parent').value;
  if($('pin'))r.pin=$('pin').checked;
  if($('mile'))r.milestone=$('mile').checked;
  if($('archive'))r.done=$('archive').checked?(r.done||day()):'';
  r.tags=[...new Set($('tags').value.split(/[\s,，#]+/).filter(Boolean))];
  r.links=links.filter(id=>id!==r.goal);
  if(r.module)r.values=Mods.values(r);
  return r
};
const quickData=()=>record('note','',draftArea,{id:quickId,body:draft});
function displayDraft(msg,error,editor){
  const el=$(editor?'editorState':'quickState');
  if(!el)return;
  el.textContent=msg;el.classList.toggle('red',!!error)
}
function draftObject(editor){
  const field=editor?'body':'draft';
  const rec=editor?editorData():quickData();
  const cursor=document.activeElement?.id===field?$(field).selectionStart:rec.body.length;
  return {key:editor?editKey:quickKey,quick:!editor,ts:Date.now(),originalLinks:editor?[...originalLinks]:[],base:editor?editedBase:'',rec,cursor}
}
function flushDraft(editor=!!editing){
  clearTimeout(draftTick);
  if(editor&&(!editing||!$('body')))return Promise.resolve(true);
  if(!editor&&!draft&&!localDrafts.some(t=>t.key===quickKey))return Promise.resolve(true);
  const snapshot=draftObject(editor),index=editGeneration;
  const same=()=>editor?(editing&&editKey===snapshot.key&&index===editGeneration):quickKey===snapshot.key;
  const store=async()=>{
    try{
      const drop=!editor&&!snapshot.rec.body.trim();
      const expected=draftRevision(snapshot.key);
      try{
        if(drop)await Vault.drop(snapshot.key,expected);
        else await Vault.draft(snapshot,expected);
      }catch(err){
        if(err.message!=='DRAFT_STALE')throw err;
        if(drop)return true;
        const previous=snapshot.key;
        snapshot.key=uid();
        await Vault.draft(snapshot,'');
        if(editKey===previous)editKey=snapshot.key;
        if(quickKey===previous)quickKey=snapshot.key;
      }
      localDrafts=localDrafts.filter(t=>t.key!==snapshot.key);
      if(!drop)localDrafts.unshift(snapshot);
      if(same()){
        if(editor)persisted=true;
        displayDraft(drop?'':'草稿已存本机',false,editor)
      }
      return true;
    }catch{
      if(same())displayDraft('草稿未保存，请复制或导出原文',true,editor);
      return false;
    }
  };
  writeChain=writeChain.then(store,store);return writeChain
}
function changed(editor=true){
  clearTimeout(draftTick);
  if(editor){typing=true;persisted=false;editGeneration++}
  displayDraft('正在保存草稿…',false,editor);
  draftTick=setTimeout(()=>flushDraft(editor),350)
}
function draftBar(){
  let pending=localDrafts.filter(t=>t.key!==quickKey);
  if(!pending.length)return '';
  return '<section class="box draftsBar between wrap"><div><b>继续写 · '+pending.length+' 份草稿</b><div class="sub">最近保存于 '+stamp(pending[0].ts)+'</div></div>'+btn('draft-list','查看草稿 '+ic('right'),'outline')+'</section>'
}
async function draftsView(){
  localDrafts=(await Vault.all('drafts')).sort((a,b)=>b.ts-a.ts);
  popup('本机草稿','<p class="sub">未提交的修改单独保存在此浏览器。正式备份不含这些草稿。</p>'+
    (localDrafts.map(d=>'<div class="item wrap">'+btn('draft-open:'+d.key,'<span class="ell">'+esc(d.rec.title||d.rec.body?.slice(0,36)||'未命名')+'</span><small>'+stamp(d.ts)+'</small>','text')+btn('draft-file:'+d.key,'导出','outline tiny')+icon('draft-remove:'+d.key,'trash','丢弃草稿')+'</div>').join('')||empty('暂时没有草稿')))
}
function linked(){
  const choose=list().filter(r=>r.id!==editing.id&&!links.includes(r.id)&&r.id!==$('parent')?.value);
  const entry=id=>get(id)?btn('unlink:'+id,'<span class="ell">'+esc(get(id).title)+'</span> ×','chip','移除关联 '+get(id).title):'';
  const members=list('task').filter(t=>t.goal===editing.id);
  $('relations').innerHTML='<div class="row wrap">'+links.map(entry).join('')+'</div>'+
    '<select class="full" id="choose" aria-label="添加关联">'+opt('','＋ 关联笔记、目标或行动','')+choose.map(t=>opt(t.id,types[t.type]+' · '+t.title,'')).join('')+'</select>'+
    (members.length?'<small>下属行动　'+members.length+' 项</small><div class="row wrap">'+members.map(t=>btn('follow:'+t.id,'<span class="ell">'+esc(t.title)+'</span>','tiny outline')).join('')+'</div>':'')
}
function markdown(text){
  return esc(text).split('\n').map(line=>{
    let s=line.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
    if(s.startsWith('## '))return '<h3>'+s.slice(3)+'</h3>';
    if(s.startsWith('&gt; '))return '<div class="edge">'+s.slice(5)+'</div>';
    if(s.startsWith('- '))s='•　'+s.slice(2);
    return '<div>'+ (s||'<br>')+'</div>'
  }).join('')
}
function edit(r,fromQuick=false,d=null){
  if(!r)return;
  if(!editing&&draft&&draftTick)flushDraft(false);
  const old=get(r.id),k=r.type,long=['note','review'].includes(k);
  editing=structuredClone(r);typing=false;editGeneration++;
  editKey=d?.key||(fromQuick?quickKey:uid());editedBase=d?d.base:old?JSON.stringify(old):'';
  hydrated=!!d||fromQuick;
  persisted=!!d;
  links=d?[...r.links]:[...new Set([...r.links,...list().filter(t=>t.links.includes(r.id)).map(t=>t.id)])];
  originalLinks=d?(d.originalLinks||[]):[...links];
  let goals=list('goal').filter(t=>!t.done||t.id===r.goal);
  const warn=d&&((old?JSON.stringify(old):'')!==editedBase);
  if(fromQuick||d?.key===quickKey){draft='';quickKey=uid();quickId=uid();if($('draft'))$('draft').value=''}
  const title=(d?'继续编辑':old?'编辑':'新建')+types[k];
  const ar='<label class="field">所属领域<select id="ar">'+areaOpts(r.area)+'</select></label>';
  const extraDate=['goal','task'].includes(k)?'<label class="field">'+(k==='goal'?'目标日期':'安排日期')+'<input type="date" id="date" value="'+esc(r.date)+'"></label>':'';
  const goal=k==='task'?'<label class="field">所属目标<select id="parent">'+opt('','独立行动',r.goal)+goals.map(t=>opt(t.id,t.title,r.goal)).join('')+'</select></label>':'';
  const horizon=k==='goal'?'<label class="field">目标周期<select id="horizon">'+['','长期','年度','季度','月度','本周'].map(h=>opt(h,h||'不限定',r.horizon)).join('')+'</select></label>':'';
  const body='<textarea id="body" aria-label="正文" rows="'+(long?8:3)+'" class="'+(long?'body':'')+'" placeholder="'+(long?'写下想法，标题和分类可以稍后再填…':k==='goal'?'怎样才算达成？':'补充说明…')+'">'+esc(r.body)+'</textarea>';
  const formats='<div class="between wrap editorTools"><div class="row">'+btn('fmt:h','标题','tiny')+btn('fmt:b','加粗','tiny')+btn('fmt:l','列表','tiny')+btn('fmt:q','引用','tiny')+'</div>'+btn('preview','预览','outline tiny')+'</div>';
  const form='<input class="title" id="title" placeholder="'+(long?'标题（可选）':types[k]+'名称')+'" aria-label="标题" maxlength="200" value="'+esc(r.title)+'">'+
    (long?formats+body+'<div id="readView" hidden></div>':'')+
    '<div class="row pair">'+ar+extraDate+(long?'<label class="field">标签<input id="tags" aria-label="标签" placeholder="用空格分隔" value="'+esc(r.tags.join(' '))+'"></label>':'')+'</div>'+goal+horizon+
    (long?'':body+'<input id="tags" aria-label="标签" placeholder="标签，用空格分隔" value="'+esc(r.tags.join(' '))+'">')+
    ((r.module||r.values)?Mods.fields(r):'')+
    '<div id="relations" class="col"></div>'+
    (long?'<div class="row wrap"><label><input type="checkbox" id="pin" '+(r.pin?'checked':'')+'> 置顶</label><label><input type="checkbox" id="mile" '+(r.milestone?'checked':'')+'> 人生里程碑</label></div>':k==='goal'?'<label><input id="archive" type="checkbox" '+(r.done?'checked':'')+'> 目标已完成，移入已完成列表</label>':'')+
    '<div class="row wrap editLinks">'+(old?icon('trash:'+r.id,'trash','移入回收站')+btn('explore:'+r.id,ic('graph')+'看关联','tiny accent'):'')+btn('edit-export','导出草稿','tiny')+(hydrated?btn('edit-drop','丢弃草稿','tiny red'):'')+'</div>'+
    '<div class="commitBar"><small id="editorState" role="status">'+(warn?'有更新，当前草稿可以另存副本':d?'已从本机恢复':old?'本机记录':'仅存本机')+'</small><div class="row">'+(long?btn('toTask:'+r.id,'保存并建行动','outline tiny'):'')+btn('save','保存','primary')+'</div></div>';
  popup(title,form,long?'body':'title');linked();dlg.classList.add('is-editor');
  if(d)$('body').setSelectionRange(d.cursor||0,d.cursor||0);
  if(fromQuick)changed();
}
function freezeEditor(b){
  for(const el of dlg.querySelectorAll('input,textarea,select,button'))el.disabled=b
}
function applyRecord(n,r,asCopy){
  const at=n.items.findIndex(t=>t.id===r.id);
  if(at>=0)n.items.splice(at,1);
  const removed=new Set(at>=0?originalLinks.filter(id=>!r.links.includes(id)):[]);
  const inbound=new Set();
  for(const other of n.items){
    if(!other.links.includes(r.id))continue;
    if(removed.has(other.id))other.links=other.links.filter(id=>id!==r.id);
    else inbound.add(other.id);
  }
  const ids=new Set(n.items.map(t=>t.id));
  r.links=[...new Set(r.links.filter(id=>ids.has(id)&&!inbound.has(id)&&id!==r.id&&id!==r.goal))];
  if(!n.areas.some(a=>a.id===r.area))r.area='';
  if(!n.custom.some(m=>m.id===r.module))delete r.module;
  if(r.goal&&!n.items.some(t=>t.id===r.goal&&!t.deleted&&t.type==='goal'&&(!t.done||r.done)))r.goal='';
  if(r.type==='goal'&&r.done)for(const t of n.items)if(t.goal===r.id&&!t.done&&!t.deleted)t.goal='';
  r.updated=day();if(at<0||asCopy)r.created=r.updated;
  delete r.demo;r.modifiedAt=Date.now();n.items.unshift(r)
}
async function conflictCopy(r){
  const last=await Vault.load();
  if(!last)return false;
  const found=last.data.items.find(t=>t.id===r.id);
  if((found?JSON.stringify(found):'')!==editedBase){
    if(!confirm('原记录已经变动。保留当前最新记录，并把这份编辑另存为副本？取消后仍可在此复制或导出。'))return false;
    r.id=uid();r.title+=' · 编辑副本';r.created=day();
    if(r.type==='review')r.type='note'
  }
  db=last.data;rev=last.rev;stale=false;return true
}
let committing=false;
async function commit(toAction=false){
  if(!editing||committing||busy||!Mods.check())return;
  const r=editorData();
  r.title=r.title.trim();
  if(!r.title&&['note','review'].includes(r.type))r.title=r.body.trim().split(/\n/)[0].slice(0,55);
  if(!r.title){$('title').focus();$('title').placeholder='请填写名称或笔记内容';return}
  if(r.type==='goal'&&r.done&&stepTasks(r).some(t=>!t.done)&&!confirm('还有未完成的行动。将它们转为独立行动并归档目标？取消可先调整归属。'))return;
  if(r.type==='task'&&r.goal&&get(r.goal)?.done&&!r.done){displayDraft('请选择进行中的目标或独立行动',true,true);return}
  committing=true;freezeEditor(true);
  try{
    clearTimeout(draftTick);
    if(typing||hydrated)await flushDraft(true);
    await writeChain;
    if(!await conflictCopy(r))return;
    const success=await persistChange(n=>applyRecord(n,r,false),{draftKey:editKey,title:'编辑前'});
    if(!success)return;
    close();render();announced('已保存到本机');
    if(toAction)edit(record('task','',r.area,{date:day(),links:[r.id]}))
  }catch{displayDraft('无法保存，请导出草稿后重试',true,true)}
  finally{freezeEditor(false);committing=false}
}
async function capture(){
  if(busy||committing)return;
  if(!draft.trim())return $('draft').focus();
  const r=quickData();r.title=draft.trim().split(/\n/)[0].slice(0,55);
  committing=true;
  $('draft').disabled=true;$('draftArea').disabled=true;
  try{
    await flushDraft(false);
    await refreshFromDisk({renderPage:false});
    if(!area(r.area))r.area='';
    if(await persistChange(n=>applyRecord(n,r,false),{draftKey:quickKey})){
      draft='';quickKey=uid();quickId=uid();render();announced('已收进笔记库')
    }else displayDraft('未提交，原文仍保留',true,false)
  }finally{committing=false;if($('draft')){$('draft').disabled=false;$('draftArea').disabled=false}}
}
async function leaveEditor(){
  if(committing||busy)return false;
  if(editing&&typing){
    if(!await flushDraft(true))return false;
    toast('已保留草稿')
  }else if(!editing&&typing&&!confirm('放弃本次未保存的修改？'))return false;
  close();
  if(stale)await refreshFromDisk();render();
  return true;
}
async function editorAct(a,x){
  if(a==='draft-list')return draftsView();
  if(a==='draft-open'){
    let d=localDrafts.find(o=>o.key===x);
    if(!d)return;
    if(d.key===quickKey){draft='';quickKey=uid();quickId=uid();if($('draft'))$('draft').value=''}
    close();edit(d.rec,false,d);return
  }
  if(a==='draft-remove'||a==='edit-drop'){
    if(!confirm('丢弃这份未提交的草稿？已保存的笔记不会改变。'))return;
    const id=a==='draft-remove'?x:editKey;
    clearTimeout(draftTick);await writeChain;try{await Vault.drop(id,draftRevision(id))}catch{showSaveError('草稿有更新，已保留。请重新打开草稿箱。');return}
    if(id===quickKey){draft='';quickKey=uid();quickId=uid()}
    localDrafts=localDrafts.filter(t=>t.key!==id);close();render();return
  }
  if(a==='draft-file'||a==='edit-export'){
    const rec=a==='draft-file'?localDrafts.find(t=>t.key===x)?.rec:editorData();
    if(rec)downloadText('日知草稿-'+day()+'.txt',rec.title+'\n\n'+rec.body+'\n\n'+JSON.stringify(rec,null,2));return
  }
  if(a==='unlink'){links=links.filter(t=>t!==x);linked();changed();return}
  if(a==='preview'){
    const view=$('readView'),show=view.hidden;view.hidden=!show;$('body').hidden=show;
    view.innerHTML=markdown($('body').value);
    dlg.querySelector('[data-act="preview"]').textContent=show?'编辑':'预览';
    for(const el of dlg.querySelectorAll('[data-act^="fmt:"]'))el.hidden=show;
    if(!show)$('body').focus();return
  }
  if(a==='fmt'){
    const t=$('body'),i=t.selectionStart,j=t.selectionEnd,both=x==='b',prefix={h:'## ',b:'**',l:'- ',q:'> '}[x],start=both?i:t.value.lastIndexOf('\n',i-1)+1;
    t.setRangeText(prefix+t.value.slice(start,j)+(both?'**':''),start,j,'end');
    t.focus();t.setSelectionRange(i+prefix.length,j+prefix.length);changed();return
  }
}
document.addEventListener('input',e=>{
  if(e.target.id==='draft'){draft=e.target.value;changed(false)}
  if(e.target.id==='q')Know.results();
  if(editing&&dlg.contains(e.target))changed();
  else if(dlg.contains(e.target)&&e.target.closest('.mx-form'))typing=true
});
document.addEventListener('change',e=>{
  const v=e.target.value;
  switch(e.target.id){
    case 'scope':filter=v;render();break;
    case 'draftArea':draftArea=v;changed(false);break;
    case 'choose':if(v){links.push(v);linked();changed()}break;
    case 'parent':if(get(v))$('ar').value=get(v).area;linked();changed();break;
  }
});
function pauseWriting(){
  if(committing)return;
  if(editing&&typing)flushDraft(true);
  else if(draft.trim())flushDraft(false)
}
window.addEventListener('pagehide',pauseWriting);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pauseWriting();
  else if(db&&!dlg.open)refreshFromDisk().catch(()=>showWarn('无法读取，请导出当前资料。'));
});
