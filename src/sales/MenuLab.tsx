import React, {useMemo, useState} from 'react'
import {ChevronDown, Download, RotateCcw} from 'lucide-react'
import {format, group, grainLabel, rates, short, summarize, type Metric, type Row} from './economics'
import {family,article,lookup} from './dishCatalog'
import {Variants} from './DishGroups'
import {isServiceProduct} from './semantic'
import './menuLab.css'

type Periods = {rows:Row[]; base:Row[]}
type Mode = 'engineering'|'basket'
type Extra = 'drink'|'dessert'|'addon'
const extras: Record<Extra,string> = {drink:'Напої',dessert:'Десерти',addon:'Додатки та соуси'}
const money = (v:number|null) => format(v,'net',true)
const pct = (v:number|null) => format(v,'rate')
const num = (v:number|null) => format(v,'qty')
const signed = (v:number|null, metric:Metric='net') => v==null?'—':(v>0?'+':'')+format(v,metric,true)
const pp = (n:number|null,p:number|null) => n==null||p==null?'—':signed(n-p,'qty')+' в.п.'
const category = (x:Row) => x.category || 'Без групи'
const label = family
const main = (x:Row) => /боули|тако|бургер|сніданк|салати|перші страви|(?:осіннє|зимове|літнє|весняне) меню/iu.test(category(x))

// Match the group taxonomy used in the Olympiiska register, not words in dish descriptions.
function extra(x:Row):Extra|null {
 const cat=category(x)
 if(/^молоко\s*\d+\s*мл/iu.test(label(x)))return 'addon'
 if(/напої|чаї|кава|фреш|пиво|вина|комбуч|алкогол|коллаген|колаген/iu.test(cat))return 'drink'
 if(/десерт/iu.test(cat))return 'dessert'
 if(/додатки|соуси|фермен/iu.test(cat))return 'addon'
 return null
}
export function eligible(x:Row) {
 const name=(x.dish||'').trim().replace(/^\*+/,'')
 return (x.qty??0)>0 && x.net>0 && !!name && !isServiceProduct(name)
  && !/персонал|штат|конструктор|страва додаток|округлен|обслуговування|cork fee|пакет папер|^доставка(?:$|\s)/iu.test(name)
  && !/сервисный сбор|сервісний збір|модифікатор|сумка термо/iu.test(category(x))
}
const classifications = {
 star:['Зірки','Зберігати доступність та якість.'],
 traffic:['Популярні','Перевірити собівартість, знижки й додатки.'],
 potential:['Потенціал','Перевірити видимість у меню, фото та опис.'],
 review:['На перегляд','Перевірити сезонність і наявність перед змінами.'],
 single:['Поза матрицею','У підгрупі лише одна позиція.']
}
type Segment = keyof typeof classifications

// Compare like units within each dish group. Never pool pieces and bottles.
export function classify(items:Row[],merge=true) {
 const records = [...group(items,x=>JSON.stringify([category(x),x.unit||'',merge?family(x):article(x)]))].map(([key,lines])=>{
  const x=lines[0],stats=summarize(lines),s={...stats,qty:stats.qty??0,fc:stats.fc??0}
  return {key,lines,name:merge?family(x):x.dish||'Без назви',code:[...new Set(lines.map(v=>v.code).filter(Boolean))].sort().join(' · '),cat:category(x),unit:x.unit||'',s,per:s.profit/s.qty,
   cutoff:0,benchmark:0,segment:'single' as Segment}
 })
 for (const list of group(records,r=>JSON.stringify([r.cat,r.unit])).values()) {
  const volume=list.reduce((s,r)=>s+r.s.qty,0)
  const benchmark=list.reduce((s,r)=>s+r.s.profit,0)/volume
  const cutoff=.7*volume/list.length
  for (const r of list) {
   r.cutoff=cutoff
   r.benchmark=benchmark
   if(list.length>1)r.segment=r.s.qty>=cutoff?(r.per>=benchmark?'star':'traffic'):(r.per>=benchmark?'potential':'review')
  }
 }
 return records
}
function Options({title,items,value,onChange}:{title:string;items:[string,string][];value:string;onChange:(v:string)=>void}) {
 return <label className="ff">{title}<span><select value={value} onChange={e=>onChange(e.target.value)} aria-label={title}>
 {items.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select><ChevronDown size={14}/></span></label>
}
function saveCsv(name:string,rows:(string|number)[][]){
 const content=rows.map(row=>row.map(v=>typeof v==='number'?String(+v.toFixed(4)).replace('.',','):'"'+(/^[=+@\-\t\r]/.test(v)?"'":'')+v.replaceAll('"','""')+'"').join(';')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8'}))
 a.download='Marmoo-'+name+'.csv'; a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function Metrics({items}:{items:[string,string,string][]}){
 return <div className="mlmetrics">{items.map(([name,value,detail])=><div key={name}><span>{name}</span><b>{value}</b><small>{detail}</small></div>)}</div>
}
function Matrix({rows,base}:Periods){
 const [merge,toggle]=useState(true)
 const [cat,choose]=useState(''),[search,find]=useState(''),[segment,focus]=useState(''),[limit,show]=useState(20)
 const [order,sort]=useState('profit'),[reverse,flip]=useState(false),[open,setOpen]=useState('')
 const groups=useMemo(()=>Array.from(new Set([...rows,...base].map(category))).sort((a,b)=>a.localeCompare(b,'uk')),[rows,base])
 const active=groups.includes(cat)?cat:''
 const filter=(x:Row)=>!active||category(x)===active
 const cur=useMemo(()=>classify(rows.filter(filter),merge),[rows,active,merge])
 const prev=useMemo(()=>new Map(classify(base.filter(filter),merge).map(r=>[r.key,r])),[base,active,merge])
 const a=summarize(rows.filter(filter)),b=summarize(base.filter(filter)),has=base.length>0
 const listed=new Set(cur.map(r=>r.key))
 const lost=[...prev.values()].filter(x=>!listed.has(x.key)).sort((a,b)=>b.s.profit-a.s.profit)
 const change=(r:typeof cur[number])=>r.s.profit-(prev.get(r.key)?.s.profit??0)
 const score=(r:typeof cur[number])=>order==='qty'?r.s.qty:order==='fc'?r.s.fc:order==='per'?r.per:order==='delta'?change(r):r.s.profit
 const selected=cur.filter(r=>(!segment||r.segment===segment)&&r.lines.some(x=>lookup(x,search,merge)))
  .sort((x,y)=>(score(y)-score(x))*(reverse?-1:1))
 const header=(k:string,n:string)=><th><button onClick={()=>{sort(k);flip(order===k?!reverse:false)}}>{n} {order===k?reverse?'↑':'↓':'↕'}</button></th>
 const cols=['Назва','Артикул','Група','Сегмент','Кількість','Виторг, грн','Частка виторгу, %','Собівартість, грн','Фудкост, %','Валовий прибуток за од., грн','Валовий прибуток, грн','Попередній ВП, грн']
 return <>
 <section className="panel">
  <div className="line"><h2>Попит і прибуток з одиниці</h2>
  <Options title="Група меню" items={[['','Усі групи'],...groups.map<[string,string]>(g=>[g,g])]} value={active} onChange={v=>{choose(v);focus('');find('')}}/></div>
  <div className="seg">{[true,false].map(v=><button key={String(v)} aria-pressed={merge===v} onClick={()=>{toggle(v);focus('');setOpen('')}}>{v?'За стравами':'За артикулами'}</button>)}</div>
  <p>Частка виторгу розрахована серед позицій матриці у вибраній групі до пошуку. Кожну позицію порівнюємо зі стравами тієї самої групи й одиниці виміру. Натисніть на сегмент, щоб переглянути його склад.</p>
  <div className="mlmatrix">{(['star','traffic','potential','review'] as const).map(k=>{
   const subset=cur.filter(r=>r.segment===k),profit=subset.reduce((n,r)=>n+r.s.profit,0)
   return <button key={k} data-class={k} aria-pressed={segment===k} onClick={()=>focus(segment===k?'':k)}>
    <span>{classifications[k][0]} <b>{subset.length}</b></span><strong>{format(profit,'net')}</strong>
    <small>{({star:'Високі попит і прибуток',traffic:'Високий попит, нижчий прибуток',potential:'Нижчий попит, високий прибуток',review:'Нижчі попит і прибуток'})[k]}</small>
   </button>
  })}</div>
  <div className="line"><p>Валовий прибуток групи до комісій · <b>{money(a.profit)}</b>{has&&' · зміна '+signed(a.profit-b.profit)}</p>
   <div className="seg"><button aria-pressed={!segment} onClick={()=>focus('')}>Усі · {cur.length}</button>
   <button aria-pressed={segment==='single'} onClick={()=>focus('single')}>Поза матрицею · {cur.filter(r=>r.segment==='single').length}</button></div></div>
 </section>
 <section className="panel">
  <div className="line"><h2>{segment?classifications[segment][0]:merge?'Продані страви':'Продані артикули'} <small>{selected.length}</small></h2>
   <label className="ff">Пошук у таблиці<input type="search" value={search} onChange={e=>find(e.target.value)} placeholder="Назва чи артикул"/></label>
   <button onClick={()=>saveCsv('menu',[cols,...selected.map(r=>[r.name,r.code||'',r.cat,classifications[r.segment][0],r.s.qty,r.s.net,rates(r.s.net,a.net)??'',r.s.cost,r.s.fc,r.per,r.s.profit,prev.get(r.key)?.s.profit??''])])}><Download size={14}/> CSV</button>
  </div>
  {segment&&<p>{classifications[segment][1]}</p>}
  {!selected.length?<p>За цими умовами артикулів немає. <button onClick={()=>{focus('');choose('');find('')}}>Скинути</button></p>:
  <div className="scroll"><table><thead><tr><th>Страва та артикул</th><th>Сегмент</th>{header('qty','Кількість')}<th>Виторг</th><th>Частка виторгу</th>{header('fc','Фудкост')}{header('per','ВП / од.')}{header('profit','Валовий прибуток')}{has&&header('delta','Δ ВП')}</tr></thead>
   <tbody>{selected.slice(0,limit).map(r=>{
    const prior=prev.get(r.key)
    return <React.Fragment key={r.key}>
     <tr><th><button aria-expanded={r.key===open} onClick={()=>setOpen(r.key===open?'':r.key)}>{r.name}<ChevronDown size={13}/></button><small>{r.code} · {r.cat}</small></th>
      <td><span data-class={r.segment}>{classifications[r.segment][0]}</span></td><td>{num(r.s.qty)}</td><td>{money(r.s.net)}</td><td>{pct(rates(r.s.net,a.net))}</td>
      <td>{pct(r.s.fc)}</td><td>{money(r.per)}</td><td>{money(r.s.profit)}</td>
      {has&&<td className={change(r)<0?'minus':'plus'}>{signed(change(r))}<small>{prior?classifications[prior.segment][0]:'Без продажів у базі'}</small></td>}
     </tr>
     {open===r.key&&<tr><td className="mlnote" colSpan={has?9:8}>
      {merge&&<Variants rows={r.lines} base={prior?.lines}/>}
      <b>{classifications[r.segment][1]}</b><p>{r.segment!=='single'&&'Поріг попиту '+num(r.cutoff)+' од. · ВП групи за одиницю '+money(r.benchmark)+' · '}Собівартість за одиницю {money(r.s.cost/r.s.qty)} · Виторг за одиницю {money(r.s.unit)}</p>
      {prior&&<p>Попередній період · {num(prior.s.qty)} од. · ВП за одиницю {money(prior.per)} · ВП {money(prior.s.profit)} · Фудкост {pct(prior.s.fc)}</p>}
     </td></tr>}
    </React.Fragment>
   })}</tbody></table></div>}
   {selected.length>limit&&<button className="more" onClick={()=>show(limit+30)}>Показати ще</button>}
   {lost.length>0&&<details><summary>Без продажів у поточному періоді · {lost.length}</summary>
    <p>Можливо, змінилися асортимент або артикул. Нижче наведено продажі базового періоду.</p>
    <div className="scroll"><table><thead><tr><th>Страва</th><th>Кількість</th><th>Валовий прибуток</th></tr></thead><tbody>{lost.map(x=><tr key={x.key}><th>{x.name} · {x.code}</th><td>{num(x.s.qty)}</td><td>{money(x.s.profit)}</td></tr>)}</tbody></table></div>
   </details>}
 </section>
 <details className="panel"><summary>Пороги та методика</summary><p>Високий попит починається від 70% середньої кількості проданих одиниць на позицію. Високий валовий прибуток (ВП) за одиницю починається від ВП підгрупи, поділеного на кількість одиниць. Пороги рахуються окремо за періодами та лише для проданих позицій. У картках наведено сумарний ВП сегмента. Перед діями перевірте розмір вибірки, наявність і дні в меню.</p></details>
 </>
}


type Ticket = {date:string;channel:string;mains:Set<string>;extras:Set<string>;net:number;profit:number}
export function tickets(rows:Row[],cat:string,dish:string,kind:Extra) {
 const result:Ticket[]=[]
 for(const [id,lines] of group(rows,x=>x.receipt||'')){
  if(!id)continue
  const mains=new Set(lines.filter(x=>main(x)&&(!cat||category(x)===cat)).map(label))
  if(!mains.size||(dish&&!mains.has(dish)))continue
  const added=lines.filter(x=>extra(x)===kind)
  const {net,profit}=summarize(added)
  result.push({date:lines[0].date,channel:lines[0].channel||'Без каналу',mains,extras:new Set(added.map(label)),net,profit})
 }
 return result
}
export function attachment(list:Ticket[]) {
 const count=list.length,matched=list.filter(t=>t.extras.size).length
 const net=list.reduce((a,t)=>a+t.net,0),profit=list.reduce((a,t)=>a+t.profit,0)
 return {count,matched,rate:rates(matched,count),net,profit,per:count?profit/count:null}
}
export function pairs(list:Ticket[],dish:string) {
 const mains=new Map<string,number>(),extras=new Map<string,number>(),both=new Map<string,number>()
 const count=(m:Map<string,number>,key:string)=>m.set(key,(m.get(key)||0)+1)
 for(const t of list){
  for(const e of t.extras)count(extras,e)
  for(const d of t.mains){
   if(dish&&dish!==d)continue
   count(mains,d)
   for(const e of t.extras)count(both,JSON.stringify([d,e]))
  }
 }
 return [...both].map(([key,n])=>{
  const [d,e]:[string,string]=JSON.parse(key)
  const orders=mains.get(d)!,additions=extras.get(e)!
  return {key,d,e,n,orders,rate:rates(n,orders),lift:n*list.length/(orders*additions)}
 })
}
function Basket({rows,base}:Periods){
 const [cat,choose]=useState('Боули Marmoo'),[dish,pick]=useState(''),[kind,setKind]=useState<Extra>('drink')
 const [grain,groupBy]=useState('week'),[minimum,setMinimum]=useState('3'),[limit,show]=useState(15)
 const [rank,sort]=useState('n')
 const groups=useMemo(()=>[...new Set([...rows,...base].filter(main).map(category))].sort(),[rows,base])
 const active=groups.includes(cat)?cat:''
 const dishes=useMemo(()=>[...new Set([...rows,...base].filter(r=>main(r)&&(!active||active===category(r))).map(label))].sort(),[rows,base,active])
 const selected=dishes.includes(dish)?dish:''
 const now=useMemo(()=>tickets(rows,active,selected,kind),[rows,active,selected,kind])
 const prior=useMemo(()=>tickets(base,active,selected,kind),[base,active,selected,kind])
 const a=attachment(now),b=attachment(prior)
 const channels=group(now,x=>x.channel),before=group(prior,x=>x.channel)
 const trend=[...group(now,x=>grainLabel(x.date,grain))].sort(([a],[b])=>a.localeCompare(b))
 const all=useMemo(()=>pairs(now,selected),[now,selected])
 const old=useMemo(()=>new Map(pairs(prior,selected).map(x=>[x.key,x])),[prior,selected])
 const list=all.filter(x=>x.n>=+minimum).sort((a,b)=>rank==='lift'&&!selected?b.lift-a.lift:rank==='rate'?(b.rate??0)-(a.rate??0):b.n-a.n)
 const reset=()=>{choose('');pick('');setKind('drink');setMinimum('1');sort('n')}
 const breakdown=(data:[string,Ticket[]][],timeline=false)=>
  <div className="scroll"><table><thead><tr><th>{timeline?(grain==='week'?'Початок тижня':'Період'):'Канал'}</th><th>Чеки зі стравою</th><th>З допродажем</th><th>Частка</th>{!timeline&&b.count>0&&<th>Δ частки</th>}<th>Виторг допродажів</th><th>ВП допродажів</th><th>ВП допродажів / чек</th></tr></thead>
   <tbody>{data.map(([k,ts])=>{
    const s=attachment(ts)
    return <tr key={k}><th>{timeline&&grain!=='month'?short(k):k}</th><td>{num(s.count)}</td><td>{num(s.matched)}</td>
     <td><div className="mlbar"><i style={{width:(s.rate||0)+'%'}}/><b>{pct(s.rate)}</b></div></td>
     {!timeline&&b.count>0&&<td>{pp(s.rate,attachment(before.get(k)||[]).rate)}</td>}
     <td>{money(s.net)}</td><td>{money(s.profit)}</td><td>{money(s.per)}</td></tr>
   })}</tbody></table></div>
 if(!rows.some(x=>x.receipt))return <section className="panel">Для аналізу кошика потрібні рядки з номерами чеків. Оберіть період із деталізацією Syrve.</section>
 return <>
 <section className="panel">
  <div className="line">
   <Options title="Основна група" items={[['','Усі основні групи'],...groups.map<[string,string]>(g=>[g,g])]} value={active} onChange={v=>{choose(v);pick('')}}/>
   <Options title="Страва" items={[['','Усі страви'],...dishes.map<[string,string]>(d=>[d,d])]} value={selected} onChange={v=>{pick(v);sort('n')}}/>
   <Options title="Допродаж" items={Object.entries(extras)} value={kind} onChange={v=>setKind(v as Extra)}/>
   <button onClick={reset}><RotateCcw size={14}/> Скинути</button>
  </div>
  <p>Частка чеків з обраною основною стравою або групою, в яких також є <b>{extras[kind].toLowerCase()}</b>. Кілька допродажів у чеку дають один збіг. До виторгу та валового прибутку допродажів включаємо всі їхні позиції.</p>
  {a.count?<Metrics items={[
   ['Чеки зі стравою',num(a.count),b.count?'База · '+num(b.count):'У вибраному періоді'],
   ['Частка з допродажем',pct(a.rate),num(a.matched)+' чеків'+(b.count?' · '+pp(a.rate,b.rate):'')],
   ['ВП допродажів',money(a.profit),'Виторг · '+money(a.net)],
   ['ВП допродажів / чек',money(a.per),b.count?'База · '+money(b.per):'На всі чеки зі стравою']
  ]}/>:<p>Немає чеків з обраною стравою. Змініть групу або період.</p>}
 </section>
 {a.count>0&&<>
 <section className="panel"><h2>Допродажі за каналами</h2>{breakdown([...new Set([...channels.keys(),...before.keys()])].map(k=>[k,channels.get(k)||[]]))}</section>
 <section className="panel">
  <div className="line"><h2>Динаміка частки</h2>
   <div className="seg">{Object.entries({day:'День',week:'Тиждень',month:'Місяць'}).map(([k,v])=><button key={k} aria-pressed={grain===k} onClick={()=>groupBy(k)}>{v}</button>)}</div></div>
  <p>Лише періоди з чеками обраної групи. Крайні періоди можуть бути неповними.</p>{breakdown(trend,true)}
 </section>
 <section className="panel">
  <div className="line"><h2>Що беруть разом</h2>
   <Options title="Мінімум збігів" value={minimum} items={['1','3','5','10','20'].map(k=>[k,k])} onChange={setMinimum}/>
   <Options title="Сортувати за" value={rank} items={selected?[['n','Збігами'],['rate','Часткою']]:[['n','Збігами'],['rate','Часткою'],['lift','Індексом зв’язку']]} onChange={sort}/>
   <button onClick={()=>saveCsv('pairs',[['Страва','Допродаж','Збіги','Чеки зі стравою','Частка, %','Індекс зв’язку'],...list.map(x=>[x.d,x.e,x.n,x.orders,x.rate??'',selected?'':x.lift])])}><Download size={14}/> CSV</button>
  </div>
  <p>Частка пари рахується серед чеків конкретної страви. {selected?'Оберіть усі страви для порівняння зв’язків.':'Індекс 1,5 означає, що з цією стравою позицію беруть у 1,5 раза частіше, ніж у середньому серед усіх чеків вибраних основних груп. Натисніть страву для деталізації.'} Малі вибірки нестійкі. Збіг у чеку не доводить впливу рекомендації.</p>
  {list.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Допродаж</th><th>Збіги</th><th>Чеки зі стравою</th><th>Частка</th>{!selected&&<th>Індекс зв’язку</th>}{b.count>0&&<th>Збіги в базі</th>}</tr></thead>
  <tbody>{list.slice(0,limit).map(x=><tr key={x.key}><th><button onClick={()=>{pick(selected?'':x.d);sort('n')}}>{x.d}</button></th><td>{x.e}</td><td>{num(x.n)}</td><td>{num(x.orders)}</td><td>{pct(x.rate)}</td>{!selected&&<td>×{num(x.lift)}</td>}{b.count>0&&<td>{num(old.get(x.key)?.n??0)}</td>}</tr>)}</tbody></table></div>:<p>Пари не знайдено. Перевірте поріг збігів або тип допродажу.</p>}
  {list.length>limit&&<button className="more" onClick={()=>show(limit+30)}>Показати ще</button>}
 </section>
 </>}
 <details className="panel"><summary>Які групи враховано</summary><p>Основні групи · {groups.join(', ')||'—'}</p><p>{extras[kind]} · {[...new Set(rows.filter(x=>extra(x)===kind).map(category))].sort().join(', ')||'—'}</p><p>Для пар об’єднано артикули тієї самої страви за правилами розділу «Страви». Чек може входити в кілька різних пар, тому їх кількість не додається.</p></details>
 </>
}
export default function MenuLab({rows,base,mode}:Periods & {mode:Mode}){
 const current=useMemo(()=>rows.filter(eligible),[rows])
 const previous=useMemo(()=>base.filter(eligible),[base])
 return <div className="menuLab">
  <details className="panel mlhelp"><summary>Валовий прибуток до комісій · виключено рядків {num(rows.length-current.length)} з {num(rows.length)}</summary>
   <p>Валовий прибуток (ВП) дорівнює виторгу після знижок мінус собівартість. Комісії Glovo, маркетинг і операційні витрати не віднято. Ціну беремо з чека без повторної націнки.</p>
   <p>Залишаємо іменовані позиції з додатною кількістю й виторгом. За назвою або групою відсіюємо послуги, пакування, збори, модифікатори, конструктори та харчування персоналу. Через ці фільтри суми відрізняються від загального звіту.</p>
  </details>
  {mode==='engineering'?<Matrix rows={current} base={previous}/>:<Basket rows={current} base={previous}/>}
 </div>
}


