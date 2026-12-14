import assert from 'node:assert/strict'
import {group,filter,initial,unpack,summarize,dimension,type Row} from '../src/sales/economics'
import {catalog,family,article} from '../src/sales/dishCatalog'
import {readFileSync} from 'node:fs'
const sample=(dish:string,code:string,unit='serv',category='Група'):Row=>({dish,code,category,unit,date:'2026-11-23',net:100,cost:40,qty:1,receipt:'a'})
const rows=catalog([sample('Боул','1'),sample('Д Боул','2'),sample('*АКЦ Боул','3'),sample('Д Боул 300г','4'),sample('Боул','5','kg'),sample('Боул','6','serv','Інші'),sample('Діпи','7'),sample('Доставка','8'),sample('Д МБ Боул','9')])
const grouped=group(rows,family)
assert.equal(grouped.size,7)
const items=grouped.get(family(rows[0]))!
assert.equal(items.length,3)
assert.equal(summarize(items).orders,1)
assert.equal(summarize(items).net,300)
assert.equal(summarize(items).fc,40)
assert.equal(family(rows[6]),'Діпи')
assert.notEqual(family(rows[7]),'оставка')
assert.equal(filter(rows,{...initial,search:'2'}).length,3)
assert.equal(filter(rows,{...initial,merge:false,search:'2'}).length,1)
assert.equal(dimension(rows[1],'dish'),family(rows[0]))
assert.equal(dimension(rows[1],'dish',false),article(rows[1]))
assert.equal(family(sample('Д Капучіно 180мл','a')),family(sample('Капучино 180мл','b')))
assert.notEqual(family(sample('Д Капучіно 180мл','a')),family(sample('Капучино 250мл','b')))
console.log('Dish grouping tests passed')
if(process.argv[2]){
 const raw=Array.from({length:7},(_,i)=>unpack(JSON.parse(readFileSync(process.argv[2]+'/'+i+'.json','utf8')))).flat()
 const all=catalog(raw)
 assert.deepEqual(summarize(raw),summarize(all))
 for(const list of [all,all.filter(r=>r.date==='2026-11-23'),all.filter(r=>r.date>='2026-12-07')]){
  const groups=group(list,family),a=summarize(list)
  const check=[...groups.values()].map(v=>summarize(v))
  for(const metric of ['net','cost','gross','disc','qty'] as const)assert(Math.abs(check.reduce((n,s)=>n+s[metric],0)-a[metric])<.001)
  const joined=[...groups.values()].filter(l=>new Set(l.map(article)).size>1)
  const v=groups.get('Стейк-боул з печеними овочами')!
  const s=summarize(v)
  console.log({rows:list.length,variants:new Set(list.map(article)).size,groups:groups.size,joined:joined.length,total:a.net,qty:s.qty,orders:s.orders,net:s.net,share:100*s.net/a.net,sku:[...new Set(v.map(x=>x.code))]})
  if(list===all)assert.deepEqual(filter(list,{...initial,search:'2608074'}),v)
 }
}

