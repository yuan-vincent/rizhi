'use strict';
const Private=(()=>{
  const available=location.pathname==='/'&&isSecureContext&&!/(^|\.)github\.io$/i.test(location.hostname);
  let token='',remote=null,working=false;
  function panel(){
    if(!available)return '';
    return '<section class="box privateInfo">'+head('私有服务',token?btn('private-off','断开','outline'):'')+
      '<p class="muted">仅连接本网站同域服务，手动传输。连接口令只留在当前页面内存中。同步包括回收站，草稿和快照留在本机。</p>'+
      (token?'<div class="row wrap">'+btn('private-read','查看服务端资料','outline')+btn('private-write','上传本机版本','primary')+'<small>上次读取版本 '+remote.rev+'</small></div>':btn('private-open','连接私有服务','outline'))+'</section>'
  }
  const askButton=()=>token?btn('private-ask','通过私服提问','outline'):'';
  async function request(path,method='GET',body){
    const res=await fetch('/v1/'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(path==='ask'?65000:20000),
      cache:'no-store',mode:'same-origin',credentials:'omit',redirect:'error'});
    if(!res.ok)throw Error(({401:'口令无效，请重新连接。',403:'请检查私服域名配置。',409:'服务端已有更新，未覆盖。请重新查看服务端资料并核对差异。',413:'内容过大，请缩小后重试。',503:'服务端尚未开启此功能。'})[res.status]||'服务未完成请求。');
    return res.json()
  }
  async function read(){
    const result=await request('workspace');
    if(!Number.isSafeInteger(result.rev)||result.rev<0||(!result.data&&result.rev))throw Error('服务返回的版本无效。');
    if(result.data)validateBackup(result.data);
    remote=result
  }
  async function act(a){
    if(!available||working)return;
    if(a==='private-open')return popup('连接私有服务','<div>请确认私服地址为 '+esc(location.origin)+'。仅输入自己部署的日知服务口令。</div><input aria-label="服务口令" id="privateToken" type="password" autocomplete="off" placeholder="服务口令">'+btn('private-connect','验证并读取版本','primary'),'privateToken');
    if(a==='private-off'){token='';remote=null;render();return}
    if(a!=='private-connect'&&(!token||!remote))return;
    working=true;
    const dialogTitle=$('dlgTitle'),buttons=[...document.querySelectorAll('button[data-act^="private-"]')];
    buttons.forEach(el=>el.disabled=true);
    try{
      if(a==='private-connect'){
        token=$('privateToken').value.trim();
        await read();
        if(dialogTitle!==$('dlgTitle')){token='';remote=null;return}
        close();render();toast('已连接，未上传本机资料')
      }
      if(a==='private-read'){
        await read();render();
        if(!dlg.open&&page==='settings'){
          if(remote.data)previewBackup(remote.data,'私服版本 '+remote.rev);
          else toast('私服还没有资料')
        }
      }
      if(a==='private-write'){
        if(stale)return showSaveError('本机资料已变动，请先载入最新资料。');
        const data=structuredClone(db);
        const message=remote.data?'将替换私服版本 '+remote.rev+' 的 '+remote.data.items.length+' 条资料。请先查看差异并备份。':'将创建第一份私服资料。';
        if(!confirm(message+'确认把本机 '+data.items.length+' 条记录及设置上传到 '+location.origin+'？包含回收站，不包含草稿。'))return;
        const result=await request('workspace','PUT',{baseRev:remote.rev,opId:crypto.randomUUID(),data});
        if(result.rev!==remote.rev+1)throw Error('无法确认上传结果，请重新读取版本。');
        remote={rev:result.rev,data};render();toast('已上传至私服版本 '+result.rev)
      }
      if(a==='private-ask'){
        const text=$('briefText').value;
        if(!text.trim()||text.length>12000)return showSaveError('请把提问稿调整到 1 至 12000 个字符。');
        if(!confirm('私服会把当前提问稿转交配置的 AI 服务，可能产生费用。确认发送这份文本？'))return;
        const {answer}=await request('ask','POST',{text});
        if(dialogTitle===$('dlgTitle')&&typeof answer==='string'){
          popup('复盘参考','<p class="sub">由 AI 生成，请对照原文核实。</p><textarea id="briefText" rows="14" aria-label="回答">'+esc(answer)+'</textarea>'+btn('brief-copy','复制回答','primary'))
        }
      }
    }catch(e){
      if(a==='private-connect'){token='';remote=null}
      showSaveError(e.name==='Error'?e.message:'无法确认结果，请检查服务或重新读取版本。')
    }finally{working=false;buttons.forEach(el=>el.disabled=false)}
  }
  return {panel,act,askButton}
})();
