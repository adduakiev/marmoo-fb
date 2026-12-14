import React, {useMemo, useState} from 'react'
import {CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import {grainLabel, group, short, type Row} from './economics'
import './serviceTimes.css'

const labels = {
  duration: 'Тривалість чека',
  wait: 'Очікування гостя',
  cook: 'Приготування',
  way: 'У дорозі',
  delay: 'Відхилення доставки',
}
type Key = keyof typeof labels
type Point = {date: string; channel: string; hour?: number; value: number | null} & Pick<Row, 'receipt' | 'orderNum' | 'openTime'>
const byLine = (key: Key) => key === 'wait' || key === 'cook'
const count = (n: number) => n.toLocaleString('uk-UA')
const minutes = (n: number | null) => n == null ? '—' : n.toLocaleString('uk-UA', {maximumFractionDigits: 2}) + ' хв'
const percent = (n: number, total: number) => total ? (100*n/total).toLocaleString('uk-UA', {maximumFractionDigits: 1}) + '%' : '—'

function observations(rows: Row[], key: Key): Point[] {
  const point = (r: Row, value: number | null): Point =>
    ({date: r.date, channel: r.channel || 'Без каналу', hour: r.hour, value,
      receipt: r.receipt, orderNum: r.orderNum, openTime: r.openTime})
  if (byLine(key)) return rows.map(r => point(r, r[key] == null ? null : r[key] / 60))

  // The same order fields are repeated on every dish. A disagreement is a data issue.
  const checks = group(rows.filter(r => r.receipt), r => r.receipt!)
  return Array.from(checks.values(), lines => {
    const values = new Set(lines.map(r => r[key]).filter(v => v != null))
    return point(lines[0], values.size > 1 ? NaN : values.values().next().value ?? null)
  })
}

function distribution(points: Point[], key: Key, includeZero: boolean) {
  const times: number[] = []
  let missing = 0, zeros = 0, invalid = 0
  for (const {value} of points) {
    if (value == null) { missing++; continue }
    if (!Number.isFinite(value) || (value < 0 && key !== 'delay')) { invalid++; continue }
    if (value === 0) {
      zeros++
      if (!includeZero) continue
    }
    times.push(value)
  }
  times.sort((a,b) => a-b)
  const n = times.length, total = points.length
  // A block of zeros can come from an untracked kitchen or courier stage.
  const measured = includeZero && (byLine(key) || key === 'way') ? n - zeros : n
  const sufficient = measured >= 10 && measured*2 >= total
  const median = n ? (times[Math.floor((n-1)/2)] + times[Math.floor(n/2)]) / 2 : null
  const p90 = sufficient ? times[Math.ceil(n*0.9)-1] : null
  return {n, total, missing, zeros, invalid, sufficient, median, p90}
}

type Stats = ReturnType<typeof distribution>
function Sample({stats}: {stats: Stats}) {
  return <>{count(stats.n)} з {count(stats.total)} · {percent(stats.n, stats.total)}</>
}

const views = {date:'Періоди', channel:'Канали', hour:'Години відкриття'}
export default function ServiceTimes({rows, base, grain}: {rows: Row[]; base: Row[]; grain: string}) {
  const [key, setKey] = useState<Key>('duration')
  const [view, setView] = useState<keyof typeof views>('date')
  const [includeZero, setIncludeZero] = useState(true)
  const line = byLine(key)
  const unit = line ? 'рядків страв' : 'чеків'
  const points = useMemo(() => observations(rows, key), [rows, key])
  const stats = useMemo(() => distribution(points, key, includeZero), [points, key, includeZero])
  const previous = useMemo(() => distribution(observations(base, key), key, includeZero), [base, key, includeZero])
  const skipped = line ? 0 : rows.filter(r => !r.receipt).length
  const change = stats.sufficient && previous.sufficient ? stats.median! - previous.median! : null
  const series = useMemo(() => {
    const groups = group(points, p => view === 'date' ? grainLabel(p.date, grain)
      : view === 'channel' ? p.channel : p.hour == null ? 'Без години' : String(p.hour).padStart(2,'0') + ':00')
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'uk')).map(([name, list]) => ({
      name, label: view === 'date' && grain !== 'month' ? short(name) : name,
      ...distribution(list, key, includeZero),
    }))
  }, [points, grain, view, key, includeZero])
  const showChart = view !== 'channel' && series.length > 1 && series.some(s => s.sufficient)
  const hasPrev = base.length > 0

  return <div className="serviceTimes">
    <section className="panel">
      <div className="line">
        <h2>Швидкість сервісу</h2>
        <label className="stToggle"><input type="checkbox" checked={includeZero} onChange={e => setIncludeZero(e.target.checked)}/> Враховувати нулі</label>
      </div>
      <div className="seg" aria-label="Часові показники">
        {(Object.keys(labels) as Key[]).map(k => <button key={k} type="button" aria-pressed={key === k}
          onClick={() => {setKey(k); if (key !== k) setIncludeZero(!byLine(k) && k !== 'way')}}>{labels[k]}</button>)}
      </div>
      <p>{line ? 'Один вимір на рядок страви. Середній час рядка із Syrve переведено із секунд у хвилини. Нулі початково виключені.'
        : key === 'duration' ? 'Інтервал обслуговування за даними Syrve. Кожен чек враховано один раз незалежно від кількості позицій.'
        : 'Поле доставки Syrve. Частку спостережень розраховано серед усіх вибраних чеків. Для аналізу оберіть канал доставки.'}
        {key === 'delay' && ' Враховано також від’ємні відхилення.'}</p>
      {(line || key === 'way') && <p>Для оцінки достатності вибірки враховано лише додатні виміри, навіть коли нулі включено до медіани.</p>}
      <div className="stNumbers" aria-live="polite">
        <div>Медіана<strong>{minutes(stats.median)}</strong>{stats.n ? 'За вибраний період' : 'Немає вимірів'}</div>
        <div>90-й перцентиль<strong>{minutes(stats.p90)}</strong>90% вимірів у межах цього часу</div>
        <div>Вибірка · {unit}<strong>{percent(stats.n, stats.total)}</strong>{count(stats.n)} з {count(stats.total)}</div>
        {hasPrev && <div>Зміна медіани<strong>{change != null && change > 0 ? '+' : ''}{minutes(change)}</strong>
          База · {minutes(previous.median)} · <Sample stats={previous}/></div>}
      </div>
      <div className="stQuality">
        <span>Нулі <b>{count(stats.zeros)}</b> · {includeZero ? 'враховано' : 'виключено'}</span>
        <span>Пропуски <b>{count(stats.missing)}</b></span>
        <span>Некоректні або суперечливі <b>{count(stats.invalid)}</b></span>
        {skipped > 0 && <span>Рядки без ID чека пропущено · {count(skipped)}</span>}
      </div>
      {(!stats.sufficient || (hasPrev && !previous.sufficient)) &&
        <p className="stWarn">{stats.n === 0 ? 'Немає придатних вимірів. Перевірте заповнення поля та фільтри.' :
          !stats.sufficient ? 'Мала вибірка. Медіана описує лише наявні виміри.' : 'У базовому періоді замало даних для порівняння.'}
          {' '}Для порівняння потрібно від 10 вимірів і щонайменше 50% покриття у кожному періоді.</p>}
    </section>
    <section className="panel">
      <div className="line">
        <h2>{labels[key]} · хв</h2>
        <div className="seg">{(Object.keys(views) as (keyof typeof views)[]).map(v =>
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{views[v]}</button>)}</div>
      </div>
      <p>{view === 'date' && grain === 'week' && 'Дати позначають понеділок кожного тижня. '}
        {view === 'date' && 'Враховано лише дати з даними в межах вибраного періоду. '}
        Графік і 90-й перцентиль показано для груп із 10 або більше вимірами та покриттям від 50%.</p>
      {showChart && <>
        <div className="stLegend"><span>Медіана</span><span>90-й перцентиль</span></div>
        <div className="stChart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series.map(s => s.sufficient ? s : {...s, median: null})} margin={{top:10,right:24,bottom:0,left:0}}>
              <CartesianGrid vertical={false} stroke="#eeeae6"/>
              <XAxis dataKey="label" tick={{fontSize:11}} tickLine={false} minTickGap={22}/>
              <YAxis tick={{fontSize:11}} width={48} axisLine={false} tickLine={false}/>
              <Tooltip formatter={v => minutes(Number(v))} labelFormatter={(v,p) =>
                p[0] ? v + ' · ' + count(p[0].payload.n) + ' з ' + count(p[0].payload.total) : v}/>
              <Line dataKey="median" name="Медіана" stroke="var(--wine)" strokeWidth={2.5} dot={{r:2}} isAnimationActive={false}/>
              <Line dataKey="p90" name="90-й перцентиль" stroke="var(--teal)" strokeDasharray="5 4" strokeWidth={2} dot={{r:2}} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>
      </>}
      {series.length > 0 && <div className="scroll"><table aria-label={labels[key] + ' · ' + views[view]}>
        <thead><tr><th>{views[view]}</th><th>Медіана</th><th>90-й перц.</th><th>Вибірка · {unit}</th><th>Нулі</th><th>Пропуски</th><th>Некоректні</th></tr></thead>
        <tbody>{series.map(s => <tr key={s.name}>
          <th scope="row">{s.name}</th><td>{minutes(s.median)}</td><td>{minutes(s.p90)}</td>
          <td><Sample stats={s}/>{!s.sufficient && <small>{s.n ? 'Мала вибірка' : 'Немає вимірів'}</small>}</td>
          <td>{count(s.zeros)}</td><td>{count(s.missing)}</td><td>{count(s.invalid)}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {key === 'duration' && stats.p90 != null && <LongChecks points={points} cutoff={stats.p90}/>}
  </div>
}

function LongChecks({points, cutoff}: {points: Point[]; cutoff: number}) {
  const longest = points.filter(p => p.value != null && Number.isFinite(p.value) && p.value > cutoff)
    .sort((a,b) => b.value! - a.value!)
  if (!longest.length) return null
  return <section className="panel">
    <h2>Найдовші чеки для перевірки</h2>
    <p>Вище 90-го перцентиля ({minutes(cutoff)}) · {count(longest.length)} чеків. Показано до п’яти найдовших.
      Перевірте час закриття в Syrve. Відкритий чек міг залишатися в системі після обслуговування гостя.</p>
    <div className="scroll"><table aria-label="Найдовші чеки">
      <thead><tr><th>Чек</th><th>Тривалість</th><th>Відкриття</th><th>Канал</th><th>Понад 90-й перц.</th></tr></thead>
      <tbody>{longest.slice(0,5).map(p => <tr key={p.receipt}>
        <th scope="row">{p.orderNum == null ? 'Без номера' : '№ ' + p.orderNum}</th>
        <td>{minutes(p.value)}</td><td>{p.date} · {p.openTime || '—'}</td>
        <td>{p.channel}</td><td>+{minutes(p.value! - cutoff)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
