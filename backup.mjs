import {backup,DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {existsSync,mkdirSync} from 'node:fs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
if(existsSync('.env'))process.loadEnvFile('.env')
const dir=resolve(process.env.ORDER_DATA||'local')
const db=new DatabaseSync(resolve(dir,'orders.sqlite'),{readOnly:true})
mkdirSync(resolve(dir,'backups'),{recursive:true})
const file=resolve(dir,'backups','orders-'+new Date().toISOString().replaceAll(':','-')+'.sqlite')
await backup(db,file)
db.close()
const copy=new DatabaseSync(file)
copy.exec('DELETE FROM sessions;VACUUM;')
if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('备份校验失败')
copy.close()
console.log('备份完成',file)
