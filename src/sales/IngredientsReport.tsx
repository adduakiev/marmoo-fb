import React,{useMemo,useState} from 'react'
import {BarChart,Bar,Tooltip,ResponsiveContainer,XAxis,YAxis,CartesianGrid} from 'recharts'
import {Download} from 'lucide-react'
import {group,within,format,summarize,rates,short,grainLabel,type Data,type Dates,type Row} from './economics'
import {article,family,lookup} from './dishCatalog'
import {audit,composition,ledgerStats,dishId,historyOf,type Posting} from './ingredients'
import IngredientImpact from './IngredientImpact'
import './ingredientsReport.css'

const money=(n:number|null)=>format(n,'net',true)
const pct=(n:number|null)=>format(n,'fc')
const signed=(n:number|null)=>(n!=null&&n>0?'+':'')+money(n)
const num=(n:number)=>n.toLocaleString('uk-UA',{maximumFractionDigits:4})
const unit=(u:string)=>({kg:'кг',l:'л',pcs:'шт.',serv:'порц.'})[u]||u
const measure=(n:number|null,u:string)=>n==null?'—':u==='kg'?num(n*1000)+' г':u==='l'?num(n*1000)+' мл':num(n)+' '+unit(u)
const itemId=(r:Row)=>dishId(r.code,r.unit)
const postingId=(r:Posting)=>dishId(r.sku,r.unit)
type Props={rows:Row[];base:Row[];data:Data;range:Dates;previous:Dates|null;grain:string}

function Changes({list}:{list:Posting[]}){
 const history=historyOf(list)
 const latest=history.at(-1)
 return <details className="ig-history">
 <summary>Артикул {list[0].sku} · {history.length>1?history.length-1+' змін з першого продажу в періоді':'без змін у періоді'}</summary>
 {latest&&<p>Остання комбінація списань з {latest.start}. Дата відповідає першому спостереженню в обраному періоді.</p>}
 {history.slice(1).reverse().map(v=><div key={v.start}><b>{v.start} · {num(v.qty)} од. за цією комбінацією</b>
 {v.changes.map(({item,before,after},i)=><div className="line" key={i}><span>{item.name}</span><span>{measure(before,item.unit)} → {measure(after,item.unit)}</span></div>)}</div>)}
 </details>
}
function exportParts(list:ReturnType<typeof composition>['rows'],name:string){
 const cell=(v:unknown)=>typeof v==='number'?v.toFixed(6).replace('.',','):'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const csv=[['Страва','Компонент','Код','Од. обліку','Списано','На одиницю','На одиницю у базі','Сума ₴','На одиницю ₴','Закупівля ₴/од.','Закупівля у базі ₴/од.','Вплив ₴'],...list.map(x=>[name,x.item.name,x.item.code,x.item.unit,x.used,x.per,x.oldPer,x.cost,x.portion,x.price,x.prior,x.impact])].map(r=>r.map(cell).join(';')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));a.download='Marmoo-ingredients.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export default function IngredientsReport({rows,base,data,range,previous,grain}:Props){
 const [mode,setMode]=useState('dish'),[search,find]=useState(''),[category,choose]=useState(''),[dish,select]=useState(''),[sku,pick]=useState('')
 const {from,to}=range
 const [posts,past,invoices,priorInvoices]=useMemo(()=>{
  const posts=data.postings||[],i=data.invoices||[]
  return [posts.filter(r=>within(r,range)),previous?posts.filter(r=>within(r,previous)):[],i.filter(r=>within(r,range)),previous?i.filter(r=>within(r,previous)):[]] as const
 },[data,from,to,previous?.from,previous?.to])
 const parts=useMemo(()=>posts.flatMap(r=>r.parts),[posts])
 const exceptions=useMemo(()=>audit(rows,posts),[rows,posts])
 const source=useMemo(()=>{
  const ids=new Set(posts.filter(p=>p.qty>0&&p.parts.length).map(postingId))
  const valid=rows.filter(r=>ids.has(itemId(r)))
  return Array.from(group(valid,family),([name,list])=>({name,list,cat:list[0].category,net:summarize(list).net})).sort((a,b)=>b.net-a.net)
 },[rows,posts])
 const categories=Array.from(new Set(source.map(x=>x.cat))).sort()
 const cat=categories.includes(category)?category:''
 const options=source.filter(x=>(!cat||cat===x.cat)&&(!search||x.list.some(r=>lookup(r,search,true))))
 const current=options.find(x=>x.name===dish)||options[0]
 const variants=current?Array.from(group(current.list,itemId),([key,list])=>({key,item:list[0],sales:summarize(list),stats:ledgerStats(posts.filter(p=>postingId(p)===key))})).sort((a,b)=>b.sales.net-a.sales.net):[]
 const selected=variants.find(x=>x.key===sku)
 const ids=new Set((selected?[selected]:variants).map(x=>x.key))
 const list=posts.filter(p=>ids.has(postingId(p))),old=past.filter(p=>ids.has(postingId(p)))
 const sales=summarize(current?.list.filter(r=>ids.has(itemId(r)))||[])
 const stats=ledgerStats(list),prior=ledgerStats(old)
 const summary=composition(list,old,invoices,priorInvoices)
 const diff=stats.unitCost!=null&&prior.unitCost!=null?stats.unitCost-prior.unitCost:null
 const cards=data.cards?.filter(c=>variants.some(x=>ids.has(x.key)&&c.codes.includes(x.item.code)))||[]
 const chart=Array.from(group(list,x=>grainLabel(x.date,grain)),([date,records])=>{
  const s=ledgerStats(records)
  return {date,rest:s.qty>0?(s.cost-s.pack)/s.qty:null,pack:s.unitPack}
 }).filter(x=>x.rest!=null).sort((a,b)=>a.date.localeCompare(b.date))
 const reset=()=>{find('');choose('');select('');pick('')}
 return <div className="ig">
 <div className="seg ig-tabs">{[['dish','Страва → склад'],['item','Інгредієнт → страви']].map(([v,n])=><button key={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{n}</button>)}</div>
 {mode==='item'?<IngredientImpact {...{rows,parts,invoices,priorInvoices}}/>:<>
 <section className="panel">
 <div className="line"><h2>Що входить у собівартість</h2><button onClick={reset}>Усі страви</button></div>
 <div className="ig-tools">
 <label className="ff">Група<select value={cat} onChange={e=>{choose(e.target.value);find('');select('');pick('')}}><option value="">Усі групи</option>{categories.map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="ff">Пошук<input type="search" value={search} placeholder="Назва або артикул" onChange={e=>{find(e.target.value);select('');pick('')}}/></label>
 <label className="ff">Страва<select value={current?.name||''} onChange={e=>{select(e.target.value);pick('')}}>{options.map(x=><option key={x.name}>{x.name}</option>)}</select></label>
 </div>
 {!current?<p>Немає позицій із розшифровкою списань за цими умовами.</p>:<>
 <h2>{current.name}</h2>
 <div className="ig-codes"><button aria-pressed={!selected} onClick={()=>pick('')}>Разом</button>
 {variants.map(x=><button key={x.key} aria-pressed={selected?.key===x.key} onClick={()=>pick(x.key)}>{x.item.variant} · {x.item.code}</button>)}</div>
 <div className="ig-stats">
 <div>Собівартість / од.<b>{money(stats.unitCost)}</b><small>{diff!=null?signed(diff)+' до бази':'Без бази'}</small></div>
 <div>Продано<b>{num(sales.qty||0)}</b><small>Виторг {money(sales.net)}</small></div>
 <div>Фудкост<b>{pct(sales.fc)}</b><small>Валовий прибуток {money(sales.profit)}</small></div>
 <div>У т. ч. пакування / од.<b>{money(stats.unitPack)}</b><small>Усього {money(stats.pack)}</small></div>
 </div>
 <p>Склад відновлено за списаннями SYRVE під час продажу. Кількість на одиницю є середньою за вибраний період. До пакування віднесено також прибори й витратні матеріали за назвами.</p>
 <div className="scroll"><table><thead><tr>{['Артикул SYRVE','Продано','Списання / од.','Пакування / од.','Списано','У продажах','Розбіжність'].map(n=><th key={n}>{n}</th>)}</tr></thead>
 <tbody>{variants.map(x=><tr key={x.key} className={x.key===selected?.key?'ig-active':''}><th><button onClick={()=>pick(x.key)}>{article(x.item)}</button></th><td>{num(x.sales.qty)}</td><td>{money(x.stats.unitCost)}</td><td>{money(x.stats.unitPack)}</td><td>{money(x.stats.cost)}</td><td>{money(x.sales.cost)}</td><td>{money(Math.abs(x.stats.cost-x.sales.cost)<.005?0:x.stats.cost-x.sales.cost)}</td></tr>)}</tbody></table></div>
 <p>Таблиця порівнює всі артикули страви. Різниця між ними може включати пакування, склад і різні дати реалізації. Канал не встановлюємо за назвою артикула.</p>
 </>}
 </section>
 {current&&<>
 <section className="panel"><div className="line"><h2>Компоненти · {summary.rows.filter(x=>x.current).length}</h2><button onClick={()=>exportParts(summary.rows,selected?article(selected.item):current.name)}><Download size={14}/>CSV</button></div>
 <div className="ig-callout"><b>Вплив закупівельних цін · {signed(summary.impact)}</b><span>{summary.linked} зіставлено · {pct(summary.coverage)} облікової собівартості</span>
 <p>Різниця середніх цін за накладними × фактично списана кількість. Порівнюємо точний артикул і одиницю виміру. Нові ціни можуть потрапити в собівартість пізніше, коли витратяться запаси. Пропуски не прирівнюємо до нуля.</p></div>
 <div className="scroll"><table><thead><tr>{['Компонент','На одиницю','У базі','Собівартість / од.','Частка','Списано всього','Вартість','Ціна в базі','Ціна закупівлі','Вплив ціни'].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{summary.rows.map(r=><tr key={r.key}><th>{r.item.name}<small>{r.item.code} · {unit(r.item.unit)} {r.pack?' · пакування':''}{!r.current?' · лише в базі':''}</small></th>
 <td>{measure(r.per,r.item.unit)}</td><td>{measure(r.oldPer,r.item.unit)}</td><td>{money(r.portion)}</td><td>{pct(rates(r.cost,stats.cost))}</td>
 <td>{num(r.used)} {unit(r.item.unit)}</td><td>{money(r.cost)}</td><td>{money(r.prior)}</td><td>{money(r.price)}</td><td className={r.impact>.005?'minus':r.impact<-.005?'plus':''}>{signed(r.impact)}</td></tr>)}</tbody></table></div>
 <p>Ціни за облікову одиницю. Для поштучних позицій кількість у грамах і мілілітрах наведено лише для зручності читання. Напівфабрикати показані як складські позиції без розкладання на сировину.</p>
 </section>
 <section className="panel"><h2>Динаміка собівартості за одиницю</h2>
 <div style={{height:220,marginTop:14}}><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{top:6,right:7,bottom:5,left:0}}>
 <CartesianGrid vertical={false} stroke="#ebe7e2"/><YAxis width={52} tickFormatter={num} fontSize={11}/><XAxis dataKey="date" tickFormatter={d=>grain==='month'?d:short(d)} minTickGap={12} fontSize={11}/>
 <Tooltip formatter={(v,n)=>[money(Number(v)),n]}/><Bar dataKey="rest" stackId="a" name="Без пакування" fill="#16766c" maxBarSize={52} animationDuration={300}/><Bar dataKey="pack" name="Пакування" stackId="a" fill="#de9b4b" radius={[4,4,0,0]} maxBarSize={52} animationDuration={300}/></BarChart></ResponsiveContainer></div>
 <p><b style={{color:'#16766c'}}>● Без пакування</b>　<b style={{color:'#975810'}}>● Пакування та матеріали</b> · лише періоди з продажами</p>
 <h2>Зміни складу й кількості на одиницю</h2>
 {[...group(list,postingId)].map(([k,v])=><Changes key={k} list={v}/>)}
 <p>Показуємо зміни середніх кількостей у днях продажу. Коливання можуть виникати через модифікатори чи округлення. Дата зміни затвердженої рецептури в цих даних відсутня.</p>
 </section>
 <section className="panel"><h2>Довідковий склад із меню</h2>
 {cards.map(c=><div key={c.n}><h3>{c.name} · {c.weight||'вихід не зазначено'}</h3><p>{c.description}</p><small>Колонка «ТК» · рядок {c.n} · {c.codes.join(' / ')}</small></div>)}
 {!cards.length&&<p>{data.cards?'Для цього артикула довідкового складу немає.':'Не вдалося підвантажити довідковий склад.'}</p>}
 <p>Знімок таблиці «Сезонні меню 2026 + marmoo головний файл», аркуш «Меню MARMОО». Довідковий опис прив’язано за артикулом. Він може відрізнятися від поточних списань. Затверджені норми брутто й нетто слід перевірити у технолога.</p></section>
 </>}</>}
 <section className="panel"><details><summary>Звірка за весь заклад · розбіжностей за днями та артикулами — {exceptions.length}</summary>
 <p>Зіставляємо кількість і собівартість у продажах зі списаннями за закритими змінами. Поріг розбіжності вартості — понад 0,02 ₴ на артикул за день. Позиції без собівартості й без складського запису пропускаємо.</p>
 {exceptions.map((x,i)=><p key={i}>{x.date} · {x.dish} · {x.code} · продажі {money(x.sales)} за {num(x.qty)} од. · списання {money(x.ledger)} за {num(x.posted)} од.</p>)}</details></section>
 </div>
}

