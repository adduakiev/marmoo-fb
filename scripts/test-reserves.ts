import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unpack,within,summarize,type Row} from '../src/sales/economics'
import {catalog} from '../src/sales/dishCatalog'
import {statement,type Block} from '../src/sales/pnl'
import {dayparts,consistent,opportunities,aggregate,ranking,movements,trend,spending} from '../src/sales/reserves'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.005,a+' vs '+b)
const n={from:'2026-11-01',to:'2026-11-30'},p={from:'2026-10-01',to:'2026-10-31'}
const row:Row={date:n.from,channel:'Зал',code:'X',unit:'serv',category:'Страви',dish:'Боул',net:100,cost:40,qty:1,disc:0,gross:100,receipt:'A'}
const now={...row,net:102,gross:110,disc:8,cost:52},prior={...row,date:p.from}
const match=(x:Row)=>aggregate(opportunities([x],[prior],1)).potential
close(match(now),10)
close(match({...now,net:114,gross:122}),0)
for(const x of [{code:'Y'},{unit:'kg'},{channel:'Glovo'},{returns:5},{cost:0},{qty:0},{gross:0}])close(match({...now,...x}),0)
close(aggregate(opportunities([now,now],[prior,prior],2)).potential,0)
const fake:Block={entries:[[n.from,'EXPENSES','Аренда','CUSTOM',150],[p.from,'EXPENSES','Аренда','CUSTOM',100],
 [n.from,'COST_OF_GOODS_SOLD','Списание','WRITEOFF',50],[p.from,'COST_OF_GOODS_SOLD','Списание','WRITEOFF',25]],
 checks:[[n.from,100,10,10],[p.from,100,10,10]]}
const calc=(r:typeof n)=>spending(fake,statement(fake,r),statement(fake,p))
close(calc(n).find(x=>x.k==='loss').potential,25)
assert.equal(calc(n).find(x=>x.k==='rent').potential,null)
assert.equal(calc({...n,to:n.from}).find(x=>x.k==='loss').potential,null)
const monday={from:'2026-11-02',to:'2026-11-02'}
const week={from:'2026-10-19',to:'2026-11-01'}
const slots=dayparts([{...row,hour:13,date:monday.from}],[{...prior,hour:13,date:week.from}],monday,week)
close(slots.find(x=>x.count).expected,.5)
assert.equal(dayparts([],[],monday,{from:p.from,to:p.from}).length,0)
if(process.argv[2]){
 const raw:Row[]=[],block:Block={entries:[],checks:[]}
 for(let i=0;i<7;i++){
  const read=(type:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+type+'/'+i+'.json','utf8'))
  raw.push(...unpack(read('staging')))
  const q=read('pnl')
  block.entries.push(...q.entries);block.checks.push(...q.checks)
 }
 const rows=catalog(raw),a=rows.filter(x=>within(x,n)),b=rows.filter(x=>within(x,p))
 assert.ok(consistent(rows,block,{from:'2026-06-18',to:'2026-12-13'}))
 assert.ok(!consistent(a.slice(1),block,n))
 const hall=dayparts(a.filter(x=>x.channel==='Зал'),b.filter(x=>x.channel==='Зал'),n,p)
 console.log('Slots',hall)
 close(hall.reduce((s,x)=>s+x.count,0),summarize(a.filter(x=>x.channel==='Зал')).orders)
 const list=opportunities(a,b),v=aggregate(list)
 close(v.potential,v.cost+v.discount)
 for(const dim of ['channel','dish','category'] as const)close(ranking(list,dim).reduce((s,x)=>s+x.potential,0),v.potential)
 for(const grain of ['day','week','month'])close(trend(list,grain,n).reduce((s,x)=>s+x.value,0),v.potential)
 close(movements(a,b).reduce((s,x)=>s+x.delta,0),summarize(a).profit-summarize(b).profit)
 console.log(v,'pairs',list.length,'sales',summarize(a).net,'GP',summarize(a).profit,summarize(b).profit)
 console.log(ranking(list,'channel').map(x=>[x.name,x.potential]),list.slice(0,6).map(x=>[x.dish,x.code,x.channel,x.a.qty,x.b.qty,x.current,x.before,x.cost,x.discount]))
 console.log(spending(block,statement(block,n),statement(block,p)).filter(x=>x.potential!=null))
 console.log(movements(a,b).map(x=>[x.name,x.a.orders,x.b.orders,x.delta,x.volume,x.per]))
}
console.log('Tests passed')


