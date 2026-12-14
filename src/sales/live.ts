import {unpackIngredients} from './ingredients'
import {start,shift,max,min,unpack,ledger,type Data,type Dates} from './economics'

// Align requests to the sealed historical partitions, then to calendar weeks.
export function blocks(last:string,range:Dates){
 const result:Dates[]=[]
 function add(from:string,to:string){
  if(from<=range.to&&to>=range.from)result.push({from,to})
 }
 for(let end='2026-12-13';end>=start;end=shift(end,-28)){
  add(max(start,shift(end,-27)),min(last,end))
 }
 for(let d='2026-12-14';d<=last;d=shift(d,7))add(d,min(last,shift(d,6)))
 return result.sort((a,b)=>b.from.localeCompare(a.from))
}

const cache=new Map<string,{until:number;value:Promise<any>}>()
export function clear(){cache.clear()}
async function read(key:string,refresh:boolean){
 const entry=cache.get(key)
 if(!refresh&&entry?.until>Date.now())return entry.value
 const pending=fetch(key+(refresh?'&refresh=1':''),{cache:'no-store'}).then(async r=>{
  if(!r.ok)throw Error('HTTP '+r.status)
  const data=await r.json()
  if(data.error||!data.meta)throw Error('Syrve')
  if(data.meta.rechecking)cache.delete(key)
  return data
 }).catch(error=>{cache.delete(key);throw error})
 cache.set(key,{value:pending,until:Date.now()+900000})
 return pending
}
export async function details(last:string,range:Dates,costs:boolean,progress:(s:string)=>void,refresh=false,purchases=false,ingredients=false,pnl=false,reserves=false,traffic=false):Promise<Data>{
 const windows=blocks(last,range)
 const sources=new Set<string>()
 let done=0,index=0
 const result:Data={rows:[],expenses:[],missing:[],origins:[]}
 async function worker(){
  while(index<windows.length){
   const {from,to}=windows[index++]
   const q='from='+from+'&to='+to
   if(traffic){
    const extra=await read('/api/visits?'+q,refresh).catch(()=>null)
    if(extra?.visits?.length){
     result.visits??=[]
     result.visits.push(...extra.visits)
     sources.add(extra.meta.source)
     if(extra.meta.rechecking)sources.add('background')
    }
   }
   if(pnl){
    const body=await read('/api/pnl?'+q,refresh)
    if(!body.entries?.length||!body.checks?.length)throw Error('P&L')
    sources.add(body.meta.source)
    if(body.meta.rechecking)sources.add('background')
    result.pnl??={entries:[],checks:[]}
    result.pnl.entries.push(...body.entries)
    result.pnl.checks.push(...body.checks)
    if(!reserves){progress(++done+' / '+windows.length);continue}
   }
   if(purchases||ingredients){
    const report=await read('/api/purchases?'+q,refresh)
    sources.add(report.meta.source)
    if(report.meta.rechecking)sources.add('background')
    if(!Array.isArray(report.lines)||!Array.isArray(report.items))throw Error('Накладні недоступні')
    result.invoices??=[]
    for(const [date,id,qty,amount] of report.lines){
     const [code,name,unit,category]=report.items[id]
     result.invoices.push({date,qty,amount,code,name,unit,category:category||'Без групи'})
    }
    if(ingredients){
     const usage=await read('/api/ingredients?'+q,refresh)
     sources.add(usage.meta.source)
     if(usage.meta.rechecking)sources.add('background')
     result.postings??=[]
     for(const x of unpackIngredients(usage))result.postings.push(x)
    }
    if(purchases)progress(++done+' / '+windows.length)
    if(purchases)continue
   }
   const [body,tx]=await Promise.all([read('/api/marmoo?'+q,refresh),costs?read('/api/marmoo?view=expenses&'+q,refresh):null])
   if(!body.lines?.length)throw Error('Позиції недоступні')
   for(const data of [body,tx].filter(Boolean)){
    sources.add(data.meta.source)
    if(data.meta.rechecking)sources.add('background')
   }
   result.rows.push(...unpack(body))
   if(costs){
    if(!Array.isArray(tx?.expenses))throw Error('Проведення недоступні')
    result.expenses.push(...ledger(tx.expenses))
   }
   progress(++done+' / '+windows.length)
  }
 }
 const cards=ingredients?read('/api/ingredients?view=cards',refresh).then(x=>x.cards).catch(()=>null):null
 await Promise.all(Array.from({length:refresh?2:4},worker))
 if(ingredients)result.cards=await cards
 result.origins=[...sources]
 if(purchases||(pnl&&!reserves))return result
 const dates=new Set(result.rows.map(x=>x.date))
 for(let d=range.from;d<=range.to;d=shift(d,1))if(!dates.has(d))result.missing.push(d)
 return result
}






