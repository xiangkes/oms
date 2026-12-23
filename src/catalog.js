// 工艺资料和成本核算。销售价、材料价与工价分开维护。
const cat=()=>db.catalog
const findProduct=x=>cat().products.find(p=>p.sku===x.sku)
const byCode=(rows,key)=>rows.find(x=>x.code===key)
function expanded(r,p){
 return r.steps.map(s=>{
 const op=byCode(cat().ops,s.op),special=p?.opPrices?.find(v=>v.code===s.op)?.price
 return {...op,basis:s.basis||op.basis,factor:s.factor??op.factor,rate:priceOK(special)?special:priceOK(s.special)?s.special:op.rate,origin:priceOK(special)?'产品专价':priceOK(s.special)?'路线专价':'工序基价'}
 })
}
const productRoute=x=>byCode(cat().routes,findProduct(x)?.routeId)
function costingPlan(x,r=productRoute(x)){
 let p=findProduct(x)
 return {product:x.product,sku:x.sku,unit:unitOf(x),qty:x.qty,input:total(x),route:r?{...copyObj(r),...(p?.customOps?.length&&p.routeId===r.code?{mode:modes[0],price:''}:{})}:null,
 ops:r?opRows(r,p):[],materials:copyObj(p?.bom||[]),sale:priceOK(x.price)?x.price:p?.price??'',extra:0,goal:30,limit:'',exempt:false,method:x.method,sourceRate:x.cost??''}
}
const catalogLabels=['预算评估','产品档案','工序管理','工艺路线']
function catalogHeader(){
 if(view>=16)return '<div class="heading"><div><h1>'+menu[view][0]+'</h1><p>'+['按材料编码选择，规格、单位和参考价随档案带入','维护派工时可选择的部门和负责人','按销售单、任务类型、部门及负责人合并，保留工序与材料明细'][view-16]+'</p></div>'+[btn('新增材料','editMaterial()','Plus','primary'),btn('新增部门','editDept()','Plus','primary'),btn('PMC 拆单','go(2)','Split','primary')][view-16]+'</div>'
 let name=catalogLabels[view-12]
 let actions=view===12?btn('历史预算','historyBudget()','History')+btn('保存预算版本','saveBudget()','FileCheck2','primary'):btn('新增'+['产品','工序','路线'][view-13],['editProduct()','editOp()','editRoute()'][view-13],'Plus','primary')
 return `<div class="heading"><div><h1>${name}</h1><p>${['按订单核算材料、加工和其他费用，比较目标毛利与试算售价','管理产品规格、标准售价、用料清单和默认路线','按车间维护计价单位、基准工价和用量换算','编排工序与专价，或为整条路线设置独立包价'][view-12]}</p></div><div class="flex">${actions}</div></div>`
}
function dataTable(labels,rows){
 return `<div class="scroll"><table class="costTable"><thead><tr>${labels.map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
}
function catalogView(){
 if(view===12)return budgetHome()
 let headers,rows
 if(view===13){
 headers=['产品名称 / 编码','规格','单位','参考售价（元）','用料','默认工艺路线','操作']
 rows=cat().products.map((p,i)=>['<b>'+h(p.name)+'</b><small>'+h(p.sku)+'</small>',h(p.spec),h(p.unit),priceOK(p.price)?p.price:'待核',p.bom.length+' 项',h(productRoute(p)?.name||'未设置'),btn('编辑','editProduct('+i+')','','link')+btn('开单','newFor('+i+')','','link')])
 }else if(view===14){
 headers=['工序 / 编码','负责岗位','加工方式','计价单位','基准工价（元）','计量基数','系数','操作']
 rows=cat().ops.map((o,i)=>['<b>'+h(o.name)+'</b><small>'+h(o.code)+'</small>',h(o.team),o.kind,o.unit,priceOK(o.rate)?o.rate:'待核',o.basis,o.factor,btn('编辑','editOp('+i+')','','link')])
 }else{
 headers=['路线 / 编码','版本','工序数','计价方式','单位','单价（元）','操作']
 rows=cat().routes.map((r,i)=>['<b>'+h(r.name)+'</b><small>'+h(r.code)+'</small>','V'+r.version,r.steps.length,r.mode,r.unit,r.mode===modes[0]?'按订单折算':r.price,btn('编辑','editRoute('+i+')','','link')+btn('复制','editRoute('+i+',true)','','link')])
 }
 return '<section class="panel catalog"><div class="bar"><h2>'+headers[0].split(' ')[0]+'列表　'+rows.length+'</h2><div class="search">'+ic('Search')+'<input placeholder="输入名称或编码" oninput="filterCatalog(this.value)"></div></div>'+dataTable(headers,rows)+'</section><p>内置工价、材料用量与价格均为试算示例。修改资料不会追溯更新已下发订单与已保存预算。</p>'
}
function filterCatalog(text){all('.catalog tbody tr').forEach(tr=>tr.hidden=!tr.textContent.toLowerCase().includes(text.trim().toLowerCase()))}
const numberField=(key,label,v)=>field(key,label,v,'number','min="0" step="any"')
const drop=(key,values,v,event='')=>'<select aria-label="'+key+'" id="'+key+'" onchange="'+event+'">'+values.map(a=>'<option '+(a===v?'selected':'')+'>'+h(a)+'</option>').join('')+'</select>'
const amountField=(key,v,attr='')=>'<input type="number" min="0" step="any" aria-label="'+key+'" id="'+key+'" value="'+h(v)+'" '+attr+'>'
function pickList(key,items,v,change='',empty='请选择'){
 return '<select id="'+key+'" aria-label="'+key+'" onchange="'+change+'"><option value="">'+empty+'</option>'+items.map(a=>'<option value="'+h(a.code)+'" '+(a.code===v?'selected':'')+'>'+h(a.code+' · '+a.name)+'</option>').join('')+'</select>'
}
async function persistCatalog(){await submit('catalog',{data:cat()})}
function editOp(i=-1){
 let o=cat().ops[i]||{unit:'件',basis:bases[0],factor:1,kind:kinds[0]}
 modal(i<0?'新增工序':'编辑工序',fields(field('opCode','工序编码',o.code,'text',i<0?'':'readonly'),field('opName','工序名称',o.name),...ownerControls('op',o.dept?o:defaultAssignment(6)).map((s,j)=>'<label>'+['部门','负责人'][j]+s+'</label>'),select('opKind','加工方式',kinds,o.kind),select('opUnit','计价单位',unitOptions,o.unit),numberField('opRate','基准工价（元 / 计价单位）',o.rate),select('opBasis','用量基数',bases,o.basis),numberField('opFactor','每基数用量',o.factor))+box('按件时通常填 1。按小时可填每件标准工时。选择每单固定时，填写整单预计工时或批数。空价表示待核，0 表示明确免费。'),btn('取消','closeModal()')+ok('保存工序','storeOp('+i+')'))
}
function storeOp(i){
 let o={code:val('opCode'),name:val('opName'),...readOwner('op'),team:ownerName(readOwner('op')),kind:val('opKind'),unit:val('opUnit'),rate:val('opRate'),basis:val('opBasis'),factor:qty('opFactor')}
 if(!o.code||!o.name||!goodOwner(o)||/[，,、→]/.test(o.name)||!(o.factor>0)||o.rate!==''&&!priceOK(o.rate)||cat().ops.some((p,j)=>i!==j&&(p.code===o.code||p.name===o.name)))return tip('请核对编码和工序名称唯一、岗位非空、用量为正且价格非负')
 if(i>=0&&o.unit!==cat().ops[i].unit&&(cat().routes.some(r=>r.steps.some(s=>s.op===o.code&&priceOK(s.special)))||cat().products.some(p=>p.opPrices?.some(v=>v.code===o.code))))return tip('此工序已有专价，请先清空专价或新建不同单位的工序')
 cat().ops[i<0?cat().ops.length:i]=o;persistCatalog()
}
let materialsDraft=[],routeDraft=[]
function editProduct(i=-1){
 let p=cat().products[i]||{unit:'件',bom:[]}
 materialsDraft=copyObj(p.bom);linkedSteps=p.routeId?[...getRouteSteps(p,productRoute(p))]:[]
 modal(i<0?'新增产品':'编辑产品与用料清单',fields(field('skuEdit','产品编码',p.sku,'text',i<0?'':'readonly'),field('pName','产品名称',p.name),field('pSpec','规格 / 材质',p.spec),select('pUnit','产品单位',['件','套','枚','个','双','箱'],p.unit),numberField('pPrice','参考售价（元 / 产品单位）',p.price),'<label>默认工艺路线'+pickList('pRoute',cat().routes,p.routeId,'productSteps(true)')+'</label>')+'<div class="bar"><h3>关联生产工序</h3>'+btn('增加工序','changeLink(-1,0)','Plus','link')+'</div><div id="linkedOps"></div><small>选择路线后带入工序。单独调整时按产品专价或工序基价计算。</small><div class="bar"><h3>物料清单 BOM</h3>'+btn('添加物料','changeMaterial(-1)','Plus','link')+'</div><div id="materials"></div><p>总用量 = 基数 × 单耗。整张领用请勾选向上取整。内置胸针按每张出 500 件模拟。</p><details><summary>按产品设置工序专价</summary><p>本产品专价优先于路线专价和工序基价。留空恢复继承，包价路线仅供对照。</p>'+productPrices(p)+'</details>',btn('取消','closeModal()')+ok('保存产品','storeProduct('+i+')'),true)
 widen();productSteps()
}
function productPrices(p){
 return dataTable(['工序','单位','工序基价','本产品专价（元）'],cat().ops.map((op,i)=>[h(op.name),op.unit,priceOK(op.rate)?op.rate:'待核',amountField('productSpecial'+i,p.opPrices?.find(v=>v.code===op.code)?.price??'')]))
}
function storeProduct(i){
 let p={name:val('pName'),sku:val('skuEdit'),unit:val('pUnit'),spec:val('pSpec'),price:val('pPrice'),routeId:val('pRoute'),bom:readMaterials()}
 let error=checkProductLinks(p);if(error)return tip(error)
 if(!p.name||!p.sku||!p.routeId||cat().products.some((l,j)=>j!==i&&p.sku===l.sku)||p.price!==''&&!priceOK(p.price)||p.bom.some(l=>!l.name||!(l.factor>0)||l.rate!==''&&!priceOK(l.rate)))return tip('请核对产品、唯一编码、路线、物料名称、正数单耗和价格')
 p.opPrices=cat().ops.map((o,i)=>({code:o.code,price:val('productSpecial'+i)})).filter(v=>v.price!=='')
 if(p.opPrices.some(v=>!priceOK(v.price)))return tip('请核对产品工序专价')
 if(i>=0&&p.unit!==cat().products[i].unit&&orders().some(x=>x.sku===p.sku))return tip('此产品已有订单。更换产品单位请新增产品编码，避免影响历史用量。')
 cat().products[i<0?cat().products.length:i]=p;persistCatalog()
}
function newFor(i){editOrder();$('#saleCatalog').value=cat().products[i].sku;applyProduct()}
function applyProduct(){
 let p=cat().products.find(p=>p.sku===val('saleCatalog'))
 if(!p){for(let key of ['sku','saleUnit','product','price'])$('#'+key).value='';return}
 for(let [k,v] of Object.entries({product:p.name,sku:p.sku,saleUnit:p.unit,price:p.price,note:p.spec}))$('#'+k).value=v
 $('#k').oninput()
}
function editRoute(i=-1,duplicate=false){
 let r=cat().routes[i]||{steps:[],mode:modes[0],unit:'件',factor:1,basis:bases[0]}
 routeDraft=copyObj(r.steps)
 if(duplicate)i=-1
 modal(i<0?'新增工艺路线':'编辑工艺路线 · V'+r.version,fields(field('rc','路线编码',duplicate?'':r.code,'text',i<0?'':'readonly'),field('rn','路线名称',duplicate?r.name+' 副本':r.name),select('rm','加工费取价方式',modes,r.mode),select('ru','路线计价单位',unitOptions,r.unit),select('rb','路线计量基数',bases,r.basis),numberField('rf','每基数用量',r.factor),numberField('rp','路线包价（元 / 单位）',r.price))+'<div id="modeNote"></div><div class="bar"><h3>工序顺序与路线专价</h3>'+btn('添加工序','moveOp(-1,0)','Plus','link')+'</div><div id="stepsEditor"></div>',btn('取消','closeModal()')+ok('保存路线','storeRoute('+i+')'),true)
 $('#rm').onchange=()=>{let pack=val('rm')===modes[1];$('#rp').disabled=!pack;$('#modeNote').innerHTML=box(pack?'整条加工路线只收包价，工序明细供比较，不再叠加。':'总加工费按工序累计，除以路线计量数量得到折算单价。专价留空时沿用工序基价。')}
 $('#rm').onchange();showSteps()
}
function showSteps(){
 $('#stepsEditor').innerHTML=dataTable(['序','工序','单位 / 基价','用量基数','系数','专价（元）','编辑'],routeDraft.map((s,i)=>{
 let o=byCode(cat().ops,s.op)
 return [i+1,pickList('so'+i,cat().ops,s.op,'changeOp('+i+')'),o?h(o.unit)+' / '+(priceOK(o.rate)?o.rate:'待核'):'—',drop('sb'+i,['随工序',...bases],s.basis||'随工序'),amountField('sf'+i,s.factor??'','placeholder="'+(o?.factor??'')+'"'),amountField('sp'+i,s.special,'placeholder="继承"'),btn('↑','moveOp('+i+',-1)','','link',i?'':'disabled')+btn('↓','moveOp('+i+',1)','','link',i===routeDraft.length-1?'disabled':'')+btn('','moveOp('+i+',0)','X','plain','aria-label="移除工序"')]
 }))
}
function readSteps(){return routeDraft.map((_,i)=>({op:val('so'+i),special:val('sp'+i),basis:val('sb'+i)==='随工序'?'':val('sb'+i),factor:val('sf'+i)===''?null:qty('sf'+i)}))}
function changeOp(i){routeDraft=readSteps();routeDraft[i]={op:val('so'+i),special:''};showSteps()}
function moveOp(i,dir){
 routeDraft=readSteps()
 if(i<0)routeDraft.push({op:'',special:''})
 else if(!dir)routeDraft.splice(i,1)
 else [routeDraft[i],routeDraft[i+dir]]=[routeDraft[i+dir],routeDraft[i]]
 showSteps()
}
function storeRoute(i){
 let r={name:val('rn'),code:val('rc'),mode:val('rm'),unit:val('ru'),basis:val('rb'),factor:qty('rf'),price:val('rp'),steps:readSteps(),version:(cat().routes[i]?.version||0)+1}
 if(!r.name||!r.code||!r.steps.length||r.steps.length>40||!(r.factor>0)||r.mode===modes[1]&&!priceOK(r.price)||cat().routes.some((l,j)=>j!==i&&l.code===r.code)||r.steps.some(l=>!l.op||l.factor!=null&&!(l.factor>0)||l.special!==''&&!priceOK(l.special)))return tip('请核对路线编码、名称、工序（1 至 40 道）、系数和价格')
 cat().routes[i<0?cat().routes.length:i]=r;persistCatalog()
}
let estimate=null
function budgetFor(i){selected=i;estimate=null;go(12)}
function budgetHome(){
 const x=cur()
 if(!estimate||estimate.id!==x.id)estimate={id:x.id,...(x.rates?copyObj(x.rates):costingPlan(x))}
 const b=estimate
 return `<div class="budget">
 <section class="panel tools">
 <div class="bar"><div><h2>${h(x.product)}</h2><p>${h(x.customer)}　应交 ${n(b.qty)} ${b.unit}　投产 ${n(b.input)} ${b.unit}　${b.source||'按现行资料试算'}</p></div><div class="flex">${btn('订单详情','detail(selected)','FileText') }${btn('复核预算','analyzeCost()','Sparkles','aiBtn')}</div></div>
 <div class="costFields">
 <label>销售订单<select id="evalOrder" onchange="budgetFor(+this.value)">${orders().map((o,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+h(id(o)+' · '+o.customer)+'</option>').join('')}</select></label>
 <label>货源方案${drop('evalMethod',['自制','采购','外协','现货'],b.method,'scenario()')}</label>
 ${b.method==='自制'?'<label>工艺路线'+pickList('evalRoute',cat().routes,b.route?.code,'scenario(true)','选择路线')+'</label>':numberField('sourceRate','货源成本（元 / '+b.unit+'）',b.sourceRate)}
 ${numberField('saleEval','试算售价（元 / '+b.unit+'）',b.sale)}
 ${numberField('goal','目标毛利率（%）',b.goal)}
 ${numberField('extra','其他费用（元 / 单）',b.extra)}
 ${numberField('limit','成本上限（可空）',b.limit)}
 <div>${btn('重新取价','reloadEstimate()','RefreshCw')}</div>
 </div>
 <small>金额单位为人民币元，按同一未税口径试算。内置售价、工价与用量均为演示假设，不写回正式单据。</small>
 </section>
 <div id="summaryCost"></div>
 <section class="panel catalog"><div class="bar"><h2>${b.method==='自制'?'材料与附件':'成品来源成本'}</h2>${btn('产品档案','go(13)','Box','link')}</div>
 ${b.method==='自制'?b.materials.length?costGrid(b.materials,'mat'):'<label class="consent"><input type="checkbox" id="exempt" '+(b.exempt?'checked':'')+'>已核实为无料费订单（如全部客供）</label>':'<p class="pad">按交付量 × 货源单位成本计入。现货使用账面单位成本，整件外协使用含料总价。</p>'}</section>
 ${b.method==='自制'?`<section class="panel catalog"><div class="bar"><h2>工艺加工费 ${b.route?'　'+h(b.route.code)+' V'+b.route.version:''}</h2>${btn('路线管理','go(15)','GitBranch','link')}</div>
 <div id="routeResult"></div>${b.route?.mode===modes[1]?'<div class="pad">'+numberField('packagePrice','包价（元 / '+b.route.unit+'）',b.route.price)+'</div>':''}
 ${costGrid(b.ops,'op')}</section>`:''}
 </div>`
}
function reloadEstimate(){estimate={id:cur().id,...costingPlan(cur())};draw();tip('已按最新档案重新试算，不更改历史版本')}
function scenario(change=false){
 const b=estimate;b.method=val('evalMethod');b.source='自选方案试算'
 if(change){b.source='自选路线试算';let r=byCode(cat().routes,val('evalRoute'));b.route=costingPlan(cur(),r).route;b.ops=r?opRows(r,findProduct(cur())):[]}
 draw()
}
function costGrid(lines,key){
 return dataTable(['名称','来源','计量基数','系数','计价量','单位','试算单价（元）','小计（元）'],lines.map((l,i)=>[
 '<b>'+h(l.name)+'</b><small>'+h(l.team||'')+'</small>',h(l.origin||'产品 BOM')+(l.kind==='外协'?' · 外协':''),h(l.basis)+(l.whole?' ↑':''),amountField(key+'Factor'+i,l.factor),'<span id="'+key+'Qty'+i+'"></span>',h(l.unit),amountField(key+'Rate'+i,l.rate),'<b id="'+key+'Cost'+i+'"></b>']))
}
function listenBudget(){
 $('.budget').addEventListener('input',recalc)
 recalc()
}
const perUnit=v=>v==null?'待核':v.toFixed(4)
function recalc(){
 const b=estimate
 for(let [key,id] of [['sale','saleEval'],['goal','goal'],['extra','extra'],['limit','limit'],['sourceRate','sourceRate']])if($('#'+id))b[key]=val(id)
 if($('#exempt'))b.exempt=$('#exempt').checked
 if($('#packagePrice'))b.route.price=val('packagePrice')
 if(b.method==='自制')for(let [key,list] of [['mat',b.materials],['op',b.ops]])list.forEach((l,i)=>{
 l.rate=val(key+'Rate'+i);l.factor=val(key+'Factor'+i)
 let row=lineCost(l,b)
 $('#'+key+'Qty'+i).textContent=row.count==null?'待核':n(row.count)
 $('#'+key+'Cost'+i).textContent=money(row.amount)
 })
 let c=compute(b),notes=[...c.errors]
 if(c.self&&b.route){
 let count=lineCost({...b.route,rate:0},b).count
 let sum=c.ops.some(l=>l.amount===null)?null:r2(c.ops.reduce((a,l)=>a+l.amount,0))
 $('#routeResult').innerHTML='<div class="pad">'+box(b.route.mode+'　'+n(count)+' '+b.route.unit+' × '+perUnit(c.process===null?null:c.process/count)+' 元 / '+b.route.unit+'　计入 '+money(c.process)+' 元'+(c.pack?'。下列工序合计 '+money(sum)+' 元，仅比较。':'。其中厂内 '+money(sumForKind(c.ops,'厂内'))+' 元，外协 '+money(sumForKind(c.ops,'外协'))+' 元。折算单价保留四位。'))+'</div>'
 }
 if(!priceOK(b.sale)||Number(b.sale)===0)notes.push('售价未填或为零，毛利率待核')
 if(!priceOK(b.goal)||+b.goal>=100)notes.push('目标毛利率须在 0% 到 100% 之间，不含 100%')
 if(c.margin!=null&&c.quote!=null&&c.margin+1e-8<+b.goal)notes.push('预计毛利率低于目标')
 if(b.limit!==''&&!priceOK(b.limit))notes.push('请检查成本上限')
 if(c.cost!=null&&priceOK(b.limit)&&c.cost>b.limit)notes.push('超预算 '+money(c.cost-b.limit)+' 元')
 if(cur().special&&c.self)notes.push('板材出数为模拟值。电镀默认仅算钛金组，另一组处理费须结合确认样补核。')
 let last=cur().budgets?.at(-1),change=last&&c.cost!=null?r2(c.cost-last.result.cost):null
 $('#summaryCost').innerHTML=`<section class="panel results">
 <div class="facts">${kv('预计总成本（元）',money(c.cost))}${kv('单位成本（元 / '+b.unit+'）',perUnit(c.unit))}${kv('预计毛利率',c.margin==null?'待核':c.margin.toFixed(2)+'%')}${kv('目标售价（元 / '+b.unit+'）',money(c.quote))}</div>
 <div class="breakdown">${kv('材料费用',money(c.mat))}${kv(c.self?'加工费用':'货源成本',money(c.process))}${kv('其他费用',priceOK(b.extra)?money(b.extra):'待核')}${kv('销售收入',money(c.sales))}${kv('预计毛利',money(c.profit))}${last?kv('较上版成本变化',money(change)):''}</div>
 ${notes.length?box(notes.join('　'),true):box('成本项已齐，按当前试算价格达到目标毛利率。')}
 </section>`
}
function saveBudget(){
 let x=cur(),b=estimate,c=compute(b)
 if(c.cost==null||c.quote==null||b.limit!==''&&!priceOK(b.limit)||b.sale!==''&&!priceOK(b.sale))return tip('请核对成本缺项、目标毛利率和金额')
 submit('budget',{data:b})
}
function historyBudget(){
 let versions=cur().budgets||[]
 modal('预算历史 · '+id(cur()),versions.length?dataTable(['版本','保存时间','方案','成本','预计毛利','操作'],versions.map(({v,when,result,data},i)=>['V'+v,h(when),h(data.method+' '+(data.route?.code||'')),money(result.cost),money(result.profit),btn('载入试算','loadVersion('+i+')','','link')])):box('尚未保存预算。保存后可重新载入，用于比较调价前后的成本。'))
}
function loadVersion(i){estimate=copyObj(cur().budgets[i].data);estimate.source='历史预算 V'+(i+1);closeModal();draw();tip('已载入历史版本，修改后另存新版')}
function analyzeCost(){
 let b=estimate,c=compute(b)
 let top=[...c.materials,...c.rows].filter(l=>l.amount!=null).sort((a,b)=>b.amount-a.amount).slice(0,3)
 let msg=top.map(l=>l.name+' '+money(l.amount)+' 元').join('、')
 let prompt='请复核以下模拟订单的计价量、工价、重复计费、漏项与毛利风险，并列出应向 PMC 核对的问题。不得推测未给的价格。\n'+JSON.stringify({qty:b.qty,unit:b.unit,input:b.input,method:b.method,goal:b.goal,price:b.sale,extra:b.extra,material:c.materials,charges:c.rows,cost:c.cost,issues:$('#summaryCost .hint').textContent})
 modal('预算复核',box('本地按金额排序，主要成本项为 '+(msg||'待核')+'。')+box($('#summaryCost .hint').textContent,true)+area('audit','外部 AI 复核指令（含成本数据，复制前请核对）',prompt,7),btn('关闭','closeModal()')+btn('复制给 AI 终端',"copyText(val('audit'))",'Copy','primary'))
}
function rateInfo(x){
 if(!x.rates)return ''
 let c=compute(x.rates),l=c.pack?c.rows[0]:c.ops[x.step]
 return box((c.pack?'整条路线包价':'下发工价')+' '+l.rate+' 元 / '+l.unit+'，计划 '+n(l.count)+' '+l.unit+'，预计 '+money(l.amount)+' 元。'+(c.pack?'仅在整条路线完工后计入一次。':'按本序累计合格进度分摊标准费用。'))
}
