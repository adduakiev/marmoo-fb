import {group,rates,summarize,type Invoice,type Row} from './economics'
import {invoiceTotal} from './purchasing'

export type IngredientUse={date:string;sku:string;dishUnit:string;code:string;name:string;unit:string;qty:number;cost:number}
export type Posting={date:string;sku:string;unit:string;qty:number;cost:number;parts:IngredientUse[]}
export type Card={n:number;codes:string[];name:string;weight?:string;description:string}
export const dishId=(sku:string,unit:string)=>JSON.stringify([sku,unit])
export const component=(x:{code:string;unit:string;name:string})=>JSON.stringify([x.code||x.name,x.unit])
export function unpackIngredients(body:any):Posting[]{
 return body.dishes.map(([date,sku,unit,qty,cost,list])=>({date,sku,unit,qty,cost,parts:list.map(([id,qty,cost])=>{
  const [code,name,partUnit]=body.items[id]
  return {date,sku,dishUnit:unit,qty,cost,code,name:name||'Без розшифровки',unit:partUnit}
 })}))
}
export const material=(x:IngredientUse)=>/виделк|набір ніж|серветк|пакет|наліпка|контейнер|кришк|папір|соусник|ложка|стакан|коробка|шпажка|трубочк|рукавички|упаковання/iu.test(x.name)
export function ledgerStats(posts:Posting[]){
 const qty=posts.reduce((n,r)=>n+r.qty,0),cost=posts.reduce((n,r)=>n+r.cost,0)
 const pack=posts.reduce((n,r)=>n+r.parts.reduce((s,x)=>s+(material(x)?x.cost:0),0),0)
 return {qty,cost,pack,unitCost:qty>0?cost/qty:null,unitPack:qty>0?pack/qty:null}
}
export function composition(posts:Posting[],base:Posting[],invoices:Invoice[],priorInvoices:Invoice[]){
 const qty=ledgerStats(posts).qty,oldQty=ledgerStats(base).qty
 const parts=group(posts.flatMap(x=>x.parts),x=>component(x)),previous=group(base.flatMap(x=>x.parts),x=>component(x))
 const prices=group(invoices,x=>component(x)),priorPrices=group(priorInvoices,x=>component(x))
 const rows=Array.from(new Set([...parts.keys(),...previous.keys()]),key=>{
  const a=parts.get(key)||[],b=previous.get(key)||[],item=a[0]||b[0]
  const used=a.reduce((n,x)=>n+x.qty,0),oldUsed=b.reduce((n,x)=>n+x.qty,0)
  const cost=a.reduce((n,x)=>n+x.cost,0),oldCost=b.reduce((n,x)=>n+x.cost,0)
  const price=item.code&&item.unit?invoiceTotal(prices.get(key)||[]).price:null
  const prior=item.code&&item.unit?invoiceTotal(priorPrices.get(key)||[]).price:null
  const impact=price!=null&&prior!=null&&used>0?(price-prior)*used:null
  return {key,item,used,price,prior,impact,cost,pack:material(item),current:a.length>0,was:b.length>0,
   per:qty>0?used/qty:null,oldPer:oldQty>0?oldUsed/oldQty:null,
   portion:qty>0?cost/qty:null,oldPortion:oldQty>0?oldCost/oldQty:null}
 }).sort((a,b)=>b.cost-a.cost)
 const linked=rows.filter(x=>x.impact!=null)
 const total=rows.reduce((n,x)=>n+x.cost,0)
 return {rows,linked:linked.length,coverage:rates(linked.reduce((n,x)=>n+x.cost,0),total),
  impact:linked.length?linked.reduce((n,x)=>n+x.impact,0):null}
}
export function audit(rows:Row[],posts:Posting[]){
 const sales=group(rows,x=>JSON.stringify([x.date,x.code,x.unit]))
 const ledger=group(posts,x=>JSON.stringify([x.date,x.sku,x.unit]))
 return Array.from(new Set([...sales.keys(),...ledger.keys()])).flatMap(key=>{
  const s=sales.get(key)||[],p=ledger.get(key)||[]
  const a=summarize(s),b=ledgerStats(p)
  const [date,code]=JSON.parse(key)
  if(!p.length&&Math.abs(a.cost)<.005)return []
  if(Math.abs(a.cost-b.cost)<=.020001&&Math.abs((a.qty||0)-b.qty)<.0001)return []
  return [{date,code,dish:s[0]?.dish||code,sales:a.cost,ledger:b.cost,qty:a.qty||0,posted:b.qty}]
 })
}
export function historyOf(posts:Posting[]){
 type Entry={start:string;end:string;qty:number;signature:string;changes:{item:IngredientUse;before:number;after:number}[]}
 const out:Entry[]=[]
 let last=new Map<string,{item:IngredientUse;value:number}>()
 for(const p of [...posts].filter(r=>r.qty>0).sort((a,b)=>a.date.localeCompare(b.date))){
  const v=new Map<string,{item:IngredientUse;value:number}>()
  for(const [k,a] of group(p.parts,x=>component(x))){
   const value=+((a.reduce((n,x)=>n+x.qty,0)/p.qty).toFixed(6))
   if(value!==0)v.set(k,{item:a[0],value})
  }
  const signature=JSON.stringify([...v].map(([key,x])=>[key,x.value]).sort())
  const prev=out.at(-1)
  if(prev?.signature===signature){prev.end=p.date;prev.qty+=p.qty;continue}
  const changes=Array.from(new Set([...last.keys(),...v.keys()])).map(k=>({
   item:(v.get(k)||last.get(k))!.item,before:last.get(k)?.value??0,after:v.get(k)?.value??0
  })).filter(r=>r.before!==r.after)
  out.push({start:p.date,end:p.date,qty:p.qty,signature,changes:prev?changes:[]})
  last=v
 }
 return out
}

