import type {Row} from './economics'

const spelling:Record<string,string>={
 'капучіно 180мл':'Капучино 180мл',
 'еспрессо 30мл':'Еспресо 30мл',
 'флет уайт 250мл':'Флет-вайт 250мл',
 'тако з томленою яловичиною та гуакомоле':'Тако з томленою яловичиною та гуакамоле'
}
const compact=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim()
const lower=(s:string)=>compact(s).toLocaleLowerCase('uk')
const marker=/^(Д|D|АКЦІЯ|АКЦИЯ|АКЦ|ПРОМО|PROMO|АГР)(?:\s*[-–—:]\s*|\s+)/iu
export const article=(r:Row)=>(r.dish||'Без назви')+(r.code?' · '+r.code:'')
export function identity(r:Row){
 const raw=compact(r.dish||'Без назви')
 const protectedItem=!r.category||/^(без групи|без категорії)$/iu.test(r.category)||/персонал|штат|пакет|контейнер|упаков|пакуван|доставка|обслуговування|округлен|сервісний збір/iu.test(raw)
 if(protectedItem)return {name:article(r),tag:'Окремий артикул'}
 const tags:string[]=[]
 let name=raw
 while(name){
  if(name.startsWith('*')){name=name.slice(1).trim();tags.push('*');continue}
  const match=name.match(marker)
  if(!match)break
  tags.push(match[1].toUpperCase())
  name=name.slice(match[0].length).trim()
 }
 const corrected=spelling[lower(name)]
 if(corrected)tags.push('правопис')
 return {name:corrected||name||raw,tag:tags.join(' · ')||'Основний'}
}

// Resolve in a shared scope before period, channel and article filters.
// Neither the source name/code nor the receipt identifier is rewritten.
export function catalog(rows:Row[]):Row[]{
 const bySKU=new Map<string,{name:string;tag:string}>()
 const families=new Map<string,{name:string;terms:Set<string>}>()
 const scopes=new Map<string,Set<string>>()
 const indexed=rows.map(r=>{
  if(!r.dish)return null
  const scope=JSON.stringify([r.category,r.unit])
  const id=JSON.stringify([scope,r.code,r.dish])
  if(!bySKU.has(id)){
   const {name,tag}=identity(r)
   const key=lower(name),k=JSON.stringify([scope,key])
   if(!scopes.has(key))scopes.set(key,new Set())
   scopes.get(key)!.add(scope)
   if(!families.has(k))families.set(k,{name,terms:new Set()})
   const f=families.get(k)!
   if(tag==='Основний')f.name=name
   f.terms.add(lower(article(r)))
   bySKU.set(id,{name:k,tag})
  }
  return bySKU.get(id)!
 })
 const labels=new Map<string,{family:string;aliases:string}>()
 return rows.map((r,i)=>{
  const ref=indexed[i]
  if(!ref)return r
  if(!labels.has(ref.name)){
   const {name,terms}=families.get(ref.name)!
   const suffix=scopes.get(lower(name))!.size>1?' · '+[r.category,r.unit].filter(Boolean).join(' / '):''
   labels.set(ref.name,{family:name+suffix,aliases:[lower(name),...terms].join('\n')})
  }
  return {...r,...labels.get(ref.name),variant:ref.tag}
 })
}
export const family=(x:Row)=>x.family||identity(x).name
export function lookup(x:Row,query:string,merge:boolean){
 if(!query)return true
 const q=lower(query)
 return (merge&&x.aliases?x.aliases:lower(article(x))).includes(q)||lower(x.category||'').includes(q)
}

