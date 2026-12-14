import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {audit,composition,historyOf,ledgerStats,unpackIngredients} from '../src/sales/ingredients'
import {unpack,type Invoice} from '../src/sales/economics'
const d='2026-11-23'
const posts=unpackIngredients({items:[['A','Перець','kg'],['B','Контейнер','pcs']],dishes:[[d,'X','serv',2,22,[[0,.2,20],[1,2,2]]]]})
const invoice=(price:number,unit='kg'):Invoice=>({date:d,code:'A',name:'Перець',category:'Овочі',unit,qty:2,amount:2*price})
const r=composition(posts,[],[invoice(120)],[invoice(100)])
assert.equal(r.rows[0].per,.1)
assert.equal(r.rows[0].portion,10)
assert.equal(r.linked,1)
assert.equal(r.impact,4)
assert.equal(ledgerStats(posts).unitPack,1)
assert.equal(composition(posts,[],[invoice(120)],[invoice(100,'pcs')]).impact,null)
assert.equal(composition(posts,[],[],[]).impact,null)
assert.equal(historyOf([...posts,...posts]).length,1)
assert.equal(historyOf([...posts,{...posts[0],qty:3}]).length,2)
assert.equal(audit([{date:d,code:'X',unit:'serv',net:35,qty:2,cost:22}],posts).length,0)
assert.equal(audit([{date:d,code:'X',unit:'serv',net:35,qty:2,cost:21}],posts).length,1)
if(process.argv[2]){
 const get=(folder:string,i:number)=>JSON.parse(read(process.argv[2]+'/'+folder+'/'+i+'.json','utf8'))
 const sales=[],ledger=[]
 for(let i=0;i<7;i++){
  sales.push(...unpack(get('staging',i)))
  ledger.push(...unpackIngredients(get('ingredients',i)))
 }
 const diffs=audit(sales,ledger)
 console.log({postings:ledger.length,exceptions:diffs.length,dates:[...new Set(diffs.map(x=>x.date))]})
 const sample=(x:{date:string})=>x.date===d
 const week=(x:{date:string})=>x.date>='2026-12-07'&&x.date<='2026-12-13'
 for(const frame of [sample,week])assert.equal(audit(sales.filter(frame),ledger.filter(frame)).length,0)
}
console.log('Ingredients checks passed')

