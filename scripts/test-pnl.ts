import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {statement,scenario,gaps,estimate,totals,keys,type Block} from '../src/sales/pnl'
const day='2026-11-01',prior='2026-10-01'
const r={from:day,to:'2026-11-30'},prev={from:prior,to:'2026-10-31'}
const data:Block={checks:[[day,900,400,4],[prior,1000,410,6]],entries:[
 [day,'INCOME','Виторг','SALES_REVENUE',1000],
 [day,'INCOME','Знижка','DISCOUNT',-100],
 [day,'INCOME','Накладні','OUTGOING_INVOICE_REVENUE',20],
 [day,'COST_OF_GOODS_SOLD','Себестоимость проданных товаров','SESSION_WRITEOFF',400],
 [day,'COST_OF_GOODS_SOLD','Товар','OUTGOING_INVOICE',21],
 [day,'COST_OF_GOODS_SOLD','Списание','WRITEOFF',9],
 [day,'COST_OF_GOODS_SOLD','Запаси','INVENTORY_CORRECTION',-10],
 [day,'EXPENSES','Аренда магазина','CUSTOM',120],
 [day,'EXPENSES','Комиссия агрегаторов','CUSTOM',80],
 [day,'EXPENSES','Налог на прибыль, акциз','CUSTOM',14],
 [day,'EXPENSES','Нова стаття','CUSTOM',6],
 [prior,'EXPENSES','Франшиза роялти','CUSTOM',20],
 [prior,'EXPENSES','Аренда магазина','CUSTOM',120],
 [prior,'EXPENSES','Электроэнергия, коммунальные','CUSTOM',54]
]}
const a=statement(data,r),b=statement(data,prev)
assert.equal(a.v.income,920)
assert.equal(a.v.cogs,420)
assert.equal(a.v.opex,206)
assert.equal(a.v.result,280)
assert.equal(a.v.other,6)
assert.equal(scenario(a).result,a.v.result)
assert.equal(scenario(a,54,18,true).result,198)
assert.deepEqual(estimate(a,b).map(x=>x.amount),[54,18])
assert.equal(estimate(a).length,0)
assert.equal(estimate({...a,r:{...r,to:day}},b).length,0)
assert.equal(scenario(a,0,9999).threshold,null)
assert.equal(scenario(b).threshold,null)
assert.ok(gaps(data,r)[0].includes('Роялті'))
assert.ok(gaps(data,{from:day,to:day})[0].includes('неповний'))
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.005)
if(process.argv[2]){
 const all:Block={entries:[],checks:[]}
 for(let i=0;i<7;i++){
  const block:Block=JSON.parse(readFileSync(process.argv[2]+'/'+i+'.json','utf8'))
  all.entries.push(...block.entries)
  all.checks.push(...block.checks)
 }
 for(const month of new Set(all.checks.map(x=>x[0].slice(0,7)))){
  const rows=all.entries.filter(x=>x[0].startsWith(month))
  const s=statement(all,{from:month+'-01',to:month+'-31'})
  close(s.v.result,rows.reduce((n,x)=>n+(x[1]==='INCOME'?1:-1)*x[4],0))
  close(s.v.result,scenario(s).result)
  close(s.v.income+s.v.cogs+s.v.opex+s.v.tax,keys.filter(k=>!totals.includes(k)).reduce((n,k)=>n+s.v[k],0))
 }
 const nov=statement(all,r),oct=statement(all,prev)
 const proposed=estimate(nov,oct)
 const extra=(fixed:boolean)=>proposed.filter(x=>x.fixed===fixed).reduce((n,x)=>n+x.amount,0)
 console.log('Private scenario',scenario(nov,extra(true),extra(false)),scenario(nov,extra(true),extra(false),true))
}
console.log('P&L checks passed')

