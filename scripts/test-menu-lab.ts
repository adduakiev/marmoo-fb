// Run with node --import tsx scripts/test-menu-lab.ts
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import type {Row} from '../src/sales/economics'

// Bundle the actual screen while omitting the CSS import in Node.
const out=buildSync({
 entryPoints:['src/sales/MenuLab.tsx'],bundle:true,write:false,format:'cjs',
 platform:'node',packages:'external',loader:{'.css':'empty'}
})
const mod={exports:{}}
new Function('require','module','exports',out.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const {eligible,tickets,pairs,attachment,classify,default:MenuLab}=mod.exports as typeof import('../src/sales/MenuLab')

const bowl='Боули Marmoo',drink='Напої Marmoo'
function row(receipt:string,dish:string,category=bowl,net=100,cost=30,qty=1):Row {
 return {receipt,date:'2026-12-07',channel:'Glovo',category,dish,net,cost,qty,unit:'serv'}
}
const rows=[
 row('1','Боул A'),row('1','Боул Б'),row('1','Сік',drink,60,25,2),row('1','Сік',drink,30,10),
 row('2','Д Боул A'),row('2','Сік',drink,0,0),
 row('3','Боул Б'),row('3','Кола',drink,40,20),
 row('4','Боул Конструктор'),row('4','Чай',drink),
 row('5','Доставка'),row('5','Кава для персоналу',drink),
 row('6','Пакет паперовий'),row('6','Повернення',bowl,-100,-30,-1)
]
const clean=rows.filter(eligible)
assert.equal(clean.length,8)
const checks=tickets(clean,bowl,'','drink')
const a=attachment(checks)
assert.equal(a.count,3)
assert.equal(a.matched,2)
assert.equal(a.net,130)
assert.equal(a.profit,75)
assert.equal(a.per,25)
const juice=pairs(checks,'').find(x=>x.d==='Боул A'&&x.e==='Сік')!
assert.equal(juice.orders,2)
assert.equal(juice.n,1)
assert.equal(juice.rate,50)
assert.equal(juice.lift,1.5)
assert.equal(attachment(tickets(clean,bowl,'Боул Б','drink')).rate,100)
assert.equal(attachment([]).rate,null)

const data=[row('1','A',bowl,200,40,2),row('2','B',bowl,40,30),row('3','C',drink),{...row('4','D'),unit:'kg'}]
const result=classify(data)
assert.equal(result[0].segment,'star')
assert.equal(result[0].per,80)
assert.equal(result[1].segment,'review')
assert.equal(result[2].segment,'single')
assert.equal(result[3].segment,'single')
assert.equal(result.reduce((n,x)=>n+x.s.profit,0),310)
for(const mode of ['basket','engineering'] as const) {
 for(const base of [[],rows]){
  const html=renderToStaticMarkup(React.createElement(MenuLab,{rows,base,mode}))
  assert.ok(html.includes('<table>'))
  assert.doesNotMatch(html,/NaN|Infinity|undefined/)
 }
}
console.log('MenuLab OK')

