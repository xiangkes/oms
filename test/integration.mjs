import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {miniMax} from '../minimax.mjs'
const cwd=fileURLToPath(new URL('../',import.meta.url))
test('MiniMax defaults to off; credentials never enter status or drafts',async()=>{
 let calls=0
 const send=async(url,opts)=>{
  calls++
  assert.equal(opts.headers.Authorization,'Bearer stub-key')
  assert.equal(url,'https://api.minimaxi.com/v1/chat/completions')
  return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({type:'sales',u:10})}}]})}
 }
 const env={MINIMAX_APP_KEY:'stub-key',MINIMAX_MODEL:'mock'}
 const off=miniMax(env,send)
 const ask={prompt:'test',type:'sales'}
 await assert.rejects(off.suggest(ask),e=>e.status===503)
 assert.equal(calls,0)
 const on=miniMax({...env,MINIMAX_ENABLED:'true'},send)
 assert.equal(JSON.stringify(on.status).includes('stub-key'),false)
 assert.equal(JSON.parse((await on.suggest(ask)).text).u,10)
 assert.equal(calls,1)
 await assert.rejects(on.suggest({...ask,type:'report'}),e=>e.status===502)
})
test('accounts, transactions, assignment checks, original images, MCP inbox',async t=>{
 const port=40200+Math.floor(Math.random()*900)
 const env={...process.env,ORDER_PORT:port,ORDER_DATA:mkdtempSync(resolve(tmpdir(),'octo-test-')),MINIMAX_ENABLED:'false'}
 const server=spawn(process.execPath,['server.mjs'],{cwd,env,stdio:['ignore','pipe','inherit']})
 t.after(()=>server.kill())
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server start failed')})])
 const sessions={}
 function client(name){return async(path,body,expected=200)=>{
  const res=await fetch('http://127.0.0.1:'+port+'/'+path,{method:body?'POST':'GET',headers:{cookie:sessions[name]||'','X-Orders':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
  let cookie=res.headers.get('set-cookie')
  if(cookie)sessions[name]=cookie.split(';')[0]
  let data=path.startsWith('photos/')&&res.ok?await res.arrayBuffer():await res.json()
  assert.equal(res.status,expected,path+' '+(data.error||''))
  return data
 }}
 const admin=client('a'),shop=client('s'),buy=client('b')
 const password=randomUUID()
 await shop('state',null,401)
 await admin('setup',{login:'admin',password,name:'测试',sample:true})
 await admin('setup',{login:'admin',password,name:'测试'},409)
 await admin('minimax',{type:'sales',prompt:'test'},503)
 const original=await admin('state')
 assert.equal(original.ai.ready,false)
 const x=original.orders[0],c=original.catalog
 const img='photos/'+x.photos[0].id
 assert.ok((await admin(img)).byteLength>5000)
 for(let [client,login,name,dept,role] of [[shop,'shop','王磊','分厂',3],[buy,'buyer','周洁','采购部',4]]){
  await admin('users',{login,name,role,password,dept})
  await client('login',{login,password})
  await client(img,null,404)
  await client('order',{action:'catalog',data:c,catalogVersion:1,f:{}},403)
 }
 const plan={id:x.id,version:1,catalogVersion:1,action:'plan',owner:{},steps:[c.ops[0],c.ops[1]],materials:[{...c.products[0].bom[1],at:0,offset:'0',person:'周洁',dept:'采购部'}],f:{quality:'按样',review:true,method:'自制',pmcRoute:c.routes[0].code,by:x.due}}
 await admin('order',{...plan,steps:[{code:'BAD'}]},422)
 await admin('order',plan)
 await admin('order',plan,409)
 assert.equal((await shop('state')).orders.length,1)
 assert.ok((await shop(img)).byteLength>5000)
 let report={action:'report',id:x.id,version:2,f:{good:'1',bad:'0',why:''}}
 await shop('order',report,422)
 await buy('order',report,403)
 let supply={action:'supply',id:x.id,version:2,index:0,f:{vendor:'测试供应商',cost:'',eta:x.due,arrival:'1440',accept:'1440'}}
 await buy('order',{...supply,f:{...supply.f,accept:'1441'}},422)
 await buy('order',supply)
 await shop('order',{...report,version:3})
 await shop('order',{...report,version:3},409)
 let y=(await admin('state')).orders[0]
 assert.equal(y.done,1);assert.equal(y.jobs[0].steps.length,2)
 await admin('order',{id:x.id,action:'ship',version:4,f:{ship:'100',shipOK:true}},422)
 const proc=spawnSync(process.execPath,['mcp.mjs'],{cwd,env,input:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'suggest_order',arguments:{type:'follow',id:x.id,text:'请回访'}}})+'\n',encoding:'utf8'})
 assert.equal(proc.status,0);assert.equal((await admin('drafts')).length,1)
 assert.equal((await admin('state')).orders[0].version,4)
 await admin('activation',{id:2,active:false})
 await shop('state',null,401)
 await admin('logout',{})
 await admin('state',null,401)
})
