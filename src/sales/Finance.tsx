import DailyBrief from './DailyBrief'
import TeamPanel from './TeamPanel'
import ForecastPlan from './ForecastPlan.tsx'
import MenuActions from './MenuActions.tsx'
import OpsReport from './OpsReport'
import {Sunrise,Compass,CalendarClock,Users,ClipboardList,UsersRound,ChartScatter,GitCompareArrows} from 'lucide-react'
import {Calculator,Scale,Boxes} from 'lucide-react'
import {catalog} from './dishCatalog'
import DishGroups from './DishGroups'
import ReportLab from './ReportLab'
import {ReceiptText,Bike,ShieldAlert,Grid2X2,ShoppingBag,ChartNoAxesCombined as LossIcon,Timer} from 'lucide-react'
import React,{useEffect,useState,useRef} from 'react'
import {ResponsiveContainer,ComposedChart,Area,CartesianGrid,XAxis,YAxis,Tooltip,Line,Bar,ReferenceLine} from 'recharts'
import {LayoutDashboard,ChartSpline,Waypoints,Layers3,Utensils,Clock3,CalendarDays,BadgePercent,Wallet,MessageCircle,Star,MapPin,SlidersHorizontal,Menu,X,ChevronRight,ArrowUpRight,ChevronDown,Download,RefreshCw,RotateCcw,CalendarRange,ChartNoAxesCombined,Info,ArrowLeft,ArrowRight} from 'lucide-react'
import type {Payload} from './data'
import {details,clear} from './live'
import {rates,today,start,shift,days,weekday,monday,monthStart,monthEnd,prevMonth,span,short,min,max,compareRange,grainLabel,labels,pct,format,ledgerKeys,group,snapshot,filter,summarize,initial,dimension,within,type Metric,type Row,type Stats,type Expense,type Data,type Dates} from './economics'
import {Spark,Analysts,Breakdown,ShiftTable,asset} from './FinanceWidgets'
import './finance.css'
import './studio.css'
const labs=['brief','optimize','ops','forecast','assortment','pricing','traffic','reserves','pnl','ingredients','contribution','scenario','purchases','receipts','glovo','anomalies','engineering','basket','losses','speed']
const restricted=[...labs,'discounts','expenses']
const headings={brief:'Управління',executive:'Аналітика',receipts:'Результат',engineering:'Меню та час',pnl:'Фінанси'}
const icons={brief:Sunrise,optimize:Compass,ops:Users,forecast:CalendarClock,assortment:GitCompareArrows,pricing:ChartScatter,traffic:UsersRound,reserves:ChartSpline,pnl:ChartNoAxesCombined,ingredients:ClipboardList,contribution:Scale,scenario:Calculator,purchases:Boxes,receipts:ReceiptText,glovo:Bike,anomalies:ShieldAlert,engineering:Grid2X2,basket:ShoppingBag,losses:LossIcon,speed:Timer,executive:LayoutDashboard,sales:ChartSpline,channels:Waypoints,categories:Layers3,menu:Utensils,daypart:Clock3,weekday:CalendarDays,discounts:BadgePercent,expenses:Wallet}
function Sidebar({section,changeSection,live,params,privateUrl,open,close}){
 return <>{open&&<button className="veil" onClick={close} aria-label="Закрити меню"/>}<aside className={'rail '+(open?'open':'')}>
 <div className="logo"><img src={asset('marmoo_logo.png')} alt="MARMOO"/><button onClick={close} className="mobile"><X size={19}/></button></div>
 <div className="location"><MapPin size={16}/> Олімпійська</div>
 <nav>{Object.entries(sections).map(([s,label])=>{
 const Icon=icons[s]
 return <React.Fragment key={s}>
 {headings[s]&&<small>{headings[s]}</small>}
 {!live&&restricted.includes(s)?<a href={privateUrl+'?view=dashboard_'+s+(['brief','optimize','ops','forecast','pnl','reserves','traffic','pricing','assortment'].includes(s)?'':params)}><Icon size={17}/>{s==='pnl'?'Звіт P&L':label}<ArrowUpRight size={13}/></a>:<button aria-current={section===s?'page':undefined} onClick={()=>{changeSection(s);close();window.scrollTo(0,0)}}><Icon size={17}/>{s==='pnl'?'Звіт P&L':label}{section===s&&<ChevronRight size={15}/>}</button>}
 </React.Fragment>})}
 <small>Гості</small>
 <a href={path+'?view=dashboard'}><MessageCircle size={17}/>Feedback BI<ArrowUpRight size={13}/></a><a href={path+'?view=dashboard_reviews'}><Star size={17}/>Відгуки<ArrowUpRight size={13}/></a></nav>
 <div className="railbottom"><i/> SYRVE · {live?'API':'Вивантаження'}</div>
 </aside></>
}

const sections={brief:'Щоденний звіт',optimize:'Оптимізація меню',ops:'Робота закладу',forecast:'Прогноз і план',executive:'Огляд',sales:'Динаміка',channels:'Канали',traffic:'Трафік і гості',receipts:'Економіка чека',contribution:'Економіка каналів',glovo:'Glovo',anomalies:'Аномалії',engineering:'Матриця меню',pricing:'Ціни й попит',assortment:'Асортимент',ingredients:'Склад страв',scenario:'Сценарії страв',basket:'Кошик',categories:'Групи страв',menu:'Страви',daypart:'Години',weekday:'Дні тижня',speed:'Сервіс',pnl:'Прибутки й витрати · P&L',reserves:'Резерви прибутку',discounts:'Знижки',expenses:'Витрати',purchases:'Закупівлі',losses:'Втрати'}
const dimensions={executive:'channel',sales:'date',menu:'dish',categories:'category',channels:'channel',daypart:'hour',weekday:'weekday',discounts:'category',expenses:'date'}
const titles={channel:'Канали',dish:'Страви',category:'Групи страв',hour:'Години відкриття чека',weekday:'Дні тижня',date:'Періоди'}
const path='https://adduakiev.github.io/marmoo-fb/'
const metrics=Object.keys(labels) as Metric[]
const sortKeys:Metric[]=['net','orders','avg','cost','fc','profit','margin','markup','disc','rate','gross','share','qty','items','unit','extra','returns','perOrder']
const rangeLabel=(r:Dates)=>short(r.from)+' – '+short(r.to)+'.'+r.to.slice(0,4)
const unique=(r:Row[],k:string)=>Array.from(new Set<string>(r.map(x=>x[k]).filter(v=>v!=null).map(String))).sort((a,b)=>a.localeCompare(b,'uk',{numeric:true}))
const difference=(v:number,p:number,k:Metric)=>{
 if(p==null||v==null)return '—'
 const d=pct.has(k)?v-p:p?(v-p)/Math.abs(p)*100:null
 if(d==null)return v?'нове':'—'
 return (d>0?'+':'')+d.toLocaleString('uk-UA',{maximumFractionDigits:1})+(pct.has(k)?' в.п.':'%')
}
const color=(v:number,p:number,k:Metric)=>p==null||v==null||p===v?'':(v>p)!==['fc','cost','disc','rate','share','returns','expense','expenseRate','writeoff'].includes(k)?'plus':'minus'
function Select({name,value,onChange,options}:{name:string;value:string;onChange:(s:string)=>void;options:Record<string,string>}){
 return <label className="ff">{name}<span><select aria-label={name} value={value} onChange={e=>onChange(e.target.value)}>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><ChevronDown size={14}/></span></label>
}
const options=(arr:string[],label:string)=>Object.fromEntries([['',label],...arr.map(x=>[x,x])])
function initialRange(end:string){return {from:max(start,shift(end,-6)),to:end}}
function DatesBar({range:r,set,end,compare,setCompare,grain,setGrain,reset}){
 const choose=(from:string,to:string)=>{if(to>=start&&from<=end)set({from:max(start,from),to:min(to,end)})}
 const month=monthStart(r.from),week=monday(r.from)
 const preset=(key:string)=>{
  if(key==='all')choose(start,end)
  else if(key==='cm')choose(monthStart(end),end)
  else if(key==='pm')choose(prevMonth(end),shift(monthStart(end),-1))
  else if(key==='cw')choose(monday(end),end)
  else if(key==='pw')choose(shift(monday(end),-7),shift(monday(end),-1))
  else if(key)choose(shift(end,1-Number(key)),end)
 }
 const move=(n:number)=>{
  if(r.from===month&&r.to===min(end,monthEnd(month))){
   const m=n<0?prevMonth(month):shift(monthEnd(month),1)
   choose(m,monthEnd(m))
  }else{const length=r.from===week&&span(r.from,r.to)<=7?7:span(r.from,r.to)
   choose(shift(r.from,n*length),shift(r.to,n*length))}
 }
 const months={},weeks={}
 for(let d=monthStart(end);d>=monthStart(start);d=prevMonth(d))months[d]=new Date(d).toLocaleDateString('uk-UA',{month:'long',year:'numeric',timeZone:'UTC'})
 for(let d=monday(end);d>=monday(start);d=shift(d,-7))weeks[d]=short(d)+' – '+short(shift(d,6))+' · '+d.slice(0,4)
 const interval=Object.fromEntries([['','Обрати період'],['1','Останній день'],['7','7 днів'],['28','28 днів'],['90','90 днів'],['cw','Поточний тиждень'],['pw','Минулий тиждень'],['cm','Поточний місяць'],['pm','Минулий місяць'],['all','Від відкриття']])
 return <div className="periods">
 <div className="dates"><button aria-label="Попередній період" disabled={r.from<=start} onClick={()=>move(-1)}><ArrowLeft size={15}/></button>
 {['from','to'].map(k=><label key={k} className="ff">{k==='from'?'Від':'До'}<input aria-label={k==='from'?'Від':'До'} type="date" min={start} max={end} value={r[k]} onChange={e=>{let d=e.target.value;if(!d||d<start||d>end)return;set(k==='from'?{from:d,to:max(d,r.to)}:{from:min(d,r.from),to:d})}}/></label>)}
 <button disabled={r.to>=end} aria-label="Наступний період" onClick={()=>move(1)}><ArrowRight size={15}/></button></div>
 <Select name="Швидкий вибір" value="" options={interval} onChange={preset}/>
 <Select name="Місяць" value={r.from===max(start,month)&&r.to===min(end,monthEnd(month))?month:''} options={{'':'Усі місяці',...months}} onChange={d=>d?choose(d,monthEnd(d)):preset('all')}/>
 <Select name="Тиждень" value={r.from===max(start,week)&&r.to===min(end,shift(week,6))?week:''} options={{'':'Усі тижні',...weeks}} onChange={d=>d?choose(d,shift(d,6)):preset('all')}/>
 <Select name="Порівняти" value={compare} options={{auto:'Минулий період',off:'Без порівняння',...(span(r.from,r.to)<=7?{week:'Тиждень тому'}:{}),...(monthStart(r.from)===monthStart(r.to)?{month:'Місяць тому'}:{})}} onChange={setCompare}/>
 <button className="reset" onClick={reset}><RotateCcw size={14}/>Скинути</button></div>
}
type RecordRow={mix?:number|null;priorMix?:number|null;name:string;now:Stats;before:Stats|null}
function download(title:string,rows:RecordRow[],cols:Metric[]){
 const quote=(s:string)=>'"'+(/^[=+\-@\t]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const withMix=rows[0]?.mix!==undefined
 const values=rows.map(r=>[quote(r.name),...(withMix?[r.mix,r.priorMix].map(v=>v==null?'':v.toFixed(4).replace('.',',')):[]),...cols.flatMap(k=>[r.now[k],r.before?.[k]].map(v=>v==null?'':v.toFixed(4).replace('.',',')))])
 const body=[[quote(title),...(withMix?[quote("Частка виторгу, %"),quote("Частка виторгу в базі, %")]:[]),...cols.flatMap(k=>[quote(labels[k]),quote(labels[k]+' · база')])],...values].map(x=>x.join(';')).join('\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+body],{type:'text/csv;charset=utf-8'}));a.download='Marmoo-'+title+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
}
function Table({title,rows,cols,metric,pick,chronological=false}:{title:string;rows:RecordRow[];cols:Metric[];metric:Metric;pick?:(n:string)=>void;chronological?:boolean}){
 const [by,sort]=useState<Metric|null>(null),[desc,setDesc]=useState(true),[limit,show]=useState(15)
 const key=by&&cols.includes(by)?by:chronological?null:metric
 const ordered=key?[...rows].sort((a,b)=>((a.now[key]??-Infinity)-(b.now[key]??-Infinity))*(desc?-1:1)):rows
 const withMix=rows[0]?.mix!==undefined
 const fields=[metric,...cols.filter(k=>k!==metric)]
 return <section className="panel tablebox"><div className="line"><h2>{title} <small>{rows.length}</small></h2><button onClick={()=>download(title,ordered,fields)}><Download size={15}/> CSV</button></div>
 <div className="scroll"><table><thead><tr><th>{chronological?'Період':'Назва'}</th>{withMix&&<th>Частка виторгу</th>}{fields.map(k=><th key={k}><button onClick={()=>{setDesc(k!==key||!desc);sort(k)}}>{labels[k]} {key===k?desc?'↓':'↑':''}</button></th>)}</tr></thead>
 <tbody>{ordered.slice(0,limit).map(r=><tr key={r.name}><th>{pick?<button onClick={()=>pick(r.name)}>{r.name}<ArrowUpRight size={13}/></button>:r.name}</th>{withMix&&<td>{format(r.mix,'rate')}{r.priorMix!=null&&r.mix!=null&&<small>{difference(r.mix,r.priorMix,'rate')}</small>}</td>}{fields.map(k=><td key={k}>{format(r.now[k],k,true)}{r.before&&<small className={color(r.now[k],r.before[k],k)} title={format(r.before[k],k,true)}>{difference(r.now[k],r.before[k],k)}</small>}</td>)}</tr>)}</tbody></table></div>
 {ordered.length>limit&&<button className="more" onClick={()=>show(limit+40)}>Показати ще · {ordered.length-limit}</button>}</section>
}
function Heat({rows,metric,pick}){
 const hours=[...new Set<number>(rows.map(x=>x.hour))].sort((a,b)=>a-b)
 const cells=group<Row>(rows,x=>weekday(x.date)+'-'+x.hour)
 const values=[...cells.values()].map(r=>Math.abs(summarize(r)[metric]||0))
 const peak=Math.max(1,...values)
 return <section className="panel"><h2>День × година · {labels[metric]}</h2><p>Натисніть на клітинку, щоб залишити цей день тижня й годину.</p><div className="scroll"><div className="heat" style={{gridTemplateColumns:'36px repeat('+hours.length+',minmax(65px,1fr))'}}>
 <span/>{hours.map(h=><b key={h}>{h}:00</b>)}{days.map((d,i)=><React.Fragment key={d}><b>{d}</b>{hours.map(h=>{
  const list=cells.get(i+'-'+h),v=list?summarize(list)[metric]:null,str=format(v,metric)
  const alpha=Math.abs(v||0)/peak
  return <button key={h} disabled={!list} title={d+' '+h+':00 · '+str} style={{background:'rgba(29,112,103,'+(0.04+alpha*.94)+')',color:alpha>.6?'white':'#194542'}} onClick={()=>pick(i,h)}>{str.replace(' ₴','')}</button>
 })}</React.Fragment>)}</div></div></section>
}

function trecords(rows:Row[],tx:Expense[]|undefined,r:Dates,g:string){
 const out:{name:string;value:Stats;from:string;to:string}[]=[]
 const buckets=group(rows,x=>grainLabel(x.date,g)),ledger=group(tx||[],x=>grainLabel(x.date,g))
 for(let d=r.from;d<=r.to;){
  const k=grainLabel(d,g),to=min(r.to,g==='week'?shift(monday(d),6):g==='month'?monthEnd(d):d)
  const name=d===to?short(d):short(d)+'–'+short(to)
  out.push({name,value:buckets.has(k)||ledger.has(k)?summarize(buckets.get(k)||[],tx?ledger.get(k)||[]:undefined):null,from:d,to})
  d=shift(to,1)
 }
 return out
}
function Ledger({tx,base,net,prior}:{tx:Expense[];base:Expense[];net:number;prior:number}){
 const sums=(a:Expense[])=>a.reduce((s,r)=>s+r.value,0)
 const buckets=group(tx,x=>x.kind),prev=group(base,x=>x.kind)
 return <section className="panel"><h2>Проведення за рахунками</h2>
 <p>Підрозділ «Мястория Олимпийская» · TRANSACTIONS. Витрати охоплюють лише EXPENSES. Прямі витрати показано окремо. Проведення можуть з’являтися із запізненням.</p>
 {!tx.length&&<p>Проведень за період немає.</p>}
 {Array.from(new Set([...buckets.keys(),...prev.keys()])).sort().map(k=>{
 const list=buckets.get(k)||[],a=group(list,x=>x.name),b=group(prev.get(k)||[],x=>x.name)
 return <details key={k} open={k==='Витрати'}><summary>{k} · {format(sums(list),'net',true)} · {format(net?sums(list)*100/net:null,'rate')}</summary>
 <div className="scroll"><table><thead><tr><th>Рахунок SYRVE</th><th>Сума</th><th>% виторгу</th><th>База</th><th>Зміна</th></tr></thead><tbody>
 {[...new Set([...a.keys(),...b.keys()])].sort((x,y)=>sums(a.get(y)||[])-sums(a.get(x)||[])).map(n=>{
 const v=sums(a.get(n)||[]),p=prior?sums(b.get(n)||[]):null
 return <tr key={n}><th>{n}</th><td>{format(v,'net',true)}</td><td>{format(net?v*100/net:null,'rate')}</td><td>{format(p,'net',true)}</td><td>{difference(v,p,'net')}</td></tr>
 })}</tbody></table></div></details>
 })}</section>
}
function Analysis({data,raw,dim,section,range,previous,live,grain,setGrain,f,setF,metric,setMetric,reset,filters,drillDates}){
 const costs=section==='expenses',product=['category','dish'].includes(dim)
 const all:Row[]=React.useMemo(()=>catalog(live?data.rows:snapshot(raw,dim)),[live,data,raw,dim])
 const context=dim==='dish'?filter(all,{...f,dish:'',search:''}):[]
 const list:Row[]=filter(all,f)
 const rows=list.filter(x=>within(x,range)),base=previous?list.filter(x=>within(x,previous)):[]
 const tx:Expense[]=costs?data.expenses.filter(x=>within(x,range)):undefined
 const prevTx:Expense[]=costs&&previous?data.expenses.filter(x=>within(x,previous)):[]
 const now=summarize(rows,tx),before=previous&&base.length?summarize(base,costs?prevTx:undefined):null
 const available=(costs?[...ledgerKeys,'net','cost','profit'] as Metric[]:sortKeys).filter(k=>live||now[k]!=null)
 const k:Metric=available.includes(metric)?metric:'net'
 const current=trecords(rows,tx,range,grain),prior=previous?trecords(base,costs?prevTx:undefined,previous,grain):[]
 const timeline=current.map((v,i)=>({...v,actual:v.value?.[k]??null,prev:prior[i]?.value?.[k]??null,priorName:prior[i]?.name}))
 const bucket=(x:Row)=>dimension(x,dim,f.merge)
 const grouped=group(rows,bucket),past=group(base,bucket)
 const parts:RecordRow[]=Array.from(new Set([...grouped.keys(),...past.keys()])).map(name=>({name,now:summarize(grouped.get(name)||[]),before:previous?summarize(past.get(name)||[]):null}))
 const narrowed=dim==='dish'&&(f.dish||f.search)
 if(dim==='dish'){
  const total=context.reduce((n,r)=>n+(within(r,range)?r.net:0),0)
  const priorTotal=previous?context.reduce((n,r)=>n+(within(r,previous)?r.net:0),0):0
  for(const r of parts){r.mix=rates(r.now.net,total);r.priorMix=r.before?rates(r.before.net,priorTotal):null}
 }
 const records:RecordRow[]=current.map((v,i)=>({name:v.name,now:v.value??Object.fromEntries(metrics.map(m=>[m,null])) as Stats,before:prior[i]?.value??null}))
 const change=(r:RecordRow)=>r.now.net-(r.before?.net||0)
 const ranked=[...parts].sort((a,b)=>b.now.net-a.now.net)
 const movers=previous?[...parts].sort((a,b)=>Math.abs(change(b))-Math.abs(change(a))):ranked
 
 const match=(name:string,v:string|boolean)=>setF({...f,[name]:v})
 const pick=(n:string)=>{
  if(dim==='date'){const d=current.find(x=>x.name===n);if(d)drillDates({from:d.from,to:d.to});return}
  const value=dim==='weekday'?String(days.indexOf(n)):dim==='hour'?String(+n.slice(0,2)):n
  const key=dim==='weekday'?'dow':dim
  match(key,f[key]===value?'':value)
 }
 const cards:Metric[]=costs?['expense','expenseRate','writeoff','delivery','ledgerCost','net']:section==='discounts'?['disc','rate','share','gross','net','profit','orders','avg']:['net','orders','avg','profit','cost','fc','markup','margin','disc','rate','qty','items']
 const top=cards.filter(x=>available.includes(x))
 const mainCards=top.slice(0,4)
 if(!mainCards.includes(k))mainCards[Math.min(3,mainCards.length)]=k
 const animated=typeof window!=='undefined'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
 const activeFilter=Object.keys(f).some(k=>f[k]!==initial[k])
 const [style,setStyle]=useState('line')
 const [more,showMore]=useState(false)
 const biggest=tx?.length?[...group(tx,x=>x.date)].map(([d,a])=>({d,v:summarize([],a).expense})).sort((a,b)=>b.v-a.v)[0]:null
 const compareOk=prior.length===current.length&&current.every((x,i)=>span(x.from,x.to)===span(prior[i].from,prior[i].to)||grain==='month'&&x.from===monthStart(x.from)&&x.to===monthEnd(x.to)&&prior[i].from===monthStart(prior[i].from)&&prior[i].to===monthEnd(prior[i].to))
 const split=dim!=='date'&&!costs&&style==='split'
 const palette=['#691331','#16867c','#d18a35','#7070ac','#98765c']
 const splitRows=split?ranked.slice(0,5).map(x=>trecords(grouped.get(x.name)||[],undefined,range,grain)):[]
 const chartData=timeline.map((row,i)=>({...row,...Object.fromEntries(splitRows.map((s,j)=>['s'+j,s[i].value?.[k]??null]))}))
 return <>
 {filters&&!costs&&<section className="panel controls">
 <div className="toolbar">
 {(live||dim==='channel')&&<Select name="Канал" value={f.channel} onChange={v=>match('channel',v)} options={options(unique(all,'channel'),'Усі канали')}/>}
 {(live||product)&&<><Select name="Група страв" value={f.category} onChange={v=>match('category',v)} options={options(unique(all,'category'),'Усі групи')}/>
 <label className="ff search">Страва або артикул<input type="search" placeholder="Пошук у меню" value={f.search} onChange={e=>match('search',e.target.value)}/></label></>}
 <Select name="День тижня" value={f.dow} onChange={v=>match('dow',v)} options={{'':'Усі дні',...Object.fromEntries(days.map((n,i)=>[i,n]))}}/>
 {(live||dim==='hour')&&<Select name="Година" value={f.hour} onChange={v=>match('hour',v)} options={{'':'Усі години',...Object.fromEntries(unique(all,'hour').map(h=>[h,h+':00']))}}/>}
 {(live||product)&&<div className="checks"><label><input type="checkbox" checked={f.merge} onChange={e=>setF({...f,dish:'',merge:e.target.checked})}/>Об’єднати артикули страв</label><label><input type="checkbox" checked={f.clean} onChange={e=>match('clean',e.target.checked)}/>Без сервісних позицій</label></div>}
 {f.dish&&<button onClick={()=>match('dish','')}>{f.dish} ×</button>}
 {activeFilter&&<button onClick={()=>setF(initial)}>Очистити зріз ×</button>}
 </div></section>}
 {activeFilter&&!filters&&!costs&&<div className="chips">{Object.entries(f).filter(([k,v])=>v!==initial[k]).map(([name,v])=><button key={name} onClick={()=>name==='merge'?setF({...f,dish:'',merge:true}):match(name,initial[name])}>{name==='dow'?days[+v]:name==='hour'?v+':00':name==='clean'?'Без сервісних':name==='merge'?'За артикулами':String(v)} ×</button>)}</div>}
 {costs&&<p>Усі проведення закладу. Фільтри страв і каналів тут не застосовуються.</p>}
 {!costs&&live&&(f.category||f.search||f.dish||f.clean)&&<p>Середній чек у зрізі — виторг вибраних позицій на один унікальний чек із ними.</p>}
 {dim==='dish'&&<DishGroups {...{rows,base,context,range,previous,f,setF}}/>}
 {!rows.length&&!tx?.length?<section className="panel empty">За вибраними умовами продажів немає. <button onClick={reset}>Скинути фільтри</button></section>:<>
 <div className="kpis">{(more?[...mainCards,...top.filter(m=>!mainCards.includes(m))]:mainCards).map(m=><button key={m} aria-pressed={m===k} onClick={()=>setMetric(m)}><span>{labels[m]}</span><strong>{format(now[m],m)}</strong><Spark values={current.map(x=>x.value?.[m])}/>
 {before&&<small className={color(now[m],before[m],m)}>{difference(now[m],before[m],m)} <em>було {format(before[m],m)}</em></small>}</button>)}</div>
 <button className="showall" aria-expanded={more} onClick={()=>showMore(!more)}>{more?'Згорнути показники':'Усі показники · '+top.length} <ChevronDown size={14}/></button>
 <div className="charts"><section className="panel trend"><div className="line"><h2><ChartNoAxesCombined size={20}/> Динаміка</h2>
 <div className="seg">{Object.entries({day:'Дні',week:'Тижні',month:'Місяці'}).map(([g,n])=><button key={g} aria-pressed={g===grain} onClick={()=>setGrain(g)}>{n}</button>)}</div></div>
 <div className="toolbar"><Select name="Показник" options={Object.fromEntries(available.map(m=>[m,labels[m]]))} value={k} onChange={setMetric}/>
 <Select name="Графік" options={{bar:'Стовпчики',line:'Лінія',...(dim!=='date'&&!costs?{split:'Топ-5 · '+titles[dim]}:{})}} value={style==='split'&&!split?'bar':style} onChange={setStyle}/></div>
 <div className="legend">{split?ranked.slice(0,5).map((x,i)=><span key={x.name} style={{color:palette[i]}}>● {x.name}</span>):<><span>● {labels[k]}</span>{compareOk&&<span style={{color:'#16726c'}}>┄ Попередній період</span>}</>}</div>
 <div className="plot"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartData} margin={{top:10,right:12,left:0,bottom:0}}>
 <defs><linearGradient id="marmoo-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8e244a" stopOpacity=".21"/><stop offset="100%" stopColor="#8e244a" stopOpacity=".01"/></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9e3df" strokeDasharray="3 4"/><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{fontSize:11}} minTickGap={15} tickFormatter={s=>s.slice(0,5)}/>
 <YAxis width={60} tickLine={false} axisLine={false} tick={{fontSize:11}} tickFormatter={v=>new Intl.NumberFormat('uk-UA',{notation:'compact'}).format(v)+(pct.has(k)?'%':'')}/>
 <Tooltip cursor={{fill:'#eee9e5',fillOpacity:.5}} content={({active,payload,label})=>active&&payload?.length?<div className="tip"><b>{label}</b>{payload.map((item:any)=><div key={item.dataKey} style={{color:item.color}}>{item.dataKey==='prev'?item.payload.priorName:item.name} · {format(item.value,k,true)}</div>)}</div>:null}/>
 <ReferenceLine y={0} stroke="#c7c1bb"/>
 {split?ranked.slice(0,5).map((x,i)=><Line key={x.name} dataKey={'s'+i} name={x.name} stroke={palette[i]} strokeWidth={2.5} dot={timeline.length<20} isAnimationActive={animated} animationDuration={460} animationBegin={0}/>):style==='line'?<Area type="monotone" dataKey="actual" name={labels[k]} fill="url(#marmoo-fill)" stroke="#741536" dot={timeline.length<20?{r:3,fill:'#fff',strokeWidth:2}:false} strokeWidth={3} isAnimationActive={animated} animationDuration={460} animationBegin={0}/>:<Bar dataKey="actual" name={labels[k]} fill="#791d3c" maxBarSize={52} radius={[4,4,0,0]} isAnimationActive={animated} animationDuration={460} animationBegin={0}/>}
 {compareOk&&!split&&<Line type="monotone" dataKey="prev" name="База" stroke="#16867c" strokeWidth={2.2} strokeDasharray="5 4" dot={timeline.length===1} isAnimationActive={animated} animationDuration={460} animationBegin={0}/>}
 </ComposedChart></ResponsiveContainer></div>
 <p>{grain==='week'?'Тиждень з понеділка. ':''}{grain!=='day'?'Крайні періоди обмежені вибраними датами.':''} {previous&&!compareOk?'Інтервали різної тривалості. Порівняння наведено у підсумках.':''}</p>
 </section>
 {narrowed&&live&&now.net>0?<Breakdown rows={rows} base={base} dim="channel" bucket={r=>r.channel} pick={v=>match('channel',f.channel===v?'':v)}/>:!narrowed&&dim!=='date'&&now.net>0&&!parts.some(x=>x.now.net<0)?<Breakdown {...{rows,base,dim,bucket,pick}}/>:<section className="panel movers"><h2>{dim==='date'?'Найвищі значення':previous?'Що змінило виторг':'Лідери за виторгом'}</h2>
 <p>{dim==='date'?labels[k]:titles[dim]+(previous?' · зміна в гривнях':'')}</p>
 {(dim==='date'?[...records].filter(r=>r.now[k]!=null).sort((a,b)=>b.now[k]-a.now[k]):movers).slice(0,6).map(r=>{
 const v=dim==='date'?r.now[k]:change(r),peak=dim==='date'?Math.max(...records.map(x=>Math.abs(x.now[k]||0))):Math.abs(change(movers[0]))
 return <button key={r.name} onClick={()=>pick(r.name)}><span>{r.name}</span><b className={v<0?'minus':'plus'}>{v>0&&previous&&dim!=='date'?'+':''}{format(v,dim==='date'?k:'net')}</b><i><u style={{width:Math.abs(v)/(peak||1)*100+'%',background:v<0?'#be593e':'#21877c'}}/></i></button>
 })}</section>}</div>
 <Analysts key={'analysts-'+section} {...{rows,base,tx,prevTx,section}}/>
 {dim!=='date'&&!narrowed&&<ShiftTable {...{rows,base,bucket,pick}}/>}
 {costs&&biggest&&now.expense>0&&biggest.v>now.expense*.4&&span(range.from,range.to)>1&&<p className="notice">{short(biggest.d)} провели {format(biggest.v,'expense')} · {format(biggest.v*100/now.expense,'expenseRate')} витрат періоду. Перевірте разові та місячні нарахування перед порівнянням.</p>}
 {costs&&<Ledger tx={tx} base={prevTx} net={now.net} prior={before?.net}/>}
 {dim==='hour'&&<Heat rows={rows} metric={k} pick={(i,h)=>setF({...f,dow:String(i),hour:String(h)})}/>}
 {dim!=='date'&&<Table key={'dimension-'+dim} title={titles[dim]} rows={parts} cols={available} metric={k} pick={pick}/>}
 <Table title="Динаміка за періодами" rows={compareOk?records:records.map(r=>({...r,before:null}))} cols={available} metric={k} chronological pick={pick}/>
 </>}
 <details className="panel note"><summary><Info size={16}/> Як рахуються показники</summary>
 <p>Виторг — сума після знижок. Валовий прибуток і націнка в гривнях дорівнюють виторгу мінус собівартість. Націнка у % ділить цей результат на собівартість, маржа — на виторг. Фудкост показує частку собівартості у виторгу, включно з напоями та іншими вибраними позиціями. Відсотки розраховуємо за сумами, зміни — у відсоткових пунктах.</p>
 <p>{live?'Собівартість — ProductCostBase.ProductCost. Знижки / виторг — DiscountSum до виторгу після знижок. Другий відсоток використовує суму до знижок. Повернення відображено окремо за DishReturnSum без повторного віднімання. Валовий прибуток не враховує комісії та інші витрати. Чек у кількох групах рахується один раз у підсумку.':'У вивантаженні собівартість = виторг − націнка в гривнях. У різних розрізах округлення можуть відрізнятися. Для перетину каналів, годин і страв, отримання прямих витрат та знижок відкрийте захищений звіт.'}</p>
 <p>Кількість — сума облікових одиниць різних типів. Для аналізу ціни за одиницю оберіть конкретну страву. «Об’єднати назви» прибирає префікси доставки й акцій. «Без сервісних позицій» використовує ключові слова в назві. База — попередній відрізок такої ж тривалості або попередні повні календарні місяці. Прочерк означає відсутність значення чи нульовий знаменник.</p></details>
 </>
}

export default function Finance({live=false,route='dashboard_executive',privateUrl=''}){
 const requested=route.replace('dashboard_','')
 const [section,setSection]=useState(Object.hasOwn(sections,requested)&&(live||!restricted.includes(requested))?requested:'executive')
 const [menu,showMenu]=useState(false)
 const [filters,showFilters]=useState(false)
 const force=useRef(false)
 useEffect(()=>{const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){showMenu(false);toggleCalendar(false);showFilters(false)}};window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc)},[])
 const [calendar,toggleCalendar]=useState(false)
 const [raw,setRaw]=useState<Payload>(null)
 const [error,fail]=useState(false),[progress,report]=useState(''),[refresh,bump]=useState(0)
 const last=live?shift(today(),-1):raw?.period.to
 const [chosen,choose]=useState<Dates>(()=>{
  const q=new URLSearchParams(location.search),a=q.get('from'),b=q.get('to')
  const valid=(d:string)=>d&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d
  return live&&valid(a)&&valid(b)&&a>=start&&a<=b&&b<=last?{from:a,to:b}:null
 })
 const [comparison,setCompare]=useState('auto'),[grain,setGrain]=useState('day')
 const [f,setF]=useState(initial),[metric,setMetric]=useState<Metric>(section==='expenses'?'expense':section==='discounts'?'disc':'net')
 const [data,save]=useState<Data>(null)
 const brief=section==='brief',forecast=section==='forecast',fixed=brief||forecast
 const traffic=section==='traffic'||fixed
 const reserves=section==='reserves'||section==='pricing'||section==='assortment'||section==='ops'||section==='optimize'||traffic
 const pnl=section==='pnl'||reserves
 const range=fixed?{from:max(start,shift(last,brief?-28:-94)),to:last}:chosen||(last?pnl?{from:prevMonth(last),to:shift(monthStart(last),-1)}:initialRange(last):null)
 const advanced=labs.includes(section)
 const ingredients=section==='ingredients'||forecast||section==='optimize'
 const purchases=section==='purchases'
 const costs=['contribution','expenses','losses','anomalies','glovo'].includes(section)
 const dim=dimensions[section]
 const allowed=range&&((comparison==='week'&&span(range.from,range.to)>7)||(comparison==='month'&&monthStart(range.from)!==monthStart(range.to)))?'auto':comparison
 const prior=range&&!fixed?compareRange(range,allowed):null
 useEffect(()=>{
  if(!live||!range)return
  history.replaceState(null,'',location.pathname+'?view=dashboard_'+section+(chosen&&!fixed?'&from='+range.from+'&to='+range.to:''))
 },[chosen,section,live])
 const previous=prior&&prior.from>=start?prior:null
 const from=previous?.from||range?.from,to=range?.to
 useEffect(()=>{
  let stop=false
  fail(false);save(null);report('')
  if(!live){
   if(!raw)fetch(import.meta.env.BASE_URL+'sales-data.json',{cache:'no-store'}).then(r=>r.json()).then(p=>{
    if(p.schemaVersion!==2||!p.daily?.length)throw Error()
    if(!stop)setRaw(p)
   }).catch(()=>!stop&&fail(true))
  }else{
   const refreshNow=force.current;force.current=false
   const pull=(use:boolean,refresh:boolean)=>details(last,{from,to},costs,s=>{if(!stop)report(s)},refresh,purchases,use,pnl,reserves,traffic)
   pull(ingredients,refreshNow).catch(e=>{
    if(!ingredients||!reserves||stop)throw e
    return pull(false,false)
   }).then(d=>{if(!stop)save(d)}).catch(()=>!stop&&fail(true))
  }
  return ()=>{stop=true}
 },[last,from,to,costs,refresh,live,purchases,ingredients,pnl,reserves,traffic])
 const reset=()=>{choose(null);setF(initial);setGrain('day');setCompare('auto')}
 const changeSection=(s:string)=>{
  if(!live&&dim!==dimensions[s])setF({...initial,dow:f.dow})
  if(s==='expenses'||costs)setF(initial)
  setMetric(s==='expenses'?'expense':s==='discounts'?'disc':costs||section==='discounts'?'net':metric)
  toggleCalendar(false);setSection(s)
  history.replaceState(null,'',location.pathname+'?view=dashboard_'+s+(live&&chosen&&!['brief','forecast'].includes(s)?'&from='+chosen.from+'&to='+chosen.to:''))
 }
 const params=range?'&from='+range.from+'&to='+range.to:''
 const retry=()=>{force.current=true;clear();setRaw(null);bump(v=>v+1)}
 const active=Object.keys(f).filter(k=>f[k]!==initial[k]).length
 const source=data?.origins||[]
 return <main className="fin">
 <Sidebar {...{section,changeSection,live,params,privateUrl,open:menu,close:()=>showMenu(false)}}/>
 <div className="finwrap">
 <div className="mobile mast"><button aria-label="Меню" onClick={()=>showMenu(true)}><Menu size={21}/></button><div className="mobileLogo"><img src={asset('marmoo_logo.png')} alt="MARMOO"/></div><span>Олімпійська</span></div>
 <div className="heading"><div><h1>{section==='executive'?'Огляд закладу':sections[section]}</h1>
 <div className="dataInfo">{last&&<span>Дані до {short(last)}.{last.slice(0,4)}</span>}
 {live&&source.length>0&&<span> · {source.map(v=>({archive:'Архів',cache:'Кеш',SYRVE:'SYRVE',background:'Фонове оновлення'})[v]).join(' + ')}</span>}
 {!live&&<span> · Розрахункова собівартість</span>}</div></div>
 <div className="actions">{range&&!fixed&&<button aria-expanded={calendar} onClick={()=>toggleCalendar(!calendar)}><CalendarRange size={16}/>{rangeLabel(range)} <ChevronDown size={15}/></button>}
 {!costs&&!advanced&&<button aria-expanded={filters} onClick={()=>showFilters(!filters)}><SlidersHorizontal size={16}/>Фільтри{active?' · '+active:''}</button>}
 <button onClick={retry} aria-label="Оновити дані" title={live?'Запитати вибрані блоки повторно в SYRVE':'Оновити дані'}><RefreshCw size={16}/></button>
 {!live&&<a href={privateUrl+'?view=dashboard_'+section+params}>Деталі SYRVE ↗</a>}</div></div>
 {range&&!fixed&&calendar&&<div className="panel datepanel"><DatesBar range={range} set={choose} end={last} compare={allowed} setCompare={setCompare} grain={grain} setGrain={setGrain} reset={reset}/></div>}
 {range&&!fixed&&<div className="quick">{[['7 днів',7],['28 днів',28],['90 днів',90]].map(([title,n])=><button key={title} aria-pressed={range.to===last&&range.from===shift(last,1-Number(n))} onClick={()=>{choose({from:max(start,shift(last,1-Number(n))),to:last});setGrain(+n>28?'week':'day')}}>{title}</button>)}
 {pnl&&<button aria-pressed={range.from===prevMonth(last)&&range.to===shift(monthStart(last),-1)} onClick={()=>{choose(null);setCompare('auto');setGrain('day')}}>Минулий місяць</button>}
 <button aria-pressed={range.from===monthStart(last)&&range.to===last} onClick={()=>choose({from:monthStart(last),to:last})}>Цей місяць</button>
 <button aria-pressed={range.from===start&&range.to===last} onClick={()=>{choose({from:start,to:last});setGrain('month')}}>Вся історія</button>
 <span>{previous?'Порівняння з '+rangeLabel(previous):'Без порівняння'}</span></div>}
 {prior&&!previous&&<p className="notice">Повної бази до 18.06.2026 немає. Показано лише вибраний період.</p>}
 {last&&last<shift(today(),-1)&&<p className="notice">Останні закриті дні ще не надійшли. Показано доступну історію.</p>}
 {error?<section className="panel empty">Не вдалося отримати або звірити дані. <button onClick={retry}>Повторити</button></section>:(!live?!raw:!data)?<section className="panel empty" role="status"><i className="pulse"/> Завантажуємо й звіряємо дані SYRVE {progress}</section>:data?.missing.length?<section className="panel empty">Відсутні дні · {data.missing.join(', ')}. Оберіть повний період або <button onClick={retry}>Оновіть звіт</button></section>:
 brief?<DailyBrief data={data} last={last} go={changeSection}/>:forecast?<ForecastPlan data={data}/>:section==='optimize'?<MenuActions {...{data,range,previous}}/>:section==='ops'?<><TeamPanel {...{data,range,last,refresh}}/><OpsReport {...{data,range,previous}}/></>:
 advanced?<ReportLab key={section} {...{data,section,range,previous,grain,setGrain}}/>:
 <Analysis {...{data,raw,dim,section,range,previous,live,grain,setGrain,f,setF,metric,setMetric,reset,filters,drillDates:choose}}/>}
 {live&&<nav className="quickMobile" aria-label="Швидка навігація">{['brief','optimize','ops','forecast'].map(s=>{const Icon=icons[s];return <button key={s} aria-current={s===section?'page':undefined} onClick={()=>{changeSection(s);window.scrollTo(0,0)}}><Icon size={18}/>{{brief:'Звіт',optimize:'Меню',ops:'Заклад',forecast:'Прогноз'}[s]}</button>})}</nav>}
 <footer>MARMOO · Олімпійська · обліковий день SYRVE · Київ
 <a href={path+'?view=dashboard_'+(restricted.includes(section)?'executive':section)+'&classic=1'}>Класичний звіт та аналітика гостей ↗</a></footer>
 </div></main>
}













