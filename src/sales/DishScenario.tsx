import React,{useMemo,useState} from 'react'
import {ResponsiveContainer,LineChart,Line,CartesianGrid,XAxis,YAxis,Tooltip} from 'recharts'
import {format,grainLabel,group,rates,short,summarize,type Row} from './economics'
import {family,lookup} from './dishCatalog'
import {Variants} from './DishGroups'
import {eligible} from './MenuLab'
import './dishScenario.css'

const money=(n:number|null)=>format(n,'net',true)
const percent=(n:number|null)=>format(n,'margin')
const num=(n:number)=>format(n,'qty')
const sign=(n:number)=>n>.00499?'+':''
const delta=(n:number)=>sign(n)+money(Math.abs(n)<.005?0:n)
const pp=(n:number)=>sign(n)+num(Math.abs(n)<.005?0:n)+' в. п.'
const category=(r:Row)=>r.category||'Без групи'
const key=(r:Row)=>JSON.stringify([category(r),r.unit,family(r)])
type Props={rows:Row[];base:Row[];grain:string}

function values(qty:number,price:number,cost:number){
 const net=price*qty,profit=(price-cost)*qty
 return {qty,price,cost,net,profit,margin:rates(price-cost,price),fc:rates(cost,price)}
}
function actual(lines:Row[]){
 const {qty,net,cost}=summarize(lines)
 return values(qty,net/qty,cost/qty)
}
export function project(v:ReturnType<typeof values>,price:number,cost:number,volume:number,target:number){
 const next=values(v.qty*(1+volume/100),v.price*(1+price/100),v.cost*(1+cost/100))
 const required=target>0&&target<=100&&next.cost>0?next.cost*100/target:null
 return {next,required}
}
export function dishes(rows:Row[],base:Row[]){
 const old=group(base.filter(eligible),key)
 return Array.from(group(rows.filter(eligible),key),([id,list])=>{
  const first=list[0],now=actual(list),prev=old.get(id)||[],before=prev.length?actual(prev):null
  const missing=[...list,...prev].some(r=>r.cost<=0)
  // Volume at previous unit profit. Price and cost at current volume.
  const change=before?{
   price:(now.price-before.price)*now.qty,
   cost:(before.cost-now.cost)*now.qty,
   volume:(now.qty-before.qty)*(before.price-before.cost),
   total:now.profit-before.profit
  }:null
  return {id,name:family(first),cat:category(first),list,prev,now,before,change,missing}
 }).sort((a,b)=>b.now.net-a.now.net)
}
type Dish=ReturnType<typeof dishes>[number]
const adjustments=[['price','Ціна після знижок, %'],['cost','Собівартість, %'],['volume','Кількість, %'],['target','Цільовий фудкост, %']] as const
const original={price:'0',cost:'0',volume:'0',target:'35'}
function Simulator({v}:{v:Dish['now']}){
 const [inputs,set]=useState(original)
 const ok=adjustments.every(([k])=>inputs[k]!==''&&+inputs[k]>(k==='target'?0:-100)&&+inputs[k]<=(k==='target'?100:1000))
 const {next,required}=project(v,+inputs.price,+inputs.cost,+inputs.volume,+inputs.target)
 return <section className="panel">
 <div className="line"><h2>Як зміниться валовий прибуток</h2><button onClick={()=>set(original)}>Скинути сценарій</button></div>
 <p>Задайте зміни відносно факту за вибраний період. Кількість змінюється лише за вашим припущенням. Склад продажів і пропорції артикулів сталі.</p>
 <div className="ds-grid">{adjustments.map(([k,label])=><label className="ff" key={k}>{label}<input type="number" step="any" value={inputs[k]} onFocus={e=>e.target.select()} onChange={e=>set({...inputs,[k]:e.target.value})}/></label>)}</div>
 {!ok?<p role="alert">Задайте зміну понад −100% і до 1 000%, а цільовий фудкост понад 0% і до 100%.</p>:<>
 <div className="ds-grid ds-project" aria-live="polite">
 <div>Валовий прибуток<strong>{money(next.profit)}</strong><small>Зміна {delta(next.profit-v.profit)}</small></div>
 <div>Фудкост<strong>{percent(next.fc)}</strong><small>Зміна {pp(next.fc-v.fc)}</small></div>
 <div>Ціна для цільового фудкосту<strong>{money(required)}</strong><small>{required?'До факту '+delta(required-v.price):'Немає собівартості'}</small></div>
 <div>Виторг<strong>{money(next.net)}</strong><small>Зміна {delta(next.net-v.net)}</small></div>
 </div>
 <p>У сценарії {num(next.qty)} од. за {money(next.price)} після знижок при собівартості {money(next.cost)} за од. Цільова ціна розрахована окремо за новою собівартістю. Початкові 35% є прикладом для моделювання.</p>
 </>}
 </section>
}
const chartKeys={cost:'Собівартість / од.',price:'Ціна / од.',margin:'Маржа'}
function Trend({list,grain}:{list:Row[];grain:string}){
 const [metric,set]=useState<keyof typeof chartKeys>('cost')
 const points=useMemo(()=>Array.from(group(list,r=>grainLabel(r.date,grain)),([date,lines])=>({date,...actual(lines)})).sort((a,b)=>a.date.localeCompare(b.date)),[list,grain])
 return <section className="panel">
 <div className="line"><h2>Динаміка страви</h2><div className="seg">{(Object.keys(chartKeys) as (keyof typeof chartKeys)[]).map(k=><button key={k} aria-pressed={metric===k} onClick={()=>set(k)}>{chartKeys[k]}</button>)}</div></div>
 <div style={{height:220,marginTop:16}}><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{top:8,bottom:0,right:15,left:0}}>
 <CartesianGrid vertical={false} stroke="#ebe4df"/><XAxis dataKey="date" tickFormatter={d=>grain==='month'?d:short(d)} fontSize={11} axisLine={false} tickLine={false} minTickGap={12}/>
 <YAxis width={60} fontSize={11} axisLine={false} tickLine={false} domain={['auto','auto']} tickFormatter={n=>metric==='margin'?percent(n):num(n)}/>
 <Tooltip formatter={v=>[metric==='margin'?percent(Number(v)):money(Number(v)),chartKeys[metric]]}/>
 <Line dataKey={metric} type="linear" stroke="#15756c" strokeWidth={2.5} dot={points.length<25} animationDuration={350}/>
 </LineChart></ResponsiveContainer></div>
 <details><summary>Періоди з продажами · {points.length}</summary><p>Тижні позначені понеділком. Крайні періоди обмежені вибраними датами.</p>
 <div className="scroll"><table><thead><tr>{['Період','Кількість','Ціна / од.','Собівартість / од.','Маржа','Валовий прибуток'].map(v=><th key={v}>{v}</th>)}</tr></thead>
 <tbody>{points.map(p=><tr key={p.date}><th>{p.date}</th><td>{num(p.qty)}</td><td>{money(p.price)}</td><td>{money(p.cost)}</td><td>{percent(p.margin)}</td><td>{money(p.profit)}</td></tr>)}</tbody></table></div></details>
 </section>
}
export default function DishScenario({rows,base,grain}:Props){
 const [cat,choose]=useState(''),[query,find]=useState(''),[id,pick]=useState('')
 const list=useMemo(()=>dishes(rows,base),[rows,base])
 const cats=Array.from(new Set(list.map(x=>x.cat))).sort((a,b)=>a.localeCompare(b,'uk'))
 const active=cats.includes(cat)?cat:''
 const pool=list.filter(x=>!active||x.cat===active)
 const filtered=pool.filter(x=>!query||x.list.some(r=>lookup(r,query,true)))
 const selected=filtered.find(x=>x.id===id)||filtered[0]
 const ranked=pool.filter(x=>x.change&&x.change.cost<-.005&&!x.missing).sort((a,b)=>a.change.cost-b.change.cost)
 const reset=()=>{choose('');find('');pick('')}
 if(!list.length)return <section className="panel">За вибраними умовами немає продажів страв.</section>
 return <div className="ds">
 <section className="panel">
 <div className="line"><h2>Економіка страви</h2><button onClick={reset}>Усі страви</button></div>
 <div className="ds-select">
 <label className="ff">Група меню<select value={active} onChange={e=>{choose(e.target.value);find('');pick('')}}><option value="">Усі групи</option>{cats.map(n=><option key={n}>{n}</option>)}</select></label>
 <label className="ff">Пошук<input type="search" placeholder="Страва або артикул" value={query} onChange={e=>{find(e.target.value);pick('')}}/></label>
 <label className="ff">Страва<select value={selected?.id||''} onChange={e=>pick(e.target.value)}>{filtered.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
 </div>
 {selected?<Summary item={selected}/>:<p>Страву не знайдено. Змініть пошуковий запит.</p>}
 </section>
 {selected&&<>
 <Trend list={selected.list} grain={grain}/>
 {!selected.missing&&<Simulator key={selected.id} v={selected.now}/>}
 </>}
 <section className="panel">
 <h2>Де зростання собівартості найбільше зменшило прибуток</h2>
 <p>{active||'Усі групи'} · за фактичної кількості поточного періоду. Виберіть страву, щоб змоделювати зміну ціни. У рейтингу лише зіставні позиції з додатною собівартістю в кожному рядку.</p>
 {!base.length?<p>Для рейтингу виберіть період з базою порівняння.</p>:!ranked.length?<p>У цій групі серед зіставних позицій зростання не виявлено.</p>:<>
 <div className="scroll"><table><thead><tr>{['Страва','Кількість','Було / од.','Стало / од.','Вплив на ВП'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>
 {ranked.map(d=><tr key={d.id}><th><button aria-pressed={d===selected} onClick={e=>{pick(d.id);find('');e.currentTarget.closest('.ds')?.scrollIntoView({block:'start'})}}>{d.name}</button></th><td>{num(d.now.qty)}</td><td>{money(d.before.cost)}</td><td>{money(d.now.cost)}</td><td className="ds-drop">{delta(d.change.cost)}<i style={{width:d.change.cost/ranked[0].change.cost*100+'%'}}/></td></tr>)}
 </tbody></table></div>
 </>}
 <details><summary>Як сформовано вибірку</summary>
 <p>Як у матриці меню, враховано продажі з додатними кількістю та виторгом. Виключено сервісні позиції, пакування, конструктори, технічні модифікатори й харчування персоналу. Різні групи й одиниці виміру збережено окремо.</p>
 <p>Середні ціна та собівартість дорівнюють відповідним сумам, поділеним на кількість. На них впливають акції, зміна часток артикулів та каналів. Для висновків про закупівлі потрібні дані про сировину і рецептури.</p></details>
 </section>
 </div>
}
function Summary({item}:{item:Dish}){
 const {now:a,before:b,change:c}=item
 return <>
 <h3>{item.name}</h3>
 <p>Середня ціна після знижок. Валовий прибуток (ВП) до комісій і операційних витрат.</p>
 <div className="ds-grid">
 <div>Продано<strong>{num(a.qty)} од.</strong>{b&&<small>Було {num(b.qty)}</small>}</div>
 <div>Ціна / од.<strong>{money(a.price)}</strong>{b&&<small>Було {money(b.price)}</small>}</div>
 <div>Собівартість / од.<strong>{money(a.cost)}</strong>{b&&<small>Було {money(b.cost)}</small>}</div>
 <div>Маржа<strong>{percent(a.margin)}</strong>{b&&<small>Зміна {pp(a.margin-b.margin)}</small>}</div>
 </div>
 <details><summary>Артикули та їхня частка</summary><Variants rows={item.list} base={item.prev}/></details>
 {item.missing&&<p className="notice">Є рядки з недодатною собівартістю. Показники варто перевірити. Моделювання для цієї вибірки вимкнено.</p>}
 <h3>Валовий прибуток · {money(a.profit)}</h3>
 {c?<><div className="ds-grid ds-change">
 {([['Кількість',c.volume],['Ціна',c.price],['Собівартість',c.cost],['Зміна ВП',c.total]] as const).map(([name,n])=><div key={name}>{name}<strong className={n<-.005?'ds-drop':''}>{delta(n)}</strong></div>)}
 </div><p>У базі {money(b.profit)}. Вплив кількості оцінено за базовим ВП з одиниці, вплив ціни та собівартості — за поточною кількістю. На результат також впливають акції та склад продажів. Періоди можуть мати різну тривалість.</p></>:<p>Немає продажів цієї страви в базі або порівняння вимкнено.</p>}
 </>
}

