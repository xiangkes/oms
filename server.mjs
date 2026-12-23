import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto'
import {existsSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {miniMax} from './minimax.mjs'
import {check,roles,validateCatalog,processOrder,text} from './orders.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
if(existsSync(resolve(root,'.env')))process.loadEnvFile(resolve(root,'.env'))
const local=resolve(root,process.env.ORDER_DATA||'local')
mkdirSync(local,{recursive:true})
const db=new DatabaseSync(resolve(local,'orders.sqlite'))
db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,login TEXT UNIQUE NOT NULL,name TEXT NOT NULL,role INTEGER NOT NULL,dept TEXT NOT NULL,salt TEXT NOT NULL,hash BLOB NOT NULL,active INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
 CREATE TABLE IF NOT EXISTS catalog(id INTEGER PRIMARY KEY,version INTEGER NOT NULL,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,version INTEGER NOT NULL,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS attachments(id TEXT PRIMARY KEY,oid INTEGER NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,bytes BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,oid INTEGER,uid INTEGER REFERENCES users,action TEXT,note TEXT,record TEXT,stamp TEXT);
 CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,body TEXT,stamp TEXT,reviewed INTEGER REFERENCES users);
 PRAGMA user_version=1;
`)
const one=(s,...p)=>db.prepare(s).get(...p),all=(s,...p)=>db.prepare(s).all(...p),run=(s,...p)=>db.prepare(s).run(...p)
function txn(fn){
 db.exec('BEGIN IMMEDIATE')
 try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}
}
const today=()=>new Date().toLocaleDateString('sv-SE')
const stamp=()=>today()+' '+new Date().toTimeString().slice(0,8)
const hash=s=>createHash('sha256').update(s).digest('hex')
const derive=(s,salt)=>scryptSync(s,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
const ai=miniMax()
const read=f=>readFileSync(resolve(root,'src',f),'utf8')
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>八爪汇客 · 生产订单管理</title><style>'+['style','catalog','dispatch','account'].map(f=>read(f+'.css')).join('\n')+'</style><body><div id="app"></div><div id="overlay"></div><div id="toast" role="status"></div><div id="paper"></div><script>'+['icons','rules','main','flows','assist','print','catalog','dispatch','photos','account'].map(f=>read(f+'.js')).join(';\n')+';boot()</script></body></html>'
const catalog=()=>{const r=one('SELECT * FROM catalog');return {version:r.version,catalog:JSON.parse(r.body)}}
const audit=(uid,action,note,oid=null,record={})=>run('INSERT INTO audit(oid,uid,action,note,record,stamp) VALUES(?,?,?,?,?,?)',oid,uid,action,note,JSON.stringify(record),stamp())
const members='id,login,name,role,dept,active'
function canRead(user,x){
 if(!x)return false
 if(user.role===0||user.role===2)return true
 if(user.role===1)return user.name===x.owner
 if(user.role===5)return x.stage>=2
 if(user.role===6&&x.stage>=2)return true
 return x.jobs?.some(j=>j.person===user.name&&j.dept===user.dept)||false
}
const empty=()=>!one('SELECT id FROM users LIMIT 1')
function addUser(u,first=false){
 check(text(u.login,40)&&/^[a-zA-Z0-9_.-]{3,40}$/.test(u.login)&&text(u.name,50)&&typeof u.password==='string'&&u.password.length>=10&&u.password.length<=128,'账号需 3 至 40 位英数字或 ._-，密码需 10 至 128 位')
 const role=first?0:u.role,dept=first?'管理部':u.dept
 check(Number.isInteger(role)&&roles[role]&&text(dept))
 if([3,4,6].includes(role))check(catalog().catalog.departments.find(d=>d.name===dept)?.members.includes(u.name),'请先在部门资料维护该负责人')
 check(!one('SELECT id FROM users WHERE login=?',u.login),'账号已存在',409)
 check(!one('SELECT id FROM users WHERE role=? AND name=? AND (dept=? OR role=1)',role,u.name,dept),'当前岗位已绑定该负责人',409)
 const salt=randomBytes(16).toString('hex')
 const id=run('INSERT INTO users(login,name,role,dept,salt,hash) VALUES(?,?,?,?,?,?)',u.login,u.name,role,dept,salt,derive(u.password,salt)).lastInsertRowid
 return one('SELECT '+members+' FROM users WHERE id=?',id)
}
function setup(b){
 check(empty(),'已初始化，请登录',409)
 let user=addUser(b,true)
 const sample=JSON.parse(readFileSync(resolve(root,'sample.json'),'utf8'))
 const c=b.sample?sample.catalog:{departments:sample.catalog.departments.map(d=>({name:d.name,members:[user.name]})),ops:[],routes:[],materials:[],products:[]}
 run('INSERT INTO catalog VALUES(1,1,?)',JSON.stringify(c))
 if(b.sample)for(let x of sample.orders){
  if(x.special){
   const id=randomUUID(),name='sample-order.png'
   run('INSERT INTO attachments VALUES(?,?,?,?,?)',id,x.id,name,'image/png',readFileSync(resolve(root,'src',name)))
   x.photos=[{id,name}]
  }
  run('INSERT INTO orders VALUES(?,1,?)',x.id,JSON.stringify(x))
 }
 audit(user.id,'setup',b.sample?'初始化样例库':'初始化空订单库')
 return user
}
function photos(list,x){
 check(Array.isArray(list)&&list.length<=12,'每单最多 12 张图')
 let ids=new Set(),bytes=0
 const result=list.map(a=>{
  let id=a.id,name=a.name
  if(id){
   const old=one('SELECT name,length(bytes) AS size FROM attachments WHERE id=? AND oid=?',id,x.id)
   check(old&&!ids.has(id),'附图不存在或重复')
   name=old.name;bytes+=old.size
  }else{
   check(text(name,255)&&typeof a.src==='string')
   const tag=/^data:image\/(jpeg|png|webp);base64,/.exec(a.src)
   check(tag,'图片格式无效')
   const data=Buffer.from(a.src.slice(tag[0].length),'base64')
   const valid={png:data.subarray(0,8).toString('hex')==='89504e470d0a1a0a',jpeg:data[0]===255&&data[1]===216&&data[2]===255,webp:data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'}
   check(valid[tag[1]]&&data.length<=8*1024*1024,'图片无效或超过 8 MB')
   bytes+=data.length;id=randomUUID()
   run('INSERT INTO attachments VALUES(?,?,?,?,?)',id,x.id,name,'image/'+tag[1],data)
  }
  ids.add(id);return {id,name}
 })
 check(bytes<=24*1024*1024,'每单原图总量不能超过 24 MB')
 for(const a of all('SELECT id FROM attachments WHERE oid=?',x.id))if(!ids.has(a.id))run('DELETE FROM attachments WHERE id=?',a.id)
 return result
}
function transact(b,user){
 const {version,catalog:c}=catalog()
 if(['sales','plan','catalog','budget'].includes(b.action))check(version===b.catalogVersion,'档案已更新，请刷新后再操作',409)
 if(b.action==='catalog'){
  check([0,2].includes(user.role),'仅管理员和 PMC 可维护档案',403)
  validateCatalog(b.data,c)
  run('UPDATE catalog SET version=version+1,body=?',JSON.stringify(b.data))
  audit(user.id,'catalog','更新基础资料 V'+(version+1))
  return {ok:true}
 }
 const existing=b.id?one('SELECT * FROM orders WHERE id=?',b.id):null
 check(b.id?existing&&b.version===existing.version:b.action==='sales','该订单已更新，请刷新并复核后再提交',409)
 const x=existing?JSON.parse(existing.body):null
 if(x)check(canRead(user,x),'无权访问该订单',403)
 const id=x?.id||String(Math.max(1000000,one('SELECT max(id) AS n FROM orders').n||0)+1)
 check(b.f&&Object.values(b.f).every(v=>typeof v==='boolean'||typeof v==='string'&&v.length<=5000))
 const result=processOrder({x,command:b,c,user,today:today(),id,savePhotos:photos,lotBusy:lot=>one("SELECT id FROM orders WHERE json_extract(body,'$.lot')=? AND json_extract(body,'$.stage')<4",lot)})
 const log=user.name+' · '+result.msg
 result.x.log.unshift([stamp(),log])
 run('INSERT INTO orders VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,body=excluded.body',id,(existing?.version||0)+1,JSON.stringify(result.x))
 audit(user.id,b.action,log,id,result.record)
 if(b.draft)check([0,2].includes(user.role)&&run('UPDATE drafts SET reviewed=? WHERE id=? AND reviewed IS NULL',user.id,b.draft).changes,'建议已处理',409)
 return {id,msg:result.msg}
}
function state(user){
 const orders=all('SELECT * FROM orders ORDER BY id DESC').map(r=>({...JSON.parse(r.body),version:r.version})).filter(x=>canRead(user,x))
 const allowed=new Set(orders.map(x=>x.id))
 const events=all('SELECT * FROM audit WHERE oid IS NOT NULL ORDER BY id DESC LIMIT 40').map(r=>[r.stamp.slice(5,16),String(r.oid),r.note,({plan:'Split',report:'Factory',buy:'ShoppingCart',supply:'ShoppingCart',ship:'Truck',qc:'ClipboardCheck'})[r.action]||'FileText'])
 return {user,...catalog(),orders,events:events.filter(e=>allowed.has(e[1])),handled:[],ai:ai.status,today:today()}
}
const port=Number(process.env.ORDER_PORT||38128),addr='127.0.0.1:'+port
const attempts=new Map()
const server=createServer(async(req,res)=>{
 const send=(status,body,mime)=>{res.writeHead(status,{'Content-Type':mime||'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});res.end(mime?body:JSON.stringify(body))}
 const ok=data=>send(200,data)
 const path=req.url,post=req.method==='POST'
 try{
  check(req.headers.host===addr&&(!req.headers.origin||req.headers.origin==='http://'+addr),'来源不匹配',403)
  if(path==='/'&&req.method==='GET')return send(200,html,'text/html;charset=utf-8')
  const photo=/^\/photos\/([a-f0-9-]+)$/.exec(path)
  check((req.headers['x-orders']==='1'||photo&&!post)&&(post||req.method==='GET'),'无效请求',403)
  let b={}
  if(post){
   let size=0,parts=[]
   for await(const part of req){size+=part.length;check(size<=(path==='/order'?36*1024*1024:3*1024*1024),'请求体过大',413);parts.push(part)}
   b=JSON.parse(Buffer.concat(parts).toString('utf8'))
  }
  const token=hash(/(?:^|;\s*)octo=([a-f0-9]{64})/.exec(req.headers.cookie||'')?.[1]||'')
  const user=one('SELECT '+members+' FROM users WHERE active=1 AND id=(SELECT uid FROM sessions WHERE token=? AND expires>?)',token,Date.now())
  if(!post&&path==='/session')return ok({setup:empty(),user:user||null})
  if(post&&(path==='/login'||path==='/setup')){
   let account
   if(path==='/setup')account=txn(()=>setup(b))
   else{
    const since=Date.now()-60000
    const prev=(attempts.get('local')||[]).filter(t=>t>since)
    check(prev.length<12,'尝试过多，稍后再试',429)
    attempts.set('local',[...prev,Date.now()])
    account=one('SELECT * FROM users WHERE login=? AND active=1',b.login)
    check(account&&typeof b.password==='string'&&b.password.length<=128&&timingSafeEqual(derive(b.password,account.salt),account.hash),'账号或密码错误',401)
    attempts.clear()
   }
   const key=randomBytes(32).toString('hex')
   run('DELETE FROM sessions WHERE expires<=? OR token=?',Date.now(),token)
   run('INSERT INTO sessions VALUES(?,?,?)',hash(key),account.id,Date.now()+8*3600000)
   res.setHeader('Set-Cookie','octo='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
   return ok({ok:true})
  }
  check(user,'请重新登录',401)
  if(!post){
   if(photo){
    const pic=one('SELECT * FROM attachments WHERE id=?',photo[1])
    check(pic&&canRead(user,JSON.parse(one('SELECT body FROM orders WHERE id=?',pic.oid).body)),'无此图片',404);return send(200,pic.bytes,pic.mime)
   }
   if(path==='/state')return ok(state(user))
   if(path==='/drafts')return ok(![0,2].includes(user.role)?[]:all('SELECT * FROM drafts WHERE reviewed IS NULL ORDER BY rowid DESC').map(d=>({key:d.id,data:JSON.parse(d.body),time:d.stamp})))
   if(path==='/users'&&!user.role)return ok(all('SELECT '+members+' FROM users'))
   if(path==='/audit'&&!user.role)return ok(all('SELECT stamp,oid,login,note,action FROM audit JOIN users ON uid=users.id ORDER BY audit.id DESC LIMIT 100'))
  }else{
   if(path==='/logout'){run('DELETE FROM sessions WHERE token=?',token);res.setHeader('Set-Cookie','octo=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return ok({ok:true})}
   if(path==='/password'){
    const credentials=one('SELECT hash,salt FROM users WHERE id=?',user.id)
    check(typeof b.password==='string'&&typeof b.newPassword==='string'&&b.newPassword.length>=10&&b.newPassword.length<=128&&timingSafeEqual(derive(b.password,credentials.salt),credentials.hash),'请核对原密码和新密码长度')
    const salt=randomBytes(16).toString('hex')
    txn(()=>{
     run('UPDATE users SET salt=?,hash=? WHERE id=?',salt,derive(b.newPassword,salt),user.id)
     run('DELETE FROM sessions WHERE uid=? AND token<>?',user.id,token)
     audit(user.id,'password','修改本人密码')
    })
    return ok({ok:true})
   }
   if(path==='/users'||path==='/activation'){
    check(!user.role,'需要管理员权限',403)
    return ok(txn(()=>{
     if(path==='/users'){let u=addUser(b);audit(user.id,'account','创建账号 '+u.login)}
     else{
      check(user.id!==b.id&&b.id!==1&&Number.isInteger(b.id),'不能停用本人或初始管理员')
      run('UPDATE users SET active=? WHERE id=?',b.active?1:0,b.id)
      run('DELETE FROM sessions WHERE uid=?',b.id)
      audit(user.id,'account',(b.active?'启用':'停用')+'账号 #'+b.id)
     }
     return {ok:true}
    }))
   }
   if(path==='/order')return ok(txn(()=>transact(b,user)))
   if(path==='/dismiss'){check([0,2].includes(user.role),'无此权限',403);run('UPDATE drafts SET reviewed=? WHERE id=? AND reviewed IS NULL',user.id,b.id);return ok({ok:true})}
   if(path==='/minimax')return ok(await ai.suggest(b))
  }
  send(404,{error:'接口不存在或未开放'})
 }catch(e){
  const status=e.status||400
  send(status,{error:e.status?e.message:'请求未保存，请核对格式和字段'})
 }
})
server.listen(port,'127.0.0.1',()=>console.log('http://'+addr+'/'))
