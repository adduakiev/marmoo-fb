import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {menuScope,priceCase,baseline,inventory,supplies} from '../src/sales/menuActions.ts'
import {unpackIngredients,type Posting} from '../src/sales/ingredients'
import {unpack,type Row,type Data} from '../src/sales/economics'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)
const r={from:'2026-11-01',to:'2026-11-30'},p={from:'2026-10-01',to:'2026-10-31'}
const row=(d:string,cost:number,qty=1):Row=>({date:d,code:'1',dish:'Боул',unit:'serv',category:'Боули',qty,gross:100*qty,net:95*qty,disc:5*qty,cost,channel:'Зал',receipt:d})
const data:Data={rows:[],missing:[],expenses:[]}
for(let i=1;i<=25;i++){
 const d=String(i).padStart(2,'0')
 data.rows.push(row('2026-11-'+d,35),row('2026-10-'+d,30))
}
let s=menuScope(data,r,p,'Зал')
assert.equal(s.list[0].kind,'cost')
close(s.list[0].delta,125)
close(s.changes.delta,-125)
close(s.changes.entries.reduce((v,[,n])=>v+n,0),-125)
assert.equal(priceCase(s.list[0].d.one,5,0).price,105)
close(priceCase(s.list[0].d.one,5,0).delta,118.75)
assert.equal(menuScope(data,r,null,'Зал').changes,null)
assert.equal(menuScope(data,r,null,'Зал').list[0].kind,'observe')
assert.equal(menuScope({...data,rows:[row(r.from,0)]},r,p,'Зал').list[0].kind,'verify')
assert.equal(inventory(['100','90','','20','5','10']),null)
assert.equal(inventory(['100','90','0','200','5','10']),null)
close(inventory(['100','90','10','100','60','200']).fc,40)
const post=(date:string,qty:number,cost:number,unit='kg'):Posting=>({date,sku:'1',qty:1,unit:'serv',cost,parts:[{code:'2',name:'Перець',date,sku:'1',dishUnit:'serv',qty,unit,cost}]})
const a=post(r.from,.2,20),b=post(p.from,.1,8)
const now=[row(r.from,20)],old=[row(p.from,8)]
close(baseline([a],[b],now,old).results[0].diff,10)
assert.equal(baseline([a],[post(p.from,.1,8,'pcs')],now,old).results.length,0)
assert.equal(baseline([a],[b],[...now,row(r.to,20)],old).results.length,0)
if(process.argv[2]){
 const all:Data={rows:[],missing:[],expenses:[],postings:[],invoices:[],pnl:{entries:[],checks:[]}}
 const read=(path:string,i:number)=>JSON.parse(readFileSync(process.argv[2]+'/'+path+'/'+i+'.json','utf8'))
 for(let i=0;i<3;i++){
  all.rows.push(...unpack(read('staging',i)))
  all.postings.push(...unpackIngredients(read('ingredients',i)))
  all.pnl.checks.push(...read('pnl',i).checks)
  const x=read('revised',i).p
  for(const [date,id,qty,amount] of x.lines){
   const [code,name,unit,category]=x.items[id]
   all.invoices.push({date,code,name,unit,category,qty,amount})
  }
 }
 for(const channel of new Set(all.rows.map(x=>x.channel))){
  const v=menuScope(all,r,p,channel)
  assert.ok(v.valid)
  if(v.changes)close(v.changes.delta,v.changes.entries.reduce((v,[,n])=>v+n,0))
  assert.ok(v.list.every(x=>x.delta==null||Number.isFinite(x.delta)))
  if(channel==='Зал')console.log(v.changes,v.list.slice(0,5).map(x=>[x.kind,x.d.name,x.delta]),Object.fromEntries([...new Set(v.list.map(x=>x.kind))].map(k=>[k,v.list.filter(x=>x.kind===k).length])))
 }
 const x=supplies(all,r,p)
 console.log(x.food.results.length,x.food.count,x.food.actual,x.food.expected,x.comparable.length,x.pressure,x.relief,x.comparable.slice(0,3).map(x=>[x.info.name,x.impact]))
 assert.ok(x.food.net>0&&x.comparable.length>0)
}
console.log('Menu actions passed')

