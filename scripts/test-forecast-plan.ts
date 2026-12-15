import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {shift,unpack,weekday,type Data} from '../src/sales/economics'
import {unpackIngredients} from '../src/sales/ingredients'
import {history,project,monthly,selectedPeriod} from '../src/sales/forecastPlan.ts'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)
const data:Data={rows:[],visits:[],missing:[],expenses:[]}
for(let i=0;i<35;i++){
 const date=shift('2026-11-02',i),net=(weekday(date)+1)*100
 data.rows.push({date,net,cost:15,dish:'Боул',unit:'serv',code:'1',category:'Боули',hour:12,qty:2,channel:'Зал',receipt:date})
 data.visits.push([date,'','ORDER_WITHOUT_DELIVERY',1,net,1,2,1,0,0,0,0,0])
}
const h=history(data),range={from:'2026-12-07',to:'2026-12-13'}
const p=project(h,range,0)
close(p.sales,2800)
close(p.guests,14)
close(p.hours[0].count,7)
close(p.dishes[0].qty,14)
close(h.error,0)
close(project(h,range,10).sales,3080)
assert.equal(project(h,{...range,to:'2026-12-06'},0),null)
assert.equal(history({...data,missing:[h.end]}),null)
assert.equal(history({...data,visits:[]}).guests,null)
assert.equal(monthly(data,h,0).pnl,null)
const checked={...data,pnl:{checks:data.rows.map(x=>[x.date,x.net,x.cost,1] as [string,number,number,number]),entries:[]}}
const baseH=history(checked)
const split={from:'2026-11-30',to:'2026-12-13'}
const mixed=selectedPeriod(checked,baseH,split,0)
close(mixed.actual.sales,2800)
close(mixed.baseline.sales,2800)
close(mixed.future.sales,2800)
close(mixed.sales,5600)
close(mixed.guests,28)
close(mixed.dishes[0].qty,28)
assert.equal(mixed.timeline.filter(x=>x.actual).length,7)
const raised=selectedPeriod(checked,baseH,split,10)
close(raised.actual.sales,2800)
close(raised.future.sales,3080)
close(raised.baseline.sales,2800)
const done=selectedPeriod(checked,baseH,{from:'2026-12-06',to:'2026-12-06'},10)
assert.equal(done.future,null)
close(done.sales,700)
close(selectedPeriod(checked,baseH,range,10).sales,3080)
assert.equal(selectedPeriod(checked,baseH,range,0).actual,null)
assert.equal(selectedPeriod(checked,baseH,{...split,to:'2026-11-29'},0),null)
assert.equal(selectedPeriod(checked,baseH,{...split,to:shift(split.from,92)},0),null)
assert.equal(selectedPeriod({...checked,missing:['2026-12-01']},baseH,split,0),null)
assert.equal(selectedPeriod({...checked,pnl:null},baseH,split,0),null)
assert.equal(selectedPeriod(checked,baseH,split,0,'Зал').count,14)
if(process.argv[2]){
 const read=(name:string)=>JSON.parse(readFileSync(process.argv[2]+'/'+name+'.json','utf8'))
 const archive:Data={rows:[],expenses:[],visits:[],pnl:{checks:[],entries:[]},postings:[],missing:[]}
 for(let i=0;i<4;i++){
  archive.rows.push(...unpack(read('staging/'+i)))
  archive.visits.push(...read('visits/'+i).visits)
  archive.postings.push(...unpackIngredients(read('ingredients/'+i)))
  const b=read('pnl/'+i)
  archive.pnl.checks.push(...b.checks)
  archive.pnl.entries.push(...b.entries)
 }
 const base=history(archive)
 assert.ok(base.ok&&base.parts.length>0&&base.guests)
 const r={from:shift(base.end,1),to:shift(base.end,28)}
 const all=project(base,r,0)
 close(all.sales,base.rows.reduce((s,x)=>s+x.net,0))
 close(all.sales,all.channels.reduce((s,x)=>s+x.sales,0))
 close(all.count,all.channels.reduce((s,x)=>s+x.count,0))
 close(all.count,all.hours.reduce((s,x)=>s+x.count,0))
 assert.ok(all.guests>0&&all.materials.length>0)
 const month=monthly(archive,base,0)
 assert.ok(month.pnl?.base)
 close(month.pnl.operating,month.pnl.income-month.pnl.cogs-month.pnl.opex)
 const december={from:'2026-12-01',to:'2026-12-31'}
 const mixed=selectedPeriod(archive,base,december,0)
 close(mixed.sales,month.sales)
 close(mixed.actual.sales,month.actual)
 close(mixed.future.sales,month.future)
 close(mixed.channels.reduce((s,x)=>s+x.sales,0),mixed.sales)
 close(mixed.hours.reduce((s,x)=>s+x.sales,0),mixed.sales)
 for(const ch of mixed.channels){
  const one=selectedPeriod(archive,base,december,0,ch.label)
  close(one.sales,ch.sales);close(one.actual.sales,ch.actual);close(one.future.sales,ch.future)
 }
 assert.equal(mixed.timeline.length,31)
 assert.equal(mixed.timeline[12].actual,true)
 assert.equal(mixed.timeline[13].actual,false)
 console.log(base.end,base.error,all.sales,all.count,all.guests,all.materials.length,month)
}
console.log('Forecast plan tests passed')

