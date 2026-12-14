import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const seed={},seen=new Set()
for(let i=0;i<7;i++){
 const read=dir=>JSON.parse(readFileSync('build/'+dir+'/'+i+'.json','utf8'))
 const {visits,meta}=read('visits'),{checks}=read('pnl')
 const dates=checks.map(r=>r[0]).sort()
 assert.ok(visits.every(x=>x.length===13&&dates.includes(x[0])&&x.slice(3).every(Number.isFinite)))
 for(const [date,net,,n] of checks){
  assert.ok(!seen.has(date))
  seen.add(date)
  const rows=visits.filter(v=>v[0]===date)
  const sum=j=>rows.reduce((s,x)=>s+x[j],0)
  assert.equal(sum(3),n)
  assert.ok(Math.abs(sum(4)-net)<.02)
 }
 assert.ok(Number.isFinite(Date.parse(meta.asOf)))
 if(!seed.asOf||meta.asOf<seed.asOf)seed.asOf=meta.asOf
 seed[dates[0]+'_'+dates.at(-1)+'_visits']=gzipSync(JSON.stringify({visits})).toString('base64')
}
assert.equal(seen.size,179)
writeFileSync('build/visits-archive.json',JSON.stringify(seed))
console.log('Verified',seen.size,'days')

