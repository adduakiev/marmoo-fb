import React, {useMemo, useState} from 'react'
import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine} from 'recharts'
import {format, grainLabel, group, rates, short, type Row, type Expense} from './economics'
import './lossReport.css'

const sections = {
  waste: 'Списання',
  inventory: 'Інвентаризація',
  glovo: 'Звірка Glovo'
}
type Section = keyof typeof sections
type Props = { rows: Row[]; base: Row[]; tx: Expense[]; prevTx: Expense[]; grain: string; setGrain?: (v:string)=>void }
const direct = 'Позначено Glovo'
const general = 'Агрегатори без прив’язки'
const marketing = 'Маркетинг закладу'
const indirect = 'Інші спільні статті'
const categories = {
  waste: ['Списання'],
  inventory: ['Нестача', 'Надлишок'],
  glovo: [direct, general, marketing, indirect]
}
const colors = ['#711d32','#19736c','#c0763d','#8894ad']
const money = (v:number|null) => format(v, 'net', true)
const total = (arr:Expense[]) => arr.reduce((n,x)=>n+x.value,0)
const revenue = (arr:Row[]) => arr.reduce((n,x)=>n+x.net,0)
const delta = (a:number|null,b:number|null) => a==null || b==null ? '—' : (a-b>=.005?'+':'')+money(a-b)
const value = (arr:Expense[]) => arr.length ? total(arr) : null
const stamp = (d:string) => short(d)+'.'+d.slice(0,4)

type Entry=Expense & {bucket:string}
const accountId=(x:Entry)=>x.bucket+'\u0000'+x.name

function classify(x:Expense,section:Section) {
  const n=x.name
  if(section==='waste')return x.kind==='Списання' || /списан/iu.test(n) ? 'Списання' : ''
  if(section==='inventory'){
    if(!/інвентар|инвентар/iu.test(n))return ''
    return /недостач|нестач/iu.test(n)?'Нестача':/излиш|надлиш/iu.test(n)?'Надлишок':''
  }
  if(/glovo|глово/iu.test(n))return indirect
  if(/агрегатор/iu.test(n))return general
  if(/маркетинг|реклам|объявления в интернете|оголошення в інтернеті/iu.test(n))return marketing
  if(/эквайр|еквайр|упаковоч|пакувальн/iu.test(n))return indirect
  return ''
}

// Glovo is a subset of the account total, never an extra expense.
function entries(list:Expense[],section:Section){
  const out:Entry[]=[]
  for(const x of list){
    const bucket=classify(x,section)
    if(section!=='glovo'){
      if(bucket)out.push({...x,bucket})
      continue
    }
    const named=/(?:^|[^\p{L}])(?:glovo|глово)(?:$|[^\p{L}])/iu.test(x.name)
      && !/bolt|болт|uber|убер|інші|другие|wolt|ракета/iu.test(x.name)
    const tagged=x.glovo??(named?x.value:0)
    if(tagged)out.push({...x,bucket:direct,value:tagged})
    const rest=x.value-tagged
    if(Math.abs(rest)>=.005 && (bucket||tagged))out.push({...x,bucket:bucket||indirect,value:rest})
  }
  return out
}

export default function LossReport({rows,base,tx=[],prevTx=[],grain,setGrain}:Props){
  const [section,choose]=useState<Section>('waste')
  const [article,pick]=useState('')
  const [local,setLocal]=useState({source:grain,chosen:grain})
  const unit=setGrain||local.source!==grain ? grain : local.chosen
  const kinds=categories[section]
  const glovo=section==='glovo', waste=section==='waste'
  const current=entries(tx,section)
  const prior=entries(prevTx,section)
  const accounts=group(current,accountId), prevAccounts=group(prior,accountId)
  const ranked=[...new Set([...accounts.keys(),...prevAccounts.keys()])].map(id=>{
    const a=accounts.get(id)||[],b=prevAccounts.get(id)||[],item=a[0]||b[0]
    return {id,name:item.name,now:value(a),before:value(b),type:item.bucket,dates:new Set(a.map(x=>x.date)).size}
  }).sort((a,b)=>(glovo?kinds.indexOf(a.type)-kinds.indexOf(b.type):0)||Math.abs(b.now??0)-Math.abs(a.now??0))
  const selected=accounts.has(article)?article:''
  const active=selected ? accounts.get(selected)! : current
  const detail=[...active].sort((a,b)=>b.date.localeCompare(a.date)||Math.abs(b.value)-Math.abs(a.value))
  const timeline=useMemo(()=>new Set(rows.map(x=>grainLabel(x.date,unit))),[rows,unit])
  const periods=group(active,x=>grainLabel(x.date,unit))
  const chart=[...new Set([...timeline.keys(),...tx.map(x=>grainLabel(x.date,unit))])].sort().map(date=>{
    const items=periods.get(date)||[]
    const record:Record<string,number|string|null>={date}
    kinds.forEach((k,i)=>{record['v'+i]=value(items.filter(x=>x.bucket===k))})
    return record
  })
  const cards=kinds.map(k=>({label:k,now:value(current.filter(x=>x.bucket===k)),before:value(prior.filter(x=>x.bucket===k))}))
  const leader=ranked.find(x=>x.now!==null)
  const peak=[...active].sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))[0]
  const net=useMemo(()=>revenue(rows),[rows]),priorNet=useMemo(()=>revenue(base),[base])
  const ratio=(arr:Expense[],sales:number)=>format(arr.length&&sales>0?rates(total(arr),sales):null,'rate')
  const overall=total(current)
  return <div className="lossReport">
    <section className="panel">
      <div className="line">
        <h2>Втрати й звірка витрат</h2>
        <div className="seg">{(Object.keys(sections) as Section[]).map(k=><button key={k} aria-pressed={k===section} onClick={()=>{choose(k);pick('')}}>{sections[k]}</button>)}</div>
      </div>
      <p>{glovo?'Усі суми взято з рахунків закладу за датою проведення. Виділяємо суму зі згадкою Glovo в назві рахунку, кореспондуючому рахунку чи контрагенті. Решту за цими рахунками й спільні статті показуємо окремо. Жодну з цих сум не розподіляємо між чеками.':
        waste?'Списання за рахунками Syrve у всьому закладі. Проробки й дегустації включено, тому не всю суму можна заощадити. Результати інвентаризації показано окремо.':
        'Суми збережено зі знаком обліку. Надлишок зменшує сальдо інвентаризації. Ці відхилення не додаємо до списань.'}</p>
      <div className="lossCards">
        {cards.map(({label,now,before},i)=><div key={label}>
          <span><i style={{background:colors[i]}}/>{label}</span>
          <strong>{money(now)}</strong>
          <small>База {money(before)} · Δ {delta(now,before)}</small>
        </div>)}
        {waste?<><div><span>Частка у виторгу</span><strong>{ratio(current,net)}</strong><small>База {ratio(prior,priorNet)}</small></div>
          <div><span>Найбільша стаття</span><strong>{money(leader?.now??null)}</strong><small>{leader?.name||'Немає записів'}</small></div></>:
          !glovo&&<div><span>Сальдо</span><strong>{money(value(current))}</strong><small>База {money(value(prior))} · Δ {delta(value(current),value(prior))}</small></div>}
      </div>
      {glovo&&<div className="lossInfo"><b>{cards[0].now===null?'У завантажених записах немає окремої позначки Glovo. Це не означає нульових витрат.':'Позначена сума може включати платежі за кілька днів продажів.'}</b> Для звірки потрібен звіт партнера з комісіями й оплатою акцій за відповідний період продажів. Ставка 23% — припущення моделі. Надбавку 20% до меню повторно не додаємо.</div>}
      <p>База — період порівняння. Риска означає відсутність записів або даних для розрахунку. Зміна в гривнях показана лише за наявності обох сум.</p>
    </section>
    {!tx.length&&<div className="panel">За вибраний період немає даних бухгалтерського обліку.</div>}
    {ranked.length>0&&<section className="panel">
      <div className="line"><h2>{glovo?'Рахунки для перевірки':'Структура за статтями'}</h2>
        {selected&&<button className="lossReset" onClick={()=>pick('')}>Усі статті ×</button>}</div>
      <p>Оберіть назву рахунку, щоб побачити його динаміку та дати нижче. Назви збережено як у Syrve.</p>
      <div className="scroll"><table><thead><tr><th>Рахунок</th>{!waste&&<th>Група</th>}<th>Сума</th>{waste&&<th>Частка</th>}<th>База</th><th>Зміна</th><th>Днів із записами</th></tr></thead>
      <tbody>{ranked.map(x=><tr key={x.id}>
        <th>{x.now==null?x.name:<button aria-pressed={selected===x.id} onClick={()=>pick(selected===x.id?'':x.id)}>{x.name}</button>}</th>
        {!waste&&<td><i style={{background:colors[kinds.indexOf(x.type)]}}/>{x.type}</td>}
        <td>{money(x.now)}</td>{waste&&<td>{format(x.now==null?null:rates(x.now,overall),'rate')}</td>}
        <td>{money(x.before)}</td><td>{delta(x.now,x.before)}</td><td>{x.dates||'—'}</td>
      </tr>)}</tbody></table></div>
    </section>}
    {active.length?<><section className="panel">
      <div className="line"><h2>{selected?peak.name+(glovo?' · '+peak.bucket:''):sections[section]} · ₴</h2>
      <div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([key,label])=>
        <button key={key} aria-pressed={unit===key} onClick={()=>setGrain?setGrain(key):setLocal({source:grain,chosen:key})}>{label}</button>)}</div></div>
      <p>{unit==='week'?'Тиждень починається в понеділок. ':''}{unit!=='day'?'Крайні інтервали обмежено вибраними датами. ':''}Порожній інтервал означає відсутність проведень у вибірці.</p>
      <div className="lossPlot"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={chart} stackOffset="sign" margin={{top:8,right:12,bottom:0,left:0}}>
          <CartesianGrid vertical={false} stroke="#ece8e5"/>
          <XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={18} tickFormatter={d=>unit==='month'?d:short(d)}/>
          <YAxis width={68} axisLine={false} tickLine={false} tickFormatter={v=>v.toLocaleString('uk-UA',{notation:'compact'})}/>
          <ReferenceLine y={0} stroke="#c3b9b9"/>
          <Tooltip cursor={{fill:'#f4f0ec'}} formatter={v=>money(Number(v))}/>
          {kinds.map((k,i)=><Bar key={k} dataKey={'v'+i} name={k} stackId="loss" maxBarSize={54} fill={colors[i]} isAnimationActive={false}/>)}
        </BarChart>
      </ResponsiveContainer></div>
      <div className="lossInfo">Найбільша денна сума за модулем <b>{money(peak.value)} · {stamp(peak.date)}</b> · {peak.name}{glovo&&' · '+peak.bucket}</div>
    </section>
    <section className="panel"><div className="line"><h2>Проведення за датами</h2><span>{detail.length} рядків</span></div>
      <p>Рядок показує суму за день і рахунком. Дата обліку може відрізнятися від дати продажу.</p>
      <div className="scroll lossDetail"><table><thead><tr><th>Дата</th><th>Рахунок</th>{glovo&&<th>Група</th>}<th>Сума</th></tr></thead>
      <tbody>{detail.map((x,i)=><tr key={i}><th>{stamp(x.date)}</th><td>{x.name}</td>{glovo&&<td>{x.bucket}</td>}<td>{money(x.value)}</td></tr>)}</tbody></table></div>
    </section></>:!!tx.length&&<div className="panel">За вибраний період немає проведень у цій групі.</div>}
  </div>
}
