function lines(x,start=0,end=x.k){return Array.from({length:x.k},(_,i)=>i).slice(start,end).map(i=>'<tr>'+['K'+String(i+1).padStart(2,'0'),x.u,x.split||'—',x.split?x.u-x.split:'—',x.loss,x.u+x.loss].map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')}
function barcode(no){const codes=['nnnwwnwnn','wnnwnnnnw','nnwwnnnnw','wnwwnnnnn','nnnwwnnnw','wnnwwnnnn','nnwwwnnnn','nnnwnnwnw','wnnwnnwnn','nnwwnnwnn'],star='nwnnwnwnn'
 return '<div class="barcode">'+[star,...no.split('').map(i=>codes[+i]),star].map(s=>'<span>'+s.split('').map((v,i)=>'<i style="width:'+(v==='w'?3:1)+'px;background:'+(i%2?'white':'#11273a')+'"></i>').join('')+'</span>').join('')+'</div>'}
const titles=['销售订单','生产订单','外购订单']
let printedJob=-1
function papers(t,jobIndex=-1){
 let x=cur(),job=x.jobs?.[jobIndex]
 if(t===3)return [0,1,2].map(type=>papers(type)).join('')
 let q=x.qty,amount=x.price?Number(x.price)*q:null,code=job?.no||[id(x),mo(x),po(x)][t],isPart=x.method!=='采购'
 if(t===2&&!job&&x.jobs?.filter(j=>j.kind==='外购').length>1)code='PO-'+x.id+'-汇总'
 let rows=t===0?Array.from({length:x.k},(_,i)=>['K'+String(i+1).padStart(2,'0'),x.product,x.u,x.split||'—',x.split?x.u-x.split:'—',x.price||'待核',amount===null?'待核':(amount/x.k).toFixed(2)]):t===1?x.route.map((r,i)=>[x.special&&x.route.join()===route.join()?seq[i]:i+1,r,x.teams?.[i]||(r.startsWith('分厂')?'分厂':r.startsWith('激光')?'激光':x.special?r:x.team),i===0&&x.special?'12.15–12.18':'',!i?total(x):i===x.route.length-1?q:'实收','','','']):isPart?(x.special?[['01','304# 板材','按演示图确认','张','待排版','待核','待核','切料']]:[]).concat(x.item||x.special?[['02',x.item||'胸针配件','按确认样','套',x.need||'待核',x.cost||'待核',x.cost&&x.need?(x.cost*x.need).toFixed(2):'待核','烧焊 / 加工']]:[]):[['01',x.product,x.sku,unitOf(x),x.qty,x.cost||'待核',x.cost?(x.cost*x.qty).toFixed(2):'待核','成品']]
 let buys=job?.lines.length?job.lines.map(i=>x.supplies[i]):purchasing(x)
 if(t===1&&job)rows=job.steps.map(i=>rows[i])
 if(t===2&&x.supplies)rows=buys.map((l,i)=>[String(i+1),l.name,l.spec||l.mat,l.unit,l.need,priceOK(l.cost)?l.cost:'待核',priceOK(l.cost)?(l.need*l.cost).toFixed(2):'待核',x.route[l.at]])
 let heads=[['款号','产品名称','应交 / '+unitOf(x),'主色','其余','单价 / 元','金额 / 元'],['序','工序名称','责任组','计划日期','数量','合格','不良','签名'],['行','采购品名','规格','单位','净需求','单价 / 元','金额 / 元','用途']][t]
 let info=[[['客户',x.customer],['销售负责人',x.owner],['下单日',x.created],['交货日',x.due],['产品编码',x.sku],['收货地址',x.address||'待填写']],[['生产单位',x.special?'分厂':x.team],['关联销售单',id(x)],['产品',x.product],['交货日',x.due],['生产要求',x.special?'304# × 1.0 mm':x.sku],['流程单',x.special?'9000012-002':mo(x)]],[['供应商',x.vendor||'待询价 / 分单'],['采购员',x.buyer||'待指派'],['需求日期',x.by||'待排期'],['承诺到货',x.eta||'待确认'],['关联单据',isPart?mo(x):id(x)],['收货地点','________________']]][t]
 let summary=[['应交合计',n(q)+' '+unitOf(x),'订单金额',amount===null?'待报价':'¥ '+amount.toFixed(2)],['应交 / 预留',n(q)+' / '+n(x.k*x.loss)+' '+unitOf(x),'计划投产',n(total(x))+' '+unitOf(x)],['结算方式','待确认','总金额',rows.length&&rows.every(r=>r[6]!=='待核')?'¥ '+rows.reduce((a,r)=>a+Number(r[6]),0).toFixed(2):'待核价']][t]
 let notes=[x.color||x.note,'每款目标 '+x.u+' '+unitOf(x)+'，另预留 '+x.loss+' '+unitOf(x)+'。'+(x.color||x.note)+(x.special?' 15 序焊针，19 序钛金，23 序抹黑油，按确认款色执行。':''),x.special?'板材原填 0 张，核实排版出件数及库存。附件核实供料方、焊接基数及备耗。按供应商分单，未核实不得下单。':'按确认样验收，分批送货请注明采购单号、数量和批次。'][t]
 if(t===2&&x.supplies){
 let bought=buys
 info[0][1]=[...new Set(bought.map(l=>l.vendor||'待确认'))].join('、')||'无外购'
 info[1][1]=[...new Set(bought.map(l=>l.person))].join('、')||'—'
 info[3][1]=[...new Set(bought.map(l=>l.eta||'待确认'))].join('、')||'—'
 notes=job?ownerName(job)+'。仅限本子单所列材料，分批到货按行验收。':bought.length?'内部汇总，按采购负责人和供应商核对后分单。'+x.jobs.filter(j=>j.kind==='外购').map(j=>j.no+' '+j.person+' '+j.lines.map(i=>x.supplies[i].name).join('、')).join('。'):'本单无外购需求。'
 }
 if(t===1&&x.assignments){
 info[0][1]=job?ownerName(job):'各责任部门'
 const usage=x.supplies.filter(l=>!job||job.steps.includes(l.at)).map(l=>l.name+' '+l.gross+l.unit+'（'+l.via+'）')
 notes=(job?'仅列本部门工序，序号沿用全单。':'')+(x.color||x.note)+(usage.length?'　用料：'+usage.join('、'):'')
 }
 let signs=[['销售制单','业务审核','客户确认'],['PMC 下发','车间接单','质检放行'],['采购制单','采购审核','供应商确认']][t]
 let size=t===1?15:13,count=Math.max(1,Math.ceil(rows.length/size))
 return Array.from({length:count},(_,i)=>{let sub=rows.slice(i*size,i*size+size)
 return `<article class="sheet"><div class="printhead"><div><b>八爪汇客</b><small>订单管理系统</small></div><div><h1>${titles[t]}</h1><small>${code}</small></div><div>${barcode(x.id)}<small>${x.id}</small></div></div><div class="stamp"><span>${['销售联　客户确认用','车间联　生产流转用','采购联　供需确认用'][t]}</span><b>${x.special?'演示样单　':''}${t===2?(x.stage?'内部核对':'采购草稿'):t===1&&(!x.stage||x.method!=='自制')?'预排未下发':'供核对'}</b></div>
 <div class="meta">${info.map(([a,b])=>'<div><span>'+a+'</span>'+h(b)+'</div>').join('')}</div>
 <h3>${['交付明细','工序流转记录','采购明细'][t]}</h3><table><thead><tr>${heads.map(a=>'<th>'+a+'</th>').join('')}</tr></thead><tbody>${sub.map(r=>'<tr>'+r.map(a=>'<td>'+h(a)+'</td>').join('')+'</tr>').join('')}${Array.from({length:Math.max(0,(t===2?6:5)-sub.length)},()=>'<tr>'+heads.map(()=>'<td>　</td>').join('')+'</tr>').join('')}</tbody></table>
 <div class="printtotal">${summary.map(v=>'<span>'+h(v)+'</span>').join('')}</div>
 <h3>${['客户要求与交付约定','生产与质量要求','采购与验收约定'][t]}</h3><div class="terms">${h(notes||'待确认')}</div>
 ${t===2?'<h3>到货验收记录</h3><table><thead><tr><th>到货日期</th><th>批次</th><th>实收</th><th>合格</th><th>拒收</th><th>验收签名</th></tr></thead><tbody>'+('<tr><td>　</td>'+('<td></td>'.repeat(5))+'</tr>').repeat(3)+'</tbody></table>':''}
 <div class="sign">${signs.map(s=>'<div>'+s+'<br><br>日期　____ / ____ / ____</div>').join('')}</div><div class="paperfoot">${code}　　${t===1?'仅供内部流转':'签字后留档'}<span>第 ${i+1} 页 / 共 ${count} 页</span></div></article>`}).join('')+attachedSheets(x,t,code)
}
function printView(t,j=-1){printing=t;printedJob=j;let docs=papers(t,j);$('#paper').innerHTML=docs;modal('打印预览 · '+(cur().jobs?.[j]?.no||id(cur())),'<div class="printtabs">'+[...titles,'整套'].map((v,k)=>btn(v,'printView('+k+')','',k===t&&j<0?'aiBtn':'')).join('')+(j>=0?btn('当前子单','printView('+t+','+j+')','','aiBtn'):'')+'</div>'+(pictures(cur()).length?'<label class="consent"><input type="checkbox" id="includePhotos" '+(includePhotos?'checked':'')+' onchange="includePhotos=this.checked;printView(printing,printedJob)">随单打印原图（每张图独立一页）</label>':'')+'<div class="preview">'+docs+'</div>',back()+btn('打印 / 存为 PDF','printWithCheck()','Printer','primary'),true)}
window.onbeforeprint=()=>{if(cur()&&!$('.preview'))$('#paper').innerHTML=papers(printing)}
