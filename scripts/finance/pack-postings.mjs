import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
// Update both sets of ledger entries together, preserving the verified sales archive.
const sales=JSON.parse(read(process.argv[2]))
const purchases={}
const keys=Object.keys(sales).filter(k=>k.endsWith('_lines')).sort().reverse()
assert.equal(keys.length,7)
const zip=data=>gzipSync(JSON.stringify(data),{level:9}).toString('base64')
let count=0,nov=0,spend=0
for(const [index,key] of keys.entries()){
 const {p,t}=JSON.parse(read(process.argv[3]+'/'+index+'.json'))
 const [from,to]=key.split('_')
 const dates=JSON.parse(gunzipSync(Buffer.from(sales[key],'base64'))).daily
 for(const [d,id,qty,value] of p.lines){
  assert(dates[d]&&p.items[id]?.[1]&&Number.isFinite(qty)&&Number.isFinite(value))
  if(d.startsWith('2026-11'))nov+=value
  count++
 }
 for(const [d,type,name,value,glovo] of t.expenses){
  assert(dates[d]&&type&&name&&Number.isFinite(value)&&Number.isFinite(glovo))
  if(d>='2026-12-07'&&/спис/i.test(name))spend+=value
 }
 assert(Date.parse(p.meta.asOf)&&Date.parse(t.meta.asOf))
 if(!sales.ledgerAsOf||sales.ledgerAsOf>t.meta.asOf)sales.ledgerAsOf=t.meta.asOf
 if(!purchases.asOf||purchases.asOf>p.meta.asOf)purchases.asOf=p.meta.asOf
 sales[from+'_'+to+'_expenses']=zip({expenses:t.expenses})
 purchases[from+'_'+to+'_invoices']=zip({lines:p.lines,items:p.items})
}
write('build/verified-sales.json',JSON.stringify(sales))
write('build/verified-purchases.json',JSON.stringify(purchases))
console.log({count,nov,spend})

