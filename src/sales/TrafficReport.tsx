import React,{useState,useMemo} from 'react'
import {CartesianGrid,ComposedChart,ResponsiveContainer,Bar,Cell,Line,Tooltip,XAxis,YAxis} from 'recharts'
import {Download} from 'lucide-react'
import {short,weekday,days,shift,summarize,type Dates,type Row} from './economics'
import {consistent} from './reserves'
import {calendar,cnt,retail,dishes,guestStats,matrix,series,recovery,type Visit} from './traffic'
import type {Block} from './pnl'
import './traffic.css'

type Props={rows:Row[];base:Row[];range:Dates;previous:Dates|null;grain:string;setGrain:(s:string)=>void;block:Block;visits:Visit[]}
const num=(x:number,d=0)=>x==null?'—':x.toLocaleString('uk-UA',{maximumFractionDigits:d,minimumFractionDigits:d})
const signed=(x:number,d=0)=>x==null?'—':(x>0?'+':'')+num(x,d)
const pc=(x:number)=>x==null?'—':num(x,1)+'%'
const cash=(x:number,d=0)=>x==null?'—':num(x,d)+'\u00a0₴'
const hh=(h:number)=>String(h).padStart(2,'0')+':00'
const change=(x:number,y:number)=>y?pc(100*(x/y-1)):'—'
const title=(r:Dates)=>short(r.from)+' – '+short(r.to)+'.'+r.to.slice(0,4)
function exportTable(rows:ReturnType<typeof dishes>,r:Dates,p:Dates,name:string,filter:string){
 const quote=(s:string)=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const head=['Період','База','Канал','Зріз','Страва','Чеки','Чеки бази','Очікувані','Частка %','Частка бази %','Типова ціна','Типова ціна бази']
 const data=rows.map(x=>[...[title(r),p?title(p):'',name,filter,x.name].map(quote),...[x.current,p?x.prior:null,x.expected,x.currentShare,x.baseShare,x.price,x.oldPrice].map(n=>n==null?'':n.toFixed(2).replace('.',','))])
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...data].map(x=>x.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='Traffic-'+r.from+'-'+r.to+'.csv'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
type Stats=ReturnType<typeof guestStats>
function Payments({now,prior,compare}:{now:Stats;prior:Stats;compare:boolean}){
 if(!now||(compare&&!prior))return <section className="panel"><h2>Гості й оплати</h2><p>Додаткова вибірка недоступна або не збігається з чеками. Показники гостей та оплат приховано.</p></section>
 const channels=[...new Set([...now.channels,...(prior?.channels||[])].map(x=>x.name))]
 const guest=now.channels.find(x=>x.name==='Зал'),old=prior?.channels.find(x=>x.name==='Зал')
 return <section className="panel"><h2>Канали й оплати · весь заклад</h2>
 <p>Тип замовлення описує канал обслуговування. Окремо рахуємо чеки з позначкою Glovo серед способів оплати, включно зі змішаною оплатою. Використовуємо повну суму чека.</p>
 <div className="scroll"><table><thead><tr><th>Тип замовлення</th><th>Чеки</th>{compare&&<><th>База</th><th>Зміна</th></>}<th>З оплатою Glovo</th><th>Сума цих чеків, ₴</th><th>Без Glovo</th>{compare&&<th>Без Glovo у базі</th>}</tr></thead><tbody>
 {channels.map(name=>{
  const a=now.channels.find(x=>x.name===name),b=prior?.channels.find(x=>x.name===name)
  return <tr key={name}><td>{name}</td><td>{num(a?.count||0)}</td>{compare&&<><td>{num(b?.count||0)}</td><td>{signed((a?.count||0)-(b?.count||0))}</td></>}<td>{num(a?.paid||0)}</td><td>{num(a?.paidNet||0,2)}</td><td>{num(a?.other||0)}</td>{compare&&<td>{num(b?.other||0)}</td>}</tr>
 })}</tbody></table></div>
 <div className="tfNote"><b>{now.outside} чеків з оплатою Glovo в інших каналах · {cash(now.outsideNet,2)}</b>
 <p>Усього з позначкою Glovo — {now.paid} чеків на {cash(now.paidNet,2)}. {now.ledger!=null?'За рахунками продажів Glovo у SYRVE — '+cash(now.ledger,2)+'. Різниця — '+cash(Math.abs(now.paidNet-now.ledger)<.005?0:now.paidNet-now.ledger,2)+'.':'Немає проводок продажів Glovo для звірки.'} Суми не додаються до виторгу повторно. За ними не можна встановити перехід конкретних гостей.</p></div>
 {guest&&<><h3>Що відомо про гостей залу</h3><p>SYRVE зафіксував {num(guest.guests)} гостей у {num(guest.recorded)} з {num(guest.count)} чеків{old?' проти '+num(old.guests)+' у '+num(old.recorded)+' чеках бази':''}. Більше одного гостя вказано у {num(guest.multi)} чеках. Поле може заповнюватися автоматично. Це не кількість унікальних відвідувачів.</p>
 <p>Чеків залу з бонусною карткою — {num(guest.loyal)}. {guest.loyal===0?'За цим полем повторні візити простежити неможливо.':'Звіт використовує лише зведені кількості без ідентифікаторів гостей.'}</p></>}
 </section>
}
function Drill({a,b,range,previous,name,cal}:{a:Row[];b:Row[];range:Dates;previous:Dates;name:string;cal:ReturnType<typeof calendar>}){
 const [dow,setDay]=useState(-1),[hour,setHour]=useState(-1),[q,search]=useState(''),[sort,order]=useState('delta')
 const grid=useMemo(()=>matrix(a,b,cal),[a,b,cal])
 const compare=!!previous,delta=compare&&cal.matched
 const selected=(x:Row)=>(dow<0||weekday(x.date)===dow)&&(hour<0||x.hour===hour)
 const label=(dow<0?'Усі дні':days[dow])+' · '+(hour<0?'усі години':hh(hour)+'–'+hh(hour).slice(0,3)+'59')
 const list=useMemo(()=>dishes(a.filter(selected),b.filter(selected),cal),[a,b,cal,dow,hour])
 const shown=list.filter(x=>(x.name+' '+x.aliases).toLocaleLowerCase('uk').includes(q.trim().toLocaleLowerCase('uk')))
 if(sort==='growth')shown.sort((x,y)=>y.delta-x.delta)
 if(sort==='count')shown.sort((x,y)=>y.current-x.current)
 const totals=grid[0].map((col,index)=>({h:col.h,current:grid.reduce((s,row)=>s+row[index].current,0),delta:grid.reduce((s,row)=>s+(row[index].delta||0),0)}))
 const strongest=delta?[...totals].sort((x,y)=>x.delta-y.delta)[0]:null
 const max=Math.max(1,...grid.flat().map(x=>Math.abs(delta?x.delta:x.current)))
 const color=(n:number)=>n==null?'#f1eeed':n===0?'#f7f6f4':'rgba('+(n<0?'195,79,42':'14,124,109')+','+(.09+.72*Math.abs(n)/max)+')'
 return <section className="panel">
 <div className="line"><h2>{delta?'Де змінилася кількість чеків':'Чеки за часом відкриття'}</h2><button onClick={()=>{setDay(-1);setHour(-1);search('')}}>Скинути зріз</button></div>
 <p>{delta?'У клітинках показано різницю з базою за календарем поточного періоду. Помаранчевий означає спад, зелений — зростання.':'Кількість чеків у вибраному періоді.'} Натисніть день, годину або клітинку, щоб побачити страви в цих чеках.</p>
 {strongest?.delta<0&&<div className="tfPeak"><span>Найбільший спад за календарем · <b>{hh(strongest.h)}–{hh(strongest.h).slice(0,3)}59</b> · {num(strongest.current)} чеків проти {num(strongest.current-strongest.delta,1)} очікуваних</span><button onClick={()=>{setDay(-1);setHour(strongest.h);search('')}}>Страви цієї години</button></div>}
 <div className="tfHeat"><div style={{gridTemplateColumns:'51px repeat('+Math.max(1,grid[0].length)+', minmax(49px,1fr)) 70px'}}>
 <span className="tfSticky">День</span>{grid[0].map(x=><button key={x.h} aria-pressed={hour===x.h} onClick={()=>setHour(hour===x.h?-1:x.h)}>{hh(x.h)}</button>)}<span>Усього</span>
 {grid.map((row,i)=><React.Fragment key={i}>
 <button className="tfSticky" aria-pressed={dow===i} onClick={()=>setDay(dow===i?-1:i)}>{days[i]}</button>
 {row.map(x=>{
  const n=delta?x.delta:x.current
  return <button key={x.h} title={days[i]+' '+hh(x.h)+' · '+x.current+(x.expected!=null?' проти '+num(x.expected,1):'')} style={{background:color(n),color:Math.abs(n)>.7*max?'white':'#35212a'}} aria-pressed={dow===i&&hour===x.h} onClick={()=>{setDay(i);setHour(x.h)}}>{delta?signed(n,1):num(n)}</button>
 })}
 <b>{!cal.ca[i]?'—':delta?signed(row.reduce((s,x)=>s+x.delta,0),1):num(row.reduce((s,x)=>s+x.current,0))}</b></React.Fragment>)}
 <b className="tfSticky">Разом</b>{totals.map(v=><b key={v.h} className={delta&&v.delta<0?'minus':''}>{delta?signed(v.delta,1):num(v.current)}</b>)}<b>{delta?signed(totals.reduce((s,v)=>s+v.delta,0),1):num(cnt(a))}</b>
 </div></div>
 <div className="line tfTitle"><h2>Страви · {label}</h2><button disabled={!shown.length} onClick={()=>exportTable(shown,range,previous,name,label)}><Download size={15}/> CSV</button></div>
 <div className="tfControls"><input type="search" aria-label="Страва або артикул" value={q} placeholder="Страва або артикул" onChange={e=>search(e.target.value)}/>
 {compare&&<select aria-label="Сортування страв" value={sort} onChange={e=>order(e.target.value)}><option value="delta">Найбільший спад</option><option value="growth">Найбільше зростання</option><option value="count">За кількістю чеків</option></select>}</div>
 {shown.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Чеки</th>{compare&&<><th>У базі</th><th>Очікувано</th><th>Зміна</th></>}<th>Частка чеків</th>{compare&&<th>У базі, %</th>}<th>Ціна, ₴</th>{compare&&<th>Ціна бази, ₴</th>}</tr></thead><tbody>
 {shown.map(x=><tr key={x.name}><td>{x.name}</td><td>{num(x.current)}</td>{compare&&<><td>{num(x.prior)}</td><td>{num(x.expected,1)}</td><td className={x.delta<0?'minus':'plus'}>{signed(x.delta,1)}</td></>}<td>{pc(x.currentShare)}</td>{compare&&<td>{pc(x.baseShare)}</td>}<td>{num(x.price,2)}</td>{compare&&<td>{num(x.oldPrice,2)}</td>}</tr>)}
 </tbody></table></div>:<p>У цьому зрізі немає відповідних страв.</p>}
 <p>Одна страва враховується один раз на чек, навіть із різними артикулами. Чеки різних страв можуть збігатися. Ціна — найчастіша за проданою кількістю до знижок. Ураховано додатні продажі без повернень, службових позицій та харчування персоналу.</p>
 </section>
}

export default function TrafficReport({rows,base,range,previous,grain,setGrain,block,visits}:Props){
 const [name,choose]=useState('Зал'),[clean,setClean]=useState(false),[adjust,setAdjust]=useState(false),[rate,setRate]=useState(100)
 const names=[...new Set(['Зал',...rows.map(x=>x.channel),...base.map(x=>x.channel)])]
 const filter=(list:Row[])=>{
  const xs=list.filter(x=>!name||x.channel===name)
  return clean?retail(xs):xs
 }
 const a=useMemo(()=>filter(rows),[rows,name,clean]),b=useMemo(()=>filter(base),[base,name,clean])
 const cal=useMemo(()=>calendar(range,previous),[range,previous])
 const current=useMemo(()=>guestStats(rows,block,visits,range),[rows,block,visits,range])
 const prior=useMemo(()=>previous?guestStats(base,block,visits,previous):null,[base,block,visits,previous])
 const valid=useMemo(()=>consistent(rows,block,range)&&(!previous||consistent(base,block,previous)),[rows,base,block,range,previous])
 if(!valid)return <section className="panel" role="alert">Чеки й денні підсумки не збігаються. Оновіть дані у верхній частині звіту.</section>
 const x=summarize(a),y=summarize(b),n=x.orders||0,m=y.orders||0
 const points=series(a,b,cal,grain),expected=points.reduce((s,r)=>s+(r.expected||0),0)
 const delta=n-expected,model=recovery(a,b,cal,adjust,rate)
 const channelName=name||'Усі канали',daily=n/cal.current.length,priorDaily=previous?m/cal.prior.length:null
 const both=!!previous
 const compareText=cal.matched?'За календарем':'За середнім темпом'
 const whole=previous&&previous.to<range.from&&previous.to===shift(range.from,-1)
 const priorPoints=whole?series(b,[],calendar(previous),grain).map(x=>({...x,past:true})):[] 
 const plot=[...priorPoints,...points.map(x=>({...x,past:false}))]
 return <div className="tf">
 <div className="tfControls"><select aria-label="Канал трафіку" value={name} onChange={e=>choose(e.target.value)}><option value="">Усі канали</option>{names.map(x=><option key={x}>{x}</option>)}</select>
 <label><input type="checkbox" checked={clean} onChange={e=>setClean(e.target.checked)}/> Без чеків лише для персоналу та чеків із сумою ≤ 0</label></div>
 <div className="tfCards">
 <div><span>{channelName} · чеки</span><strong>{num(n)}</strong>{both&&<span>{signed(n-m)} · {change(n,m)} до бази</span>}</div>
 <div><span>Чеків на день</span><strong>{num(daily,1)}</strong>{both&&<span>Було {num(priorDaily,1)} · {change(daily,priorDaily)}</span>}</div>
 <div><span>{both?compareText:'Виторг'}</span><strong>{both?signed(delta,1):cash(x.net)}</strong><span>{both?'Очікувалось '+num(expected,1)+' чека':'Після знижок'}</span></div>
 <div><span>Валовий прибуток</span><strong>{cash(x.profit)}</strong><span>{both?signed(x.profit-y.profit)+' ₴ до бази':cash(x.perOrder,2)+' на чек'}</span></div>
 </div>
 <section className="panel"><div className="line"><h2>Трафік · {channelName}</h2><div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([g,label])=><button key={g} aria-pressed={grain===g} onClick={()=>setGrain(g)}>{label}</button>)}</div></div>
 <div className="tfLegend">{whole&&<span>База · {title(previous)}</span>}<b>Факт · {title(range)}</b>{both&&<em>{compareText}</em>}</div>
 <div className="tfChart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={plot} margin={{left:-17,right:8,top:10}}>
 <CartesianGrid vertical={false} stroke="#eee6e3"/><XAxis dataKey="from" tickFormatter={s=>short(s)} axisLine={false} tickLine={false} minTickGap={22} tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} tickLine={false} axisLine={false}/>
 <Tooltip labelFormatter={(_,p)=>p?.[0]?.payload?title(p[0].payload):''} formatter={(v,k)=>[num(Number(v),k==='Очікувано'?1:0),k]}/>
 <Bar dataKey="actual" name="Чеки" radius={[3,3,0,0]} maxBarSize={62} animationDuration={330} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}>{plot.map(v=><Cell key={v.from} fill={v.past?'#cbb6bd':'#18796e'}/>)}</Bar>
 {both&&<Line dataKey="expected" name="Очікувано" stroke="#9c3b24" strokeWidth={2} dot={{r:2}} isAnimationActive={false}/>}
 </ComposedChart></ResponsiveContainer></div>
 <p>{both?(cal.matched?'Очікувані чеки — середні за відповідними днями тижня у базі, перенесені на вибрані дати.':'База не містить усіх потрібних днів тижня. Для оцінки використано середню кількість чеків на день.'):'Для порівняння виберіть «Минулий місяць» або ввімкніть порівняння в календарі.'} {grain!=='day'?'Крайні інтервали та інтервал на межі періодів показано лише в межах відповідних дат.':''} Чеки не дорівнюють унікальним гостям.</p></section>
 {both&&<section className="panel"><div className="line"><h2>Скільки чеків потрібно для відновлення</h2><div className="seg"><button aria-pressed={!adjust} onClick={()=>setAdjust(false)}>Сума бази</button><button aria-pressed={adjust} onClick={()=>setAdjust(true)}>{compareText}</button></div></div>
 <div className="tfTarget"><div><span>Додаткові чеки</span><strong>{model.need==null?'—':signed(model.need)}</strong>{model.need!=null?num(model.need/cal.current.length,1)+' на день':'Немає додатного прибутку на чек'}</div>
 <div><b>{model.gap<.005?'Ціль досягнута':'До цілі бракує '+cash(model.gap,2)}</b>
 <p>Ціль за валовим прибутком — {cash(model.target,2)}. Розрахунок за вибраним каналом до комісій, зарплат і постійних витрат.</p>
 <label>Прибуток нового чека · {rate}% поточного <input type="range" aria-label="Прибуток нового чека" min="50" max="150" step="5" value={rate} onChange={e=>setRate(+e.target.value)}/> {x.perOrder==null?'—':cash(model.contribution,2)}</label></div></div></section>}
 <Drill key={name+String(clean)} {...{a,b,range,previous,cal}} name={channelName}/>
 <Payments now={current} prior={prior} compare={both}/>
 <p>Блок оплат охоплює всі чеки закладу незалежно від фільтрів вище. Дати та період порівняння спільні.</p>
 </div>
}

