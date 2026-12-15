import React,{useMemo,useState} from 'react'
import {AlertCircle,ChevronDown,Info,Search,TriangleAlert} from 'lucide-react'
import {days,format,group,shift,short,span,summarize,weekday,type Row,type Expense,type Stats} from './economics'
import {isServiceProduct} from './semantic'
import './anomalies.css'

type Props={rows:Row[];base:Row[];tx:Expense[];prevTx:Expense[];from:string;to:string}
type Category='Продажі'|'Години'|'Канали'|'Рентабельність'|'Проведення'|'Якість даних'
type Tier=0|1|2
type Finding={
 category:Category; title:string; tier:Tier; value:string; reason:string; action:string
 channel?:string; score:number; facts:[string,string][]
}
const levels=['У першу чергу','Перевірити','Для огляду']
const money=(v:number|null)=>format(v,'net',true)
const signed=(v:number)=>v>0?'+'+money(v):money(v)
const qty=(v:number)=>v.toLocaleString('uk-UA',{maximumFractionDigits:1})
const pct=(v:number)=>format(v,'rate')
const points=(v:number)=>(v>0?'+':'')+qty(v)+' в.п.'
const change=(a:number,b:number)=>b>0?(a>b?'+':'')+pct((a-b)/b*100):'—'
const beforeAfter=(a:string,b:string)=>b+' → '+a
const median=(values:number[])=>{
 const sorted=[...values].sort((a,b)=>a-b)
 const half=Math.floor(sorted.length/2)
 return (sorted[half]+sorted[Math.floor((sorted.length-1)/2)])/2
}
const dayLabel=(d:string)=>days[weekday(d)]+' '+short(d)+'.'+d.slice(0,4)
const hourLabel=(h:number)=>String(h).padStart(2,'0')+':00'
const channelName=(r:Row)=>r.channel||'Без каналу'
const byNet=(a:Stats,b:Stats)=>a.net-b.net
const salesFacts=(a:Stats,b:Stats):Finding['facts']=>[
 ['Виторг',beforeAfter(money(a.net),money(b.net))],
 ['Чеки',beforeAfter(qty(a.orders||0),qty(b.orders||0))],
 ['Середній чек',beforeAfter(money(a.avg),money(b.avg))]
]
const sum=(rows:Expense[])=>rows.reduce((s,x)=>s+x.value,0)
const byAccount=(rows:Expense[])=>[...group(rows,r=>r.name)].map(([name,list])=>({name,total:sum(list)})).sort((a,b)=>b.total-a.total)
const staff=/персонал|сотрудник|штат/iu
const promo=/акц|промо|promo/iu
const technical=/обслуговуван|service|сервисн|пакуван|конструктор|страва додаток/iu

/** Compare closed business days. Signed changes overlap across dimensions and must not be summed. */
export function inspect({rows,base,tx=[],prevTx=[],from,to}:Props){
 const findings:Finding[]=[]
 const add=(x:Finding)=>findings.push(x)
 const period=span(from,to)
 const current=rows.filter(r=>r.date>=from&&r.date<=to)
 const expenses=tx.filter(r=>r.date>=from&&r.date<=to)
 const daily=group(current,x=>x.date)
 const history=group(base,x=>x.date)
 const a=summarize(current), b=summarize(base)
 const absent:string[]=[]
 for(let d=from;period>0&&d<=to;d=shift(d,1))if(!daily.has(d))absent.push(d)
 const priorDates=[...history.keys()].sort()
 const comparable=!!history.size&&daily.size===history.size&&!absent.length&&span(priorDates[0],priorDates[priorDates.length-1])===history.size
 const weak:string[]=[]
 if(absent.length)add({
  category:'Якість даних',tier:0,score:Infinity,title:'Немає позицій за окремі дні',value:absent.length+' із '+period,
  reason:'Можливі як неробочі дні, так і пропуски завантаження.',action:'Звірити графік роботи та наявність закритих змін у SYRVE.',
  facts:absent.map(d=>[dayLabel(d),'Немає рядків'])
 })
 // Group only complete receipt identifiers. Never sum per-item losses as lost checks.
 const missing=current.filter(x=>!x.receipt)
 if(missing.length)add({category:'Якість даних',tier:0,score:Infinity,title:'Відсутні ідентифікатори чеків',value:qty(missing.length)+' ряд.',
  reason:'Позиції без ключа не можна надійно об’єднати в чеки.',action:'Звірити деталізацію SALES. Аналіз за чеками обмежений.',
  facts:[['Виторг цих позицій',money(summarize(missing).net)]]})
 const receiptGroups=group(current.filter(x=>x.receipt),x=>x.receipt!)
 const negative=[...receiptGroups.values()].map(items=>{
  const s=summarize(items)
  const label=items.every(i=>staff.test(i.dish||''))?'Для персоналу':
   items.every(i=>promo.test(i.dish||''))?'Акційні позиції':'Інші чеки'
  return {items,s,label}
 }).filter(x=>x.s.profit<=-.005)
 if(negative.length){
  const loss=negative.reduce((s,x)=>s+x.s.profit,0)
  for(const [key,receipts] of group(negative,x=>channelName(x.items[0])+' · '+x.label)){
   const total=receipts.reduce((s,x)=>s+x.s.profit,0)
   const other=receipts[0].label==='Інші чеки'
   add({category:'Рентабельність',channel:channelName(receipts[0].items[0]),title:key+' · нижче собівартості',
    tier:other&&total<=-500?0:other?1:2,score:-total,value:money(total),
    reason:'Чеків із від’ємним валовим результатом у цій групі — '+receipts.length+'. За всіма такими чеками закладу — '+money(loss)+'.',
    action:'Звірити акційні ціни та умови харчування персоналу. Позначки визначено за назвами позицій. Комісії та відшкодування не враховано.',
    facts:receipts.sort((x,y)=>x.s.profit-y.s.profit).map(x=>[
     dayLabel(x.items[0].date)+' · '+(x.items[0].hour==null?'Час невідомий':hourLabel(x.items[0].hour))+' · '+[...new Set(x.items.map(r=>r.dish))].join(', '),
     money(x.s.net)+' − '+money(x.s.cost)+' = '+money(x.s.profit)])
   })
  }
 }
 const zero=current.filter(r=>r.dish&&r.cost===0&&r.net>=10&&(r.qty??1)>0&&!technical.test(r.dish||'')&&!isServiceProduct(r.dish||''))
 if(zero.length)add({category:'Якість даних',title:'Товарні позиції з нульовою собівартістю',tier:1,score:summarize(zero).net,
  value:qty(zero.length)+' ряд.',reason:'Виторг відібраних рядків — '+money(summarize(zero).net)+'. Перевірено рядки від 10 ₴, крім типових сервісних позицій.',
  action:'Перевірити калькуляції та списання складників. Для модифікаторів витрати можуть бути у складі основної страви.',
  facts:[...group(zero,x=>[x.dish,x.code].filter(Boolean).join(' · '))].map(([name,list])=>[name,money(summarize(list).net)+' · '+list.length+' ряд.'])
 })
 const channelNow=group(current,channelName),channelBase=group(base,channelName)
 for(const channel of new Set([...channelNow.keys(),...channelBase.keys()])){
  const left=channelNow.get(channel)||[],right=channelBase.get(channel)||[]
  const now=summarize(left),old=summarize(right)
  const n=now.orders||0,p=old.orders||0
  if(!history.size)continue
  if(!n||!p){
   weak.push(channel+' ('+p+' → '+n+')')
   if(comparable&&Math.max(n,p)>=10)add({category:'Канали',channel,tier:1,score:Math.max(now.net,old.net),
    title:channel+' · '+(!n?'немає чеків зараз':'немає чеків у базі'),value:signed(byNet(now,old)),
    reason:'Чеки за періодами · '+p+' → '+n+'. Відносну зміну не обчислюємо.',
    action:'Перевірити доступність каналу та відповідність типів замовлень.',facts:salesFacts(now,old)})
   continue
  }
  const thin=Math.min(n,p)<20
  if(thin)weak.push(channel+' ('+p+' → '+n+')')
  if(comparable&&old.net>0&&Math.max(n,p)>=10&&
   ((Math.abs(byNet(now,old))>=2000&&Math.abs(byNet(now,old)/old.net)>=.2)||Math.abs(n-p)>=Math.max(10,p*.2))){
   const delta=byNet(now,old)
   add({category:'Канали',channel,title:channel+' · зміна продажів',value:signed(delta),
    tier:thin||delta>=0?2:delta<=-10000?0:1,score:Math.abs(delta),
    reason:'Виторг '+change(now.net,old.net)+', чеки '+change(n,p)+'. '+(thin?'Мала вибірка.':''),
    action:'Порівняти кількість чеків, середній чек та режим роботи каналу за днями.',
    facts:[...salesFacts(now,old),['Зміна частки виторгу',a.net>0&&b.net>0?points(100*(now.net/a.net-old.net/b.net)):'—']]})
  }
  if(thin||now.net<=0||old.net<=0)continue
  for(const [k,label,threshold] of [['fc','Фудкост',3],['rate','Знижки до виторгу',2]] as const){
   if(now[k]==null||old[k]==null)continue
   const delta=+(now[k]-old[k]).toFixed(8)
   if(Math.abs(delta)<threshold)continue
   add({category:'Канали',channel,title:channel+' · '+label.toLowerCase(),value:points(delta),
    tier:delta>=2*threshold?0:delta>0?1:2,score:now.net*Math.abs(delta)/100,
    reason:label+' · '+beforeAfter(pct(now[k]),pct(old[k]))+'. У базі '+p+' чеків, у вибраному періоді '+n+'.',
    action:k==='fc'?'Перевірити структуру замовлень, калькуляції та зміну ціни після знижок.':'Перевірити умови акцій і джерело компенсації. Знаменник — виторг після знижок.',
    facts:[...salesFacts(now,old),[k==='fc'?'Собівартість':'Знижки',beforeAfter(money(k==='fc'?now.cost:now.disc),money(k==='fc'?old.cost:old.disc))]]})
  }
 }
 // Preserve weekday effects. Without an external comparison require at least 3 other matching days.
 const dateTotals=[...daily].map(([date,r])=>({date,s:summarize(r)}))
 const references=history.size?[...history].map(([date,r])=>({date,s:summarize(r)})):dateTotals
 let checked=0
 for(const {date,s} of dateTotals){
  const pool=references.filter(x=>x.date!==date&&weekday(x.date)===weekday(date))
  if(!pool.length||(!history.size&&pool.length<3))continue
  const net=median(pool.map(x=>x.s.net)),orders=median(pool.map(x=>x.s.orders||0))
  if(net<=0||orders<10||!s.orders)continue
  checked++
  const dn=s.net-net,dc=s.orders-orders
  if(!(Math.abs(dn)>=Math.max(2000,.3*net)||Math.abs(dc)>=Math.max(10,.3*orders)))continue
  add({category:'Продажі',title:dayLabel(date)+' · зміна за день',value:signed(dn),score:Math.abs(dn),
   tier:pool.length<3||dn>=0?2:dn<=-10000?0:1,
   reason:'Виторг '+change(s.net,net)+', чеки '+change(s.orders,orders)+'. '+(pool.length<3?'Мала база. ':'')+'Медіана для того самого дня тижня за '+pool.length+' дн.',
   action:'Звірити графік, локальні події та доступність каналів. Порівняння не враховує свята.',
   facts:[['Виторг · медіана → факт',beforeAfter(money(s.net),money(net))],['Чеки · медіана → факт',beforeAfter(qty(s.orders),qty(orders))],
    ...pool.map(x=>[dayLabel(x.date),money(x.s.net)+' · чеків '+x.s.orders] as [string,string])]})
 }
 if(comparable){
  const hours=(rs:Row[])=>group(rs.filter(x=>Number.isInteger(x.hour)),x=>hourLabel(x.hour!))
  const oldHours=hours(base),nowHours=hours(current)
  for(const h of new Set([...oldHours.keys(),...nowHours.keys()])){
   const x=summarize(nowHours.get(h)||[]),y=summarize(oldHours.get(h)||[]),delta=byNet(x,y)
   if((y.orders||0)<20||y.net<=0||Math.abs(delta)<Math.max(2000,y.net*.3))continue
   add({category:'Години',title:'Чеки, відкриті о '+h.slice(0,2)+':00–'+h.slice(0,2)+':59',value:signed(delta),score:Math.abs(delta),
    tier:delta>=0||daily.size<3?2:1,reason:'Виторг за годину '+change(x.net,y.net)+'. Чеки '+(y.orders||0)+' → '+(x.orders||0)+'.',
    action:'Звірити розклад і сусідні години. Замовлення віднесено до години відкриття чека, а не видачі.',facts:salesFacts(x,y)})
  }
 }
 const writeoffs=expenses.filter(x=>x.kind==='Списання')
 const was=prevTx.filter(x=>x.kind==='Списання')
 const currentSum=sum(writeoffs),oldSum=sum(was)
 if(comparable&&prevTx.length&&expenses.length&&currentSum-oldSum>=1000&&oldSum>=0&&currentSum>=oldSum*1.5){
  const old=new Map(byAccount(was).map(x=>[x.name,x.total]))
  add({category:'Проведення',tier:currentSum-oldSum>=5000?0:1,title:'Зростання списань закладу',
   value:signed(currentSum-oldSum),score:currentSum-oldSum,reason:beforeAfter(money(currentSum),money(oldSum))+'. За датами проведень TRANSACTIONS.',
   action:'Перевірити документи списань і дати внесення. Пропрацювання меню та псування мають різні причини.',
   facts:byAccount(writeoffs).map(x=>[x.name,beforeAfter(money(x.total),money(old.get(x.name)||0))])})
 }
 const costs=expenses.filter(x=>x.kind==='Витрати')
 const peak=[...group(costs,x=>x.date)].sort((a,b)=>sum(b[1])-sum(a[1]))[0]
 if(peak&&period>=7&&sum(costs)>0&&sum(peak[1])>=Math.max(5000,sum(costs)*.4)){
  add({category:'Проведення',tier:2,title:dayLabel(peak[0])+' · концентрація витрат',value:money(sum(peak[1])),score:sum(peak[1]),
   reason:pct(sum(peak[1])*100/sum(costs))+' витрат EXPENSES за період проведено за одну дату.',
   action:'Перевірити місячні нарахування та сторно. Дата проведення може відрізнятися від дати споживання.',
   facts:byAccount(peak[1]).map(x=>[x.name,money(x.total)])})
 }
 const overlap=priorDates.filter(d=>daily.has(d)).length
 return {findings:findings.sort((x,y)=>x.tier-y.tier||y.score-x.score),weak,checked,comparable,overlap,negative:negative.length,
  channels:[...new Set([...channelNow.keys(),...channelBase.keys()])].sort(),orders:a.orders||0}
}

const icons=[TriangleAlert,AlertCircle,Info]
const categories:Category[]=['Продажі','Години','Канали','Рентабельність','Проведення','Якість даних']

export default function Anomalies(props:Props){
 const {rows,base,tx,prevTx,from,to}=props
 const data=useMemo(()=>inspect(props),[rows,base,tx,prevTx,from,to])
 return <SignalList key={[from,to,base[0]?.date,base.length].join('/')} data={data} period={span(from,to)} hasBase={!!base.length} hasCosts={!!tx?.length}/>
}
function SignalList({data,period,hasBase,hasCosts}:{data:ReturnType<typeof inspect>;period:number;hasBase:boolean;hasCosts:boolean}){
 const {findings,orders,channels,weak,negative,checked,comparable}=data
 const [tier,setTier]=useState(-1)
 const [category,setCategory]=useState('')
 const [channel,setChannel]=useState('')
 const [search,setSearch]=useState('')
 const q=search.toLocaleLowerCase('uk').trim()
 const filtered=findings.filter(f=>(!category||f.category===category)&&(!channel||f.channel===channel)&&
  (!q||[f.title,f.reason,f.action,...f.facts.flat()].join(' ').toLocaleLowerCase('uk').includes(q)))
 const visible=filtered.filter(f=>tier===-1||tier===f.tier)
 return <section className="anomalyLab panel">
  <div className="alHead">
   <div><h3>Сигнали для перевірки</h3>
   <p>Чеків за період — {qty(orders)}, з них нижче собівартості — {qty(negative)}. Зіставлено днів — {checked} із {period}.</p></div>
   <details className="alRules"><summary>Правила та пороги <ChevronDown size={15}/></summary>
    <ul>
     <li>Відхилення визначаються за фіксованими порогами. Це не прогноз. Той самий чек може впливати на різні сигнали, тому суми не додають.</li>
     <li>День порівнюємо з медіаною того самого дня тижня в базі за наявності щонайменше 10 чеків у медіані. Без бази потрібно від 3 інших таких днів у періоді. Поріг — 30% і щонайменше 2 000 ₴ виторгу або 10 чеків. Менше 3 днів у базі — лише для огляду.</li>
     <li>За годиною відкриття — зміна від 30% і 2 000 ₴ при 20 чеках у базі. За каналом — від 20% і 2 000 ₴ або 20% і 10 чеків, також поява чи зникнення каналу з 10+ чеками. Потрібна однакова кількість послідовних днів із продажами. Склад днів тижня може відрізнятися.</li>
     <li>Фудкост — зміна від 3 в.п., знижки до виторгу — від 2 в.п. Беремо виторг після знижок і від 20 чеків на канал в обох періодах. Для часток тривалість періодів може різнитися.</li>
     <li>Валовий результат чека — виторг мінус собівартість усіх позицій до комісій і маркетингових платежів. Розподіл на акції та персонал приблизний, за назвами позицій.</li>
     <li>Зростання списань від 50% і 1 000 ₴ або від 1 000 ₴ при нульовій базі. Концентрація витрат — від 40% і 5 000 ₴ в один день за період від тижня. Проведення показуємо лише по закладу.</li>
     <li>Першочергові перевірки — пропуски дат чи ключів, зменшення виторгу від 10 000 ₴ за день або канал на достатній базі, зростання фудкосту від 6 в.п., знижок від 4 в.п., списань від 5 000 ₴ чи від’ємний результат інших чеків від 500 ₴ у каналі.</li>
    </ul>
   </details>
  </div>
  {(!comparable||weak.length>0||!hasCosts||data.overlap>0)&&<div className="alNote"><Info size={15}/><div>
   {data.overlap>0&&<>Спільних днів у періодах — {data.overlap}. Порівняння частково використовує ті самі чеки. </>}
   {!hasBase?'Немає зовнішньої бази. Для денних змін використовуємо інші дні вибраного періоду. ':!comparable?'Різна тривалість або пропуски днів. Загальні суми каналів, годин і списань не порівнюємо. ':''}
   {weak.length>0&&<>Мало чеків для аналізу часток — {weak.join(', ')}. </>}
   {!hasCosts&&'Немає проведень за період. Витрати не оцінено.'}
  </div></div>}
  <div className="alFilters">
   <label><Search size={15}/><input type="search" aria-label="Пошук у сигналах" placeholder="Назва страви, дата, показник…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <select aria-label="Тип сигналу" value={category} onChange={e=>setCategory(e.target.value)}>
    <option value="">Усі типи сигналів</option>
    {categories.map(c=><option key={c}>{c}</option>)}
   </select>
   <select aria-label="Канал сигналу" value={channel} onChange={e=>setChannel(e.target.value)}>
    <option value="">Увесь заклад</option>
    {channels.map(c=><option key={c}>{c}</option>)}
   </select>
  </div>
  {channel&&<p>Тільки сигнали, прив’язані до каналу. Загальні сигнали закладу приховано.</p>}
  <div className="alTiers">
   {['Усі',...levels].map((label,i)=><button key={label} onClick={()=>setTier(i-1)} aria-pressed={tier===i-1}>
    {label} <b>{i?filtered.filter(f=>f.tier===i-1).length:filtered.length}</b>
   </button>)}
  </div>
  {!visible.length&&<p role="status">{findings.length?'За цими фільтрами сигналів немає.':'У доступних даних відхилень за вибраними порогами не виявлено.'}
   {(tier!==-1||category||channel||search)&&<button className="alReset" onClick={()=>{setTier(-1);setCategory('');setSearch('');setChannel('')}}>Скинути фільтри</button>}</p>}
  {visible.map(f=>{
   const Icon=icons[f.tier]
   return <details key={f.category+f.title} className="alItem" data-priority={f.tier}>
    <summary>
     <span className="alIcon" title={levels[f.tier]}><Icon aria-label={levels[f.tier]} size={18}/></span>
     <span className="alText"><small>{f.category} · {levels[f.tier]}</small><strong>{f.title}</strong><span>{f.reason}</span></span>
     <b>{f.value}</b><ChevronDown size={17}/>
    </summary>
    <div className="alBody">
     <p>{f.action}</p>
     <dl tabIndex={0} aria-label="Деталі сигналу">{f.facts.map(([name,value],idx)=><div key={idx}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </div>
   </details>
  })}
 </section>
}

