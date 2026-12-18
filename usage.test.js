import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clean, summarize, compare, buildView } from './usage.js'

const input = JSON.parse(readFileSync('service-usage.json', 'utf8'))
const { rows, services, dates, notes } = clean(input)

test('duplicate and ambiguous payments rows do not inflate traffic', () => {
  assert.equal(services.length, 8)
  assert.equal(rows.length, 239)
  assert.equal(notes.length, 6)
  const payments = rows.filter((r) => r.service === 'payments-api')
  assert.equal(payments.length, 30)
  assert.equal(payments.find((r) => r.date === '2026-10-19').requests, 95398)
  assert.deepEqual(
    clean([...input].reverse()).rows.filter(
      (r) => r.service === 'payments-api',
    ),
    payments,
  )
})

test('missing latency and questionable cost affect only their own fields', () => {
  assert.equal(rows.filter((r) => r.p95_ms === null).length, 2)
  const unknown = rows.filter((r) => r.cost_usd === null)
  assert.equal(summarize(unknown).cost, null)
  assert.equal(summarize(unknown).requests, 273809)
  assert.equal(summarize(rows).cost, 16713.25)
})

test('rate is weighted by requests and unavailable for empty input', () => {
  assert.equal(
    summarize([
      { requests: 10, errors: 1 },
      { requests: 90, errors: 0 },
    ]).rate,
    1,
  )
  assert.equal(summarize([]).rate, null)
})

test('search triggers a warning and incomplete gateway periods are skipped', () => {
  const trend = (name) =>
    compare(
      rows.filter((r) => r.service === name),
      dates,
    )
  assert.equal(trend('search').alert, true)
  assert.equal(trend('search').now.errors, 42156)
  assert.equal(trend('auth-api').alert, false)
  assert.equal(trend('web-gateway'), null)
  assert.equal(compare([], dates.slice(0, 1)), null)
})

test('service drill-down preserves the fleet denominator and daily latency', () => {
  const data = { rows, services, dates }
  const search = buildView(data, dates, 'search')
  assert.equal(search.share, (100 * 42156) / 62655)
  assert.equal(buildView(data, dates).share, search.share)
  assert.equal(search.daily.at(-1).latency, 1389)
  assert.equal(buildView(data, dates).daily.at(-1).latency, null)
  assert.equal(
    buildView(data, dates.slice(-7), 'search').summary.requests,
    1564182,
  )
})

test('partial indicators are specific to the affected metric', () => {
  const { daily } = buildView({ rows, services }, dates)
  assert.deepEqual(daily[8].partial, {
    requests: false,
    rate: false,
    cost: true,
  })
  assert.deepEqual(daily[18].partial, {
    requests: true,
    rate: true,
    cost: true,
  })
  const missing = buildView({ rows, services }, ['2026-10-19'], 'web-gateway')
  assert.equal(missing.summary.errors, null)
  assert.equal(missing.summary.requests, null)
  assert.equal(missing.share, null)
})

test('calendar gaps and periods without requests cannot trigger a trend', () => {
  const sample = clean([input[0], { ...input[0], date: '2026-10-03' }])
  assert.deepEqual(sample.dates, dates.slice(0, 3))
  assert.equal(compare(sample.rows, sample.dates), null)
  const zero = { ...input[0], requests: 0, errors: 0 }
  assert.equal(
    compare([zero, { ...input[0], date: dates[1] }], dates.slice(0, 2)),
    null,
  )
})

test('short odd ranges compare equal windows ending on the last day', () => {
  const sample = dates.slice(0, 5).map((date, i) => ({
    date,
    requests: 1000,
    errors: [900, 0, 0, 5, 5][i],
  }))
  const change = compare(sample, dates.slice(0, 5))
  assert.equal(change.days, 2)
  assert.equal(change.before.errors, 0)
  assert.equal(change.alert, true)
})
