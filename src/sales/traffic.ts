import {channel,group,weekday,grainLabel,shift,span,summarize,type Row,type Dates} from './economics'
import {family} from './dishCatalog'
import {isServiceProduct} from './semantic'
import type {Block} from './pnl'
export type Visit=[string,string,string,number,number,number,number,number,number,number,number,number,number]
export const dates=(r:Dates)=>Array.from({length:span(r.from,r.to)},(_,i)=>shift(r.from,i))
export const cnt=(r:Row[])=>new Set(r.map(x=>x.receipt)).size
export const employee=(rows:Row[])=>rows.every(x=>/персонал|сотрудник|співробіт/iu.test(x.dish))
export function retail(rows:Row[]){
 const excluded=new Set<string>()
 for(const [id,items] of group(rows,x=>x.receipt)){
  if(employee(items)||items.reduce((n,r)=>n+r.net,0)<=.005)excluded.add(id)
 }
 return rows.filter(x=>!excluded.has(x.receipt))
}
export function calendar(a:Dates,b?:Dates){
 const current=dates(a),prior=b?dates(b):[]
 const counts=(values:string[])=>Array.from({length:7},(_,i)=>values.filter(d=>weekday(d)===i).length)
 const ca=counts(current),cb=counts(prior)
 const matched=!!b&&ca.every((n,i)=>!n||cb[i]>0)
 const weights=ca.map((n,i)=>matched?(cb[i]?n/cb[i]:0):b?current.length/prior.length:0)
 return {current,prior,matched,ca,cb,weight:(d:string)=>weights[weekday(d)]}
}
type Calendar=ReturnType<typeof calendar>
export function tickets(rows:Row[]){
 const seen=new Set<string>()
 return rows.filter(x=>{if(seen.has(x.receipt))return false;seen.add(x.receipt);return true})
}
export function matrix(a:Row[],b:Row[],cal:Calendar){
 const now=tickets(a),before=tickets(b)
 const hours=[...new Set([...now,...before].map(x=>x.hour))].sort((x,y)=>x-y)
 return Array.from({length:7},(_,i)=>hours.map(h=>{
  const current=now.filter(x=>x.hour===h&&weekday(x.date)===i).length
  const prior=before.filter(x=>x.hour===h&&weekday(x.date)===i).length
  const expected=cal.ca[i]&&cal.cb[i]?prior*cal.ca[i]/cal.cb[i]:null
  return {i,h,current,prior,expected,delta:expected==null?null:current-expected}
 }))
}
export function series(a:Row[],b:Row[],cal:Calendar,grain:string){
 const now=group(tickets(a),x=>x.date),base=group(tickets(b),x=>String(weekday(x.date)))
 return Array.from(group(cal.current,d=>grainLabel(d,grain)),([date,ds])=>{
  const actual=ds.reduce((s,d)=>s+(now.get(d)?.length||0),0)
  const expected=!cal.prior.length?null:cal.matched?ds.reduce((s,d)=>s+(base.get(String(weekday(d)))?.length||0)/cal.cb[weekday(d)],0):cnt(b)*ds.length/cal.prior.length
  return {date,from:ds[0],to:ds.at(-1),actual,expected}
 })
}
function price(rows:Row[]){
 const prices=Array.from(group(rows,x=>(x.gross/x.qty).toFixed(2)),([value,items])=>({value:+value,qty:items.reduce((s,x)=>s+x.qty,0)}))
 return prices.sort((x,y)=>y.qty-x.qty||x.value-y.value)[0]?.value??null
}
export function dishes(a:Row[],b:Row[],cal:Calendar){
 const filter=(x:Row)=>x.qty>0&&x.net>0&&!x.returns&&!isServiceProduct(x.dish)&&!employee([x])
 const cur=group(a.filter(filter),family),base=group(b.filter(filter),family)
 const n=cnt(a),m=cnt(b)
 return Array.from(new Set([...cur.keys(),...base.keys()]),name=>{
  const x=cur.get(name)||[],y=base.get(name)||[]
  const current=cnt(x),prior=cnt(y)
  const expected=cal.prior.length?tickets(y).reduce((s,r)=>s+cal.weight(r.date),0):null
  return {name,current,prior,expected,price:price(x),oldPrice:price(y),delta:expected==null?null:current-expected,
   currentShare:n?100*current/n:null,baseShare:m?100*prior/m:null,
   aliases:[...new Set([...x,...y].map(v=>v.aliases||v.dish))].join(' ')}
 }).sort((x,y)=>cal.prior.length?x.delta-y.delta:y.current-x.current)
}
export function recovery(rows:Row[],base:Row[],cal:Calendar,normalized:boolean,rate:number){
 const x=summarize(rows),y=summarize(base)
 const target=normalized?base.reduce((s,r)=>s+(r.net-r.cost)*cal.weight(r.date),0):y.profit
 const gap=Math.max(0,target-x.profit)
 const contribution=x.perOrder*rate/100
 return {gap,target,contribution,need:gap<.005?0:contribution>0?Math.ceil(gap/contribution):null}
}
export function guestStats(rows:Row[],block:Block,visits:Visit[],r:Dates){
 const v=visits.filter(x=>x[0]>=r.from&&x[0]<=r.to)
 const signature=(day:string,c:string)=>JSON.stringify([day,c])
 const lines=group(rows,x=>signature(x.date,x.channel))
 const check=group(v,x=>signature(x[0],channel(x[1],x[2])))
 if(!v.length||lines.size!==check.size)return null
 const sum=(rs:Visit[],j:number)=>rs.reduce((s,x)=>s+Number(x[j]),0)
 for(const [k,list] of lines){
  const xs=check.get(k),a=summarize(list)
  if(!xs||a.orders!==sum(xs,3)||Math.abs(a.net-sum(xs,4))>.02)return null
 }
 const channels=Array.from(group(v,x=>channel(x[1],x[2])),([name,items])=>({
  name,count:sum(items,3),recorded:sum(items,5),guests:sum(items,6),multi:sum(items,7),loyal:sum(items,8),
  paid:sum(items,9),paidNet:sum(items,10),other:sum(items,3)-sum(items,9)
 })).sort((x,y)=>y.count-x.count)
 const outside=v.filter(x=>channel(x[1],x[2])!=='Glovo')
 const ledger=block.entries.filter(([d,t,n,k])=>d>=r.from&&d<=r.to&&t==='INCOME'&&/glovo|глово/i.test(n)&&k==='SALES_REVENUE')
 return {channels,outside:sum(outside,9),outsideNet:sum(outside,10),paidNet:sum(v,10),paid:sum(v,9),
  ledger:ledger.length?ledger.reduce((s,x)=>s+x[4],0):null}
}


