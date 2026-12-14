import React,{useEffect,useMemo,useState} from 'react'
import {Download,ChevronRight,ChevronDown} from 'lucide-react'
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid,ReferenceLine} from 'recharts'
import {defaults,receipts,totals,type Scenario,type Receipt} from './receiptEconomics'
import {format,grainLabel,group,short,monthEnd,monthStart,rates,type Row,type Expense} from './economics'

const cash=(v:number)=>format(Math.abs(v)<.005?0:v,'net',true)
const num=(v:number)=>format(Math.abs(v)<.005?0:v,'qty',true)
const percent=(v:number|null)=>format(v,'fc')
const label=(r:Receipt)=>'№'+(r.rows[0].orderNum??r.id.split(':')[1])
const time=(r:Receipt)=>r.rows[0].openTime||String(r.hour).padStart(2,'0')+' год'
const saved='marmoo.glovo.model.v1'
function scenario(){
 try{
  const s=JSON.parse(sessionStorage.getItem(saved)||'null')
  if(s&&['gross','net'].includes(s.base)&&['commission','marketing','prime','pack','refund'].every(k=>Number.isFinite(s[k])&&s[k]>=0&&s[k]<=100000))return s as Scenario
 }catch{}
 return defaults
}
function exportChecks(list:Receipt[],name:string,s:Scenario){
 const field=(v:unknown)=>'"'+(typeof v==='number'?v.toFixed(2).replace('.',','):String(v).replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""'))+'"'
 const csv=[['Дата','Відкрито','Чек','Канал','До знижок','Знижки','Виторг','Собівартість','Комісія (модель)','Маркетинг (модель)','Інші (модель)','Компенсація (модель)','Внесок','Ознаки','Glovo %','База комісії','Маркетинг %','Prime ₴','Пакування ₴','Компенсація %'],...list.map(r=>[r.date,time(r),label(r),r.channel,r.gross,r.disc,r.net,r.cost,r.commission,r.marketing,r.other,r.refund,r.contribution,r.flags.join(', '),s.commission,s.base,s.marketing,s.prime,s.pack,s.refund])].map(line=>line.map(field).join(';')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}))
 a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function Basket({r}:{r:Receipt}){
 const extra=r.rows.reduce((n,v)=>n+(v.extra||0),0)
 return <div className="rc-detail">
 <strong>{label(r)} · {r.date} · {time(r)} · {r.channel}</strong>
 <div className="scroll"><table><thead><tr>{['Страва','Код','Кількість','До знижок','Знижка','Виторг','Собівартість','Валовий результат'].map(s=><th key={s}>{s}</th>)}</tr></thead>
 <tbody>{r.rows.map((x,i)=><tr key={i}><td>{x.dish}</td><td>{x.code}</td><td>{num(x.qty)} {x.unit}</td><td>{cash(x.gross)}</td><td>{cash(x.disc)}</td><td>{cash(x.net)}</td><td>{cash(x.cost)}</td><td className={x.cost>x.net?'minus':''}>{cash(x.net-x.cost)}</td></tr>)}</tbody></table></div>
 <p>До знижок {cash(r.gross)} − знижки {cash(r.disc)} + надбавки {cash(extra)} = {cash(r.net)}</p>
 <p>Виторг {cash(r.net)} − собівартість {cash(r.cost)}{r.channel==='Glovo'&&<> − комісія {cash(r.commission)} − маркетинг {cash(r.marketing)} − інші {cash(r.other)} + компенсація {cash(r.refund)}</>} = <b>внесок {cash(r.contribution)}</b></p>
 {r.flags.length>0&&<p className="notice">{r.flags.join(' · ')}</p>}
 </div>
}
const fields=[['commission','Комісія, %'],['marketing','Маркетинг, % виторгу'],['prime','Prime, ₴ / чек у середньому'],['pack','Додаткове пакування, ₴ / чек'],['refund','Компенсація знижки, %']] as const
const metrics={contribution:'Внесок',per:'Внесок на чек',rate:'Частка внеску',net:'Виторг',count:'Чеки',negative:'Від’ємні чеки'}
function stats(rs:Receipt[]){const t=totals(rs);return {...t,per:t.count?t.contribution/t.count:null}}
type Key=keyof typeof metrics
const show=(v:number,k:Key)=>v==null?'—':k==='rate'?percent(v):['negative','count'].includes(k)?num(v):cash(v)
type Props={rows:Row[];base:Row[];tx:Expense[];glovo:boolean;grain:string;from:string;to:string}
export default function ReceiptReport({rows,base,tx,glovo,grain,from,to}:Props){
 const [s,set]=useState<Scenario>(scenario)
 const [query,search]=useState(''),[filter,pick]=useState('all'),[metric,select]=useState<Key>('contribution')
 const [sort,order]=useState('date'),[page,go]=useState(0),[active,open]=useState('')
 useEffect(()=>{try{sessionStorage.setItem(saved,JSON.stringify(s))}catch{}},[s])
 const [all,before]=useMemo(()=>[receipts(rows,s),receipts(base,s)],[rows,base,s])
 const [list,old]=useMemo(()=>{
  const q=query.trim().toLocaleLowerCase('uk')
  const pass=(r:Receipt)=>(filter==='all'||(filter==='neg'&&r.contribution<0)||(filter==='zero'&&r.net===0)||(filter==='flags'&&r.flags.length)||(filter==='promo'&&r.disc>0)||(filter==='below'&&r.rows.some(x=>x.cost>x.net)))&&(!q||[r.date,label(r),r.channel,...r.rows.flatMap(x=>[x.code,x.dish,x.family,x.category])].some(v=>v?.toLowerCase().includes(q)))
  return [all.filter(pass),before.filter(pass)]
 },[all,before,query,filter])
 const sorted=useMemo(()=>[...list].sort((a,b)=>sort==='date'?b.date.localeCompare(a.date)||time(b).localeCompare(time(a)):sort==='low'?a.contribution-b.contribution:sort==='high'?b.contribution-a.contribution:b[sort]-a[sort]),[list,sort])
 const t=stats(list),p=stats(old)
 const pages=Math.max(1,Math.ceil(list.length/20)),current=Math.min(page,pages-1)
 const reset=()=>{go(0);open('')}
 useEffect(reset,[rows,sort,filter,query])
 const chart=Array.from(group(list,r=>grainLabel(r.date,grain)),([key,rs])=>({key,...stats(rs)})).sort((a,b)=>a.key.localeCompare(b.key))
 const fee=s.commission/100,mkt=s.marketing/100
 const payout=120*(1-fee-mkt)-s.pack-s.prime
 const ledger=tx.filter(x=>x.glovo)
 const months=glovo?Array.from(new Set([...all,...ledger].map(x=>monthStart(x.date)))).sort().reverse().map(m=>{
  const sales=totals(all.filter(r=>monthStart(r.date)===m))
  const posted=ledger.filter(x=>monthStart(x.date)===m)
  const booked=posted.reduce((a,x)=>a+x.glovo,0)
  const complete=m>=from&&monthEnd(m)<=to
  return {m,complete,sales,booked,available:complete&&posted.length>0&&sales.net>0,posted:posted.length>0}
 }):[]
 return <div className="rc">
 <section className="panel rc-filter">
 <label className="ff">Пошук по всьому чеку<input type="search" placeholder="Номер, дата, страва, артикул або група" value={query} onChange={e=>search(e.target.value)}/></label>
 <label className="ff">Вибірка<select value={filter} onChange={e=>pick(e.target.value)}>
 <option value="all">Усі чеки</option><option value="neg">Від’ємний внесок</option><option value="below">Є позиція нижче собівартості</option><option value="promo">Є знижка</option><option value="zero">Нульовий виторг</option><option value="flags">З позначками</option></select></label>
 <button onClick={()=>{search('');pick('all')}} disabled={!query&&filter==='all'}>Очистити</button>
 </section>
 <div className="kpis">{(Object.keys(metrics) as Key[]).map(k=><button key={k} aria-pressed={metric===k} onClick={()=>select(k)}>
 <span>{metrics[k]}</span><strong>{show(t[k],k)}</strong><small>{p.count&&p[k]!=null&&t[k]!=null?<>Δ {((t[k]>p[k]?'+':'')+(k==='rate'?num(t[k]-p[k])+' в. п.':show(t[k]-p[k],k)))}</>:'Без бази'}</small></button>)}</div>
 <div className="charts">
 <section className="panel"><div className="line"><h2>{metrics[metric]} · динаміка</h2><small>{num(list.length)} із {num(all.length)} чеків</small></div>
 {chart.length?<div style={{height:240,marginTop:14}}><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{top:12,right:4,left:0,bottom:0}}>
 <CartesianGrid vertical={false} stroke="#ede6e3"/><XAxis dataKey="key" tickFormatter={d=>grain==='month'?d:short(d)} tickLine={false} axisLine={false} minTickGap={12} fontSize={11}/>
 <YAxis width={64} tickFormatter={num} axisLine={false} tickLine={false} fontSize={11}/><Tooltip cursor={{fill:'#f4efea'}} formatter={v=>[show(Number(v),metric),metrics[metric]]}/>
 <ReferenceLine y={0} stroke="#dbcfcb"/><Bar dataKey={metric} fill={metric==='negative'?'#b94331':'#147965'} radius={[5,5,0,0]} maxBarSize={58} animationDuration={400}/></BarChart></ResponsiveContainer></div>:<p>Чеків за цими умовами немає.</p>}
 <small>На графіку лише періоди з чеками. Тиждень починається в понеділок. Нульові чеки входять у кількість.</small>
 </section>
 <section className="panel rc-water"><h2>Від виторгу до внеску</h2>
 {([['Виторг після знижок',t.net],['Собівартість',-t.cost],['Glovo · комісія '+s.commission+'%',-t.commission],['Маркетинг та інші',-t.marketing-t.other],['Компенсація',t.refund],['Внесок',t.contribution]] as const).map(([label,v])=><div className="line" key={label}><span>{label}</span><b>{cash(v)}</b></div>)}
 <small>Частка внеску = внесок / виторг. Результат до оренди, зарплат, податків та неврахованих витрат каналів. Для Glovo відрахування розрахункові. Для решти каналів враховано тільки собівартість.</small></section>
 </div>
 <section className="panel">
 <details open={glovo}><summary>Умови Glovo · {s.commission}% {s.base==='net'?'після знижок':'до знижок'} · змінити сценарій</summary>
 <p>Ціна з меню Glovo вже у виторгу SYRVE. За націнки 20% страва за 100 ₴ коштує 120 ₴. Комісія складе {cash(120*fee)}. Після всіх заданих платежів залишиться <b>{cash(payout)}</b> до собівартості, якщо це єдина страва в чеку без знижок. {fee+mkt<1&&<>Для виплати 100 ₴ потрібна націнка {percent((100+s.prime+s.pack)/(1-fee-mkt)-100)}.</>}</p>
 <div className="rc-form">
 <label className="ff">База комісії<select value={s.base} onChange={e=>set({...s,base:e.target.value as Scenario['base']})}><option value="net">Після знижок</option><option value="gross">До знижок</option></select></label>
 {fields.map(([k,name])=><label className="ff" key={k}>{name}<input type="number" min={0} step="any" max={['prime','pack'].includes(k)?100000:100} value={s[k]} onFocus={e=>e.target.select()} onChange={e=>set({...s,[k]:Math.min(+e.target.max,Math.max(0,+e.target.value))})}/></label>)}
 </div>
 <p>Ставки зберігаються у цій вкладці. Нуль означає, що витрату чи компенсацію не враховано. Вводьте тільки суми, які ще не увійшли до собівартості чи виторгу.</p>
 <button onClick={()=>set(defaults)}>Повернути початкові умови</button></details>
 {glovo&&<div className="rc-ledger"><b>Облік SYRVE за весь вибраний період · {ledger.length?cash(ledger.reduce((a,x)=>a+x.glovo,0)):'проводок з позначкою Glovo немає'}</b>
 {ledger.map((x,i)=><div className="line" key={i}><span>{short(x.date)} · {x.name}</span><b>{cash(x.glovo)}</b></div>)}
 <small>За датами проводок з ознакою Glovo. Без фільтрів чека. Період розрахунків потрібно звірити з актом. Ці суми повторно не віднімаємо.</small>
 <h3>Помісячна звірка з моделлю</h3>
 <div className="scroll"><table><thead><tr>{['Місяць','Виторг','Комісія за моделлю','Проведено Glovo','Проводки / виторг','Різниця з комісією'].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{months.map(({m,complete,sales,booked,available,posted})=><tr key={m}><td>{m.slice(0,7)}{!complete&&' · частково'}</td><td>{cash(sales.net)}</td><td>{cash(sales.commission)}</td><td>{posted?cash(booked):'—'}</td><td>{available?percent(rates(booked,sales.net)):'—'}</td><td>{available?cash(booked-sales.commission):'—'}</td></tr>)}</tbody></table></div>
 <small>Порівнюємо тільки повні календарні місяці з проводками та виторгом. У моделі тут лише комісія за вибраною ставкою й базою. Проводки можуть стосуватися інших періодів і послуг. Їхня частка у виторгу не є тарифом Glovo.</small></div>}
 </section>
 {!glovo&&list.length>0&&<section className="panel"><h2>Внесок за каналами</h2><div className="scroll"><table><thead><tr>{['Канал','Чеки','Виторг','Собівартість','Знижки','Внесок','На чек','Частка внеску','Від’ємні'].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>
 {Array.from(group(list,r=>r.channel),([channel,rs])=>({channel,...stats(rs)})).sort((a,b)=>b.net-a.net).map(x=><tr key={x.channel}><td>{x.channel}</td><td>{x.count}</td><td>{cash(x.net)}</td><td>{cash(x.cost)}</td><td>{cash(x.disc)}</td><td>{cash(x.contribution)}</td><td>{cash(x.per)}</td><td>{percent(x.rate)}</td><td>{x.negative}</td></tr>)}</tbody></table></div></section>}
 <section className="panel rc-log"><div className="line"><h2>Чеки · {num(t.count)}</h2>
 <select aria-label="Сортування чеків" value={sort} onChange={e=>order(e.target.value)}><option value="date">Нові спочатку</option><option value="low">Найменший внесок</option><option value="high">Найбільший внесок</option><option value="disc">Найбільша знижка</option><option value="net">Найбільший виторг</option></select>
 <button disabled={!list.length} onClick={()=>exportChecks(sorted,'Marmoo_'+from+'_'+to,s)}><Download size={15}/> CSV</button></div>
 <p>Виберіть чек, щоб переглянути всі позиції. {t.negative>0&&<button onClick={()=>pick('neg')}>Від’ємні чеки · {t.negative} на −{cash(t.loss)}</button>}</p>
 <div className="scroll"><table><thead><tr>{['Чек','Канал','Внесок','Виторг','Собівартість','Знижка','Комісія','Інші мінус компенсація'].map(v=><th key={v}>{v}</th>)}</tr></thead>
 <tbody>{sorted.slice(current*20,current*20+20).map(r=><React.Fragment key={r.id}>
 <tr className="rc-row" onClick={()=>open(active===r.id?'':r.id)}><td><button aria-expanded={active===r.id}>{active===r.id?<ChevronDown size={15}/>:<ChevronRight size={15}/>}{label(r)} · {short(r.date)} {time(r)}</button></td><td>{r.channel}</td><td className={r.contribution<0?'minus':''}><b>{cash(r.contribution)}</b></td><td>{cash(r.net)}</td><td>{cash(r.cost)}</td><td>{cash(r.disc)}</td><td>{cash(r.commission)}</td><td>{cash(r.other+r.marketing-r.refund)}</td></tr>
 {active===r.id&&<tr><td className="rc-full" colSpan={8}><Basket r={r}/></td></tr>}</React.Fragment>)}</tbody></table></div>
 {!list.length&&<p>Немає чеків за вибраними умовами.</p>}
 {pages>1&&<div className="line rc-page"><button disabled={current===0} onClick={()=>go(current-1)}>Назад</button>{current+1} / {pages}<button disabled={current===pages-1} onClick={()=>go(current+1)}>Далі</button></div>}
 </section></div>
}



