import React,{useMemo,useState} from 'react'
import {Download,ChevronRight} from 'lucide-react'
import {CartesianGrid,ComposedChart,ResponsiveContainer,Bar,Cell,Line,Tooltip,XAxis,YAxis} from 'recharts'
import {days,short,type Dates,type Row} from './economics'
import {consistent} from './reserves'
import type {Block} from './pnl'
import {analyze,categoryImpact,bridge,scenario,history,tags,pctChange,type Dish} from './elasticity'
import './pricing.css'

type Props={rows:Row[];base:Row[];range:Dates;previous:Dates|null;grain:string;setGrain:(s:string)=>void;block:Block}
const num=(n:number,d=0)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('uk-UA',{maximumFractionDigits:d,minimumFractionDigits:d})
const cash=(n:number,d=0)=>n==null?'—':num(n,d)+'\u00a0₴'
const sign=(n:number,d=0)=>n==null?'—':(n>0?'+':'')+num(n,d)
const pct=(n:number)=>n==null?'—':sign(n,1)+'%'
const moneyDelta=(n:number)=>n==null?'—':sign(n)+' ₴'
const label=(r:Dates)=>short(r.from)+' – '+short(r.to)+'.'+r.to.slice(0,4)
const priority=(x:Dish)=>x.status==='test'?0:x.status==='keep'?1:x.status==='review'?2:x.one&&x.zero?3:4
const priceIdea=(x:Dish)=>x.status==='test'?Math.max(1,Math.round(x.one.price*.925/10)*10-1):x.one.price
const difference=(a:number,b:number)=>a!=null&&b!=null?a-b:null

function exportCSV(list:Dish[],r:Dates,p:Dates,channel:string,dow:number){
 const quote=(s:string)=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const head=['Період','База','Канал','День','Група','Страва','Артикули','Оцінка','Типова ціна бази','Типова ціна','Фактична ціна бази','Фактична ціна','Продано в базі','Продано','Чеки каналу в базі','Чеки каналу','Од. на 100 у базі','Од. на 100','ВП бази','ВП','ВП на 100 у базі','ВП на 100','Зміна ВП на 100','Дугова еластичність','Приклад ціни','Поріг, од.']
 const data=list.map(x=>{
  const a=x.one,b=x.zero,idea=x.status==='test'?priceIdea(x):null
  return [...[label(r),p?label(p):'',channel,days[dow]||'Усі',x.category,x.name,x.codes.join(' / '),tags[x.status]].map(quote),
   ...[b?.price,a?.price,b?.paid,a?.paid,b?.qty,a?.qty,b?.checks,a?.checks,b?.q100,a?.q100,b?.profit,a?.profit,b?.gp100,a?.gp100,x.diff,x.elasticity,idea,idea?scenario(a,idea,0)?.need:null].map(n=>n==null?'':n.toFixed(4).replace('.',','))]
 })
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...data].map(x=>x.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='Marmoo-price-'+r.from+'-'+r.to+'.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}

function Trial({dish}:{dish:Dish}){
 const a=dish.one,b=dish.zero
 const [price,setPrice]=useState(String(priceIdea(dish))),[growth,setGrowth]=useState(0)
 if(!(a.profit>0))return <section className="panel"><h2>Тест ціни</h2><p>Для порога потрібні додатний валовий прибуток і повна собівартість.</p></section>
 const test=scenario(a,+price,growth)
 const choices=[...new Set([b?.price,a.price,priceIdea(dish),Math.round(a.price*.9),Math.round(a.price*1.05)].filter(x=>x>0))].sort((x,y)=>x-y)
 return <section className="panel peTrial">
 <div className="line"><h2>Тест ціни</h2><button onClick={()=>{setPrice(String(priceIdea(dish)));setGrowth(0)}}>Скинути</button></div>
 <p>Поріг для збереження {cash(a.profit,2)} валового прибутку за {num(a.checks)} чеків каналу.</p>
 <label>Ціна до знижок, ₴ <input aria-label="Тестова ціна" type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
 <div className="peChips">{choices.map(v=><button key={v} aria-pressed={v===+price} onClick={()=>setPrice(String(v))}>{cash(v)}</button>)}</div>
 {test?<><div className="peGoal"><span>Щоб зберегти валовий прибуток</span>
 <strong>{test.need==null?'Поріг недосяжний':num(test.need)+' од.'}</strong>
 {test.need==null?'Ціна після знижок не покриває собівартість.':<span>{pct(test.rate)} до {num(a.qty)} од. · {num(test.per100,2)} на 100 чеків</span>}</div>
 <label>Зміна кількості <b>{sign(growth)}%</b></label>
 <input aria-label="Зміна кількості" type="range" min="-60" max="150" step="1" value={growth} onChange={e=>setGrowth(+e.target.value)}/>
 <div className="pePair"><span>Обсяг у сценарії</span><b>{num(test.volume)} од.</b></div>
 <div className="pePair"><span>Валовий прибуток</span><b>{cash(test.profit)}</b></div>
 <div className="pePair"><span>Зміна за період</span><b className={test.delta<0?'minus':'plus'}>{moneyDelta(test.delta)}</b></div></>:<p role="alert">Введіть додатну ціну.</p>}
 <p>Собівартість одиниці {cash(a.cost,2)}. Зберігаємо поточне співвідношення виторгу після та до знижок ({num(a.keep*100,1)}%). Обсяг задаєте ви. Ціна в меню не змінюється.</p>
 </section>
}

type Scope=ReturnType<typeof analyze>
function Focus({dish,scope,range,previous,grain,setGrain,dow}:{dish:Dish;scope:Scope;dow:number}&Pick<Props,'range'|'previous'|'grain'|'setGrain'>){
 const a=dish.one,b=dish.zero
 const parts=bridge(a,b),category=categoryImpact(scope.list,dish)
 const plot=useMemo(()=>[
  ...(previous&&previous.to<range.from?history(b,scope.base,previous,grain,dow).map(x=>({...x,past:true})):[]),
  ...history(a,scope.now,range,grain,dow).map(x=>({...x,past:false}))
 ],[dish,scope,grain,dow,range,previous])
 if(!a)return <section className="panel"><h2>{dish.name}</h2><p>У базі було продано {num(b.qty)} од. За вибраний період зіставних продажів немає. Перевірте наявність страви та артикул.</p></section>
 const guide=dish.status==='test'?'Після підвищення ціни знизилися продажі та валовий прибуток на 100 чеків. Перевірте промо на обмеженій вибірці.':dish.status==='keep'?'Валовий прибуток на 100 чеків зріс. Збережіть поточну ціну як контрольну для наступного тесту.':dish.status==='review'?'Перевірте маржу та витрати до наступної зміни ціни.':'Коефіцієнт не розраховано. '+tags[dish.status]+'.'
 return <div id="peFocus">
 <div className="peTitle"><div><small>{dish.category} · {dish.codes.join(' / ')}</small><h2>{dish.name}</h2></div><b className={'peTag '+dish.status}>{tags[dish.status]}</b></div>
 <div className="peCards">
 <div>Типова ціна<strong>{cash(a.price)}</strong><span>{b?'Було '+cash(b.price)+' · '+pct(pctChange(a.price,b.price)):'До знижок'}</span></div>
 <div>Одиниць на 100 чеків<strong>{num(a.q100,2)}</strong><span>{b?'Було '+num(b.q100,2)+' · '+pct(dish.movement):num(a.qty)+' од.'}</span></div>
 <div>Валовий прибуток на 100 чеків<strong>{cash(a.gp100)}</strong><span>{b?'Було '+cash(b.gp100)+' · '+pct(pctChange(a.gp100,b.gp100)):'До комісій'}</span></div>
 <div>Дугова еластичність<strong>{num(dish.elasticity,2)}</strong><span>{dish.reason?tags[dish.reason]:'За фактичною ціною'}</span></div>
 </div>
 <div className="peGrid"><section className="panel">
 <div className="line"><h2>Ціна й частота продажів</h2>
 <div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([k,v])=><button key={k} aria-pressed={grain===k} onClick={()=>setGrain(k)}>{v}</button>)}</div></div>
 <div className="peLegend">{plot.some(x=>x.past)&&<span>База</span>}<b>Одиниць на 100 чеків</b><em>Середня ціна після знижок, ₴</em></div>
 <div className="pePlot"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={plot} margin={{left:-15,right:-11,top:10}}>
 <CartesianGrid vertical={false} stroke="#eee6e3"/><XAxis dataKey="from" tickFormatter={short} tickLine={false} axisLine={false} tick={{fontSize:11}} minTickGap={18}/>
 <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false}/><YAxis yAxisId="price" orientation="right" tick={{fontSize:11}} tickLine={false} axisLine={false}/>
 <Tooltip labelFormatter={(_,p)=>p?.[0]?.payload?label(p[0].payload):''} formatter={(n,k)=>[num(Number(n),2),k]}/>
 <Bar dataKey="q100" name="Од. на 100 чеків" maxBarSize={44} radius={[3,3,0,0]} animationDuration={300} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}>{plot.map(v=><Cell key={v.from} fill={v.past?'#bfb2bb':'#18796e'}/>)}</Bar>
 <Line dataKey="paid" yAxisId="price" name="Фактична ціна, ₴" stroke="#ad4429" strokeWidth={2.3} dot={{r:1.8}} isAnimationActive={false}/>
 </ComposedChart></ResponsiveContainer></div>
 <p>{guide}</p>
 <div className="scroll"><table><thead><tr><th>Показник</th><th>База</th><th>Зараз</th></tr></thead><tbody>
 {([['Продано, од.','qty'],['Чеки зі стравою','orders'],['Дні продажів','days'],['Середня ціна після знижок, ₴','paid'],['Собівартість одиниці, ₴','cost'],['Валовий прибуток, ₴','profit']] as const).map(([n,k])=><tr key={k}><td>{n}</td><td>{num(b?.[k],['qty','orders','days'].includes(k)?0:2)}</td><td>{num(a[k],['qty','orders','days'].includes(k)?0:2)}</td></tr>)}
 </tbody></table></div>
 </section><Trial key={dish.key} dish={dish}/></div>
 {parts&&<section className="panel"><div className="line"><h2>Що змінило валовий прибуток страви</h2><strong>{moneyDelta(a.profit-b.profit)}</strong></div>
 <div className="peEffects">{Object.entries({traffic:'Чеки каналу',volume:'Кількість на чек',price:'Ціна після знижок',cost:'Собівартість'}).map(([k,v])=><div key={k}>{v}<b className={parts[k]<0?'minus':'plus'}>{moneyDelta(parts[k])}</b><i style={{background:parts[k]<0?'#c46544':'#18796e',width:100*Math.abs(parts[k])/Math.max(1,...Object.values(parts).map(Math.abs))+'%'}}/></div>)}</div>
 <p>Спочатку змінюємо кількість чеків каналу за базового продажу на чек, потім кількість одиниць на чек за базової маржі. Зміну ціни та собівартості рахуємо на поточному обсязі. Це арифметичні складники різниці.</p></section>}
 {category&&<section className="panel"><div className="line"><h2>Що відбулося з групою страв</h2><b>{dish.category}</b></div>
 <div className="peGroup"><div>Валовий на 100 чеків<b>{cash(category.prior,2)} → {cash(category.current,2)}</b></div>
 <div>Зміна за стравою<b className={dish.diff<0?'minus':'plus'}>{moneyDelta(dish.diff)}</b></div>
 <div>Інші позиції групи<b className={category.other<0?'minus':'plus'}>{moneyDelta(category.other)}</b></div>
 <div>Уся група<b className={category.delta<0?'minus':'plus'}>{moneyDelta(category.delta)}</b></div></div>
 <p>{dish.diff<0&&category.other>0?'Інші страви групи зросли за валовим прибутком на 100 чеків. Перед промо перевірте, чи не переключиться попит між стравами.':'Порівняйте всю групу за однакові дні тижня. Під час тесту відстежуйте також кількість чеків і прибуток закладу за день.'} Страва без продажів у періоді дає нульовий внесок. {category.excluded>0?'Пропущено позицій з неповною собівартістю — '+category.excluded+'.':''}</p></section>}
 <section className="panel"><h2>За якими цінами продавали</h2><p>Ціни до знижок. Перша й остання дати фіксують продажі за цією ціною. Між ними можуть бути перерви.</p>
 <div className="scroll"><table><thead><tr><th>Період</th><th>Ціна, ₴</th><th>Уперше</th><th>Востаннє</th><th>Днів</th><th>Обсяг</th><th>Частка</th></tr></thead><tbody>
 {[b,a].map((s,i)=>s?.prices.map(v=><tr key={i+'-'+v.price}><td>{i?'Зараз':'База'}</td><td>{num(v.price,2)}</td><td>{short(v.from)}</td><td>{short(v.to)}</td><td>{v.days}</td><td>{num(v.qty)}</td><td>{num(100*v.qty/s.qty,1)}%</td></tr>))}
 </tbody></table></div></section>
 </div>
}

export default function PricingReport(props:Props){
 const {rows,base,block,range,previous}=props
 const [channel,pick]=useState('Зал'),[group,selectGroup]=useState(''),[min,setMin]=useState(20),[dow,setDow]=useState(-1)
 const [query,search]=useState(''),[filter,setFilter]=useState('all'),[key,select]=useState(''),[sort,order]=useState('priority')
 const valid=useMemo(()=>consistent(rows,block,range)&&(!previous||consistent(base,block,previous)),[rows,base,block,range,previous])
 const scope=useMemo(()=>analyze(rows,base,channel,range,previous,min,dow),[rows,base,channel,range,previous,min,dow])
 const channels=[...new Set(['Зал',...rows.map(x=>x.channel),...base.map(x=>x.channel)])]
 const groups=[...new Set(scope.list.map(x=>x.category))].sort()
 const choices=scope.list.filter(x=>(!group||group===x.category)&&[x.name,x.aliases,x.codes.join(' ')].join(' ').toLocaleLowerCase('uk').includes(query.trim().toLocaleLowerCase('uk')))
 const qualified=choices.filter(x=>!x.reason)
 const list=choices.filter(x=>filter==='all'||(filter==='qualified'?!x.reason:filter==='thin'?!!x.reason:x.status===filter))
 list.sort((a,b)=>sort==='volume'?(b.one?.qty||0)-(a.one?.qty||0):sort==='down'?(a.diff??Infinity)-(b.diff??Infinity):sort==='up'?(b.diff??-Infinity)-(a.diff??-Infinity):priority(a)-priority(b)||(priority(a)===0?a.diff-b.diff:priority(a)===1?b.diff-a.diff:(b.one?.qty||0)-(a.one?.qty||0)))
 const active=list.find(x=>x.key===key)||list[0]
 const reset=()=>{selectGroup('');setDow(-1);search('');setFilter('all');setMin(20);select('');order('priority')}
 if(!valid)return <section className="panel" role="alert">Чеки, виторг або собівартість не збіглися з денними підсумками SYRVE. Оновіть дані кнопкою вгорі.</section>
 return <div className="pe">
 <div className="peTools">
 <select aria-label="Канал ціни" value={channel} onChange={e=>{pick(e.target.value);reset()}}>{channels.map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Група меню" value={group} onChange={e=>{selectGroup(e.target.value);select('')}}><option value="">Усі групи</option>{groups.map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="День тижня" value={dow} onChange={e=>setDow(+e.target.value)}><option value="-1">Усі дні</option>{days.map((n,i)=><option key={i} value={i}>{n}</option>)}</select>
 <input type="search" aria-label="Пошук ціни" placeholder="Страва або артикул" value={query} onChange={e=>{search(e.target.value);select('');setFilter('all')}}/>
 <button onClick={reset}>Скинути</button></div>
 <div className="peChips"><b>Чеків каналу · {num(scope.n)}{previous?' проти '+num(scope.m):''}</b>
 {Object.entries({all:'Усі',test:'Кандидати на промо',keep:'Утримати ціну',qualified:'З оцінкою',thin:'Без оцінки'}).map(([k,n])=>
 <button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);select('')}}>{n} · {k==='all'?choices.length:k==='qualified'?qualified.length:k==='thin'?choices.length-qualified.length:choices.filter(x=>x.status===k).length}</button>)}
 </div>
 <p>{previous?'Зіставлення двох періодів показує зв’язок із ціною. На попит також впливають промо, наявність, сезон і склад аудиторії.':'Без бази доступні поточні ціни та калькулятор. Для оцінки виберіть «Минулий місяць».'} Валовий прибуток рахуємо до комісій каналів і загальних витрат.</p>
 {active?<><div className="pePicker"><label>Вибрана страва<select aria-label="Вибрана страва" value={active.key} onChange={e=>select(e.target.value)}>{list.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</select></label><button onClick={()=>document.getElementById('peList')?.scrollIntoView()}>До таблиці ↓</button></div>
 <Focus key={active.key+channel+dow+range.from+range.to} dish={active} scope={scope} {...props} dow={dow}/></>:<section className="panel">За цими фільтрами немає страв. <button onClick={reset}>Показати всі</button></section>}
 <section className="panel" id="peList"><div className="line"><h2>Порівняння страв · {num(list.length)}</h2><button disabled={!list.length} onClick={()=>exportCSV(list,range,previous,channel,dow)}><Download size={15}/> CSV</button></div>
 <div className="peTools"><label>Мінімум чеків зі стравою за період <select aria-label="Поріг чеків" value={min} onChange={e=>setMin(+e.target.value)}>{[5,10,20,30,50].map(n=><option key={n}>{n}</option>)}</select></label>
 <select aria-label="Порядок страв" value={sort} onChange={e=>order(e.target.value)}><option value="priority">Пріоритет перевірки</option><option value="volume">За кількістю</option><option value="down">Спад ВП на 100</option><option value="up">Зростання ВП на 100</option></select></div>
 <p>ВП — валовий прибуток у гривнях. Натисніть назву, щоб перейти до історії цін і калькулятора.</p>
 <div className="scroll"><table><thead><tr><th>Страва</th><th>Оцінка</th><th>Ціна бази → зараз</th><th>Од. на 100 · база → зараз</th><th>Δ ВП на 100</th><th>Еластичність</th><th>Δ ВП за період</th></tr></thead>
 <tbody>{list.map(x=><tr key={x.key}><td><button aria-pressed={active?.key===x.key} onClick={()=>{select(x.key);document.getElementById('peFocus')?.scrollIntoView()}}><ChevronRight size={14}/>{x.name}</button></td>
 <td><span className={'peTag '+x.status}>{tags[x.status]}</span></td><td>{num(x.zero?.price,2)} → {num(x.one?.price,2)}</td><td>{num(x.zero?.q100,2)} → {num(x.one?.q100,2)}</td>
 <td className={x.diff==null?'':x.diff<0?'minus':'plus'}>{sign(x.diff,2)}</td><td>{num(x.elasticity,2)}</td><td>{sign(difference(x.one?.profit,x.zero?.profit),2)}</td></tr>)}</tbody></table></div>
 <details><summary>Як читати еластичність та оцінки</summary>
 <p>У межах одного каналу й дня тижня ділимо продані одиниці страви на всі унікальні чеки каналу й множимо на 100. Група та пошук не змінюють знаменник. Об’єднуємо варіанти назв у межах однієї групи та одиниці. Беремо додатні продажі без повернень, службових позицій і харчування персоналу. При нульовій собівартості в будь-якому рядку приховуємо прибуток страви.</p>
 <p>Типова ціна — ціна до знижок, за якою продано найбільше одиниць. Фактична — виторг після знижок, поділений на кількість. Для дугової еластичності ділимо відносну зміну продажів на 100 чеків на відносну зміну фактичної ціни. У кожній зміні знаменник — середнє двох періодів. Від’ємне значення вказує на протилежний рух ціни й попиту.</p>
 <p>Для оцінки в кожному періоді потрібно щонайменше {min} чеків зі стравою. Продажі мають бути принаймні у третині вибраних днів, мінімум у три дні. На типову ціну має припадати від 60% одиниць. Обидві ціни мають змінитися від 5% в одному напрямку. Це практичні обмеження вибірки, а не перевірка статистичної значущості.</p>
 <p>Кандидати на промо мають вищу ціну, менше одиниць і нижчий валовий прибуток на 100 чеків. Якщо ВП на 100 зріс, пропонуємо утримати ціну. Для промо наведено стартовий приклад близько −7,5% з округленням до ціни із закінченням 9. Результат тесту слід оцінювати за прибутком усієї групи на 100 чеків у зіставні дні тижня.</p></details>
 </section></div>
}

