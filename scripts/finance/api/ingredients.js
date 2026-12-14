import {gzipSync,gunzipSync} from 'node:zlib'
import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
import {getCache,waitUntil} from '@vercel/functions'

// Inject only verified, compressed blocks in the private function bundle at build time.
const seed=/*PRIVATE_ARCHIVE*/{}
const fixedAt=seed.asOf
const cards=/*PRIVATE_CARDS*/[]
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
const optional=v=>v==null||v===''?null:number(v)
const safe=v=>{
 const s=String(v??'').trim()
 check(s.length<=240&&!/@|\+380[0-9]{9}/.test(s),'label')
 return s
}
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d
const time='DateTime.DateTyped'
// TRANSACTIONS uses timestamps. Include the final day up to, but excluding, midnight of the next day.
const postingRange=(from,to)=>({...period(time,from,new Date(Date.parse(to)+86400000).toISOString().slice(0,10)),includeHigh:false})
// Only one side of session write-offs. The inventory side contains the mirror postings.
async function fresh(from,to){
 const q=await session()
 const filters=[postingRange(from,to),only('Organization',org),only('Account.Type','COST_OF_GOODS_SOLD'),only('TransactionType','SESSION_WRITEOFF')]
 const metrics=['Amount','Contr-Amount','Sum.ResignedSum']
 const dims=[time,'Organization','Product.Num','Product.MeasureUnit','Contr-Product.Num','Contr-Product.Name','Contr-Product.MeasureUnit']
 const rows=await q('TRANSACTIONS',filters,dims,metrics)
 const checkRows=await q('TRANSACTIONS',filters,[time,'Organization'],['Sum.ResignedSum'])
 const daily=new Map(),items=new Map(),dishes=new Map()
 for(const r of rows){
  const d=r[time]
  check(r.Organization===org&&valid(d)&&d>=from&&d<=to,'scope')
  const code=safe(r['Product.Num']),unit=safe(r['Product.MeasureUnit'])
  const qty=number(r.Amount), amount=number(r['Contr-Amount']),cost=number(r['Sum.ResignedSum'])
  const key=JSON.stringify([d,code,unit])
  if(!dishes.has(key))dishes.set(key,[d,code,unit,0,0,[]])
  const dish=dishes.get(key)
  dish[3]+=qty
  dish[4]+=cost
  const part=[safe(r['Contr-Product.Num']),safe(r['Contr-Product.Name']),safe(r['Contr-Product.MeasureUnit'])]
  if(part[0]||part[1]||cost||amount){
   const k=JSON.stringify(part)
   if(!items.has(k))items.set(k,[items.size,part])
   dish[5].push([items.get(k)[0],amount,cost])
  }
  daily.set(d,(daily.get(d)||0)+cost)
 }
 check(checkRows.length===daily.size,'coverage')
 for(const r of checkRows)check(r.Organization===org&&Math.abs(daily.get(r[time])-number(r['Sum.ResignedSum']))<.02,'control')
 return {items:[...items.values()].map(x=>x[1]),dishes:[...dishes.values()]}
}
async function retrieve(scope,from,to,view){
 if(inflight.has(scope))return inflight.get(scope)
 const promise=(async()=>{
  const body=await fresh(from,to,view)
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
 const {from,to,view='ingredients'}=req.query
 if(req.method==='GET'&&view==='cards')return res.json({cards,meta:{source:'archive'}})
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
 if(req.method!=='GET'||!valid(from)||!valid(to)||to>=today||from<'2026-06-18'||from>to||Date.parse(to)-Date.parse(from)>=28*86400000||view!=='ingredients')return res.status(400).json({error:'range'})
 try{
  const kind=view
  const id=from+'_'+to+'_'+kind
  const scope='marmoo:ingredients:v1:'+org+':'+id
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
  const recent=Date.parse(today)-Date.parse(to)<=45*86400000
  const rechecking=!!value&&recent&&Date.now()-Date.parse(value.asOf)>6*3600000
  if(!value)value=await retrieve(scope,from,to,kind)
  else if(rechecking)waitUntil(retrieve(scope,from,to,kind).catch(()=>null))
  const {asOf,body}=value
  const meta={source,asOf,rechecking}

  return res.json({...body,meta})
 }catch(e){res.status(502).json({error:/^(auth|report|data|metric|label|ledger|scope|order|duplicate|coverage|checks|control)( |$)/.test(e.message)?e.message:'source'})}
}





