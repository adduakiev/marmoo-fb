import {channel,group,monthEnd,monthStart,prevMonth,shift,span,summarize,weekday,within,type Data,type Dates,type Row} from './economics'
import {catalog,family} from './dishCatalog'
import {audit,component} from './ingredients'
import {gaps,statement} from './pnl'
import {consistent} from './reserves'
import {dates,employee,retail,tickets} from './traffic'
import {isServiceProduct} from './semantic'

const sum=<T,>(a:T[],f:(x:T)=>number)=>a.reduce((s,x)=>s+f(x),0)
export const latest=(data:Data)=>data.rows.reduce((d,x)=>x.date>d?x.date:d,'')
const first=(d:string)=>shift(d,-27)
function complete(rows:Row[],period:Dates){
 const ds=new Set(rows.map(x=>x.date))
 return dates(period).every(d=>ds.has(d))&&rows.every(x=>!!x.receipt&&!!x.channel&&Number.isFinite(x.net)&&Number.isFinite(x.cost))
}
function factors(range:Dates,delta:number){
 const weights=Array<number>(7).fill(0)
 for(const d of dates(range))weights[weekday(d)]+=(1+delta/100)/4
 return (r:{date:string})=>weights[weekday(r.date)]
}
function track(rows:Row[]){
 const daily=group(rows,x=>x.date)
 const checks=tickets(retail(rows))
 const byDate=group(checks,x=>x.date)
 return Array.from(daily,([date,list])=>({date,net:sum(list,x=>x.net),count:byDate.get(date)?.length||0}))
}
function error(rows:Row[],end:string){
 const period={from:shift(end,-34),to:end},part=rows.filter(x=>within(x,period))
 if(!complete(part,period))return null
 const history=track(part)
 const actual=history.filter(x=>x.date>shift(end,-7))
 const residual=sum(actual,a=>Math.abs(a.net-sum(history.filter(x=>x.date<=shift(end,-7)&&weekday(x.date)===weekday(a.date)),x=>x.net)/4))
 const revenue=sum(actual,x=>x.net)
 return revenue>0?100*residual/revenue:null
}
function hall(data:Data,rows:Row[],period:Dates){
 const visits=group((data.visits||[]).filter(v=>within({date:v[0]},period)&&channel(v[1],v[2])==='Зал'),v=>v[0])
 const byDay=group(rows.filter(x=>x.channel==='Зал'),x=>x.date)
 const result=new Map<string,number>()
 for(const d of dates(period)){
  const vs=visits.get(d)||[],items=byDay.get(d)||[],stats=summarize(items),count=stats.orders||0
  if(count!==sum(vs,x=>x[3])||count!==sum(vs,x=>x[5])||Math.abs(stats.net-sum(vs,x=>x[4]))>.02)return null
  const people=sum(vs,x=>x[6])
  if(!Number.isFinite(people)||people<count)return null
  result.set(d,people-count+tickets(retail(items)).length)
 }
 return byDay.size?result:null
}
export function history(data:Data){
 const end=latest(data)
 if(!end)return null
 const period={from:first(end),to:end},rows=data.rows.filter(x=>within(x,period))
 if(!complete(rows,period)||data.missing?.some(d=>d>=period.from&&d<=end))return null
 const ok=!!data.pnl&&consistent(rows,data.pnl,period)
 const posted=(data.postings||[]).filter(x=>within(x,period))
 const parts=posted.length&&!audit(rows,posted).length?posted.flatMap(x=>x.parts):[]
 const channels=Array.from(new Set(rows.map(x=>x.channel))).sort()
 return {end,period,rows:catalog(rows),channels,parts,guests:hall(data,rows,period),ok,
  loss:ok?statement(data.pnl,period).v.loss:null,error:error(data.rows,end)}
}
type History=ReturnType<typeof history>
function breakdown(rows:Row[],by:(x:Row)=>string,w:(x:Row)=>number){
 const receipts=group(tickets(retail(rows)),by)
 return Array.from(group(rows,by),([label,items])=>({
  label,count:sum(receipts.get(label)||[],w),sales:sum(items,x=>w(x)*x.net)
 }))
}
export function project(h:History,range:Dates,delta:number,c=''){
 if(!h||!range.from||!range.to||!(range.from>h.end&&range.to>=range.from&&span(range.from,range.to)<=92)||!Number.isFinite(delta)||Math.abs(delta)>100)return null
 const w=factors(range,delta)
 const rows=c?h.rows.filter(x=>x.channel===c):h.rows
 const visits=h.guests&&(!c||c==='Зал')?h.guests:null
 const history=track(rows)
 const timeline=dates(range).map(date=>{
  const same=history.filter(x=>weekday(x.date)===weekday(date))
  const mul=(1+delta/100)/4
  return {date,count:mul*sum(same,x=>x.count),sales:mul*sum(same,x=>x.net),
   guests:visits?mul*sum(same,x=>visits.get(x.date)||0):null}
 })
 const count=sum(timeline,x=>x.count),sales=sum(timeline,x=>x.sales)
 const guests=visits?sum(timeline,x=>x.guests):null
 const hours=breakdown(rows,x=>x.hour==null?'—':String(x.hour).padStart(2,'0')+':00',w).sort((a,b)=>a.label.localeCompare(b.label))
 const channels=breakdown(h.rows,x=>x.channel,w).sort((a,b)=>b.sales-a.sales)
 const dishes=Array.from(group(retail(rows).filter(x=>x.qty>0&&!x.returns&&!isServiceProduct(x.dish)&&!employee([x])&&!/штат|округлен/iu.test(x.dish)),x=>JSON.stringify([family(x),x.unit,x.category])),
  ([id,items])=>({id,name:family(items[0]),unit:items[0].unit,category:items[0].category,aliases:items[0].aliases,
   days:new Set(items.map(x=>x.date)).size,qty:sum(items,x=>x.qty*w(x)),sales:sum(items,x=>x.net*w(x))}))
  .filter(x=>x.qty>0).sort((a,b)=>b.sales-a.sales)
 const materials=c?[]:Array.from(group(h.parts,x=>component(x)),([id,xs])=>({
  id,name:xs[0].name,unit:xs[0].unit,code:xs[0].code,qty:sum(xs,x=>x.qty*w(x)),amount:sum(xs,x=>x.cost*w(x))
 })).filter(x=>x.qty>0).sort((a,b)=>b.amount-a.amount)
 return {timeline,count,sales,guests,channels,dishes,hours,materials,avg:count>0?sales/count:null,
  loss:c||h.loss==null?null:h.loss/28*timeline.length*(1+delta/100)}
}

// The monthly budget covers the establishment, independently of the drill-down filters.
export function monthly(data:Data,h:History,delta:number){
 const {end}=h
 const current={from:monthStart(end),to:end}
 const closed=data.rows.filter(x=>within(x,current))
 if(!complete(closed,current))return null
 const total=monthEnd(end)
 const remaining={from:shift(end,1),to:total}
 const w=factors(remaining,delta)
 const actual=summarize(closed)
 const future=sum(h.rows,x=>x.net*w(x)),cost=actual.cost+sum(h.rows,x=>x.cost*w(x))
 const sales=actual.net+future
 const simple={actual:actual.net,future,sales,cost,total,end,days:span(remaining.from,total)}
 const block=data.pnl
 if(!block||!h.ok||!consistent(closed,block,current))return {...simple,pnl:null}
 const now=statement(block,current)
 const previous=prevMonth(end)
 const base=[previous,prevMonth(previous)].map(from=>({from,to:monthEnd(from)})).find(p=>
  !gaps(block,p).length&&consistent(data.rows.filter(x=>within(x,p)),block,p)&&statement(block,p).sales>0)
 if(!base)return {...simple,pnl:null}
 const ref=statement(block,base)
 const ratio=sales/ref.sales
 // Prior month fixed costs carried once. Aggregator fees, acquiring, franchise and royalty scale with sales.
 const variable=['platform','bank','franchise','royalty'] as const
 const forecast=sum([...variable],k=>Math.max(now.v[k],ref.v[k]*ratio))
 const other=ref.v.opex-sum([...variable],k=>ref.v[k])
 const booked=now.v.opex-sum([...variable],k=>now.v[k])
 const opex=forecast+Math.max(booked,other)
 const direct=now.v.cogs-now.v.product+(ref.v.loss+ref.v.delivery+ref.v.direct)*future/ref.sales
 const income=now.v.income+future
 const cogs=cost+direct+(now.v.product-actual.cost)
 const operating=income-cogs-opex
 return {...simple,pnl:{income,cogs,opex,operating,base:base.from,loss:now.v.loss,projectedLoss:now.v.loss+ref.v.loss*future/ref.sales}}
}

