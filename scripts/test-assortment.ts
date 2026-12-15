import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {unpack,within,type Row} from '../src/sales/economics'
import {catalog} from '../src/sales/dishCatalog'
import type {Block} from '../src/sales/pnl'
import {consistent} from '../src/sales/reserves'
import {analyze} from '../src/sales/elasticity'
import {assortment,review,pair,basket,removal,trajectory} from '../src/sales/assortment'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)
const r={from:'2026-11-01',to:'2026-11-30'},p={from:'2026-10-01',to:'2026-10-31'}
const row=(name:string,code:string,receipt:string,cost=20):Row=>({date:r.from,dish:name,code,category:'Боули',unit:'serv',net:100,gross:100,disc:0,cost,channel:'Зал',qty:1,receipt})
const current=catalog([row('Боул','1','a'),row('Д Боул','2','a'),row('Салат','3','a',10),row('Боул','1','b'),row('Салат','3','c',10)])
const scope=analyze(current,[],'Зал',r,null)
const group=assortment(scope,r,null)[0]
const x=group.list.find(d=>d.codes.includes('1')),y=group.list.find(d=>d.key!==x.key)
assert.equal(x.one.orders,2)
assert.equal(x.one.qty,3)
assert.equal(group.a.orders,3)
assert.equal(group.gain,null)
assert.equal(pair(x,y,'one',3).count,1)
close(pair(x,y,'one',3).lift,.75)
assert.deepEqual(review([group],3),[])
const g1={...group,list:[{...x,sign:'loss',delta:-2},{...y,sign:'gain',delta:1.2}]}
const pairs=review([g1],3)
assert.equal(pairs.length,1)
close(pairs[0].match,1.2)
assert.equal(pairs[0].count,1)
const rest=basket(scope,x)
assert.equal(rest.singles,1)
assert.equal(rest.side,90)
assert.equal(removal(x,x,90,50,0),null)
assert.equal(removal(x,y,90,0,0).delta,-240)
assert.equal(removal(x,y,90,100,100).delta,30)
close(removal(x,y,90,50,50).delta,-127.5)
close(removal(x,y,90,0,50).coverage,100*285/315)
assert.equal(removal(x,null,null,0,20).exposure,null)
assert.equal(removal(x,null,null,25,0),null)
const missing=assortment(analyze([row('Тест','3','a',0)],[],'Зал',r,null),r,null)[0]
assert.equal(missing.a.gp,null)
assert.equal(removal(missing.list[0],null,0,0,0),null)
if(process.argv[2]){
 const raw:Row[]=[],block:Block={entries:[],checks:[]}
 const read=(file:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+file+'.json','utf8'))
 for(let i=0;i<7;i++){
  raw.push(...unpack(read('staging/'+i)))
  const data=read('pnl/'+i);block.entries.push(...data.entries);block.checks.push(...data.checks)
 }
 let last='2026-12-13'
 if(existsSync(process.argv[2]+'/price-test/extra.json')){
  raw.push(...unpack(read('price-test/extra')))
  block.checks.push(...read('price-test/ledger').checks)
  last='2026-12-14'
 }
 const all=catalog(raw)
 assert.ok(consistent(all,block,{from:'2026-06-18',to:last}))
 for(const ch of new Set(all.map(x=>x.channel))){
  const s=analyze(all.filter(x=>within(x,r)),all.filter(x=>within(x,p)),ch,r,p)
  const groups=assortment(s,r,p)
  for(const v of review(groups,s.n)){
   assert.ok(v.match>0&&v.match<=v.g.offset+.0001)
   assert.ok(v.d.key!==v.t.key&&v.d.ready&&v.t.ready)
   if(ch==='Зал')console.log('MATCH',v.g.name,v.d.name,v.t.name,v.match,v.count,v.lift)
  }
  for(const g of groups){
   if(g.a.units)close(g.list.reduce((sum,x)=>sum+x.currentShare,0),100)
   if(!g.compare)continue
   close(g.gain-g.loss,g.a.rate-g.b.rate)
   for(const d of g.list){
    const sel=basket(s,d)
    assert.ok(sel.singles>=0&&sel.singles<=(d.one?.orders||0))
    if(ch==='Зал'&&/Боул з мармуровою|Бургер з яловичим біфштексом та трюфельним|Хумус 50г/.test(d.name)){
     console.log(g.name,g.a,g.b,g.gain,g.loss,d.name,d.one?.profit,sel.singles,sel.side)
     for(const t of g.list.filter(v=>v.sign==='gain')){
      console.log(t.name,t.delta,pair(d,t,'one',s.n),removal(d,t,sel.side,50,0))
     }
    }
    if(d.one)for(const grain of ['day','week','month']){
     const points=trajectory(s,d,null,r,p,grain)
     assert.ok(points.every(x=>x.focus==null||x.focus>=0))
    }
   }
  }
 }
 console.log('Archive checked through',last)
}
console.log('Assortment tests passed')

