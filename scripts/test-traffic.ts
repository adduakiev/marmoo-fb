import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {within,unpack,type Row} from '../src/sales/economics'
import {catalog} from '../src/sales/dishCatalog'
import type {Block} from '../src/sales/pnl'
import {consistent} from '../src/sales/reserves'
import {calendar,series,matrix,retail,guestStats,cnt,dishes,recovery,type Visit} from '../src/sales/traffic'
const day={from:'2026-11-02',to:'2026-11-02'},base={from:'2026-10-19',to:'2026-11-01'}
const cal=calendar(day,base)
const x:Row={date:day.from,dish:'Боул',qty:1,hour:13,net:20,cost:9,receipt:'a',channel:'Зал',unit:'serv',category:'Боули'}
const y={...x,date:base.from,net:37,receipt:'b'}
assert.equal(series([x,x],[y],cal,'day')[0].expected,.5)
assert.equal(matrix([x,x],[y],cal)[0][0].delta,.5)
assert.equal(cnt(retail([x,{...x,receipt:'d',dish:'Кава для персоналу'},{...x,receipt:'c',net:0}])),1)
assert.equal(dishes(catalog([x,{...x,dish:'Д Боул'}]),[y],cal)[0].current,1)
assert.equal(recovery([x],[y],cal,false,100).need,2)
assert.equal(recovery([],[y],cal,false,100).need,null)
assert.equal(calendar(day,{from:base.to,to:base.to}).matched,false)
assert.equal(series([x],[],calendar(day),'week')[0].expected,null)
if(process.argv[2]){
 const raw:Row[]=[],visits:Visit[]=[],block:Block={entries:[],checks:[]}
 for(let i=0;i<7;i++){
  const read=(dir:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+dir+'/'+i+'.json','utf8'))
  raw.push(...unpack(read('staging')))
  visits.push(...read('visits').visits)
  const p=read('pnl');block.entries.push(...p.entries);block.checks.push(...p.checks)
 }
 const all=catalog(raw),r={from:'2026-11-01',to:'2026-11-30'},p={from:'2026-10-01',to:'2026-10-31'}
 const period={from:'2026-06-18',to:'2026-12-13'}
 assert.ok(consistent(all,block,period))
 assert.ok(guestStats(all,block,visits,period))
 assert.equal(guestStats(all,block,visits.slice(1),period),null)
 const hall=(range:typeof r)=>all.filter(x=>within(x,range)&&x.channel==='Зал')
 const a=hall(r),b=hall(p),c=calendar(r,p)
 const grid=matrix(a,b,c).flat()
 for(const grain of ['day','week','month']){
  const q=series(a,b,c,grain)
  assert.equal(q.reduce((s,x)=>s+x.actual,0),cnt(a))
  assert.ok(Math.abs(grid.reduce((s,x)=>s+x.expected,0)-q.reduce((s,x)=>s+x.expected,0))<.001)
 }
 for(const d of [r,p]){
  const g=guestStats(all.filter(x=>within(x,d)),block,visits,d)
  console.log('Checks',cnt(hall(d)),cnt(retail(hall(d))),'Payment',g.paid,g.paidNet,g.ledger)
 }
 console.log('Recovery',recovery(a,b,c,false,100),recovery(a,b,c,true,100))
 console.log('Top',dishes(a,b,c).slice(0,6).map(x=>[x.name,x.current,x.prior,x.delta,x.currentShare-x.baseShare]))
 console.log('Hours',Array.from(new Set(grid.map(x=>x.h))).map(h=>[h,grid.filter(x=>x.h===h).reduce((s,x)=>s+x.delta,0)]).sort((x,y)=>x[1]-y[1]).slice(0,5))
}
console.log('Traffic tests passed')

