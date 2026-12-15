import {createHash} from 'node:crypto'
import {identity} from '../../../src/sales/dishCatalog.ts'
import {channel} from '../../../src/sales/economics.ts'
import {blocks} from '../../../src/sales/live.ts'

const check=(value,msg)=>{if(!value)throw Error('warehouse: '+msg)}
const dims=(...xs)=>JSON.stringify(xs)
const close=(a,b,msg)=>check(Math.abs(a-b)<.020001,msg)
const numeric=(...xs)=>check(xs.every(Number.isFinite),'metric')
const words=(...xs)=>check(xs.every(x=>typeof x==='string'&&!/[\x00]|@|\+380\d{9}/.test(x)),'label')
const day='2026-06-18'
export const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
export function windows(last,backfill=false){
 check(last>=day&&shift(last,0)===last,'date')
 return blocks(last,{from:backfill?day:shift(last,-7),to:last}).reverse()
}
export function prepare({from,to},source){
 const days=new Map()
 for(let d=from;d<=to;d=shift(d,1)){
  days.set(d,{day:d,sales:0,cost:0,discount:0,orders:0,guests:0,guestOrders:0,
   components:0,invoices:0,cogs:0,expenses:0,checks:0,channels:{}})
 }
 const get=d=>{check(days.has(d),'date outside block');return days.get(d)}
 const {sales:s,visits:v,expenses:e,pnl:l,ingredients:i,purchases:p}=source
 check(['sales','visits','expenses','pnl','ingredients','purchases'].every(key=>source[key]),'missing partition')
 check(Object.keys(s.daily).length===days.size&&l.checks.length===days.size,'incomplete days')
 const channels=new Map(), prices=new Map(), linked=new Set(), receipts=new Set()
 const products=s.products.map(([code,dish,category,unit])=>{
  words(code,dish,category,unit)
  const {name,tag}=identity({code,dish,category,unit})
  const family=dims(category,unit,name.toLocaleLowerCase('uk'))
  return {code,dish,category,unit,name,tag,family}
 })
 for(const [idx,row] of s.receipts.entries()){
  const [id,d,h,raw,flag,num,time,length,delay,way]=row
  check(id===idx&&row.length===10&&Number.isInteger(h)&&h>=0&&h<=23,'receipt')
  words(raw,flag,time)
  numeric(...[num,length,delay,way].filter(x=>x!==null))
  const a=get(d),name=channel(raw,flag)
  const key=dims(d,raw,flag)
  if(!channels.has(key))channels.set(key,{orders:0,sales:0})
  channels.get(key).orders++
  a.orders++
  if(!Object.hasOwn(a.channels,name))Object.defineProperty(a.channels,name,{value:{orders:0,sales:0,cost:0},enumerable:true})
  a.channels[name].orders++
 }
 for(const row of s.lines){
  const [rid,sku,net,cost,gross,disc,extra,qty,returns,wait,cook]=row
  check(row.length===11&&Number.isInteger(rid)&&s.receipts[rid]&&Number.isInteger(sku)&&products[sku],'line link')
  numeric(net,cost,gross,disc,extra,qty,returns,...[wait,cook].filter(x=>x!==null))
  receipts.add(rid)
  const [,d,,raw,flag]=s.receipts[rid],a=get(d),name=channel(raw,flag)
  channels.get(dims(d,raw,flag)).sales+=net
  a.sales+=net;a.cost+=cost;a.discount+=disc
  a.channels[name].sales+=net;a.channels[name].cost+=cost
  const key=dims(d,sku,name)
  if(!prices.has(key))prices.set(key,{day:d,sku,channel:name,qty:0,net:0,gross:0,cost:0})
  const price=prices.get(key)
  price.qty+=qty;price.net+=net;price.gross+=gross;price.cost+=cost
 }
 check(receipts.size===s.receipts.length,'empty receipt')
 for(const [d,raw,flag,orders,sales,recorded,guests,...metrics] of v.visits){
  const key=dims(d,raw,flag),t=channels.get(key),a=get(d)
  numeric(orders,sales,recorded,guests,...metrics)
  check(t&&orders===t.orders&&recorded>=0&&recorded<=orders&&guests>=recorded,'visits coverage')
  close(sales,t.sales,'visits revenue')
  if(channel(raw,flag)==='Зал'){a.guests+=guests;a.guestOrders+=recorded}
  channels.delete(key)
 }
 check(!channels.size,'missing visits')
 for(const [d,net,cost,count] of l.checks){
  const a=get(d),b=s.daily[d]
  numeric(net,cost,count,b?.net,b?.cost,b?.discount)
  check(++a.checks===1&&count===a.orders&&count===b.orders&&count>0,'receipt coverage')
  close(a.sales,b.net,'daily revenue');close(a.sales,net,'P&L revenue')
  close(a.cost,b.cost,'daily cost');close(a.cost,cost,'P&L cost')
  close(a.discount,b.discount,'discount')
 }
 const ledger=new Map()
 for(const [d,type,name,kind,total] of l.entries){
  const a=get(d)
  words(type,name,kind);numeric(total)
  if(type==='INCOME'){linked.add(d);continue}
  check(['COST_OF_GOODS_SOLD','EXPENSES'].includes(type),'ledger type')
  a[type==='EXPENSES'?'expenses':'cogs']+=total
  const key=dims(d,type,name)
  ledger.set(key,(ledger.get(key)||0)+total)
 }
 check(linked.size===days.size,'missing ledger income')
 for(const [d,type,name,total,part] of e.expenses){
  get(d);numeric(total,part)
  const key=dims(d,type,name)
  close(total,ledger.get(key),'expense controls')
  ledger.delete(key)
 }
 for(const value of ledger.values())close(value,0,'missing expense')
 for(const row of p.items)words(...row)
 for(const [d,id,qty,amount] of p.lines){
  check(Number.isInteger(id)&&p.items[id],'invoice link')
  numeric(qty,amount)
  get(d).invoices+=amount
 }
 for(const row of i.items)words(...row)
 const recipes=[]
 for(const [d,code,unit,qty,cost,parts] of i.dishes){
  words(code,unit);numeric(qty,cost)
  const used=new Map()
  let sum=0
  for(const [id,amount,value] of parts){
   check(Number.isInteger(id)&&i.items[id],'ingredient link')
   numeric(amount,value)
   sum+=value
   used.set(id,(used.get(id)||0)+amount)
  }
  close(sum,cost,'ingredient total')
  get(d).components+=cost
  if(qty>0){
   const components=Array.from(used,([id,amount])=>[...i.items[id],+(amount/qty).toFixed(6)])
    .filter(x=>x.at(-1)!==0).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'uk'))
   if(components.length)recipes.push({day:d,code,unit,components})
  }
 }
 const daily=[...days.values()]
 for(const a of daily){
  a.profit=a.sales-a.cost
  a.componentGap=a.cost-a.components
  a.review=Math.abs(a.componentGap)>.020001
 }
 const payload={
  sales:{products:s.products,receipts:s.receipts,lines:s.lines,daily:s.daily},
  visits:{visits:v.visits},expenses:{expenses:e.expenses},pnl:{checks:l.checks,entries:l.entries},
  ingredients:{items:i.items,dishes:i.dishes},purchases:{items:p.items,lines:p.lines},
  cache:{daily,products,prices:[...prices.values()],recipes}
 }
 const raw=JSON.stringify(payload)
 return {from,to,sha256:createHash('sha256').update(raw).digest('hex'),raw,
  warnings:daily.filter(x=>x.review).map(x=>x.day),days:days.size}
}
