import React,{useState,useMemo} from 'react'
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,CartesianGrid,Tooltip} from 'recharts'
import {format,group,within,rates,grainLabel,short,type Dates,type Invoice} from './economics'
import {invoiceTotal,compareInvoices} from './purchasing'
import './purchasing.css'
const money=(n:number|null)=>format(n,'net',true)
const num=(n:number)=>n.toLocaleString('uk-UA',{maximumFractionDigits:3})
const percent=(n:number|null)=>format(n,'fc')
const signed=(n:number|null)=>(n!=null&&n>0?'+':'')+money(n)
const unit=(s:string)=>({kg:'кг',pcs:'шт.',l:'л',serv:'порц.'})[s]||s
type Props={items:Invoice[];range:Dates;previous:Dates|null;grain:string}
export default function Purchases({items,range,previous,grain}:Props){
 const [cat,choose]=useState(''),[query,find]=useState(''),[key,pick]=useState(''),[sort,order]=useState('amount'),[mode,show]=useState('all'),[limit,more]=useState(20)
 const categories=useMemo(()=>[...new Set(items.map(r=>r.category))].sort(),[items])
 const scope=categories.includes(cat)?cat:''
 const [a,b,all]=useMemo(()=>{
  const filtered=items.filter(r=>!scope||r.category===scope)
  const a=filtered.filter(r=>within(r,range))
  const b=previous?filtered.filter(r=>within(r,previous)):[]
  return [a,b,compareInvoices(a,b)] as const
 },[items,scope,range.from,range.to,previous?.from,previous?.to])
 const current=invoiceTotal(a).amount,old=invoiceTotal(b).amount
 const comparable=all.filter(x=>x.impact!=null)
 const impact=comparable.reduce((n,x)=>n+x.impact,0)
 const exposure=comparable.reduce((n,x)=>n+x.a.amount,0)
 const score=(x:typeof all[number])=>sort==='amount'?x.a.amount:sort==='up'?x.impact??-Infinity:sort==='down'?-(x.impact??Infinity):x.delta??-Infinity
 const list=all.filter(x=>(mode==='all'||(mode==='up'&&x.impact>.005)||(mode==='down'&&x.impact<-.005)||(mode==='new'&&x.impact==null))&&(x.info.name+' '+x.info.code).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>score(b)-score(a))
 const item=list.find(x=>x.id===key)||list[0]
 const points=item?Array.from(group(item.lines,r=>grainLabel(r.date,grain)),([date,lines])=>({date,...invoiceTotal(lines)})).sort((a,b)=>a.date.localeCompare(b.date)):[]
 const reset=()=>{find('');show('all');more(20);pick('')}
 const exportData=()=>{
  const cell=(v:unknown)=>typeof v==='number'?v.toFixed(4).replace('.',','):'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
  const csv=[['Артикул','Товар','Група','Од.','Кількість','Сума','Ціна','Ціна бази','Зміна %','Вплив ₴'],...list.map(x=>[x.info.code,x.info.name,x.info.category,x.info.unit,x.a.qty,x.a.amount,x.a.price,x.b.price,x.delta,x.impact])].map(r=>r.map(cell).join(';')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));link.download='Marmoo-'+range.from+'-'+range.to+'-purchases.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
 }
 return <div className="buy">
 <section className="panel">
 <div className="line"><h2>Надходження за накладними</h2>
 <label className="ff">Група товарів<select value={scope} onChange={e=>{choose(e.target.value);reset()}}><option value="">Усі групи</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
 <div className="buy-grid">
 <div>Сума надходжень<strong>{money(current)}</strong><small>{previous?'База '+money(old):'Без порівняння'}</small></div>
 <div>Товари<strong>{all.length}</strong><small>{new Set(a.map(x=>x.date)).size} днів із надходженнями</small></div>
 <div>Вплив зміни цін<strong>{comparable.length?signed(impact):'—'}</strong><small>На поточний обсяг</small></div>
 <div>Зіставлено за сумою<strong>{comparable.length?percent(rates(exposure,current)):'—'}</strong><small>{comparable.length} із {all.length} товарів</small></div>
 </div>
 <p>За прибутковими накладними SYRVE. Переміщення, інвентаризації та внутрішнє виробництво виключено. Сума закупівель включає запаси й може містити непродовольчі товари. Вона не віднімається від виторгу повторно.</p>
 </section>
 <section className="panel"><div className="line"><h2>Що змінило вартість закупівель</h2><button disabled={!list.length} onClick={exportData}>CSV</button></div>
 <div className="buy-controls">
 <label className="ff">Товар або артикул<input type="search" value={query} onChange={e=>{find(e.target.value);more(20)}} placeholder="Пошук серед надходжень"/></label>
 <label className="ff">Ціна<select value={mode} onChange={e=>{show(e.target.value);more(20)}}><option value="all">Усі позиції</option><option value="up">Подорожчали</option><option value="down">Подешевшали</option><option value="new">Без порівняння</option></select></label>
 <label className="ff">Сортувати за<select value={sort} onChange={e=>{order(e.target.value);pick('')}}><option value="amount">Сумою закупівель</option><option value="up">Подорожчанням у ₴</option><option value="down">Економією у ₴</option><option value="delta">Зростанням у %</option></select></label>
 </div>
 {item?<><div className="buy-feature"><b>{item.info.name} · {item.info.code}</b>
 <div className="line"><span>Ціна за {unit(item.info.unit)} · {money(item.a.price)} {item.b.price!=null&&' / база '+money(item.b.price)}</span><span>Вплив на закупівлі · {signed(item.impact)}</span></div>
 <div style={{height:195}}><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{left:3,right:14,top:16,bottom:3}}>
 <CartesianGrid stroke="#e6e6e3" vertical={false}/><XAxis dataKey="date" fontSize={11} tickFormatter={d=>grain==='month'?d:short(d)} minTickGap={16}/><YAxis domain={['auto','auto']} width={66} fontSize={11} tickFormatter={num}/><Tooltip formatter={v=>[money(Number(v)),'Ціна за '+unit(item.info.unit)]}/><Line dataKey="price" stroke="#16766c" type="linear" strokeWidth={3} dot={{r:3}} animationDuration={340}/></LineChart></ResponsiveContainer></div>
 <small>Показано періоди з надходженнями. Виберіть товар у таблиці, щоб змінити графік.</small></div>
 <div className="scroll"><table><thead><tr>{['Товар','Од.','Кількість','Сума','Ціна','Ціна бази','Зміна','Вплив ціни'].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{list.slice(0,limit).map(x=><tr key={x.id} className={x===item?'buy-active':''}><th><button onClick={()=>pick(x.id)}>{x.info.name}</button><small>{x.info.code}</small></th>
 <td>{unit(x.info.unit)}</td><td>{num(x.a.qty)}</td><td>{money(x.a.amount)}</td><td>{money(x.a.price)}</td><td>{money(x.b.price)}</td><td>{percent(x.delta)}</td><td className={x.impact>.005?'minus':x.impact<-.005?'plus':''}>{signed(x.impact)}</td></tr>)}</tbody></table></div>
 {list.length>limit&&<button className="more" onClick={()=>more(limit+40)}>Показати ще · {list.length-limit}</button>}</>:<p>Немає надходжень за цими умовами. <button onClick={reset}>Очистити пошук</button></p>}
 <p>Середня ціна дорівнює сумі надходжень, поділеній на кількість. Вплив ціни = різниця цін × поточна кількість. Додатне значення показує додаткові витрати, від’ємне — економію. Порівнюємо той самий артикул та одиницю виміру. Без накладної в базовому періоді вплив не обчислюємо.</p>
 </section></div>
}

