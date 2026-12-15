import React,{useState} from 'react'
import {ArrowUpRight,CheckCircle2,Copy} from 'lucide-react'
import {short,shift,start,days,weekday,type Data} from './economics'
import {brief} from './dailyModel'
import './management.css'
export const n=(x:number,d=0)=>x==null?'—':x.toLocaleString('uk-UA',{maximumFractionDigits:d,minimumFractionDigits:d})
const money=(x:number)=>n(x)+' ₴'
const change=(x:number)=>x==null?'—':(x>0?'+':'')+money(x)
const pp=(x:number)=>x==null?'—':(x>0?'+':'')+n(x,1)+' в. п.'
const rate=(x:number)=>x==null?'—':n(x,1)+'%'
export default function DailyBrief({data,last,go}:{data:Data;last:string;go:(x:string)=>void}){
 const [copied,copy]=useState(''),[show,set]=useState(false)
 const a=brief(data,last)
 if(!a)return <section className="panel" role="alert">Не вдалося звірити продажі з фінансовим звітом за 29 днів. Підсумок приховано. Оновіть дані.</section>
 const {now,base,prior,gap,counts,avg,channels,fc,disc,swing}=a
 const s=now.s
 const title='Олімпійська · '+days[weekday(last)]+' · '+short(last)+'.'+last.slice(0,4)
 const compare='Середнє за '+prior.map(x=>short(x.date)).reverse().join(', ')
 const primary=Math.abs(counts)>=Math.abs(avg)?'Кількість чеків':'Середній чек'
 const summary=primary+' пояснює більшу частину зміни виторгу.'
 const suggestions=[
  ...(swing.delta<-.01?[['ops','Перевірити години та зміни',swing.name+' · '+change(swing.delta)+' до звичного дня. Зіставте години з меншою кількістю чеків і час очікування.']]:[]),
  ...(fc>=1?[['optimize','Звірити собівартість','Food Cost змінився на '+pp(fc)+'. Перевірте ціни закупівель і склад проданих страв.']]:[]),
  ...(disc>=1?[['discounts','Перевірити знижки','Частка знижок у виторгу змінилася на '+pp(disc)+'. Перевірте чеки з найбільшими сумами.']]:[]),
  ...(now.ledger.loss>0?[['ops','Переглянути списання','Проведено '+money(now.ledger.loss)+'. Звірте дату акта та фактичний період.']]:[]),
  ['forecast','Спланувати наступні зміни','Зіставте очікувані чеки, попит на страви та потребу в інгредієнтах.'],
  ['optimize','Переглянути меню','Порівняйте динаміку продажів і валовий прибуток у групах.']
 ].slice(0,3)
 const text=[title,compare,'Виторг '+money(s.net)+' ('+change(gap)+'). '+s.orders+' чеків, середній '+money(s.avg)+'.','Валовий прибуток '+money(s.profit)+', Food Cost '+rate(s.fc)+', знижки до виторгу '+rate(s.rate)+'.','Вплив кількості чеків '+change(counts)+', середнього чека '+change(avg)+'.',...channels.map(x=>x.name+' · '+x.orders+' чеків · '+money(x.net)),...suggestions.map(x=>x[1]+'. '+x[2])].join('\n')
 const send=async()=>{try{await navigator.clipboard.writeText(text);copy('Скопійовано')}catch{set(true)}}
 const scale=Math.max(1,...channels.map(x=>x.net))
 return <div className="brief">
 <div className="line"><b>{title}</b><button onClick={send}><Copy size={15}/>{copied||'Копіювати звіт'}</button></div>
 {show&&<textarea aria-label="Текст звіту" onFocus={e=>e.target.select()} readOnly value={text}/>}
 <section className="brHero">
 <div><span>Виторг після знижок</span><strong>{money(s.net)}</strong><b>{change(gap)} проти {money(base.net/4)}</b><p>{compare}</p></div>
 <div className="brBridge"><b>{Math.abs(gap)<.01?'Виторг на рівні бази.':summary}</b>
 <div>Кількість чеків <b>{change(counts)}</b></div><div>Середній чек <b>{change(avg)}</b></div>
 <small>Спершу змінюємо кількість за базовим середнім чеком, потім застосовуємо фактичний середній чек.</small></div></section>
 <div className="brCards">{[
 ['Чеки SYRVE',n(s.orders),n(now.paid)+' платних без службових¹'],
 ['Середній чек',money(s.avg),change(s.avg-base.avg)],
 ['Валовий прибуток',money(s.profit),change(s.profit-base.profit/4)],
 ['Food Cost',rate(s.fc),pp(fc)],
 ['Знижки / виторг',rate(s.rate),pp(disc)]
 ].map(([h,v,d])=><div key={h}>{h}<b>{v}</b>{d}</div>)}</div>
 <div className="brGrid">
 <section className="panel"><h2>Виторг за каналами</h2><p>Праворуч — зміна до середнього за чотири попередні такі самі дні тижня.</p>
 {channels.map(x=><div key={x.name} className="brRow"><div><b>{x.name} · {x.orders}</b><b>{money(x.net)}</b><span className={x.delta<0?'minus':'plus'}>{change(x.delta)}</span></div><i><u style={{width:Math.max(0,100*x.net/scale)+'%'}}/></i></div>)}
 <p>Гості залу за SYRVE · {n(now.guests)}. Чеків з кількома гостями · {n(now.multi)}. Автозаповнення може занижувати відвідуваність.</p></section>
 <section className="panel"><h2>Що перевірити сьогодні</h2>{suggestions.map(([link,h,v])=><button className="brAction" key={h} onClick={()=>go(link)}><span><b>{h}</b>{v}</span><ArrowUpRight size={18}/></button>)}</section></div>
 <section className="panel"><div className="line"><h2>Контроль даних</h2><b className="plus"><CheckCircle2 size={15}/> 29 днів звірено</b></div>
 <p>Перевірено кількість чеків та виторг за кожен день. Валовий прибуток враховує собівартість продажів до комісій, зарплат і постійних витрат. ¹ Із платних чеків виключено нульові чеки й окреме харчування персоналу.</p>
 <div className="scroll"><table><thead><tr><th>Дата</th><th>Чеки</th><th>Виторг</th><th>Середній</th><th>Валовий</th><th>Food Cost</th></tr></thead><tbody>{[now,...prior].map(({date,s})=><tr key={date}><td>{short(date)}</td><td>{n(s.orders)}</td><td>{money(s.net)}</td><td>{money(s.avg)}</td><td>{money(s.profit)}</td><td>{rate(s.fc)}</td></tr>)}</tbody></table></div></section></div>
}
