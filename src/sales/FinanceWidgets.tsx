import React,{useState} from 'react'
import {ArrowUpRight,Info} from 'lucide-react'
import {format,type Row} from './economics'
import {diagnose,mix,pp,signed} from './signals'
export const asset=(name:string)=>import.meta.env.BASE_URL+name
const colors=['#711535','#339791','#ed9365','#9272b5','#cfb651','#b9c8c4']
export function Spark({values}:{values:number[]}){
 const v=values.filter(n=>n!=null)
 if(v.length<2)return null
 const low=Math.min(...v),spread=Math.max(...v)-low||1
 return <svg className="spark" viewBox="0 0 92 30" aria-hidden="true" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={v.map((x,i)=>[2+i*88/(v.length-1),26-(x-low)*22/spread].join(',')).join(' ')}/></svg>
}
export function Breakdown({rows,base,dim,bucket,pick}:{rows:Row[],base:Row[],dim:string,bucket:(x:Row)=>string,pick:(s:string)=>void}){
 const parts=mix(rows,base,bucket)
 if(!parts.length||parts.some(x=>x.share<0))return null
 const top=parts.slice(0,parts.length>5?4:5),rest=parts.slice(top.length)
 const more=rest.length?{name:'Інші',share:rest.reduce((s,x)=>s+x.share,0),delta:base.length?rest.reduce((s,x)=>s+x.delta,0):null,a:{net:rest.reduce((s,x)=>s+x.a.net,0)}}:null
 const list=more?[...top,more]:top
 let offset=0
 return <section className="panel mix"><div className="line"><h2>{{channel:'Канали продажів',dish:'Страви',category:'Групи страв',hour:'Години',weekday:'Дні тижня'}[dim]}</h2><span className="eyebrow">% виторгу</span></div>
 <div className="ring"><svg viewBox="0 0 120 120" role="img" aria-label="Частка виторгу">{list.map((x,i)=>{
  const start=offset;offset+=x.share
  return <circle key={i} cx="60" cy="60" r="50" pathLength="100" fill="none" strokeWidth="13" stroke={colors[i]} strokeDasharray={Math.max(0,x.share-Math.min(.48,x.share*.15))+' 100'} strokeDashoffset={-start} transform="rotate(-90 60 60)"><title>{x.name+' · '+format(x.share,'rate')}</title></circle>
 })}</svg><div><strong>{format(top[0].share,'rate')}</strong><span>{top[0].name.replace(/ Marmoo$/i,'')}</span></div></div>
 <div className="mixlist">{list.map((x,i)=><button key={i} disabled={x===more} onClick={()=>pick(x.name)} title={x.name+' · '+format(x.a.net,'net')}><i style={{background:colors[i]}}/><span>{x.name.replace(/ Marmoo$/i,'')}</span><b>{format(x.share,'rate')}</b>{x.delta!=null&&<small className={x.delta>0?'plus':x.delta<0?'minus':''}>{pp(x.delta)}</small>}</button>)}</div>
 </section>
}
export function Analysts({rows,base,tx,prevTx,section}){
 const topics=diagnose(rows,base,tx,prevTx)
 const [manual,select]=useState('')
 const names=Object.keys(topics),preferred=({categories:'Меню',menu:'Меню',expenses:'Витрати',daypart:'Час',weekday:'Час',discounts:'Маржа'})[section]
 const tab=topics[manual]?manual:topics[preferred]?preferred:names[0]
 const item=topics[tab]
 if(!item)return null
 return <section className="panel agents">
 <div className="analystHead"><div><img src={asset('marmoo_monster.png')} alt=""/><h2>Що змінилося</h2></div>
 <div className="seg">{names.map(n=><button key={n} aria-pressed={n===tab} onClick={()=>select(n)}>{n}</button>)}</div></div>
 <div className="story" key={tab}><div><strong>{item.title}</strong><p>{item.explanation}</p></div>
 <div><div className="factlabel">{{Канали:"Внесок у зміну виторгу всього зрізу",Меню:"Внесок у зміну виторгу групи",Маржа:"Зміна валового прибутку",Час:"Зміна виторгу",Витрати:"Найбільші зміни"}[tab]}</div>{item.facts.map(([label,v,k])=><div className="fact" key={label}><span>{label}</span><b>{signed(v,k)}</b></div>)}</div>
 </div>
 <details><summary><Info size={13}/> Як це пояснити</summary><p>{item.hint}</p></details>
 </section>
}
export function ShiftTable({rows,base,bucket,pick}){
 const [more,expand]=useState(false)
 const entries=mix(rows,base,bucket).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
 if(!base.length||!entries.length||entries[0].old==null)return null
 return <section className="panel shifts"><div className="line"><h2>Зміна частки виторгу</h2><span className="eyebrow">За впливом на структуру</span></div>
 <div className="scroll"><table><thead><tr>{['Назва','Було','Стало','Зміна, в.п.','Δ Виторг','Δ Вал. прибуток','Δ Маржа, в.п.'].map(n=><th key={n}>{n}</th>)}</tr></thead><tbody>
 {entries.slice(0,more?entries.length:6).map(r=><tr key={r.name}><th><button onClick={()=>pick(r.name)}>{r.name} <ArrowUpRight size={13}/></button></th><td>{format(r.old,'rate')}</td><td>{format(r.share,'rate')}</td><td><div className="deltaBar"><div><span style={{width:Math.abs(r.delta)*49/(Math.abs(entries[0].delta)||1)+'%',...(r.delta>0?{left:'50%',background:'#218c80'}:{right:'50%',background:'#dc8763'})}}/></div>{pp(r.delta)}</div></td><td>{signed(r.change)}</td><td>{signed(r.a.profit-r.b.profit)}</td><td>{r.a.margin!=null&&r.b.margin!=null?pp(r.a.margin-r.b.margin):'—'}</td></tr>)}
 </tbody></table></div>
 {entries.length>6&&<button className="more" onClick={()=>expand(!more)}>{more?'Згорнути':'Усі позиції · '+entries.length}</button>}</section>
}
