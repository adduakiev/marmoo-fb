import {shift,group,summarize,type Data} from './economics'
import {guestStats,retail,tickets} from './traffic'
import {consistent} from './reserves'
import {statement} from './pnl'
const memory=new WeakMap<Data,Map<string,ReturnType<typeof calculate>>>()
function calculate(data:Data,day:string){
 const range={from:shift(day,-28),to:day}
 const rows=data.rows.filter(x=>x.date>=range.from&&x.date<=day)
 if(!data.pnl||!consistent(rows,data.pnl,range))return null
 const days=group(rows,x=>x.date)
 const values=Array.from({length:5},(_,i)=>{
  const date=shift(day,-7*i),all=days.get(date)||[],s=summarize(all)
  if(!all.length||!s.orders)return null
  const paid=retail(all),r={from:date,to:date}
  const visit=guestStats(all,data.pnl,data.visits||[],r)?.channels.find(x=>x.name==='Зал')
  return {date,s,paid:tickets(paid).length,guests:visit?.guests,multi:visit?.multi,ledger:statement(data.pnl,r).v,all}
 })
 if(values.some(x=>!x))return null
 const [now,...prior]=values
 const base=summarize(prior.flatMap(x=>x.all))
 const counts=(now.s.orders-base.orders/4)*base.avg
 const avg=(now.s.avg-base.avg)*now.s.orders
 const channels=Array.from(group(values.flatMap(x=>x.all),x=>x.channel),([name,xs])=>{
  const a=summarize(xs.filter(x=>x.date===day)),b=summarize(xs.filter(x=>x.date!==day))
  return {name,net:a.net,delta:a.net-b.net/4,orders:a.orders||0,profit:a.profit}
 }).sort((a,b)=>b.net-a.net)
 const swing=channels.slice().sort((a,b)=>a.delta-b.delta)[0]
 const fc=now.s.fc==null||base.fc==null?null:now.s.fc-base.fc
 const disc=now.s.rate==null||base.rate==null?null:now.s.rate-base.rate
 const gap=now.s.net-base.net/4
 return {now,prior,base,channels,counts,avg,fc,disc,gap,swing}
}
export function brief(data:Data,date:string){
 if(!memory.has(data))memory.set(data,new Map())
 const m=memory.get(data)
 if(!m.has(date))m.set(date,calculate(data,date))
 return m.get(date)
}

