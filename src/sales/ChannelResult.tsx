import React,{useMemo,useState} from 'react'
import {BarChart,Bar,CartesianGrid,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {format,group,grainLabel,monthStart,monthEnd,short,span,rates,type Row,type Expense} from './economics'
import {defaults,receipts,totals,type Receipt,type Scenario} from './receiptEconomics'
import './channelResult.css'

type Props={rows:Row[];base:Row[];tx:Expense[];prevTx:Expense[];grain:string;from:string;to:string}
const money=(n:number|null)=>format(n,'net',true)
const num=(n:number|null)=>format(n,'qty')
const percent=(n:number|null)=>format(n,'fc')
const pp=(n:number|null)=>n==null?'—':(n>0?'+':'')+num(n)+' в. п.'
const delta=(n:number)=> (n>0?'+':'')+money(n)

function scenario():Scenario {
 try{
  const s=JSON.parse(sessionStorage.getItem('marmoo.glovo.model.v1')||'null')
  if(s&&['net','gross'].includes(s.base)&&['commission','marketing','prime','pack','refund'].every(k=>
   Number.isFinite(s[k])&&s[k]>=0&&s[k]<=(['prime','pack'].includes(k)?100000:100)))return s
 }catch{}
 return defaults
}
function summary(rs:Receipt[],net:number){
 const s=totals(rs)
 return {...s,share:rates(s.net,net),per:s.count?s.contribution/s.count:null,fc:rates(s.cost,s.net),
  charges:s.commission+s.marketing+s.other-s.refund}
}
export function channels(a:Receipt[],b:Receipt[]){
 const now=group(a,r=>r.channel),prior=group(b,r=>r.channel)
 const current=totals(a),base=totals(b)
 return Array.from(new Set([...now.keys(),...prior.keys()]),name=>{
  const x=summary(now.get(name)||[],current.net),y=summary(prior.get(name)||[],base.net)
  return {name,x,y,shareDiff:x.share==null||y.share==null?null:x.share-y.share}
 }).sort((a,b)=>b.x.net-a.x.net)
}
// Bookings are monthly only. A single posting may cover services from more than one settlement period.
export function reconciliation(rs:Receipt[],tx:Expense[]){
 const byMonth=group(rs,r=>monthStart(r.date))
 const ledger=group(tx.filter(x=>!!x.glovo),x=>monthStart(x.date))
 return [...new Set([...byMonth.keys(),...ledger.keys()])].sort().reverse().map(date=>{
  const month=byMonth.get(date)||[]
  const full=new Set(month.map(r=>r.date)).size===span(date,monthEnd(date))
  const s=totals(month.filter(x=>x.channel==='Glovo'))
  const posted=ledger.get(date)
  const booked=posted?posted.reduce((n,v)=>n+v.glovo,0):null
  const ok=full&&booked!=null&&s.net>0
  // Substitution starts from gross profit and does not deduct simulated costs again.
  const result=ok?s.net-s.cost-booked:null
  return {date,full,s,booked,result,gap:ok?booked-s.commission:null,
   per:ok?result/s.count:null,rate:ok?rates(booked,s.net):null}
 })
}
const metrics={contribution:'Внесок',per:'На чек',share:'Частка виторгу',fc:'Фудкост',net:'Виторг'}
type Key=keyof typeof metrics
export default function ChannelResult({rows,base,tx,prevTx,grain,from,to}:Props){
 const [s]=useState(scenario)
 const [name,pick]=useState('Glovo')
 const [metric,set]=useState<Key>('contribution')
 const [book,choose]=useState(false)
 const a=useMemo(()=>receipts(rows,s),[rows,s]),b=useMemo(()=>receipts(base,s),[base,s])
 const list=useMemo(()=>channels(a,b),[a,b])
 const active=list.find(x=>x.name===name)||list[0]
 const selected=active?.name
 const trend=useMemo(()=>Array.from(group(a,r=>grainLabel(r.date,grain)),([date,rs])=>({
  date,...summary(rs.filter(x=>x.channel===selected),totals(rs).net)
 })).sort((x,y)=>x.date.localeCompare(y.date)),[a,selected,grain])
 const months=useMemo(()=>reconciliation(a,tx),[a,tx])
 const prior=useMemo(()=>reconciliation(b,prevTx),[b,prevTx])
 const usable=months.filter(x=>x.result!=null)
 const compare=prior.filter(x=>x.result!=null)
 const mode=book&&usable.length>0
 const columns=mode?usable.map(x=>({date:x.date.slice(0,7),contribution:x.result,per:x.per,
   net:x.s.net,share:null,fc:rates(x.s.cost,x.s.net)})).reverse():trend
 const key=mode&&metric==='share'?'contribution':metric
 const units=['share','fc'].includes(key)?percent:money
 const up=list.filter(x=>x.shareDiff>.005).sort((x,y)=>y.shareDiff-x.shareDiff)[0]
 const down=list.filter(x=>x.shareDiff<-.005).sort((x,y)=>x.shareDiff-y.shareDiff)[0]
 const all=totals(a)
 if(!active)return <section className="panel">За вибраний період немає чеків.</section>
 const sum=(arr:typeof usable)=>arr.reduce((t,m)=>t+m.result,0)
 const postedTotal=sum(usable)
 const ticketCount=usable.reduce((t,m)=>t+m.s.count,0)
 const x=active.x,y=active.y
 return <div className="channelResult">
 <section className="panel">
  <div className="line"><h2>Внесок за каналами</h2><span>Виторг закладу · {money(all.net)}</span></div>
  <p>Обирайте канал, щоб побачити його динаміку. Усі суми показано після знижок. Для Glovo застосовано умови з розділу «Glovo» у цій вкладці.</p>
  <div className="crChoice">{list.map(r=><button key={r.name} aria-pressed={selected===r.name&&!mode} onClick={()=>{pick(r.name);choose(false)}}>
   <span>{r.name}</span><strong>{money(r.x.contribution)}</strong>
   <small>{percent(r.x.share)} виторгу {r.shareDiff!=null?' · '+pp(r.shareDiff):''}</small>
   <i><b style={{width:Math.max(0,Math.min(100,r.x.share??0))+'%'}}/></i>
  </button>)}</div>
  {up&&down&&<div className="crHint"><b>{up.name}</b> {pp(up.shareDiff)} ({delta(up.x.net-up.y.net)}). <b>{down.name}</b> {pp(down.shareDiff)} ({delta(down.x.net-down.y.net)}). Зміни часток описують структуру продажів. Перехід конкретних гостей між каналами не відстежується.</div>}
  <div className="scroll"><table><thead><tr>{['Канал','Внесок','Δ внеску','На чек','Δ на чек','Чеки','Виторг','Частка','Δ частки','Знижки / виторг','Собівартість','Фудкост','Відрахування','Внесок / виторг'].map(k=><th key={k}>{k}</th>)}</tr></thead>
  <tbody>{list.map(({name,x,y,shareDiff})=><tr key={name}>
   <th><button aria-pressed={selected===name&&!mode} onClick={()=>{pick(name);choose(false)}}>{name}</button></th>
   <td><b>{money(x.contribution)}</b></td><td>{b.length?delta(x.contribution-y.contribution):'—'}</td>
   <td>{money(x.per)}</td><td>{x.per!=null&&y.per!=null?delta(x.per-y.per):'—'}</td>
   <td>{num(x.count)}</td><td>{money(x.net)}</td><td>{percent(x.share)}</td><td>{pp(shareDiff)}</td>
   <td>{percent(rates(x.disc,x.net))}</td><td>{money(x.cost)}</td><td>{percent(x.fc)}</td>
   <td>{name==='Glovo'?money(x.charges):'—'}</td><td>{percent(x.rate)}</td>
  </tr>)}</tbody></table></div>
  <p>Внесок дорівнює виторгу без собівартості та модельних відрахувань. Для решти каналів враховано лише собівартість. Логістика, інші комісії, податки й спільні витрати можуть змінити порівняння. Чеки з нульовим виторгом входять у кількість.</p>
  <details><summary>Модель Glovo · {s.commission}% {s.base==='net'?'після знижок':'до знижок'}</summary>
  <p>Маркетинг {s.marketing}% від виторгу, Prime {money(s.prime)} та пакування {money(s.pack)} на чек, компенсація {s.refund}% знижки. Нуль означає, що стаття не включена. Націнка вказана в ціні продажу.</p></details>
 </section>
 <section className="panel">
  <div className="line"><h2>{mode?'Glovo · за проводками':selected+' · модель'}</h2>
   <div className="seg"><button aria-pressed={!mode} onClick={()=>choose(false)}>Вибраний канал</button>
   <button aria-pressed={mode} disabled={!usable.length} onClick={()=>choose(true)}>Glovo за проводками</button></div></div>
  {mode?<p>Повні місяці з проводками · {usable.length}. Внесок <b>{money(postedTotal)}</b> · на чек <b>{money(postedTotal/ticketCount)}</b>. {compare.length>0&&<>У базі {compare.length} повних міс. із проводками · {money(sum(compare))}.</>}</p>:
  <p>Внесок на чек {money(x.per)}{y.per!=null&&' · у базі '+money(y.per)}. {grain==='week'?'Тиждень від понеділка. ':''}Межі графіка {short(from)} – {short(to)}. Крайні періоди можуть бути неповними.</p>}
  <div className="seg">{(Object.keys(metrics) as Key[]).filter(k=>!mode||k!=='share').map(k=><button key={k} aria-pressed={k===key} onClick={()=>set(k)}>{metrics[k]}</button>)}</div>
  <div className="crChart"><ResponsiveContainer width="100%" height="100%"><BarChart data={columns}>
   <CartesianGrid vertical={false} stroke="#ebe5e0"/><XAxis dataKey="date" tickFormatter={d=>d.length===7?d:short(d)} axisLine={false} tickLine={false} minTickGap={16}/>
   <YAxis width={65} tickFormatter={num} axisLine={false} tickLine={false}/>
   <Tooltip formatter={v=>[units(Number(v)),metrics[key]]} cursor={{fill:'#f5eee8'}}/>
   <ReferenceLine y={0} stroke="#bdaea5"/><Bar dataKey={key} fill={mode?'#78243a':'#16766c'} radius={[5,5,0,0]} maxBarSize={65} animationDuration={320}/>
  </BarChart></ResponsiveContainer></div>
  <div className="scroll crPeriods"><table><thead><tr>{['Період','Виторг','Внесок','На чек','Фудкост',...(mode?[]:['Частка виторгу'])].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>
   {columns.map(x=><tr key={x.date}><th>{x.date}</th><td>{money(x.net)}</td><td>{money(x.contribution)}</td><td>{money(x.per)}</td><td>{percent(x.fc)}</td>{!mode&&<td>{percent(x.share)}</td>}</tr>)}
  </tbody></table></div>
 </section>
 <section className="panel">
  <h2>Glovo · звірка місяців</h2>
  <div className="crHint">Внесок за проводками = виторг Glovo − собівартість − позначені проводки. У цій колонці всі відрахування моделі замінено сумою з обліку. Платіж може охоплювати інші послуги та дати. Різницю з комісією потрібно звірити з актом Glovo.</div>
  {!usable.length&&<p>Для звірки виберіть повний календарний місяць із продажами та проводками Glovo. Пропуск не прирівнюється до нуля.</p>}
  <div className="scroll"><table><thead><tr>{['Місяць','Внесок за проводками','Внесок за моделлю','Δ внеску','Комісія моделі','Проводки','Понад комісію, ±','Проводки / виторг','Виторг','Собівартість'].map(k=><th key={k}>{k}</th>)}</tr></thead>
  <tbody>{months.map(m=><tr key={m.date}>
   <th>{m.date.slice(0,7)}{!m.full?' · частково':m.booked==null?' · немає проводок':m.s.net<=0?' · немає виторгу':''}</th>
   <td><b>{money(m.result)}</b></td><td>{money(m.s.contribution)}</td><td>{m.result!=null?delta(m.result-m.s.contribution):'—'}</td>
   <td>{money(m.s.commission)}</td><td>{money(m.booked)}</td><td>{m.gap!=null?delta(m.gap):'—'}</td><td>{percent(m.rate)}</td>
   <td>{money(m.s.net)}</td><td>{money(m.s.cost)}</td>
  </tr>)}</tbody></table></div>
  <p>Враховано суми зі згадкою Glovo у рахунку, кореспондуючому рахунку або контрагенті за датою проведення. Частка проводок у виторгу може включати інші послуги. Спільні рахунки не розподіляємо. Внесок на чек є середнім за місяць, без прив’язки проводок до окремих замовлень.</p>
 </section>
 </div>
}

