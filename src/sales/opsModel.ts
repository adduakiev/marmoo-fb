import {group,summarize,within,weekday,type Data,type Dates,type Row} from './economics'
import {retail,tickets,dates} from './traffic'
import {catalog,family} from './dishCatalog'
import {statement} from './pnl'
import {consistent} from './reserves'
import {isServiceProduct} from './semantic'

const sum=<T,>(xs:T[],f:(x:T)=>number)=>xs.reduce((v,x)=>v+f(x),0)
const ratio=(a:number,b:number)=>a!=null&&b>0?a/b:null
const q90=(ns:number[])=>ns.length?[...ns].sort((a,b)=>a-b)[Math.ceil(ns.length*.9)-1]:null
export function operations(data:Data,r:Dates){
 const raw=data.rows.filter(x=>within(x,r))
 if(!raw.length||!data.pnl||raw.some(x=>!x.receipt)||!consistent(raw,data.pnl,r))return null
 const rows=retail(raw),all=summarize(raw),stats=summarize(rows)
 const ledger=statement(data.pnl,r)
 const staff=ledger.lines.has('staff')?ledger.v.staff:null
 const losses=ledger.lines.has('loss')?ledger.v.loss:null
 const lossLines=[...(ledger.lines.get('loss')||[])].sort((a,b)=>b[1]-a[1])
 const calendar=dates(r)
 const hall=tickets(rows.filter(x=>x.channel==='Зал'))
 const valid=hall.filter(x=>x.duration>0&&x.duration<=720)
 const hallDuration=valid.length>=10&&valid.length*2>=hall.length?sum(valid,x=>x.duration)/valid.length:null
 const service=catalog(rows.filter(x=>x.qty>0&&x.net>0&&!x.returns&&x.dish&&!isServiceProduct(x.dish)))
 return {raw,all,stats,rows,staff,losses,lossLines,calendar,service,hall:hall.length,hallDuration,measured:valid.length}
}
export type Period=ReturnType<typeof operations>
export function throughput(x:Period,personHours:number,tables:number,parties:number){
 return {sales:ratio(x.stats.net,personHours),orders:ratio(x.stats.orders,personHours),profit:ratio(x.stats.profit,personHours),
  turns:ratio(parties,tables*x.calendar.length),checks:ratio(x.hall,tables*x.calendar.length)}
}
export function shifts(x:Period,dow:number,start:number,end:number,team:number,rate:number,capacity:number){
 const selected=(d:string)=>dow<0||weekday(d)===dow
 const calendar=x.calendar.filter(selected)
 const days=calendar.length
 const pool=x.rows.filter(r=>selected(r.date))
 const grouped=group(pool,r=>String(r.hour))
 const hours=Array.from({length:Math.max(0,end-start)},(_,i)=>{
  const h=start+i,lines=grouped.get(String(h))||[]
  const stats=summarize(lines)
  const counts=group(tickets(lines),r=>r.date)
  const peak=q90(calendar.map(d=>counts.get(d)?.length||0))
  const target=capacity>0&&peak!=null?Math.ceil(peak/capacity):null
  const pay=rate!=null&&team>0?rate*team:null
  const profit=ratio(stats.profit,days)
  return {h,orders:stats.orders||0,avg:ratio(stats.orders||0,days),peak,target,
   net:ratio(stats.net,days),cost:ratio(stats.cost,days),profit,
   perPerson:ratio(stats.orders||0,days*team),pay,left:pay!=null&&profit!=null?profit-pay:null}
 })
 const remainder=tickets(pool).length-sum(hours,x=>x.orders)
 const eligible=days>0&&hours.length>0
 const left=eligible&&hours.every(x=>x.left!=null)?sum(hours,x=>x.left):null
 return {days,hours,remainder,left,top:eligible?[...hours].sort((a,b)=>b.avg-a.avg)[0]:null}
}
export function kitchen(items:Row[],field:'wait'|'cook',target:number){
 const sample=(rs:Row[])=>{
  const times=rs.map(x=>x[field]).filter(n=>n>0&&n<=14400).map(n=>n/60).sort((a,b)=>a-b)
  const n=times.length,valid=n>=10&&n*2>=rs.length
  return {n,total:rs.length,median:valid?(times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2:null,
   p90:valid?q90(times):null,slow:valid&&target>0?times.filter(n=>n>target).length:null}
 }
 const dishes=Array.from(group(items,r=>JSON.stringify([family(r),r.category,r.unit])),([key,rows])=>({
  key,name:family(rows[0]),...sample(rows)
 })).filter(x=>x.p90!=null).sort((a,b)=>b.slow-a.slow||b.p90-a.p90)
 return {...sample(items),dishes}
}
export function audit(raw:Row[],discount:number,refund:number){
 const cases=Array.from(group(raw,r=>r.receipt),([key,lines])=>{
  const s=summarize(lines)
  const share=ratio(s.disc*100,s.gross)
  const promo=discount>0&&share!=null&&share>=discount
  const returned=refund!=null&&s.returns>0&&s.returns>=refund
  const zero=Math.abs(s.net)<.005
  const flags=[promo?'Знижка':'',returned?'Повернення':'',zero&&(promo||returned)?'Чек 0 ₴':''].filter(Boolean)
  return {key,share,promo,returned,zero,flags,net:s.net,disc:s.disc,returns:s.returns,row:lines[0],
   items:lines.filter(x=>x.returns||x.disc).map(x=>x.dish).join(', ')}
 }).filter(x=>x.flags.length).sort((a,b)=>b.returns+b.disc-a.returns-a.disc)
 return {cases,promos:cases.filter(x=>x.promo).length,refunds:cases.filter(x=>x.returned).length,
  zero:cases.filter(x=>x.returned&&x.zero).length}
}
