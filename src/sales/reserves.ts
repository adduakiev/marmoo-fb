import {group,summarize,grainLabel,span,weekday,shift,type Row,type Dates} from './economics'
import {family} from './dishCatalog'
import {isServiceProduct} from './semantic'
import {keys,totals,full,statement,type Block,type Key,type Statement} from './pnl'

const pos=(x:number)=>Math.max(0,x)
const sum=<T,>(items:T[],value:(r:T)=>number)=>items.reduce((n,r)=>n+value(r),0)
const valid=(x:Row)=>x.code&&x.channel&&x.channel!=='Без каналу'&&x.unit&&x.dish&&!isServiceProduct(x.dish)&&!/персонал|співробіт|сотрудник|штат|округлен/iu.test(x.dish)
 &&x.qty>0&&x.cost>0&&x.gross>0&&x.disc>=0&&x.disc<=x.gross&&!x.returns&&x.net>=0
 &&Math.abs(x.gross-x.disc+(x.extra||0)-x.net)<.02
const identity=(x:Row)=>JSON.stringify([x.channel,x.category,x.unit,x.code,family(x)])
export function consistent(rows:Row[],block:Block,r:Dates){
 const byDay=group(rows,x=>x.date)
 const checks=block.checks.filter(([day])=>day>=r.from&&day<=r.to)
 if(checks.length!==span(r.from,r.to)||byDay.size!==checks.length)return false
 for(const [day,net,cost,n] of checks){
  const x=summarize(byDay.get(day)||[])
  if(Math.abs(x.net-net)>.02||Math.abs(x.cost-cost)>.02||x.orders!==n)return false
  byDay.delete(day)
 }
 return !byDay.size
}
export function opportunities(rows:Row[],base:Row[],minimum=5){
 const now=group(rows.filter(valid),identity),prior=group(base.filter(valid),identity)
 return Array.from(now,([id,items])=>{
  const a=summarize(items),b=summarize(prior.get(id)||[])
  if(a.orders<minimum||!b.orders||b.orders<minimum)return null
  const current=a.cost/a.qty,before=b.cost/b.qty
  const cost=pos(current-before)*a.qty
  const discount=pos(a.disc/a.gross-b.disc/b.gross)*a.gross
  // An increase in selling price may already have offset higher cost or discount.
  const decline=pos(b.profit/b.qty-a.profit/a.qty)*a.qty
  const potential=Math.min(decline,cost+discount)
  const factor=cost+discount>0?potential/(cost+discount):0
  const x=items[0]
  return {id,items,a,b,channel:x.channel,category:x.category,dish:family(x),code:x.code,unit:x.unit,
   aliases:x.aliases||x.dish,current,before,cost:cost*factor,discount:discount*factor,potential,decline}
 }).filter(x=>x!=null).sort((x,y)=>y.potential-x.potential)
}
export type Pair=ReturnType<typeof opportunities>[number]
export function aggregate(list:Pair[]){
 return {potential:sum(list,x=>x.potential),cost:sum(list,x=>x.cost),discount:sum(list,x=>x.discount),
  sales:sum(list,x=>x.a.net),count:list.filter(x=>x.potential>=.005).length}
}
export function ranking(list:Pair[],dim:'channel'|'category'|'dish'){
 return Array.from(group(list,x=>x[dim]),([name,pairs])=>({name,pairs,...aggregate(pairs)}))
 .sort((a,b)=>b.potential-a.potential||b.sales-a.sales)
}
// Allocate each already capped opportunity once, never re-estimate it for a smaller sample.
export function trend(list:Pair[],grain:string,r:Dates){
 const dates=new Map<string,number>()
 for(let t=Date.parse(r.from);t<=Date.parse(r.to);t+=86400000)dates.set(grainLabel(new Date(t).toISOString().slice(0,10),grain),0)
 for(const x of list)for(const item of x.items){
  const k=grainLabel(item.date,grain)
  dates.set(k,(dates.get(k)||0)+x.cost*item.qty/x.a.qty+x.discount*item.gross/x.a.gross)
 }
 return Array.from(dates,([date,value])=>({date,value}))
}
export function movements(rows:Row[],base:Row[]){
 const now=group(rows,x=>x.channel),before=group(base,x=>x.channel)
 return Array.from(new Set([...now.keys(),...before.keys()]),name=>{
  const a=summarize(now.get(name)||[]),b=summarize(before.get(name)||[])
  const delta=a.profit-b.profit
  const volume=a.orders&&b.orders?(a.orders-b.orders)*b.perOrder:null
  return {name,a,b,delta,volume,per:volume==null?null:delta-volume}
 }).sort((x,y)=>x.delta-y.delta)
}
const included:Key[]=['loss','materials']
function complete(block:Block,s:Statement,k:Key){
 if(!full(s.r)||!s.count)return false
 const months=new Set(block.checks.map(x=>x[0]).filter(d=>d>=s.r.from&&d<=s.r.to).map(d=>d.slice(0,7)))
 for(const m of months){
  const v=statement(block,{from:m+'-01',to:m+'-31'})
  if(!v.lines.has(k)||v.v[k]<=0||Array.from(v.lines.get(k).values()).some(n=>n<0))return false
 }
 return true
}
export function spending(block:Block,a:Statement,b:Statement){
 return keys.filter(k=>!totals.includes(k)&&!['receipts','invoice'].includes(k)).map(k=>{
  const current=a.lines.has(k)?a.v[k]:null,prior=b.lines.has(k)?b.v[k]:null
  const unit=current!=null&&a.count?current/a.count:null,baseUnit=prior!=null&&b.count?prior/b.count:null
  const comparable=included.includes(k)&&complete(block,a,k)&&complete(block,b,k)
  const potential=comparable?pos(unit-baseUnit)*a.count:null
  return {k,current,prior,unit,baseUnit,potential,change:current==null||prior==null?null:current-prior}
 }).sort((x,y)=>(y.potential??-1)-(x.potential??-1)||(y.current||0)-(x.current||0))
}



// Hold the current calendar mix constant. Missing operating days are already blocked by consistent().
export function dayparts(rows:Row[],base:Row[],range:Dates,previous:Dates){
 const days=(r:Dates)=>Array.from({length:span(r.from,r.to)},(_,i)=>weekday(shift(r.from,i)))
 const a=days(range),b=days(previous)
 const weights=Array.from({length:7},(_,i)=>a.filter(x=>x===i).length/b.filter(x=>x===i).length)
 if(weights.some((n,i)=>a.includes(i)&&!Number.isFinite(n)))return []
 const periods=['До 12:00','12:00–15:59','16:00–18:59','Від 19:00']
 const part=(h:number)=>h<12?0:h<16?1:h<19?2:3
 const counts=(data:Row[],adjust:boolean)=>{
  const checks=new Set<string>(),result=[0,0,0,0]
  for(const x of data){
   if(checks.has(x.receipt))continue
   if(x.hour==null||!x.receipt)return null
   checks.add(x.receipt)
   result[part(x.hour)]+=adjust?weights[weekday(x.date)]:1
  }
  return result
 }
 const current=counts(rows,false),expected=counts(base,true)
 if(!current||!expected)return []
 return periods.map((label,i)=>({label,count:current[i],expected:expected[i],delta:current[i]-expected[i]})).sort((x,y)=>x.delta-y.delta)
}

