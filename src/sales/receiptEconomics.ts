import {group, rates, type Row} from './economics'

export type Scenario = {
  commission: number
  marketing: number
  prime: number
  pack: number
  base: 'net' | 'gross'
  refund: number
}

export const defaults: Scenario = {
  commission: 23, marketing: 0, prime: 0, pack: 0, base: 'net', refund: 0,
}

type Money = {
  net: number
  gross: number
  cost: number
  disc: number
  commission: number
  marketing: number
  other: number
  refund: number
  contribution: number
}

export type Receipt = Money & {
  id: string
  date: string
  hour: number
  channel: string
  rows: Row[]
  flags: string[]
}

const amount = (n: number) => Number.isFinite(n) ? Math.max(0, n) : 0
const fraction = (n: number) => Math.min(100, amount(n)) / 100

/**
 * Supply complete baskets. A dish filter should select matching receipt IDs first.
 * Aggregated snapshot rows have no receipt ID and cannot be used as baskets.
 * Syrve already includes the Glovo menu uplift and the effects of discounts.
 */
export function receipts(rows: Row[], scenario: Scenario = defaults): Receipt[] {
  const commissionRate = fraction(scenario.commission)
  const marketingRate = fraction(scenario.marketing)
  const compensationRate = fraction(scenario.refund)
  const fixed = amount(scenario.prime) + amount(scenario.pack)
  const result: Receipt[] = []
  const baskets = group(rows.filter(r => !!r.receipt), r => r.receipt!)
  for (const [id, items] of baskets) {
    const {date, hour, channel} = items[0]
    let net = 0, gross = 0, cost = 0, disc = 0, extra = 0, hasReturn = false
    for (const item of items) {
      if (item.date !== date || item.channel !== channel || item.hour !== hour) {
        throw new Error('Неузгоджені дата, канал або година позицій чека')
      }
      net += item.net
      cost += item.cost
      disc += item.disc ?? 0
      extra += item.extra ?? 0
      gross += item.gross ?? (item.net + (item.disc ?? 0) - (item.extra ?? 0))
      if (item.returns) hasReturn = true
    }

    // Zeroed reversals remain visible, but are not additional paid orders.
    // The commission basis is configurable. Marketing always uses realized sales.
    const glovo = channel === 'Glovo' && (net > 0 || gross > 0)
    const commission = glovo ? amount(scenario.base === 'gross' ? gross : net) * commissionRate : 0
    const marketing = glovo ? amount(net) * marketingRate : 0
    const other = glovo ? fixed : 0
    const refund = glovo ? amount(disc) * compensationRate : 0
    const value = net - cost - commission - marketing - other + refund
    const contribution = Math.abs(value) < 1e-9 ? 0 : value
    const flags: string[] = []
    if (contribution < 0) flags.push('Від’ємний внесок')
    if (net <= 0) flags.push(net === 0 ? 'Нульовий виторг' : 'Від’ємний виторг')
    if (net > 0 && cost <= 0) flags.push('Перевірити собівартість')
    if (cost > net && net > 0) flags.push('Собівартість вища за виторг')
    if (hasReturn) flags.push('Повернення')
    if (Math.abs(net - gross + disc - extra) > 0.010001) flags.push('Розбіжність сум чека')
    result.push({
      id, date, hour: hour ?? -1, channel: channel || 'Без каналу', rows: items,
      net, gross, cost, disc, commission, marketing, other, refund, contribution, flags,
    })
  }
  return result
}

export function totals(rs: Receipt[]) {
  // Keep fractional costs from OLAP until display. Calculate rates from totals.
  const money: Money = {
    net: 0, gross: 0, cost: 0, disc: 0, commission: 0,
    marketing: 0, other: 0, refund: 0, contribution: 0,
  }
  const keys = Object.keys(money) as (keyof Money)[]
  let negative = 0, loss = 0
  for (const r of rs) {
    for (const key of keys) money[key] += r[key]
    if (r.contribution < 0) {
      negative++
      loss -= r.contribution
    }
  }
  return {...money, count: rs.length, negative, loss, rate: rates(money.contribution, money.net)}
}
