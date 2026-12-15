import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import type {Row} from '../src/sales/economics'

// Run with tsx. The component’s stylesheet is bundled by Vite in the app.
const load = createRequire(import.meta.url)
const css = load.extensions['.css']
load.extensions['.css'] = () => {}
const {inspect}: typeof import('../src/sales/Anomalies') = load('../src/sales/Anomalies.tsx')
if(css) load.extensions['.css'] = css
else delete load.extensions['.css']

const day = '2026-12-07'
const prior = '2026-11-30'
const batch = (date:string,n:number,cost=20,disc=10):Row[] =>
 Array.from({length:n},(_,i)=>({date,hour:7,channel:'Glovo',net:100,cost,disc,receipt:date+':'+i}))
const options = {from:day,to:day,base:batch(prior,20),tx:[],prevTx:[]}
const compare = (rows:Row[]) => inspect({...options,rows})

assert.equal(compare(batch(day,20)).findings.length,0)
assert.equal(compare(batch(day,20,23,12)).findings.length,2)
assert.equal(compare(batch(day,19,23,12)).findings.length,0)
assert.equal(compare(batch(day,19,23,12)).weak.length,1)
assert.equal(compare(batch(day,40)).findings.find(x=>x.category==='Продажі')?.tier,2)
assert.equal(compare(batch(day,40)).findings.filter(x=>x.category==='Години').length,1)
assert.equal(compare(batch(prior,20)).checked,0)
assert.equal(inspect({...options,rows:batch(day,20),base:batch(day,20)}).overlap,1)
assert.equal(inspect({...options,rows:batch(day,20),to:'2026-12-08'}).comparable,false)
const [loss] = batch(day,1,170)
assert.equal(compare([loss]).negative,1)
assert.equal(compare([loss,{...loss,net:100,cost:10}]).negative,0)
assert.equal(compare([{...loss,receipt:undefined}]).negative,0)
assert.equal(compare([{...loss,dish:'Кава персоналу'}]).findings.find(x=>x.category==='Рентабельність')?.tier,2)
const record={kind:'Списання',name:'Тест',date:prior,value:2000}
const spending = inspect({...options,rows:batch(day,20),tx:[{...record,date:day,value:3000}],prevTx:[record]})
assert.equal(spending.findings[0]?.category,'Проведення')
const dates=['2026-11-16','2026-11-23',prior,day]
const trend=inspect({...options,from:dates[0],base:[],rows:dates.flatMap(d=>batch(d,d===day?40:20))})
assert.equal(trend.checked,4)
assert.equal(trend.findings.filter(x=>x.category==='Продажі').length,1)
console.log('Anomaly checks passed')
