import {rules} from './rules.mjs'
const {priceOK,groupJobs,postCost,target,compute,lineCost,bases,modes,unitOptions}=rules
export const roles=['管理员','销售人员','PMC','车间主任','采购员','质检员','仓管员']
export function check(ok,message='请核对提交字段',status=422){if(!ok)throw Object.assign(Error(message),{status})}
export const text=(v,max=120)=>typeof v==='string'&&v.trim()&&v.length<=max
const qty=v=>Number.isSafeInteger(v)&&v>=0&&v<1e9
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const owner=(c,l)=>c.departments.find(d=>d.name===l.dept)?.members.includes(l.person)
const by=(ls,v)=>ls.find(l=>l.code===v)
const via=['外购','库存','客供'],methods=['自制','采购','外协','现货']
const lookup=(p,r)=>p.customOps??r.steps.map(s=>s.op)
const only=(o,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,o[k]]))
export function validateCatalog(c,prev){
 for(const [type,key] of Object.entries({materials:'code',departments:'name',ops:'code',products:'sku',routes:'code'})){
  const list=c[type]
  check(Array.isArray(list)&&list.length<=20000&&new Set(list.map(l=>l[key])).size===list.length,'档案编号重复')
  check(list.every(l=>text(l[key])&&text(l.name))&&prev[type].every(l=>list.some(k=>k[key]===l[key])),'不能删除档案或改写编号')
 }
 for(const d of c.departments)check(d.members.length&&d.members.every(n=>text(n)),'请核对部门成员')
 for(const l of [...c.materials,...c.ops])check(unitOptions.includes(l.unit)&&(l.rate===''||priceOK(l.rate)),'单位或参考价无效')
 for(const op of c.ops)check(owner(c,op)&&bases.includes(op.basis)&&priceOK(op.factor)&&+op.factor>0,'无效的工序、部门或负责人')
 for(const r of c.routes)check(modes.includes(r.mode)&&r.steps.length&&r.steps.length<=40&&r.steps.every(s=>by(c.ops,s.op)&&(s.special==null||s.special===''||priceOK(s.special)))&&(r.mode!==modes[1]||priceOK(r.price)),'工艺路线或计价无效')
 for(const p of c.products){
  const r=by(c.routes,p.routeId)
  check(r&&unitOptions.includes(p.unit)&&lookup(p,r).length&&lookup(p,r).every(v=>by(c.ops,v)),'产品引用无效路线或工序')
  const refs=new Set()
  for(const l of p.bom){
   const m=by(c.materials,l.mat),ref=JSON.stringify([l.mat,l.use])
   check(m&&m.unit===l.unit&&m.name===l.name&&lookup(p,r).includes(l.use)&&via.includes(l.via)&&bases.includes(l.basis)&&priceOK(l.factor)&&+l.factor>0&&!refs.has(ref),'请先检查产品 '+p.sku+' 的材料、重复用料和工序关联')
   refs.add(ref)
  }
 }
}
function dispatch(x,c,p,f,d){
 check(!x.stage&&methods.includes(f.method)&&date(f.by)&&text(f.quality,1500)&&f.review,'订单状态、计划日期、验收要求或复核有误')
 const method=f.method,self=method==='自制',who=only(d.owner,'dept person')
 if(['采购','外协'].includes(method))check(text(f.supplier),'需指定供应商或外协厂')
 if(!self)check(owner(c,who),'负责人不属于所选部门')
 Object.assign(x,{method,by:f.by,color:f.quality,late:f.by>x.due,stage:1,vendor:['采购','外协'].includes(method)?f.supplier:'',team:who.dept+' · '+who.person})
 if(method==='采购')x.buyer=who.person
 if(self){
  const r=by(c.routes,f.pmcRoute)
  check(r&&d.steps.length>0&&d.steps.length<=40&&d.materials.length<=150,'请检查路线和工序数量')
  const match=d.steps.length===r.steps.length&&r.steps.every((s,i)=>s.op===d.steps[i].code)
  const steps=d.steps.map((s,i)=>{
   const op=by(c.ops,s.code),step=match?r.steps[i]:{},custom=p.opPrices?.find(z=>z.code===s.code)?.price
   check(op&&owner(c,s),'工序或负责人无效')
   const rate=priceOK(custom)?custom:priceOK(step.special)?step.special:op.rate
   return {...op,dept:s.dept,person:s.person,team:s.dept+' · '+s.person,rate,
    origin:priceOK(custom)?'产品专价':priceOK(step.special)?'路线专价':'工序基价',factor:step.factor??op.factor,basis:step.basis||op.basis}
  })
  const refs=new Set(),input=x.qty+x.k*x.loss
  const materials=d.materials.map(line=>{
   let l=only(line,'mat factor whole via dept person at basis offset')
   const m=by(c.materials,l.mat),ref=JSON.stringify([l.mat,l.at])
   check(m&&qty(l.at)&&steps[l.at]&&owner(c,l)&&via.includes(l.via)&&bases.includes(l.basis)&&!refs.has(ref),'请检查重复材料、使用工序和负责人')
   refs.add(ref)
   Object.assign(l,only(m,'name spec unit rate'),{use:steps[l.at].code,received:0,accepted:0})
   l.gross=lineCost(l,{input,qty:x.qty}).count
   if(l.via!=='外购')l.offset=0
   check(priceOK(l.gross)&&l.gross>0&&priceOK(l.offset)&&+l.offset<=l.gross,'请检查材料用量和已落实量')
   l.need=+(l.gross-l.offset).toFixed(7)
   return l
  })
  const route=match?r:{code:r.code,name:r.name+'（本单调整）',version:r.version,mode:modes[0],unit:x.unit,factor:1,basis:bases[0],steps:steps.map(s=>({op:s.code}))}
  x.rates={...only(x,'product sku qty unit method'),input,source:'下发时的计价版本',ops:steps,route,materials:structuredClone(materials),sale:priceOK(x.price)?x.price:p.price,extra:0,goal:30,limit:'',exempt:false,sourceRate:''}
  check(compute(x.rates).rows.every(l=>l.amount!=null),'工价不完整，请补齐后下发')
  Object.assign(x,{assignments:steps,route:steps.map(s=>s.name),teams:steps.map(s=>s.team),team:steps[0].team,supplies:materials})
 }
 x.jobs=groupJobs(method,x.assignments,x.supplies,who,x.id)
 return 'PMC 下发 '+x.jobs.length+' 张部门子单'
}
const rights={sales:[1],plan:[2],report:[3],issue:[2,3],supply:[4,6],buy:[4],outside:[2,4],stock:[6],qc:[5],ship:[6],sign:[1,6],follow:[1],budget:[1,2]}
export function processOrder({x,command:d,user,c,id,today,savePhotos,lotBusy}){
 const {action:a,f}=d
 check(Object.hasOwn(rights,a)&&(!user.role||rights[a].includes(user.role)),'当前岗位无权办理该操作',403)
 const p=c.products.find(p=>p.sku===(a==='sales'?f.saleCatalog:x?.sku))
 const assigned=l=>check(!user.role||user.role===2||!l||(user.name===l.person&&user.dept===l.dept),'请由该任务的指定负责人办理',403)
 let msg,record={}
 if(a==='sales'){
  const k=+f.k,u=+f.u,loss=+f.loss
  check(!x?.stage&&p&&date(f.due)&&text(f.client)&&text(f.owner)&&[k,u,loss,k*(u+loss)].every(qty)&&k&&k<=100&&u&&(f.price===''||priceOK(f.price)),'请核对产品、数量、交期及单价')
  check(!x?.special||(x.sku===p.sku&&k===x.k&&u===x.u),'样单产品与数量不可变更')
  if(user.role===1)check((!x||x.owner===user.name)&&f.owner===user.name,'只能维护自己的销售单',403)
  msg=x?'更新待审销售订单':'销售提交，等待 PMC 拆单'
  x??={id,created:today,stage:0,step:0,done:0,method:'自制',log:[],team:'待分配'}
  Object.assign(x,{product:p.name,sku:p.sku,unit:p.unit,qty:k*u,k,u,loss,customer:f.client,...only(f,'owner price address note due'),photos:savePhotos(d.photos,x),route:lookup(p,by(c.routes,p.routeId)).map(v=>by(c.ops,v).name)})
 }else{
  check(x,'订单不存在',404)
  const before=x.stage,normal=before===1,manufacture=normal&&x.method==='自制'
  if(a==='plan')msg=dispatch(x,c,p,f,d)
  if(a==='report'||a==='issue'){
   check(manufacture,'当前工序不可办理')
   assigned(x.assignments?.[x.step])
   if(a==='issue'){
    check(text(f.issue,2000))
    msg=(x.hold?'恢复：':'暂停：')+f.issue
    x.hold=x.hold?'':f.issue
   }else{
    const g=+f.good,b=+f.bad,t=target(x)
    check(!x.hold&&!x.supplies?.some(l=>l.at<=x.step&&l.accepted<l.need)&&!(x.item&&x.step>=x.at&&(x.accepted||0)<x.need),'暂停或缺料，不能报工')
    check(qty(g)&&qty(b)&&g+b>0&&x.done+g+b<=t&&(!b||text(f.why,2000)),'报工数量或不良原因无效')
    record={step:x.step,good:g,bad:b,why:f.why}
    msg=x.route[x.step]+' 合格 '+g+'，待返工 '+b+' '+f.why+postCost(x,g)
    x.done+=g;x.rework=Math.max(0,(x.rework||0)-g)+b
    if(x.done===t){x.done=0;x.rework=0;x.step++;if(x.step===x.route.length)x.stage=2;else x.team=x.teams?.[x.step]||x.route[x.step]}
   }
  }
  if(a==='supply'||a==='buy'){
   const line=a==='supply',l=line?x.supplies?.[d.index]:x
   check(normal&&l&&(line?manufacture:x.method==='采购'||x.item),'当前不可收货')
   const buy=!line||l.via==='外购',required=line?l.need:x.method==='采购'?x.qty:x.need
   check(!user.role||user.role===(buy?4:6),'供料岗位不匹配',403)
   assigned(line?l:x.jobs?.[0])
   check(buy?text(f.vendor)&&date(f.eta)&&(f.cost===''||priceOK(f.cost)):text(f.voucher),'缺少供应商、承诺日期或备料凭证')
   if(buy)Object.assign(l,only(f,'vendor eta cost'))
   const got=buy?+f.arrival:+f.accept,pass=line||x.item?+f.accept:0
   if(!d.only){
    check(priceOK(got)&&priceOK(pass)&&got+pass>0&&(line||qty(got)&&qty(pass)),'数量无效')
    l.received=+((l.received||0)+got).toFixed(7);l.accepted=+((l.accepted||0)+pass).toFixed(7)
    check(l.accepted<=l.received&&l.received<=required,'验收不能超过实收，实收不能超过需求')
    if(!line&&!x.item&&l.received===required)x.stage=2
   }else check(buy)
   record={index:d.index,only:d.only,...only(f,'receipt voucher vendor eta cost arrival accept')}
   msg=(l.name||x.product)+(d.only?' 更新承诺 '+f.eta:' 实收 '+l.received+(line?'，已确认 '+l.accepted:''))+' '+(buy?f.vendor:f.voucher)
  }
  if(a==='outside'){
   const s=+f.sent,r=+f.received
   assigned(x.jobs?.[0])
   check(normal&&x.method==='外协'&&qty(s)&&qty(r)&&s+r>0&&text(f.batch))
   x.sent=(x.sent||0)+s;x.received=(x.received||0)+r
   check(x.received<=x.sent&&x.sent<=x.qty)
   if(x.received===x.qty)x.stage=2
   msg=f.batch+' 外发 '+s+'，回厂 '+r
  }
  if(a==='stock'){
   assigned(x.jobs?.[0])
   check(normal&&x.method==='现货'&&qty(+f.avail)&&+f.avail>=x.qty&&text(f.lot)&&!lotBusy(f.lot),'库存不足或批号已占用')
   x.lot=f.lot;x.stage=2;msg='锁定批次 '+x.lot
  }
  if(a==='qc'){
   const count=+f.pass,total=(x.passed||0)+count
   check(before===2&&qty(count)&&total<=x.qty&&text(f.batch)&&(total===x.qty||text(f.reason,2000)),'请核对放行数、批号和未放行原因')
   x.passed=total;if(total===x.qty)x.stage=3
   record=only(f,'batch pass reason')
   msg=f.batch+' 放行 '+count+'，待复验 '+(x.qty-total)+' '+f.reason
  }
  if(a==='ship'){
   const count=+f.ship
   check([2,3].includes(before)&&qty(count)&&count>0&&(x.shipped||0)+count<=(x.passed||0)&&text(f.addr,500)&&text(f.track)&&text(f.carrier)&&f.shipOK,'超出可发数量或收件信息未确认')
   x.address=f.addr;x.track=f.track;x.shipped=(x.shipped||0)+count
   if(x.shipped===x.qty)x.stage=4
   record=only(f,'ship addr carrier track')
   msg=f.carrier+' '+x.track+' 发货 '+count
  }
  if(a==='sign'){check(before===4&&text(f.proof));x.stage=5;msg='全部签收 '+f.proof}
  if(a==='follow'){
   check(text(f.feedback,3000)&&(!d.end||before===5))
   if(d.end)x.stage=6
   record=only(f,'channel feedback nextDate')
   msg=f.channel+'跟进 '+f.feedback+(f.nextDate?' 下次联系 '+f.nextDate:'')+(d.end?' 已结案':'')
  }
  if(a==='budget'){
   const b=d.data
   check(b.id===x.id&&b.qty===x.qty&&b.input===x.qty+x.k*x.loss&&methods.includes(b.method)&&b.unit===(x.unit||'件')&&Array.isArray(b.ops)&&Array.isArray(b.materials))
   const result=compute(b)
   check(priceOK(result.cost)&&priceOK(result.quote),'请补齐预算资料')
   x.budgets??=[]
   const v=x.budgets.length+1
   x.budgets.push({v,data:b,result,when:new Date().toLocaleString('zh-CN')})
   msg='保存预算 V'+v+' · 成本 '+result.cost+' 元'
  }
 }
 check(msg,'订单状态不支持该操作')
 return {x,msg,record}
}
