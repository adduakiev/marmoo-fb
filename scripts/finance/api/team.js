import {createHmac} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
import {getCache} from '@vercel/functions'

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

const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d
const alias=v=>v?createHmac('sha256',encryptionKey()).update('marmoo:staff:'+v).digest('hex').slice(0,6):'—'
async function load(from,to){
 const q=await session()
 const base=[period(date,from,to),only('Store.Name','Олимпийская')]
 const fields=[date,'Store.Id','OrderDeleted','DeletedWithWriteoff']
 const validRows=[...base,only('OrderDeleted','NOT_DELETED'),only('DeletedWithWriteoff','NOT_DELETED')]
 const [sales,status]=await Promise.all([
  q('SALES',validRows,[date,'Store.Id','OrderType','Delivery.IsDelivery','OrderWaiter.Id','TableNum'],['UniqOrderId','DishDiscountSumInt','DiscountSum']),
  q('SALES',base,fields,['UniqOrderId','DishSumInt']).catch(()=>null)
 ])
 const stores=new Set([...sales,...(status||[])].map(x=>x['Store.Id']))
 if(stores.size!==1||!sales.length)throw Error('scope')
 const lines=sales.map(x=>[x[date],String(x.OrderType||''),x['Delivery.IsDelivery'],alias(x['OrderWaiter.Id']),/^\d{1,5}$/.test(String(x.TableNum))?String(x.TableNum):'',+x.UniqOrderId,+x.DishDiscountSumInt,+x.DiscountSum])
 if(lines.some(x=>!x.slice(5).every(Number.isFinite)))throw Error('metric')
 const changes=status?.filter(x=>x.OrderDeleted!=='NOT_DELETED'||x.DeletedWithWriteoff!=='NOT_DELETED').map(x=>[x[date],x.OrderDeleted,x.DeletedWithWriteoff,+x.UniqOrderId,+x.DishSumInt])??null
 return {lines,changes}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(process.env.VERCEL_ENV!=='preview'||!keyMaterial)return res.status(403).end()
 const {from,to}=req.query
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
 if(req.method!=='GET'||!valid(from)||!valid(to)||to>=today||from<'2026-06-18'||from>to||Date.parse(to)-Date.parse(from)>=28*86400000)return res.status(400).json({error:'range'})
 const id='marmoo:ops:v1:'+from+':'+to
 try{
  if(req.query.refresh!=='1')try{const v=await runtime.get(id);if(v)return res.json({...unseal(v,id),meta:{source:'cache'}})}catch{}
  if(!inflight.has(id))inflight.set(id,load(from,to).finally(()=>inflight.delete(id)))
  const value=await inflight.get(id)
  try{await runtime.set(id,seal(value,id),{ttl:21600})}catch{}
  return res.json({...value,meta:{source:'SYRVE'}})
 }catch(e){res.status(502).json({error:/^(auth|report|scope|metric|data)( |$)/.test(e.message)?e.message:'source'})}
}
