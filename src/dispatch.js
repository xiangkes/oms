const sources=['外购','库存','客供']
const typeNames=['生产','外购','备料','外协','现货']
const entry=name=>cat().materials.find(l=>l.code===name)
function dept(name){return cat().departments.find(d=>d.name===name)}
function defaultAssignment(k){let d=cat().departments[k];return {dept:d.name,person:d.members[0]}}
function reloadPerson(key){
 let d=dept(val(key+'Dept'))
 $('#'+key+'Person').innerHTML=(d?.members||[]).map(m=>'<option>'+h(m)+'</option>').join('')
}
function ownerControls(key,line,onchange=''){
 return [drop(key+'Dept',cat().departments.map(d=>d.name),line.dept,"reloadPerson('"+key+"');"+onchange),drop(key+'Person',dept(line.dept)?.members||[],line.person,onchange)]
}
const readOwner=k=>({dept:val(k+'Dept'),person:val(k+'Person')})
const goodOwner=l=>dept(l.dept)?.members.includes(l.person)
const ownerName=l=>l.dept+' · '+l.person
function extraView(){
 if(view===18)return jobList()
 let mat=view===16
 let rows=mat?cat().materials.map((m,i)=>[h(m.code),h(m.name),h(m.spec),h(m.unit),priceOK(m.rate)?m.rate:'待核',btn('编辑','editMaterial('+i+')','Pencil','link')]):cat().departments.map((d,i)=>[h(d.name),h(d.members.join('、')),btn('维护成员','editDept('+i+')','Pencil','link')])
 return '<section class="panel catalog"><div class="bar"><h2>'+menu[view][0]+'</h2><div class="search">'+ic('Search')+'<input placeholder="查找资料" oninput="filterCatalog(this.value)"></div></div>'+dataTable(mat?['材料编码','材料名称','规格','单位','参考价（元）','操作']:['部门','负责人','操作'],rows)+'</section>'
}
function editMaterial(i=-1){
 let m=cat().materials[i]||{unit:'件'}
 modal(i<0?'新增材料':'材料档案',fields(field('materialCode','编码',m.code,'text',i<0?'':'readonly'),field('materialName','材料名称',m.name),field('materialSpec','规格型号',m.spec),select('materialUnit','计量单位',unitOptions,m.unit),numberField('materialRate','参考单价（元）',m.rate)),btn('取消','closeModal()')+ok('保存材料','storeMaterial('+i+')'))
}
function storeMaterial(i){
 let m={code:val('materialCode'),name:val('materialName'),spec:val('materialSpec'),unit:val('materialUnit'),rate:val('materialRate')}
 if(!m.code||!m.name||m.rate!==''&&!priceOK(m.rate)||cat().materials.some((o,j)=>i!==j&&o.code===m.code))return tip('请检查唯一编码、名称和单价')
 let refs=cat().products.flatMap(p=>p.bom).filter(l=>l.mat===m.code)
 if(refs.length&&cat().materials[i].unit!==m.unit)return tip('材料已被产品引用，切换单位请新建编码')
 cat().materials[i<0?cat().materials.length:i]=m
 refs.forEach(l=>Object.assign(l,{name:m.name,spec:m.spec,rate:m.rate}))
 persistCatalog()
}
function editDept(i=-1){
 let d=cat().departments[i]
 modal(d?'维护成员':'新增部门',field('department','部门名称',d?.name,'text',d?'readonly':'')+area('members','负责人名单（每行一位，同名人员请附工号）',d?.members.join('\n')),btn('取消','closeModal()')+ok('保存名单','storeDept('+i+')'))
}
function storeDept(i){
 let name=val('department'),members=[...new Set(val('members').split('\n').map(v=>v.trim()).filter(Boolean))]
 if(!name||!members.length||i<0&&dept(name))return tip('请检查部门名称与负责人')
 if(cat().ops.some(o=>o.dept===name&&!members.includes(o.person)))return tip('成员仍被工序引用，请先调整工序负责人')
 cat().departments[i<0?cat().departments.length:i]={name,members};persistCatalog()
}
let linkedSteps=[]
function getRouteSteps(p,r){
 return p?.routeId===r.code&&p.customOps?.length?p.customOps:r.steps.map(s=>s.op)
}
function useOps(codes){return codes.map(code=>byCode(cat().ops,code)).filter(Boolean)}
function productSteps(reset=false){
 if(reset){materialsDraft=readMaterials();linkedSteps=byCode(cat().routes,val('pRoute'))?.steps.map(s=>s.op)||[]}
 $('#linkedOps').innerHTML=linkedSteps.map((code,i)=>'<div>'+pickList('linked'+i,cat().ops,code,'changeLink('+i+',1)')+btn('','changeLink('+i+',0)','X','plain','aria-label="移除关联工序"')+'</div>').join('')
 showMaterials()
}
function changeLink(i,action){
 materialsDraft=readMaterials()
 if(i<0)linkedSteps.push('')
 else if(!action)linkedSteps.splice(i,1)
 else linkedSteps[i]=val('linked'+i)
 productSteps()
}
function showMaterials(){
 $('#materials').innerHTML=dataTable(['材料档案','单位 / 参考价','使用工序','来源','计量基数','单耗','取整',''],materialsDraft.map((l,i)=>{
 let m=entry(l.mat)
 return [pickList('mn'+i,cat().materials,l.mat,'changeMaterial('+i+',true)'),m?h(m.unit)+' / '+(priceOK(m.rate)?m.rate:'待核'):'—',pickList('use'+i,useOps(linkedSteps),l.use),drop('via'+i,sources,l.via),drop('mb'+i,bases,l.basis),amountField('mf'+i,l.factor),'<input type="checkbox" id="mw'+i+'" '+(l.whole?'checked':'')+'>',btn('','changeMaterial('+i+')','X','plain','aria-label="移除物料"')]
 }))
}
function readMaterials(){return materialsDraft.map((_,i)=>{let m=entry(val('mn'+i));return {mat:m?.code,name:m?.name,spec:m?.spec,unit:m?.unit,rate:m?.rate,basis:val('mb'+i),factor:qty('mf'+i),whole:$('#mw'+i).checked,use:val('use'+i),via:val('via'+i)}})}
function changeMaterial(i,replace=false){materialsDraft=readMaterials();if(i<0)materialsDraft.push({basis:bases[0],factor:1,via:'外购'});else if(!replace)materialsDraft.splice(i,1);showMaterials()}
function checkProductLinks(p){
 let r=byCode(cat().routes,p.routeId)
 if(!r||!linkedSteps.length||linkedSteps.length>40||useOps(linkedSteps).length!==linkedSteps.length)return '请从档案选择路线和 1 至 40 道工序'
 if(p.bom.some(l=>!entry(l.mat)||!linkedSteps.includes(l.use)))return '请为每项材料选择材料档案与对应工序'
 if(JSON.stringify(linkedSteps)!==JSON.stringify(r.steps.map(s=>s.op)))p.customOps=[...linkedSteps]
}
function opRows(r,p,codes=getRouteSteps(p,r)){
 if(JSON.stringify(codes)===JSON.stringify(r.steps.map(s=>s.op)))return expanded(r,p)
 return codes.map(code=>{let op=byCode(cat().ops,code),v=p?.opPrices?.find(v=>v.code===code)
 return {...op,rate:v?.price??op.rate,origin:v?'产品专价':'工序基价'}})
}
function syncSaleProduct(x,editing){
 let p=cat().products.find(p=>x.sku?p.sku===x.sku:p.name===x.product)
 $('#saleCatalog').value=p?.sku||''
 if(p){let note=val('note'),price=val('price');applyProduct();if(note)$('#note').value=note;if(editing||price)$('#price').value=price}
 else{for(let k of ['product','sku','saleUnit'])$('#'+k).value=''}
}
let pmSteps=[],pmMats=[],pmMethod=''
function plan(s={}){
 let x=cur(),p=findProduct(x),r=productRoute(x)
 if(![0,2].includes(role))return tip('请由 PMC 完善资料并下发')
 if(!p||!r)return tip('请先完善该产品的档案和默认路线')
 pmMethod=s.method||x.method
 if(!['自制','采购','现货','外协'].includes(pmMethod))pmMethod='自制'
 pmMats=p.bom.map(l=>({...copyObj(l),offset:'',...defaultAssignment(l.via==='外购'?7:8)}))
 let rec=Array.isArray(s.route)?s.route.map(v=>cat().ops.find(o=>o.name===v||o.code===v)?.code):[]
 let useAI=rec.length&&rec.length<=40&&rec.every(Boolean)
 if(Array.isArray(s.materials))for(let l of pmMats){
 let advice=s.materials.find(v=>v&&v.mat===l.mat&&v.use===l.use)
 if(advice&&sources.includes(advice.via))Object.assign(l,{via:advice.via},defaultAssignment(advice.via==='外购'?7:8))
 }
 pmSteps=useOps(useAI?rec:getRouteSteps(p,r))
 modal('PMC 完善资料与拆单 · '+id(x),
 metrics(kv('产品',x.product),kv('产品编码',x.sku),kv('应交',x.qty+' '+unitOf(x)),kv('投产',total(x)+' '+unitOf(x)))+photoStrip(x)+
 (rec.length?box(useAI?'已匹配 AI 建议的工序编码，请检查材料来源和使用工序。':'部分 AI 工序不在档案中，保留产品默认路线。',!useAI):'')+
 '<div class="flex jump">'+[['#opRows','工序与派工'],['#pmMats','材料安排'],['#assignmentPreview','分单预览']].map(([dest,label])=>btn(label,"$('"+dest+"').scrollIntoView({block:'start'})",'','link')).join('')+'</div>'+
 fields(select('method','成品来源',['自制','采购','外协','现货'],pmMethod),field('by','计划完成日',x.due,'date'),field('quality','图样、颜色及验收标准',s.color||(x.special?'':x.note)),field('supplier','供应商或外协厂'))+
 '<div id="self"><label>工艺路线'+pickList('pmcRoute',cat().routes,r.code,'switchRoute()')+'</label><div id="pmcRates"></div>'+
 '<div class="bar"><h3>工序与派工</h3>'+btn('增加工序','editStep(-1,0)','Plus','link')+'</div><div id="opRows"></div>'+
 '<div class="bar"><h3>材料与供料安排</h3>'+btn('增加材料','editSupply(-1)','Plus','link')+'</div><div id="pmMats"></div><small>外购缺口 = 需求量减去本单已落实数量。库存、客供由指定人员确认备料。</small></div>'+
 '<div id="otherOwner"></div><h3>分单预览</h3><div id="assignmentPreview"></div>'+
 (x.special?box('钢色、板材出数及库存为演示假设，请按原图核对后再下发。',true)+btn('填入模拟确认结果','examplePlan()','WandSparkles','link'):'')+
 '<label class="consent"><input type="checkbox" id="review">已核对图样、用量、排期和负责人</label>',
 back()+btn('从 AI 导入','exchange("plan")','Sparkles')+ok('确认下发','publish()'),true)
 widen()
 $('#method').onchange=methodChange
 renderSteps();methodChange()
}
function widen(){$('.modal').classList.add('dispatchModal')}
function methodChange(){
 let self=val('method')==='自制',m=val('method')
 $('#self').hidden=!self;$('.jump').hidden=!self;$('#supplier').parentElement.hidden=!['采购','外协'].includes(m)
 $('#otherOwner').innerHTML=self?'':fields(...ownerControls('other',defaultAssignment(m==='采购'?7:m==='现货'?8:9),'previewJobs()').map((s,i)=>'<label>'+['执行部门','负责人'][i]+s+'</label>'))
 previewJobs()
}
function switchRoute(){
 let r=byCode(cat().routes,val('pmcRoute'))
 pmSteps=r?useOps(getRouteSteps(findProduct(cur()),r)):[]
 pmMats.forEach(l=>l.uid='')
 renderSteps()
}
function editStep(i,d){
 if(i<0)pmSteps.push({code:'',...defaultAssignment(6)})
 else if(!d)pmSteps.splice(i,1)
 else [pmSteps[i],pmSteps[i+d]]=[pmSteps[i+d],pmSteps[i]]
 renderSteps()
}
function renderSteps(){
 pmSteps=pmSteps.map(l=>({...l,uid:l.uid||crypto.randomUUID()}))
 const r=byCode(cat().routes,val('pmcRoute')),p=findProduct(cur())
 const rates=r&&pmSteps.every(o=>o.code)?opRows(r,p,pmSteps.map(o=>o.code)):[]
 $('#opRows').innerHTML=dataTable(['顺序','生产工序','工价 / 单位','执行部门','负责人','操作'],pmSteps.map((l,i)=>[i+1,pickList('process'+i,cat().ops,l.code,'changeProcess('+i+')'),rates[i]?h((priceOK(rates[i].rate)?rates[i].rate:'待核')+' 元 / '+rates[i].unit):'—',...ownerControls('staff'+i,l,'previewJobs()'),'<div class="flex">'+btn('上移','editStep('+i+',-1)','','link',i?'':'disabled')+btn('下移','editStep('+i+',1)','','link',i===pmSteps.length-1?'disabled':'')+btn('','editStep('+i+',0)','X','plain','aria-label="移除工序"')+'</div>']))
 renderSupplies()
}
function changeProcess(i){let o=byCode(cat().ops,val('process'+i));pmSteps[i]={...o,uid:pmSteps[i].uid,code:o?.code||'',...(!o?defaultAssignment(6):{})};renderSteps()}
function editSupply(i){
 if(i<0)pmMats.push({mat:'',basis:bases[0],factor:1,via:'外购',offset:'',...defaultAssignment(7)})
 else pmMats.splice(i,1)
 renderSupplies()
}
function setSupply(i,via){
 let l=pmMats[i]
 if(via){l.via=val('src'+i);l.offset='';Object.assign(l,defaultAssignment(l.via==='外购'?7:8))}
 else{l.mat=val('material'+i);l.offset='';l.factor=1;l.whole=false}
 renderSupplies()
}
function renderSupplies(){
 let ops=pmSteps.map((l,i)=>({code:l.uid,name:(i+1)+' · '+(l.name||'待选择')}))
 $('#pmMats').innerHTML=pmMats.map((l,i)=>{
 if(!l.uid&&l.use)l.uid=pmSteps.find(o=>o.code===l.use)?.uid
 return `<div class="supply"><div class="supplyHead">${pickList('material'+i,cat().materials,l.mat,'setSupply('+i+',false)','请选择材料')}<b id="need${i}"></b>${btn('移除','editSupply('+i+')','','link')}</div><div class="supplyFields">
 <label>使用工序${dropKey('useStep'+i,ops,l.uid)}</label><label>计量基数${drop('base'+i,bases,l.basis,'previewJobs()')}</label>
 <label>单耗${amountField('per'+i,l.factor,'oninput="previewJobs()"')}</label>
 <label>来源${drop('src'+i,sources,l.via,'setSupply('+i+',true)')}</label>
 <label>已落实量${amountField('offset'+i,l.offset,l.via==='外购'?'oninput="previewJobs()"':'disabled')}</label>
 ${ownerControls('mat'+i,l,'previewJobs()').map((s,j)=>'<label>'+['部门','负责人'][j]+s+'</label>').join('')}</div>
 <label class="consent"><input type="checkbox" id="whole${i}" onchange="previewJobs()" ${l.whole?'checked':''}>用量向上取整</label></div>`
 }).join('')||box('此产品尚无材料清单，可从材料档案添加。')
 previewJobs()
}
function dropKey(key,items,v){
 return '<select id="'+key+'" onchange="previewJobs()"><option value="">请选择</option>'+items.map(o=>'<option value="'+h(o.code)+'" '+(o.code===v?'selected':'')+'>'+h(o.name)+'</option>').join('')+'</select>'
}
function examplePlan(){
 $('#quality').value='模拟确认：每款钛金、钢色抹黑各 90 件，按样验收'
 pmMats.forEach((l,i)=>{if(l.via==='外购')$('#offset'+i).value=l.mat==='MAT-002'?240:0})
 previewJobs()
}
function describeJob(j,steps,mats){
 return j.steps.length?j.steps.map(i=>(i+1)+'. '+(steps[i].name||'待选')).join('、'):j.lines.length?j.lines.map(i=>mats[i].name+' '+n(mats[i].need)+' '+mats[i].unit).join('、'):'整单'
}
function previewJobs(){
 let method=val('method'),x=cur(),err='',owner=readOwner('other')
 if(!$('#assignmentPreview'))return
 if($('#review')&&document.activeElement?.id!=='review')$('#review').checked=false
 if(method==='自制'){
 pmSteps.forEach((o,i)=>Object.assign(o,readOwner('staff'+i)))
 let r=byCode(cat().routes,val('pmcRoute')),match=r&&JSON.stringify(r.steps.map(s=>s.op))===JSON.stringify(pmSteps.map(o=>o.code))
 $('#pmcRates').innerHTML=box(!r?'请选择路线':match?'V'+r.version+' · '+r.mode+(r.mode===modes[1]?' '+r.price+' 元 / '+r.unit+'，以下工价仅供参考。':'，按档案带入责任部门和负责人。'):'本单工序与标准路线不同，改用产品专价或工序基价，取消原路线包价。')
 if(!r||!pmSteps.length||pmSteps.length>40||pmSteps.some(l=>!byCode(cat().ops,l.code)||!goodOwner(l)))err='请选择路线、工序（1 至 40 道）和对应负责人'
 let refs=new Set()
 pmMats.forEach((l,i)=>{
 let m=entry(l.mat),factor=qty('per'+i),offset=val('offset'+i),uid=val('useStep'+i)
 let at=pmSteps.findIndex(o=>o.uid===uid)
 Object.assign(l,readOwner('mat'+i),{name:m?.name||'待选',unit:m?.unit||'',rate:m?.rate,spec:m?.spec,basis:val('base'+i),whole:$('#whole'+i).checked,factor,uid,at,use:pmSteps[at]?.code,offset})
 let gross=lineCost(l,{input:total(x),qty:x.qty}).count
 let pending=l.via==='外购'&&!priceOK(offset)
 let need=pending?null:Math.max(0,Number((gross-Number(offset)).toFixed(7)))
 Object.assign(l,{gross,need,received:0,accepted:0})
 $('#need'+i).textContent='需求 '+(gross??'待核')+' '+l.unit+(m?'　参考价 '+(priceOK(m.rate)?m.rate+' 元 / '+l.unit:'待核'):'')+(l.via==='外购'?'　净购 '+(need??'待核'):'')
 let ref=JSON.stringify([uid,l.mat])
 if(refs.has(ref))err='同一工序存在重复材料，请合并用量'
 refs.add(ref)
 if(!m||!pmSteps[at]?.code||!goodOwner(l)||!priceOK(gross)||!(gross>0)||pending||Number(offset)>gross)err='请核对材料、使用工序、用量、负责人及已落实量（无抵扣填 0）'
 })
 }else if(!goodOwner(owner))err='请确认部门和负责人'
 let jobs=groupJobs(method,pmSteps,pmMats,owner,x.id)
 $('#assignmentPreview').innerHTML=(err?box(err,true):'')+jobTable(jobs,pmSteps,pmMats)
 return {jobs,err,owner}
}
function jobTable(jobs,steps,mats,x){
 return dataTable(['子单编号','部门 / 负责人','合并明细',x?'进度 / 办理':'任务类型'],jobs.map((j,i)=>['<b>'+h(j.no)+'</b>',h(j.dept)+'<small>'+h(j.person)+'</small>','<div class="taskText">'+h(describeJob(j,steps,mats))+'</div>',x?jobAction(x,j,i)+taskPrint(j,i):j.kind]))
}
function publish(){
 let checked=$('#review').checked,x=cur(),method=val('method'),data=previewJobs()
 $('#review').checked=checked
 if(data.err)return tip(data.err)
 if(!val('by')||!val('quality')||!checked)return tip('请补齐日期、验收要求并勾选复核')
 if(['采购','外协'].includes(method)&&!val('supplier'))return tip('请填写供应商或外协厂')
 submit('plan',{owner:data.owner,steps:pmSteps,materials:pmMats})
}
const blocker=x=>x.supplies?.find(l=>l.at<=x.step&&l.accepted<l.need)
const purchasing=x=>x.supplies?.filter(l=>l.via==='外购'&&l.need>0)||[]
function groupState(x,j){
 if(j.steps.length)return j.steps.every(i=>i<x.step)?'已完成':j.steps.includes(x.step)?dep(x)||x.hold?'待处理':'报工':'待前序'
 if(j.lines.length)return j.lines.every(i=>x.supplies[i].accepted===x.supplies[i].need)?'已齐套':'跟进材料'
 return x.stage===1?actionName(x):'已完成'
}
function taskPrint(j,i,k){
 return ['生产','外购'].includes(j.kind)?btn('打印',(k===undefined?'':'selected='+k+';')+'printView('+(j.kind==='生产'?1:2)+','+i+')','Printer','link'):''
}
const personalRole=()=>[3,4,6].includes(role)
function myTask(j){
 if(!personalRole())return true
 return j.dept===db.user.dept&&j.person===db.user.name&&({生产:3,外购:4,备料:6,现货:6,外协:4})[j.kind]===role
}
function jobAction(x,j,i){
 let state=groupState(x,j)
 if(['已完成','已齐套','待前序'].includes(state)||!myTask(j)||role===1||role===5)return h(state)
 return btn(state,'selected='+orders().indexOf(x)+';openJob('+i+')','','link')
}
function openJob(i){
 let x=cur(),j=x.jobs[i]
 if(j.lines.length)return supplyPanel(j.lines)
 if(j.steps.length&&!j.steps.includes(x.step))return detail(selected)
 next()
}
function taskDetail(k,i){
 selected=k
 let x=cur(),j=x.jobs[i],work=j.steps.length>0
 let detailRows=work?dataTable(['工序','处理进度','关联材料'],j.steps.map(s=>[h((s+1)+' · '+x.route[s]),s<x.step?'已完成':s===x.step?(blocker(x)?'待备料':x.hold?'暂停':x.done+' / '+target(x)):'待前序',h(x.supplies.filter(l=>l.at===s).map(l=>l.name+' '+l.gross+l.unit).join('、')||'—')])):
 j.lines.length?dataTable(['材料','使用工序','需求','已确认'],j.lines.map(i=>{let l=x.supplies[i];return [h(l.name),h(x.route[l.at]),h(l.need+' '+l.unit),l.accepted]})):box('整单执行 · '+actionName(x))
 modal(j.kind+'子单 · '+j.no,metrics(kv('销售订单',id(x)),kv('产品',x.product),kv('执行部门',j.dept),kv('负责人',j.person))+photoStrip(x)+box('计划完成 '+x.by+'　'+x.color)+detailRows,btn('销售单详情','detail(selected)')+taskPrint(j,i)+jobAction(x,j,i),true)
}
function assignedOrders(){
 let kind=view===3?'生产':'外购',rows=[]
 orders().forEach((x,k)=>{
 if(!active(x)||filter&&filter!==status(x))return
 const head=[id(x),x.customer,x.product,x.sku]
 const matches=values=>head.concat(values).join(' ').toLowerCase().includes(term.toLowerCase())
 if(!x.jobs){
 let code=view===3?mo(x):po(x)
 if(!matches([code,x.team,x.item]))return
 rows.push([btn(code,'detail('+k+')','','link')+'<small>'+id(x)+'</small>',h(x.product)+'<small>'+h(x.customer)+'</small>',h(view===3?x.team:x.buyer||'待指派'),x.stage?view===3?h(proc(x)||'已完成'):h(x.item||x.product):'待 PMC 核定',badge(x),h(x.due),btn('查看','detail('+k+')','','link')]);return
 }
 x.jobs.forEach((j,i)=>{
 if(j.kind!==kind||!myTask(j))return
 let lines=describeJob(j,x.assignments,x.supplies)
 if(!matches([mo(x),j.no,j.dept,j.person,lines]))return
 let state=groupState(x,j),finished=['已齐套','已完成'].includes(state)
 let desc=j.lines.length?j.lines.map(a=>{let l=x.supplies[a];return l.name+' '+l.accepted+' / '+l.need+' '+l.unit}).join('、'):j.steps.length?lines:x.product+' '+(x.received||0)+' / '+x.qty+' '+unitOf(x)
 rows.push([btn(j.no,'taskDetail('+k+','+i+')','','link')+'<small>'+id(x)+'</small>',h(x.product)+'<small>'+h(x.customer)+'</small>',h(j.dept)+'<small>'+h(j.person)+'</small>','<div class="taskText">'+h(desc)+'</div>','<span class="pill '+(finished?'green':'blue')+'">'+h(state)+'</span>',h(x.by),btn('查看','taskDetail('+k+','+i+')','','link')+taskPrint(j,i,k)])
 })
 })
 let last=Math.max(1,Math.ceil(rows.length/8));page=Math.min(page,last)
 return (filter?btn('销售单 · '+filter+' ×',"filter='';draw()",'','link'):'')+dataTable(['单号 / 销售单','产品 / 客户','部门 / 负责人',view===3?'负责工序':'品名与进度','办理状态','计划日期','操作'],rows.slice((page-1)*8,page*8))+
 '<div class="bar taskPages"><small>共 '+rows.length+' 张</small><div>'+btn('上一页','page--;table()','','link',page===1?'disabled':'')+page+' / '+last+btn('下一页','page++;table()','','link',page===last?'disabled':'')+'</div></div>'
}
function jobList(){
 const groups=orders().flatMap((x,k)=>(x.jobs||[]).map((j,i)=>[x,k,j,i])).filter(([, ,j])=>myTask(j))
 return '<section class="panel catalog"><div class="bar"><h2>已派任务　'+groups.length+'</h2><div class="search">'+ic('Search')+'<input placeholder="搜索单号、部门或负责人" oninput="filterCatalog(this.value)"></div></div>'+
 (groups.length?dataTable(['子单 / 销售单','类型','部门 / 负责人','工作内容','原图','办理'],groups.map(([x,k,j,i])=>[btn(j.no,'taskDetail('+k+','+i+')','','link')+'<small>'+id(x)+'</small>',j.kind,h(j.dept)+'<small>'+h(j.person)+'</small>','<div class="taskText">'+h(describeJob(j,x.assignments,x.supplies))+'</div>',pictures(x).length?btn('查看 '+pictures(x).length+' 张','taskDetail('+k+','+i+')','','link'):'无',jobAction(x,j,i)+taskPrint(j,i,k)])):'<div class="empty">当前没有已派任务。</div>')+'</section>'
}
function supplyPanel(indices){
 let x=cur(),ls=indices||x.supplies.map((l,i)=>i)
 modal('材料跟进 · '+id(x),photoStrip(x)+dataTable(['供料与材料','工序','负责人','需求 / 待办','已确认','操作'],ls.map(i=>{
 let l=x.supplies[i];return [h(l.via+' · '+l.name),h(x.route[l.at]),h(l.person),l.gross+' / '+l.need+' '+h(l.unit),l.accepted,l.accepted<l.need?btn(l.via==='外购'?'到货验收':'确认备料','supplyEdit('+i+')','','link'):'已齐套']
 })),back()+btn('外购单预览','printView(2)','Printer'),true)
}
function supplyEdit(i){
 let x=cur(),l=x.supplies[i],buy=l.via==='外购'
 modal(l.name+' · '+l.via,photoStrip(x)+metrics(kv('责任人',l.person),kv('需用工序',x.route[l.at]),kv('待落实',n(l.need-l.accepted)+' '+l.unit),kv('已收',l.received))+
 (buy?fields(field('vendor','供应商',l.vendor),field('eta','承诺日期',l.eta||x.by,'date'),numberField('cost','采购单价（可空）',l.cost),numberField('arrival','本次实收',r7(l.need-l.received))):field('voucher','领料或客供凭证'))+
 numberField('accept',buy?'本次验收合格':'本次备妥数量',r7(l.need-l.accepted)),back()+(buy?btn('更新承诺','postSupply('+i+',true)'):'')+ok(buy?'确认收货':'确认备妥','postSupply('+i+',false)'))
}
const r7=v=>Number(v.toFixed(7))
function postSupply(i,only){
 let x=cur(),l=x.supplies[i],buy=l.via==='外购',delta=qty('accept'),incr=buy?qty('arrival'):delta
 if(buy?(!val('vendor')||!val('eta')||qty('cost')<0):!val('voucher'))return tip('请填写供料凭证或供应商、承诺日期，并核对单价')
 let a=r7(l.accepted+delta),r=r7(l.received+incr)
 if(!only&&(!priceOK(delta)||!priceOK(incr)||a>r||r>l.need||a===l.accepted&&r===l.received))return tip('数量无效，合格不得超实收，实收不得超需求')
 submit('supply',{index:i,only})

}
