import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {unpack,within,type Row} from '../src/sales/economics'
import {catalog} from '../src/sales/dishCatalog'
import type {Block} from '../src/sales/pnl'
import {consistent} from '../src/sales/reserves'
import {analyze,categoryImpact,bridge,scenario,arc,history} from '../src/sales/elasticity'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.005,a+' vs '+b)
const r={from:'2026-11-01',to:'2026-11-03'},p={from:'2026-10-01',to:'2026-10-03'}
const mock=(month:string,price:number,qty:number):Row[]=>[1,2,3].map(n=>({date:month+'-0'+n,receipt:month+n,code:'1',dish:'Боул',category:'Боул',gross:price*qty,net:price*qty,disc:0,qty,channel:'Зал',cost:50*qty,unit:'serv'}))
const a=mock('2026-11',120,1),b=mock('2026-10',100,2)
const sample=analyze(a,b,'Зал',r,p,3).list[0]
close(sample.elasticity,-11/3)
assert.equal(sample.status,'test')
assert.equal(arc(10,10,20,20),null)
assert.equal(analyze(a,a,'Зал',r,p,3).list[0].reason,'flat')
assert.equal(analyze(a,b,'Зал',r,p).list[0].reason,'weak')
assert.equal(analyze(a,[],'Зал',r,null).list[0].reason,'none')
assert.equal(analyze(a.map(x=>({...x,cost:0})),b,'Зал',r,p,3).list[0].reason,'missing')
assert.equal(analyze([...a,...a.map(x=>({...x,channel:'Glovo'}))],b,'Зал',r,p,3).n,3)
assert.equal(analyze(catalog([...a,...a.map(x=>({...x,code:'2',dish:'Д Боул'}))]),b,'Зал',r,p,3).list[0].one.orders,3)
assert.equal(scenario(sample.one,50,0).need,null)
assert.equal(scenario(sample.one,120,0).need,3)
assert.equal(scenario(sample.one,0,0),null)
assert.equal(scenario(sample.one,100,0).need,5)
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
 const month=(m:string)=>all.filter(x=>x.date.slice(5,7)===m)
 const now={...r,to:'2026-11-30'},prior={...p,to:'2026-10-31'}
 for(const channel of new Set(all.map(x=>x.channel))){
  const {list,now:xs,n,m}=analyze(month('11'),month('10'),channel,now,prior)
  for(const x of list){
   const parts=bridge(x.one,x.zero)
   if(parts){
    close(Object.values(parts).reduce((s,n)=>s+n,0),x.one.profit-x.zero.profit)
    const group=categoryImpact(list,x)
    close(group.current-group.prior,x.diff+group.other)
   }
   if(x.one)for(const grain of ['day','week','month'])close(history(x.one,xs,now,grain,-1).reduce((s,p)=>s+p.qty,0),x.one.qty)
  }
  if(channel==='Зал'){
   console.log('Hall',n,m,list.length)
   console.log('Classifications',Object.fromEntries([...new Set(list.map(x=>x.status))].map(k=>[k,list.filter(x=>x.status===k).length])))
   for(const x of list.filter(x=>x.status==='test'||x.status==='keep'||x.name.includes('Стейк-боул з печеними')).sort((x,y)=>x.diff-y.diff)){
    console.log(x.name,x.status,[x.zero.price,x.one.price,x.zero.qty,x.one.qty,x.zero.q100,x.one.q100,x.zero.gp100,x.one.gp100,x.elasticity].map(n=>n?.toFixed(2)).join(' '),scenario(x.one,x.one.price-20,0)?.need)
   }
   for(const code of ['2607495','2607393','2607499']){
    const x=list.find(x=>x.codes.includes(code))
    if(x?.one)console.log('Category',code,categoryImpact(list,x))
   }
  }
 }
 console.log('Archive checks through',last)
}
console.log('Pricing tests passed')

