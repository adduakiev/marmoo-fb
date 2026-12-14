import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const check=JSON.parse(read(process.argv[2]))
const archived={}, seen=new Set()
let count=0,n=0
for(let i=0;i<7;i++){
 const {expenses,...body}=JSON.parse(read((process.argv[3]||'build/archive')+'/'+i+'.json'))
 const dates=Object.keys(body.daily).sort()
 const key=dates[0]+'_'+dates.at(-1)
 const sums={},counts={}
 assert.deepEqual([dates[0],dates.at(-1)],[["2026-11-16","2026-12-13"],["2026-10-19","2026-11-15"],["2026-09-21","2026-10-18"],["2026-08-24","2026-09-20"],["2026-07-27","2026-08-23"],["2026-06-29","2026-07-26"],["2026-06-18","2026-06-28"]][i])
 for(const [id,d] of body.receipts){assert(dates.includes(d));counts[d]=(counts[d]||0)+1}
 for(const [id,item,net,cost,gross,disc] of body.lines){
  const d=body.receipts[id][1]
  assert(body.products[item]);const s=sums[d]??={net:0,cost:0,gross:0,discount:0}
  for(const [k,v] of Object.entries({net,cost,gross,discount:disc}))s[k]+=v
 }
 for(const d of dates){
  assert(!seen.has(d));seen.add(d)
  assert.equal(counts[d],check[d].orders)
  for(const k of ['net','cost','gross','discount'])assert(Math.abs(sums[d][k]-check[d][k])<.02)
 }
 assert(expenses.every(([d,type,name,value])=>dates.includes(d)&&Number.isFinite(value)))
 count+=body.receipts.length;n+=body.lines.length
 for(const [view,data] of Object.entries({lines:body,expenses:{expenses}})){
  archived[key+'_'+view]=gzipSync(JSON.stringify(data),{level:9}).toString('base64')
 }
}
assert.equal(seen.size,179)
const out=JSON.stringify(archived);write('build/seeds.json',out)
console.log({days:seen.size,count,n,size:out.length})


