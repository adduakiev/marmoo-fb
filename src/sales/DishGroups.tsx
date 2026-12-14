import React,{useState} from 'react'
import {ChevronDown,ChevronUp} from 'lucide-react'
import {article,family} from './dishCatalog'
import {format,group,summarize,rates,within,initial,type Row,type Dates} from './economics'
import './dishGroups.css'

const money=(n:number)=>format(n,'net',true)
const pct=(n:number|null)=>n>0&&n<.01?'<0,01%':format(n,'rate')
const count=(n:number)=>format(n,'qty')
const diff=(a:number|null,b:number|null)=>a==null||b==null?'—':(a>b?'+':'')+count(a-b)+' в. п.'

export function Variants({rows,base=[]}:{rows:Row[];base?:Row[]}){
 const a=group(rows,article),b=group(base,article)
 const total=summarize(rows)
 const variants=[...new Set([...a.keys(),...b.keys()])].map(name=>{
  const list=a.get(name)||[],prior=b.get(name)||[],first=list[0]||prior[0]
  return {name,tag:first.variant,stats:summarize(list),old:summarize(prior)}
 }).sort((x,y)=>y.stats.net-x.stats.net)
 return <div className="dg-parts">
 {variants.map(({name,tag,stats:s,old})=><div key={name}>
 <div className="line"><strong>{name}</strong><span>{tag}</span></div>
 <div className="line"><span>{count(s.qty??0)} од. · {money(s.net)} · {pct(rates(s.net,total.net))} виторгу страви</span>
 <span>Собівартість {money(s.cost)} · ВП {money(s.profit)}{base.length>0?' · Виторг у базі '+money(old.net):''}</span></div>
 <i><b style={{width:Math.max(0,Math.min(100,rates(s.net,total.net)??0))+'%'}}/></i>
 </div>)}
 </div>
}

type Props={rows:Row[];base:Row[];context:Row[];range:Dates;previous:Dates|null;f:typeof initial;setF:(v:typeof initial)=>void}
export default function DishGroups({rows,base,context,range,previous,f,setF}:Props){
 const [selected,select]=useState(''),[only,setOnly]=useState(false)
 const current=group(rows,family),prior=group(base,family)
 const entries=Array.from(current,([name,list])=>{
  const prev=prior.get(name)||[]
  return {name,list,prev,stats:summarize(list),old:summarize(prev),n:new Set([...list,...prev].map(article)).size}
 }).sort((a,b)=>b.stats.net-a.stats.net)
 const multi=entries.filter(x=>x.n>1)
 const options=only?multi:entries
 const item=options.find(x=>x.name===selected)||options[0]
 const all=summarize(context.filter(r=>within(r,range)))
 const before=previous?summarize(context.filter(r=>within(r,previous))):null
 const share=item?rates(item.stats.net,all.net):null
 const old=item&&before?rates(item.old.net,before.net):null
 return <section className="panel dg">
 <div className="line"><h2>Склад продажів</h2><div className="seg">{[true,false].map(v=><button key={String(v)} aria-pressed={v===f.merge} onClick={()=>{setF({...f,merge:v,dish:''});setOnly(false)}}>{v?'За стравами':'За артикулами'}</button>)}</div></div>
 <div className="dg-tools">
 <label className="ff">Пошук у звіті<input type="search" value={f.search} placeholder="Назва або артикул" onChange={e=>{setF({...f,search:e.target.value,dish:''});setOnly(false)}}/></label>
 {f.merge&&<label className="ff">Деталізація страви<select aria-label="Деталізація страви" value={item?.name||''} onChange={e=>select(e.target.value)}>{options.map(x=><option key={x.name} value={x.name}>{x.name}</option>)}</select></label>}
 {f.merge&&<button aria-pressed={only} onClick={()=>setOnly(!only)}>Кілька артикулів · {multi.length}</button>}
 </div>
 {f.merge&&item?<><div className="line dg-title"><b>{item.name}</b><button onClick={()=>setF({...f,dish:f.dish?'':item.name,search:''})}>{f.dish?'Усі страви':'Динаміка страви'}{f.dish?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button></div>
 <div className="dg-stats">
 <div>Виторг<strong>{money(item.stats.net)}</strong></div>
 <div>Частка виторгу<strong>{pct(share)}</strong>{before&&<small>{diff(share,old)} до бази</small>}</div>
 <div>Продано<strong>{count(item.stats.qty)}</strong></div>
 {item.stats.orders!=null&&<div>Унікальні чеки<strong>{count(item.stats.orders)}</strong></div>}
 <div>Фудкост<strong>{pct(item.stats.fc)}</strong></div>
 </div>
 <Variants rows={item.list} base={item.prev}/>
 <p>Частка від виторгу за вибраними каналом, групою та часом до пошуку страви. Кожен чек SYRVE враховано один раз за внутрішнім ідентифікатором. ВП — валовий прибуток.</p></>:f.merge?<p>Немає страв за цими умовами.</p>:<p>У таблицях кожен артикул SYRVE показано окремо. Пошук обмежує звіт вибраними артикулами.</p>}
 <details><summary>Як об’єднуємо позиції</summary><p>Враховуємо назву без службових позначок Д, D, АКЦ, ПРОМО, АГР та зірочки. Зберігаємо відмінності груп, порцій, одиниць виміру й складу. МБ залишається частиною назви. Чотири відповідності за правописом стосуються капучино, еспресо, флет-вайту й тако з томленою яловичиною. Пакування та харчування персоналу показуємо окремо.</p>
 <p>Пошук за одним артикулом у режимі страв показує всю страву. Кількість артикулів охоплює вибраний та порівняльний періоди. Канал беремо з чека. Префікс не визначає канал.</p></details>
 </section>
}

