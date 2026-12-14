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
const safe=v=>{
 const s=String(v??'').trim()
 check(s.length<=240&&!/@|\+380[0-9]{9}/.test(s),'label')
 return s
}
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d
const time='DateTime.DateTyped'
async function expenses(query,from,to){
 const data=await query('TRANSACTIONS',[period(time,from,to),only('Organization',org)],
  [time,'Organization','Account.Type','Account.Name'],['Sum.ResignedSum'])
 return data.filter(r=>['EXPENSES','COST_OF_GOODS_SOLD'].includes(r['Account.Type'])).map(r=>{
  check(r.Organization===org&&valid(r[time])&&r[time]>=from&&r[time]<=to,'ledger')
  return [r[time],r['Account.Type'],safe(r['Account.Name']),number(r['Sum.ResignedSum'])]
 })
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
  if(!orders.has(id)){orders.set(id,[orders.size,d,hour,channel,flag]);sum.orders++}
  const receipt=orders.get(id)
  check(receipt[1]===d&&receipt[2]===hour&&receipt[3]===channel&&receipt[4]===flag,'duplicate')
  for(const [k,v] of Object.entries({net,cost,gross,discount,extra,qty,returns,profit}))sum[k]+=v
  lines.push([receipt[0],keys.get(key),net,cost,gross,discount,extra,qty,returns])
 }
 return {daily,products,receipts:[...orders.values()],lines}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(!store||!org||process.env.VERCEL_ENV!=='preview')return res.status(403).end()
 const {from,to,view='lines'}=req.query
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
 if(req.method!=='GET'||!valid(from)||!valid(to)||to>=today||from<'2026-06-18'||from>to||Date.parse(to)-Date.parse(from)>=28*86400000||!['lines','qa','expenses'].includes(view))return res.status(400).json({error:'range'})
 try{
  const query=await session()
  if(view==='expenses')return res.json({expenses:await expenses(query,from,to)})
  const rows=await query('SALES',filters(from,to),[...dims,'DishMeasureUnit'],metrics)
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
  if(view==='qa')return res.json({daily:result.daily,n:result.lines.length,channels:[...new Set(result.receipts.map(r=>r[3]))],units:[...new Set(result.products.map(p=>p[3]))]})
  return res.json(result)
 }catch(e){res.status(502).json({error:/^(auth|report|data|metric|label|ledger|scope|order|duplicate|coverage|checks|control)( |$)/.test(e.message)?e.message:'source'})}
}
