import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unpack,type Data,type Row} from '../src/sales/economics'
import {audit,kitchen,operations,shifts,throughput} from '../src/sales/opsModel'

const date='2026-11-01'
const row:Row={receipt:'a',hour:12,date,net:80,cost:20,gross:100,disc:20,returns:0,dish:'Борщ',qty:1,channel:'Зал',wait:600,cook:300}
const rows=[row,{...row,net:90,disc:10},{...row,receipt:'b',net:0,cost:0,gross:0,disc:0,returns:120},{...row,receipt:'c',date:'2026-11-02',hour:13}]
const r={from:date,to:'2026-11-02'}
const data:Data={rows,expenses:[],missing:[],pnl:{entries:[],checks:[[date,170,40,2],[r.to,80,20,1]]}}
const model=operations(data,r)
assert.equal(model.stats.orders,2)
assert.equal(model.all.orders,3)
assert.equal(model.losses,null)
assert.equal(operations({...data,rows:rows.slice(1)},r),null)
const plan=shifts(model,-1,12,14,2,10,3)
assert.equal(plan.hours[0].avg,.5)
assert.equal(plan.hours[0].profit,65)
assert.equal(plan.hours[0].perPerson,.25)
assert.equal(plan.hours[0].target,1)
assert.equal(plan.left,55)
assert.equal(shifts(model,6,12,14,null,null,null).left,null)
assert.equal(shifts(model,6,12,14,1,0,null).left,130)
assert.equal(shifts(model,3,12,14,1,0,null).left,null)
assert.equal(throughput(model,2,5,20).turns,2)
assert.equal(throughput(model,null,null,null).checks,null)
assert.equal(throughput(model,4,null,null).sales,62.5)
assert.equal(audit(rows,15,100).cases.length,3)
assert.equal(audit(rows,16,100).promos,1)
assert.equal(audit(rows,16,100).zero,1)
assert.equal(audit(rows,null,null).cases.length,0)
const sample=Array.from({length:10},()=>row)
assert.equal(kitchen(sample,'wait',8).slow,10)
assert.equal(kitchen(sample,'cook',8).p90,5)
assert.equal(kitchen(sample.slice(1),'cook',8).median,null)
assert.equal(kitchen([...sample,...sample.map(x=>({...x,cook:0})),{...row,cook:90000}],'cook',8).median,null)
if(process.argv[2]){
 const read=(name:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+name+'.json','utf8'))
 const windows=[0,1].map(i=>read('pnl/'+i))
 const x=operations({rows:[0,1].flatMap(i=>unpack(read('staging/'+i))),expenses:[],missing:[],
  pnl:{entries:windows.flatMap(x=>x.entries),checks:windows.flatMap(x=>x.checks)}},{from:date,to:'2026-11-30'})
 assert.ok(x)
 const all=shifts(x,-1,0,24,null,null,null)
 assert.equal(all.remainder,0)
 assert.equal(all.hours.reduce((s,t)=>s+t.orders,0),x.stats.orders)
 assert.ok(Math.abs(all.hours.reduce((s,t)=>s+t.profit*all.days,0)-x.stats.profit)<.01)
 assert.ok(Math.abs(x.losses-x.lossLines.reduce((s,t)=>s+t[1],0))<.01)
 const k=kitchen(x.service,'wait',20),a=audit(x.raw,15,1)
 console.log({paid:x.stats.orders,peak:all.top,loss:x.losses,staff:x.staff,wait:k.p90,slow:k.slow,top:k.dishes[0],cases:a.cases.length,returns:a.refunds,zero:a.zero})
}
console.log('Ops tests passed')
