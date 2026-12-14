import assert from 'node:assert/strict'
import {unpack, type Row} from '../src/sales/economics.ts'
import {defaults, receipts, totals} from '../src/sales/receiptEconomics.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b)
const data = unpack({
  receipts: [
    [0, '2026-12-01', 12, 'Glovo', 'DELIVERY_ORDER'],
    [1, '2026-12-01', 14, '', 'ORDER_WITHOUT_DELIVERY'],
    [2, '2026-12-02', 0, 'Наша доставка курьерами Глово', 'DELIVERY_ORDER'],
    [3, '2026-12-02', 15, 'Glovo', 'DELIVERY_ORDER'],
  ],
  products: [['10', 'A', 'Soup', 'pcs'], ['20', 'B', 'Bread', 'pcs']],
  lines: [
    [0, 0, 80, 42, 100, 20, 0, 2, 0],
    [1, 1, 60, 20, 70, 10, 0, 1, 0],
    [0, 1, 20, 8, 20, 0, 0, 1, 0],
    [2, 1, 100, 110, 100, 0, 0, 1, 0],
    [3, 0, 0, 0, 0, 0, 0, 0, 120],
  ],
})

const normal = receipts(data, defaults)
assert.equal(normal.length, 4)
assert.equal(normal[0].rows.length, 2)
assert.equal(normal[0].net, 100)
assert.equal(normal[0].gross, 120)
assert.equal(normal[0].disc, 20)
assert.equal(normal[0].commission, 23)
assert.equal(normal[0].contribution, 27)
assert.equal(normal[0].id, '2026-12-01:0')
assert.equal(normal[2].hour, 0)
assert.equal(normal[2].channel, 'Власна доставка')
assert.equal(normal[2].contribution, -10)
assert.equal(normal[2].flags.includes('Від’ємний внесок'), true)
assert.equal(normal[3].flags.includes('Повернення'), true)
const sum = totals(normal)
assert.equal(sum.count, 4)
assert.equal(sum.negative, 1)
assert.equal(sum.loss, 10)
assert.equal(sum.contribution, 57)
close(sum.rate!, 57 / 260 * 100)

const custom = receipts(data, {...defaults, base: 'gross', prime: 4, pack: 8, marketing: 7, refund: 50})
close(custom[0].commission, 27.6)
close(custom[0].marketing, 7)
assert.equal(custom[0].other, 12)
assert.equal(custom[0].refund, 10)
close(custom[0].contribution, 13.4)
assert.deepEqual(custom.slice(1), normal.slice(1))
assert.equal(totals([custom[3]]).rate, null)
assert.equal(totals([]).rate, null)
assert.equal(totals([]).loss, 0)
assert.deepEqual(receipts([{date: '2026-12-01', orders: 3, net: 150, cost: 20}]), [])

const promo: Row = {
  ...data[0], net: 90, gross: 100, disc: 20, extra: 10, returns: 1, cost: 42,
}
const [additional] = receipts([promo], {...defaults, commission: 0, refund: 100})
assert.equal(additional.contribution, 68)
assert.deepEqual(additional.flags, ['Повернення'])
assert.equal(receipts([{...promo, gross: undefined}])[0].gross, 100)
assert.throws(() => receipts([promo, {...promo, channel: 'Bolt'}]))
assert.equal(receipts([{...promo, gross: 130}])[0].flags.includes('Розбіжність сум чека'), true)
console.log('Receipt economics checks passed')
