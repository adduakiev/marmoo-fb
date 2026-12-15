import {grainLabel,group,span,summarize,weekday,type Row,type Dates} from './economics'
import {family} from './dishCatalog'
import {cnt,dates,employee} from './traffic'
import {isServiceProduct,isPreferredCategory} from './semantic'

const item=(x:Row)=>!!x.code&&!!x.dish&&!!x.unit&&!isServiceProduct(x.dish)&&!employee([x])&&isPreferredCategory(x.category)
 &&!/штат|округлен/iu.test(x.dish)&&x.qty>0&&x.net>0&&x.gross>0&&!x.returns&&x.cost>=0
const id=(x:Row)=>JSON.stringify([family(x),x.category,x.unit])
export const pctChange=(a:number,b:number)=>b>0&&a!=null?100*(a/b-1):null
export function arc(q1:number,q0:number,p1:number,p0:number){
 if(!(q1>0&&q0>0&&p1>0&&p0>0)||Math.abs(p1-p0)<.0001)return null
 return ((q1-q0)/(q1+q0))/((p1-p0)/(p1+p0))
}
function stats(rows:Row[],checks:number){
 if(!rows.length||!checks)return null
 const s=summarize(rows)
 const prices=Array.from(group(rows,x=>(x.gross/x.qty).toFixed(2)),([price,rs])=>{
  const days=Array.from(new Set(rs.map(x=>x.date))).sort()
  return {price:+price,qty:rs.reduce((n,x)=>n+x.qty,0),from:days[0],to:days.at(-1),days:days.length}
 }).sort((a,b)=>b.qty-a.qty||a.price-b.price)
 const missing=rows.some(x=>x.cost===0)
 return {rows,checks,orders:s.orders,qty:s.qty,net:s.net,profit:missing?null:s.profit,price:prices[0].price,
  prices,dominance:prices[0].qty/s.qty,paid:s.net/s.qty,discount:100*(1-s.net/s.gross),keep:s.net/s.gross,
  cost:missing?null:s.cost/s.qty,days:new Set(rows.map(r=>r.date)).size,
  q100:100*s.qty/checks,gp100:missing?null:100*s.profit/checks}
}
export type Stats=ReturnType<typeof stats>
export const tags={test:'Перевірити промо',keep:'Утримати ціну',review:'Переглянути',flat:'Мала зміна ціни',mixed:'Кілька цін',weak:'Мало продажів',none:'Без пари',missing:'Немає витрат'}
type Status=keyof typeof tags
function quality(a:Stats,b:Stats,min:number,r:Dates,p:Dates,dow:number):Status|null{
 if(!a||!b||!p)return 'none'
 if(a.cost==null||b.cost==null)return 'missing'
 const minDays=(d:Dates)=>Math.max(3,(dow<0?span(d.from,d.to):dates(d).filter(x=>weekday(x)===dow).length)/3)
 if(Math.min(a.orders,b.orders)<min||a.days<minDays(r)||b.days<minDays(p))return 'weak'
 if(Math.min(a.dominance,b.dominance)<.6)return 'mixed'
 if(Math.abs(pctChange(a.paid,b.paid))<5||Math.abs(pctChange(a.price,b.price))<5)return 'flat'
 if((a.paid-b.paid)*(a.price-b.price)<=0)return 'mixed'
 return null
}
export function analyze(current:Row[],prior:Row[],channel:string,r:Dates,p:Dates,min=20,dow=-1){
 const take=(rows:Row[])=>rows.filter(x=>x.channel===channel&&(dow<0||weekday(x.date)===dow))
 const now=take(current),base=p?take(prior):[],n=cnt(now),m=cnt(base)
 const a=group(now.filter(item),id),b=group(base.filter(item),id)
 const list=Array.from(new Set([...a.keys(),...b.keys()]),key=>{
  const left=a.get(key)||[],right=b.get(key)||[],x=left[0]||right[0]
  const one=stats(left,n),zero=stats(right,m)
  const reason=quality(one,zero,min,r,p,dow)
  const elasticity=reason?null:arc(one.q100,zero.q100,one.paid,zero.paid)
  const diff=one?.gp100!=null&&zero?.gp100!=null?one.gp100-zero.gp100:null
  const movement=one&&zero?pctChange(one.q100,zero.q100):null
  const status:Status=reason||(diff<0&&one.paid>zero.paid&&movement<0?'test':diff>0?'keep':'review')
  const codes=[...new Set([...left,...right].map(x=>x.code))].sort()
  return {key,name:family(x),category:x.category,unit:x.unit,codes,aliases:x.aliases||x.dish,one,zero,reason,elasticity,diff,movement,status}
 })
 return {n,m,list,now,base}
}
export type Dish=ReturnType<typeof analyze>['list'][number]
// Exact additive decomposition of the change in total gross profit.
export function bridge(a:Stats,b:Stats){
 if(a?.profit==null||b?.profit==null)return null
 const atBase=a.checks*b.qty/b.checks,oldMargin=b.paid-b.cost
 return {traffic:(atBase-b.qty)*oldMargin,volume:(a.qty-atBase)*oldMargin,price:a.qty*(a.paid-b.paid),cost:a.qty*(b.cost-a.cost)}
}
export function scenario(a:Stats,price:number,growth:number){
 if(!a||!(a.profit>0)||!Number.isFinite(price)||price<=0||!Number.isFinite(growth)||growth < -100)return null
 const per=price*a.keep-a.cost
 const need=per>0?Math.ceil(a.profit/per-1e-8):null
 const volume=Math.round(a.qty*(1+growth/100))
 return {per,volume,need,rate:need==null?null:pctChange(need,a.qty),per100:need==null?null:100*need/a.checks,
  delta:volume*per-a.profit,profit:volume*per}
}
export function history(dish:Stats,channel:Row[],r:Dates,grain:string,dow:number){
 const buckets=group(dates(r).filter(d=>dow<0||weekday(d)===dow),d=>grainLabel(d,grain))
 const base=group(channel,x=>grainLabel(x.date,grain)),items=group(dish?.rows||[],x=>grainLabel(x.date,grain))
 return Array.from(buckets,([key,ds])=>{
  const checks=cnt(base.get(key)||[]),s=stats(items.get(key)||[],checks)
  return {from:ds[0],to:ds.at(-1),checks,price:s?.price??null,paid:s?.paid??null,qty:s?.qty||0,q100:checks?s?.q100||0:null,gp100:!checks?null:s?s.gp100:0}
 })
}

export function categoryImpact(list:Dish[],dish:Dish){
 if(dish.diff==null)return null
 const family=list.filter(x=>x.category===dish.category)
 const valid=family.filter(x=>(!x.one||x.one.gp100!=null)&&(!x.zero||x.zero.gp100!=null))
 const current=valid.reduce((s,x)=>s+(x.one?.gp100||0),0)
 const prior=valid.reduce((s,x)=>s+(x.zero?.gp100||0),0)
 const delta=current-prior
 return {prior,current,delta,other:delta-dish.diff,excluded:family.length-valid.length}
}

