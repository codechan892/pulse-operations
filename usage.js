export function clean(input) {
  const seen = new Map()
  const notes = []
  // Give canonical source labels priority over case variants on the same day.
  const variant = (r) => Number(r.service !== r.service.trim().toLowerCase())
  for (const raw of [...input].sort((a, b) => variant(a) - variant(b))) {
    const r = { ...raw, service: raw.service.trim().toLowerCase() }
    const note = (message) =>
      notes.push({ date: r.date, service: raw.service, message })
    const key = [r.service, r.date, r.region].join('|')
    if (seen.has(key)) {
      const identical = Object.keys(r).every((k) => r[k] === seen.get(key)[k])
      note(
        identical
          ? 'Exact duplicate counted once.'
          : 'Conflicting record excluded. Kept the original lowercase service entry.',
      )
      continue
    }
    seen.set(key, r)
    if (r.cost_usd < 0) {
      note(
        'Negative cost ($' +
          r.cost_usd +
          ') excluded pending confirmation of a credit.',
      )
      r.cost_usd = null
    }
    if (r.p95_ms == null)
      note('Missing p95 latency left blank. Other metrics retained.')
  }
  const rows = [...seen.values()].sort((a, b) => a.date.localeCompare(b.date))
  const dates = []
  // Include missing calendar days even when every service was absent.
  if (rows.length) {
    const last = new Date(rows.at(-1).date)
    const cursor = new Date(rows[0].date)
    while (cursor <= last) {
      dates.push(cursor.toISOString().slice(0, 10))
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
  }
  const services = [...new Set(rows.map((r) => r.service))].sort()
  for (const service of services) {
    for (const date of dates) {
      if (!rows.some((r) => r.date === date && r.service === service))
        notes.push({
          date,
          service,
          message:
            'Missing service day. Totals are partial. No traffic inferred.',
        })
    }
  }
  return {
    rows,
    dates,
    services,
    notes: notes.sort((a, b) => a.date.localeCompare(b.date)),
  }
}

export function summarize(rows) {
  const sum = (field) => rows.reduce((n, r) => n + r[field], 0)
  const requests = sum('requests')
  const errors = sum('errors')
  const costs = rows.filter((r) => r.cost_usd != null)
  const cost = costs.length
    ? costs.reduce((n, r) => n + Math.round(r.cost_usd * 100), 0) / 100
    : null
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    cost,
    rate: requests ? (errors / requests) * 100 : null,
  }
}

// Use equal calendar windows, skipping comparisons with missing service days.
export const alertThreshold = 0.5

export function compare(rows, dates) {
  const days = Math.min(7, Math.floor(dates.length / 2))
  if (!days) return null
  const window = (list) => rows.filter((r) => list.includes(r.date))
  const recent = window(dates.slice(-days))
  const previous = window(dates.slice(-2 * days, -days))
  if (
    [recent, previous].some(
      (group) => new Set(group.map((r) => r.date)).size !== days,
    )
  )
    return null
  const now = summarize(recent),
    before = summarize(previous)
  if (now.rate == null || before.rate == null) return null
  const increase = now.rate - before.rate
  return { days, now, before, increase, alert: increase >= alertThreshold }
}

// One region per service in this snapshot. Keep the fleet denominator
// independent of the selected service so the impact figure stays meaningful.
export function buildView(data, dates, service = '') {
  const names = service ? [service] : data.services
  const fleet = data.rows.filter((r) => dates.includes(r.date))
  const rows = fleet.filter((r) => names.includes(r.service))
  const expected = dates.length * names.length
  const priced = rows.filter((r) => r.cost_usd != null).length
  const groups = names
    .map((name) => {
      const subset = rows.filter((r) => r.service === name)
      return {
        name,
        ...summarize(subset),
        region: data.rows.find((r) => r.service === name).region,
        latency: subset.find((r) => r.date === dates.at(-1))?.p95_ms,
        change: compare(subset, dates),
      }
    })
    .sort(
      (a, b) =>
        Number(!!b.change?.alert) - Number(!!a.change?.alert) ||
        (b.rate ?? -1) - (a.rate ?? -1),
    )

  const daily = dates.map((date) => {
    const subset = rows.filter((r) => r.date === date)
    const missing = subset.length < names.length
    return {
      ...summarize(subset),
      latency: service ? (subset[0]?.p95_ms ?? null) : null,
      partial: {
        requests: missing,
        rate: missing,
        cost: missing || subset.some((r) => r.cost_usd == null),
      },
    }
  })
  const flagged = groups.find((g) => g.change?.alert)
  let share = null
  if (flagged) {
    const latest = dates.slice(-flagged.change.days)
    const recent = fleet.filter((r) => latest.includes(r.date))
    if (recent.length === latest.length * data.services.length)
      share = (100 * flagged.change.now.errors) / summarize(recent).errors
  }
  return {
    groups,
    daily,
    summary: summarize(rows),
    expected,
    reported: rows.length,
    priced,
    share,
  }
}
