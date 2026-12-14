import {start,shift,max,unpack,ledger,type Data,type Dates} from './economics'
const cache=new Map<string,Promise<any>>()
async function read(key:string){
 if(!cache.has(key)){
  const promise=fetch(key,{cache:'no-store'}).then(async r=>{
   if(!r.ok)throw Error('HTTP '+r.status)
   const data=await r.json()
   if(data.error)throw Error('Syrve')
   return data
  }).catch(error=>{cache.delete(key);throw error})
  cache.set(key,promise)
 }
 return cache.get(key)!
}
export function clear(){cache.clear()}
export async function details(last:string,range:Dates,costs:boolean,progress:(s:string)=>void):Promise<Data>{
 const blocks:string[]=[]
 for(let end=last;end>=range.from;end=shift(end,-28)){
  const from=max(start,shift(end,-27))
  if(from<=range.to)blocks.push('from='+from+'&to='+end)
 }
 let done=0,index=0
 const result:Data={rows:[],expenses:[],missing:[]}
 async function worker(){
  while(index<blocks.length){
   const q=blocks[index++]
   const [body,tx]=await Promise.all([read('/api/marmoo?'+q),costs?read('/api/marmoo?view=expenses&'+q).catch(()=>null):null])
   if(!body.lines?.length)throw Error('Позиції недоступні')
   result.rows.push(...unpack(body))
   if(costs){
    if(!Array.isArray(tx?.expenses))throw Error('Проведення недоступні')
    result.expenses.push(...ledger(tx.expenses))
   }
   progress(++done+' / '+blocks.length)
  }
 }
 await Promise.all([worker(),worker()])
 const dates=new Set(result.rows.map(x=>x.date))
 for(let d=range.from;d<=range.to;d=shift(d,1))if(!dates.has(d))result.missing.push(d)
 return result
}
