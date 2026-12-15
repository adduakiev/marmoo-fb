import React,{useEffect,useState} from 'react'
import {format,rates,monthEnd,type Row,type Expense} from './economics'
type Report={month:string;gross:number;incidents:number;basis:number;total:number;agency:number;delay:number;ads:number;prime:number;orders:number;vat:number;promo:number;payment:number}
export default function Settlement({tx,from,to}:{rows:Row[];tx:Expense[];from:string;to:string}){
 const [reports,set]=useState<Report[]>([])
 const [failed,fail]=useState(false)
 useEffect(()=>{let stop=false
  fetch('/api/settlement',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(r=>{if(!stop)set(r.reports||[])}).catch(()=>{if(!stop)fail(true)})
  return ()=>{stop=true}
 },[])
 if(failed)return <p>Звірку з фінансовим кабінетом Glovo не завантажено. Дані SYRVE показано окремо.</p>
 const money=(n:number)=>format(n,'net',true)
 return <>{reports.map(x=>{
  const posts=tx.filter(r=>r.date.startsWith(x.month)&&r.glovo)
  if(!posts.length||from>x.month+'-01'||to<monthEnd(x.month+'-01'))return null
  const sum=posts.reduce((n,r)=>n+r.glovo,0)
  const lines=[['Вартість замовлень',x.gross],['Інциденти',x.incidents],['База винагороди',x.basis],['Агентська винагорода',x.agency],['Реклама',x.ads],['Prime',x.prime],['За замовлення',x.orders],['Затримки',x.delay],['ПДВ',x.vat],['Винагорода з ПДВ',x.total],['Проводки SYRVE',sum],['Різниця між обліком та звітом',sum-x.total]] as const
  return <section className="panel settle" key={x.month}><h2>Glovo · фінансовий кабінет за {x.month}</h2>
  <p>Винагорода з ПДВ становить {format(rates(x.total,x.basis),'fc')} бази. У SYRVE різниця становить {money(sum-x.total)}. Обидві суми відображено для порівняння, без додаткового списання.</p>
  {lines.map(([k,v])=><div className="line" key={k}><span>{k}</span><b>{money(v)}</b></div>)}
  <p>Окремо у звіті Glovo зазначено промознижки {money(x.promo)} та суму до виплати {money(x.payment)}. Промознижки повторно не віднімаємо. Джерело — знімок вкладки Marmoo у «Матриці закладів». Для інших місяців ці ставки не застосовуємо.</p></section>
 })}</>
}

