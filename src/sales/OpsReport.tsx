import React,{useMemo,useState} from 'react'
import {days,short,rates,type Data,type Dates} from './economics'
import {audit,kitchen,operations,shifts,throughput,type Period} from './opsModel'
import './opsReport.css'

const n=(x:number,p=0)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('uk-UA',{maximumFractionDigits:p})
const cash=(x:number,p=0)=>x==null?'—':n(x,p)+' ₴'
const pct=(x:number)=>x==null?'—':n(x,2)+'%'
const clock=(h:number)=>String(h).padStart(2,'0')+':00'
const value=(s:string,low=1,high=1e7,whole=false)=>s.trim()&&Number.isFinite(+s)&&+s>=low&&+s<=high&&(!whole||Number.isInteger(+s))?+s:null
const labels={hours:'Години й зміни',room:'Команда та зал',speed:'Кухня',waste:'Списання',cash:'Каса'}
type Tab=keyof typeof labels
type Props={data:Data;range:Dates;previous:Dates|null}
function Field({name,pair,min=1,max=1e7,whole=false}:{name:string;pair:[string,(x:string)=>void];min?:number;max?:number;whole?:boolean}){
 const [s,set]=pair
 return <label>{name}<input type="number" min={min} max={max} step={whole?1:'any'} inputMode={whole?'numeric':'decimal'}
  placeholder="Введіть" value={s} aria-invalid={!!s&&value(s,min,max,whole)==null} onChange={e=>set(e.target.value)}/></label>
}
function Cards({list}:{list:[string,string,string][]}){return <div className="opCards">{list.map(([a,b,c])=><div key={a}><span>{a}</span><strong>{b}</strong>{c}</div>)}</div>}
function Hours({x}:{x:Period}){
 const [dow,day]=useState(-1),[start,from]=useState(9),[end,to]=useState(22)
 const team=useState(''),rate=useState(''),cap=useState('')
 const a=value(team[0],1,500,true),b=value(rate[0],0),c=value(cap[0],.1)
 const view=useMemo(()=>shifts(x,dow,start,end,a,b,c),[x,dow,start,end,a,b,c])
 const max=Math.max(1,...view.hours.map(t=>t.avg))
 return <section className="panel">
 <div className="line"><h2>Середній день · усі канали</h2>
 <div className="seg">{['Усі',...days].map((name,i)=><button key={name} aria-pressed={dow===i-1} onClick={()=>day(i-1)}>{name}</button>)}</div></div>
 <div className="opFields">
 <label>З початку години<select value={start} onChange={e=>from(+e.target.value)}>{Array.from({length:end},(_,i)=><option key={i} value={i}>{clock(i)}</option>)}</select></label>
 <label>До початку години<select value={end} onChange={e=>to(+e.target.value)}>{Array.from({length:24-start},(_,i)=><option key={i} value={start+i+1}>{clock(start+i+1)}</option>)}</select></label>
 <Field name="Людей у зміні" pair={team} max={500} whole/><Field name="Вартість людино-години, ₴" pair={rate} min={0}/>
 <Field name="Норма чеків / людино-год" pair={cap} min={.1}/></div>
 {!view.days?<p>Вибраного дня тижня немає у періоді.</p>:<>
 <div className="opCall"><b>{view.top.avg?<>Найбільше чеків о {clock(view.top.h)} · {n(view.top.avg,1)} на день</>:'Немає чеків у цьому інтервалі'}</b>
 <span>{view.left!=null?'Після оплати зміни за день · '+cash(view.left,2):'Вкажіть людей і ставку для оцінки витрат на зміну.'}</span></div>
 <p>У вибірці {view.days} дн. Поза годинами зміни або без години — {n(view.remainder)} чеків. Усі суми нижче наведені в гривнях у середньому за день, включно з годинами без чеків.</p>
 <div className="scroll"><table><thead><tr><th>Відкриття</th><th>Чеки в середньому</th><th>Виторг</th><th>Собівартість</th><th>Валовий прибуток</th><th>Оплата</th><th>Залишок</th><th>Чеки / люд.</th><th title="У щонайменше 90% вибраних днів за цю годину відкрили стільки чеків або менше">Чеки P90</th><th>Людей за нормою</th></tr></thead>
 <tbody>{view.hours.map(t=><tr key={t.h}><th>{clock(t.h)}<i style={{width:100*t.avg/max+'%'}}/></th><td>{n(t.avg,2)}</td><td>{n(t.net,2)}</td><td>{n(t.cost,2)}</td><td>{n(t.profit,2)}</td><td>{n(t.pay,2)}</td><td className={t.left<0?'opHot':''}>{n(t.left,2)}</td><td>{n(t.perPerson,2)}</td><td>{t.peak}</td><td className={a!=null&&t.target>a?'opHot':''}>{n(t.target)}</td></tr>)}</tbody></table></div>
 <p>Валовий прибуток за чеками дорівнює виторгу після знижок мінус собівартість SYRVE. Залишок враховує лише змодельовану оплату незмінної команди. Оренда, комісії та інші витрати поза розрахунком.</p>
 <p><b>Чеки P90</b> — межа, яку не перевищили щонайменше у 90% вибраних днів за цю годину. {view.top&&<>Наприклад, з {clock(view.top.h)} до {clock(view.top.h+1)} у щонайменше {Math.ceil(view.days*.9)} із {view.days} днів відкрили до {view.top.peak} чеків включно. </>}Для розрахунку складу зміни ділимо P90 на норму чеків на людину й округлюємо вгору. Підготовка, прибирання, ролі та обов’язковий мінімум персоналу не враховані. {view.days<10?'Менше десяти днів, оцінка піку нестійка.':''}</p></>}
 </section>
}
function Room({x}:{x:Period}){
 const hours=useState(''),tables=useState(''),parties=useState('')
 const t=throughput(x,value(hours[0],.01),value(tables[0],1,1e7,true),value(parties[0],0,1e7,true))
 return <section className="panel"><h2>Продуктивність команди</h2>
 <p>Основний архів не включає табель і відповідального офіціанта. Введіть сумарний час усіх працівників за вибраний період. Показники розраховано за всіма каналами.</p>
 <div className="opFields"><Field name="Відпрацьовано людино-годин" pair={hours} min={.01}/></div>
 <Cards list={[[ 'Виторг / люд.-год',cash(t.sales,2),n(x.stats.orders)+' чеків'],['Чеки / люд.-год',n(t.orders,2),'Команда закладу'],['Валовий / люд.-год',cash(t.profit,2),'До оплати праці'],['Персонал за обліком',cash(x.staff),x.staff==null?'Немає проведень':pct(rates(x.staff,x.all.net))+' від виторгу SYRVE']]}/>
 <p>Проведення з оплати праці та нарахувань можуть надходити із затримкою. Для порівняння використовуйте закриті місяці.</p>
 <h2>Оборотність столів</h2><p>Основний архів не включає номер столу. Для фактичної оборотності введіть кількість доступних столів та суму зайнятих столів за всі посадки періоду. Чеки на стіл показано окремо як орієнтир.</p>
 <div className="opFields"><Field name="Столів щодня" pair={tables} whole/><Field name="Посадок за період" pair={parties} min={0} whole/></div>
 <Cards list={[[ 'Посадок / стіл на день',n(t.turns,2),'За введеними даними'],['Чеків / стіл на день',n(t.checks,2),'Орієнтир за продажами'],['Чеки залу',n(x.hall),n(x.calendar.length)+' дн.'],['Тривалість чека, хв',n(x.hallDuration,1),'Виміри · '+x.measured+' із '+x.hall]]}/>
 <p>Середню тривалість відкритого чека показуємо від 10 вимірів у межах 12 годин і покриття 50%. Час перебування гостей може відрізнятися.</p>
 </section>
}
function Kitchen({x}:{x:Period}){
 const [field,set]=useState<'wait'|'cook'>('wait'),target=useState('20')
 const a=useMemo(()=>kitchen(x.service,field,value(target[0],.1,240)),[x,field,target[0]])
 return <section className="panel"><div className="line"><h2>Швидкість за стравами</h2>
 <div className="seg"><button aria-pressed={field==='wait'} onClick={()=>set('wait')}>Очікування гостя</button><button aria-pressed={field==='cook'} onClick={()=>set('cook')}>Приготування</button></div></div>
 <div className="opFields"><Field name="Поріг для перевірки, хв" pair={target} min={.1} max={240}/></div>
 <Cards list={[[ 'Придатні виміри',pct(rates(a.n,a.total)),n(a.n)+' із '+n(a.total)+' рядків'],['Медіана, хв',n(a.median,1),'Половина вимірів'],['P90, хв',n(a.p90,1),'90% вимірів у межах'],['Понад поріг',n(a.slow),'Рядків страв']]}/>
 <p>Вимір — середній час рядка страви з SYRVE. Беремо додатні виміри до 4 годин, від 10 значень та покриття від 50% для кожної оцінки. Очікування включає час поза кухнею. Перевірте роздачу, чергу та реєстрацію етапів.</p>
 {a.dishes.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Понад поріг</th><th>Частка</th><th>Медіана, хв</th><th>P90, хв</th><th>Виміри</th></tr></thead><tbody>
 {a.dishes.map(v=><tr key={v.key}><th>{v.name}</th><td>{n(v.slow)}</td><td>{v.slow!=null?pct(rates(v.slow,v.n)):'—'}</td><td>{n(v.median,1)}</td><td>{n(v.p90,1)}</td><td>{v.n} / {v.total}</td></tr>)}</tbody></table></div>:<p className="opCall">Для жодної страви недостатньо вимірів. Перевірте заповнення часу цього етапу в SYRVE.</p>}
 </section>
}
function Waste({x,y}:{x:Period;y:Period}){
 const old=new Map(y?.lossLines||[])
 const all=Array.from(new Set([...x.lossLines.map(([k])=>k),...old.keys()]))
 const now=new Map(x.lossLines)
 const amount=(v:number)=>v==null?'—':cash(v,2)
 return <section className="panel"><h2>Списання за статтями · увесь заклад</h2>
 <Cards list={[[ 'Списано за період',amount(x.losses),x.losses==null?'Немає проведень':pct(rates(x.losses,x.all.net))+' від виторгу SYRVE'],['На день',amount(x.losses==null?null:x.losses/x.calendar.length),n(x.calendar.length)+' дн.'],['База порівняння',amount(y?.losses),y?.losses!=null?pct(rates(y.losses,y.all.net))+' від виторгу SYRVE':'Немає даних'],['У базі на день',amount(y?.losses==null?null:y.losses/y.calendar.length),y?n(y.calendar.length)+' дн.':'Без порівняння']]}/>
 {all.length>0&&<div className="scroll"><table><thead><tr><th>Стаття SYRVE</th><th>Сума</th><th>У базі</th><th>Зміна за день</th></tr></thead><tbody>{all.map(k=><tr key={k}><th>{k}</th><td>{amount(now.get(k))}</td><td>{amount(old.get(k))}</td><td>{amount(now.has(k)&&old.has(k)?now.get(k)/x.calendar.length-old.get(k)/y.calendar.length:null)}</td></tr>)}</tbody></table></div>}
 <p>Суми з проведень P&amp;L за видом операції та статтею списання. Відсутні проведення позначені рискою. Інвентаризаційні різниці та облікову собівартість реалізації сюди не включено. Для найбільшої статті перевірте акти списань і причини за змінами.</p>
 </section>
}
function Cash({x}:{x:Period}){
 const discount=useState('15'),refund=useState('1')
 const a=useMemo(()=>audit(x.raw,value(discount[0],.01,100),value(refund[0],0)),[x,discount[0],refund[0]])
 return <section className="panel"><h2>Касові операції для перевірки</h2>
 <div className="opFields"><Field name="Знижка від, %" pair={discount} min={.01} max={100}/><Field name="Повернення від, ₴" pair={refund} min={0}/></div>
 <Cards list={[[ 'Чеків до перевірки',n(a.cases.length),'Обидва критерії без дублів'],['Знижки від порога',n(a.promos),'Частка до знижок'],['Повернення від порога',n(a.refunds),'Чеків із поверненням'],['Із них чеків на 0 ₴',n(a.zero),'Перевірте документи']]}/>
 <p>Усі чеки за період. Сума знижок — {cash(x.all.disc,2)}, поле повернень — {cash(x.all.returns,2)}. Повторно не віднімаємо його з виторгу. Звірте підставу знижки, промо та документи повернення. Основний архів не включає журнал видалень. Залиште поле порожнім для вимкнення критерію.</p>
 {a.cases.length?<div className="scroll"><table><thead><tr><th>Дата та номер чека</th><th>Канал</th><th>Сигнал</th><th>Виторг</th><th>Знижка</th><th>Частка</th><th>Повернення</th><th>Позиції</th></tr></thead><tbody>
 {a.cases.map(v=><tr key={v.key}><th>{short(v.row.date)} · {v.row.openTime} · №{v.row.orderNum??'—'}</th><td>{v.row.channel}</td><td>{v.flags.join(' · ')}</td><td>{cash(v.net,2)}</td><td>{cash(v.disc,2)}</td><td>{pct(v.share)}</td><td>{cash(v.returns,2)}</td><td className="opItems">{v.items}</td></tr>)}</tbody></table></div>:<p className="opCall">Немає чеків за вибраними критеріями.</p>}
 </section>
}
export default function OpsReport({data,range,previous}:Props){
 const [tab,select]=useState<Tab>('hours')
 const x=useMemo(()=>operations(data,range),[data,range.from,range.to])
 const y=useMemo(()=>tab==='waste'&&previous?operations(data,previous):null,[data,tab,previous?.from,previous?.to])
 if(!x)return <section className="panel" role="alert">Бракує даних або денні продажі, собівартість чи чеки не збігаються з контролем P&amp;L. Оновіть дані або змініть дати.</section>
 return <div className="opReport">
 <div className="seg">{(Object.keys(labels) as Tab[]).map(k=><button key={k} aria-pressed={tab===k} onClick={()=>select(k)}>{labels[k]}</button>)}</div>
 <div key={range.from+range.to}>
 {tab==='hours'&&<Hours x={x}/>}
 {tab==='room'&&<Room x={x}/>}
 {tab==='speed'&&<Kitchen x={x}/>}
 {tab==='waste'&&<Waste x={x} y={y}/>}
 {tab==='cash'&&<Cash x={x}/>}
 </div>
 <p>Години, продуктивність і швидкість розраховано за {n(x.stats.orders??0)} чеками з додатним виторгом без харчування персоналу. Каса й облікові частки охоплюють усі {n(x.all.orders)} чеків. Введені параметри діють до зміни розділу чи дат і не змінюють SYRVE.</p>
 </div>
}

