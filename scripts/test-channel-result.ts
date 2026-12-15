import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {readFileSync} from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {unpack,ledger,type Row} from '../src/sales/economics'
import {receipts,defaults} from '../src/sales/receiptEconomics'

const out=buildSync({entryPoints:['src/sales/ChannelResult.tsx'],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',loader:{'.css':'empty'}})
const mod={exports:{}}
new Function('require','module','exports',out.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const {channels,reconciliation,default:ChannelResult}=mod.exports as typeof import('../src/sales/ChannelResult')
const days:Row[]=Array.from({length:30},(_,i)=>({
 date:'2026-11-'+String(i+1).padStart(2,'0'),receipt:String(i),channel:'Glovo',net:100,cost:40,disc:10
}))
const tx=[{date:'2026-11-30',kind:'Витрати',name:'Агрегатори',value:1600,glovo:900}]
const tickets=receipts(days,{...defaults,marketing:5,prime:2,refund:10})
const [m]=reconciliation(tickets,tx)
assert.equal(m.result,900)
assert.equal(m.per,30)
assert.equal(m.gap,210)
assert.equal(m.s.contribution,930)
assert.equal(reconciliation(tickets.slice(1),tx)[0].result,null)
assert.equal(reconciliation(tickets,[])[0].result,null)
assert.equal(reconciliation(tickets,[{...tx[0],glovo:-50}])[0].result,1850)
assert.equal(channels(tickets,[])[0].shareDiff,null)
assert.equal(channels(tickets,receipts(days.map(r=>({...r,channel:'Зал'}))))[0].shareDiff,100)
for(const grain of ['day','week','month']){
 const html=renderToStaticMarkup(React.createElement(ChannelResult,{rows:days,base:[],tx,prevTx:[],grain,from:days[0].date,to:days[29].date}))
 assert.ok(html.includes('Glovo'))
 assert.doesNotMatch(html,/Infinity|NaN|undefined/)
}
if(process.argv[2]){
 const blocks=Array.from({length:7},(_,i)=>JSON.parse(readFileSync(process.argv[2]+'/'+i+'.json','utf8')))
 const rows=blocks.flatMap(unpack)
 const booked=blocks.flatMap(b=>ledger(b.expenses))
 const months=reconciliation(receipts(rows),booked)
 assert.equal(months.filter(r=>r.result!=null).length,5)
 console.log(months.map(r=>[r.date,r.s.net,r.booked,r.result,r.per]))
}
console.log('Channel checks passed')

