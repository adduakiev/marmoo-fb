import React,{useMemo,useState} from 'react'
import {format,rates,type Data,type Dates} from './economics'
import {inventory,labels,menuScope,priceCase,supplies} from './menuActions.ts'
import './menuActions.css'

type Props={data:Data;range:Dates;previous:Dates|null}
type Scope=ReturnType<typeof menuScope>
const cash=(x:number)=>format(x,'net',true)
const signed=(x:number)=>(x>0?'+':'')+cash(x)
const pct=(x:number)=>format(x,'fc')
const tabs=['Рішення по стравах','Зміна прибутку','Ціни закупівлі','Фудкост']
const tone=(x:number)=>x<0?'minus':x>0?'plus':''
function Price({item}:{item:Scope['list'][number]}){
 const [rise,setRise]=useState(5),[drop,setDrop]=useState(3)
 const d=item.d,a=d.one,test=priceCase(a,rise,drop)
 return <div className="maDetail">
 <div><small>{d.category} · {d.codes.join(' / ')}</small><h2>{d.name}</h2>
 <b>{labels[item.kind]} · {signed(item.delta)}</b><p>{item.why}</p>
 {item.target&&<p>Заміна на «{item.target.name}». Якщо різниця від’ємна, збереження страви вигідніше за цього сценарію.</p>}
 <div className="maRow">Одиниць на 100 чеків <b>{format(d.prior,'qty')} → {format(d.rate,'qty')}</b></div>
 <div className="maRow">Собівартість одиниці <b>{cash(d.zero?.cost)} → {cash(a.cost)}</b></div>
 <div className="maRow">Валовий прибуток <b>{cash(a.profit)}</b></div>
 <div className="maRow">Дугова еластичність <b>{format(d.elasticity,'qty')}</b></div>
 </div>
 <section>{test?<><h3>Окремий тест ціни</h3>
 <label>Підвищення на {rise}% · {cash(a.price)} → {cash(test.price)}
 <input aria-label="Підвищення ціни" type="range" min={0} max={15} value={rise} onChange={e=>setRise(+e.target.value)}/></label>
 <label>Зниження обсягу на {drop}%
 <input aria-label="Зниження обсягу" type="range" min={0} max={30} value={drop} onChange={e=>setDrop(+e.target.value)}/></label>
 <strong className={tone(test.delta)}>{signed(test.delta)}</strong>
 <p>{test.breakeven!=null&&test.breakeven>=0?'Допустиме падіння обсягу для збереження валового прибутку — '+pct(test.breakeven)+'.':test.breakeven<0?'Щоб зберегти прибуток, потрібне зростання обсягу.':'Поріг для додатного прибутку недоступний.'}</p>
 <small>Тест від типової ціни за сталої частки оплати та собівартості. Зміна обсягу задана вручну. {a.dominance<.8?'Ціни неоднорідні. Перевірте артикули.':''}</small></>:<p>Бракує собівартості для цінового тесту.</p>}</section>
 </div>
}
function Actions({v}:{v:Scope}){
 const [filter,change]=useState(''),[q,search]=useState(''),[selected,pick]=useState('')
 const items=v.list.filter(x=>(!filter||x.kind===filter)&&[x.d.aliases,x.d.name,x.d.category,...x.d.codes].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const current=items.find(x=>x.d.key===selected)||items[0]
 return <section className="panel">
 <div className="line"><h2>Пріоритети перевірки · {items.length}</h2>
 <div className="maFilters"><select value={filter} onChange={e=>change(e.target.value)} aria-label="Рекомендація"><option value="">Усі рекомендації</option>
 {Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l} · {v.list.filter(x=>x.kind===k).length}</option>)}</select>
 <input type="search" placeholder="Страва, група, артикул" aria-label="Пошук рішення" value={q} onChange={e=>search(e.target.value)}/></div></div>
 <p>Оберіть рядок. Сценарії впорядковано за розміром можливого впливу на валовий прибуток за вибраний період. Ефекти не підсумовуйте.</p>
 {current?<><div id="maDish"><Price key={current.d.key} item={current}/></div>
 <div className="scroll"><table><thead><tr><th>Страва</th><th>Дія</th><th>Ефект тесту</th><th>Валовий прибуток</th><th>Фудкост</th><th>Чеки</th><th>Дні</th></tr></thead>
 <tbody>{items.map(x=><tr key={x.d.key} className={x===current?'maCurrent':''}><td><button aria-pressed={x===current} onClick={()=>{pick(x.d.key);document.getElementById('maDish')?.scrollIntoView({block:'nearest'})}}>{x.d.name}</button></td>
 <td>{labels[x.kind]}</td><td className={tone(x.delta)}>{signed(x.delta)}</td><td>{cash(x.d.one.profit)}</td><td>{pct(x.fc)}</td><td>{x.d.one.orders}</td><td>{x.d.one.days}</td></tr>)}</tbody></table></div>
 <details><summary>Як відбираємо страви</summary><p>Об’єднуємо системні варіанти в межах категорії й одиниці. Позитивні продажі без повернень, технічних позицій та харчування персоналу. База для дій — 20 чеків зі стравою і продажі щонайменше у третині днів кожного періоду, мінімум три дні. Фудкост — собівартість до виторгу після знижок.</p>
 <p>Для розгляду заміни потрібні протилежні зміни часток та обсягу на 100 чеків, щонайменше п’ять спільних чеків і частота спільної покупки нижча за незалежний вибір. Це не доводить перехід гостей. Еластичність доступна лише для зіставних цін зі зміною від 5%.</p>
 <p>Всі сценарії до комісій та витрат закладу. Для тесту ціни перевірте обсяг і валовий прибуток усієї групи. Зміни не записуються в SYRVE.</p></details></>:<p>Збігів немає. Перевірте фільтр та канал.</p>}
 </section>
}
function Changes({v}:{v:Scope}){
 const x=v.changes
 if(!x)return <section className="panel">Виберіть періоди з чеками в обох вибірках.</section>
 const max=Math.max(...x.entries.map(([,n])=>Math.abs(n)),.01)
 return <section className="panel"><div className="line"><h2>Що вплинуло на валовий прибуток</h2><b className={tone(x.delta)}>{signed(x.delta)}</b></div>
 <p>{cash(x.prior)} → {cash(x.now)} · {v.s.m} → {v.s.n} чеків</p>
 {x.entries.map(([name,n])=><div className="maFactor" key={name}><span>{name}</span><div><i style={{left:(n<0?50+50*n/max:50)+'%',width:Math.abs(n)*50/max+'%',background:n<0?'#ba5c41':'#208376'}}/></div><b className={tone(n)}>{signed(n)}</b></div>)}
 <p>Зіставні страви розкладено за зміною кількості чеків при базових продажах на чек, обсягу при базовій маржі, ціни до знижок, різниці між прайсом і оплатою та собівартості. Останні три чинники оцінено на поточному обсязі. Решта охоплює повернення, службові рядки та неповну собівартість.</p>
 <p>Це пояснення фактичної різниці до комісій. Кількість днів у періодах може відрізнятися. Падіння самих продажів не дорівнює сумі, яку можна повернути.</p></section>
}
const fields=['Початковий залишок','Надходження з переміщеннями','Вибуття поза споживанням','Кінцевий залишок','Норма за техкартами на продажі','Чистий виторг за тими ж стравами']
function Inventory(){
 const [values,set]=useState(fields.map(()=>''))
 const result=inventory(values)
 return <section className="panel"><h2>Фактичний і нормативний фудкост</h2>
 <p>У вивантаженні немає фізичних залишків та затверджених норм. Внесіть дані за той самий період і перелік страв у гривнях. Для відсутніх рухів вкажіть нуль. Значення діють лише до зміни вкладки або періоду.</p>
 <div className="maFields">{fields.map((name,i)=><label key={name}>{name}<input type="number" min="0" step="0.01" value={values[i]} onChange={e=>set(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
 {result?<div className="maRow"><span>Норма {pct(result.theoretical)} · Факт {pct(result.fc)} · Спожито {cash(result.actual)}</span><b className={tone(-result.delta)}>Факт мінус норма {signed(result.delta)}</b></div>:<p>Заповніть усі поля. Виторг має бути додатним, споживання — не нижче нуля.</p>}
 <small>Споживання = залишок на початок + надходження − інші вибуття − залишок на кінець. Врахуйте повернення й переміщення один раз. Втрати продуктів залишаються у споживанні.</small></section>
}
function Supply({data,range,previous,tab}:Props&{tab:number}){
 const [q,search]=useState('')
 const {food,comparable,pressure,relief}=useMemo(()=>supplies(data,range,previous),[data,range.from,range.to,previous?.from,previous?.to])
 const match=(s:string)=>s.toLowerCase().includes(q.trim().toLowerCase())
 const items=comparable.filter(x=>match(x.info.name+' '+x.info.code))
 const report=food.results.filter(x=>match(x.name+' '+x.sku))
 const input=<input type="search" aria-label="Пошук за кодом або назвою" placeholder="Код або назва" value={q} onChange={e=>search(e.target.value)}/>
 if(tab===2)return <section className="panel">
 <div className="line"><h2>Зміна цін у накладних · увесь заклад</h2>{input}</div>
 {comparable.length?<><div className="maStats"><div>Подорожчання<strong className="minus">{signed(pressure)}</strong></div><div>Здешевлення<strong className="plus">{signed(relief)}</strong></div><div>Разом · {comparable.length} позицій<strong>{signed(pressure+relief)}</strong></div></div>
 <p>Зміна середньозваженої ціни закупівлі × поточна кількість за тим самим кодом і одиницею. Підсумки за всіма зіставними закупівлями. Суми можуть стосуватися запасів, не додавайте їх до зміни валового прибутку.</p>
 {items.length?<div className="scroll"><table><thead><tr><th>Позиція</th><th>Код</th><th>Обсяг</th><th>Ціна раніше</th><th>Зараз</th><th>Зміна</th><th>Вплив на витрати</th></tr></thead>
 <tbody>{items.map(x=><tr key={x.id}><td>{x.info.name}</td><td>{x.info.code}</td><td>{format(x.a.qty,'qty')} {x.info.unit}</td><td>{cash(x.b.price)}</td><td>{cash(x.a.price)}</td><td>{pct(x.delta)}</td><td className={tone(-x.impact)}>{signed(x.impact)}</td></tr>)}</tbody></table></div>:<p>Збігів немає</p>}</>:<p>Немає накладних із порівнюваними позиціями та додатною ціною в обох періодах.</p>}
 </section>
 return <><Inventory/><section className="panel"><div className="line"><h2>Зміни складу за списаннями · увесь заклад</h2>{input}</div>
 <p>Порівняння облікових списань із моделлю попереднього складу за поточними обліковими цінами компонентів. Це окрема перевірка рецептури. Вона не вимірює фізичних втрат.</p>
 {food.results.length?<><div className="maStats"><div>Попередній склад<strong>{pct(rates(food.expected,food.net))}</strong></div><div>Поточні списання<strong>{pct(rates(food.actual,food.net))}</strong></div><div>Різниця витрат<strong className={tone(food.expected-food.actual)}>{signed(food.actual-food.expected)}</strong></div></div>
 <p>Зіставлено {food.results.length} з {food.count} артикулів у списаннях. Ураховано повний збіг дат, коду, одиниці, кількості та вартості з продажами і доступність цін усіх базових компонентів. Відсотки від виторгу зіставлених позицій.</p>
 {report.length?<div className="scroll"><table><thead><tr><th>Страва</th><th>Артикул</th><th>Обсяг</th><th>За попереднім складом</th><th>Списано</th><th>Різниця</th></tr></thead>
 <tbody>{report.map(x=><tr key={x.key}><td>{x.name}</td><td>{x.sku}</td><td>{format(x.qty,'qty')}</td><td>{cash(x.expected)}</td><td>{cash(x.actual)}</td><td className={tone(-x.diff)}>{signed(x.diff)}</td></tr>)}</tbody></table></div>:<p>Збігів немає</p>}</>:<p>Бракує зіставних списань за обидва періоди.</p>}</section></>
}
export default function MenuActions({data,range,previous}:Props){
 const [tab,set]=useState(0),[channel,choose]=useState('Зал')
 const channels=useMemo(()=>Array.from(new Set(['Зал',...data.rows.map(x=>x.channel).filter(Boolean)])),[data])
 const v=useMemo(()=>menuScope(data,range,previous,channel),[data,range.from,range.to,previous?.from,previous?.to,channel])
 const key=[range.from,range.to,previous?.from,previous?.to,channel,tab].join('/')
 return <div className="ma">
 <div className="line"><div className="seg">{tabs.map((name,i)=><button key={name} aria-pressed={tab===i} onClick={()=>set(i)}>{name}</button>)}</div>
 {tab<2&&<select aria-label="Канал рішень" value={channel} onChange={e=>choose(e.target.value)}>{channels.map(x=><option key={x}>{x}</option>)}</select>}</div>
 {!previous&&<p>Для порівняння оберіть попередній період.</p>}
 {!v.valid?<p className="panel" role="alert">Денні продажі не пройшли звірку. Перевірте повноту дат, сум і чеків.</p>:
 tab===0?<Actions v={v} key={key}/>:tab===1?<Changes v={v}/>:<Supply key={key} {...{data,range,previous,tab}}/>}
 </div>
}

