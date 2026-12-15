import {group,rates,type Invoice} from './economics'

export const product=(x:Invoice)=>JSON.stringify([x.code||x.name,x.unit])
export function invoiceTotal(rows:Invoice[]){
 const qty=rows.reduce((n,r)=>n+r.qty,0)
 const amount=rows.reduce((n,r)=>n+r.amount,0)
 return {qty,amount,price:qty>0?amount/qty:null}
}
export function compareInvoices(rows:Invoice[],base:Invoice[]){
 const prev=group(base,product)
 return Array.from(group(rows,product),([id,lines])=>{
  const p=prev.get(id)||[]
  const a=invoiceTotal(lines),b=invoiceTotal(p)
  const diff=a.price!=null&&b.price!=null?a.price-b.price:null
  return {id,info:lines[0],lines,p,a,b,diff,delta:diff==null?null:rates(diff,b.price),impact:diff==null?null:diff*a.qty}
 })
}

