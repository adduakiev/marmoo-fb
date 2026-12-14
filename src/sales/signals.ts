import {group,summarize,format,weekday,type Row,type Expense,type Metric} from './economics'
import {isServiceProduct} from './semantic'

export type Signal={title:string;explanation:string;facts:[string,number,Metric][];hint:string}
export const signed=(v:number,k:Metric='net')=>(v>0?'+':'')+format(v,k)
const pct=(v:number)=>v.toLocaleString('uk-UA',{maximumFractionDigits:2})
export const pp=(v:number)=>(v>0?'+':'')+pct(v)+' в.п.'
const mid=(a:number,b:number)=>(a+b)/2
function pair(a:Row[],b:Row[],key:(r:Row)=>string){
 const left=group(a,key),right=group(b,key)
 return [...new Set([...left.keys(),...right.keys()])].map(name=>({name,a:summarize(left.get(name)||[]),b:summarize(right.get(name)||[])}))
}
export function mix(a:Row[],b:Row[],key:(r:Row)=>string){
 const current=summarize(a),prior=summarize(b)
 if(!(current.net>0))return []
 return pair(a,b,key).map(x=>{
  const share=x.a.net/current.net*100
  const old=prior.net>0?x.b.net/prior.net*100:null
  return {...x,share,old,delta:old==null?null:share-old,change:x.a.net-x.b.net}
 }).sort((x,y)=>y.share-x.share)
}
// Average the two possible orders of substitution to isolate the denominator effect.
export function shareEffects(x1:number,total1:number,x0:number,total0:number){
 const y0=total0-x0,y1=total1-x1
 if(Math.min(total0,total1,x1+y0,x0+y1)<=0)return null
 const share=(x:number,y:number)=>100*x/(x+y)
 const own=mid(share(x1,y0)-share(x0,y0),share(x1,y1)-share(x0,y1))
 return {own,rest:share(x1,y1)-share(x0,y0)-own}
}
export function channelEffects(a:Row[],b:Row[]){
 const left=summarize(a),right=summarize(b)
 if(!left.orders||!right.orders)return null
 const n=mid(left.orders,right.orders)
 let structure=0,basket=0
 for(const x of pair(a,b,r=>r.channel)){
  const wa=(x.a.orders||0)/left.orders,wb=(x.b.orders||0)/right.orders
  const pa=x.a.avg??x.b.avg,pb=x.b.avg??x.a.avg
  structure+=n*(wa-wb)*mid(pa,pb)
  basket+=n*(pa-pb)*mid(wa,wb)
 }
 return {checks:(left.orders-right.orders)*mid(left.avg,right.avg),structure,basket}
}
export function itemEffects(a:Row[],b:Row[]){
 let volume=0,price=0,assortment=0
 for(const x of pair(a,b,r=>JSON.stringify([r.family||r.code||r.dish,r.unit]))){
  if(!(x.a.qty>0&&x.b.qty>0)){assortment+=x.a.net-x.b.net;continue}
  volume+=(x.a.qty-x.b.qty)*mid(x.a.unit,x.b.unit)
  price+=(x.a.unit-x.b.unit)*mid(x.a.qty,x.b.qty)
 }
 return {volume,price,assortment}
}
const clean=(s:string)=>s?.replace(/\s+Marmoo$/i,'')
export function diagnose(rows:Row[],base:Row[],tx?:Expense[],oldTx?:Expense[]){
 const signals:Record<string,Signal>={}
 const a=summarize(rows,tx),b=summarize(base,oldTx)
 if(!rows.length||!base.length||a.net<=0||b.net<=0)return signals
 if(rows[0]?.channel&&a.orders&&b.orders){
  const parts=mix(rows,base,r=>r.channel)
  const leader=parts.slice().sort((x,y)=>Math.abs(y.change)-Math.abs(x.change))[0]
  const biggest=parts.slice().sort((x,y)=>y.delta-x.delta)[0]
  const effects=channelEffects(rows,base)
  const impact=shareEffects(biggest.a.net,a.net,biggest.b.net,b.net)
  const portion=biggest.delta>0.01?biggest.name+' · частка виторгу '+pct(biggest.old)+'% → '+pct(biggest.share)+'% ('+pp(biggest.delta)+'). ':''
  signals['Канали']={
   title:leader.name+' · '+signed(leader.change),
   explanation:'Чеки в каналі «'+leader.name+'» · '+(leader.b.orders||0)+' → '+(leader.a.orders||0)+'. '+portion+(portion&&impact?'Внесок зміни власного виторгу каналу «'+biggest.name+'» — '+pp(impact.own)+', решти каналів — '+pp(impact.rest)+'.':''),
   facts:[['Кількість чеків',effects.checks,'net'],['Структура каналів',effects.structure,'net'],['Середній чек у каналах',effects.basket,'net']],
   hint:'Частка відображає структуру продажів. Даних про перехід конкретних гостей немає. Для частки усереднюємо два порядки зміни виторгу каналу та решти каналів. Кожен ефект розраховано за середніми вагами двох періодів. Для нового каналу чек беремо з наявного періоду.'
  }
 }
 if(rows[0]?.dish){
  const menu=mix(rows,base,r=>r.category||'Без групи').filter(x=>!isServiceProduct(x.name)&&Math.max(x.a.net,x.b.net)>=Math.max(a.net,b.net)*.01)
  const top=menu.sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta))[0]
  if(top){
   const cur=rows.filter(r=>r.category===top.name),prev=base.filter(r=>r.category===top.name)
   const {volume,price,assortment}=itemEffects(cur,prev)
   const dish=pair(cur,prev,r=>r.family||r.dish).filter(x=>!isServiceProduct(x.name)&&Math.max(x.a.net,x.b.net)>10).sort((x,y)=>Math.abs(y.a.net-y.b.net)-Math.abs(x.a.net-x.b.net))[0]
   signals['Меню']={title:clean(top.name)+' · '+pp(top.delta),
    explanation:'Частка виторгу '+pct(top.old)+'% → '+pct(top.share)+'%. Виторг групи '+signed(top.change)+'. '+(dish?'Найбільша зміна у групі — '+dish.name+' ('+signed(dish.a.net-dish.b.net)+').':''),
    facts:[['Кількість позицій',volume,'net'],['Виторг на одиницю',price,'net'],['Зміна асортименту',assortment,'net']],
    hint:'Порівнюємо однакові артикули й одиниці. Виторг на одиницю враховує знижки. Нові та зниклі артикули виділено окремо.'}
  }
 }
 if(a.margin!=null&&b.margin!=null){
  const delta=a.net-b.net
  signals['Маржа']={title:'Валовий прибуток · '+signed(a.profit-b.profit),
   explanation:'Фудкост '+pct(b.fc)+'% → '+pct(a.fc)+'%. '+(a.rate!=null?'Знижки відносно виторгу '+pct(b.rate)+'% → '+pct(a.rate)+'%.':''),
   facts:[['Вплив виторгу',delta*mid(a.margin,b.margin)/100,'net'],['Вплив маржі',(a.margin-b.margin)*mid(a.net,b.net)/100,'net']],
   hint:'Окремі внески виторгу та маржі у зміну валового прибутку до операційних витрат. Знижки вже враховані у виторгу.'}
 }
 const week=(r:Row)=>weekday(r.date)>4?'Вихідні':'Будні'
 const parts=pair(rows,base,week).filter(x=>x.a.net>0&&x.b.net>0)
 if(parts.length){
  const amounts=parts.map(x=>({...x,change:x.a.net-x.b.net})).sort((x,y)=>Math.abs(y.change)-Math.abs(x.change))
  const main=amounts[0],l=rows.filter(r=>week(r)===main.name),r=base.filter(r=>week(r)===main.name)
  const n=new Set(l.map(x=>x.date)).size,p=new Set(r.map(x=>x.date)).size
  const peak=l[0].hour!=null?pair(l,r,x=>String(x.hour)+':00').sort((x,y)=>Math.abs(y.a.net-y.b.net)-Math.abs(x.a.net-x.b.net))[0]:null
  signals['Час']={title:main.name+' · '+signed(main.change),explanation:'Днів із продажами у зрізі '+p+' → '+n+'. '+(peak?'Найбільше змінився виторг за годину відкриття чека '+peak.name+' ('+signed(peak.a.net-peak.b.net)+').':''),
   facts:amounts.map(x=>[x.name,x.change,'net']),hint:'Суми за обрані дні. Коли тривалість різна, враховуйте кількість буднів і вихідних.'}
 }
 if(tx?.length&&oldTx?.length){
  const by=(t:Expense[])=>group(t.filter(x=>x.kind==='Витрати'),x=>x.name)
  const left=by(tx),right=by(oldTx)
  const sum=(items:Expense[]=[])=>items.reduce((s,r)=>s+r.value,0)
  const d=[...new Set([...left.keys(),...right.keys()])].map(name=>({name,value:sum(left.get(name))-sum(right.get(name))})).sort((x,y)=>Math.abs(y.value)-Math.abs(x.value))
  if(d.length)signals['Витрати']={title:'Витрати · '+signed(a.expense-b.expense),explanation:'Найбільша зміна за рахунком «'+d[0].name+'». Перевірте дати нарахувань на межі місяця.',facts:d.slice(0,3).map(x=>[x.name,x.value,'net']),hint:'Три найбільші зміни за рахунками EXPENSES. Собівартість і списання не включені.'}
 }
 return signals
}


