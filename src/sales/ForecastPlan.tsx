import React,{useMemo,useState} from 'react'
import {days,monthEnd,monthStart,prevMonth,shift,short,weekday,span,type Data} from './economics'
import {history,monthly,project,selectedPeriod} from './forecastPlan.ts'
import './forecastPlan.css'

const n=(x:number,d=0)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('uk-UA',{maximumFractionDigits:d})
const money=(x:number)=>x==null?'—':n(x)+' ₴'
const unit=(s:string)=>({serv:'порц.',pcs:'шт.',kg:'кг',l:'л'}[s]||s)
const date=(d:string)=>short(d)+'.'+d.slice(0,4)
type Base=ReturnType<typeof history>
type Plan=ReturnType<typeof project>
const progress=(x:number)=>x==null?'—':n(x,1)+'%'
function Budget({data,h,delta}:{data:Data;h:Base;delta:number}){
 const m=useMemo(()=>monthly(data,h,delta),[data,h,delta])
 const [input,set]=useState('')
 const plan=+input>0&&Number.isFinite(+input)?+input:null
 if(!m)return <section className="panel">Немає повної історії від початку місяця для звірки бюджету.</section>
 const p=m.pnl
 return <section className="panel">
 <div className="line"><h2>План і результат · {m.end.slice(0,7)}</h2>
 <label>План виторгу на місяць, ₴ <input type="number" min="0" placeholder="Введіть суму" value={input} onChange={e=>set(e.target.value)}/></label></div>
 <p>Увесь заклад за обліковий місяць. Обраний сценарій діє тільки на решту місяця. Введений план діє до закриття звіту.</p>
 <div className="fpPair"><div>
 <div className="fpLine">Факт до {short(m.end)} включно <b>{money(m.actual)}</b></div>
 <div className="fpLine">Прогноз на решту місяця <b>{money(m.future)}</b></div>
 <div className="fpLine">Очікуваний виторг до {short(m.total)} <b>{money(m.sales)}</b></div>
 {plan&&<>
 <div className="fpLine">Виконано / прогноз <b>{progress(100*m.actual/plan)} / {progress(100*m.sales/plan)}</b></div>
 <div className="fpLine">Прогноз мінус план <b className={m.sales<plan?'minus':'plus'}>{money(m.sales-plan)}</b></div>
 {m.days>0&&<div className="fpLine">Потрібно на день <b>{money(Math.max(0,plan-m.actual)/m.days)}</b></div>}
 </>}</div>
 {p?<div>
 <div className="fpLine">Дохід за обліком + прогноз <b>{money(p.income)}</b></div>
 <div className="fpLine">Прямі витрати <b>{money(p.cogs)}</b></div>
 <div className="fpLine">Операційні витрати <b>{money(p.opex)}</b></div>
 <div className="fpLine">Операційний результат <b className={p.operating<0?'minus':'plus'}>{money(p.operating)}</b></div>
 <div className="fpLine">Списання · факт / прогноз місяця <b>{money(p.loss)} / {money(p.projectedLoss)}</b></div>
 </div>:<p>Для оцінки операційного результату потрібні звірені проводки за поточний період та попередній місяць з усіма основними статтями.</p>}</div>
 {p&&<details><summary>Як побудовано прогноз P&L</summary>
 <p>До проведеного доходу додано майбутній виторг. Витрати на продані страви за майбутні дні взято з історії відповідних днів тижня. Для решти прямих витрат без майбутніх інвентаризацій і накладних застосовано частку від виторгу за {p.base.slice(0,7)}. Це останній місяць із наявними регулярними статтями в межах двох попередніх місяців.</p>
 <p>Комісії, банк, маркетинг франшизи й роялті масштабовано за виторгом, решту операційних витрат залишено на рівні базового місяця. Кожна з цих оцінок щонайменше дорівнює вже проведеній сумі. Результат до податку на прибуток та акцизу. Пізні проводки можуть змінити оцінку.</p></details>}
 </section>
}
function Stock({p}:{p:Plan}){
 const [key,select]=useState(''),[stock,enter]=useState('')
 const item=p.materials.find(x=>x.id===key)||p.materials[0]
 if(!item)return <section className="panel"><h2>Потреба в продуктах</h2><p>Потрібні проведення за складом страв, звірені з кількістю та собівартістю продажів за всі 28 днів.</p></section>
 const entered=stock!==''&&+stock>=0&&Number.isFinite(+stock)
 return <section className="panel"><h2>Продукти й ризик списання</h2>
 <p>Використання за складськими проведеннями з урахуванням днів тижня. Вартість за історичною собівартістю. Оберіть позицію та введіть доступний залишок у тій самій одиниці.</p>
 <div className="fpFields"><label>Позиція<select value={item.id} onChange={e=>{select(e.target.value);enter('')}}>{p.materials.map(x=><option value={x.id} key={x.id}>{x.name} · {unit(x.unit)} · {x.code}</option>)}</select></label>
 <label>Залишок, {unit(item.unit)}<input type="number" step="any" min="0" value={stock} onChange={e=>enter(e.target.value)} placeholder="Введіть кількість"/></label></div>
 <div className="fpNote">Потреба <b>{n(item.qty,3)} {unit(item.unit)}</b>{entered&&<> · дозамовити <b>{n(Math.max(0,item.qty-Number(stock)),3)} {unit(item.unit)}</b> · можливий надлишок <b>{n(Math.max(0,Number(stock)-item.qty),3)} {unit(item.unit)}</b></>}</div>
 <p>Для перевірки ризику виберіть період від наступного дня до закінчення придатності. Надлишок може залишитись невикористаним. Партії, строки, відкриті замовлення та страховий запас автоматично не враховано.</p>
 <div className="scroll"><table><thead><tr><th>Сировина чи матеріал</th><th>Потреба</th><th>Вартість</th><th>Артикул</th></tr></thead><tbody>
 {p.materials.map(x=><tr key={x.id}><td><button onClick={()=>{select(x.id);enter('');document.getElementById('fpStock')?.scrollIntoView()}}>{x.name}</button></td><td>{n(x.qty,3)} {unit(x.unit)}</td><td>{money(x.amount)}</td><td>{x.code}</td></tr>)}</tbody></table></div></section>
}
const period=(r:{from:string;to:string})=>r.from===r.to?date(r.from):short(r.from)+' – '+date(r.to)
const signed=(v:number)=>(v>0?'+':'')+money(v)
type Mix=ReturnType<typeof selectedPeriod>
function Summary({p,c}:{p:Mix;c:string}){
 const a=p.actual,b=p.future,ref=p.baseline
 const high=Math.max(1,...p.timeline.map(x=>x.sales),...(ref?.perDay||[]))
 const stats=(x:Plan)=>'Чеки · '+n(x.count)+(x.guests!=null?' / Візити в зал · '+n(x.guests):'')
 return <>
 <section className="fpCompare" aria-label="Виторг за вибраний період">
 <div className="fpTotal"><b>{a&&b?'Разом за період':a?'Фактичний виторг':'Прогноз виторгу'}</b>
 <strong>{money(p.sales)}</strong><span>{c||'Усі канали'} · {p.timeline.length} дн.</span></div>
 {a&&<div className="fpActual"><b>Факт · {period(p.closed)}</b><strong>{money(a.sales)}</strong><span>{stats(a)}</span></div>}
 {b&&<div className="fpFuture"><b>Прогноз · {period(p.next)}</b><strong>{money(b.sales)}</strong><span>{stats(b)}</span></div>}
 </section>
 <section className="panel fpVisual">
 <div className="line"><h2>Виторг за днями</h2><div className="fpLegend">{a&&<span>Факт</span>}{b&&<span className="fpEst">Прогноз</span>}{ref&&<span className="fpRef">Оцінка на початок періоду</span>}</div></div>
 <div className="fpChart" role="img" aria-label="Виторг за днями. Точні суми наведено в таблиці нижче.">{p.timeline.map((x,i)=>{
  const v=ref?.perDay[i]
  return <div key={x.date} className={x.actual?'':'fpEst'} title={date(x.date)+' · '+(x.actual?'Факт ':'Прогноз ')+money(x.sales)+(v!=null?' · Оцінка '+money(v):'')}>
  <i style={{height:Math.max(0,100*x.sales/high)+'%'}}/>{v!=null&&<u style={{bottom:Math.max(0,100*v/high)+'%'}}/>}
  {(i===0||i===p.timeline.length-1||(i%Math.ceil(p.timeline.length/5)===0&&i<p.timeline.length-Math.ceil(p.timeline.length/7)))&&<small>{short(x.date)}</small>}
  </div>
 })}</div>
 {ref&&<div className="fpAccuracy"><b>За {period(p.closed)}</b> · оцінка {money(ref.sales)} · факт {money(a.sales)} · <b className={a.sales<ref.sales?'minus':'plus'}>{signed(a.sales-ref.sales)}{ref.sales>0?' ('+progress(100*(a.sales/ref.sales-1))+')':''}</b>
 <p>Оцінку відтворено за чотирма тижнями до початку періоду ({period(ref.period)}). Для порівняння використано історичні продажі.</p></div>}
 {a&&!ref&&<p>Для відтворення оцінки бракує 28 звірених днів перед початком періоду.</p>}
 </section>
 <div className="fpCards">
 <div>Виторг на платний чек<strong>{money(p.avg)}</strong>За вибраний період</div>
 <div>Платні чеки<strong>{n(p.count)}</strong>{a&&b?n(a.count)+' факт + '+n(b.count)+' прогноз':a?'Факт':'Прогноз'}</div>
 <div>Візити в зал<strong>{n(p.guests)}</strong>{c&&c!=='Зал'?'Інший канал':p.guests==null?'Бракує даних':'За полем гостей SYRVE'}</div>
 <div>Списання<strong>{money(p.loss)}</strong>{c?'Лише для всього закладу':a&&b?money(a.loss)+' факт + '+money(b.loss)+' прогноз':a?'За проведеннями':'За темпом 28 днів'}</div></div>
 </>
}
function Report({data,h}:{data:Data;h:Base}){
 const tomorrow=shift(h.end,1)
 const current={from:monthStart(tomorrow),to:monthEnd(tomorrow)}
 const earliest=useMemo(()=>data.rows.reduce((m,x)=>x.date<m?x.date:m,h.end),[data,h])
 const [range,set]=useState(current)
 const [c,channel]=useState(''),[delta,scenario]=useState(0),[q,search]=useState('')
 const p=useMemo(()=>selectedPeriod(data,h,range,delta,c),[data,h,range,delta,c])
 const dishes=p?.dishes.filter(x=>[x.name,x.aliases,x.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const presets=[{name:'Цей місяць',...current},{name:'Минулий місяць',from:prevMonth(tomorrow),to:shift(current.from,-1)},
  {name:'Наступний день',from:tomorrow,to:tomorrow},{name:'7 днів',from:tomorrow,to:shift(h.end,7)},{name:'28 днів',from:tomorrow,to:shift(h.end,28)},{name:'До кінця місяця',from:tomorrow,to:current.to}]
 const past=range.to&&range.to<=h.end
 const fullMonth=!c&&range.from===monthStart(h.end)&&range.to===monthEnd(h.end)
 return <div className="fp">
 <div className="fpFields">
 <label>Початок періоду<input type="date" min={earliest} value={range.from} onChange={e=>set({...range,from:e.target.value})}/></label>
 <label>Кінець періоду<input type="date" min={range.from||earliest} value={range.to} onChange={e=>set({...range,to:e.target.value})}/></label>
 <label>Канал<select aria-label="Канал прогнозу" value={c} onChange={e=>channel(e.target.value)}><option value="">Усі канали</option>{h.channels.map(x=><option key={x}>{x}</option>)}</select></label>
 </div>
 <div className="line"><div className="seg">{presets.map(({name,from,to})=><button key={name} aria-pressed={from===range.from&&to===range.to} onClick={()=>set({from,to})}>{name}</button>)}</div>
 {!past&&<div className="seg">{[-10,0,10].map(v=><button key={v} aria-pressed={delta===v} onClick={()=>scenario(v)}>{v===0?'Базовий':v<0?'Попит −10%':'Попит +10%'}</button>)}</div>}</div>
 {!p?<p role="alert">{!range.from||!range.to||range.from>range.to||span(range.from,range.to)>92||range.from<earliest?'Виберіть від 1 до 92 днів, починаючи з '+date(earliest)+'.':'Бракує звірених чеків за закриті дні. Оновіть звіт або змініть період.'}</p>:<>
 <Summary p={p} c={c}/>
 {p.future&&<details className="fpHelp"><summary>Як розраховано прогноз{h.error!=null?' · похибка за 7 днів '+progress(h.error):''}</summary>
 <p>Середні значення за чотири відповідні дні тижня від {date(h.period.from)} до {date(h.end)}. Сценарій змінює лише прогноз попиту за сталих цін. Святковий графік, події та погоду не враховано.</p>
 {h.error!=null&&<p>Сумарна абсолютна похибка денного виторгу закладу за останні 7 днів відносно факту — {progress(h.error)}. Для перевірки використано чотири тижні перед ними.</p>}</details>}
 {!h.ok&&p.future&&<p className="fpNote">Немає повної звірки продажів з обліком. Перевірте джерела перед плануванням.</p>}
 <div className="fpPair"><section className="panel"><h2>За днями</h2>
 <div className="scroll"><table><thead><tr><th>Дата</th><th>Чеки</th>{p.guests!=null&&<th>Гості</th>}<th>Виторг</th>{p.baseline&&<th>Оцінка на старті</th>}</tr></thead><tbody>{p.timeline.map((x,i)=><tr key={x.date}><td>{days[weekday(x.date)]} · {short(x.date)}<small className={x.actual?'fpDone':'fpNext'}>{x.actual?'Факт':'Прогноз'}</small></td><td>{n(x.count,1)}</td>{p.guests!=null&&<td>{n(x.guests,1)}</td>}<td>{money(x.sales)}</td>{p.baseline&&<td>{money(p.baseline.perDay[i])}</td>}</tr>)}</tbody></table></div>
 <p>Виторг охоплює продажі після знижок. Для навантаження враховано платні чеки без окремого харчування персоналу. З поля гостей віднято по одному гостю на виключений чек. Каса може залишати одного гостя за замовчуванням.</p></section>
 <section className="panel"><h2>Усі канали · порівняння</h2>
 <div className="scroll"><table><thead><tr><th>Канал</th><th>Чеки</th>{p.actual&&p.future&&<><th>Факт</th><th>Прогноз</th></>}<th>Виторг</th></tr></thead><tbody>{p.channels.map(x=><tr key={x.label}><td><button onClick={()=>channel(x.label)}>{x.label}</button></td><td>{n(x.count,1)}</td>{p.actual&&p.future&&<><td>{money(x.actual)}</td><td>{money(x.future)}</td></>}<td>{money(x.sales)}</td></tr>)}</tbody></table></div>
 <details><summary>Навантаження за годинами · {c||'усі канали'}</summary>
 <div className="scroll"><table><thead><tr><th>Година</th><th>Чеки за період</th><th>Виторг</th></tr></thead><tbody>{p.hours.map(x=><tr key={x.label}><td>{x.label}</td><td>{n(x.count,1)}</td><td>{money(x.sales)}</td></tr>)}</tbody></table></div></details>
 <p>Натисніть на канал для деталізації. Для прогнозу зміни задайте однакову дату початку й кінця.</p></section></div>
 {fullMonth?<Budget {...{data,h,delta}}/>:<details className="fpHelp"><summary>Окремо · бюджет усього закладу за {h.end.slice(0,7)}</summary><Budget {...{data,h,delta}}/></details>}
 <section className="panel"><div className="line"><h2>Страви · {c||'усі канали'}</h2>
 <input type="search" placeholder="Страва, група чи артикул" aria-label="Пошук у прогнозі" value={q} onChange={e=>search(e.target.value)}/></div>
 <p>Додатні кількості без повернень і службових позицій. Виторг за весь обраний період.</p>
 {dishes.length?<div className="scroll"><table><thead><tr><th>Страва</th>{p.actual&&<th>Факт</th>}{p.future&&<th>Прогноз</th>}<th>Кількість</th><th>Виторг</th><th>Група</th></tr></thead><tbody>
 {dishes.map(x=><tr key={x.id}><td>{x.name}</td>{p.actual&&<td>{n(x.actual,2)}</td>}{p.future&&<td>{n(x.future,2)}</td>}<td>{n(x.qty,2)} {unit(x.unit)}</td><td>{money(x.sales)}</td><td>{x.category}</td></tr>)}</tbody></table></div>:<p>Позицій не знайдено.</p>}</section>
 {p.future&&<div id="fpStock">{c?<p className="fpNote">Для оцінки потреби в продуктах оберіть «Усі канали». Складські проведення не розділені за каналами.</p>:<><p>Для закупівель враховано лише прогноз за {period(p.next)}.</p><Stock p={p.future}/></>}</div>}
 </>}</div>
}
export default function ForecastPlan({data}:{data:Data}){
 const h=useMemo(()=>history(data),[data])
 return h?<Report key={h.end} {...{data,h}}/>:<section className="panel">Для прогнозу потрібні 28 послідовних днів із чеками SYRVE.</section>
}

