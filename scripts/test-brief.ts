import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {brief} from '../src/sales/dailyModel'
import {unpack,shift,type Data,type Row} from '../src/sales/economics'
const day='2026-12-14'
function check(data:Data){
 const actual=brief(data,day)
 assert.ok(actual)
 assert.equal(brief(data,day),actual)
 assert.ok(Math.abs(actual.avg+actual.counts-actual.gap)<.001)
 assert.ok(Math.abs(actual.channels.reduce((v,c)=>v+c.delta,0)-actual.gap)<.001)
 assert.equal(brief({...data,rows:data.rows.slice(1)},day),null)
 assert.equal(brief({...data,pnl:{entries:[],checks:data.pnl.checks.slice(1)}},day),null)
 return actual
}
const rows=Array.from({length:29},(_,i)=>({date:shift(day,-i),channel:'Зал',cost:10,net:100+i,dish:'Боул',receipt:'r'+i,disc:2} as Row))
const a=check({rows,expenses:[],missing:[],origins:[],pnl:{entries:[],checks:rows.map(x=>[x.date,x.net,x.cost,1])}})
assert.equal(a.base.net/4,117.5)
assert.equal(a.counts,0)
if(process.argv[2]){
 const read=(key:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+key+'.json','utf8'))
 const p=read('pnl/0'),q=read('price-test/ledger')
 const v=check({rows:[...unpack(read('staging/0')),...unpack(read('price-test/extra'))],expenses:[],missing:[],origins:[],pnl:{entries:p.entries.concat(q.entries),checks:p.checks.concat(q.checks)}})
 assert.equal(v.now.s.orders,47)
 assert.ok(Math.abs(v.now.s.net-36096.1)<.01)
 console.log(v.now.s.net,v.now.s.profit,v.gap,v.avg,v.counts)
}
console.log('Daily OK')
