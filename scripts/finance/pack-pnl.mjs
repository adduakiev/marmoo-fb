// Private build only. Validate the same closed blocks against independent sales and expense snapshots.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const read=path=>JSON.parse(readFileSync('build/'+path+'.json','utf8'))
const check=(a,b,key)=>assert.ok(Math.abs(a-b)<.02,'Mismatch '+key)
const seen=new Set(), archive={}
for(let i=0;i<7;i++){
 const {entries,checks,meta}=read('pnl/'+i)
 const {daily}=read('staging/'+i)
 const {expenses}=read('revised/'+i).t
 const days=Object.keys(daily).sort()
 assert.deepEqual(checks.map(r=>r[0]).sort(),days)
 assert.ok(entries.every(r=>days.includes(r[0])&&['INCOME','EXPENSES','COST_OF_GOODS_SOLD'].includes(r[1])&&Number.isFinite(r[4])))
 for(const [d,net,cost,orders] of checks){
  assert.ok(!seen.has(d)&&entries.some(r=>r[0]===d&&r[1]==='INCOME'),d)
  seen.add(d)
  check(net,daily[d].net,d+' net')
  check(cost,daily[d].cost,d+' cost')
  assert.equal(orders,daily[d].orders)
  for(const kind of ['EXPENSES','COST_OF_GOODS_SOLD']){
   const total=(rows,j)=>rows.filter(x=>x[0]===d&&x[1]===kind).reduce((s,x)=>s+x[j],0)
   check(total(entries,4),total(expenses,3),d+' '+kind)
  }
 }
 assert.ok(Number.isFinite(Date.parse(meta.asOf)))
 if(!archive.asOf||archive.asOf>meta.asOf)archive.asOf=meta.asOf
 archive[days[0]+'_'+days.at(-1)+'_pnl']=gzipSync(JSON.stringify({entries,checks})).toString('base64')
}
assert.equal(seen.size,179)
writeFileSync('build/pnl-archive.json',JSON.stringify(archive))
console.log('Verified',seen.size,'days')

