/* Custom collections. Records remain ordinary notes; a field's ID survives renames. */
(function () {
  'use strict';
  const kinds = {text:'短文本', number:'数字', date:'日期', select:'单选', rating:'评分'};
  const presets = [
    {
      name:'决策日志',
      template:'有哪些选择？\n\n支持我判断的证据\n\n什么情况会让我改变想法？\n\n验证结果',
      fields:[['状态','select',['待验证','已验证','已放弃']],['回看日期','date'],['判断把握','rating']]
    },
    {
      name:'读书卡',
      template:'用自己的话解释一个观点\n\n和已有认识的冲突\n\n我想尝试的一件事',
      fields:[['作者','text'],['进度','select',['想读','在读','读完']],['读完日期','date'],['推荐度','rating']]
    },
    {
      name:'灵感簿',
      template:'灵感来自哪里？\n\n我的想法\n\n最小的一步',
      fields:[['来源','text'],['形式','select',['文章','视频','作品','其他']]]
    },
    {
      name:'运动记录',
      template:'今天的身体感受\n\n下次想调整的地方',
      fields:[['运动日期','date'],['项目','text'],['时长（分钟）','number'],['状态','rating']]
    }
  ];
  const q = id => document.getElementById(id);
  const all = (m) => Array.isArray(m?.fields) ? m.fields : [];
  const active = (m) => all(m).filter(f => !f.archived);
  const getVal = (r,f) => String(r.values?.[f.id] ?? '');
  const shown = (r,f) => {
    const v = getVal(r,f);
    return f.type === 'rating' && /^[1-5]$/.test(v) ? v+' / 5' : v;
  };
  const field = (name='',type='text',options=[]) => ({id:'f_'+uid(),name,type,options:[...options]});
  const option = (v,t,selected) => '<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(t)+'</option>';
  const parseOpts = s => [...new Set(s.split(/[，,、\n]/).map(x=>x.trim()).filter(Boolean))];
  const settings = new Map();
  let setup = null;

  // Archived and unknown values stay readable, even after the module has gone.
  function fields(r) {
    const m=custom(r.module);
    const live=active(m);
    const history = new Map([...all(m),...(Array.isArray(r.archivedFields)?r.archivedFields:[])].filter(f=>f?.id).map(f=>[f.id,f.name]));
    const hidden=Object.entries(r.values||{}).filter(([id,v])=>v!==''&&!live.some(f=>f.id===id));
    if (!live.length && !hidden.length) return '';
    const html=live.map(f=>{
      const value=getVal(r,f);
      const attr=' data-mx-value="'+esc(f.id)+'"';
      let control;
      if (f.type==='select'||f.type==='rating') {
        const rating=f.type==='rating';
        const opts=rating?['1','2','3','4','5']:f.options||[];
        control='<select'+attr+'>'+option('','未填写',value)+opts.map(o=>option(o,rating?o+' / 5':o,value)).join('')+
          (value&&!opts.includes(value)?option(value,value+'（原值）',value):'')+'</select>';
      } else {
        // Preserve older imports with nonstandard values without HTML input sanitization.
        const date=f.type==='date' && (!value || (/^\d{4}-\d\d-\d\d$/.test(value) && day(at(value))===value));
        control='<input'+attr+' type="'+(date?'date':'text')+'"'+(f.type==='number'?' inputmode="decimal" placeholder="输入数字"':'')+' value="'+esc(value)+'">';
      }
      return '<label class="field"><span>'+esc(f.name)+'</span>'+control+'</label>';
    }).join('');
    const archive=hidden.length?'<details class="mx-history"><summary>历史字段 · '+hidden.length+'</summary><dl>'+
      hidden.map(([key,v])=>'<dt>'+esc(history.get(key)||key)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl></details>':'';
    return '<section class="mx-record">'+(html?'<h3>'+esc(m.name)+'</h3><div class="mx-fields">'+html+'</div>':'')+archive+'</section>';
  }

  function values(r) {
    const out={...(r.values||{})};
    for (const e of document.querySelectorAll('#modal [data-mx-value]')) {
      if(e.value!=='' || Object.hasOwn(out,e.dataset.mxValue))out[e.dataset.mxValue]=e.value;
    }
    return out;
  }

  function check() {
    for (const e of document.querySelectorAll('#modal [data-mx-value][inputmode="decimal"]')) {
      const v=e.value.trim();
      e.setCustomValidity(v && !Number.isFinite(Number(v))?'请填入有效数字，或留空。':'');
      if(!e.reportValidity())return false;
    }
    return true;
  }

  // Designer state is a disposable copy. Only "save module" writes to the database.
  function form(id) {
    const m=custom(id);
    setup={
      id:m?.id||'m_'+uid(), exists:!!m,
      fields:all(m).map(f=>({...f,options:[...(f.options||[])]})),
      original:JSON.stringify(m), used:new Set(), saving:false
    };
    for (const r of db.items) {
      if(m&&r.module===id)for (const [k,v] of Object.entries(r.values||{}))if(v!=='')setup.used.add(k);
    }
    typing=false;
    const tools=presets.map((t,i)=>btn('mx-preset:'+i,t.name,'chip')).join('');
    popup(m?'编辑模块':'添加模块',
      '<div class="mx-design mx-form" id="mxSetup">'+
      '<label class="field">模块名称<input id="modName" maxlength="25" value="'+esc(m?.name)+'" placeholder="例如，决策日志"></label>'+
      '<div class="row wrap"><small>套用模板</small>'+tools+'</div>'+
      '<label class="field">笔记初始正文<textarea rows="4" id="modText" placeholder="可选，每条新笔记都会带上这些问题。">'+esc(m?.template)+'</textarea></label>'+
      '<div class="between wrap"><h3>自定义字段</h3>'+btn('mx-add',ic('plus')+'添加字段','tiny outline')+'</div>'+
      '<div id="mxDefs"></div>'+
      '<small>调整模板只影响新笔记。已经填写过的字段可以改名或归档，原有值会保留。</small>'+
      '<div class="mx-footer"><div role="alert" id="mxError"></div>'+btn('mx-save','保存模块','primary')+'</div></div>','modName');
    defs();
  }

  function defs() {
    const live=active(setup);
    const archived=setup.fields.filter(f=>f.archived);
    const editRows=live.map((f,i)=>{
      const fixed=setup.used.has(f.id);
      const id=esc(f.id);
      return '<div data-mx-field="'+id+'" class="mx-row">'+
        '<div class="mx-name"><input data-prop="name" maxlength="32" placeholder="字段名称" aria-label="字段 '+(i+1)+' 名称" value="'+esc(f.name)+'">'+
        '<select data-prop="type" aria-label="字段 '+(i+1)+' 类型"'+(fixed?' disabled title="已有内容，请归档后新建其他类型"':'')+'>'+
        Object.entries(kinds).map(([k,v])=>option(k,v,f.type)).join('')+'</select></div>'+
        '<div class="row mx-arrange">'+
        (i?icon('mx-up:'+f.id,'up','上移字段'):'')+(i<live.length-1?icon('mx-down:'+f.id,'down','下移字段'):'')+
        btn('mx-hide:'+f.id,(fixed||custom(setup.id)?.fields?.some(t=>t.id===f.id))?'归档':'移除','red tiny')+'</div>'+
        (f.type==='select'?'<label class="field mx-options">选项，用逗号分隔<input data-prop="options" placeholder="例如，想读，在读，读完" value="'+esc(f.options.join('，'))+'"></label>':'')+'</div>';
    }).join('');
    q('mxDefs').innerHTML=(editRows||'<div class="mx-empty">还没有字段。只用正文也可以保存。</div>')+
      (archived.length?'<details class="mx-history"><summary>已归档字段 · '+archived.length+'</summary>'+
        archived.map(f=>'<div class="between"><span class="ell">'+esc(f.name)+'</span>'+btn('mx-revive:'+f.id,'恢复','tiny accent')+'</div>').join('')+'</details>':'');
  }

  function message(t) {
    if(q('mxError'))q('mxError').textContent=t;
  }
  function feedback(e,t) {
    message(t);
    if(e){e.focus();e.setCustomValidity(t);e.reportValidity()}
  }
  async function saveForm() {
    const state=setup;
    if(state.saving)return;
    const name=q('modName').value.trim(),template=q('modText').value;
    if(!name)return feedback(q('modName'),'请填写模块名称。');
    if([...Object.values(modules),...db.custom.filter(m=>m.id!==state.id).map(m=>m.name)].includes(name))
      return feedback(q('modName'),'已有同名模块，请换个名称。');
    const names=new Set();
    const data=[];
    for(const f of state.fields){
      const n=f.name.trim();
      const wrap=Array.from(q('mxDefs').querySelectorAll('[data-mx-field]')).find(e=>e.dataset.mxField===f.id);
      if(!f.archived){
        if(!n||names.has(n))return feedback(wrap.querySelector('[data-prop="name"]'),!n?'请填写字段名称。':'字段名称重复。');
        if(f.type==='select'&&!f.options.length)return feedback(wrap.querySelector('[data-prop="options"]'),'请添加至少一个选项。');
        names.add(n);
      }
      const spec={id:f.id,name:n,type:f.type};
      if(f.type==='select')spec.options=[...f.options];
      if(f.archived)spec.archived=true;
      data.push(spec);
    }
    if(JSON.stringify(custom(state.id))!==state.original)
      return message('模块已在别处变化。请复制需要保留的内容，再重新打开。');
    const root=q('mxSetup');
    state.saving=true;
    root.inert=true;
    try {
      const ok=await persistChange(next=>{
        const m=next.custom.find(m=>m.id===state.id);
        if(!m&&state.exists)throw new Error('模块已移除');
        const spec={id:state.id,name,template,fields:data};
        if(m)Object.assign(m,spec);
        else next.custom.push(spec);
      });
      if(!ok){if(q('mxSetup')===root)message('未保存，请稍后重试。');return}
      if(q('mxSetup')===root){
        close();
        if(!state.exists)go(state.id);
        else render();
        toast('模块已保存');
      }
    } catch {
      if(q('mxSetup')===root)message('未保存，请确认本机空间和其他窗口的改动。');
    } finally {state.saving=false;root.inert=false}
  }

  function applyPreset(i) {
    const p=presets[i];
    const old=q('modText').value.trim();
    if(old&&old!==p.template&&!confirm('替换笔记初始正文并补充模板字段？原有笔记不会变更。'))return;
    if(!q('modName').value.trim()||(!setup.exists&&presets.some(x=>x.name===q('modName').value))) q('modName').value=p.name;
    q('modText').value=p.template;
    for(const [name,type,options] of p.fields) {
      if(!active(setup).some(f=>f.name.trim()===name))setup.fields.push(field(name,type,options));
    }
    typing=true;
    defs();
  }

  function setProperty(e) {
    const el=e.target;
    if(!el.closest('#mxSetup'))return;
    typing=true;
    message('');
    el.setCustomValidity?.('');
    const row=el.closest('[data-mx-field]');
    if(!row)return;
    const f=setup.fields.find(f=>f.id===row.dataset.mxField);
    if(!f)return;
    switch(el.dataset.prop){
      case 'name':f.name=el.value;break;
      case 'options':f.options=parseOpts(el.value);break;
      case 'type':if(f.type!==el.value&&!setup.used.has(f.id)){
        f.type=el.value;defs();
        const fresh=Array.from(q('mxDefs').querySelectorAll('[data-mx-field]')).find(r=>r.dataset.mxField===f.id);
        (fresh?.querySelector('[data-prop="options"]')||fresh?.querySelector('[data-prop="type"]'))?.focus();
      }break;
    }
  }

  // Per-module view choices are local to this session and never change notes.
  function prefs() {
    if(!settings.has(page))settings.set(page,{mode:'list',sort:'',reverse:false,term:''});
    return settings.get(page);
  }
  function view(){
    const m=custom(page),state=prefs(),live=active(m);
    if(!live.some(f=>f.id===state.sort))state.sort='';
    return mt(m.name,btn('module:'+m.id,'编辑模板','outline')+btn('modNew',ic('plus')+'写一条','primary'))+
      '<section class="box mx-view"><div class="between wrap"><div class="row">'+
      btn('mx-mode:list','列表','tab '+(state.mode==='list'?'sel':''))+
      btn('mx-mode:table','表格','tab '+(state.mode==='table'?'sel':''))+
      '</div>'+
      '<div class="mx-tools"><input type="search" id="mxQuery" aria-label="搜索本模块" placeholder="搜索标题、内容与字段" value="'+esc(state.term)+'">'+
      '<select aria-label="排序依据" id="mxSort">'+option('','最近编辑',state.sort)+live.map(f=>option(f.id,f.name,state.sort)).join('')+'</select>'+
      btn('mx-reverse',ic(state.reverse?'up':'down'),'outline',state.reverse?'升序，切换为降序':'降序，切换为升序')+'</div></div>'+
      '<div id="mxEntries">'+records()+'</div></section>';
  }
  function records(){
    const state=prefs(),m=custom(page),live=active(m);
    const term=state.term.toLocaleLowerCase().trim();
    const records=notes().filter(r=>r.module===page&&(!term||[r.title,r.body,...r.tags,...Object.values(r.values||{})].join(' ').toLocaleLowerCase().includes(term)));
    const f=live.find(f=>f.id===state.sort);
    if(f) records.sort((a,b)=>{
      const x=getVal(a,f),y=getVal(b,f);
      if(!x||!y)return Number(!x)-Number(!y);
      const diff=['number','rating'].includes(f.type)?Number(x)-Number(y):x.localeCompare(y,'zh-CN',{numeric:true});
      return (state.reverse?1:-1)*diff;
    });
    else records.sort((a,b)=>b.updated.localeCompare(a.updated)*(state.reverse?-1:1));
    const count='<small class="mx-summary" aria-live="polite">'+records.length+' 条记录</small>';
    if(!records.length)return count+empty(term?'没有符合条件的记录':'点「写一条」开始记录。');
    if(state.mode==='list')return count+records.map(r=>{
      const pills=live.filter(f=>getVal(r,f)).map(f=>'<span class="mx-pill">'+esc(f.name)+' · '+esc(shown(r,f))+'</span>').join('');
      return btn('edit:'+r.id,'<span class="between"><strong class="ell">'+esc(r.title)+'</strong><small>'+esc(r.updated)+'</small></span>'+
        (pills?'<span class="mx-pills">'+pills+'</span>':'')+(r.body?'<span class="ell muted">'+esc(r.body)+'</span>':''),'mx-note full');
    }).join('');
    return count+'<div class="mx-scroll" tabindex="0" role="region" aria-label="模块记录，可横向滚动"><table><thead><tr><th scope="col">标题</th>'+
      live.map(f=>'<th scope="col">'+esc(f.name)+'</th>').join('')+'<th scope="col">更新日期</th></tr></thead><tbody>'+
      records.map(r=>'<tr><th scope="row">'+btn('edit:'+r.id,esc(r.title),'txt plain accent')+'</th>'+
        live.map(f=>'<td>'+esc(shown(r,f)||'—')+'</td>').join('')+'<td>'+esc(r.updated)+'</td></tr>').join('')+
      '</tbody></table></div>';
  }

  function act(a,x) {
    if(a==='mx-mode'){prefs().mode=x;return render()}
    if(a==='mx-reverse'){prefs().reverse=!prefs().reverse;return render()}
    if(!q('mxSetup')||setup.saving)return;
    message('');
    if(a==='mx-save')return saveForm();
    if(a==='mx-preset')return applyPreset(Number(x));
    const f=setup.fields.find(l=>l.id===x);
    typing=true;
    if(a==='mx-add'){
      setup.fields.push(field());defs();
      const inputs=q('mxDefs').querySelectorAll('[data-prop="name"]');
      inputs[inputs.length-1].focus();
      return;
    }
    if(!f)return;
    const idx=setup.fields.indexOf(f);
    if(a==='mx-hide'){
      const orig=all(custom(setup.id)).find(k=>k.id===f.id);
      if(orig||setup.used.has(f.id)){
        if(orig)setup.fields[idx]={...orig,archived:true,options:[...(orig.options||[])]};
        else f.archived=true;
      }else setup.fields.splice(idx,1);
    }
    if(a==='mx-revive')f.archived=false;
    if(a==='mx-up'||a==='mx-down'){
      const live=active(setup),other=live[live.indexOf(f)+(a==='mx-up'?-1:1)];
      if(other){const j=setup.fields.indexOf(other);setup.fields[idx]=other;setup.fields[j]=f}
    }
    defs();
  }
  document.addEventListener('input',e=>{
    setProperty(e);
    if(e.target.id==='mxQuery'){prefs().term=e.target.value;q('mxEntries').innerHTML=records()}
    if(e.target.hasAttribute('data-mx-value'))e.target.setCustomValidity('');
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='mxSort'){prefs().sort=e.target.value;q('mxEntries').innerHTML=records()}
    else if(e.target.dataset.prop==='type')setProperty(e);
  });
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'&&q('mxSetup')?.contains(e.target)){
      e.preventDefault(); saveForm();
    }
  });
  window.Mods={view,form,fields,values,act,check};
})();
