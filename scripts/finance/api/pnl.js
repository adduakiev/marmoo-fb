import {gzipSync,gunzipSync} from 'node:zlib'
import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
import {getCache,waitUntil} from '@vercel/functions'

// Inject only verified, compressed blocks in the private function bundle at build time.
const seed=/*PRIVATE_ARCHIVE*/{}
const fixedAt=seed.asOf
const runtime=getCache()
const inflight=new Map()
const keyMaterial=process.env.SYRVE_CLIENT_SECRET
let key
function encryptionKey(){
 return key??=scryptSync(keyMaterial,'marmoo-olympiiska-v2',32)
}
function seal(value,scope){
 const iv=randomBytes(12)
 const c=createCipheriv('aes-256-gcm',encryptionKey(),iv)
 c.setAAD(Buffer.from(scope))
 const payload=Buffer.concat([c.update(gzipSync(JSON.stringify(value))),c.final()])
 return Buffer.concat([iv,c.getAuthTag(),payload]).toString('base64')
}
function unseal(encoded,scope){
 const b=Buffer.from(encoded,'base64')
 const c=createDecipheriv('aes-256-gcm',encryptionKey(),b.subarray(0,12))
 c.setAuthTag(b.subarray(12,28));c.setAAD(Buffer.from(scope))
 return JSON.parse(gunzipSync(Buffer.concat([c.update(b.subarray(28)),c.final()])).toString())
}
const date='OpenDate.Typed'
const only=(name,value)=>({name,filterType:'IncludeValues',values:[value]})
const period=(name,from,to)=>({name,filterType:'DateRange',periodType:'CUSTOM',from,to,includeLow:true,includeHigh:true})
async function post(path,body,token){
 const response=await fetch('https://api-eu.syrve.live/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(26000)})
 if(!response.ok) throw Error((token?'report':'auth')+' '+response.status)
 return response.json()
}
async function session(){
 const {SYRVE_API_KEY:apiKey,SYRVE_APP_ID:appId,SYRVE_CLIENT_SECRET:clientSecret}=process.env
 const {token}=await post('v2/access_token',{apiKey,appId,clientSecret})
 if(!token)throw Error('auth')
 return async (reportType,filters,groupByRowFields,aggregateFields)=>{
  const {data}=await post('reporting/v1/olap/get',{reportType,filters,groupByRowFields,groupByColFields:[],aggregateFields,buildSummary:false},token)
  if(!Array.isArray(data))throw Error('data')
  return data
 }
}
const org=process.env.MARMOO_ORGANIZATION
const check=(v,msg)=>{if(!v) throw Error(msg)}
const number=v=>{check(v!=null&&String(v).trim()!==''&&Number.isFinite(+v),'metric');return +v}
const safe=v=>{
 const s=String(v??'').trim()
 check(s.length<=240&&!/@|\+380[0-9]{9}/.test(s),'label')
 return s
}
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d
const time='DateTime.DateTyped'
// TRANSACTIONS uses timestamps. Include the final day up to, but excluding, midnight of the next day.
const postingRange=(from,to)=>({...period(time,from,new Date(Date.parse(to)+86400000).toISOString().slice(0,10)),includeHigh:false})
// Keep ledger signs. Only the three P&L account types are returned, never balance accounts or counterparties.
async function fresh(from,to){
 const q=await session()
 const allowed=['INCOME','COST_OF_GOODS_SOLD','EXPENSES']
 const filters=[postingRange(from,to),only('Organization',org),{name:'Account.Type',filterType:'IncludeValues',values:allowed}]
 const money='Sum.ResignedSum'
 const [data,control,sales]=await Promise.all([
  q('TRANSACTIONS',filters,[time,'Organization','Account.Type','Account.Name','TransactionType'],[money]),
  q('TRANSACTIONS',filters,[time,'Organization','Account.Type'],[money]),
  q('SALES',[period(date,from,to),only('Organization',org),only('Store.Name','Олимпийская'),only('OrderDeleted','NOT_DELETED'),only('DeletedWithWriteoff','NOT_DELETED')],[date,'Organization','Store.Name'],['DishDiscountSumInt','ProductCostBase.ProductCost','UniqOrderId'])
 ])
 const sums=new Map(),days=new Set()
 const entries=data.map(r=>{
  const d=r[time],type=r['Account.Type'],v=number(r[money])
  check(valid(d)&&from<=d&&d<=to&&r.Organization===org&&allowed.includes(type),'scope')
  const id=d+type
  sums.set(id,(sums.get(id)||0)+v)
  return [d,type,safe(r['Account.Name']),safe(r.TransactionType),v]
 })
 check(sums.size===control.length,'coverage')
 for(const r of control){
  const key=r[time]+r['Account.Type']
  check(r.Organization===org&&Math.abs(sums.get(key)-number(r[money]))<.02,'control')
  sums.delete(key)
 }
 const checks=sales.map(r=>{
  const d=r[date]
  check(valid(d)&&d>=from&&d<=to&&r.Organization===org&&r['Store.Name']==='Олимпийская'&&!days.has(d),'scope')
  days.add(d)
  return [d,number(r.DishDiscountSumInt),number(r['ProductCostBase.ProductCost']),number(r.UniqOrderId)]
 })
 check(checks.every(([d])=>entries.some(x=>x[0]===d&&x[1]==='INCOME')),'coverage')
 check(days.size===1+(Date.parse(to)-Date.parse(from))/86400000,'coverage')
 return {entries,checks}
}
async function retrieve(scope,from,to){
 if(inflight.has(scope))return inflight.get(scope)
 const promise=(async()=>{
  const body=await fresh(from,to)
  const value={asOf:new Date().toISOString(),body}
  try{await runtime.set(scope,seal(value,scope),{ttl:60*60*24*30})}catch{}
  return value
 })().finally(()=>inflight.delete(scope))
 inflight.set(scope,promise)
 return promise
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(!org||process.env.VERCEL_ENV!=='preview')return res.status(403).end()
 const {from,to,view='pnl'}=req.query
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
 if(req.method!=='GET'||!valid(from)||!valid(to)||to>=today||from<'2026-06-18'||from>to||Date.parse(to)-Date.parse(from)>=28*86400000||view!=='pnl')return res.status(400).json({error:'range'})
 try{
  const kind=view
  const id=from+'_'+to+'_'+kind
  const scope='marmoo:pnl:v1:'+org+':'+id
  const forced=req.query.refresh==='1'
  let source='SYRVE',value
  if(!forced){
   try{
    const encrypted=await runtime.get(scope)
    if(encrypted){value=unseal(encrypted,scope);source='cache'}
   }catch{}
   if(!value&&Object.hasOwn(seed,id)){
    value={body:JSON.parse(gunzipSync(Buffer.from(seed[id],'base64')).toString()),asOf:fixedAt}
    source='archive'
   }
  }
  const recent=Date.parse(today)-Date.parse(to)<=75*86400000
  const rechecking=!!value&&recent&&Date.now()-Date.parse(value.asOf)>6*3600000
  if(!value)value=await retrieve(scope,from,to)
  else if(rechecking)waitUntil(retrieve(scope,from,to).catch(()=>null))
  const {asOf,body}=value
  const meta={source,asOf,rechecking}

  return res.json({...body,meta})
 }catch(e){res.status(502).json({error:/^(auth|report|data|metric|label|ledger|scope|order|duplicate|coverage|checks|control)( |$)/.test(e.message)?e.message:'source'})}
}





