'use strict';
/* Views use the shared, already-loaded workspace. No write operations or remote calls. */
window.Know = (() => {
  const el = id => document.getElementById(id);
  const option = (k, title, current) =>
    `<option value="${esc(k)}" ${k===current?'selected':''}>${esc(title)}</option>`;
  const select = (id, label, html) =>
    `<select id="${id}" aria-label="${label}" title="${label}">${html}</select>`;
  const picks = (id, label, values, current) =>
    select(id,label,values.map(([k,t])=>option(k,t,current)).join(''));
  const areaPick = (id,k) => select(id,'筛选领域',areaOpts(k,'全部领域'));
  const typeName = r => types[r.type] || '记录';
  const stamp = r => r.updated || r.created || '';
  const upper = s => String(s || '').toLocaleUpperCase();
  const splitQuery = query => Array.from(new Set(upper(query).trim().split(/\s+/).filter(Boolean)));
  const fields = r => {
    const defs = [...(custom(r.module)?.fields || []), ...(Array.isArray(r.archivedFields)?r.archivedFields:[])];
    return Object.entries(r.values||{}).filter(([,v])=>String(v??'').trim())
      .map(([id,v])=>(defs.find(f=>f?.id===id)?.name || '字段')+'　'+v);
  };
  function richText(text, words, length = 96) {
    text = String(text ?? '').trim();
    const folded=upper(text);
    let start = 0;
    if(text.length>length && words.length){
      const positions = words.map(word=>folded.indexOf(word)).filter(i=>i>=0);
      if(positions.length) start=Math.max(0,Math.min(...positions)-Math.floor(length/4));
    }
    const piece=text.slice(start,start+length);
    const view=upper(piece);
    let parts=start?'…':'', pos=0;
    while(pos<piece.length) {
      let next=piece.length,size=0;
      for(const word of words) {
        const i=view.indexOf(word,pos);
        if(i>=0 && (i<next || (i===next && word.length>size))){next=i;size=word.length}
      }
      parts+=esc(piece.slice(pos,next));
      if(!size) break;
      parts+='<mark>'+esc(piece.slice(next,next+size))+'</mark>';
      pos=next+size;
    }
    return parts+(start+length<text.length?'…':'');
  }
  function match(r,words) {
    if(!words.length)return {r,score:0,snippet:r.body || fields(r)[0]};
    const tags=r.tags.map(t=>'#'+t);
    const chunks=[r.title, tags.join(' '), [area(r.area)?.name,custom(r.module)?.name,typeName(r),r.horizon].join(' '),
      [r.created,r.updated,r.date,r.done].join(' '),...fields(r),r.body];
    const folded=chunks.map(upper);
    let score=0, chosen=-1;
    for(const term of words){
      const i=folded.findIndex(s=>s.includes(term));
      if(i<0)return null;
      score+=i===0?(folded[0]===term?22:10):i===1?6:2;
      if(i>0 && (chosen<0||i>chosen))chosen=i;
    }
    return {r,score,snippet:chosen>0?chunks[chosen]:r.body || fields(r)[0]};
  }
  const byScore = (a,b)=>b.score-a.score || stamp(b.r).localeCompare(stamp(a.r)) ||
    (Number(b.r.modifiedAt)||0)-(Number(a.r.modifiedAt)||0);
  const meta = r => [typeName(r),area(r.area)?.name,custom(r.module)?.name,stamp(r)].filter(Boolean).join(' · ');
  const row = (r,words,part) => btn('edit:'+r.id,
    `<span class="kn-copy"><strong class="ell">${richText(r.title,words,130)}</strong>${part?'<span class="kn-clip">'+richText(part,words,120)+'</span>':''}<small class="ell">${esc(meta(r))}</small></span>${ic('right')}`,
    'kn-row full');
  function pager(key, pageIndex, total, size) {
    const n=Math.ceil(total/size);
    if(n<2)return '';
    const a=`kn-${key}page:`;
    return `<div class="kn-pager">
      <button type="button" data-act="${a+String(pageIndex-1)}" ${pageIndex?'':'disabled'} aria-label="上一页">${ic('left')}<span>上一页</span></button>
      ${select('kn-'+key+'jump','跳到指定页',Array.from({length:n},(_,i)=>option(String(i),(i+1)+' / '+n,String(pageIndex))).join(''))}
      <button type="button" data-act="${a+String(pageIndex+1)}" ${pageIndex+1<n?'':'disabled'} aria-label="下一页"><span>下一页</span>${ic('right')}</button></div>`;
  }
  const clamp = (pageIndex,total,size)=>Math.max(0,Math.min(pageIndex,Math.ceil(total/size)-1));
  const searchInit=()=>({q:'',area:'',type:'',from:'',to:'',index:0});
  let find=searchInit();
  function search(){
    if(find.area&&!area(find.area))find.area='';
    popup('搜索全部记录',`<div class="kn-search">
      <label class="kn-text">${ic('search')}<input id="q" type="search" aria-label="搜索关键词" placeholder="关键词、#标签、字段内容…" value="${esc(find.q)}" autocomplete="off"></label>
      <div class="kn-filters">${areaPick('kn-sarea',find.area)}${picks('kn-stype','记录类型',[['','全部类型'],...Object.entries(types)],find.type)}</div>
      <details class="kn-dates" ${find.from||find.to?'open':''}><summary>按修改日期筛选</summary>
        <div class="kn-filters"><label>开始日期<input type="date" id="kn-sfrom" value="${esc(find.from)}"></label><label>结束日期<input type="date" id="kn-sto" value="${esc(find.to)}"></label></div>
      </details>
      <div class="between"><span id="kn-total" class="sub" aria-live="polite"></span>${btn('kn-sclear','清空条件','tiny accent')}</div>
      <div id="results"></div>
    </div>`,'q');
    showResults();
    el('q')?.select();
  }
  function results(){
    if(!el('q') || !el('kn-total'))return;
    find.q=el('q').value;
    for(const k of ['area','type','from','to'])find[k]=el('kn-s'+k).value;
    find.index=0;
    showResults();
  }
  function showResults(){
    const words=splitQuery(find.q), size=16;
    const hits=[];
    const wrong=find.from&&find.to&&find.from>find.to;
    if(!wrong){
      for(const r of list()){
        if((find.area&&r.area!==find.area)||(find.type&&r.type!==find.type)||
          (find.from&&stamp(r)<find.from)||(find.to&&stamp(r)>find.to))continue;
        const hit=match(r,words);if(hit)hits.push(hit);
      }
      hits.sort(byScore);
    }
    find.index=clamp(find.index,hits.length,size);
    const skip=find.index*size, subset=hits.slice(skip,skip+size);
    el('kn-total').textContent=wrong?'结束日期早于开始日期':`共 ${hits.length} 条`+(hits.length>size?`　${skip+1}–${skip+subset.length}`:'');
    el('results').innerHTML=(subset.map(({r,snippet})=>row(r,words,snippet)).join('')||
      `<div class="empty">${wrong?'请调整日期范围':'没有找到相关内容，试试减少筛选条件。'}</div>`)+pager('s',find.index,hits.length,size);
  }
  const libraryInit=()=>({q:'',area:'',tag:'',mode:'cards',subset:'',index:0});
  let lib=libraryInit();
  function library(){
    if(lib.area&&!area(lib.area))lib.area='';
    const tags=[...new Set(notes().flatMap(r=>r.tags))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    if(lib.tag&&!tags.includes(lib.tag))lib.tag='';
    const tab=(m,t)=>`<button type="button" data-act="kn-mode:${m}" aria-pressed="${lib.mode===m}" class="tab ${lib.mode===m?'sel':''}">${t}</button>`;
    return mt('笔记库',btn('new:note',ic('plus')+'新建笔记','primary'))+
      `<section class="kn-lib">
        <div class="kn-line">
          <label class="kn-text">${ic('search')}<input type="search" id="kn-query" aria-label="筛选笔记" placeholder="在笔记中搜索" value="${esc(lib.q)}"></label>
          <div class="tabs">${tab('cards','卡片')}${tab('timeline','时间轴')}</div>
        </div>
        <div class="kn-filters">
          ${areaPick('kn-larea',lib.area)}
          ${picks('kn-ltag','笔记标签',[['','全部标签'],...tags.map(t=>[t,'#'+t])],lib.tag)}
          ${picks('kn-lsubset','筛选笔记',[['','全部笔记'],['pin','已置顶'],['milestone','里程碑'],['review','复盘'],['note','普通笔记']],lib.subset)}
          ${btn('kn-lclear','重置','accent tiny')}
        </div>
        <div id="kn-collection">${collection()}</div>
      </section>`;
  }
  function edgeIndex(records){
    const g=new Map(records.map(r=>[r.id,new Set()]));
    for(const r of records){
      for(const id of [...r.links,r.goal])if(id!==r.id&&g.has(id)){g.get(id).add(r.id);g.get(r.id).add(id)}
    }
    return g;
  }
  function collection(){
    const words=splitQuery(lib.q),size=18,hits=[];
    const records=list(),g=edgeIndex(records);
    for(const r of records){
      if(!['note','review'].includes(r.type)||(lib.area&&r.area!==lib.area)||(lib.tag&&!r.tags.includes(lib.tag)))continue;
      if(lib.subset&&(['pin','milestone'].includes(lib.subset)?!r[lib.subset]:r.type!==lib.subset))continue;
      const hit=match(r,words);if(hit)hits.push(hit);
    }
    const chronological=lib.mode==='timeline';
    hits.sort(chronological?(a,b)=>b.r.created.localeCompare(a.r.created):(a,b)=>b.score-a.score || +!!b.r.pin-+!!a.r.pin || byScore(a,b));
    lib.index=clamp(lib.index,hits.length,size);
    const skip=lib.index*size,subset=hits.slice(skip,skip+size);
    let last='';
    const cards=subset.map(({r,snippet})=>{
      const n=g.get(r.id).size;
      const info=[r.pin?'置顶':'', r.milestone?'里程碑':'',custom(r.module)?.name || typeName(r),area(r.area)?.name].filter(Boolean);
      const label=`<div class="kn-info"><span class="ell">${esc(info.join(' · '))}</span><time>${esc(chronological?r.created:stamp(r))}</time></div>`;
      const text=`<strong>${richText(r.title,words,160)}</strong><span class="kn-clip">${richText(snippet,words,160)}</span>`;
      const chips=`<div class="kn-info"><span class="ell">${esc(r.tags.map(t=>'#'+t).join('　'))}</span>${btn('focus:'+r.id,ic('link')+' '+n,'kn-edge','查看 '+n+' 条关联')}</div>`;
      const month=r.created.slice(0,7);
      const period=chronological && last!==month?`<h3 class="kn-month">${esc(month.replace('-',' 年 '))} 月</h3>`:'';
      last=month;
      return period+`<article class="box kn-card">${btn('edit:'+r.id,label+text,'kn-open full')}${chips}</article>`;
    }).join('');
    return `<div class="kn-summary sub" aria-live="polite">${chronological?'按创建日期倒序':words.length?'按匹配程度':'置顶优先 · 最近更新'}　/　${hits.length} 条</div>
      <div class="${chronological?'kn-timeline':'kn-grid'}">${cards||'<div class="empty">暂无匹配笔记</div>'}</div>${pager('l',lib.index,hits.length,size)}`;
  }
  function repaintCollection(){
    if(el('kn-collection'))el('kn-collection').innerHTML=collection();
  }

  let previous='',stack=[],part=0;
  function suggestions(r,all,g){
    const taken=g.get(r.id);
    const tags=new Set(r.tags);
    const related=[];
    for(const other of all){
      if(taken.has(other.id)||r.id===other.id)continue;
      const common=other.tags.filter(t=>tags.has(t));
      const mutual=[...g.get(other.id)].filter(k=>taken.has(k));
      if(common.length+mutual.length===0)continue;
      const why=[];
      if(common.length)why.push('共同标签 '+common.map(t=>'#'+t).join('、'));
      if(mutual.length)why.push('有 '+mutual.length+' 条共同关联');
      related.push({r:other,score:2*common.length+mutual.length,why:why.join(' · ')});
    }
    return related.sort(byScore).slice(0,5);
  }
  function graph(){
    const all=list();
    if(!all.length)return mt('知识网络')+'<div class="box empty">先新建一条笔记，在编辑器里关联其他记录。</div>';
    const byId=new Map(all.map(t=>[t.id,t])),g=edgeIndex(all);
    const r=byId.get(focusId)||notes()[0]||all[0];
    focusId=r.id;
    if(previous!==r.id){part=0;previous=r.id}
    stack=stack.filter(id=>byId.has(id)&&id!==r.id);
    const connected=[...g.get(r.id)].map(id=>byId.get(id)).sort((a,b)=>stamp(b).localeCompare(stamp(a)));
    const size=6;
    part=clamp(part,connected.length,size);
    const links=connected.slice(part*size,part*size+size);
    const rel=t=>r.goal===t.id?'所属目标':t.goal===r.id?'下属行动':'关联'+typeName(t);
    const explore=t=>'kn-node:'+t.id;
    const center=btn('edit:'+r.id,`<small>当前 · ${typeName(r)}</small><strong>${esc(r.title)}</strong>`,'kn-center',r.title);
    let paths='';
    const nodes=links.map((t,i)=>{
      const col=i%2,count=col?Math.floor(links.length/2):Math.ceil(links.length/2);
      const y=(Math.floor(i/2)+1)*100/(count+1);
      const x=col?83:17;
      paths+=`<path vector-effect="non-scaling-stroke" d="M50 50 C${col?73:27} 50  ${col?65:35} ${y}  ${x} ${y}" />`;
      return `<button type="button" data-act="${esc(explore(t))}" title="${esc(t.title)}" style="--kn-x:${x}%;--kn-y:${y}%" class="kn-leaf"><small>${rel(t)}</small><strong>${esc(t.title)}</strong></button>`;
    }).join('');
    const svg=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="#8eaf9e" stroke-width="1.5">${paths}</svg>`;
    const stage=`<div class="kn-stage ${links.length<3?'kn-short':''}">${svg+center+nodes}</div>`;
    const routes=connected.map(t=>btn(explore(t),`<span class="kn-copy"><strong>${esc(t.title)}</strong><small>${esc(rel(t)+' · '+stamp(t))}</small></span>${ic('right')}`,'kn-row full')).join('');
    const more=suggestions(r,all,g);
    return mt('知识网络',(stack.length?btn('kn-prev',ic('left')+'回到上条','outline'):'')+btn('edit:'+r.id,ic('link')+'编辑关联','primary'))+
      `<section class="box kn-net">
        ${picks('kn-center','切换中心记录',all.map(t=>[t.id,typeName(t)+' · '+t.title]),r.id)}
        <div class="kn-summary sub">${connected.length} 条直接关联 · 点击中心编辑，点击周围记录继续探索</div>
        ${stage+pager('g',part,connected.length,size)}
        ${r.body?'<p class="kn-clip kn-intro">'+richText(r.body,[],200)+'</p>':''}
      </section>
      <div class="kn-twocol">
        <section class="box">${head('全部关联 <small>'+connected.length+'</small>')}
          ${routes||'<p class="sub">打开「编辑关联」，选择这条记录对应的目标或笔记。</p>'}
        </section>
        <section class="box">${head('相关线索')}
          ${more.map(({r:t,why})=>btn(explore(t),`<span class="kn-copy"><strong>${esc(t.title)}</strong><small>${esc(why)}</small></span>${ic('right')}`,'kn-row full')).join('')||'<p class="sub">相同标签或共同关联的其他记录会出现在这里。建议仅供浏览，不会自动连线。</p>'}
        </section>
      </div>`;
  }
  function changeNode(id,goBack=false){
    if(!get(id)||id===focusId)return;
    if(!goBack)stack=[...stack,focusId].slice(-30);
    focusId=id;render();
    el('kn-center')?.scrollIntoView({block:'nearest'});
  }
  function act(a,x){
    switch(a){
      case 'kn-mode':lib.mode=x;lib.index=0;render();break;
      case 'kn-lclear':lib=libraryInit();render();break;
      case 'kn-sclear':find=searchInit();search();break;
      case 'kn-spage':find.index=Number(x);showResults();el('modal').scrollTop=0;break;
      case 'kn-lpage':lib.index=Number(x);repaintCollection();el('kn-collection').scrollIntoView({block:'start'});break;
      case 'kn-gpage':part=Number(x);render();break;
      case 'kn-prev':changeNode(stack.pop(),true);break;
      case 'kn-node':changeNode(x);break;
    }
  }
  document.addEventListener('input',e=>{
    if(e.target.id==='kn-query'&&!e.isComposing){
      lib.q=e.target.value;lib.index=0;repaintCollection();
    }
  });
  document.addEventListener('compositionend',e=>{
    if(e.target.id==='kn-query'){lib.q=e.target.value;lib.index=0;repaintCollection()}
  });
  document.addEventListener('change',e=>{
    const id=e.target.id,v=e.target.value;
    if(id==='kn-center')return changeNode(v);
    if(/^kn-[lsg]jump$/.test(id))return act('kn-'+id.charAt(3)+'page',v);
    if(['kn-sfrom','kn-sto','kn-sarea','kn-stype'].includes(id))return results();
    if(['kn-larea','kn-ltag','kn-lsubset'].includes(id)){
      lib[id.slice(4)]=v;lib.index=0;repaintCollection();
    }
  });
  return {library,graph,search,results,act};
})();
