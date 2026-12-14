import React,{useMemo,useState} from 'react'
import {BarChart,Bar,XAxis,YAxis,CartesianGrid,ResponsiveContainer,Tooltip} from 'recharts'
import {ChevronRight,Download} from 'lucide-react'
import {span,short,summarize,type Row,type Dates} from './economics'
import {statement,titles,gaps,type Block} from './pnl'
import {dayparts,opportunities,consistent,movements,spending,ranking,trend,aggregate,type Pair} from './reserves'
import './reserves.css'

type Props={rows:Row[];base:Row[];range:Dates;previous:Dates|null;block:Block;grain:string;setGrain:(s:string)=>void}
const num=(n:number,d=2)=>n==null?'—':n.toLocaleString('uk-UA',{maximumFractionDigits:d,minimumFractionDigits:d})
const money=(n:number,d=2)=>n==null?'—':num(n,d)+'\u00a0₴'
const delta=(n:number)=>n==null?'—':(n>0?'+':'')+money(n,0)
const dims={dish:'Страви',channel:'Канали',category:'Групи'}
function download(pairs:Pair[],r:Dates,p:Dates){
 const quote=(s:string)=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const header=['Від','До','База від','База до','Страва','Група','Канал','Артикул','Од.','Чеки','Чеки бази','Обсяг','Собівартість од.','Собівартість од. бази','Знижка %','Знижка бази %','Резерв собівартості','Резерв знижок','Разом, грн']
 const body=pairs.map(x=>[r.from,r.to,p.from,p.to,...[x.dish,x.category,x.channel,x.code,x.unit].map(quote),...[x.a.orders,x.b.orders,x.a.qty,x.current,x.before,x.a.share,x.b.share,x.cost,x.discount,x.potential].map(n=>n.toFixed(4).replace('.',','))])
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+[header,...body].map(l=>l.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='Marmoo-reserves-'+r.from+'-'+r.to+'.csv'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
function Channels({rows,base,range,previous}:Props){
 const list=movements(rows,base),a=summarize(rows),b=summarize(base)
 const days=span(range.from,range.to),prior=previous?span(previous.from,previous.to):0
 const x=list[0]
 const slots=previous&&x?.volume!=null&&x.delta<0?dayparts(rows.filter(y=>y.channel===x.name),base.filter(y=>y.channel===x.name),range,previous):[]
 return <section className="panel"><div className="line"><h2>Що змінило валовий прибуток за чеками</h2>
 <strong>{previous?delta(a.profit-b.profit):money(a.profit)}</strong></div>
 {previous&&x?.delta<0&&<div className="rvsignal"><b>{x.name} · {delta(x.delta)}</b>
 {x.volume!=null?<p>Чеків на день було {num(x.b.orders/prior,1)}, стало {num(x.a.orders/days,1)}. Зміна кількості чеків дала {delta(x.volume)}, зміна прибутку на чек — {delta(x.per)}.</p>:<p>В одному з періодів немає продажів каналу. Перевірте доступність і розмітку замовлень.</p>}</div>}
 {slots.length>0&&<div className="rvtime"><b>{x.name} · коли змінилася кількість чеків</b>
 <div>{slots.map(s=><div key={s.label}><span>{s.label}</span><strong className={s.delta<0?'minus':'plus'}>{s.delta>0?'+':''}{num(s.delta,1)}</strong><small>{s.count} проти {num(s.expected,1)}</small></div>)}</div>
 <p>Порівняння за часом відкриття чека. Для кожного дня тижня взято середнє базового періоду й помножено на кількість таких днів у вибраному періоді. Графік роботи та свята можуть впливати на результат.</p></div>}
 <div className="scroll"><table><thead><tr><th>Канал</th><th>Чеки</th><th>Чеків / день</th><th>Валовий / чек, ₴</th><th>Валовий, ₴</th>{previous&&<><th>Δ чеків</th><th>Вплив кількості, ₴</th><th>Вплив прибутку / чек, ₴</th><th>Зміна, ₴</th></>}</tr></thead>
 <tbody>{list.map(z=><tr key={z.name}><td>{z.name}</td><td>{z.a.orders||0}</td><td>{num((z.a.orders||0)/days,1)}</td><td>{num(z.a.perOrder)}</td><td>{num(z.a.profit,0)}</td>{previous&&<><td>{(z.a.orders||0)-(z.b.orders||0)}</td><td>{num(z.volume,0)}</td><td>{num(z.per,0)}</td><td className={z.delta<0?'minus':'plus'}>{num(z.delta,0)}</td></>}</tr>)}</tbody></table></div>
 <p>Виторг після знижок мінус собівартість продажів, до комісій і загальних витрат. {previous&&<>Порівнюємо {days} дн. з {prior} дн. Вплив кількості рахуємо за прибутком на чек у базі, решту зміни пояснює прибуток на чек. Ці суми не входять до резерву.</>}</p>
 </section>
}
function Detail({x}:{x:Pair}){
 return <div className="rvdetail"><b>{x.dish} · {x.code}</b><p>{x.channel} · {x.a.orders} чеків проти {x.b.orders} · обсяг {num(x.a.qty)} {x.unit}</p>
 <p>Собівартість одиниці {money(x.before)} → {money(x.current)} · знижка {num(x.b.share)}% → {num(x.a.share)}% · валовий прибуток на одиницю {money(x.b.profit/x.b.qty)} → {money(x.a.profit/x.a.qty)}</p>
 <strong>{money(x.potential)} · {x.potential<.005?'Додатковий резерв не виявлено':x.cost>x.discount?'Звірте ціну закупівлі, рецептуру й вихід порції.':'Звірте промо та частку знижки, яку компенсує партнер.'}</strong></div>
}
function Menu({list,range,previous,grain,setGrain}:{list:Pair[]}&Pick<Props,'range'|'previous'|'grain'|'setGrain'>){
 const [dim,setDim]=useState<keyof typeof dims>('dish'),[channel,setChannel]=useState(''),[q,search]=useState(''),[open,select]=useState('')
 const [all,showAll]=useState(false)
 const filtered=list.filter(x=>(!channel||x.channel===channel)&&[x.dish,x.category,x.code,x.aliases].join(' ').toLocaleLowerCase('uk').includes(q.trim().toLocaleLowerCase('uk')))
 const selected=aggregate(filtered),points=trend(filtered,grain,range)
 const rows=ranking(filtered,dim).filter(x=>all||q||x.potential>=.005)
 return <section className="panel">
 <div className="line"><h2>Де перевірити меню</h2><button disabled={!filtered.length} onClick={()=>download(filtered,range,previous)}><Download size={14}/>Усі зіставні · CSV</button></div>
 <div className="rvtools"><div className="seg">{Object.entries(dims).map(([k,v])=><button key={k} aria-pressed={k===dim} onClick={()=>{setDim(k as keyof typeof dims);select('')}}>{v}</button>)}</div>
 <select aria-label="Канал резервів" value={channel} onChange={e=>setChannel(e.target.value)}><option value="">Усі канали</option>{[...new Set(list.map(x=>x.channel))].sort().map(n=><option key={n}>{n}</option>)}</select>
 <input type="search" aria-label="Пошук страв" placeholder="Страва, група або артикул" value={q} onChange={e=>search(e.target.value)}/>
 <label><input type="checkbox" checked={all} onChange={e=>showAll(e.target.checked)}/> З нульовим резервом</label></div>
 <div className="rvgrid"><div><div className="line"><b>За фільтрами · {money(selected.potential)}</b><div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([g,n])=><button key={g} aria-pressed={grain===g} onClick={()=>setGrain(g)}>{n}</button>)}</div></div>
 <div className="rvchart"><ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{left:-12,top:12,right:10}}>
 <CartesianGrid vertical={false} stroke="#eee6e3"/><XAxis dataKey="date" tickFormatter={s=>grain==='month'?s:short(s)} tick={{fontSize:11}} tickLine={false} axisLine={false} minTickGap={20}/><YAxis tick={{fontSize:11}} tickLine={false} axisLine={false}/>
 <Tooltip formatter={n=>[money(Number(n)),'Розподіл резерву']}/><Bar dataKey="value" fill="#167769" radius={[4,4,0,0]} maxBarSize={44} animationDuration={340} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}/></BarChart></ResponsiveContainer></div>
 <p>Оцінку за період розподілено за обсягом продажів і сумою до знижок. Тиждень починається в понеділок.</p></div>
 <div className="rvleaders"><b>Найбільші відхилення</b>{rows.slice(0,4).map(row=><button key={row.name} onClick={()=>{select(row.name);document.getElementById('rv-'+rows.indexOf(row))?.scrollIntoView({block:'center'})}}>
 <span>{row.name}</span><b>{money(row.potential,0)}</b><i style={{width:100*row.potential/(rows[0].potential||1)+'%'}}/></button>)}{!rows.length&&<p>За цими умовами немає позицій. Змініть фільтри або покажіть нульові резерви.</p>}</div></div>
 <div className="scroll"><table><thead><tr><th>{dims[dim]}</th><th>Резерв, ₴</th><th>Собівартість, ₴</th><th>Знижки, ₴</th><th>Зіставний виторг, ₴</th></tr></thead><tbody>
 {rows.map((x,i)=><React.Fragment key={x.name}><tr id={'rv-'+i}><td><button aria-expanded={open===x.name} onClick={()=>select(open===x.name?'':x.name)}><ChevronRight size={14}/>{x.name}</button></td>
 <td>{num(x.potential)}</td><td>{num(x.cost)}</td><td>{num(x.discount)}</td><td>{num(x.sales)}</td></tr>
 {open===x.name&&<tr><td colSpan={5} className="rvexpand">{x.pairs.map(pair=><Detail key={pair.id} x={pair}/>)}</td></tr>}</React.Fragment>)}
 </tbody></table></div>
 <p>Розгорніть рядок для перевірки артикулів. Страви, групи й канали показують один резерв у різних розрізах. Пошук охоплює пов’язані назви та коди однієї страви.</p>
 </section>
}

export default function Reserves(props:Props){
 const {rows,base,block,range,previous}=props
 const [min,setMin]=useState(5),[rate,setRate]=useState(50)
 const list=useMemo(()=>opportunities(rows,base,min),[rows,base,min])
 const ok=useMemo(()=>consistent(rows,block,range)&&(!previous||consistent(base,block,previous)),[rows,base,block,range,previous])
 if(!ok)return <section className="panel" role="alert">Суми, кількість чеків або дні у продажах та P&L не збігаються. Оновіть дані обох джерел кнопкою вгорі. Оцінку призупинено.</section>
 if(!previous)return <div className="rv"><section className="panel"><h2>Потрібен період для порівняння</h2><p>Виберіть «Минулий місяць» або в календарі ввімкніть порівняння з періодом, який є в архіві. Нижче доступні фактичні показники.</p></section><Channels {...props}/></div>
 const a=statement(block,range),b=statement(block,previous),warnings=[...gaps(block,range),...gaps(block,previous)]
 const costs=spending(block,a,b),menu=aggregate(list)
 const extra=costs.reduce((s,x)=>s+(x.potential||0),0),total=menu.potential+extra
 const hasExpenses=costs.some(x=>x.potential!=null)
 const top=list[0],staff=costs.find(x=>x.k==='staff')
 const link=(name:string)=>'?view=dashboard_'+name+'&from='+range.from+'&to='+range.to
 const glovo=movements(rows,base).find(x=>x.name==='Glovo')
 const revenue=[...a.lines.get('receipts')||[]].filter(([key])=>/GLOVO/i.test(key)&&key.endsWith('· SALES_REVENUE')).reduce((s,[,v])=>s+v,0)
 return <div className="rv">
 <section className="rvsummary">
 <div className="rvhero"><span>Орієнтир за період</span><strong>{list.length||hasExpenses?money(total):'—'}</strong><span>За незмінного обсягу продажів</span></div>
 <div><span>Собівартість страв</span><strong>{list.length?money(menu.cost):'—'}</strong><span>З урахуванням зміни ціни</span></div>
 <div><span>Знижки на страви</span><strong>{list.length?money(menu.discount):'—'}</strong><span>До компенсацій партнерів</span></div>
 <div><span>Списання й матеріали</span><strong>{hasExpenses?money(extra):'—'}</strong><span>{hasExpenses?'За витратами на чек':'Потрібні повні місяці'}</span></div>
 </section>
 <div className="rvslider"><label>Якщо усунути {rate}% відхилень <input aria-label="Частка реалізації" type="range" min="0" max="100" step="5" value={rate} onChange={e=>setRate(+e.target.value)}/></label><strong>{list.length||hasExpenses?money(total*rate/100):'—'}</strong>
 <label>Мінімум чеків на артикул у кожному періоді <select aria-label="Мінімум чеків" value={min} onChange={e=>setMin(+e.target.value)}>{[3,5,10,20,50].map(n=><option key={n}>{n}</option>)}</select></label></div>
 <p>Це сценарій для перевірки. Фактичний результат залежить від попиту, умов промо та структури витрат. Зіставлено {list.length} пар «артикул × канал» · {a.sales>0?num(100*menu.sales/a.sales,1)+'% виторгу за чеками':'без виторгу'}. Відхилення виявлено у {menu.count} парах.</p>
 {warnings.length>0&&<div className="rvwarn">{warnings.map(x=><div key={x}>{x}</div>)}Відсутні проводки не вважаємо економією.</div>}
 <Channels {...props}/>
 <section className="panel rvprior"><h2>Що перевірити насамперед</h2>
 {top?.potential>=.005&&<Detail x={top}/>}
 {staff?.unit>staff?.baseUnit&&staff.baseUnit!=null&&<div><b>Завантаження змін</b><p>Оплата праці й нарахування на чек зросли з {money(staff.baseUnit)} до {money(staff.unit)}. Звірте графік команди з піками замовлень. <a href={link('daypart')}>Переглянути години ↗</a></p></div>}
 {glovo&&revenue>0&&<div><b>Звірка Glovo</b><p>За типом замовлення після знижок — {money(glovo.a.net)}, за проводками продажу Glovo до окремих коригувань — {money(revenue)}. Різні бази обліку. Перевірте розрахунки партнера та компенсації промо. Різницю та комісію 23% до резерву не включено. <a href={link('glovo')}>Звіт Glovo ↗</a></p></div>}
 </section>
 <Menu key={min} {...props} list={list}/>
 <section className="panel"><div className="line"><h2>Статті витрат закладу</h2><a href={link('pnl')}>Відкрити P&L ↗</a></div>
 <p>Окремо оцінюємо списання та матеріали за повні місяці з проводками в обох періодах. Прочерк означає, що оцінка недоступна або статтю виключено.</p>
 <div className="scroll"><table><thead><tr><th>Стаття</th><th>Резерв, ₴</th><th>Сума, ₴</th><th>База, ₴</th><th>Зміна, ₴</th><th>На чек, ₴</th><th>База / чек, ₴</th></tr></thead>
 <tbody>{costs.map(x=><tr key={x.k}><td>{titles[x.k]}</td><td>{num(x.potential)}</td><td>{num(x.current)}</td><td>{num(x.prior)}</td><td>{num(x.change)}</td><td>{num(x.unit)}</td><td>{num(x.baseUnit)}</td></tr>)}</tbody></table></div>
 <details><summary>Як рахуємо резерв і що виключили</summary>
 <p>Порівнюємо той самий артикул, групу, одиницю та канал. Відкидаємо службові позиції, харчування персоналу, рядки з поверненнями, непозитивною собівартістю чи кількістю та неузгодженою ціною. Чеки рахуємо унікально в кожній парі. Пов’язані артикули об’єднуємо лише після розрахунку.</p>
 <p>Зростання собівартості одиниці множимо на поточну кількість, приріст частки знижок — на суму до знижок. Беремо лише додатні відхилення. Якщо їх сума перевищує падіння валового прибутку на одиницю за поточного обсягу, пропорційно обмежуємо обидва складники цим падінням.</p>
 <p>По списаннях і матеріалах множимо приріст витрат на чек на поточну кількість чеків. Ці рахунки окремі від собівартості реалізації. Порівняння може залежати від обсягу, складу кошика та дати закупівель. Оплату праці, оренду, інвентаризацію, інші статті й зміни трафіку до суми не додаємо.</p>
 </details></section></div>
}


