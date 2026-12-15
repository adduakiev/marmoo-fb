import React,{useMemo,useState} from 'react'
import {format,group,rates,type Invoice,type Row} from './economics'
import {invoiceTotal} from './purchasing'
import type {IngredientUse} from './ingredients'
import './ingredientImpact.css'

type Props={rows:Row[];parts:IngredientUse[];invoices:Invoice[];priorInvoices:Invoice[]}
const money=(n:number|null)=>format(n!=null&&Math.abs(n)<.005?0:n,'net',true)
const delta=(n:number|null)=>(n!=null&&n>=.005?'+':'')+money(n)
const unit=(s:string)=>({kg:'кг',pcs:'шт.',l:'л',serv:'порц.'})[s]||s
const volume=(n:number,u:string)=>n.toLocaleString('uk-UA',{maximumFractionDigits:5})+' '+unit(u)
const itemKey=(x:IngredientUse|Invoice)=>JSON.stringify([x.code,x.unit,x.code?'':x.name])
const sum=(lines:IngredientUse[])=>lines.reduce((s,v)=>({qty:s.qty+v.qty,cost:s.cost+v.cost}),{qty:0,cost:0})
const canMatch=(x:Invoice)=>!!x.code?.trim()&&!!x.unit?.trim()

export function ingredientDrivers(parts:IngredientUse[],invoices:Invoice[],priorInvoices:Invoice[]){
 const now=group<Invoice>(invoices.filter(canMatch),itemKey),prior=group<Invoice>(priorInvoices.filter(canMatch),itemKey)
 return Array.from(group<IngredientUse>(parts,itemKey),([id,lines])=>{
  const {qty,cost}=sum(lines),{name,code,unit}=lines[0]
  const current=invoiceTotal(now.get(id)||[]).price,previous=invoiceTotal(prior.get(id)||[]).price
  const effect=current!=null&&previous!=null&&qty>0?(current-previous)*qty:null
  return {id,lines,name,code,unit,qty,cost,current,previous,effect}
 })
}

// A family includes all its sold variants. Apply the delta only on the records using this ingredient.
function consumers(rows:Row[],lines:IngredientUse[]){
 const bySku=new Map<string,Set<string>>(),sales=new Map<string,{name:string;profit:number}>()
 for(const x of rows){
  if(!x.code)continue
  const name=x.family||x.dish||x.code
  const id=JSON.stringify([name,x.category,x.unit])
  const sku=JSON.stringify([x.code,x.unit])
  if(!bySku.has(sku))bySku.set(sku,new Set())
  bySku.get(sku)!.add(id)
  if(!sales.has(id))sales.set(id,{name,profit:0})
  sales.get(id)!.profit+=x.net-x.cost
 }
 const mapped=group(lines,x=>{
  const ids=bySku.get(JSON.stringify([x.sku,x.dishUnit]))
  return ids?.size===1?Array.from(ids)[0]:'sku-'+JSON.stringify([x.sku,x.dishUnit])
 })
 return Array.from(mapped,([id,list])=>{
  const sale=sales.get(id),codes=[...new Set(list.map(v=>v.sku))].join(' · ')
  return {id,codes,name:sale?.name||'Без однозначного збігу',profit:sale?.profit??null,...sum(list)}
 }).sort((a,b)=>b.cost-a.cost)
}

export default function IngredientImpact({rows,parts,invoices,priorInvoices}:Props){
 const [query,find]=useState(''),[key,pick]=useState(''),[sort,order]=useState('cost')
 const [limit,expand]=useState(7),[change,setChange]=useState('10')
 const all=useMemo(()=>ingredientDrivers(parts,invoices,priorInvoices),[parts,invoices,priorInvoices])
 const list=useMemo(()=>{
  const q=query.toLocaleLowerCase('uk').trim()
  return all.filter(x=>(x.name+' '+x.code).toLocaleLowerCase('uk').includes(q))
   .sort((a,b)=>sort==='cost'?b.cost-a.cost:Math.abs(b.effect??0)-Math.abs(a.effect??0)||Number(b.effect!=null)-Number(a.effect!=null)||b.cost-a.cost)
 },[all,query,sort])
 const chosen=list.find(x=>x.id===key)||list[0]
 const dishes=useMemo(()=>chosen?consumers(rows,chosen.lines):[],[rows,chosen])
 const rate=Math.min(500,Math.max(-100,Number(change)||0))
 const total=all.reduce((s,x)=>s+x.cost,0)
 const comparable=all.filter(x=>x.effect!=null)
 const shown=list.slice(0,limit)
 const select=(id:string)=>{pick(id);expand(7)}
 return <div className="ii">
  <section className="panel">
   <div className="line"><h2>Що найбільше впливає на собівартість</h2><small>Зіставлено ціни для {comparable.length} із {all.length} позицій</small></div>
   <div className="ii-tools">
    <label className="ff">Пошук<input type="search" placeholder="Інгредієнт або код" value={query} onChange={e=>{find(e.target.value);select('')}}/></label>
    <label className="ff">Інгредієнт<select value={chosen?.id||''} onChange={e=>select(e.target.value)}>{list.map(x=><option key={x.id} value={x.id}>{x.name} · {x.code} · {unit(x.unit)}</option>)}</select></label>
    <label className="ff">Порядок<select value={sort} onChange={e=>{order(e.target.value);select('')}}><option value="cost">Вартість списань</option><option value="effect">Вплив зміни ціни, за модулем</option></select></label>
   </div>
   {chosen?<><div className="scroll"><table><thead><tr>{['Позиція','Списано','Вартість','Ціна в базі','Ціна зараз','Вплив ціни'].map(k=><th key={k}>{k}</th>)}</tr></thead>
    <tbody>{(shown.includes(chosen)?shown:[chosen,...shown]).map(x=><tr key={x.id} className={x===chosen?'ii-checked':''}>
     <th><button aria-pressed={x===chosen} onClick={()=>pick(x.id)}>{x.name}</button><small>{x.code} · за {unit(x.unit)}</small></th>
     <td>{volume(x.qty,x.unit)}</td><td>{money(x.cost)}</td><td>{money(x.previous)}</td><td>{money(x.current)}</td>
     <td className={x.effect>.005?'minus':x.effect<-.005?'plus':''}>{delta(x.effect)}</td>
    </tr>)}</tbody></table></div>
    {list.length>7&&<button className="more" onClick={()=>expand(limit>=list.length?7:limit+25)}>{limit>=list.length?'Згорнути':'Показати ще'}</button>}
    <p>Виберіть позицію, щоб побачити страви нижче. Вплив ціни — різниця середньозважених цін за накладними × кількість списаного інгредієнта. Плюс означає додаткові витрати. Це оцінка за поточного обсягу. Прочерк означає, що немає даних для зіставлення за артикулом і одиницею виміру.</p>
   </>:<p>Позицій за вибраними умовами немає. {query&&<button onClick={()=>find('')}>Очистити пошук</button>}</p>}
  </section>
  {chosen&&<section className="panel">
   <div className="line"><h2>{chosen.name}</h2><small>{chosen.code} · {volume(chosen.qty,chosen.unit)}</small></div>
   <div className="ii-stats">
    <div>У собівартості продажів<b>{money(chosen.cost)}</b><small>{format(rates(chosen.cost,total),'fc')} усіх списань за продажами</small></div>
    <div>Списано за одиницю<b>{money(chosen.qty>0?chosen.cost/chosen.qty:null)}</b><small>Середня вартість за {unit(chosen.unit)}</small></div>
    <div>Ціна за сценарієм<b>{money(chosen.qty>0?chosen.cost/chosen.qty*(1+rate/100):null)}</b><small>Зміна на {rate}%</small></div>
    <div>Зміна валового прибутку<b>{delta(-chosen.cost*rate/100)}</b><small>Усі страви разом</small></div>
   </div>
   <div className="ii-controls">
    <label className="ff">Зміна облікової ціни, %<input type="number" min={-100} max={500} step="any" value={change} onFocus={e=>e.target.select()} onChange={e=>setChange(e.target.value)} onBlur={()=>setChange(String(rate))}/></label>
    <div className="seg">{[-10,0,10,20].map(v=><button key={v} aria-pressed={v===rate} onClick={()=>setChange(String(v))}>{v>0?'+':''}{v}%</button>)}</div>
   </div>
   <p>Сценарій змінює вартість фактичних списань на заданий відсоток за незмінних продажів, цін меню й рецептури. До валового прибутку (ВП) застосовано лише різницю. Вплив цін за накладними з верхньої таблиці сюди не додається.</p>
   <h2>Де використано інгредієнт</h2>
   <div className="scroll"><table><thead><tr>{['Страва','Кількість інгредієнта','Вартість','Частка вартості','ВП страви','Зміна ВП','ВП за сценарієм'].map(k=><th key={k}>{k}</th>)}</tr></thead>
   <tbody>{dishes.map(x=>{
    const diff=-x.cost*rate/100,share=rates(x.cost,chosen.cost)
    return <tr key={x.id}><th>{x.name}<small>{x.codes}</small></th>
     <td>{volume(x.qty,chosen.unit)}</td><td>{money(x.cost)}</td>
     <td>{format(share,'fc')}<i><b style={{width:Math.min(100,Math.max(0,share||0))+'%'}}/></i></td>
     <td>{money(x.profit)}</td><td className={diff<-.005?'minus':diff>.005?'plus':''}>{delta(diff)}</td><td>{money(x.profit==null?null:x.profit+diff)}</td></tr>
   })}</tbody></table></div>
   <p>Частка показує розподіл вартості цього інгредієнта між стравами. ВП охоплює всі об’єднані артикули страви до комісій. Під назвою перелічено лише коди зі списаннями вибраного інгредієнта.</p>
  </section>}
 </div>
}
