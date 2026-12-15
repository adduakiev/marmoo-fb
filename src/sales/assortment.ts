import {analyze,type Dish} from './elasticity'
import {group,grainLabel,span,type Row,type Dates} from './economics'
import {cnt,dates} from './traffic'

type Scope=ReturnType<typeof analyze>
type Period='one'|'zero'
const total=<T,>(xs:T[],f:(x:T)=>number)=>xs.reduce((s,x)=>s+f(x),0)
const items=(d:Dish,k:Period)=>d[k]?.rows||[]
export const scopeKey=(d:Dish)=>JSON.stringify([d.category,d.unit])
function summarizeGroup(ds:Dish[],k:Period,checks:number,valid:Dish[]){
 const rows=ds.flatMap(d=>items(d,k))
 const units=total(ds,d=>d[k]?.qty||0)
 const orders=cnt(rows)
 const gp=valid.length&&checks?total(valid,d=>d[k]?.profit||0):null
 return {units,orders,rate:checks?units*100/checks:null,reach:checks?orders*100/checks:null,
  gp,gp100:gp!=null?gp*100/checks:null}
}
export function assortment(scope:Scope,r:Dates,p:Dates,min=20){
 const compare=!!(p&&scope.m&&scope.n)
 const sampled=(d:Dish)=>!!(compare&&d.one&&d.zero&&Math.min(d.one.orders,d.zero.orders)>=min&&
  d.one.days>=Math.max(3,span(r.from,r.to)/3)&&d.zero.days>=Math.max(3,span(p.from,p.to)/3))
 return Array.from(group(scope.list,scopeKey),([key,ds])=>{
  const valid=ds.filter(d=>(!d.one||d.one.profit!=null)&&(!d.zero||d.zero.profit!=null))
  const a=summarizeGroup(ds,'one',scope.n,valid),b=summarizeGroup(ds,'zero',scope.m,valid)
  const list=ds.map(d=>{
   const rate=scope.n?d.one?.q100||0:null,prior=scope.m?d.zero?.q100||0:null
   const currentShare=a.units?100*(d.one?.qty||0)/a.units:null
   const previousShare=b.units?100*(d.zero?.qty||0)/b.units:null
   const delta=compare?rate-prior:null
   const pp=compare&&a.units&&b.units?currentShare-previousShare:null
   const ready=sampled(d)
   const sign=!d.one?'absent':!d.zero&&compare?'new':!ready?'small':
    pp>0&&delta>0?'gain':pp<0&&delta<0?'loss':'other'
   return {...d,rate,prior,currentShare,previousShare,delta,pp,ready,sign}
  }).sort((x,y)=>(y.one?.orders||0)-(x.one?.orders||0))
  const gain=compare?total(list,x=>Math.max(0,x.delta)):null
  const loss=compare?total(list,x=>Math.max(0,-x.delta)):null
  const offset=compare?Math.min(gain,loss):null
  const gpDelta=compare&&a.gp100!=null&&b.gp100!=null?a.gp100-b.gp100:null
  return {key,name:ds[0].category,unit:ds[0].unit,a,b,list,compare,gain,loss,offset,gpDelta,excluded:ds.length-valid.length}
 }).sort((x,y)=>y.a.orders-x.a.orders||y.b.orders-x.b.orders)
}
export type Category=ReturnType<typeof assortment>[number]
export type Product=Category['list'][number]
const receipts=(d:Dish,k:Period)=>new Set(items(d,k).map(v=>v.receipt))
export function pair(d:Dish,other:Dish,k:Period,n:number){
 const ids=receipts(d,k),also=receipts(other,k)
 const count=[...ids].filter(x=>also.has(x)).length
 return {count,share:ids.size?100*count/ids.size:null,lift:ids.size&&also.size&&n?count*n/(ids.size*also.size):null}
}
export function basket(scope:Scope,d:Dish){
 const ids=receipts(d,'one')
 const rest=scope.list.filter(x=>x.key!==d.key)
 const attached=rest.flatMap(x=>items(x,'one')).filter(x=>ids.has(x.receipt))
 const singles=ids.size-cnt(attached)
 const partial=new Set(attached.filter(x=>x.cost<=0).map(x=>x.receipt))
 const side=partial.size===ids.size?null:total(attached.filter(x=>!partial.has(x.receipt)),x=>x.net-x.cost)
 const cross=rest.filter(x=>x.one).map(x=>({d:x,...pair(d,x,'one',scope.n)})).filter(x=>x.count>=3)
  .sort((x,y)=>y.count-x.count||y.lift-x.lift)
 return {singles,omitted:partial.size,share:ids.size?singles*100/ids.size:null,side,cross}
}
// One target unit per switched unit, no double-count of the original item or associated basket.
export function removal(d:Dish,other:Dish|null,side:number,transfer:number,abandon:number){
 const a=d?.one,b=other?.one
 if(!a||a.profit==null||transfer<0||transfer>100||abandon<0||abandon>100||
  !Number.isFinite(transfer)||!Number.isFinite(abandon)||(!other&&transfer>0)||
  other&&(other.key===d.key||scopeKey(other)!==scopeKey(d)||!b||b.profit==null))return null
 const possible=b?a.qty*b.profit/b.qty:0
 const recaptured=possible*transfer/100
 const exposure=side==null?null:side*abandon/100*(1-transfer/100)
 const delta=recaptured-a.profit-(exposure??0)
 const sideRisk=side==null?0:side*abandon/100
 const coverage=a.profit+sideRisk<=0?0:possible+sideRisk>0?100*(a.profit+sideRisk)/(possible+sideRisk):null
 return {possible,recaptured,exposure,delta,coverage}
}
export function trajectory(scope:Scope,d:Dish,other:Dish|null,r:Dates,p:Dates,grain:string){
 function split(range:Dates,k:Period,all:Row[]){
  const by=(xs:Row[])=>group(xs,x=>grainLabel(x.date,grain))
  const checks=by(all),focus=by(items(d,k)),target=by(other?items(other,k):[])
  return Array.from(group(dates(range),x=>grainLabel(x,grain)),([key,ds])=>{
   const n=cnt(checks.get(key)||[])
   const value=(xs:Row[])=>n?total(xs||[],x=>x.qty)*100/n:null
   return {from:ds[0],to:ds.at(-1),focus:value(focus.get(key)),target:other?value(target.get(key)):null,past:k==='zero'}
  })
 }
 return [...(p&&p.to<r.from?split(p,'zero',scope.base):[]),...split(r,'one',scope.now)]
}


// At most one pair per category and unit. Bounds across pairs cannot be added.
export function review(groups:Category[],n:number){
 return groups.flatMap(g=>{
  const winners=g.list.filter(x=>x.sign==='gain')
  return g.list.filter(d=>d.sign==='loss').flatMap(d=>winners.map(t=>{
   const a=pair(d,t,'one',n)
   const match=Math.min(-d.delta,t.delta)
   return {g,d,t,match,...a,expected:d.one.orders*t.one.orders/n}
  })).sort((a,b)=>{
   const priority=(x:typeof a)=>Number(x.count>=5&&x.lift<1)
   return priority(b)-priority(a)||b.match-a.match
  }).slice(0,1)
 }).sort((a,b)=>b.match-a.match)
}

