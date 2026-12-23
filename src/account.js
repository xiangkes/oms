async function request(path,opt={}){
 let r=await fetch('/'+path,{...opt,headers:{'Content-Type':'application/json','X-Orders':'1'}})
 let data=await r.json()
 if(r.status===401&&db){location.reload();throw Error('请重新登录')}
 if(!r.ok)throw Object.assign(Error(data.error||'请求失败'),{status:r.status})
 return data
}
const post=(path,body)=>request(path,{method:'POST',body:JSON.stringify(body)})
let baseline
async function refresh(id){
 let state=await request('state')
 db=state;baseline=copyObj(db.catalog);role=db.user.role;day=state.today
 selected=Math.max(0,orders().findIndex(x=>x.id===id))
 await loadDrafts()
}
async function syncView(){try{await refresh(cur()?.id);estimate=null;draw();tip('已获取最新订单')}catch(e){tip(e.message)}}
async function submit(action,extra={},create=false){
 if(locked)return
 locked=true
 const x=create?null:cur(),f={}
 if(action!=='catalog'&&action!=='budget')for(let input of all('#overlay input[id],#overlay select[id],#overlay textarea[id]')){
  if(input.type==='file'||input.id==='raw'||input.id==='say')continue
  f[input.id]=input.type==='checkbox'?input.checked:input.value.trim()
 }
 let saved=false
 try{
  let a=await post('order',{action,id:x?.id,version:x?.version,catalogVersion:db.version,f,draft:currentDraft,...extra})
  saved=true
  await refresh(a.id||x?.id)
  closeModal();estimate=null;draw()
  if(!['catalog','budget'].includes(action))detail(selected)
  tip(a.msg||'基础资料已保存')
 }catch(e){
  if(action==='catalog')db.catalog=copyObj(baseline)
  if(saved||e.status===409)modal('重新载入订单',box(saved?'写入成功，获取最新状态失败。请刷新。':e.message,true),btn('刷新','location.reload()','RefreshCw','primary'))
  else tip(e.message)
 }finally{locked=false}
}
function restrictControls(){
 const editable=[0,2].includes(role)
 if(!editable)for(const b of all('.heading button[onclick="go(2)"]'))b.hidden=true
 if(role>2)for(const b of all('button[onclick="saveBudget()"]'))b.hidden=true
 if(!editable&&[13,14,15,16,17].includes(view))for(const button of all('.workspace button[onclick*="edit"]'))button.hidden=true
 if(role!==0&&role!==1)for(let b of all('button[onclick="editOrder()"],button[onclick="recognize()"],button[onclick^="newFor"]'))b.hidden=true
}
function passwordForm(){
 modal('修改密码',field('oldPass','当前密码','','password')+field('newPass','新密码（10 至 128 位）','','password')+field('again','再次输入新密码','','password'),btn('取消','settings()')+ok('保存密码','updatePassword()'))
}
async function updatePassword(){
 if($('#again').value!==$('#newPass').value)return tip('两次新密码不一致')
 try{await post('password',{password:$('#oldPass').value,newPassword:$('#newPass').value});closeModal();tip('密码已更新，其他设备已退出')}catch(e){tip(e.message)}
}
function settings(){
 const u=db.user
 modal('账户与设置',metrics(kv('当前用户',u.name),kv('部门',u.dept),kv('岗位',roles[role]),kv('账号',u.login))+providerStatus()+
 '<p>本机研发版 · SQLite　会话有效期 8 小时</p>'+(!role?'<div class="actions">'+btn('账号管理','accounts()','UserRound')+btn('操作审计','showAudit()','ClipboardList')+'</div>':''),
 btn('退出登录','logout()','ArrowUpRight')+btn('修改密码','passwordForm()')+btn('AI 终端连接','bridge()','Link','primary'))
}
async function logout(){await post('logout',{});location.reload()}
async function accounts(){
 let rows=await request('users')
 modal('账号管理',dataTable(['账号','姓名','部门','岗位','状态','操作'],rows.map(u=>[h(u.login),h(u.name),h(u.dept),roles[u.role],u.active?'启用':'停用',u.id===1||u.id===db.user.id?'—':btn(u.active?'停用':'启用','activation('+u.id+','+!u.active+')','','link')])),
 btn('返回','settings()')+btn('新增账号','newAccount()','Plus','primary'),true)
}
async function activation(id,active){
 if(!active&&!confirm('停用后该账号的所有会话立即失效，继续吗？'))return
 try{await post('activation',{id,active});await accounts()}catch(e){tip(e.message)}
}
function newAccount(){
 modal('新增账号',fields(field('login','登录账号'),field('password','初始密码（至少 10 位）','','password'),select('userRole','岗位',roles,roles[3]),select('userDept','部门',cat().departments.map(d=>d.name)))+'<div id="staffMember"></div>'+box('车间、采购和仓管需选择部门中已维护的负责人。'),
 btn('取消','accounts()')+ok('创建账号','createAccount()'))
 function person(){let names=dept(val('userDept')).members;$('#staffMember').innerHTML=[3,4,6].includes(roles.indexOf(val('userRole')))?select('username','负责人',names):field('username','姓名')}
 $('#userDept').onchange=$('#userRole').onchange=person;person()
}
async function createAccount(){
 try{await post('users',{login:val('login'),name:val('username'),role:roles.indexOf(val('userRole')),dept:val('userDept'),password:$('#password').value});await accounts()}catch(e){tip(e.message)}
}
async function showAudit(){
 let rows=await request('audit')
 modal('操作审计 · 最近 100 条',dataTable(['时间','账号','订单','操作'],rows.map(r=>[h(r.stamp),h(r.login),r.oid?'SO-'+r.oid:'—','<div class="taskText">'+h(r.note)+'</div>'])),btn('返回','settings()'),true)
}
function signIn(setup){
 $('#app').innerHTML=`<div class="entry"><section class="access">
 <div class="brand">${logo}八爪汇客</div>
 <div class="entryGrid"><div class="summary"><div class="eyebrow">生产订单管理</div>
 <h1>从销售下单<br>到车间交付</h1>
 <ol>${[['ShoppingBag','销售订单','产品档案与原始图纸'],['Split','PMC 拆单','工艺路线、材料和部门派工'],['Factory','车间与采购','报工、备料和分批到货'],['Truck','质检与交付','放行、发货和客户回访']].map(([icon,a,b])=>'<li><i>'+ic(icon,21)+'</i><div><b>'+a+'</b><small>'+b+'</small></div></li>').join('')}</ol></div>
 <form id="access"><h2>${setup?'创建管理员账号':'登录工作台'}</h2><p>${setup?'首次使用，请设置本机管理员。':'请使用管理员分配的账号。'}</p>
 <label>登录账号<input required id="login" placeholder="英文、数字或 ._-" autocomplete="username" maxlength="40"></label>
 ${setup?'<label>姓名<input required id="name" placeholder="用于操作记录" maxlength="50"></label>':''}
 <label>密码<input id="password" type="password" required minlength="10" maxlength="128" autocomplete="${setup?'new-password':'current-password'}" placeholder="至少 10 位"></label>
 ${setup?'<label>确认密码<input required id="confirm" autocomplete="new-password" type="password"></label><label class="sample"><input type="checkbox" id="sample" checked>载入 虚构样单及示例档案</label><small>取消勾选可从空订单库开始。</small>':''}
 <div id="loginError" role="alert"></div><button class="primary">${setup?'创建并进入工作台':'登录'} ${ic('ArrowUpRight')}</button>
 </form></div></section></div>`
 $('#access').onsubmit=async ev=>{
  ev.preventDefault()
  const password=$('#password').value
  if(setup&&password!==$('#confirm').value){$('#loginError').textContent='两次密码不一致';return}
  const btn=$('#access button');btn.disabled=true
  try{
   await post(setup?'setup':'login',{login:val('login'),password,name:val('name'),sample:$('#sample')?.checked})
   location.reload()
  }catch(e){$('#loginError').textContent=e.message;btn.disabled=false}
 }
}
async function boot(){
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog'))closeModal()})
 try{
  let session=await request('session')
  if(!session.user)return signIn(session.setup)
  await refresh()
  view=location.hash==='#pmc'?2:location.hash==='#budget'?12:[0,1,2,18,18,7,18][role]
  draw()
 }catch(e){$('#app').textContent='无法载入工作台。'+e.message}
}
