import {monthStart,monthEnd,shift,prevMonth,type Dates} from './economics'
export type Entry=[string,'INCOME'|'EXPENSES'|'COST_OF_GOODS_SOLD',string,string,number]
export type Block={entries:Entry[];checks:[string,number,number,number][]}
export const titles={
 receipts:'Продажі, послуги та знижки',invoice:'Дохід за видатковими накладними',income:'Дохід за обліком',
 product:'Собівартість реалізації',goods:'Собівартість накладних',delivery:'Пряма логістика',loss:'Списання',inventory:'Інвентаризація, нетто',direct:'Інші прямі витрати',
 cogs:'Собівартість разом',gross:'Валовий прибуток',
 staff:'Оплата праці й нарахування',food:'Харчування та заохочення команди',rent:'Оренда',utilities:'Комунальні послуги',platform:'Комісії агрегаторів',bank:'Банк та еквайринг',
 ads:'Реклама і промо',franchise:'Маркетинг франшизи',royalty:'Роялті',materials:'Матеріали, посуд і пакування',service:'Утримання та ремонт',admin:'Офіс, ІТ та безпека',depreciation:'Знос',taxes:'Податки ФОП',other:'Інші витрати',
 opex:'Операційні витрати',operating:'Операційний результат¹',tax:'Податок на прибуток та акциз',result:'Результат за проведеннями'
}
export type Key=keyof typeof titles
export const keys=Object.keys(titles) as Key[]
export const totals:Key[]=['income','cogs','gross','opex','operating','result']
export const regular:Key[]=['rent','utilities','royalty','franchise','staff','platform']
function account([,type,name,txn]:Entry):Key{
 if(type==='INCOME')return txn==='OUTGOING_INVOICE_REVENUE'?'invoice':'receipts'
 if(type==='COST_OF_GOODS_SOLD'){
  if(txn==='OUTGOING_INVOICE')return 'goods'
  if(txn==='INVENTORY_CORRECTION'||/инвентаризац/i.test(name))return 'inventory'
  if(/^Доставка товара/i.test(name))return 'delivery'
  if(txn==='WRITEOFF'||/списан/i.test(name))return 'loss'
  if(/Себестоимость проданных/i.test(name))return 'product'
  return 'direct'
 }
 if(/Налог на прибыль/i.test(name))return 'tax'
 if(/ЕСВ ФОП|Единый налог/i.test(name))return 'taxes'
 if(/Зарплата|ЕСВ|НДФЛ|Военный сбор|затраты на персонал/i.test(name))return 'staff'
 if(/сотрудникам|еда сотрудников|корпоративные/i.test(name))return 'food'
 if(/Аренда/i.test(name))return 'rent'
 if(/Электроэнергия|коммуналь/i.test(name))return 'utilities'
 if(/агрегатор/i.test(name))return 'platform'
 if(/эквайринг|банк/i.test(name))return 'bank'
 if(/роялти/i.test(name))return 'royalty'
 if(/Франшиза маркетинг/i.test(name))return 'franchise'
 if(/маркетинг|реклам|объявления|подарки|дегустац/i.test(name))return 'ads'
 if(/посуда|посуды|материалы|тара и|хозтовары/i.test(name))return 'materials'
 if(/оборудования|ГСМ|транспортные/i.test(name))return 'service'
 if(/пожарники|охрана|канцтовары|по ИТ|РРО|разрешение|картриджа/i.test(name))return 'admin'
 if(/износ/i.test(name))return 'depreciation'
 return 'other'
}
export const ratio=(a:number,b:number)=>b>0?100*a/b:null
export function statement(block:Block,r:Dates){
 const v=Object.fromEntries(keys.map(k=>[k,0])) as Record<Key,number>
 const lines=new Map<Key,Map<string,number>>()
 const inside=([d]:[string,...unknown[]])=>d>=r.from&&d<=r.to
 for(const row of block.entries.filter(inside)){
  const k=account(row),[,type,name,txn,value]=row
  v[k]+=value
  const label=name+' · '+txn
  if(!lines.has(k))lines.set(k,new Map())
  const detail=lines.get(k)!
  detail.set(label,(detail.get(label)||0)+value)
  if(type==='INCOME')v.income+=value
  else if(type==='COST_OF_GOODS_SOLD')v.cogs+=value
  else if(k!=='tax')v.opex+=value
 }
 v.gross=v.income-v.cogs
 v.operating=v.gross-v.opex
 v.result=v.operating-v.tax
 let sales=0,cost=0,count=0
 for(const [,net,c,n] of block.checks.filter(inside)){sales+=net;cost+=c;count+=n}
 return {v,lines,sales,cost,count,r}
}
export type Statement=ReturnType<typeof statement>
export const full=(r:Dates)=>r.from===monthStart(r.from)&&r.to===monthEnd(r.to)
export function gaps(block:Block,r:Dates){
 const warnings:string[]=[]
 for(let d=monthStart(r.from);d<=r.to;d=shift(monthEnd(d),1)){
  if(d<r.from||monthEnd(d)>r.to){warnings.push(d.slice(0,7)+' · неповний місяць');continue}
  const st=statement(block,{from:d,to:monthEnd(d)})
  const missing=regular.filter(k=>!st.lines.has(k))
  if(missing.length)warnings.push(d.slice(0,7)+' · немає проводок за статтями «'+missing.map(k=>titles[k]).join('», «')+'»')
 }
 return warnings
}
const round=(n:number)=>Math.round(n*100)/100
export function estimate(a:Statement,b?:Statement){
 if(!b||!full(a.r)||!full(b.r)||prevMonth(a.r.from)!==b.r.from||monthEnd(a.r.from)!==a.r.to||b.sales<=0||a.sales<=0)return []
 return (['utilities','franchise','royalty','rent'] as Key[]).filter(k=>!a.lines.has(k)&&b.v[k]>0).map(k=>{
  const fixed=k==='utilities'||k==='rent'
  const rate=round(100*b.v[k]/b.sales)
  return {k,fixed,rate,amount:fixed?round(b.v[k]):round(a.sales*rate/100)}
 })
}
export function scenario({v}:Statement,fixedExtra=0,variableExtra=0,normalize=false){
 const variable=v.cogs-v.inventory+v.platform+v.bank+v.franchise+v.royalty+variableExtra
 const fixed=v.opex-v.platform-v.bank-v.franchise-v.royalty+fixedExtra+(normalize?0:v.inventory)
 const contribution=v.income-variable
 const threshold=contribution>0&&v.income>0&&fixed>=0?fixed*v.income/contribution:null
 const operating=contribution-fixed
 return {variable,fixed,threshold,operating,result:operating-v.tax,buffer:threshold==null?null:ratio(v.income-threshold,v.income)}
}

