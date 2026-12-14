import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {catalog} from '../src/sales/dishCatalog'
import {unpack,type Row} from '../src/sales/economics'

const js=buildSync({entryPoints:['src/sales/DishScenario.tsx'],bundle:true,format:'cjs',platform:'node',packages:'external',write:false,loader:{'.css':'empty'}})
const mod={exports:{}}
new Function('require','module','exports',js.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const {default:Scenario,project,dishes}=mod.exports as typeof import('../src/sales/DishScenario')
function verify(rows:Row[],base:Row[]){
 const data=dishes(rows,base)
 for(const item of data){
  const d=item.change
  if(d)assert(Math.abs(d.price+d.cost+d.volume-d.total)<.0001)
 }
 for(const grain of ['day','week','month']){
  const html=renderToStaticMarkup(React.createElement(Scenario,{rows,base,grain}))
  assert.doesNotMatch(html,/NaN|Infinity|undefined/)
 }
 return data
}
const x:Row={dish:'Боул',category:'Боули',unit:'serv',code:'1',date:'2026-11-23',net:100,cost:40,qty:1}
const [prior,one,two]=catalog([x,{...x,net:120,cost:50},{...x,dish:'Д Боул',code:'2',net:130,cost:50}])
const result=verify([one,two],[prior])
assert.equal(result.length,1)
assert.deepEqual(result[0].change,{volume:60,price:50,cost:-20,total:90})
const scenario=project(result[0].now,20,10,-50,25)
assert(Math.abs(scenario.next.profit-95)<.0001)
assert(Math.abs(scenario.required-220)<.0001)
assert.equal(project(result[0].now,0,0,0,0).required,null)
assert.equal(dishes([{...x,cost:0}],[])[0].missing,true)
assert.equal(dishes([{...x,qty:0}],[]).length,0)
verify([],[])
if(process.argv[2]){
 const all=catalog(Array.from({length:7},(_,i)=>unpack(JSON.parse(readFileSync(process.argv[2]+'/'+i+'.json','utf8')))).flat())
 const week=verify(all.filter(r=>r.date>='2026-12-07'),all.filter(r=>r.date>='2026-11-30'&&r.date<'2026-12-07'))
 const impact=week.filter(x=>!x.missing&&x.change?.cost<0).sort((a,b)=>a.change.cost-b.change.cost)
 console.log(impact.slice(0,3).map(x=>[x.name,x.now.qty,x.now.cost,x.before.cost,x.change.cost]))
 console.log('All dishes',verify(all,[]).length)
}
console.log('Dish scenarios passed')

