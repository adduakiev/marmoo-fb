import type {Card,Posting} from './ingredients'
import type {Payload} from './data'
import {article,family,lookup} from './dishCatalog'
import {isServiceProduct} from './semantic'

export const start='2026-06-18'
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())
export const shift=(d:string,n:number)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
export const weekday=(d:string)=>(new Date(d).getUTCDay()+6)%7
export const days=['Пн','Вт','Ср','Чт','Пт','Сб','Нд']
export const monday=(d:string)=>shift(d,-weekday(d))
export const short=(d:string)=>d.slice(8)+'.'+d.slice(5,7)
export const monthStart=(d:string)=>d.slice(0,7)+'-01'
export const monthEnd=(d:string)=>shift(monthStart(shift(monthStart(d),32)),-1)
export const prevMonth=(d:string)=>monthStart(shift(monthStart(d),-1))
export const grainLabel=(d:string,g:string)=>g==='month'?d.slice(0,7):g==='week'?monday(d):d
export const min=(a:string,b:string)=>a<b?a:b
export const max=(a:string,b:string)=>a>b?a:b
export const span=(a:string,b:string)=>1+Math.round((Date.parse(b)-Date.parse(a))/86400000)
export type Dates={from:string;to:string}
export function compareRange({from,to}:Dates,compare:string){
 if(compare==='off')return null
 if(compare==='month'||(compare==='auto'&&from===monthStart(from)&&to===monthEnd(to))){
  const first=prevMonth(from)
  const last=prevMonth(to)
  if(compare==='auto'){
   let cursor=from,prior=from
   while(cursor<=to){prior=prevMonth(prior);cursor=shift(monthEnd(cursor),1)}
   return {from:prior,to:shift(from,-1)}
  }
  return {from:min(shift(first,+from.slice(8)-1),monthEnd(first)),to:to===monthEnd(to)?monthEnd(last):min(shift(last,+to.slice(8)-1),monthEnd(last))}
 }
 const n=compare==='week'?7:span(from,to)
 return {from:shift(from,-n),to:shift(to,-n)}
}
export const labels={
 net:'Виторг',orders:'Чеки',avg:'Середній чек',cost:'Собівартість',fc:'Фудкост',profit:'Валовий прибуток',
 margin:'Маржа',markup:'Націнка',disc:'Знижки',rate:'Знижки / виторг',gross:'До знижок',share:'Знижки / валовий виторг',
 qty:'Кількість',items:'Кількість / чек',unit:'Виторг / од.',extra:'Надбавки',returns:'Повернення',perOrder:'Прибуток / чек',
 expense:'Витрати',expenseRate:'Витрати / виторг',writeoff:'Списання',delivery:'Логістика',ledgerCost:'Собівартість в обліку'
}
export type Metric=keyof typeof labels
export const pct=new Set<Metric>(['fc','margin','markup','rate','share','expenseRate'])
export const ledgerKeys:Metric[]=['expense','expenseRate','writeoff','delivery','ledgerCost']
export const rates=(a:number,b:number)=>b?100*a/b:null
export const format=(v:number|null,k:Metric,precise=false)=>{
 if(v==null||!Number.isFinite(v))return '—'
 const isPct=pct.has(k)
 const unit=isPct?'%':k==='orders'||k==='qty'||k==='items'?'':' ₴'
 return v.toLocaleString('uk-UA',{maximumFractionDigits:precise||isPct||k==='items'||k==='qty'?2:0})+unit
}
export const channel=(v:string,flag:string)=>{
 if(!v&&flag==='ORDER_WITHOUT_DELIVERY'||['Заклад','Обычный заказ'].includes(v))return 'Зал'
 if(['Collection','Доставка самовивіз'].includes(v))return 'Самовивіз'
 if(['Доставка курьером','Наша доставка курьерами Глово','Бесплатная доставка 2-3 км от ресторана','Easy Pay','Чат Бот Мястория'].includes(v))return 'Власна доставка'
 if(v==='Bolt Food')return 'Bolt'
 return v||'Без каналу'
}
export type Row={family?:string;aliases?:string;variant?:string;date:string;net:number;cost:number;channel?:string;hour?:number;category?:string;dish?:string;code?:string;unit?:string;receipt?:string;orders?:number;qty?:number;gross?:number;disc?:number;extra?:number;returns?:number;raw?:string;orderNum?:number;openTime?:string;duration?:number;delay?:number;way?:number;wait?:number;cook?:number}
export type Expense={date:string;kind:string;name:string;value:number;glovo?:number}
export type Invoice={date:string;code:string;name:string;unit:string;category:string;qty:number;amount:number}
export type Data={visits?:import('./traffic').Visit[];pnl?:import('./pnl').Block;postings?:Posting[];cards?:Card[];invoices?:Invoice[];rows:Row[];expenses:Expense[];missing:string[];origins?:string[]}
export function unpack(p:any):Row[]{
 return p.lines.map(([id,item,net,cost,gross,disc,extra,qty,returns,wait,cook])=>{
  const [,date,hour,raw,flag,orderNum,openTime,duration,delay,way]=p.receipts[id]
  const [code,dish,category,unit]=p.products[item]
  return {date,hour,raw,orderNum,openTime,duration,delay,way,wait,cook,channel:channel(raw,flag),receipt:date+':'+id,code,dish:dish||'Без назви',category:category||'Без групи',unit,net,cost,gross,disc,extra,qty,returns}
 })
}
export function ledger(rows:any[]):Expense[]{
 return rows.map(([date,type,name,value,glovo])=>({date,name,value,glovo,kind:type==='EXPENSES'?'Витрати':/спис/i.test(name)?'Списання':/^достав/i.test(name)?'Логістика':/^себестоимость проданных товаров$/i.test(name)?'Собівартість в обліку':'Інші прямі витрати'}))
}
export function snapshot(p:Payload,dim:string):Row[]{
 const list=dim==='channel'?p.channelsDaily:dim==='hour'?p.hourlyDaily:['dish','category'].includes(dim)?p.productsDaily:p.daily
 return list.map((r:any)=>({date:r.date,net:r.revenue,cost:r.revenue-r.markup,orders:r.orders,channel:r.channel,hour:r.hour,category:r.category||'Без групи',dish:r.productName,code:r.productCode,qty:r.quantity}))
}
export function group<T>(rows:T[],key:(r:T)=>string){
 const out=new Map<string,T[]>()
 for(const row of rows){const k=key(row);if(!out.has(k))out.set(k,[]);out.get(k)!.push(row)}
 return out
}
export function summarize(rows:Row[],tx?:Expense[]){
 let net=0,cost=0,gross=0,disc=0,extra=0,returns=0,qty=0,n=0
 const receipts=new Set<string>()
 for(const x of rows){
  net+=x.net;cost+=x.cost;gross+=x.gross??0;disc+=x.disc??0;extra+=x.extra??0;returns+=x.returns??0;qty+=x.qty??0
  if(x.receipt)receipts.add(x.receipt)
  else n+=x.orders??0
 }
 const profit=net-cost,live=rows[0]?.disc!=null,hasQty=rows[0]?.qty!=null
 const orders=receipts.size||(rows[0]?.orders!=null?n:null)
 const by=(kind:string)=>tx?tx.reduce((s,x)=>s+(x.kind===kind?x.value:0),0):null
 const expense=by('Витрати')
 return {net,orders,avg:orders?net/orders:null,cost,fc:rates(cost,net),profit,margin:rates(profit,net),markup:rates(profit,cost),
 disc:live?disc:null,rate:live?rates(disc,net):null,gross:live?gross:null,share:live?rates(disc,gross):null,
 qty:hasQty?qty:null,items:orders&&hasQty?qty/orders:null,unit:qty?net/qty:null,extra:live?extra:null,returns:live?returns:null,
 perOrder:orders?profit/orders:null,expense,expenseRate:expense!=null?rates(expense,net):null,writeoff:by('Списання'),delivery:by('Логістика'),ledgerCost:by('Собівартість в обліку')}
}
export type Stats=ReturnType<typeof summarize>
export const initial={channel:'',category:'',search:'',hour:'',dow:'',dish:'',clean:false,merge:true}
export function filter(rows:Row[],f:typeof initial){
 const q=f.search.trim().toLocaleLowerCase('uk')
 return rows.filter(x=>(!f.channel||f.channel===x.channel)&&(!f.category||f.category===x.category)&&(!f.hour||+f.hour===x.hour)&&(!f.dow||+f.dow===weekday(x.date))&&(!f.dish||f.dish===dishKey(x,f.merge))&&(!f.clean||!isServiceProduct(x.dish||''))&&lookup(x,q,f.merge))
}
export const dishKey=(x:Row,merge:boolean)=>merge?family(x):article(x)
export const dimension=(x:Row,k:string,merge=true)=>k==='weekday'?days[weekday(x.date)]:k==='hour'?String(x.hour).padStart(2,'0')+':00':k==='dish'?dishKey(x,merge):x[k]||'Без групи'
export const within=(x:{date:string},r:Dates)=>x.date>=r.from&&x.date<=r.to







