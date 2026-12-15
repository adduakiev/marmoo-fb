import React,{useMemo,useState} from 'react'
import {days,monthEnd,shift,short,weekday,type Data} from './economics'
import {history,monthly,project} from './forecastPlan.ts'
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
function Report({data,h}:{data:Data;h:Base}){
 const tomorrow=shift(h.end,1)
 const [range,set]=useState({from:tomorrow,to:shift(h.end,7)})
 const [c,channel]=useState(''),[delta,scenario]=useState(0),[q,search]=useState('')
 const p=useMemo(()=>project(h,range,delta,c),[h,range,delta,c])
 const dishes=p?.dishes.filter(x=>[x.name,x.aliases,x.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const high=p?Math.max(1,...p.timeline.map(x=>x.sales)):1
 return <div className="fp">
 <div className="fpFields">
 <label>Початок прогнозу<input type="date" min={tomorrow} value={range.from} onChange={e=>set({...range,from:e.target.value})}/></label>
 <label>Кінець прогнозу<input type="date" min={range.from||tomorrow} value={range.to} onChange={e=>set({...range,to:e.target.value})}/></label>
 <label>Канал прогнозу<select value={c} onChange={e=>channel(e.target.value)}><option value="">Усі канали</option>{h.channels.map(x=><option key={x}>{x}</option>)}</select></label>
 </div>
 <div className="line"><div className="seg">{[[1,'Наступний день'],[7,'7 днів'],[28,'28 днів'],[0,'До кінця місяця']].map(([v,t])=><button key={v} onClick={()=>set({from:tomorrow,to:v?shift(h.end,+v):monthEnd(tomorrow)})}>{t}</button>)}</div>
 <div className="seg">{[-10,0,10].map(v=><button key={v} aria-pressed={delta===v} onClick={()=>scenario(v)}>{v===0?'Базовий':v<0?'Попит −10%':'Попит +10%'}</button>)}</div></div>
 <p>Середнє за чотири відповідні дні тижня від {date(h.period.from)} до {date(h.end)}. Сценарії змінюють попит за сталих цін. Святковий графік, події та погоду не враховано.</p>
 {h.error!=null&&<p>Сумарна абсолютна похибка денного виторгу закладу за останні 7 днів відносно факту — {progress(h.error)}. Для перевірки використано чотири тижні перед ними.</p>}
 {!h.ok&&<p className="fpNote">Немає повної звірки продажів з обліком. Перевірте джерела перед плануванням.</p>}
 {!p?<p role="alert">Оберіть від 1 до 92 днів після {date(h.end)}.</p>:<>
 <div className="fpCards">
 <div>Виторг<strong>{money(p.sales)}</strong>{c||'Усі канали'}</div>
 <div>Замовлення<strong>{n(p.count)}</strong>за {p.timeline.length} дн.</div>
 <div>Візити в зал<strong>{n(p.guests)}</strong>{c&&c!=='Зал'?'Інший канал':p.guests==null?'Бракує даних':'Оцінка SYRVE'}</div>
 <div>Списання<strong>{money(p.loss)}</strong>{c?'Лише для всього закладу':'За темпом 28 днів'}</div></div>
 <div className="fpPair"><section className="panel"><h2>За днями</h2>
 <div className="scroll"><table><thead><tr><th>Дата</th><th>Чеки</th>{p.guests!=null&&<th>Гості</th>}<th>Виторг</th></tr></thead><tbody>{p.timeline.map(x=><tr key={x.date}><td>{days[weekday(x.date)]} · {short(x.date)}</td><td>{n(x.count,1)}</td>{p.guests!=null&&<td>{n(x.guests,1)}</td>}<td>{money(x.sales)}<i className="fpBar" style={{width:Math.max(0,x.sales/high*100)+'%'}}/></td></tr>)}</tbody></table></div>
 <p>Виторг охоплює всі продажі після знижок. Для навантаження враховано оплачені чеки без харчування персоналу. З поля гостей віднято по одному гостю на виключений чек. Каса може залишати одного гостя за замовчуванням.</p></section>
 <section className="panel"><h2>Усі канали · порівняння</h2>
 <div className="scroll"><table><thead><tr><th>Канал</th><th>Чеки</th><th>Виторг</th></tr></thead><tbody>{p.channels.map(x=><tr key={x.label}><td><button onClick={()=>channel(x.label)}>{x.label}</button></td><td>{n(x.count,1)}</td><td>{money(x.sales)}</td></tr>)}</tbody></table></div>
 <details><summary>Навантаження за годинами · {c||'усі канали'}</summary>
 <div className="scroll"><table><thead><tr><th>Година</th><th>Чеки за період</th><th>Виторг</th></tr></thead><tbody>{p.hours.map(x=><tr key={x.label}><td>{x.label}</td><td>{n(x.count,1)}</td><td>{money(x.sales)}</td></tr>)}</tbody></table></div></details>
 <p>Натисніть на канал для деталізації. Для прогнозу зміни задайте однакову дату початку й кінця.</p></section></div>
 <Budget {...{data,h,delta}}/>
 <section className="panel"><div className="line"><h2>План страв · {c||'усі канали'}</h2>
 <input type="search" placeholder="Страва, група чи артикул" aria-label="Пошук у прогнозі" value={q} onChange={e=>search(e.target.value)}/></div>
 <p>Обсяг на весь вибраний період за додатними кількостями без повернень та службових позицій. Перевіряйте доступність страв із поодинокими продажами.</p>
 {dishes.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Кількість</th><th>Виторг</th><th>Днів продажів із 28</th><th>Група</th></tr></thead><tbody>
 {dishes.map(x=><tr key={x.id}><td>{x.name}</td><td>{n(x.qty,2)} {unit(x.unit)}</td><td>{money(x.sales)}</td><td>{x.days}</td><td>{x.category}</td></tr>)}</tbody></table></div>:<p>Позицій не знайдено.</p>}</section>
 <div id="fpStock">{c?<p className="fpNote">Для оцінки потреби в продуктах оберіть «Усі канали». Складські проведення не розділені за каналами.</p>:<Stock p={p}/>}</div>
 </>}</div>
}
export default function ForecastPlan({data}:{data:Data}){
 const h=useMemo(()=>history(data),[data])
 return h?<Report key={h.end} {...{data,h}}/>:<section className="panel">Для прогнозу потрібні 28 послідовних днів із чеками SYRVE.</section>
}
