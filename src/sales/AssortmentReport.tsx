import React,{useMemo,useState} from 'react'
import {Download,ChevronRight} from 'lucide-react'
import {CartesianGrid,LineChart,Line,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {short,type Row,type Dates} from './economics'
import {analyze} from './elasticity'
import {assortment,basket,review,pair,removal,trajectory,type Category,type Product} from './assortment'
import {consistent} from './reserves'
import type {Block} from './pnl'
import './assortment.css'

type Props={rows:Row[];base:Row[];range:Dates;previous:Dates|null;grain:string;setGrain:(s:string)=>void;block:Block}
type Scope=ReturnType<typeof analyze>
const num=(x:number,d=0)=>x==null?'—':x.toLocaleString('uk-UA',{maximumFractionDigits:d,minimumFractionDigits:d})
const signed=(x:number,d=0)=>x==null?'—':(x>0?'+':'')+num(x,d)
const money=(x:number,d=0)=>x==null?'—':num(x,d)+'\u00a0₴'
const percent=(x:number)=>x==null?'—':num(x,1)+'%'
const period=(r:Dates)=>short(r.from)+' – '+short(r.to)+'.'+r.to.slice(0,4)
const label=(g:Category)=>g.name+(g.unit==='serv'?'':g.unit==='pcs'?' · шт.':' · '+g.unit)
const badges={gain:'Зростає',loss:'Спад',small:'Мало даних',absent:'Немає продажів',new:'Лише зараз',other:'Інша динаміка'}
const titles=(v:Product)=>v.name+' · '+v.codes.join(' / ')
function csv(groups:Category[],channel:string,r:Dates,p:Dates){
 const quote=(s:string)=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const head=['Період','База','Канал','Група','Од.','Страва','Артикули','Сигнал','Чеків','Одиниць','Од. на 100 у базі','Од. на 100','Частка у базі %','Частка %','Зміна в. п.','ВП грн','ВП на 100','ВП на 100 у базі','Дні продажів']
 const rows=groups.flatMap(g=>g.list.map(d=>[...[period(r),p?period(p):'',channel,g.name,g.unit,d.name,d.codes.join(' / '),badges[d.sign]].map(quote),
  ...[d.one?.orders||0,d.one?.qty||0,d.prior,d.rate,d.previousShare,d.currentShare,d.pp,d.one?.profit,d.one?.gp100,d.zero?.gp100,d.one?.days||0].map(n=>n==null?'':n.toFixed(4).replace('.',','))]))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows].map(x=>x.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='Marmoo-menu-'+r.from+'-'+r.to+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function Simulation({d,t,rest}:{d:Product;t:Product;rest:ReturnType<typeof basket>}){
 const [part,move]=useState(50),[lost,loss]=useState(0)
 const v=removal(d,t,rest.side,t?part:0,lost)
 return <section className="panel amSim"><div className="line"><h2>Якщо вилучити страву</h2><button onClick={()=>{move(50);loss(0)}}>Скинути</button></div>
 <p><b>{d.name}</b> · {num(d.one.qty)} од. · {money(d.one.profit,2)} валового прибутку</p>
 {!v?<p>Бракує собівартості. Сценарій недоступний для цієї пари.</p>:<>
 {t?<><label>Перейде на іншу страву <b>{part}%</b></label><input aria-label="Частка заміщення" type="range" min="0" max="100" step="5" value={part} onChange={e=>move(+e.target.value)}/>
 <p>Заміна · {t.name} · {money(t.one.profit/t.one.qty,2)} за одиницю після собівартості</p></>:<p>У цій групі немає іншої доступної позиції. Заміщення нульове.</p>}
 <label>Втрата супутнього прибутку <b>{rest.side==null?'—':lost+'%'}</b></label>
 <input aria-label="Втрата супутнього прибутку" type="range" min="0" max="100" step="5" disabled={rest.side==null} value={lost} onChange={e=>loss(+e.target.value)}/>
 {rest.omitted>0&&<p className="amWarn">{rest.side==null?'Бракує собівартості решти кошика. Показано тільки прямий ефект заміни.':'Супутні втрати враховано лише для чеків із відомою собівартістю решти кошика.'}</p>}
 <div className="amResult"><span>Зміна валового прибутку за період</span><strong className={v.delta<0?'minus':'plus'}>{signed(v.delta,2)} ₴</strong>
 {v.coverage==null||v.coverage>100?'Повне заміщення не покриває втрат.':'Для збереження результату потрібно замістити '+percent(v.coverage)+' обсягу.'}</div>
 <div className="amPair">Прибуток від заміни <b>{money(v.recaptured,2)}</b></div>
 <div className="amPair">Втрати за іншими позиціями <b>{money(v.exposure,2)}</b></div>
 <p>Одна заміна на кожну перенесену одиницю. Для решти обсягу застосовано обрану частку втрат від інших позицій у тих самих чеках. Ціни й собівартість сталі. Комісії та постійні витрати не враховано.</p></>}
 </section>
}
function Detail({d,t,scope,range,previous,grain,setGrain}:{d:Product;t:Product;scope:Scope}&Pick<Props,'range'|'previous'|'grain'|'setGrain'>){
 const rest=useMemo(()=>basket(scope,d),[scope,d])
 const plot=useMemo(()=>trajectory(scope,d,t,range,previous,grain),[scope,d,t,range,previous,grain])
 const a=t?pair(d,t,'one',scope.n):null,b=t&&previous?pair(d,t,'zero',scope.m):null
 const opposite=t&&((d.sign==='loss'&&t.sign==='gain')||(d.sign==='gain'&&t.sign==='loss'))
 const message=!t?'Оберіть групу з кількома позиціями для порівняння.':!d.ready||!t.ready?'Замало зіставних продажів для висновку про заміну. Перевірте дні доступності.':
  a.count>=5&&a.lift>1.2?'Ці страви частіше купують разом, ніж за незалежного вибору. Перевірте їхню роль у спільних замовленнях перед вилученням.':
  opposite&&a.count<5?'Динаміка протилежна, але спільних чеків замало для оцінки зв’язку.':opposite?'Частки й продажі на 100 чеків рухаються в різні боки. Це привід перевірити можливу заміну з урахуванням цін, промо та наявності.':'Частки та продажі на 100 чеків не показують ознак заміни.'
 return <>
 <section className="panel">
 <div className="line"><h2>Динаміка пари · одиниць на 100 чеків</h2><div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([k,n])=><button key={k} aria-pressed={grain===k} onClick={()=>setGrain(k)}>{n}</button>)}</div></div>
 <div className="amLegend"><b>{d.name}</b>{t&&<b>{t.name}</b>}</div>
 <div className="amPlot"><ResponsiveContainer width="100%" height="100%"><LineChart data={plot} margin={{left:-18,right:12,top:10}}>
 <CartesianGrid vertical={false} stroke="#efe8e1"/><XAxis dataKey="from" tickFormatter={short} tickLine={false} axisLine={false} minTickGap={24} tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} tickLine={false} axisLine={false}/>
 <Tooltip labelFormatter={(_,p)=>p?.[0]?.payload?period(p[0].payload):''} formatter={(v,n)=>[num(Number(v),2),n]}/>
 {plot.some(x=>x.past)&&<ReferenceLine x={range.from} stroke="#968587" strokeDasharray="4 3"/>}
 <Line dataKey="focus" name="Обрана страва" stroke="#7c2441" dot={{r:2}} strokeWidth={2.4} isAnimationActive={false}/>
 {t&&<Line dataKey="target" name="Друга страва" stroke="#148575" dot={{r:2}} strokeWidth={2.4} isAnimationActive={false}/>}
 </LineChart></ResponsiveContainer></div>
 {plot.some(x=>x.past)&&<p>Ліворуч від пунктиру — база. Інтервали обмежено датами кожного періоду.</p>}
 <div className="amSignal"><b>{message}</b>
 {a&&<p>Спільних чеків — {num(a.count)} із {num(d.one.orders)} ({percent(a.share)}). Частота спільної покупки відносно незалежного вибору — {num(a.lift,2)}×{b?.lift!=null?' проти '+num(b.lift,2)+'× у базі':''}. {a.count<5?'Менше п’яти збігів, оцінка нестійка.':''}</p>}
 {t&&<p>Типова ціна до знижок · перша страва {d.zero?money(d.zero.price)+' → ':''}{money(d.one.price)}, друга {t.zero?money(t.zero.price)+' → ':''}{money(t.one.price)}.</p>}</div>
 </section>
 <div className="amGrid">
 <section className="panel"><h2>Що ще є в чеку</h2><p>{titles(d)}</p>
 <div className="amPair">Чеки з цією стравою <b>{d.one.orders}</b></div>
 <div className="amPair">Без інших позицій меню <b>{rest.singles} · {percent(rest.share)}</b></div>
 <div className="amPair">Валовий прибуток решти кошика <b>{money(rest.side,2)}</b></div>
 {rest.omitted>0&&<p className="amWarn">Для супутнього прибутку та сценарію пропущено чеків із неповною собівартістю інших позицій — {rest.omitted}.</p>}
 {rest.cross.length?<div className="scroll"><table><thead><tr><th>Супутня позиція</th><th>Чеки</th><th>Частка</th><th>Частота</th></tr></thead>
 <tbody>{rest.cross.slice(0,8).map(x=><tr key={x.d.key}><td>{x.d.name}</td><td>{x.count}</td><td>{percent(x.share)}</td><td>{num(x.lift,2)}×</td></tr>)}</tbody></table></div>:<p>Немає пар із трьома чи більше спільними чеками.</p>}
 <p>Частка серед чеків з обраною стравою. Частота 1× відповідає незалежному вибору. Чек із кількома позиціями може бути в кількох рядках. Самостійна покупка не доводить, що страва привела гостя.</p>
 </section>
 <Simulation key={d.key+(t?.key||'')} d={d} t={t} rest={rest}/>
 </div></>
}

export default function AssortmentReport(props:Props){
 const {rows,base,range,previous,block}=props
 const [channel,setChannel]=useState('Зал'),[min,setMin]=useState(20),[q,search]=useState(''),[mode,setMode]=useState('all')
 const [key,setKey]=useState(''),[main,choose]=useState(''),[second,select]=useState('')
 const scope=useMemo(()=>analyze(rows,base,channel,range,previous),[rows,base,channel,range,previous])
 const groups=useMemo(()=>assortment(scope,range,previous,min),[scope,range,previous,min])
 const pairs=useMemo(()=>review(groups,scope.n),[groups,scope.n])
 const valid=useMemo(()=>consistent(rows,block,range)&&(!previous||consistent(base,block,previous)),[rows,base,block,range,previous])
 const names=[...new Set(['Зал',...rows.map(r=>r.channel),...base.map(r=>r.channel)])]
 const current=groups.find(x=>x.key===key)||groups.find(x=>/бургери та мелти/i.test(x.name)&&x.a.orders>0)||groups[0]
 const reset=(value:string)=>{setKey(value);choose('');select('')}
 const options=groups.flatMap(g=>g.list.map(d=>({g,d}))).filter(({d})=>
   [d.name,d.category,d.aliases,d.codes.join(' ')].join(' ').toLocaleLowerCase('uk').includes(q.trim().toLocaleLowerCase('uk')))
 const view=options.filter(({d})=>mode==='all'||mode===d.sign||mode==='promo'&&d.sign==='gain'&&d.one.gp100>0&&d.zero.gp100!=null&&d.one.gp100>d.zero.gp100||mode==='low'&&d.one?.profit!=null&&d.one.profit>0&&d.one.orders<min)
 view.sort((a,b)=>mode==='promo'?(b.d.one.gp100-b.d.zero.gp100)-(a.d.one.gp100-a.d.zero.gp100):mode==='low'?a.d.one.profit-b.d.one.profit:mode==='gain'?b.d.delta-a.d.delta:mode==='loss'?a.d.delta-b.d.delta:(b.d.one?.profit||0)-(a.d.one?.profit||0))
 if(!valid)return <section role="alert" className="panel">Не збігаються денні суми або кількість чеків. Оновіть звіт для повторної звірки.</section>
 if(!current)return <section className="panel"><h2>У цьому каналі немає продажів страв</h2>{names.map(x=><button key={x} onClick={()=>setChannel(x)}>{x}</button>)}</section>
 const g=current,comparable=g.compare,active=g.list.filter(x=>x.one)
 const d=active.find(x=>x.key===main)||active.filter(x=>x.sign==='loss').sort((a,b)=>a.delta-b.delta)[0]||active[0]
 const other=active.filter(x=>x.key!==d?.key)
 const t=other.find(x=>x.key===second)||other.filter(x=>x.sign==='gain'&&x.one.profit!=null).sort((a,b)=>b.delta-a.delta)[0]||other.find(x=>x.one.profit!=null)||other[0]
 const pick=(g:Category,x:Product)=>{setKey(g.key);choose(x.key);select('');document.getElementById('amGroup')?.scrollIntoView()}
 const scale=Math.max(.01,...g.list.map(x=>Math.abs(x.delta||0)))
 return <div className="am">
 <div className="amTools" id="amGroup">
 <label>Канал<select aria-label="Канал асортименту" value={channel} onChange={e=>{setChannel(e.target.value);reset('');setMode('all');search('')}}>{names.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Група порівняння<select aria-label="Група порівняння" value={g.key} onChange={e=>reset(e.target.value)}>{groups.map(x=><option key={x.key} value={x.key}>{label(x)}</option>)}</select></label>
 <label>Мінімум чеків<select aria-label="Мінімум чеків" value={min} onChange={e=>setMin(+e.target.value)}>{[5,10,20,30,50].map(v=><option key={v}>{v}</option>)}</select></label>
 {pairs.length>0&&<button onClick={()=>document.getElementById('amReview')?.scrollIntoView()}>Пари для перевірки · {pairs.length} ↓</button>}
 <button onClick={()=>document.getElementById('amTable')?.scrollIntoView()}>Усі страви ↓</button>
 </div>
 <div className="amCards">
 <div>Одиниць на 100 чеків<strong>{num(g.a.rate,2)}</strong>{comparable?'Було '+num(g.b.rate,2)+' · '+signed(g.a.rate-g.b.rate,2):num(g.a.units)+' од.'}</div>
 <div>Частка чеків із групою<strong>{percent(g.a.reach)}</strong>{g.a.orders} з {num(scope.n)} чеків каналу</div>
 <div>Валовий прибуток на 100 чеків<strong>{money(g.a.gp100)}</strong>{comparable&&g.gpDelta!=null?'Зміна '+signed(g.gpDelta,2)+' ₴':'До комісій'}</div>
 <div>Валовий прибуток групи<strong>{money(g.a.gp)}</strong>{comparable?'Було '+money(g.b.gp):'Валовий прибуток'}</div>
 </div>
 {!comparable&&<p className="amWarn">Для оцінки перетікання потрібні продажі каналу в обох періодах. Виберіть минулий місяць або іншу базу порівняння.</p>}
 {g.excluded>0&&<p className="amWarn">У суми валового прибутку групи за обидва періоди не включено позицій з неповною собівартістю — {g.excluded}. Їхній обсяг продажів враховано.</p>}
 <section className="panel">
 <div className="line"><h2>{comparable?'Як змінився попит у групі':'Структура групи'}</h2><b>{label(g)}</b></div>
 {comparable&&<div className="amFlow"><span>Зниження <b className="minus">−{num(g.loss,2)}</b></span><span>Зростання <b className="plus">+{num(g.gain,2)}</b></span><span>Чиста зміна <b>{signed(g.gain-g.loss,2)}</b></span></div>}
 <p>{comparable?'На 100 чеків каналу приріст одних позицій міг перекрити до '+num(g.offset,2)+' од. спаду інших усередині групи. Це межа збігу змін, а не кількість переходів гостей. ':''}Натисніть назву, щоб перевірити пару та сценарій вилучення.</p>
 <div className="scroll"><table><thead><tr><th>Страва</th>{comparable&&<th>Зміна на 100</th>}<th>Од. на 100</th><th>Частка одиниць</th>{comparable&&<th>Зміна, в. п.</th>}<th>Чеки</th><th>Валовий прибуток, ₴</th></tr></thead>
 <tbody>{[...g.list].sort((a,b)=>comparable?a.delta-b.delta:b.rate-a.rate).map(x=><tr key={x.key}>
 <td><button disabled={!x.one} aria-pressed={d?.key===x.key} onClick={()=>{choose(x.key);select('')}}><ChevronRight size={14}/>{x.name}</button></td>
 {comparable&&<td><div className="amBar"><span className={x.delta<0?'minus':'plus'}>{signed(x.delta,2)}</span><i><u style={{width:Math.abs(x.delta)/scale*50+'%',background:x.delta<0?'#c46544':'#178375',left:(x.delta<0?50-Math.abs(x.delta)/scale*50:50)+'%'}}/></i></div></td>}
 <td>{num(x.rate,2)}</td><td>{percent(x.currentShare)}</td>{comparable&&<td>{signed(x.pp,1)}</td>}<td>{num(x.one?.orders||0)}</td><td>{num(x.one?.profit)}</td></tr>)}</tbody></table></div>
 </section>
 {d&&<><div className="amSelect" id="amSelection"><label>Обрана страва<select aria-label="Обрана страва" value={d.key} onChange={e=>{choose(e.target.value);select('')}}>{active.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
 {t&&<label>Порівняти з<select aria-label="Друга страва" value={t.key} onChange={e=>select(e.target.value)}>{other.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</select></label>}</div>
 <Detail {...{d,t,scope}} {...props}/></>}
 {pairs.length>0&&<section className="panel" id="amReview">
 <h2>Пари для перевірки · {channel}</h2>
 <p>По одній парі з протилежною динамікою на групу й одиницю виміру. Спершу обираємо пари з частотою нижче 1× і хоча б п’ятьма спільними чеками. Далі — за найбільшим збігом спаду та приросту на 100 чеків. Натисніть на пару, щоб відкрити графік.</p>
 <div className="scroll"><table><thead><tr><th>Спад → зростання</th><th>Збіг, од. / 100</th><th>Разом</th><th>Частота</th><th>Що перевірити</th><th>Група</th></tr></thead>
 <tbody>{pairs.map(v=><tr key={v.g.key}><td><button onClick={()=>{setKey(v.g.key);choose(v.d.key);select(v.t.key);requestAnimationFrame(()=>document.getElementById('amSelection')?.scrollIntoView())}}>{v.d.name} → {v.t.name}</button></td>
 <td>{num(v.match,2)}</td><td>{v.count}</td><td>{num(v.lift,2)}×</td><td>{v.count<5?'Мало спільних чеків':v.lift<1?'Можлива заміна':v.lift>1.2?'Спільні замовлення':'Промо й наявність'}</td><td>{label(v.g)}</td></tr>)}</tbody></table></div>
 </section>}
 <section className="panel" id="amTable">
 <div className="line"><h2>Усе меню · {channel}</h2><button onClick={()=>csv(groups,channel,range,previous)}><Download size={14}/>Усі групи · CSV</button></div>
 <div className="amTools"><input type="search" aria-label="Пошук в асортименті" placeholder="Страва, група або артикул" value={q} onChange={e=>search(e.target.value)}/>
 <div className="seg">{Object.entries({all:'Усі',gain:'Зростання',loss:'Спад',promo:'Тест просування',low:'Малий обсяг'}).map(([k,v])=><button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{v}</button>)}</div></div>
 <p>{mode==='promo'?'Збільшилися частка, кількість та валовий прибуток на 100 чеків. Першими йдуть позиції з найбільшим приростом прибутку. Спробуйте помітніше розміщення й перевірте результат усієї групи.':mode==='low'?'Менше '+min+' чеків і додатний валовий прибуток. Спершу перевірте дні продажів, наявність та роль у кошику. Невеликий обсяг сам по собі не є підставою для вилучення.':'Зростання і спад позначено лише за одночасної зміни частки в групі та продажів на 100 чеків в одному напрямку.'}</p>
 {view.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Сигнал</th><th>Чеків</th><th>Днів</th><th>Од. / 100</th><th>Δ од. / 100</th><th>Δ частки, в. п.</th><th>Δ ВП / 100, ₴</th><th>Валовий прибуток, ₴</th><th>Група</th></tr></thead>
 <tbody>{view.map(({d:x,g:c})=><tr key={x.key}><td><button disabled={!x.one} onClick={()=>pick(c,x)}><ChevronRight size={14}/>{x.name}</button></td>
 <td className={x.sign==='gain'?'plus':x.sign==='loss'?'minus':''}>{badges[x.sign]}</td><td>{num(x.one?.orders||0)}</td><td>{num(x.one?.days||0)}</td><td>{num(x.rate,2)}</td><td>{signed(x.delta,2)}</td><td>{signed(x.pp,1)}</td><td>{x.one?.gp100!=null&&x.zero?.gp100!=null?signed(x.one.gp100-x.zero.gp100,2):'—'}</td><td>{num(x.one?.profit)}</td><td>{label(c)}</td></tr>)}</tbody></table></div>:<p>Немає збігів. Змініть пошук або виберіть «Усі».</p>}
 <details><summary>Як читати результати</summary>
 <p>Знаменник — усі унікальні чеки вибраного каналу. Об’єднуємо артикули в межах групи та одиниці. Враховуємо додатні продажі без повернень, службових рядків та харчування персоналу. Частку одиниць рахуємо всередині групи. Валовий прибуток (ВП) — виторг після знижок мінус собівартість, до комісій та операційних витрат.</p>
 <p>Сигнали вимагають щонайменше {min} чеків зі стравою в кожному періоді та продажів у третині календарних днів кожного періоду, мінімум у три дні. Відсутність продажів може означати зміну меню або недоступність. Оцінка пар зі спільними покупками виділяє щонайменше 5 спільних чеків та частоту понад 1,2×. Це орієнтири перевірки, а не доказ причинного зв’язку.</p>
 <p>За замовчуванням порівнюємо найбільший зіставний спад із найбільшим зіставним зростанням за наявної собівартості другої страви. Якщо пари немає, доступні найчастіше замовлювані позиції. Сценарій із заміщенням 50% — початкове припущення. Налаштування не змінюють меню SYRVE.</p></details>
 </section></div>
}


