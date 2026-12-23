const val=k=>$('#'+k)?.value.trim()??'',qty=k=>Number(val(k)),field=(id,label,v='',type='text',more='')=>`<label>${h(label)}<input id="${id}" type="${type}" value="${h(v)}" ${more}></label>`,select=(id,label,items,v)=>`<label>${h(label)}<select id="${id}">${items.map(i=>'<option '+(i===v?'selected':'')+'>'+h(i)+'</option>').join('')}</select></label>`,area=(id,label,v='',r=3)=>`<label class="full">${h(label)}<textarea rows="${r}" id="${id}">${h(v)}</textarea></label>`,box=(s,warn=false)=>'<div class="hint '+(warn?'warn':'')+'">'+h(s)+'</div>',fields=(...a)=>'<div class="fields">'+a.join('')+'</div>',metrics=(...a)=>'<div class="facts">'+a.join('')+'</div>'
const back=()=>btn('返回','detail(selected)'),ok=(label,act)=>btn(label,act,'Check','primary'),valid=v=>Number.isSafeInteger(v)&&v>=0&&v<1e9
function actionName(x){return ['PMC 拆单',blocker(x)?'材料跟进':dep(x)?'附件采购':({自制:'车间报工',采购:'采购收货',外协:'外协收发',现货:'锁定现货'})[x.method],'质检验收','登记发货','确认签收','客户回访','查看记录'][x.stage]}
function next(){let x=cur();[plan,blocker(x)?()=>supplyPanel():dep(x)?purchase:({自制:report,采购:purchase,外协:outside,现货:stock})[x.method],inspectGoods,ship,sign,follow,()=>detail(selected)][x.stage]()}
function detail(i){
 if(i<0)return;selected=i;let x=cur(),p=x.stage
 let steps=['提交','拆单','执行','质检','发货','签收','回访']
 let summary=p===0?'等待 PMC 确认货源和工艺路线':p===1?(x.method==='自制'?proc(x)+' · '+x.team+' · 已报 '+x.done+' / '+target(x)+' '+unitOf(x):x.method==='现货'?'待确认批号及可用量':'已收 '+(x.received||0)+' / '+x.qty+' '+unitOf(x)):p===2?'送检 '+x.qty+' '+unitOf(x)+'，累计合格 '+(x.passed||0)+' '+unitOf(x):p===3?'已放行 '+x.passed+' '+unitOf(x)+'，尚欠交 '+(x.qty-(x.shipped||0))+' '+unitOf(x):p===4?'运单 '+x.track+' 待签收':p===5?'请销售记录客户反馈':'订单跟进已结束'
 let line=x.special||x.k>1?`<details><summary>款式明细（${x.k} 款）</summary><div class="scroll"><table><thead><tr><th>款号</th><th>应交</th><th>主色</th><th>其余</th><th>预留</th><th>计划切料</th></tr></thead><tbody>${lines(x)}</tbody></table></div></details>`:''
 modal(id(x)+'　订单详情',`<div class="bar"><h2>${h(x.product)}</h2>${badge(x)}</div>
 <div class="steps">${steps.map((v,j)=>'<span class="'+(p+1>j?'past':p+1===j?'now':'')+'"><i>'+(p+1>j?'✓':j+1)+'</i>'+v+'</span>').join('')}</div>
 ${metrics(kv('客户',x.customer),kv('交货日期',x.due),kv('销售数量',n(x.qty)+' '+unitOf(x)),kv('销售负责人',x.owner),kv('产品编码',x.sku),kv('成品来源',p?x.method:'待分配'),kv('款数 × 每款',x.k+' × '+x.u),kv('生产计划',x.method==='自制'?n(total(x))+' '+unitOf(x):'不适用'))}
 ${photoStrip(x)}
 <p>${h(x.note)}</p>${x.color?box('已核对配色及标准 · '+x.color):x.special?box('待核实每款另 90 件的颜色、黑油范围及验收要求。',true):''}
 ${line}${x.rates?box('已下发 '+x.rates.route.name+' V'+x.rates.route.version+'　累计标准加工费 '+money(x.standardCost||0)+' 元'):''}${box(summary+(x.hold?' ｜ 异常待处理 · '+x.hold:''),x.hold||dep(x))}
 ${p&&x.method==='自制'?'<h3>生产路线　'+mo(x)+'</h3><div class="path">'+x.route.map((r,j)=>'<span class="'+(j<x.step?'past':j===x.step?'now':'')+'">'+h(r)+'</span>').join('')+'</div>':''}
 ${x.jobs?'<h3>部门子单　'+x.jobs.length+'</h3>'+jobTable(x.jobs,x.assignments,x.supplies,x):''}
 <div class="actions">${x.supplies?.length?btn('材料跟进','supplyPanel()','ShoppingCart'):''}${x.item&&p?btn(x.item+' · 合格 '+(x.accepted||0)+'/'+x.need,'purchase()','ShoppingCart'):''}${p===1&&x.method==='自制'?btn('异常处理','issue()','CircleAlert'):''}${p===2&&x.passed>x.shipped||p===2&&x.passed&&!x.shipped?btn('分批发货','ship()','Truck'):''}${btn('跟进草稿','follow(true)','MessageSquareText')}${btn('AI 终端','exchange()','Sparkles')}</div>
 <h3>操作记录</h3><div class="log">${x.log.map(([t,v])=>'<p><small>'+h(t)+'</small>'+h(v)+'</p>').join('')}</div>`,
 btn('预算评估','budgetFor(selected)','ChartNoAxesCombined')+btn('打印单据','printView('+(view===3?1:view===4?2:0)+')','Printer')+(p===0?btn('修改订单','editOrder(cur(),true)','Pencil'):'')+(p<6?btn(actionName(x),'next()','','primary'):'') ,true)
}
function editOrder(x={},existing=false,images=[]){
 modal(existing?'修改销售订单':'新建销售订单','<label>从产品档案选取'+pickList('saleCatalog',cat().products.map(p=>({code:p.sku,name:p.name})),x.sku,'applyProduct()','请选择档案产品')+'</label>'+fields(field('saleUnit','产品单位',unitOf(x),'text','readonly'),field('client','客户 *',x.customer),field('product','产品名称 *',x.product,'text','readonly'),field('sku','产品编码',x.sku,'text','readonly'),field('owner','销售负责人',role===1?db.user.name:x.owner||db.user.name,'text',role===1?'readonly':''),field('k','款数 *',x.k??1,'number'),field('u','每款数量 *',x.u??'','number'),field('loss','每款预留',x.loss??0,'number'),field('due','交货日期 *',x.due||'','date'),field('price','销售单价（元，可空）',x.price,'number'),field('address','收货地址',x.address),area('note','工艺、分色与验收要求',x.note))+'<div id="calc"></div>'+photoInput(existing?pictures(x):images),btn('取消','closeModal()')+ok('提交给 PMC','submitOrder('+existing+')'))
 function calc(){$('#calc').innerHTML=box('销售应交 '+n(qty('k')*qty('u'))+' '+val('saleUnit')+'　　预计投产 '+n(qty('k')*(qty('u')+qty('loss')))+' '+val('saleUnit'))}
 ;['k','u','loss','saleUnit'].forEach(k=>$('#'+k).oninput=calc);syncSaleProduct(x,existing);calc();if(x.product&&!val('saleCatalog'))tip('未匹配产品：'+x.product+'。请选择正式产品或先建档。')
}
function submitOrder(existing){
 let k=qty('k'),u=qty('u'),loss=qty('loss')
 if(!val('client')||!val('product')||!val('due')||!val('owner')||![k,u,loss,k*(u+loss)].every(valid)||!u||!k||k>100||qty('price')<0)return tip('请补齐客户、产品、负责人、交期和有效数量，款数 1 至 100')
 if(readJobs)return tip('请等待图片读取完成')
 if(!val('saleCatalog'))return tip('请选择档案产品')
 submit('sales',{photos:draftPhotos},!existing)
}
function report(a={}){
 let x=cur(),rem=target(x)-x.done
 if(x.hold)return issue()
 if(blocker(x))return supplyPanel()
 modal('车间报工 · '+proc(x),photoStrip(x)+metrics(kv('责任组',x.team),kv('工序目标',target(x)),kv('累计合格',x.done),kv('尚需',rem))+
 rateInfo(x)+area('say','口述转文字或粘贴班组消息','本次合格 '+rem+' '+unitOf(x)+'，不良 0 '+unitOf(x)+'，交下道工序',2)+btn('提取报工数','readReport()','Sparkles','link')+
 fields(field('good','本次合格',a.good??rem,'number'),field('bad','待返工',a.bad??0,'number'),field('worker','报工人',x.team,'text',x.jobs?'readonly':''),field('why','不良原因或备注',a.note))+
 box('仅合格量转序，待返工件复验合格后再报。首序预留不计入销售。'+(x.rework?' 待返工 '+x.rework+' '+unitOf(x)+'。':'')),back()+ok('确认报工','postReport()'))
}
function readReport(){let s=val('say'),g=s.match(/(?:合格|良品|完成)\s*(\d+)/),b=s.match(/(?:不良|返工)\s*(\d+)/);if(!g||/不合格|[-.]/.test(s))return tip('请明确写出合格和不良的整数数量');$('#good').value=g[1];$('#bad').value=b?.[1]||0;tip('已提取，请复核后报工')}
function postReport(){
 let x=cur(),g=qty('good'),b=qty('bad'),label=proc(x)
 if(![g,b].every(valid)||!val('worker')||g+b===0||x.done+g+b>target(x)||b&&!val('why'))return tip('请核对报工人、数量与不良原因，合计不能超过剩余目标')
 submit('report')
}
function issue(){let x=cur();modal('生产异常',area('issue','异常原因或处理结果',x.hold||''),back()+ok(x.hold?'记录处理并恢复':'暂停工序','saveIssue()'))}
function saveIssue(){submit('issue')}
function purchase(){
 if(cur().supplies)return supplyPanel(cur().supplies.flatMap((l,i)=>l.via==='外购'&&l.need>0?[i]:[]))
 let x=cur(),q=need(x),a=x.accepted||0,r=x.received||0
 if(!hasPO(x))return printView(2)
 if(x.stage!==1||a===q)return printView(2)
 modal(x.item?'附件采购与验收':'成品采购收货',photoStrip(x)+metrics(kv('品名',x.item||x.product),kv('需求量',q),kv('累计实收',r),kv('合格可用',a))+
 fields(field('vendor','供应商',x.vendor),field('buyer','采购人',x.buyer||'采购组','text',x.jobs?'readonly':''),field('eta','承诺日期',x.eta||x.by||x.due,'date'),field('cost','采购单价（元，可空）',x.cost,'number'),field('arrival','本次到货',q-r,'number'),x.item?field('accept','本次验收合格',q-a,'number'):field('receipt','收货凭证'))+box(x.item?'可分批到货，合格数量满足需求后才允许依赖工序开工。':'收齐后进入成品质检。'),back()+btn('更新承诺','receive(true)')+ok('确认收货','receive(false)'))
}
function receive(only){
 let x=cur(),r=(x.received||0)+qty('arrival'),a=(x.accepted||0)+qty('accept')
 if(!val('vendor')||!val('buyer')||!val('eta')||qty('cost')<0)return tip('请确认供应商、采购人、日期及单价')
 if(!only&&(!valid(qty('arrival'))||!valid(qty('accept'))||a>r||r>need(x)||!qty('arrival')&&!qty('accept')))return tip('收货不能超出订单，合格数不能超出累计到货数')
 submit('buy',{only})
}
function outside(){let x=cur();modal('外协收发',metrics(kv('加工方',x.vendor),kv('计划',x.qty),kv('累计发出',x.sent||0),kv('在外',(x.sent||0)-(x.received||0)))+fields(field('sent','本次发出',x.qty-(x.sent||0),'number'),field('received','本次回厂',(x.sent||0)-(x.received||0),'number'),field('batch','批号','WX-'+x.id)),back()+ok('确认收发','postOutside()'))}
function postOutside(){submit('outside')}
function stock(){modal('锁定成品现货',fields(field('lot','库存批次'),field('avail','可用数量',cur().qty,'number'))+box('需锁定 '+cur().qty+' '+unitOf(cur())+'，请先核实库存台账。'),back()+ok('锁定并送检','postStock()'))}
function postStock(){submit('stock')}
function inspectGoods(){let x=cur();modal('成品验收',photoStrip(x)+box(x.color||x.note)+fields(field('pass','本次放行数量（'+unitOf(x)+'）',x.qty-(x.passed||0),'number'),field('qc','质检人',db.user.name,'text','readonly'),field('batch','送检批号','QC-'+x.id),field('reason','未放行原因'))+box('余量将冻结待复检。已放行部分可按约定分批发货。'),back()+ok('确认验收','acceptQC()'))}
function acceptQC(){submit('qc')}
function ship(){let x=cur();modal('发货登记',box('可发 '+(x.passed-(x.shipped||0))+' '+unitOf(x)+'，按本次放行明细核对款色。')+fields(field('ship','本次实发',x.passed-(x.shipped||0),'number'),field('addr','收货地址',x.address),field('carrier','承运商'),field('track','运单号'))+'<label class="consent"><input type="checkbox" id="shipOK">已复核款色、收件信息和分批约定</label>',back()+ok('确认发货','postShip()'))}
function postShip(){submit('ship')}
function sign(){modal('确认全部签收',field('proof','签收凭证或签收人')+box('如有差异请先记录跟进，核实所有批次已签收后再确认。'),back()+ok('确认已签收',"submit('sign')"))}
function follow(draft=false,text=''){let x=cur(),msg=text||('您好，您订购的'+x.product+'共 '+x.qty+' '+unitOf(x)+'，'+(x.stage>=5?'已签收，请问数量、外观和包装是否符合预期？':x.stage===4?'已发出，最近一批运单号为 '+x.track+'，请留意签收。':'目前'+status(x)+'，约定交期为 '+x.due+'。如有变化，我们会及时与您联系。'))
 modal(draft?'客户跟进草稿':'签收回访',area('reply','建议话术（可修改，仅复制）',msg)+btn('复制话术',"copyText(val('reply'))",'Copy','link')+fields(select('channel','跟进方式',['微信','电话','邮件','拜访']),field('nextDate','下次联系日期','','date'),area('feedback','实际沟通纪要与反馈（填写后才记入）','',2)),back()+btn('AI 润色','exchange("follow")','Sparkles')+ok('保存跟进','postFollow(false)')+(x.stage===5?ok('保存并结案','postFollow(true)'):''))
}
function postFollow(end){submit('follow',{end})}
