import assert from 'node:assert/strict'
import { compareRange, monday, shift, summarize, ledger, filter, initial, channel, unpack, group } from '../src/sales/economics.ts'

assert.equal(monday('2026-12-13'),'2026-12-07')
assert.equal(shift('2026-03-29',1),'2026-03-30')
assert.deepEqual(compareRange({from:'2026-12-07',to:'2026-12-13'},'auto'),{from:'2026-11-30',to:'2026-12-06'})
assert.deepEqual(compareRange({from:'2026-03-01',to:'2026-03-31'},'auto'),{from:'2026-02-01',to:'2026-02-28'})
assert.deepEqual(compareRange({from:'2026-01-01',to:'2026-02-28'},'auto'),{from:'2025-11-01',to:'2025-12-31'})
assert.deepEqual(compareRange({from:'2026-03-14',to:'2026-03-30'},'month'),{from:'2026-02-14',to:'2026-02-28'})
assert.equal(channel('','ORDER_WITHOUT_DELIVERY'),'Зал')
assert.equal(channel('Collection','DELIVERY_ORDER'),'Самовивіз')
assert.equal(channel('New','DELIVERY_ORDER'),'New')
const rows=unpack({
 receipts:[[0,'2026-12-01',12,'Glovo','DELIVERY_ORDER'],[1,'2026-12-02',14,'','ORDER_WITHOUT_DELIVERY']],
 products:[['42','A','Soup','pcs'],['43','B','Bread','pcs']],
 lines:[[0,0,80,45,100,20,0,2,0],[0,1,20,5,20,0,0,1,0],[1,1,100,10,100,0,0,1,0]]
})
const stats=summarize(rows)
assert.equal(stats.orders,2)
assert.equal(stats.avg,100)
assert.equal(stats.fc,30)
assert.equal(stats.profit,140)
assert.equal(stats.margin,70)
assert.equal(stats.rate,10)
assert.equal(stats.markup,14000/60)
assert.equal(stats.expense,null)
assert.equal(summarize([]).fc,null)
assert.equal(summarize([{date:'2026-12-01',net:10,cost:0}]).markup,null)
assert.equal(summarize(filter(rows,{...initial,channel:'Glovo',category:'Soup',hour:'12'})).disc,20)
assert.equal(summarize(group(rows,r=>r.channel).get('Glovo')).orders,1)
const tx=ledger([['2026-12-01','EXPENSES','A',15],['2026-12-01','COST_OF_GOODS_SOLD','Списание',6],['2026-12-01','COST_OF_GOODS_SOLD','Себестоимость проданных товаров',60]])
assert.equal(summarize(rows,tx).expense,15)
assert.equal(summarize(rows,tx).writeoff,6)
assert.equal(summarize(rows,tx).profit,140)
console.log('MARMOO finance checks passed')
