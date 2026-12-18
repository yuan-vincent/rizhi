'use strict';
const $=s=>document.getElementById(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''), key='rizhi.life.v1', colors=['#789e8c','#c49960','#7896b7','#bc897f','#9b8cb5','#81a9ad'];
const paths={today:'M3 10 12 3 21 10V20H15V14H9V20H3Z',plan:'M4 21V3M5 4Q9 1 13 4T21 4V14Q17 17 13 14T5 14',habit:'M20 11A9 9 0 1 1 14 3M8 11l4 4L21 4',notes:'M5 3H19V21H5Q3 21 3 19V5Q3 3 5 3ZM7 3V21M10 8H16M10 12H15',graph:'M15 6A3 3 0 1 1 9 6A3 3 0 1 1 15 6M8 18A3 3 0 1 1 2 18A3 3 0 1 1 8 18M22 18A3 3 0 1 1 16 18A3 3 0 1 1 22 18M10 9 6 15M14 9 18 15M8 18H16',review:'M3 11A9 9 0 1 1 5 18M3 4V11H9M12 7V12L15 14',settings:'M3 6H8M12 6H21M3 17H14M18 17H21M12 6A2 2 0 1 1 8 6A2 2 0 1 1 12 6M18 17A2 2 0 1 1 14 17A2 2 0 1 1 18 17',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15 21 21',plus:'M12 4V20M4 12H20',x:'M5 5 19 19M19 5 5 19',ok:'M4 12 9 17 20 6',right:'M9 5 16 12 9 19',left:'M15 5 8 12 15 19',up:'M5 15 12 8 19 15',down:'M5 9 12 16 19 9',menu:'M3 6H21M3 12H21M3 18H21',write:'M4 16 17 3 21 7 8 20 3 21ZM14 6 18 10',trash:'M3 6H21M9 6V3H15V6M5 6 6 21H18L19 6M10 10V17M14 10V17',arrow:'M4 12H20M14 6 20 12 14 18',calendar:'M3 5H21V21H3ZM3 10H21M8 3V7M16 3V7',link:'M10 14 14 10M8 11 5 14A4 4 0 0 0 11 20L14 17M16 13 19 10A4 4 0 0 0 13 4L10 7',star:'M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z'};
const ic=k=>' <svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>',btn=(a,label,cls='',title='')=>`<button type="button" data-act="${esc(a)}" class="${cls}" ${title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':''}>${label}</button>`,icon=(a,k,title)=>btn(a,ic(k),'icon',title);
const day=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),at=s=>new Date(s+'T12:00:00'),shift=(s,n)=>{let d=at(s);d.setDate(d.getDate()+n);return day(d)},md=s=>s?Number(s.slice(5,7))+'月'+Number(s.slice(8))+'日':'',weekDay=s=>'日一二三四五六'[at(s).getDay()];
let now=day(),page='today',offset=0,filter='',tag='',focusId='',planTab='目标',timer,editing=null,links=[],draft='',draftArea='',typing=false;
const modules={today:'今天',plan:'目标与计划',habit:'习惯打卡',notes:'笔记库',graph:'知识网络',review:'每周复盘'},types={task:'行动',goal:'目标',habit:'习惯',note:'笔记',review:'复盘'};
function record(type,title,area='',extra={}){return {id:uid(),type,title,area,body:'',tags:[],links:[],days:[],created:now,updated:now,date:'',done:'',goal:'',pin:false,...extra}}
function seed(){
  const areas=['工作与项目','学习与阅读','健康与生活','灵感与创作'].map((name,i)=>({name,id:'a'+i,c:i}));
  const items=[];
  const add=(...args)=>{const r=record(...args);items.push(r);return r.id};
  const guide=add('note','欢迎使用日知','a1',{body:'在「今天」写下一个想法。打开笔记后，点「＋ 行动」就能给它安排日期。\n\n在「知识网络」里可以看到相互关联的笔记、目标和行动。\n\n手机和电脑各自保存记录。开始记录前，可在「管理与备份」恢复原有备份。',tags:['入门'],pin:true});
  const goal=add('goal','读完一本想读的书','a1',{date:shift(now,29),body:'读完后，用自己的话写下三个收获。',links:[guide]});
  add('task','选一本书，读完第一章','a1',{date:now,goal});
  add('task','把今天的一个想法写进笔记','a3',{date:now,links:[guide]});
  add('task','整理读书笔记','a1',{date:shift(now,6),goal});
  add('note','如何让阅读变成行动？','a1',{body:'挑一个有启发的观点，设计一次小实验，周末再来看看结果。',tags:['阅读'],links:[goal]});
  add('habit','读书','a1');add('habit','户外散步','a2');
  items.forEach(t=>t.demo=true);
  return {version:1,custom:[],name:'朋友',areas,items,order:Object.keys(modules).slice(1),hidden:[],example:true};
}
const showWarn=t=>$('warn').innerHTML=t?'<div class="warn">'+esc(t)+'</div>':'';
let db,locked=false;
function valid(d){
const id=s=>typeof s==='string'&&!Object.hasOwn(Object.prototype,s)&&/^[a-zA-Z0-9_-]{1,80}$/.test(s),date=s=>typeof s==='string'&&(!s||/^\d{4}-\d\d-\d\d$/.test(s)&&day(at(s))===s);
return d?.version===1&&typeof d.name==='string'&&Array.isArray(d.custom??[])&&(d.custom??[]).every(m=>id(m.id)&&m.id.startsWith('m_')&&typeof m.name==='string'&&typeof m.template==='string')&&Array.isArray(d.areas)&&d.areas.every(a=>id(a.id)&&typeof a.name==='string'&&Number.isInteger(a.c)&&colors[a.c])&&Array.isArray(d.order)&&d.order.slice().sort().join()==Object.keys(modules).slice(1).sort().join()&&d.order.every(m=>typeof m==='string'&&Object.hasOwn(modules,m))&&Array.isArray(d.hidden)&&d.hidden.every(m=>d.order.includes(m))&&Array.isArray(d.items)&&d.items.every(r=>id(r.id)&&typeof r.type==='string'&&Object.hasOwn(types,r.type)&&['area','body','title','goal'].every(k=>typeof r[k]==='string')&&(!r.area||id(r.area))&&(!r.goal||id(r.goal))&&['created','updated','date','done'].every(k=>date(r[k]))&&(!r.module||id(r.module))&&Array.isArray(r.tags)&&r.tags.every(t=>typeof t==='string')&&Array.isArray(r.links)&&r.links.every(id)&&Array.isArray(r.days)&&r.days.every(date))&&new Set([...d.items,...d.areas,...(d.custom??[])].map(r=>r.id)).size===d.items.length+d.areas.length+(d.custom??[]).length
}
let raw=null;
function save(){try{if(locked||localStorage.getItem(key)!==raw)throw Error('changed');let next=JSON.stringify(db);localStorage.setItem(key,next);raw=next;showWarn('');return true}catch(e){showWarn('保存失败，可能存在其他窗口的修改或存储空间不足。请立刻在「管理与备份」导出当前数据，核对后再刷新。');return false}}
try{raw=localStorage.getItem(key);if(raw){db=JSON.parse(raw);if(!valid(db))throw Error();db.custom??=[]}else{db=seed();save()}}catch{locked=true;db=seed();showWarn('无法读取本机记录，已暂停写入。请先检查浏览器存储权限或备份。')}
const custom=id=>db.custom.find(m=>m.id===id);
const list=(t='')=>db.items.filter(r=>!r.deleted&&(!t||r.type===t)),get=id=>db.items.find(r=>r.id===id&&!r.deleted),area=id=>db.areas.find(a=>a.id===id),on=m=>!db.hidden.includes(m),notes=()=>list().filter(r=>['note','review'].includes(r.type)).sort((a,b)=>+!!b.pin-+!!a.pin||b.updated.localeCompare(a.updated)),dot=a=>`<span class="dot" style="--c:${colors[a.c]}"></span>`,badge=id=>area(id)?`<span class="areaTag">${dot(area(id))}<span class="ell">${esc(area(id).name)}</span></span>`:'',opt=(k,title,v)=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(title)}</option>`,areaOpts=(v='',text='未分类')=>opt('',text,v)+db.areas.map(a=>opt(a.id,a.name,v)).join(''),empty=t=>`<div class="empty">${esc(t)}</div>`,head=(t,right='',k='')=>`<div class="between boxhead"><h2>${k?ic(k):''}${t}</h2>${right}</div>`,mt=(t,right='')=>`<div class="between wrap"><h1>${esc(t)}</h1><div class="row wrap">${right}</div></div>`;
const toast=t=>{clearTimeout(timer);$('toast').textContent=t;timer=setTimeout(()=>$('toast').textContent='',2500)};

const scene=`<svg viewBox="0 0 650 180" preserveAspectRatio="none" aria-hidden="true"><defs>
<linearGradient id="mist"><stop stop-color="#eff3e9" stop-opacity="0"/><stop offset=".42" stop-color="#fff"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="fade"><path fill="url(#mist)" d="M0 0H650V180H0Z"/></mask>
<linearGradient id="slope" x2="0" y2="1"><stop stop-color="#8fae99"/><stop offset="1" stop-color="#628674"/></linearGradient></defs>
<g mask="url(#fade)"><circle cx="435" cy="66" r="32" fill="#e9bd86"/>
<path fill="#dadfcd" d="M0 93Q60 78 97 99L142 87 174 90 254 64Q270 54 295 67L337 87 365 81 390 94 433 91 496 70 531 73 601 44 650 53V180H0Z"/>
<path fill="#bacdbd" d="M0 145L120 102Q145 90 167 100L225 110 280 92Q303 82 324 92L380 114 438 117 530 92 550 94 606 77 650 66V180H0Z"/>
<path fill="#f0f0df" d="M0 127Q294 110 650 121V180H0Z"/><path fill="#98b5a4" d="M0 89C79 74 130 129 207 114S308 96 422 129L0 153Z"/>
<path fill="url(#slope)" d="M650 74Q599 81 563 98C526 113 470 110 426 134S264 163 230 180H650Z"/>
<path fill="#7e9e8a" d="M0 113Q61 114 139 138T356 169L396 180H0Z"/>
<path fill="#527967" d="M650 117Q597 119 550 147T386 180H650Z"/>
<g fill="none" stroke="#577762" stroke-width="1.5" stroke-linecap="round"><path d="M320 44q7-2 11 4 3-7 12-9M358 30q6 0 9 4 3-6 9-7M349 56q5 0 8 3 2-5 8-6"/></g>
<path d="M180 140H315M326 136H385M302 145H335" stroke="white" opacity=".8"/></g></svg>`;
let installPrompt=null;
let cacheState='正在准备离线资源…';
const installed=()=>matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const android=/Android/i.test(navigator.userAgent);
function installGuide(){
  const apple='<div class="install-tip"><b>iPhone / iPad</b><br>在 Safari 中打开，轻点「共享」→「添加到主屏幕」。如果有「作为网页 App 打开」，请打开，再轻点「添加」。</div>';
  const chrome='<div class="install-tip"><b>安卓手机</b><br>在 Chrome 中打开，点右上角 ⋮，选择「安装应用」或「添加到主屏幕」，确认安装。</div>';
  popup('把日知装到主屏幕','<div class="row"><img class="app-icon" src="./icons/apple-touch-icon.png" width="50" height="50" alt=""><div><h3>日知</h3><small data-cache>'+cacheState+'</small></div></div>'+
    (installPrompt?btn('prompt','立即安装','primary'):'')+(ios?apple:android?chrome:apple+chrome)+
    '<p class="sub">请先从主屏幕图标联网打开一次。记录保存在当前设备。安装后再导入备份，可以避免浏览器和主屏幕应用的数据分开。</p>');
}
function setCacheState(text){
  cacheState=text;
  document.querySelectorAll('[data-cache]').forEach(t=>t.textContent=text);
}
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();installPrompt=event;
  if($('dlgTitle')?.textContent==='把日知装到主屏幕')installGuide();
});
window.addEventListener('appinstalled',()=>{installPrompt=null;if($('dlgTitle')?.textContent==='把日知装到主屏幕')close();nav();toast('安装成功，请从主屏幕打开')});
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(()=>{
    return navigator.serviceWorker.ready;
  }).then(()=>setCacheState('离线资源已就绪')).catch(()=>setCacheState('离线资源未就绪，请联网重新打开'));
  setTimeout(()=>{if(cacheState.includes('正在'))setCacheState('离线资源尚未就绪，请检查网络')},20000);
}else setCacheState('当前环境仅支持联网使用');
function nav(){
  const tab=(m,name)=>btn('go:'+m,ic(m)+name,'dock-item '+(page===m?'active':''));
  $('dock').innerHTML=tab('today','今天')+(on('plan')?tab('plan','计划'):tab('settings','管理'))+
    btn('new:note',ic('plus'),'primary create','新建笔记')+
    (on('notes')?tab('notes','笔记'):btn('search',ic('search')+'搜索','dock-item'))+btn('menu',ic('menu')+'更多','dock-item');

let side=(k,t,i)=>btn('go:'+k,i+'<span class="ell">'+esc(t)+'</span>','side '+(page===k?'sel':''));
$('side').innerHTML=`<div class="brand"><svg width="36" height="36" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#286452"/><circle cx="20" cy="16" r="7" fill="#f6daad"/><path d="M6 20Q15 15 24 21T35 20M7 25Q15 20 24 26T34 25M10 29Q15 26 24 30" stroke="#e2f0e3" stroke-width="1.6" fill="none"/></svg><div><b>日知</b><small>个人工作台</small></div></div>`+btn('search',ic('search')+'搜索全部<kbd>Ctrl K</kbd>','side find')+['today',...db.order.filter(on)].map(k=>side(k,modules[k],ic(k))).join('')+db.custom.map(m=>side(m.id,m.name,ic('write'))).join('')+btn('module',ic('plus')+'添加模块','side muted')+'<div class="between cap">我的领域'+icon('addArea','plus','新建领域')+'</div>'+db.areas.map(a=>side(a.id,a.name,dot(a))).join('')+'<div class="bottom">'+side('settings','管理与备份',ic('settings'))+'<div class="row user"><span class="avatar">'+esc(Array.from(db.name).at(-1))+'</span><div class="grow ell">'+esc(db.name)+'<br><small>个人空间</small></div>'+icon('go:settings','settings','设置')+'</div></div>';
$('top').innerHTML=`<div class="row grow">${btn('menu',ic('menu'),'mobile icon','打开菜单')}<span class="crumb desk">个人空间　 / </span><span class="ell">${esc(custom(page)?.name||modules[page]||area(page)?.name||'管理与备份')}</span></div><div class="row">${!installed()?btn('install','安装日知','installgo'):''}${btn('search',ic('search'),'mobile icon','搜索')}<small class="desk">${$('warn').textContent?'保存异常':'仅存本机'} </small>${btn('new:note',ic('plus')+'新建笔记','primary')}</div>`
}
function taskRow(r,short=false){
return `<div class="item">${btn('tick:'+r.id,r.done?ic('ok'):'','check '+(r.done?'checked':''),r.done?'取消完成':'标为完成')}${btn('edit:'+r.id,'<span class="'+(r.done?'strike':'')+'">'+esc(r.title)+'</span>'+(!short||r.date&&r.date<now&&!r.done?'<div class="sub ell">'+(r.date&&r.date<now&&!r.done?'<span class="red">已过期 · '+md(r.date)+'</span>':esc(r.date||'待安排'))+(get(r.goal)?' · '+esc(get(r.goal).title):'')+'</div>':''),'text')}${badge(r.area)}</div>`
}
const stepTasks=g=>list('task').filter(r=>r.goal===g.id),byDate=(a,b)=>!!a.done-!!b.done||(a.date||'9999').localeCompare(b.date||'9999');
function goalRow(r,full=false){
let a=stepTasks(r).sort(byDate),n=a.filter(t=>t.done).length;
return `<div class="goal"><div class="between">${btn('edit:'+r.id,'<span class="ell">'+esc(r.title)+'</span>','txt plain grow')}<small>${r.done?'已归档':a.length?n+' / '+a.length:'待拆解'}</small></div><div class="track"><i style="width:${a.length?100*n/a.length:0}%"></i></div>${full?'<div class="between wrap">'+badge(r.area)+'<small>'+esc(r.date||'未定期限')+'</small>'+btn('sub:'+r.id,ic('plus')+'拆行动','tiny accent')+'</div><div class="sub paper">'+esc(r.body)+'</div>'+a.map(t=>taskRow(t)).join(''):''}</div>`
}
function weekDates(rolling=false){let start=shift(now,rolling?-6:-(at(now).getDay()+6)%7+7*offset);return Array.from({length:7},(_,i)=>shift(start,i))}
function tracker(rolling=false,items=list('habit')){
let w=weekDates(rolling);
return items.length?'<div class="week"><small style="text-align:left">'+(rolling?'近 7 天':'习惯')+'</small>'+w.map(d=>'<small class="'+(d===now?'accent':'')+'">'+(d===now?'今':weekDay(d))+(rolling?'':'<br>'+Number(d.slice(8)))+'</small>').join('')+items.map(h=>btn('edit:'+h.id,esc(h.title),'txt ell',h.title)+w.map(d=>`<button aria-pressed="${h.days.includes(d)}" aria-label="${esc(h.title)+' '+d}" title="${d}" ${d>now?'disabled':''} class="mark ${d===now?'now':''} ${h.days.includes(d)?'done':''}" data-act="mark:${h.id}:${d}"><span>${h.days.includes(d)?ic('ok'):''}</span></button>`).join('')).join('')+'</div>':empty('添加一件想坚持的小事')
}
const compact=r=>`<div class="item">${btn('edit:'+r.id,'<span class="ell">'+esc(r.title)+'</span><div class="sub ell">'+esc(types[r.type]+' · '+md(r.updated)+(r.tags.length?'　#'+r.tags.join(' #'):''))+'</div>','text')}${badge(r.area)}</div>`;
function home(){
let tasks=list('task').filter(r=>r.date&&r.date<=now&&!r.done||r.done===now).sort(byDate),goals=list('goal').filter(g=>!g.done),hour=new Date().getHours(),greet=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好',d=at(now);
let blocks={plan:`<section class="box">${head('今日行动 <small>'+tasks.filter(r=>r.done).length+' / '+tasks.length+'</small>',btn('new:task',ic('plus')+'添加'),'habit')}${tasks.map(t=>taskRow(t,true)).join('')||empty('今天还没有安排，挑一件最重要的事吧。')}</section>`,
notes:`<section class="box quick">${head('随手记',btn('expand','展开 '+ic('right')),'write')}<textarea id="draft" class="entry" aria-label="随手记" placeholder="刚刚有什么想法？记下来…">${esc(draft)}</textarea><div class="between"><select id="draftArea" aria-label="随手记领域" class="miniSel">${areaOpts(draftArea,'选择领域')}</select><div class="row"><small class="desk">Ctrl + Enter</small>${btn('capture','保存','primary tiny')}</div></div></section>`,
habit:`<section class="box">${head('习惯打卡',btn('go:habit','全部 '+ic('right')))}${tracker(true)}</section>`,
review:`<section class="box review">${head('本周回望',ic('review'))}<p>这周，哪件事值得我以后继续做？</p>${btn('weekly','写周复盘 '+ic('arrow'),'plain accent')}</section>`,
graph:`<section class="box connections">${head('知识网络',btn('go:graph','探索 '+ic('right')))}${notes().slice(0,2).map(r=>btn('focus:'+r.id,'<span class="ell grow">'+esc(r.title)+'</span><small>'+neighbors(r).length+' 条关联</small>','full txt')).join('')||empty('为两条记录建立第一条关联')}</section>`};
return `<section class="hero">${scene}<small>${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日　星期${weekDay(now)}</small><h1>${greet}${db.name==='朋友'?'':'，'+esc(db.name)}。</h1><p>今天，想把时间留给什么？</p></section><div class="grid homegrid"><div class="col">${db.order.filter(k=>on(k)&&['plan','notes'].includes(k)).map(k=>blocks[k]).join('')}${on('notes')?'<section class="box recent">'+head('最近笔记',btn('go:notes','全部 '+ic('right')))+([...notes()].sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,4).map(compact).join('')||empty('灵感从第一条笔记开始'))+'</section>':''}${!on('notes')&&!on('plan')?btn('go:settings','配置首页模块','outline'):''}</div><div class="col">${db.order.filter(k=>on(k)&&['habit','plan','review','graph'].includes(k)).map(k=>k==='plan'?'<section class="box progressList">'+head('进行中的目标',btn('go:plan','查看 '+ic('right')))+(goals.slice(0,4).map(g=>goalRow(g)).join('')||btn('new:goal','添加目标','accent'))+'</section>':blocks[k]).join('')}</div></div>${db.example?'<div style="margin-top:24px" class="sub">已放入可编辑的起步示例。'+btn('clearDemo','清除未修改的示例','tiny accent')+'</div>':''}`}
const addBtn=(k,t='新建')=>btn('new:'+k,ic('plus')+t+types[k],'primary'),scope=()=>'<select class="miniSel" id="scope" aria-label="筛选领域">'+areaOpts(filter,'全部领域')+'</select>',fits=r=>!filter||r.area===filter;
function plans(){
let tasks=list('task').filter(fits).sort(byDate),gs=list('goal').filter(fits),all=planTab==='目标'?gs.filter(g=>!g.done):planTab==='待办'?tasks.filter(t=>!t.done):[...tasks,...gs].filter(t=>t.done);
return mt(modules.plan,addBtn('goal')+addBtn('task'))+'<div class="between wrap"><div class="tabs">'+['目标','待办','已完成'].map(t=>btn('tab:'+t,t,'tab '+(t===planTab?'sel':''))).join('')+'</div>'+scope()+'</div>'+(all.length?all.map(r=>'<div class="box">'+(r.type==='goal'?goalRow(r,true):taskRow(r))+'</div>').join(''):empty('暂无符合条件的记录'))}
function library(){
let a=notes().filter(fits),tags=[...new Set(a.flatMap(r=>r.tags))];if(!tags.includes(tag))tag='';
return mt('笔记库',scope()+addBtn('note'))+'<div class="tabs">'+['',...tags].map((t,i)=>btn('tag:'+i,t?'#'+esc(t):'全部','tab '+(tag===t?'sel':''))).join('')+'</div><div class="notes">'+(a.filter(r=>!tag||r.tags.includes(tag)).map(r=>btn('edit:'+r.id,`<div class="between">${badge(r.area)||'<small>未分类</small>'}<small>${r.pin?'置顶 · ':''}${md(r.updated)}</small></div><h3>${esc(r.title)}</h3><div class="clip">${esc(r.body)}</div><div class="foot between"><span class="sub ell">${esc(r.tags.map(t=>'#'+t).join(' '))}</span><small>${ic('link')} ${neighbors(r).length}</small></div>`,'box note')).join('')||empty('还没有笔记'))+'</div>'}
const weekHeader=()=>`<div class="row">${icon('week:-1','left','上一周')}<span>${md(weekDates()[0])} — ${md(weekDates()[6])}</span>${offset<0?icon('week:1','right','下一周'):''}${offset<0?btn('week:0','本周','tiny'):''}</div>`;
const weekInfo=()=>{let w=weekDates(),tasks=list('task').filter(r=>w.includes(r.done)),n=list('note').filter(r=>w.includes(r.created)),hits=list('habit').reduce((s,h)=>s+h.days.filter(d=>w.includes(d)).length,0);return {w,tasks,n,hits}};
function review(){
let {w,tasks,n,hits}=weekInfo();
return mt('每周复盘',btn('weekly',ic('write')+'写这周的复盘','primary'))+weekHeader()+'<div class="cards">'+[[tasks.length,'完成行动'],[hits,'累计打卡'],[n.length,'新增笔记']].map(([v,t])=>'<div class="box"><div class="stat">'+v+'</div><small>'+t+'</small></div>').join('')+'</div><section class="box">'+head('本周足迹')+([...tasks,...n].map(compact).join('')||empty('暂无完成行动或新增笔记'))+'</section><section class="box">'+head('复盘档案')+(list('review').sort((a,b)=>b.date.localeCompare(a.date)).map(compact).join('')||empty('写下你想保留的经验'))+'</section>'}
function areaView(){
let a=area(page),all=list().filter(r=>r.area===page);return mt(a.name,btn('rename:'+page,'重命名','outline')+btn('removeArea:'+page,'移除领域','muted'))+'<div class="row wrap">'+['note','goal','task','habit'].map(t=>btn('new:'+t,ic('plus')+types[t],'outline')).join('')+'</div>'+(['goal','task','habit','note','review'].map(t=>{let rows=all.filter(r=>r.type===t);return rows.length?'<section class="box">'+head(types[t]+' <small>'+rows.length+'</small>')+(t==='habit'?tracker(true,rows):rows.map(r=>t==='goal'?goalRow(r):t==='task'?taskRow(r):compact(r)).join(''))+'</section>':''}).join('')||empty('在这里收集同一领域的目标、行动和笔记。'))}
function neighbors(r){let ids=new Set([...r.links,r.goal]);return list().filter(t=>t.id!==r.id&&(ids.has(t.id)||t.links.includes(r.id)||t.goal===r.id))}
function graph(){
let a=[...notes(),...list().filter(r=>!['note','review'].includes(r.type))],r=get(focusId)||a[0];if(!r)return mt('知识网络')+empty('新建笔记后，在编辑器里添加关联。');
focusId=r.id;let rel=neighbors(r),shown=rel.slice(0,10),w=window.innerWidth<660?340:720,hh=Math.max(280,Math.ceil(shown.length/2)*80+40),bw=w<400?100:190;
function node(t,x,y,center=false){let label=Array.from(t.title),len=w<400?6:12;return `<g class="node" data-act="${center?'edit':'focus'}:${t.id}" transform="translate(${x},${y})" tabindex="0" role="button" aria-label="${esc(t.title)}"><title>${esc(t.title)}</title><rect x="${-bw/2}" y="-26" width="${bw}" height="52" rx="13" fill="${center?'#286452':'#fff'}" stroke="${center?'#286452':'#d4e1d7'}"/><text fill="${center?'#d7e8df':'#708477'}" font-size="11" y="-6">${types[t.type]}</text><text y="13" font-size="13" fill="${center?'white':'#273d32'}">${esc(label.slice(0,len).join(''))}${label.length>len?'…':''}</text></g>`}
let lines='',nodes='';shown.forEach((t,i)=>{let x=i%2?w-bw/2-2:bw/2+2,y=(Math.floor(i/2)+1)*hh/((i%2?Math.floor(shown.length/2):Math.ceil(shown.length/2))+1);lines+=`<path d="M${w/2} ${hh/2} L${x} ${y}" stroke="#a7beaf" stroke-width="1.6"/>`;nodes+=node(t,x,y)});
let related=a.filter(t=>t!==r&&!rel.includes(t)&&t.tags.some(k=>r.tags.includes(k)));
return mt('知识网络',btn('edit:'+r.id,ic('link')+'编辑关联','outline'))+'<select id="center" aria-label="选择中心记录">'+a.map(t=>opt(t.id,types[t.type]+' · '+t.title,r.id)).join('')+'</select>'+`<section class="box"><div class="between"><h2 class="ell">${esc(r.title)}</h2><small>${rel.length} 条关联</small></div><svg width="100%" viewBox="0 0 ${w} ${hh}" style="display:block;max-height:520px" text-anchor="middle">${lines+nodes+node(r,w/2,hh/2,true)}</svg><div class="sub">点击中心编辑，点击周围节点继续探索。${rel.length>10?'图中仅展示前 10 条。':''}</div></section><section class="box">${head('双向关联')}${rel.map(t=>btn('focus:'+t.id,types[t.type]+' · '+esc(t.title),'txt full')).join('')||empty('还没有关联，编辑中心记录即可添加。')}</section>`+(related.length?'<section class="box">'+head('相同标签下的线索')+related.map(compact).join('')+'</section>':'')
}

function moduleView(){
let m=custom(page),rows=notes().filter(r=>r.module===m.id);
return mt(m.name,btn('module:'+m.id,'编辑模板','outline')+btn('modNew',ic('plus')+'写一条','primary'))+'<section class="box">'+head('全部记录 <small>'+rows.length+'</small>')+(rows.map(compact).join('')||empty('点「写一条」，按你的模板开始记录。'))+'</section>'
}
function moduleForm(id){
let m=custom(id);typing=false;
popup(m?'编辑模块':'添加模块','<label class="field">名称<input id="modName" maxlength="25" value="'+esc(m?.name)+'" placeholder="例如，决策日志"></label><div class="row wrap">常用模板 '+['决策日志','读书卡','灵感簿'].map((t,i)=>btn('prefill:'+i,t,'chip')).join('')+'</div><label class="field">每条新笔记的初始正文<textarea rows="8" id="modText" placeholder="写下每次都要回答的问题…">'+esc(m?.template)+'</textarea></label><div class="between"><small>笔记也会自动汇入笔记库。</small>'+btn('modSave:'+(m?.id||''),'保存模块','primary')+'</div>','modName')
}
function settings(){
let bin=db.items.filter(r=>r.deleted);
return mt('管理与备份')+
'<section class="box">'+head('日知 · 手机应用',installed()?'<small>已独立打开</small>':btn('install','安装日知','outline'))+'<span class="sub" data-cache>'+cacheState+'</span><p class="sub">仅在本机保存，设备间不自动同步。恢复备份会覆盖本机上的全部记录。</p></section>'+
'<section class="box">'+head('个人空间',btn('user','修改称呼','outline'))+'<div class="row"><span class="avatar">'+esc(Array.from(db.name).at(-1))+'</span>'+esc(db.name)+'</div>'+(db.example?'<div class="between wrap sep" style="margin-top:15px;padding-top:14px"><small>起步示例可编辑，修改过的记录会保留。</small>'+btn('clearDemo','清除未修改的示例','outline red')+'</div>':'')+'</section>'+
'<section class="box">'+head('模块顺序与显示')+'<p class="sub">控制侧栏和首页各列的顺序。隐藏模块保留原有资料，仍可通过搜索或领域访问。</p>'+db.order.map((m,i)=>'<div class="item">'+ic(m)+'<span class="grow">'+modules[m]+'</span>'+(i?icon('up:'+m,'up','上移 '+modules[m]):'')+(i<db.order.length-1?icon('down:'+m,'down','下移 '+modules[m]):'')+btn('toggle:'+m,on(m)?'已显示':'已隐藏',on(m)?'pill':'outline tiny')+'</div>').join('')+'</section>'+
'<section class="box">'+head('自定义模块',btn('module',ic('plus')+'添加模块'))+'<p class="sub">用固定模板创建一组笔记，例如决策日志、读书卡或旅行手账。移除模块后，记录仍在笔记库中。</p>'+db.custom.map(m=>'<div class="item"><span class="grow ell">'+esc(m.name)+'</span>'+btn('module:'+m.id,'编辑模板','tiny')+icon('dropMod:'+m.id,'trash','移除模块')+'</div>').join('')+'</section>'+
'<section class="box">'+head('自定义领域',btn('addArea',ic('plus')+'新建领域'))+db.areas.map(a=>'<div class="item">'+dot(a)+'<span class="grow ell">'+esc(a.name)+'</span>'+btn('rename:'+a.id,'重命名','tiny')+icon('removeArea:'+a.id,'trash','移除领域')+'</div>').join('')+'</section>'+
'<section class="box">'+head('数据与备份')+'<p class="muted">共 '+list().length+' 条记录。保存在当前浏览器的本机存储里，未加密、无云同步。更换设备、浏览器或清理网站数据前，请导出备份。备份包含回收站，不含未提交的草稿。</p><div class="row wrap" style="margin-top:15px">'+btn('backup','导出 JSON 备份','primary')+btn('restore','从备份恢复','outline')+'</div></section>'+
'<section class="box">'+head('回收站 <small>'+bin.length+'</small>')+(bin.map(r=>'<div class="item"><span class="grow ell">'+esc(r.title)+'</span>'+btn('undo:'+r.id,'还原','tiny accent')+btn('purge:'+r.id,'永久删除','tiny red')+'</div>').join('')||empty('回收站为空'))+'</section>'
}
function render(){
nav();let content=page==='today'?home():page==='plan'?plans():page==='notes'?library():page==='habit'?mt('习惯打卡',addBtn('habit'))+weekHeader()+'<section class="box">'+tracker()+'</section><small>点击圆点打卡或撤销，点击名称编辑。可以切换周次补记。</small>':page==='review'?review():page==='graph'?graph():page==='settings'?settings():custom(page)?moduleView():areaView();
$('page').innerHTML='<div class="col">'+content+'</div>';document.title=(custom(page)?.name||modules[page]||area(page)?.name||'管理与备份')+' · 日知'
}
function go(p){page=p;filter=tag='';offset=0;planTab='目标';document.body.classList.remove('open');render();window.scrollTo(0,0)}
const dlg=$('modal');
function popup(title,html,focus){
document.body.classList.remove('open');dlg.innerHTML='<div class="pane col"><div class="between"><h2 id="dlgTitle">'+esc(title)+'</h2>'+icon('close','x','关闭')+'</div>'+html+'</div>';if(!dlg.open)dlg.showModal();dlg.scrollTop=0;if(focus)$(focus)?.focus()
}
function close(){dlg.close();dlg.innerHTML='';editing=null;typing=false}
function maybeClose(){if(!typing||confirm('放弃本次未保存的修改？'))close()}
function linked(){
let eligible=list().filter(t=>t.id!==editing.id&&!links.includes(t.id)),incoming=list().filter(t=>t.links.includes(editing.id)||t.goal===editing.id);
$('relations').innerHTML='<div class="row wrap">'+links.map(id=>get(id)?btn('unlink:'+id,'<span class="ell">'+esc(get(id).title)+'</span> ×','chip','移除关联 '+get(id).title):'').join('')+'</div><select class="full" id="choose" aria-label="添加关联">'+opt('','＋ 关联笔记、目标或行动','')+eligible.map(t=>opt(t.id,types[t.type]+' · '+t.title,'')).join('')+'</select>'+(incoming.length?'<small>另有 '+incoming.length+' 条记录指向这里</small><div class="row wrap">'+incoming.map(t=>btn('follow:'+t.id,'<span class="ell">'+esc(t.title)+'</span>','tiny outline')).join('')+'</div>':'')
}
function edit(r,fromQuick=false){
editing={...r};typing=false;links=[...r.links];let old=get(r.id),k=r.type,long=['note','review'].includes(k),goals=list('goal').filter(t=>!t.done||t.id===r.goal);
popup((old?'编辑':'新建')+types[k],
`<input class="title" id="title" placeholder="${long?'标题（可从首行自动提取）':types[k]+'名称'}" aria-label="标题" maxlength="200" value="${esc(r.title)}"><div class="row pair"><label class="field">所属领域<select id="ar">${areaOpts(r.area)}</select></label>${['goal','task'].includes(k)?'<label class="field">'+(k==='goal'?'目标日期':'安排日期')+'<input type="date" id="date" value="'+esc(r.date)+'"></label>':''}</div>`+
(k==='task'?'<label class="field">所属目标<select id="parent">'+opt('','独立行动',r.goal)+goals.map(t=>opt(t.id,t.title,r.goal)).join('')+'</select></label>':'')+
`<textarea id="body" aria-label="正文" rows="${long?8:3}" class="${long?'body':''}" placeholder="${long?'写下你的观察、判断和下一步…':k==='goal'?'怎样才算达成？':'补充说明…'}">${esc(r.body)}</textarea><input id="tags" aria-label="标签" placeholder="标签，用空格分隔" value="${esc(r.tags.join(' '))}"><div id="relations" style="display:grid;gap:7px;min-width:0"></div>`+
(long?'<label><input type="checkbox" id="pin" '+(r.pin?'checked':'')+'> 置顶笔记</label>':k==='goal'?'<label><input id="archive" type="checkbox" '+(r.done?'checked':'')+'> 目标已完成，移入已完成列表</label>':'')+
'<div class="row wrap">'+(old?icon('trash:'+r.id,'trash','移入回收站')+btn('explore:'+r.id,ic('graph')+'看关联','tiny accent')+(long?btn('toTask:'+r.id,'＋ 行动','tiny accent'):''):'')+'<span class="grow"></span><small class="desk">Ctrl + Enter</small>'+btn('save','保存','primary')+'</div>',long&&r.title?'body':'title');
editing.fromQuick=fromQuick;linked()
}
function upsert(r){let i=db.items.findIndex(t=>t.id===r.id);if(i>=0)db.items.splice(i,1);r.updated=now;delete r.demo;db.items.unshift(r)}
function commit(){
let r={...editing};delete r.fromQuick;r.title=$('title').value.trim();r.area=$('ar').value;r.body=$('body').value.trim();if(!r.title&&['note','review'].includes(r.type))r.title=r.body.split(/\n/)[0].slice(0,55);
if(!r.title){$('title').focus();$('title').placeholder='请先填写名称或笔记内容';return}
if($('date'))r.date=$('date').value;if($('parent'))r.goal=$('parent').value;
if($('pin'))r.pin=$('pin').checked;if($('archive'))r.done=$('archive').checked?(r.done||now):'';
r.tags=[...new Set($('tags').value.split(/[\s,，#]+/).filter(Boolean))];r.links=links.filter(id=>id!==r.goal);
if(editing.fromQuick)draft='';upsert(r);close();let ok=save();render();if(ok)toast('已保存到本机')
}
function weekly(){
let {w,tasks,n,hits}=weekInfo(),prev=list('review').find(r=>r.date===w[0]);let body='本周完成 '+tasks.length+' 项行动，打卡 '+hits+' 次，新增 '+n.length+' 条笔记。\n\n哪件事值得重复？\n\n哪条证据让我改变了判断？\n\n我把省下来的时间给了谁，或用在了哪里？\n\n下周只推进的一件事是…';
edit(prev||record('review',w[0]+' · 周复盘','',{tags:['周复盘'],date:w[0],body,links:[...tasks,...n].map(t=>t.id)}))
}
function search(){
popup('搜索全部记录','<input id="q" placeholder="标题、正文、标签、领域…" aria-label="搜索关键词"><div id="results"></div>','q');results()
}
function results(){
let q=$('q').value.trim().toLocaleLowerCase(),rs=list().filter(r=>[r.title,r.body,...r.tags,area(r.area)?.name,custom(r.module)?.name,types[r.type],r.date].join(' ').toLocaleLowerCase().includes(q));$('results').innerHTML=rs.slice(0,80).map(compact).join('')||empty('没有找到相关内容')
}
function backup(){
let u=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='日知备份-'+now+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),20000)
}
function act(action){
let [a,x,y]=action.split(':'),r=get(x),ar=area(x),p=area(page)?.id||filter||'';
switch(a){
case 'install':return installGuide();
case 'prompt':if(installPrompt){const event=installPrompt;installPrompt=null;event.prompt();event.userChoice.then(result=>{if(result.outcome!=='accepted')installGuide()})}return;
case 'go':return go(x);
case 'menu':return document.body.classList.toggle('open');
case 'close':return maybeClose();
case 'search':return search();
case 'edit':return edit(r);
case 'follow':if(!typing||confirm('放弃未保存的修改并打开关联记录？'))edit(r);return;
case 'expand':return edit(record('note','',draftArea,{body:draft}),true);
case 'new':if(x==='note'&&custom(page))return act('modNew');return edit(record(x,'',p,{date:x==='task'?now:''}));
case 'module':return moduleForm(x);
case 'prefill':{
let preset=[['决策日志','我面临的选择是什么？\n\n目前有哪些证据？\n\n什么事实会让我改变主意？\n\n下一步验证什么，何时回看？'],['读书卡','书名与出处\n\n用自己的话解释这个观点\n\n它和我已有的认识有什么冲突？\n\n我会在哪件事上试用？'],['灵感簿','灵感来自哪里？\n\n我的想法\n\n最小的一步是什么？']][+x];
if($('modText').value.trim()&&!confirm('用所选模板替换当前模板正文？'))return;
if(!$('modName').value.trim())$('modName').value=preset[0];$('modText').value=preset[1];typing=true;return}
case 'modSave':{
let name=$('modName').value.trim();if(!name){$('modName').focus();return}
if([...Object.values(modules),...db.custom.filter(m=>m.id!==x).map(m=>m.name)].includes(name)){alert('已有同名模块。');return}
let m=custom(x)||{id:'m_'+uid()};m.name=name;m.template=$('modText').value;if(!x)db.custom.push(m);close();save();return go(m.id)}
case 'modNew':return edit(record('note','',p,{body:custom(page).template,module:page}));
case 'dropMod':if(!confirm('移除模块？所有笔记仍保留在笔记库。'))return;db.custom=db.custom.filter(m=>m.id!==x);db.items.forEach(t=>{if(t.module===x)delete t.module});break;
case 'toTask':{
if(typing&&!confirm('放弃未保存的修改并创建关联行动？'))return;
return edit(record('task','',r.area,{date:now,links:[r.id]}))}

case 'sub':return edit(record('task','',r.area,{goal:r.id,date:now}));
case 'save':return commit();
case 'weekly':return weekly();
case 'capture':{let text=draft.trim();if(!text){$('draft').focus();return}upsert(record('note',text.split(/\n/)[0].slice(0,55),draftArea,{body:text}));draft='';let ok=save();render();if(ok)toast('已收进笔记库');return}
case 'focus':focusId=x;return go('graph');
case 'explore':if(typing&&!confirm('放弃未保存的修改并查看关联？'))return;close();focusId=x;return go('graph');
case 'unlink':links=links.filter(t=>t!==x);typing=true;return linked();
case 'tag':tag=['',...new Set(notes().filter(fits).flatMap(t=>t.tags))][+x];return render();
case 'tab':planTab=x;return render();
case 'week':offset=x==='0'?0:Math.min(0,offset+Number(x));return render();
case 'tick':r.done=r.done?'':now;delete r.demo;break;
case 'mark':if(y>now)return;r.days=r.days.includes(y)?r.days.filter(d=>d!==y):[...r.days,y];delete r.demo;break;
case 'trash':if(!confirm('将「'+r.title+'」移到回收站？关联的其他记录将保留。'))return;r.deleted=true;delete r.demo;close();break;
case 'undo':{let t=db.items.find(t=>t.id===x);delete t.deleted;delete t.demo;break}
case 'purge':if(!confirm('永久删除这条记录？此操作无法撤销。'))return;removeItems([x]);break;
case 'addArea':case 'rename':{let name=prompt('领域名称，例如「旅行地图」',ar?.name||'')?.trim();if(!name)return;if(db.areas.some(t=>t.name===name&&t!==ar))return toast('已有同名领域');if(ar)ar.name=name;else{let t={name,id:uid(),c:db.areas.length%colors.length};db.areas.push(t);save();return go(t.id)}break}
case 'removeArea':if(!confirm('移除「'+ar.name+'」？其中的资料会转为未分类。'))return;db.areas=db.areas.filter(t=>t!==ar);db.items.forEach(t=>{if(t.area===x)t.area=''});if(draftArea===x)draftArea='';if(page===x)page='settings';break;
case 'user':{let name=prompt('希望怎么称呼你？',db.name)?.trim();if(!name)return;db.name=name.slice(0,18);break}
case 'clearDemo':{
let ids=db.items.filter(r=>r.demo&&!r.deleted&&!db.items.some(t=>!t.demo&&(t.goal===r.id||t.links.includes(r.id)))).map(t=>t.id);
if(!confirm('把 '+ids.length+' 条未修改、未被个人记录引用的示例移至回收站？可随时还原。'))return;
db.items.forEach(t=>{if(ids.includes(t.id))t.deleted=true;delete t.demo});db.example=false;break}
case 'toggle':db.hidden=on(x)?[...db.hidden,x]:db.hidden.filter(t=>t!==x);break;
case 'up':case 'down':{let i=db.order.indexOf(x),j=i+(a==='up'?-1:1);[db.order[i],db.order[j]]=[db.order[j],x];break}
case 'backup':return backup();
case 'restore':return $('upload').click();
default:return
}
save();render()
}
function removeItems(ids){db.items=db.items.filter(t=>!ids.includes(t.id));for(let t of db.items){if(ids.includes(t.goal))t.goal='';t.links=t.links.filter(id=>!ids.includes(id))}}
$('upload').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{let next=JSON.parse(await f.text());if(!valid(next))throw Error();if(confirm('备份包含 '+next.items.length+' 条记录（含回收站）。恢复会替换现有记录并清空草稿，已备份当前数据吗？')){let prev=db;db=next;db.custom??=[];if(!save()){db=prev;alert('写入失败，原数据保留。');return}draft=draftArea=focusId='';go('today');toast('已恢复')}}catch{alert('无法识别此备份，未替换任何数据。')}};
document.addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(b)act(b.dataset.act)});
document.addEventListener('input',e=>{if(e.target.id==='draft')draft=e.target.value;if(e.target.id==='q')results();if(editing||['modName','modText'].includes(e.target.id))typing=true});
document.addEventListener('change',e=>{let v=e.target.value;switch(e.target.id){case 'scope':filter=v;render();break;case 'draftArea':draftArea=v;break;case 'choose':if(v){links.push(v);typing=true;linked()}break;case 'parent':if(get(v))$('ar').value=get(v).area;break;case 'center':focusId=v;render();break}});
dlg.addEventListener('cancel',e=>{e.preventDefault();maybeClose()});
document.addEventListener('keydown',e=>{
if(e.isComposing)return;
if(e.key==='Escape')document.body.classList.remove('open');
if(e.key==='Enter'&&e.target.id==='q'){$('results').querySelector('button')?.click();return}
if((e.key==='Enter'||e.key===' ')&&e.target.matches('.node')){e.preventDefault();return act(e.target.dataset.act)}
if(e.ctrlKey||e.metaKey){
if(e.key.toLowerCase()==='k'){e.preventDefault();if(!dlg.open)search()}
if(e.key==='Enter'){e.preventDefault();if(editing)commit();else if(!dlg.open&&$('draft'))act('capture')}
if(e.key.toLowerCase()==='s'&&editing){e.preventDefault();commit()}
}});
window.addEventListener('beforeunload',e=>{if(typing||draft.trim()||$('warn').textContent){e.preventDefault();e.returnValue=''}});
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)showWarn('其他窗口改变了记录。请导出未同步的内容，再刷新页面。')});
function checkDate(){if(now!==day()&&!dlg.open){now=day();render()}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate()});
setInterval(checkDate,30000);
render()
