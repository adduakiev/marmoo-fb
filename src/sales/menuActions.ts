import {group,rates,summarize,within,type Data,type Dates,type Row} from './economics'
import {catalog} from './dishCatalog'
import {analyze,bridge,type Stats} from './elasticity'
import {assortment,pair,removal,type Product} from './assortment'
import {component,dishId,type Posting} from './ingredients'
import {compareInvoices} from './purchasing'
import {consistent} from './reserves'

export const labels={
  price:'Тест ціни',promote:'Просувати',cost:'Перевірити собівартість',swap:'Тест заміни',
  remove:'Розглянути вилучення',hold:'Утримати',observe:'Зібрати дані',verify:'Уточнити облік'
}
type Kind=keyof typeof labels
const sum=<T,>(xs:T[],f:(x:T)=>number)=>xs.reduce((s,x)=>s+f(x),0)
type Scope=ReturnType<typeof analyze>
export function explain(s:Scope){
 if(!s.n||!s.m)return null
 const now=summarize(s.now).profit,prior=summarize(s.base).profit
 const factors={'Кількість чеків':0,'Обсяг страв на чек':0,'Ціни до знижок':0,'Знижки та надбавки':0,'Собівартість одиниці':0,'Нові й відсутні позиції':0}
 for(const d of s.list){
  const a=d.one,b=d.zero
  if(!a||!b){
   factors['Нові й відсутні позиції']+=(a?.profit??0)-(b?.profit??0)
   continue
  }
  const x=bridge(a,b)
  if(!x)continue
  const gross=(v:Stats)=>sum(v.rows,t=>t.gross)/v.qty
  const price=a.qty*(gross(a)-gross(b))
  factors['Кількість чеків']+=x.traffic
  factors['Обсяг страв на чек']+=x.volume
  factors['Ціни до знижок']+=price
  factors['Знижки та надбавки']+=x.price-price
  factors['Собівартість одиниці']+=x.cost
 }
 const delta=now-prior
 const other=delta-sum(Object.values(factors),x=>x)
 const entries=Object.entries({...factors,'Інші рядки та неповні дані':other})
 return {now,prior,delta,entries}
}
export function priceCase(a:Stats,rise:number,drop:number){
 if(!a||a.cost==null||a.qty<=0||!Number.isFinite(rise)||!Number.isFinite(drop)||rise<0||rise>50||drop<0||drop>100)return null
 const price=+(a.price*(1+rise/100)).toFixed(2)
 const margin=price*a.keep-a.cost
 const qty=a.qty*(1-drop/100)
 const breakeven=margin>0&&a.profit>0?100*(1-a.profit/(margin*a.qty)):null
 return {price,delta:margin*qty-a.profit,breakeven}
}
export function decisions(s:Scope,r:Dates,p:Dates){
 const actions=assortment(s,r,p).flatMap(g=>g.list.filter(d=>d.one).map(d=>{
  const a=d.one,b=d.zero,fc=a.cost==null?null:rates(a.cost,a.paid)
  const model=(kind:Kind,why:string,delta:number=null,target:Product=null)=>({kind,why,delta,d,fc,target})
  if(a.profit==null)return model('verify','Є продаж без собівартості. Перевірте проводки.')
  if(!d.ready)return model('observe','Недостатньо зіставних продажів. Перевірте доступність страви та період.')
  if(b.profit==null)return model('verify','У базовому періоді бракує собівартості.')
  if(a.profit<0&&b.profit<0)return model('remove','Два періоди з від’ємним валовим прибутком. Перевірте ціну й супутні покупки. Ефект без заміни та втрати інших продажів.',-a.profit)
  if(a.cost>b.cost*1.05&&a.cost/a.paid>b.cost/b.paid)return model('cost','Вартість одиниці зросла понад 5% і фудкост погіршився. Сценарій повернення до собівартості бази.',(a.cost-b.cost)*a.qty)
  if(d.sign==='loss'&&d.diff<0){
   const target=g.list.filter(t=>t.sign==='gain'&&t.one.profit>0&&t.diff>0)
    .sort((x,y)=>y.diff-x.diff).find(t=>{
     const both=pair(d,t,'one',s.n)
     return both.count>=5&&both.lift<1
    })
   if(target)return model('swap','Частки рухаються назустріч, а спільні покупки рідші за очікувані. Перевірте доступність та вплив цін. Сценарій переходу 50% обсягу без втрати супутніх продажів.',removal(d,target,0,50,0).delta,target)
  }
  if(d.sign==='gain'&&a.profit>0&&d.diff>0)return model('promote','Зростають частка в групі, обсяг і прибуток на 100 чеків. Тест розміщення з приростом обсягу 10% без додаткових витрат.',a.profit*.1)
  if(a.profit>0&&a.dominance>=.8&&b.dominance>=.8&&a.price===b.price&&d.movement>=-2&&a.discount<10&&Math.abs(a.discount-b.discount)<3){
   const test=priceCase(a,5,3)
   if(test.delta>0)return model('price','Стабільна типова ціна, падіння попиту до 2% або зростання. Перевірте підвищення на 5% за зниження обсягу на 3%.',test.delta)
  }
  return model('hold',d.sign==='loss'?'Перевірте вплив змін ціни та наявності. Для заміни недостатньо доказів.':'Недостатньо підстав змінювати ціну або склад меню.')
 }))
 return actions.sort((x,y)=>Math.abs(y.delta??0)-Math.abs(x.delta??0)||y.d.one.net-x.d.one.net)
}
export function menuScope(data:Data,r:Dates,p:Dates,channel:string){
 const all=catalog(data.rows.filter(x=>within(x,r)||p&&within(x,p)))
 const a=all.filter(x=>within(x,r)),b=p?all.filter(x=>within(x,p)):[]
 const valid=data.pnl?consistent(a,data.pnl,r)&&(!p||consistent(b,data.pnl,p)):!data.missing?.some(date=>within({date},r)||p&&within({date},p))
 const s=analyze(a,b,channel,r,p)
 return {valid,s,changes:explain(s),list:decisions(s,r,p)}
}

// Prior recorded quantities per unit, repriced at current booked component cost.
// Strict day/SKU checks avoid comparing part of a dish to its entire sales.
export function baseline(now:Posting[],base:Posting[],rows:Row[],prior:Row[]){
 const id=(x:Posting)=>dishId(x.sku,x.unit)
 const old=group(base,id),prev=group(prior,x=>dishId(x.code,x.unit)),sales=group(rows,x=>dishId(x.code,x.unit))
 const matches=(ps:Posting[],items:Row[])=>{
  const sold=group(items,x=>x.date),used=group(ps,x=>x.date)
  if(sold.size!==used.size||!items.length)return false
  return Array.from(used).every(([date,xs])=>{
   const a=summarize(sold.get(date)||[])
   return a.orders&&Math.abs(a.cost-sum(xs,x=>x.cost))<.020001&&Math.abs(a.qty-sum(xs,x=>x.qty))<.0001
  })
 }
 const complete=(ps:Posting[])=>ps.every(x=>x.qty>0&&x.cost>0&&x.parts.length&&x.parts.every(v=>v.code&&v.unit&&v.qty>0&&v.cost>0)&&Math.abs(x.cost-sum(x.parts,v=>v.cost))<.020001)
 const results=Array.from(group(now,id),([key,ps])=>{
  const bs=old.get(key),items=sales.get(key)||[]
  if(!bs||!complete(ps)||!complete(bs)||!matches(ps,items)||!matches(bs,prev.get(key)||[]))return null
  const prices=group(ps.flatMap(x=>x.parts),part=>component(part))
  const reference=bs.flatMap(x=>x.parts)
  if(reference.some(x=>!prices.has(component(x))))return null
  const qty=sum(ps,x=>x.qty),actual=sum(ps,x=>x.cost)
  const norm=sum(reference,x=>{
   const p=prices.get(component(x))
   return x.qty*sum(p,y=>y.cost)/sum(p,y=>y.qty)
  })/sum(bs,x=>x.qty)
  const expected=qty*norm
  const dates=new Set(ps.map(x=>x.date))
  const net=sum(items.filter(x=>dates.has(x.date)),x=>x.net)
  if(net<=0)return null
  return {key,sku:ps[0].sku,name:items[0].dish,qty,net,expected,actual,diff:actual-expected}
 }).filter(x=>x!=null).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))
 return {results,count:group(now,id).size,actual:sum(results,x=>x.actual),expected:sum(results,x=>x.expected),net:sum(results,x=>x.net)}
}
export function supplies(data:Data,r:Dates,p:Dates){
 const invoices=data.invoices||[],posts=data.postings||[]
 const current=invoices.filter(x=>within(x,r)),prior=p?invoices.filter(x=>within(x,p)):[]
 const comparable=compareInvoices(current,prior).filter(x=>x.info.code&&x.info.unit&&x.b.price>0&&x.a.price>0&&x.diff!=null).sort((x,y)=>y.impact-x.impact)
 const now=posts.filter(x=>within(x,r)),old=p?posts.filter(x=>within(x,p)):[]
 const food=baseline(now,old,data.rows.filter(x=>within(x,r)),p?data.rows.filter(x=>within(x,p)):[])
 return {food,comparable,pressure:sum(comparable,x=>Math.max(0,x.impact)),relief:sum(comparable,x=>Math.min(0,x.impact))}
}

export function inventory(values:string[]){
 if(values.length!==6||values.some(x=>!x.trim()||!Number.isFinite(+x)||+x<0))return null
 const [start,receipts,out,end,norm,net]=values.map(Number)
 const actual=start+receipts-out-end
 if(net<=0||actual<0)return null
 return {actual,delta:actual-norm,fc:rates(actual,net),theoretical:rates(norm,net)}
}

