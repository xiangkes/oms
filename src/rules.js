const unitOptions=['件','套','枚','个','双','箱','米','千克','张','小时','批']
const bases=['交付量','投产量','每单固定'],kinds=['厂内','外协'],modes=['工序汇总','路线包价']
const copyObj=o=>JSON.parse(JSON.stringify(o))
const priceOK=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(+v)&&+v>=0&&+v<1e9
const money=v=>v==null?'待核':Number(v).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const r2=v=>Math.round((v+Number.EPSILON)*100)/100
const unitOf=x=>x.unit||'件'

function lineCost(line,b){
 let units={'交付量':b.qty,'投产量':b.input,'每单固定':1}[line.basis]
 let count=priceOK(line.factor)&&+line.factor>0?Number((line.factor*units).toFixed(7)):null
 if(count!=null&&line.whole)count=Math.ceil(count)
 return {...line,count,amount:count!==null&&priceOK(line.rate)?r2(count*line.rate):null}
}
function sumForKind(rows,kind){
 const chosen=rows.filter(l=>l.kind===kind)
 return chosen.some(l=>l.amount==null)?null:r2(chosen.reduce((v,l)=>v+l.amount,0))
}
function compute(b){
 let self=b.method==='自制',pack=self&&b.route?.mode===modes[1]
 let ops=self?b.ops.map(l=>lineCost(l,b)):[],materials=self?b.materials.map(l=>lineCost(l,b)):[]
 let rows=!self?[lineCost({name:b.method+'成品',unit:b.unit,kind:b.method,basis:bases[0],factor:1,rate:b.sourceRate},b)]:
 pack?[lineCost({...b.route,rate:b.route.price,kind:'包价'},b)]:ops
 let errors=[]
 if(self&&(!b.route||!ops.length))errors.push('缺少工艺路线')
 if(self&&!materials.length&&!b.exempt)errors.push('物料清单为空，请补录或确认无料费')
 for(let l of [...materials,...rows])if(l.amount==null)errors.push(l.name+'缺少用量或价格')
 if(!priceOK(b.extra))errors.push('其他费用待核')
 const sum=a=>a.some(l=>l.amount==null)?null:r2(a.reduce((s,l)=>s+l.amount,0))
 let mat=sum(materials),process=sum(rows),cost=errors.length?null:r2(mat+process+Number(b.extra)),unit=cost==null?null:cost/b.qty
 let sales=priceOK(b.sale)?r2(b.sale*b.qty):null,profit=cost==null||sales==null?null:r2(sales-cost)
 let margin=sales&&profit!=null?100*profit/sales:null,quote=unit!=null&&priceOK(b.goal)&&b.goal<100?Math.ceil(unit/(1-b.goal/100)*100-1e-9)/100:null
 return {mat,process,cost,unit,sales,profit,margin,quote,errors,ops,materials,rows,pack,self}
}

function postCost(x,g){
 if(!x.rates)return ''
 let c=compute(x.rates),targetQty=target(x),last=x.step===x.route.length-1&&x.done+g===targetQty
 let l=c.pack?c.rows[0]:c.ops[x.step]
 let amount=c.pack?(last?l.amount:0):r2(r2(l.amount*(x.done+g)/targetQty)-r2(l.amount*x.done/targetQty))
 x.standardCost=r2((x.standardCost||0)+amount)
 return ' · 标准加工费 '+money(amount)+' 元'
}
function groupJobs(method,steps,mats,owner,salesId){
 const jobs=[]
 function add(kind,o,key,i){
 let g=jobs.find(j=>j.kind===kind&&j.dept===o.dept&&j.person===o.person)
 if(!g){g={kind,dept:o.dept,person:o.person,steps:[],lines:[]};jobs.push(g)}
 if(key)g[key].push(i)
 }
 if(method!=='自制')add(method==='采购'?'外购':method,owner)
 else{
 steps.forEach((o,i)=>add('生产',o,'steps',i))
 mats.forEach((l,i)=>{if(l.need>0)add(l.via==='外购'?'外购':'备料',l,'lines',i)})
 }
 return jobs.map((j,i)=>({...j,no:({生产:'MO',外购:'PO',备料:'MT',现货:'ST',外协:'OS'})[j.kind]+'-'+salesId+'-'+String(jobs.slice(0,i).filter(z=>z.kind===j.kind).length+1).padStart(2,'0')}))
}

const target=x=>x.step===0?x.qty+x.loss*x.k:x.qty
if(typeof module!=='undefined')module.exports={unitOptions,bases,kinds,modes,priceOK,compute,lineCost,postCost,groupJobs,target}
