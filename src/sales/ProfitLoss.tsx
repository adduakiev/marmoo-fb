import React,{useState} from 'react'
import {ChevronRight,Download,AlertCircle} from 'lucide-react'
import {ResponsiveContainer,BarChart,Bar,Cell,Tooltip,XAxis,YAxis,CartesianGrid,ReferenceLine} from 'recharts'
import {grainLabel,short,type Dates} from './economics'
import {statement,keys,titles,totals,ratio,scenario,gaps,estimate,full,type Block,type Key,type Statement} from './pnl'
import './profitLoss.css'

const num=(n:number,d=0)=>n==null?'—':n.toLocaleString('uk-UA',{minimumFractionDigits:d,maximumFractionDigits:d})
const money=(n:number,d=0)=>n==null?'—':num(n,d)+'\u00a0₴'
const pc=(n:number)=>n==null?'—':num(n,2)+'%'
const signed=(n:number,d=0)=>(n>0?'+':'')+money(n,d)
const rangeText=(r:Dates)=>r.from+' – '+r.to
function csv(a:Statement,b?:Statement){
 const quote=(s:string)=>'"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const decimal=(n:number)=>n==null?'':n.toFixed(2).replace('.',',')
 const rows=[['Стаття','Рівень',rangeText(a.r),'% доходу',...(b?[rangeText(b.r),'Зміна, грн']:[])]]
 const push=(title:string,kind:string,x:number,y?:number)=>rows.push([quote(title),kind,decimal(x),decimal(ratio(x,a.v.income)),...(b?[decimal(y),decimal(x-y)]:[])])
 for(const k of keys){
  push(titles[k],totals.includes(k)?'Підсумок':'Стаття',a.v[k],b?.v[k])
  for(const n of names(a,b,k))push(n,'Деталі · '+titles[k],a.lines.get(k)?.get(n)||0,b?.lines.get(k)?.get(n)||0)
 }
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='Marmoo-PnL-'+a.r.from+'-'+a.r.to+'.csv'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
function names(a:Statement,b:Statement|undefined,k:Key){
 return Array.from(new Set([...(a.lines.get(k)?.keys()||[]),...(b?.lines.get(k)?.keys()||[])])).sort()
}
function Ledger({a,b}:{a:Statement;b?:Statement}){
 const [open,toggle]=useState<Key[]>([])
 const cells=(x:number,y:number)=><><td>{num(x,2)}</td><td>{pc(ratio(x,a.v.income))}</td>{b&&<><td>{num(y,2)}</td><td>{num(x-y,2)}</td></>}</>
 return <section className="panel">
 <div className="line"><h2>Звідки взявся результат</h2><button onClick={()=>csv(a,b)}><Download size={15}/>CSV</button></div>
 <p>Усі суми в гривнях. Розкрийте статтю, щоб перевірити рахунки та операції SYRVE. Витрати віднімаємо, від’ємні коригування їх зменшують.</p>
 <div className="scroll"><table><thead><tr><th>Стаття</th><th>Вибраний період</th><th>% доходу</th>{b&&<><th>База</th><th>Зміна</th></>}</tr></thead><tbody>
 {keys.map(k=>{
  const labels=names(a,b,k),expanded=open.includes(k)
  return <React.Fragment key={k}><tr className={totals.includes(k)?'pltotal':''}><td>{labels.length?<button aria-expanded={expanded} onClick={()=>toggle(expanded?open.filter(v=>v!==k):[...open,k])}><ChevronRight size={15}/>{titles[k]}</button>:titles[k]}</td>
  {cells(a.v[k],b?.v[k])}</tr>
  {expanded&&labels.map(l=><tr key={l} className="pldetail"><td>{l}</td>{cells(a.lines.get(k)?.get(l)||0,b?.lines.get(k)?.get(l)||0)}</tr>)}</React.Fragment>
 })}
 </tbody></table></div>
 <p>¹ До спільної статті податку на прибуток і акцизу. Знос і податки ФОП враховано в операційних витратах. Це управлінська оцінка. Нуль за відсутності проводок не підтверджує відсутність витрати.</p>
 </section>
}
function Model({a,b}:{a:Statement;b?:Statement}){
 const suggestions=estimate(a,b)
 const [fx,setFx]=useState('0'),[vr,setVr]=useState('0'),[clean,setClean]=useState(false)
 const valid=[fx,vr].every(v=>v!==''&&Number.isFinite(+v)&&+v>=0)
 const calc=scenario(a,+fx,+vr,clean)
 const prefill=()=>{
  const sum=(fixed:boolean)=>suggestions.filter(s=>s.fixed===fixed).reduce((n,s)=>n+s.amount,0).toFixed(2)
  setFx(sum(true));setVr(sum(false))
 }
 return <section className="panel plmodel" id="plmodel">
 <div className="line"><h2>Точка беззбитковості</h2><button onClick={()=>{setFx('0');setVr('0');setClean(false)}}>Скинути сценарій</button></div>
 <p>Модель на вибраний період до податку на прибуток та акцизу. Введіть додаткові витрати, які ще не провели. Основний звіт не зміниться.</p>
 {suggestions.length>0&&<div className="plhint"><strong>Якщо умови минулого місяця збереглися</strong>
 <p>{suggestions.map(s=>titles[s.k]+' '+money(s.amount,2)+(s.fixed?'':' ('+pc(s.rate)+' чекового виторгу)')).join(' · ')}. Ставки виведено з попереднього місяця, суми потребують підтвердження.</p>
 <button onClick={prefill}>Підставити оцінку · {money(suggestions.reduce((n,s)=>n+s.amount,0),2)}</button></div>}
 <div className="plinputs"><label>Додаткові постійні, ₴<input type="number" min="0" step="0.01" value={fx} onChange={e=>setFx(e.target.value)}/></label>
 <label>Додаткові змінні, ₴<input type="number" min="0" step="0.01" value={vr} onChange={e=>setVr(e.target.value)}/></label>
 <label><input type="checkbox" checked={clean} onChange={e=>setClean(e.target.checked)}/> Без інвентаризації</label></div>
 {valid?<div className="plcards" aria-live="polite">
 <div>Потрібний дохід<b>{money(calc.threshold)}</b>Запас {pc(calc.buffer)}</div>
 <div>Операційний результат<b>{money(calc.operating,2)}</b>Маржа {pc(ratio(calc.operating,a.v.income))}</div>
 <div>Після статті податків<b>{money(calc.result,2)}</b>За незмінного податку й акцизу</div>
 </div>:<p role="alert">Введіть невід’ємні суми.</p>}
 {valid&&<p>Постійні витрати {money(calc.fixed)} ділимо на частку доходу після змінних витрат ({pc(ratio(a.v.income-calc.variable,a.v.income))}). За недодатної частки або від’ємних постійних витрат поріг не визначаємо.</p>}
 <p>Змінні витрати включають пряму собівартість без інвентаризації, комісії агрегаторів і банку, роялті та маркетинг франшизи. Решту вважаємо постійними на цей період, включно з оплатою праці та коригуванням запасів, якщо його залишено. Структура продажів незмінна.</p>
 </section>
}

type Props={block:Block;range:Dates;previous:Dates|null;grain:string;setGrain:(s:string)=>void}
export default function ProfitLoss({block,range,previous,grain,setGrain}:Props){
 const [metric,choose]=useState<Key>('result')
 const a=statement(block,range),b=previous?statement(block,previous):undefined
 const {v}=a,warnings=gaps(block,range),baseWarnings=b?gaps(block,b.r):[]
 const [cumulative,setCumulative]=useState(true)
 const suggestions=estimate(a,b)
 const reserve=suggestions.reduce((sum,x)=>sum+x.amount,0)
 const periods=new Map<string,Dates>()
 for(const [d] of [...block.checks].sort(([x],[y])=>x.localeCompare(y))){
  if(d<range.from||d>range.to)continue
  const k=grainLabel(d,grain)
  periods.set(k,{from:periods.get(k)?.from||d,to:d})
 }
 const points=Array.from(periods,([k,r])=>({label:grain==='month'?k:short(r.from),period:rangeText(r),value:statement(block,r).v[metric]}))
 if(cumulative)for(let j=1;j<points.length;j++)points[j].value+=points[j-1].value
 const bridge=[
  ['За чеками',a.sales,a.cost],['Видаткові накладні',v.invoice,v.goods],
  ['Решта різниці',v.income-a.sales-v.invoice,v.cogs-a.cost-v.goods],['За обліком',v.income,v.cogs]
 ] as const
 const contributions=b?(['income','cogs','opex','tax'] as Key[]).map(k=>({k,delta:(v[k]-b.v[k])*(k==='income'?1:-1)})):[] 
 return <div className="pl">
 <div className="plcards pltop">{(['result','income','gross','operating'] as Key[]).map(k=><div key={k}>
 {titles[k]}<b>{money(v[k])}</b><span>{k==='income'?num(a.count)+' чеків':pc(ratio(v[k],v.income))+' доходу'}</span>
 {b&&<span className="plchange"> · {signed(v[k]-b.v[k])}</span>}</div>)}</div>
 {(warnings.length>0||baseWarnings.length>0)&&<aside className="plwarn"><AlertCircle size={19}/><div><strong>{warnings.length?'Попередній результат':'Перевірте базу порівняння'}</strong>
 {warnings.map(s=><div key={s}>{s}</div>)}{baseWarnings.map(s=><div key={s}>База · {s}</div>)}
 Зарплати, оренда та інші нарахування відображені на дату проводки. {!full(range)?'Частина витрат може припасти на інші дні.':'Перевірте закриття місяця.'}
 {reserve>0&&<div className="plreserve">Якщо витрати надійдуть за умовами попереднього місяця, залишиться <strong>{money(v.result-reserve,2)}</strong>. <button onClick={()=>document.getElementById('plmodel')?.scrollIntoView({block:'start'})}>Перевірити сценарій ↓</button></div>}</div></aside>}
 <div className="plgrid"><section className="panel">
 <div className="line"><h2>Динаміка, ₴</h2><div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([g,n])=><button key={g} aria-pressed={g===grain} onClick={()=>setGrain(g)}>{n}</button>)}</div></div>
 <div className="plcontrol"><select aria-label="Показник P&L" value={metric} onChange={e=>choose(e.target.value as Key)}>{keys.map(k=><option key={k} value={k}>{titles[k]}</option>)}</select><label><input type="checkbox" checked={cumulative} onChange={e=>setCumulative(e.target.checked)}/> Накопичено</label></div>
 <div className="plchart"><ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{top:8,right:10,left:0,bottom:0}}>
 <CartesianGrid vertical={false} stroke="#eee6e3"/><XAxis dataKey="label" tick={{fontSize:11}} minTickGap={20} axisLine={false} tickLine={false}/>
 <YAxis width={58} tick={{fontSize:11}} tickFormatter={n=>Math.abs(n)>=1000?num(n/1000,1)+'к':num(n)} axisLine={false} tickLine={false}/>
 <Tooltip labelFormatter={(_,p)=>p?.[0]?.payload?.period} formatter={n=>[money(Number(n),2),titles[metric]]} cursor={{fill:'#f6efed'}}/>
 <ReferenceLine y={0} stroke="#a39393"/><Bar dataKey="value" maxBarSize={50} radius={[4,4,0,0]} animationDuration={350} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}>{points.map(p=><Cell key={p.period} fill={p.value<0?'#c46544':'#197768'}/>)}</Bar></BarChart></ResponsiveContainer></div>
 <p>{cumulative?'Сума від початку періоду. ':''}За датами обліку в межах вибраного періоду. Місячні витрати не розподіляються по днях.</p>
 </section>
 <section className="panel plbridge"><h2>{b?'Що змінило результат':'Структура витрат'}</h2>
 {b?<><p>Вплив на результат проти бази</p>{contributions.map(x=><div className="plbar" key={x.k}>{titles[x.k]}<strong className={x.delta<0?'minus':'plus'}>{signed(x.delta)}</strong><i style={{background:x.delta<0?'#c46544':'#197768',width:100*Math.abs(x.delta)/Math.max(1,...contributions.map(i=>Math.abs(i.delta)))+'%'}}/></div>)}
 <div className="line"><strong>Зміна за період</strong><strong>{signed(v.result-b.v.result,2)}</strong></div></>:keys.filter(k=>!totals.includes(k)&&!['invoice','receipts'].includes(k)).sort((x,y)=>v[y]-v[x]).slice(0,5).map(k=><div key={k} className="plbar">{titles[k]}<strong>{pc(ratio(v[k],v.income))}</strong><i style={{width:Math.min(100,Math.max(0,ratio(v[k],v.income)||0))+'%'}}/></div>)}
 <p>Без коригування запасів результат склав би {money(v.result+v.inventory,2)}.</p>
 </section></div>
 <Ledger {...{a,b}}/>
 <section className="panel"><h2>Звірка з чеками</h2><div className="scroll"><table><thead><tr><th>Джерело</th><th>Дохід, ₴</th><th>Собівартість, ₴</th><th>Різниця, ₴</th></tr></thead>
 <tbody>{bridge.map(([name,x,y],i)=><tr key={name} className={i===3?'pltotal':''}><td>{name}</td><td>{num(x,2)}</td><td>{num(y,2)}</td><td>{num(x-y,2)}</td></tr>)}</tbody></table></div>
 <p>Решта різниці охоплює інші проводки, логістику, списання, інвентаризацію й можливий зсув дат. Знижки вже відображені у доході. Комісії агрегаторів узято з обліку без повторного віднімання 23% Glovo.</p></section>
 <Model key={previous?.from||'off'} {...{a,b}}/>
 </div>
}


