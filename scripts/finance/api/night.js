// Protected compact results for overnight refresh. Calls the same handlers and cache keys as the UI.
import sales from './marmoo.js'
import pnl from './pnl.js'
import visits from './visits.js'
import team from './team.js'
import ingredients from './ingredients.js'
import purchases from './purchases.js'
const shift=(day,i)=>new Date(Date.parse(day)+i*86400000).toISOString().slice(0,10)
const calls={sales,pnl,visits,team,ingredients,purchases,expenses:sales}
function windowFor(day,last){
 let from='2026-12-14'
 if(day<from){
  while(day<from)from=shift(from,-28)
  return {from:from<'2026-06-18'?'2026-06-18':from,to:shift(from,27)}
 }
 from=shift(day,-((new Date(day).getUTCDay()+6)%7))
 const to=shift(from,6)
 return {from,to:to>last?last:to}
}
async function run(key,query){
 const t=Object.hasOwn(calls,key)&&calls[key]
 if(!t)throw Error()
 const response={setHeader(){},status(){return this},end(){throw Error()},json(x){if(!x.meta)throw Error();return x}}
 const output=await t({method:'GET',query:{...query,...key==='expenses'?{view:'expenses'}:{}}},response)
 if(!output||query.refresh==='1'&&output.meta.source!=='SYRVE')throw Error()
 return output
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(process.env.VERCEL_ENV!=='preview')return res.status(403).end()
 const last=shift(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date()),-1)
 const {kind,offset='0'}=req.query
 if(req.method!=='GET'||typeof kind!=='string'||!Object.hasOwn(calls,kind)||!['0','7','14','21','28'].includes(offset))return res.status(400).json({error:'range'})
 const day=shift(last,-Number(offset))
 const q=windowFor(day,last)
 try{
  const result=await run(kind,{...q,refresh:Number(offset)<=7?'1':'0'})
  let days
  if(kind==='sales'){
   const sums=new Map()
   for(const [,d,,raw,flag] of result.receipts){
    if(!sums.has(d))sums.set(d,{d,net:0,cost:0,discount:0,checks:0,channels:{}})
    const a=sums.get(d),c=raw||flag
    a.checks++
    if(!Object.hasOwn(a.channels,c))Object.defineProperty(a.channels,c,{value:{checks:0,net:0},enumerable:true})
    a.channels[c].checks++
   }
   for(const [id,,net,cost,,disc] of result.lines){
    const [,d,,raw,flag]=result.receipts[id],a=sums.get(d)
    a.net+=net;a.cost+=cost;a.discount+=disc;a.channels[raw||flag].net+=net
   }
   days=[...sums.values()].filter(x=>+offset<8?x.d>=shift(last,-7):x.d===day)
   if(!days.some(x=>x.d===day))throw Error()
  }
  if(kind==='pnl')days=result.checks.filter(x=>+offset<8?x[0]>=shift(last,-7):x[0]===day)
  return res.json({kind,last,day,...q,source:result.meta.source,rechecking:!!result.meta.rechecking,days})
 }catch{return res.status(502).json({error:'check',kind,...q})}
}
