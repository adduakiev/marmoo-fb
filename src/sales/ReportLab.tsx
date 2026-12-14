import {catalog} from './dishCatalog'
import React,{useMemo,useState} from 'react'
import {within,type Data,type Dates} from './economics'
import ReceiptReport from './ReceiptReport'
import MenuLab from './MenuLab'
import LossReport from './LossReport'
import ServiceTimes from './ServiceTimes'
import Anomalies from './Anomalies'
import './receiptReport.css'

type Props={section:string;data:Data;range:Dates;previous:Dates|null;grain:string;setGrain:(v:string)=>void}
export default function ReportLab({section,data,range,previous,grain,setGrain}:Props){
 const [channel,setChannel]=useState(section==='glovo'?'Glovo':'')
 const {from,to}=range
 const source=useMemo(()=>['engineering','basket','receipts','glovo'].includes(section)?catalog(data.rows):data.rows,[data,section])
 const [rows,base,tx,prevTx,channels]=useMemo(()=>{
  const rows=source.filter(r=>within(r,range))
  const base=previous?source.filter(r=>within(r,previous)):[]
  const channels=Array.from(new Set([...rows,...base].map(x=>x.channel).filter(Boolean))).sort()
  const pass=r=>!channel||r.channel===channel
  return [rows.filter(pass),base.filter(pass),data.expenses.filter(r=>within(r,range)),previous?data.expenses.filter(r=>within(r,previous)):[],channels] as const
 },[data,source,from,to,previous?.from,previous?.to,channel])
 if(section==='anomalies')return <Anomalies {...{rows,base,tx,prevTx,from,to}}/>
 if(section==='losses')return <LossReport {...{rows,base,tx,prevTx,grain,setGrain}}/>
 return <>
 <div className="line labtools">
 {section!=='glovo'?<label className="ff">Канал продажів<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="">Усі канали</option>{Array.from(new Set([...channels,channel].filter(Boolean))).map(v=><option key={v}>{v}</option>)}</select></label>:<strong>Glovo · модель виплати</strong>}
 {!['engineering','basket'].includes(section)&&<div className="seg">{[['day','Дні'],['week','Тижні'],['month','Місяці']].map(([v,t])=><button key={v} aria-pressed={grain===v} onClick={()=>setGrain(v)}>{t}</button>)}</div>}
 </div>
 {section==='speed'?<ServiceTimes {...{rows,base,grain}}/>:section==='basket'||section==='engineering'?<MenuLab rows={rows} base={base} mode={section}/>:<ReceiptReport {...{rows,base,grain,tx,from,to}} glovo={section==='glovo'}/>}
 </>
}

