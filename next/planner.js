/* 日知 · Planning, habit calendar and weekly review.
   Views read from the active workspace. All edits go through the shared editor. */
(() => {
  'use strict';
  const horizons = ['长期', '年度', '季度', '月度', '本周', ''];
  const views = ['目标', '待办', '月历', '已完成'];
  let selected = null;
  const recentFirst = (a,b) => b.done.localeCompare(a.done);
  const add = (type, text) => btn('new:' + type, ic('plus') + text, 'primary');
  const monthName = dayString => dayString.slice(0,4)+' 年 '+Number(dayString.slice(5,7))+' 月';
  const section = (title,content,tools='') => `<section class="box pl-section">${head(title,tools)}${content}</section>`;
  const countLabel = (title,n) => `${title}<small class="pl-count">${n}</small>`;
  const weekday = date => '周'+'日一二三四五六'[at(date).getDay()];
  const monday = date => shift(date,-((at(date).getDay()+6)%7));
  const actionList = rows => rows.map(t=>taskRow(t)).join('');
  const emptyState = text => `<div class="empty pl-empty">${esc(text)}</div>`;

  function plans(){
    if(!views.includes(planTab)) planTab = '目标';
    const tasks = list('task').filter(fits).sort(byDate);
    const goals = list('goal').filter(fits).sort(byDate);
    const controls = `<div class="pl-toolbar">
      <div class="tabs" role="group" aria-label="计划视图">${views.map(t=>
        `<button type="button" data-act="pl-tab:${t}" class="tab ${t===planTab?'sel':''}" aria-pressed="${t===planTab}">${t}</button>`
      ).join('')}</div>
      ${scope()}
    </div>`;
    let body;
    if(planTab === '月历') body = calendar(tasks,goals);
    else if(planTab === '待办') body = agenda(tasks.filter(t=>!t.done));
    else if(planTab === '已完成'){
      const done = tasks.filter(r=>r.done).sort(recentFirst);
      const archived = goals.filter(r=>r.done).sort(recentFirst);
      body = (done.length?section(countLabel('已完成行动',done.length),done.map(t=>
        `<div class="pl-done">${taskRow(t,true)}<small>${esc(t.done)} 完成</small></div>`
      ).join('')):'') + (archived.length?section(countLabel('已归档目标',archived.length),archived.map(r=>goalRow(r,false)).join('')):'');
      if(!body) body=emptyState('完成行动或归档目标后，可以在这里回看。');
    } else {
      const open = goals.filter(t=>!t.done);
      body = horizons.map(label=>{
        const rows = open.filter(r=>(horizons.includes(r.horizon)?r.horizon:'')===label);
        if(!rows.length) return '';
        const group = label?label+'目标':(rows.length===open.length?'进行中':'其他目标');
        return `<section class="col pl-group"><div class="pl-heading">${countLabel(group,rows.length)}</div>${
          rows.map(g=>`<div class="box">${goalRow(g,true)}</div>`).join('')}</section>`;
      }).join('') || section('从一个小目标开始',emptyState('先确定自己想达成的结果，再拆成可以安排到某天的行动。'),btn('new:goal','新建目标','accent'));
    }
    const newTask = planTab==='月历' ? btn('pl-add',ic('plus')+'新建行动','primary','在所选日期新建行动') : add('task','新建行动');
    return mt('目标与计划',btn('new:goal',ic('plus')+'新建目标','outline')+newTask)+controls+body;
  }

  function agenda(tasks){
    const sunday=shift(monday(now),6);
    const groups=[
      ['已逾期',t=>t.date&&t.date<now],
      ['今天',t=>t.date===now],
      ['本周稍后',t=>t.date>now&&t.date<=sunday],
      ['以后',t=>t.date>sunday],
      ['待安排',t=>!t.date]
    ];
    return groups.map(([name,pick])=>{
      const a=tasks.filter(pick);
      return a.length?section(countLabel(name,a.length),actionList(a)):'';
    }).join('') || section('待办',emptyState('目前没有待办。'),btn('new:task','添加行动','accent'));
  }

  function calendar(tasks,goals){
    const chosen = selected || now;
    const month = chosen.slice(0,7);
    const start = monday(month+'-01');
    const dated = new Map();
    for(const row of [...tasks,...goals]){
      if(!row.date) continue;
      if(!dated.has(row.date)) dated.set(row.date,[]);
      dated.get(row.date).push(row);
    }
    const bucket=dated.get(chosen)||[];
    const action=bucket.filter(r=>r.type==='task');
    const due=bucket.filter(r=>r.type==='goal');
    const cells=Array.from({length:42},(_,i)=>{
      const dt=shift(start,i),events=dated.get(dt)||[];
      const active=events.filter(t=>!t.done);
      const hint=events.length?'，共 '+events.length+' 项，未完成 '+active.length+' 项':'，无安排';
      const state=[dt.slice(0,7)!==month?'pl-out':'',dt===now?'pl-now':''].join(' ');
      const markers=events.length?(
        (active.some(t=>t.type==='task')?'<i></i>':'')+
        (active.some(t=>t.type==='goal')?'<i class="pl-gold"></i>':'')+
        (active.length<events.length?'<i class="pl-grey"></i>':'')
      ):'';
      return `<button class="pl-date ${state}" data-act="pl-day:${dt}" aria-label="${dt+hint}" aria-pressed="${dt===chosen}" ${dt===now?'aria-current="date"':''}>
        <span>${Number(dt.slice(8))}</span><span class="pl-dots" aria-hidden="true">${markers}</span></button>`;
    }).join('');
    const paper=`<section class="box pl-calendar">
      <div class="between"><h2>${monthName(chosen)}</h2>
        <div class="row">${icon('pl-month:-1','left','上个月')}${btn('pl-today','今天','tiny accent')}${icon('pl-month:1','right','下个月')}</div>
      </div>
      <div class="pl-days">${[...'一二三四五六日'].map(c=>`<small>${c}</small>`).join('')}${cells}</div>
      <div class="pl-legend"><span><i></i>行动</span><span><i class="pl-gold"></i>目标到期</span><span><i class="pl-grey"></i>已完成</span></div>
    </section>`;
    const agendaHead=`${md(chosen)} <small>${weekday(chosen)}</small>`;
    const listBody=due.map(r=>btn('edit:'+r.id,'<span class="ell">'+esc(r.title)+'</span><small>'+(r.done?'已归档':'目标到期')+'</small>','pl-goal-link')).join('')
      + action.map(r=>taskRow(r,true)).join('');
    const dayPanel=section(agendaHead,listBody||emptyState('这一天还没有安排。'),btn('pl-add',ic('plus')+'行动','accent','在所选日期添加行动'));
    const future=tasks.filter(t=>t.date>chosen&&!t.done);
    const nextDays=[...new Set(future.map(t=>t.date))].slice(0,3);
    const next=nextDays.map(d=>btn('pl-day:'+d,`<span>${md(d)}</span><span class="ell">${esc(future.find(t=>t.date===d).title)}</span>${ic('right')}`,'pl-jump')).join('');
    const unplanned=tasks.filter(t=>!t.date&&!t.done).length;
    const later=next?section('接下来的安排',next):'';
    const unscheduled=unplanned?btn('pl-tab:待办',unplanned+' 项行动还没有日期 '+ic('arrow'),'pl-notice'):'';
    return `<div class="pl-calendar-layout">${paper}<div class="col">${dayPanel+later+unscheduled}</div></div>`;
  }

  function weekNav(){
    const dates=weekDates();
    const fmt=d=>d.slice(0,4)===now.slice(0,4)?md(d):d.slice(0,4)+'年'+md(d);
    return `<div class="pl-weeknav">${icon('pl-week:-1','left','上一周')}
      <b>${fmt(dates[0])} – ${fmt(dates[6])}</b>
      ${offset<0?icon('pl-week:1','right','下一周'):'<button class="icon" disabled aria-label="已是本周">'+ic('right')+'</button>'}
      ${offset<0?btn('pl-week:0','回本周','tiny accent'):'<small class="pill">本周</small>'}</div>`;
  }

  function habits(){
    const all=list('habit');
    const dates=weekDates(),end=dates[6]<now?dates[6]:now;
    const past=Array.from({length:28},(_,i)=>shift(end,i-27));
    const sums=past.map(d=>all.reduce((n,r)=>n+Number(r.days.includes(d)),0));
    const heat=Array.from({length:4},(_,i)=>{
      const start=i*7, count=sums.slice(start,start+7).reduce((a,b)=>a+b,0);
      const scale=Math.max(1,7*all.length);
      return `<div class="pl-strip"><small>${md(past[start])} – ${md(past[start+6])}</small>
        <span><i style="width:${count*100/scale}%"></i></span><b>${count} 次</b></div>`;
    }).join('');
    const stats=all.map(h=>{
      const history=new Set(h.days);
      const total=past.filter(d=>history.has(d)).length;
      let streak=0;
      for(let d=end;history.has(d);d=shift(d,-1))streak++;
      const days=past.map(d=>`<span title="${d}" class="${history.has(d)?'pl-hit':''}"></span>`).join('');
      return `<div class="pl-habit">
        <div class="between">${btn('edit:'+h.id,'<span class="ell">'+esc(h.title)+'</span>','plain txt grow')}<small>连续 ${streak} 天　·　共 ${total} 天</small></div>
        <div class="pl-spark" role="img" aria-label="近二十八天完成 ${total} 天">${days}</div></div>`;
    }).join('');
    const track=section('每周记录',tracker()+(all.length?'<p class="sub pl-hint">点圆圈打卡或撤销，点名称编辑。可回到过去补记。</p>':''));
    const graph=section('四周趋势',heat+'<p class="sub pl-hint">每七天合计所有习惯的打卡次数。</p>');
    const detail=section('坚持记录',stats+'<p class="sub pl-hint">每格一天。连续天数从所选截止日向前计算。</p>');
    return mt('习惯打卡',add('habit','新建习惯'))+weekNav()+track+(all.length?
      `<div class="pl-heading">${md(past[0])} – ${md(end)}　·　近 28 天</div><div class="pl-calendar-layout">${detail+graph}</div>`:'');
  }

  function weekly(){
    const mondayDate=weekDates()[0];
    const existing=list('review').find(r=>r.date===mondayDate);
    if(existing) return edit(existing);
    edit(record('review',mondayDate+' · 周复盘','',{
      tags:['周复盘'],date:mondayDate,
      body:'这周哪件事值得继续做？\n\n什么证据让我改变了判断？\n\n这周我把时间留给了谁，或用在了哪里？\n\n下周最想验证的一件事是…'
    }));
  }

  function review(){
    const {w,tasks,n}=weekInfo(),habits=list('habit');
    const data=w.map(date=>({
      date,items:[...tasks.filter(t=>t.done===date),...n.filter(t=>t.created===date)],
      marks:habits.filter(h=>h.days.includes(date))
    }));
    const counts=[['完成行动',tasks.length],['新增笔记',n.length],['习惯打卡',data.reduce((v,d)=>v+d.marks.length,0)]];
    const cards=counts.map(([label,count])=>`<div><strong>${count}</strong><small>${label}</small></div>`).join('');
    const archive=list('review').sort((a,b)=>b.date.localeCompare(a.date));
    const prev=archive.find(r=>r.date===w[0]);
    const write=btn('pl-review',ic('write')+(prev?'编辑复盘':'写周复盘'),'primary');
    const timeline=data.filter(d=>d.items.length||d.marks.length).reverse().map(({date,items,marks})=>{
      const details=items.map(r=>btn('edit:'+r.id,`<small>${r.type==='task'?'完成':'新记'}</small><span class="ell">${esc(r.title)}</span>${ic('right')}`,'pl-jump')).join('');
      const chips=marks.map(r=>btn('edit:'+r.id,ic('ok')+'<span class="ell">'+esc(r.title)+'</span>','chip')).join('');
      return `<div class="pl-footprint"><b>${md(date)} · ${weekday(date)}</b>${details}${chips?'<div class="row wrap">'+chips+'</div>':''}</div>`;
    }).join('');
    const reflection=prev?btn('edit:'+prev.id,'<strong class="ell">'+esc(prev.title)+'</strong><p class="clip">'+esc(prev.body)+'</p>','pl-reflection'):'<p class="muted">这周有什么值得保留？把观察和下一步写下来。</p>';
    const history=archive.filter(r=>r!==prev).map(r=>{
      if(!r.date||monday(r.date)!==r.date||r.date>now) return compact(r);
      return `<div class="between pl-archive">${btn('edit:'+r.id,'<span class="ell">'+esc(r.title)+'</span>','grow txt plain')+btn('pl-back:'+r.date,'回看这周','tiny accent')}</div>`;
    }).join('');
    return mt('每周复盘',write)+weekNav()+`<div class="pl-stats">${cards}</div>
      <div class="pl-calendar-layout">
        ${section('本周足迹',timeline||emptyState('本周还没有行动、笔记或打卡。'),'<small>随记录更新</small>')}
        <div class="col">${section('我的心得',reflection+'<p class="sub pl-hint">实时统计与心得分开保存。原有手写内容和历史数字不会自动修改。</p>',btn('pl-review',prev?'继续写':'开始写','accent'))}
        ${section('复盘档案',history||emptyState('其他周的复盘会收在这里。'))}</div>
      </div>`;
  }

  function act(a,x){
    let target='';
    switch(a){
      case 'pl-tab':
        if(!views.includes(x))return;
        planTab=x;
        break;
      case 'pl-month': {
        const d=at(selected||now);
        d.setDate(1);
        d.setMonth(d.getMonth()+Number(x));
        if(d.getFullYear()<1000||d.getFullYear()>9999)return;
        selected=day(d);
        target=a+':'+x;
        break;
      }
      case 'pl-day':
        selected=x;
        target=a+':'+x;
        break;
      case 'pl-today': selected=null;break;
      case 'pl-add': return edit(record('task','',filter,{date:selected||now}));
      case 'pl-week':
        offset=x==='0'?0:Math.min(0,offset+Number(x));
        break;
      case 'pl-back':
        offset=Math.min(0,Math.round((at(x)-at(monday(now)))/604800000));
        window.scrollTo(0,0);
        break;
      case 'pl-review': return weekly();
      default: return;
    }
    render();
    if(target)document.querySelector('[data-act="'+target+'"]')?.focus({preventScroll:true});
  }
  window.Planner={plans,habits,review,weekly,act};
})();
