import {gzipSync,gunzipSync} from 'node:zlib'
import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
import {getCache,waitUntil} from '@vercel/functions'

// Inject only verified, compressed blocks in the private function bundle at build time.
const seed=/*PRIVATE_ARCHIVE*/{}
const fixedAt='2026-12-14T17:25:47Z'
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
const store=process.env.MARMOO_STORE_ID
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
const filters=(from,to)=>[period(date,from,to),only('Store.Id',store),only('OrderDeleted','NOT_DELETED'),only('DeletedWithWriteoff','NOT_DELETED')]
const dims=[date,'Store.Id','UniqOrderId.Id','HourOpen','OrderType','Delivery.IsDelivery','DishCode','DishName','DishGroup','Organization']
const metrics=['DishDiscountSumInt','ProductCostBase.ProductCost','DishSumInt','DiscountSum','IncreaseSum','DishAmountInt','DishReturnSum','ProductCostBase.Profit']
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
async function expenses(query,from,to){
 const data=await query('TRANSACTIONS',[postingRange(from,to),only('Organization',org)],
  [time,'Organization','Account.Type','Account.Name','Contr-Account.Name','Counteragent.Name'],['Sum.ResignedSum'])
 const groups=new Map()
 data.filter(r=>['EXPENSES','COST_OF_GOODS_SOLD'].includes(r['Account.Type'])).forEach(r=>{
  check(r.Organization===org&&valid(r[time])&&r[time]>=from&&r[time]<=to,'ledger')
  const part=[r[time],r['Account.Type'],safe(r['Account.Name'])]
  const k=JSON.stringify(part),value=number(r['Sum.ResignedSum'])
  if(!groups.has(k))groups.set(k,[...part,0,0])
  const item=groups.get(k)
  item[3]+=value
  if(['Account.Name','Contr-Account.Name','Counteragent.Name'].some(f=>/glovo|глово/i.test(r[f])))item[4]+=value
 })
 return [...groups.values()]
}
function pack(rows,from,to){
 const keys=new Map(), products=[],orders=new Map(), lines=[],daily={}
 for(const r of rows){
  const d=r[date],id=r['UniqOrderId.Id'],hour=number(r.HourOpen)
  check(r['Store.Id']===store&&r.Organization===org&&valid(d)&&d>=from&&d<=to,'scope')
  check(id&&Number.isInteger(hour)&&hour>=0&&hour<24,'order')
  const item=[safe(r.DishCode),safe(r.DishName),safe(r.DishGroup),safe(r.DishMeasureUnit)]
  const key=JSON.stringify(item)
  if(!keys.has(key)){keys.set(key,products.length);products.push(item)}
  const m=metrics.map(k=>number(r[k]))
  const [net,cost,gross,discount,extra,qty,returns,profit]=m
  const channel=safe(r.OrderType),flag=safe(r['Delivery.IsDelivery'])
  const sum=daily[d]??={net:0,cost:0,gross:0,discount:0,extra:0,qty:0,returns:0,profit:0,orders:0}
  if(!orders.has(id)){orders.set(id,[orders.size,d,hour,channel,flag,optional(r.OrderNum),String(r.OpenTime??'').slice(11,16),optional(r['OrderTime.OrderLength']),optional(r['Delivery.Delay']),optional(r['Delivery.WayDuration'])]);sum.orders++}
  const receipt=orders.get(id)
  check(receipt[1]===d&&receipt[2]===hour&&receipt[3]===channel&&receipt[4]===flag,'duplicate')
  for(const [k,v] of Object.entries({net,cost,gross,discount,extra,qty,returns,profit}))sum[k]+=v
  lines.push([receipt[0],keys.get(key),net,cost,gross,discount,extra,qty,returns,optional(r['Cooking.GuestWaitTime.Avg']),optional(r['Cooking.CookingDuration.Avg'])])
 }
 return {daily,products,receipts:[...orders.values()],lines}
}

async function fresh(from,to,view){
  const query=await session()
  if(view==='expenses')return {expenses:await expenses(query,from,to)}
  const rows=await query('SALES',filters(from,to),[...dims,'DishMeasureUnit','OrderNum','OpenTime','OrderTime.OrderLength','Delivery.Delay','Delivery.WayDuration'],[...metrics,'Cooking.CookingDuration.Avg','Cooking.GuestWaitTime.Avg'])
  const result=pack(rows,from,to)
  const control=await query('SALES',filters(from,to),[date,'Store.Id'],['DishDiscountSumInt','UniqOrderId','ProductCostBase.ProductCost','DiscountSum'])
  check(control.length===Object.keys(result.daily).length&&control.length>0,'coverage')
  for(const row of control){
   const sum=result.daily[row[date]]
   check(row['Store.Id']===store&&sum&&sum.orders===number(row.UniqOrderId),'checks')
   for(const [k,field] of [['net','DishDiscountSumInt'],['cost','ProductCostBase.ProductCost'],['discount','DiscountSum']]){
    check(Math.abs(sum[k]-number(row[field]))<0.02,'control '+k)
   }
  }
  check(control.length===1+(Date.parse(to)-Date.parse(from))/86400000,"coverage")
  return result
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
 if(!store||!org||process.env.VERCEL_ENV!=='preview')return res.status(403).end()
 const {from,to,view='lines'}=req.query
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
 if(req.method!=='GET'||!valid(from)||!valid(to)||to>=today||from<'2026-06-18'||from>to||Date.parse(to)-Date.parse(from)>=28*86400000||!['lines','qa','expenses'].includes(view))return res.status(400).json({error:'range'})
 try{
  const kind=view==='qa'?'lines':view
  const id=from+'_'+to+'_'+kind
  const scope=(kind==='expenses'?'marmoo:tx:v5:':'marmoo:v4:')+store+':'+id
  const forced=req.query.refresh==='1'
  let source='SYRVE',value
  if(!forced){
   try{
    const encrypted=await runtime.get(scope)
    if(encrypted){value=unseal(encrypted,scope);source='cache'}
   }catch{}
   if(!value&&Object.hasOwn(seed,id)){
    value={body:JSON.parse(gunzipSync(Buffer.from(seed[id],'base64')).toString()),asOf:kind==='expenses'?(seed.ledgerAsOf||fixedAt):fixedAt}
    source='archive'
   }
  }
  const recent=Date.parse(today)-Date.parse(to)<=(kind==='expenses'?45:7)*86400000
  const rechecking=!!value&&recent&&Date.now()-Date.parse(value.asOf)>6*3600000
  if(!value)value=await retrieve(scope,from,to,kind)
  else if(rechecking)waitUntil(retrieve(scope,from,to,kind).catch(()=>null))
  const {asOf,body}=value
  const meta={source,asOf,rechecking}
  if(view==='qa')return res.json({meta,daily:body.daily,n:body.lines.length})
  return res.json({...body,meta})
 }catch(e){res.status(502).json({error:/^(auth|report|data|metric|label|ledger|scope|order|duplicate|coverage|checks|control)( |$)/.test(e.message)?e.message:'source'})}
}




