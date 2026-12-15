import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import {prepare,windows,shift} from './model.mjs'

const routes={sales:'marmoo',expenses:'marmoo?view=expenses',pnl:'pnl',visits:'visits',ingredients:'ingredients',purchases:'purchases'}
const check=(value,msg)=>{if(!value)throw Error('warehouse: '+msg)}
export function archived(directory,index){
 const read=sub=>JSON.parse(readFileSync(resolve(directory,sub,index+'.json'),'utf8'))
 const {p,t}=read('revised')
 return {sales:read('staging'),expenses:t,purchases:p,pnl:read('pnl'),visits:read('visits'),ingredients:read('ingredients')}
}
export async function remote({from,to},fresh,env=process.env,request=fetch){
 const base=new URL(env.MARMOO_BASE_URL)
 check(base.protocol==='https:'&&/^syrve-bi-[a-z0-9-]+-adduakiev-9572s-projects\.vercel\.app$/.test(base.host)
  &&!base.username&&!base.password&&base.pathname==='/'&&!base.search&&!base.hash,'preview origin')
 const token=env.VERCEL_AUTOMATION_BYPASS_SECRET
 check(token,'missing preview access')
 const result={}
 for(const [name,path] of Object.entries(routes)){
  const url=new URL('/api/'+path,base)
  url.searchParams.set('from',from);url.searchParams.set('to',to)
  if(fresh)url.searchParams.set('refresh','1')
  const res=await request(url,{headers:{'x-vercel-protection-bypass':token},redirect:'error',signal:AbortSignal.timeout(67000)})
  check(res.ok,name+' '+from+' HTTP '+res.status)
  const item=await res.json()
  check(item.meta&&!item.error&&(!fresh||item.meta.source==='SYRVE'),name+' '+from+' invalid response')
  result[name]=item
 }
 return result
}
export function sql(records,archive=false){
 // COPY carries base64 only. No dish name, amount or customer-supplied text becomes SQL.
 const rows=records.map(x=>{
  check(/^\d{4}-\d\d-\d\d$/.test(x.from)&&/^\d{4}-\d\d-\d\d$/.test(x.to)&&/^[a-f0-9]{64}$/.test(x.sha256),'batch')
  return [x.from,x.to,x.sha256,Buffer.from(x.raw).toString('base64')].join('\t')
 })
 return [
  'begin;',
  "set local lock_timeout='15s';",
  "select pg_advisory_xact_lock(hashtext('marmoo_bi.sync'));",
  'create temporary table staging_marmoo (f date primary key,t date,h text,body text) on commit drop;',
  'copy staging_marmoo from stdin;',...rows,'\\.',
  'insert into marmoo_bi.snapshots (from_day,to_day,sha256,payload)',
  "select f,t,h,convert_from(decode(body,'base64'),'UTF8')::jsonb from staging_marmoo a",
  archive?'where not exists (select 1 from marmoo_bi.snapshots b where b.from_day=a.f)':'where true',
  'on conflict (from_day,to_day,sha256) do update set captured_at=transaction_timestamp();',
  'commit;',''
 ].join('\n')
}
export async function main(args){
 const arg=prefix=>args.find(a=>a.startsWith(prefix))?.slice(prefix.length)
 const dir=arg('--archive='),out=arg('--sql-out='),test=args.includes('--check'),full=args.includes('--backfill')
 check(args.every(a=>['--check','--backfill'].includes(a)||/^--(sql-out|archive)=.+$/.test(a))&&!(test&&out)&&!(dir&&full),'flags')
 if(!out&&!test){
  const env=process.env
  check(env.PGHOST&&env.PGUSER&&env.PGDATABASE&&env.PGPASSWORD&&['require','verify-ca','verify-full'].includes(env.PGSSLMODE),'PostgreSQL credentials or TLS missing')
 }
 const now=new Date()
 const yesterday=shift(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(now),-1)
 const records=[]
 const parts=windows(dir?'2026-12-13':yesterday,Boolean(dir)||full)
 for(const [index,range] of parts.entries()){
  const recent=Date.parse(yesterday)-Date.parse(range.to)<8*86400000
  const source=dir?archived(dir,parts.length-index-1):await remote(range,recent)
  const block=prepare(range,source)
  records.push(block)
  console.log(range.from,range.to,'OK',block.days,'days, review components',block.warnings.length)
 }
 if(test)return
 const input=sql(records,Boolean(dir))
 if(out){
  writeFileSync(out,input,{mode:0o600,flag:'wx'})
  return
 }
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(PG|PATH$|SYSTEMROOT$|WINDIR$)/i.test(key)))
 const proc=spawnSync('psql',['-X','-q','-w','-v','ON_ERROR_STOP=1'],{env,input,stdio:['pipe','ignore','ignore'],timeout:240000,windowsHide:true})
 check(proc.status===0,'database transaction failed, check psql, permissions and schema')
 console.log('Committed',records.length,'blocks')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 main(process.argv.slice(2)).catch(e=>{
  console.error(e.message.startsWith('warehouse: ')?e.message:'warehouse: input, transport or filesystem error')
  process.exitCode=1
 })
}
