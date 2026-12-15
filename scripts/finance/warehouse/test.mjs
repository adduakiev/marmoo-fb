import assert from 'node:assert/strict'
import {prepare,windows} from './model.mjs'
import {sql,remote} from './sync.mjs'

const d='2026-12-14', range={from:d,to:d}
const name="Стейк-боул 'Сезонний'"; // Keep labels out of psql commands.
const data={
 sales:{
  products:[['260749921',name,'Боули','serv'],['2608074','Д '+name,'Боули','serv']],
  receipts:[[0,d,13,'','ORDER_WITHOUT_DELIVERY',1,'13:00',null,null,null]],
  lines:[[0,0,90,40,100,10,0,1,0,null,null],[0,1,100,40,100,0,0,1,0,null,null]],
  daily:{[d]:{orders:1,net:190,cost:80,discount:10}}
 },
 visits:{visits:[[d,'','ORDER_WITHOUT_DELIVERY',1,190,1,2,1,0,0,0,0,0]]},
 expenses:{expenses:[[d,'COST_OF_GOODS_SOLD','Собівартість',80,0]]},
 pnl:{checks:[[d,190,80,1]],entries:[[d,'COST_OF_GOODS_SOLD','Собівартість','SESSION_WRITEOFF',80],[d,'INCOME','Дохід','SALES_REVENUE',-190]]},
 ingredients:{items:[['123','М’ясо','kg']],dishes:[[d,'260749921','serv',1,40,[[0,.1,40]]],[d,'2608074','serv',1,40,[[0,.1,40]]]]},
 purchases:{items:[['123','М’ясо','kg','Кухня']],lines:[[d,0,2,800]]}
}
const block=prepare(range,data)
const {cache}=JSON.parse(block.raw)
assert.equal(cache.products[0].family,cache.products[1].family)
assert.notEqual(cache.products[0].code,cache.products[1].code)
assert.equal(cache.products[1].tag,'Д')
assert.equal(cache.daily[0].guests,2)
assert.equal(cache.daily[0].profit,110)
assert.equal(cache.daily[0].channels['Зал'].orders,1)
assert.equal(cache.recipes[0].components[0].at(-1),.1)
assert.equal(cache.prices[0].gross,100)
assert.equal(block.sha256,prepare(range,structuredClone(data)).sha256)
assert.deepEqual(block.warnings,[])
for(const mutate of [
 x=>x.sales.receipts[0][0]++,
 x=>x.sales.lines[0][0]++,
 x=>x.sales.lines[0][2]++,
 x=>x.sales.daily[d].net++,
 x=>x.pnl.checks[0][2]++,
 x=>x.visits.visits[0][1]='інше',
 x=>x.visits.visits[0][3]++,
 x=>x.expenses.expenses[0][3]++,
 x=>x.ingredients.dishes[0][5][0][2]++,
 x=>x.purchases.lines[0][1]++,
 x=>x.purchases.lines[0][0]='2026-12-13'
]){
 const source=structuredClone(data)
 mutate(source)
 assert.throws(()=>prepare(range,source),/warehouse/)
}
const partial=structuredClone(data)
partial.ingredients.dishes.pop()
assert.deepEqual(prepare(range,partial).warnings,[d])
const text=sql([block],true)
assert.ok(text.includes('where not exists')&&text.includes('\\.\n')&&!text.includes(name))
assert.ok(text.includes(Buffer.from(block.raw).toString('base64')))
assert.equal(windows('2026-12-13',true).length,7)
assert.deepEqual(windows('2026-12-21'),[{from:d,to:'2026-12-20'},{from:'2026-12-21',to:'2026-12-21'}])
const env={MARMOO_BASE_URL:'https://syrve-bi-unit-test-adduakiev-9572s-projects.vercel.app',VERCEL_AUTOMATION_BYPASS_SECRET:'test'}
let calls=0
const request=async(url,opts)=>{
 calls++
 assert.equal(opts.redirect,'error')
 assert.equal(opts.headers['x-vercel-protection-bypass'],'test')
 assert.equal(url.searchParams.get('refresh'),'1')
 assert.equal(url.searchParams.get('to'),d)
 return {ok:true,json:async()=>({meta:{source:'SYRVE'}})}
}
await remote(range,true,env,request)
assert.equal(calls,6)
await assert.rejects(remote(range,true,{...env,MARMOO_BASE_URL:'https://example.com'},request))
assert.equal(calls,6)
await assert.rejects(remote(range,true,env,async()=>({ok:false,status:403})),/403/)
console.log('Warehouse tests passed')
