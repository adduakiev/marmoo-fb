import React,{useEffect,useState} from 'react'
import {channel,group,short,summarize,within,type Data,type Dates} from './economics'
import {blocks} from './live'
import {n} from './DailyBrief'
type Line=[string,string,string,string,string,number,number,number]
type Event=[string,string,string,number,number]
type Source={lines:Line[];changes:Event[]|null}
const sum=(xs:Line[],k:5|6|7)=>xs.reduce((s,x)=>s+x[k],0)
export default function TeamPanel({data,range,last,refresh}:{data:Data;range:Dates;last:string;refresh:number}){
 const [state,save]=useState<Source|string>('Звіряємо дані столів із чеками…')
 useEffect(()=>{
  let done=false
  const run=async()=>{
   const lines:Line[]=[],changes:Event[]=[]
   let status=true
   for(const {from,to} of blocks(last,range)){
    if(done)return
    const r=await fetch('/api/team?from='+from+'&to='+to+(refresh?'&refresh=1':''),{cache:'no-store'})
    if(!r.ok)throw Error()
    const b:Source=await r.json()
    lines.push(...b.lines.filter(x=>x[0]>=range.from&&x[0]<=range.to))
    if(b.changes)changes.push(...b.changes.filter(x=>x[0]>=range.from&&x[0]<=range.to))
    else status=false
   }
   const key=(d:string,c:string)=>JSON.stringify([d,c])
   const byDay=group(lines,x=>key(x[0],channel(x[1],x[2])))
   const rows=group(data.rows.filter(r=>within(r,range)),r=>key(r.date,r.channel))
   if(rows.size!==byDay.size||!rows.size)throw Error()
   for(const [k,rs] of rows){
    const a=summarize(rs),xs=byDay.get(k)
    if(!xs||sum(xs,5)!==a.orders||Math.abs(sum(xs,6)-a.net)>.02)throw Error()
   }
   if(!done)save({lines,changes:status?changes:null})
  }
  run().catch(()=>{if(!done)save('Немає звірених даних по столах та видаленнях за цей період. Решта показників доступна нижче.')})
  return ()=>{done=true}
 },[range.from,range.to,data,last,refresh])
 if(typeof state==='string')return <p role="status" className="notice">{state}</p>
 const {lines,changes}=state,hall=lines.filter(x=>channel(x[1],x[2])==='Зал')
 const seats=hall.filter(x=>x[4]&&x[4]!=='0')
 const used=group(seats,x=>x[0]+'-'+x[4]).size
 const table=(xs:Line[],k:3|4)=><div className="scroll"><table><thead><tr><th>{k===3?'ID у звіті':'Стіл'}</th><th>Днів</th><th>Чеки</th><th>Виторг, ₴</th><th>Середній, ₴</th><th>Знижки, ₴</th></tr></thead><tbody>{Array.from(group(xs,x=>x[k]),([id,rows])=>({id,rows})).sort((a,b)=>sum(b.rows,6)-sum(a.rows,6)).map(({id,rows:r})=><tr key={id}><td>{id}</td><td>{new Set(r.map(x=>x[0])).size}</td><td>{sum(r,5)}</td><td>{n(sum(r,6))}</td><td>{n(sum(r,6)/sum(r,5))}</td><td>{n(sum(r,7))}</td></tr>)}</tbody></table></div>
 return <section className="panel brief brTeam"><h2>Зал · команда та столи</h2>
 <p>За столами звірено {sum(seats,5)} із {sum(hall,5)} чеків залу. Один активний стіл у середньому мав <b>{used?n(sum(seats,5)/used,2):'—'} чека за день використання</b>. Фактичну кількість посадок можна уточнити нижче.</p>
 <details><summary>Відповідальні за чеки · {group(hall,x=>x[3]).size}</summary>{table(hall,3)}<p>Показані умовні коди відповідальних за замовлення. У спільного облікового запису може бути кілька працівників. Для показників за годину потрібен табель.</p></details>
 <details><summary>Столи з продажами · {group(seats,x=>x[4]).size}</summary>{table(seats,4)}</details>
 <details><summary>Видалення за всіма каналами · {changes?new Set(changes.map(x=>x[0])).size+' дн.':'немає даних'}</summary><p>Суми позицій до знижок. Один чек може мати кілька статусів. Причини потребують перевірки. Повторно із продажів нічого не віднімаємо.</p>
 {changes?.length>0&&<div className="scroll"><table><thead><tr><th>Дата</th><th>Замовлення</th><th>Позиція</th><th>Чеки</th><th>Сума, ₴</th></tr></thead><tbody>{changes.slice().sort((a,b)=>b[4]-a[4]).map(([d,o,k,c,v],i)=><tr key={i}><td>{short(d)}</td><td>{o==='NOT_DELETED'?'Чинне':o==='DELETED'?'Видалено':o}</td><td>{{NOT_DELETED:'Чинна',DELETED_WITHOUT_WRITEOFF:'Без списання',DELETED_WITH_WRITEOFF:'Зі списанням'}[k]||k}</td><td>{c}</td><td>{n(v,2)}</td></tr>)}</tbody></table></div>}</details></section>
}
