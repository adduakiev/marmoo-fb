import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compareInvoices,invoiceTotal} from '../src/sales/purchasing'
import type {Invoice} from '../src/sales/economics'
const row=(qty:number,amount:number,unit='kg'):Invoice=>({qty,amount,unit,date:'2026-11-30',category:'Група',name:'Товар',code:'0001'})
const data=[row(1,20),row(3,120),row(2,10,'pcs')]
const [a,b]=compareInvoices(data,[row(1,30)])
assert.equal(a.a.price,35)
assert.equal(a.impact,20)
assert.equal(b.impact,null)
assert.equal(b.delta,null)
assert.equal(invoiceTotal([]).price,null)
assert.equal(compareInvoices([row(0,50)],[row(1,5)])[0].impact,null)
assert.equal(compareInvoices([row(5,10)],[row(2,6)])[0].impact,-5)
if(process.argv[2]){
 const invoices:Invoice[]=[]
 for(let i=0;i<7;i++){
  const {p}=JSON.parse(readFileSync(process.argv[2]+'/'+i+'.json','utf8'))
  for(const [date,id,qty,amount] of p.lines){
   const [code,name,unit,category]=p.items[id]
   invoices.push({date,code,name,unit,category,qty,amount})
  }
 }
 const month=(n:string)=>invoices.filter(x=>x.date.startsWith(n))
 const compare=compareInvoices(month('2026-11'),month('2026-10'))
 const total=invoiceTotal(month('2026-11')).amount
 const impact=compare.reduce((n,x)=>n+(x.impact??0),0)
 assert(Math.abs(compare.reduce((n,x)=>n+x.a.amount,0)-total)<.01)
 assert(month('2026-11').some(x=>x.date==='2026-11-15'))
 assert(month('2026-11').some(x=>x.date==='2026-11-30'))
 console.log({total,impact})
}
console.log('Purchase tests passed')

