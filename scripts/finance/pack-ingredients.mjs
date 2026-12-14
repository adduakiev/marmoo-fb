import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const archive={}
const windows=[["2026-11-16","2026-12-13"],["2026-10-19","2026-11-15"],["2026-09-21","2026-10-18"],["2026-08-24","2026-09-20"],["2026-07-27","2026-08-23"],["2026-06-29","2026-07-26"],["2026-06-18","2026-06-28"]]
let lines=0,pairs=0,qtyGap=0,costGap=0
for(const [i,[from,to]] of windows.entries()){
 const {meta,...body}=JSON.parse(read(process.argv[2]+'/'+i+'.json'))
 const sales=JSON.parse(read(process.argv[3]+'/'+i+'.json'))
 const sku=new Map()
 for(const [id,item,,cost,,,,qty] of sales.lines){
  const k=JSON.stringify([sales.receipts[id][1],sales.products[item][0],sales.products[item][3]])
  const t=sku.get(k)||[0,0]
  t[0]+=qty;t[1]+=cost;sku.set(k,t)
 }
 for(const [d,c,u,q,cost,parts] of body.dishes){
  assert(d>=from&&d<=to&&Number.isFinite(q)&&Number.isFinite(cost))
  for(const [id,amount,value] of parts)assert(body.items[id]&&Number.isFinite(amount)&&Number.isFinite(value))
  assert(Math.abs(parts.reduce((n,r)=>n+r[2],0)-cost)<.02)
  const k=JSON.stringify([d,c,u])
  const a=sku.get(k)||[0,0]
  if(Math.abs(q-a[0])>.0001)qtyGap++
  if(Math.abs(cost-a[1])>.020001)costGap++
  sku.delete(k)
  pairs++;lines+=parts.length
 }
 for(const [,cost] of sku.values())if(Math.abs(cost)>.02)costGap++
 assert(Date.parse(meta.asOf))
 if(!archive.asOf||meta.asOf<archive.asOf)archive.asOf=meta.asOf
 archive[from+'_'+to+'_ingredients']=gzipSync(JSON.stringify(body),{level:9}).toString('base64')
}
write('build/ingredient-archive.json',JSON.stringify(archive))
console.log({lines,pairs,qtyGap,costGap,size:JSON.stringify(archive).length})

