import { buildView, alertThreshold } from '/usage.js'
const $ = (s) => document.querySelector(s)
const paths = {
  layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  date: 'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  requests: 'M2 13h5l4-10 4 18 3-8h4',
  rate: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 7v6 M12 17v.1',
  cost: 'M12 2v20 M18 7C17 3 6 3 6 8s12 3 12 8-11 5-12 1',
  trend: 'M2 18l7-7 4 4 9-10 M15 5h7v7',
  arrow: 'M3 12h17 M14 6l6 6-6 6',
  'auth-api': 'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
  'payments-api': 'M2 5h20v14H2z M2 10h20 M6 15h3',
  notifications: 'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4 M12 2v1',
  reports: 'M4 3v18h17 M9 16V9 M14 16V5 M19 16v-4',
  'media-resize': 'M3 3h18v18H3z M4 18l5-6 4 4 3-4 5 5 M8 8h1',
  'web-gateway':
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-8 10 0 20 8-10 0-20',
  ledger: 'M4 3h16v18H4z M8 3v18 M12 8h4',
}
const icon = (name) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.layers}"/></svg>`
const num = (n) => (n == null ? '—' : n.toLocaleString('en-US'))
const pct = (n) => (n == null ? '—' : n.toFixed(2) + '%')
const usd = (n) =>
  n == null
    ? '—'
    : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const day = (d) =>
  new Date(d + 'T00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
const metrics = {
  requests: ['Requests', num],
  rate: ['Error rate', pct],
  cost: ['Cost', usd],
  latency: ['P95 latency', (n) => (n == null ? '—' : num(n) + ' ms')],
}
let data,
  dates,
  groups,
  daily,
  metric = 'rate'
const service = $('#service'),
  query = $('#query'),
  start = $('#start'),
  end = $('#end')

function plot(values, key, large = false) {
  const width = large ? $('#plot').clientWidth : 115,
    height = large ? 190 : 52
  const left = large ? 52 : 1,
    right = large ? 23 : 2,
    top = large ? 10 : 4,
    bottom = large ? 28 : 4
  const max = Math.max(...values) || 1
  const step = 10 ** Math.floor(Math.log10(max / 4))
  const limit = large ? Math.ceil(max / 4 / step) * step * 4 : max
  const floor = large ? 0 : Math.min(max, ...values.filter((v) => v != null))
  const x = (i) =>
    left +
    (width - left - right) *
      (values.length === 1 ? 0.5 : i / (values.length - 1))
  const y = (v) =>
    top + ((height - top - bottom) * (limit - v)) / (limit - floor || 1)
  const id = (large ? 'main' : 'mini') + key
  let path = '',
    axes = '',
    dots = ''
  values.forEach((v, i) => {
    if (v == null) return
    path += (values[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + y(v)
    if (large && daily[i].partial[key]) {
      dots += `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" stroke="white" stroke-width="1.5" fill="#c65a12"/>`
    } else if (
      i === values.length - 1 ||
      (values[i - 1] == null && values[i + 1] == null)
    )
      dots += `<circle cx="${x(i)}" cy="${y(v)}" r="${large ? 4.5 : 2}" stroke="white" stroke-width="1.5" fill="currentColor"/>`
  })
  if (large) {
    for (let i = 0; i <= 4; i++) {
      const v = (limit * i) / 4
      const label =
        key === 'rate'
          ? pct(v)
          : (key === 'cost' ? '$' : '') +
            v.toLocaleString('en-US', {
              notation: 'compact',
              maximumFractionDigits: 1,
            })
      axes += `<path stroke="#dfe5eb" stroke-dasharray="4 4" d="M${left} ${y(v)}H${width - right}"/><text x="43" y="${y(v) + 4}" text-anchor="end">${label}</text>`
    }
    const ticks = Math.min(
      values.length,
      Math.max(2, Math.floor((width - left) / 82)),
    )
    for (let i = 0; i < ticks; i++) {
      const j = Math.round((i * (values.length - 1)) / (ticks - 1 || 1))
      axes += `<text x="${x(j)}" y="${height - 3}" text-anchor="middle">${day(dates[j])}</text>`
    }
  }
  const fill = path
    .split('M')
    .slice(1)
    .map((segment) => {
      const points = segment.split('L')
      return (
        'M' +
        segment +
        'L' +
        points.at(-1).split(' ')[0] +
        ' ' +
        (height - bottom) +
        'H' +
        points[0].split(' ')[0] +
        'Z'
      )
    })
    .join('')
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>${axes}<path d="${fill}" fill="url(#${id})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="${large ? 2.7 : 2}" stroke-linejoin="round"/>${dots}</svg>`
}

function drawChart() {
  const chart = $('#plot')
  const partial = daily.filter(
    (d) => d[metric] != null && d.partial[metric],
  ).length
  const gaps = daily.filter((d) => d[metric] == null).length
  $('#coverage').textContent = [
    partial &&
      '● Partial data on ' + partial + (partial === 1 ? ' day' : ' days'),
    gaps &&
      'Missing ' +
        metrics[metric][0].toLowerCase() +
        ' on ' +
        gaps +
        (gaps === 1 ? ' day' : ' days'),
  ]
    .filter(Boolean)
    .join(' · ')
  chart.setAttribute(
    'aria-label',
    metrics[metric][0] + ' by day. Use arrow keys to inspect.',
  )
  if (gaps === daily.length) {
    chart.innerHTML = '<p class="empty">No readings for this selection</p>'
    chart.onfocus =
      chart.onkeydown =
      chart.onpointermove =
      chart.onpointerdown =
        null
    return
  }
  chart.innerHTML =
    plot(
      daily.map((d) => d[metric]),
      metric,
      true,
    ) + '<output hidden></output>'
  const tip = chart.querySelector('output')
  let index = dates.length - 1
  function show(i) {
    index = Math.max(0, Math.min(i, dates.length - 1))
    tip.textContent =
      day(dates[index]) +
      ' · ' +
      metrics[metric][1](daily[index][metric]) +
      (daily[index][metric] != null && daily[index].partial[metric]
        ? ' (partial)'
        : '')
    tip.hidden = false
    tip.style.left =
      Math.max(
        0,
        Math.min(
          chart.clientWidth - tip.offsetWidth,
          52 +
            ((chart.clientWidth - 75) * index) / (dates.length - 1 || 1) -
            tip.offsetWidth / 2,
        ),
      ) + 'px'
  }
  chart.onpointerdown = chart.onpointermove = (e) =>
    show(
      Math.round(
        ((e.clientX - chart.getBoundingClientRect().left - 52) /
          (chart.clientWidth - 75)) *
          (dates.length - 1),
      ),
    )
  chart.onfocus = () => show(index)
  chart.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      show(index + (e.key === 'ArrowLeft' ? -1 : 1))
  }
  chart.onblur = chart.onpointerleave = () => (tip.hidden = true)
}

function insight(share) {
  const g = groups.find((g) => g.change?.alert)
  if (!g) {
    const comparable = groups.filter((g) => g.change).length
    const message =
      dates.length < 2
        ? 'Choose at least two days to compare error rates.'
        : comparable
          ? `Compared ${comparable} of ${groups.length} services with complete traffic data. No error rate rose by ${alertThreshold} percentage points or more.`
          : 'The comparison needs requests in both periods and a record for each day.'
    return `<h2>Trend check</h2><h3>${comparable ? 'No sharp increases' : 'Insufficient data'}</h3><p>${message}</p>`
  }
  const { days, now, before, increase } = g.change
  const impact =
    share == null
      ? `${num(now.errors)} errors`
      : `${share.toFixed(1)}% of all errors`
  return `<strong class="warning">${icon('trend')} Needs attention</strong>
    <h3>${g.name}</h3>
    <p>Error rate rose <b>${increase.toFixed(2)} percentage points</b>. This service accounted for <b>${impact}</b> in the latest ${days === 1 ? 'day' : days + ' days'}.</p>
    ${[
      ['Previous', before.rate],
      ['Latest', now.rate],
    ]
      .map(
        ([label, v]) =>
          `<div class="bar">${label} ${days}d<span><i style="width:${(100 * v) / now.rate}%"></i></span><b>${pct(v)}</b></div>`,
      )
      .join('')}
    <button id="inspect">${service.value ? 'View all services' : 'Inspect ' + g.name} ${icon('arrow')}</button>`
}

function saveView() {
  const params = new URLSearchParams()
  if (service.value) params.set('service', service.value)
  if (dates.length !== data.dates.length) {
    params.set('from', dates[0])
    params.set('to', dates.at(-1))
  }
  if (metric !== 'rate') params.set('metric', metric)
  if (query.value) params.set('q', query.value)
  $('#reset').hidden = !params.size && !sortKey
  history.replaceState(
    null,
    '',
    location.pathname + (params.size ? '?' + params : ''),
  )
}

function render() {
  const view = buildView(data, dates, service.value)
  groups = view.groups
  daily = view.daily
  const { summary, reported, expected, priced, share } = view
  const captions = {
    requests: `${reported} of ${expected} service-days`,
    rate:
      summary.errors == null ? 'No records' : num(summary.errors) + ' errors',
    cost: `${priced} of ${expected} service-days priced`,
  }
  $('#range').innerHTML =
    icon('date') +
    day(dates[0]) +
    (dates.length > 1 ? ' – ' + day(dates.at(-1)) : '') +
    ', ' +
    dates[0].slice(0, 4) +
    icon('down')

  $('.cards').innerHTML = Object.keys(captions)
    .map((key) => {
      const [label, format] = metrics[key]
      const title = key === 'rate' ? label : 'Total ' + label.toLowerCase()
      return `<article class="panel ${key}">
      <div><strong><span class="tile">${icon(key)}</span>${title}</strong>
      <h2>${format(summary[key])}</h2>${captions[key]}</div>
      <div class="spark" aria-hidden="true">${plot(
        daily.map((d) => d[key]),
        key,
      )}</div>
    </article>`
    })
    .join('')

  if (!service.value && metric === 'latency') metric = 'rate'
  $('.tabs').innerHTML = Object.entries(metrics)
    .filter(([key]) => key !== 'latency' || service.value)
    .map(
      ([key, [label]]) =>
        `<button data-key="${key}" aria-pressed="${metric === key}">${label}</button>`,
    )
    .join('')
  document.querySelectorAll('[data-key]').forEach((b) => {
    b.onclick = () => {
      metric = b.dataset.key
      document
        .querySelectorAll('[data-key]')
        .forEach((t) => t.setAttribute('aria-pressed', t === b))
      drawChart()
      saveView()
    }
  })
  $('aside').innerHTML = insight(share)
  if ($('#inspect'))
    $('#inspect').onclick = () => {
      metric = 'rate'
      filter(service.value ? '' : groups[0].name)
      $('.chart').scrollIntoView({ block: 'nearest' })
    }
  const days = Math.min(7, Math.floor(dates.length / 2))
  const span = (list) =>
    list.length === 1 ? day(list[0]) : day(list[0]) + '–' + day(list.at(-1))
  $('#method').textContent = days
    ? `Error trend compares ${span(dates.slice(-days))} with ${span(dates.slice(-2 * days, -days))}. A rise of ${alertThreshold} percentage points or more triggers a flag.`
    : 'Select at least two days to compare error rates.'
  drawChart()
  table()
}

let sortKey = '',
  direction = 1
function sortGroups(a, b) {
  if (!sortKey) return 0
  const x = a[sortKey],
    y = b[sortKey]
  if (x == null || y == null) return Number(x == null) - Number(y == null)
  return direction * (sortKey === 'name' ? x.localeCompare(y) : x - y)
}
function table() {
  saveView()
  const matches = groups
    .filter((g) =>
      (g.name + ' ' + g.region).includes(query.value.trim().toLowerCase()),
    )
    .sort(sortGroups)
  document.querySelectorAll('[data-sort]').forEach((button) => {
    const active = button.dataset.sort === sortKey
    button.parentElement.setAttribute(
      'aria-sort',
      !active ? 'none' : direction === 1 ? 'ascending' : 'descending',
    )
  })
  $('#total').textContent = matches.length
  $('tbody').innerHTML =
    matches
      .map((g) => {
        const label = g.change?.alert
          ? 'Rising errors'
          : g.change
            ? 'No alert'
            : 'Insufficient data'
        return `<tr>
      <td><button data-name="${g.name}"><span class="tile ${g.name}">${icon(g.name)}</span>
      <span>${g.name}<span class="region">${g.region}</span></span></button></td>
      <td data-label="Requests">${num(g.requests)}</td>
      <td data-label="Errors">${num(g.errors)}</td>
      <td data-label="Error rate">${pct(g.rate)}</td>
      <td data-label="Latest p95">${metrics.latency[1](g.latency)}</td>
      <td data-label="Cost">${usd(g.cost)}</td>
      <td><span class="badge ${g.change?.alert ? 'warning' : g.change ? 'stable' : ''}">${label}</span></td>
      <td>${icon('right')}</td></tr>`
      })
      .join('') ||
    '<tr><td colspan="8">No matching services. Try another name or region.</td></tr>'
  document.querySelectorAll('tbody tr:has(button)').forEach((row) => {
    row.onclick = () => {
      filter(row.querySelector('button').dataset.name)
      window.scrollTo(0, 0)
    }
  })
}
function filter(value) {
  service.value = value
  query.value = ''
  render()
}
async function init() {
  const response = await fetch('/api/usage')
  if (!response.ok) throw new Error('Usage API unavailable')
  data = await response.json()
  dates = data.dates
  data.services.forEach((s) => service.add(new Option(s, s)))
  $('#latest').textContent = day(dates.at(-1)) + ', ' + dates.at(-1).slice(0, 4)
  $('#count').textContent = data.notes.length
  $('#notes div').innerHTML = data.notes
    .map(
      (n) =>
        `<section><b>${day(n.date)} · ${n.service}</b><br>${n.message}</section>`,
    )
    .join('')
  $('#quality').onclick = $('#review').onclick = () => $('#notes').showModal()
  document
    .querySelectorAll('.close')
    .forEach((b) => (b.onclick = () => b.parentElement.close()))
  document
    .querySelectorAll('[data-icon]')
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)))
  const params = new URLSearchParams(location.search)
  if (data.services.includes(params.get('service')))
    service.value = params.get('service')
  if (Object.hasOwn(metrics, params.get('metric')))
    metric = params.get('metric')
  query.value = params.get('q') || ''
  const from = dates.indexOf(params.get('from')),
    to = dates.indexOf(params.get('to'))
  if (from >= 0 && to >= from) dates = dates.slice(from, to + 1)
  document.querySelectorAll('[data-sort]').forEach((button) => {
    button.onclick = () => {
      const key = button.dataset.sort
      direction = key === sortKey ? -direction : key === 'name' ? 1 : -1
      sortKey = key
      table()
    }
  })
  $('#reset').onclick = () => {
    dates = data.dates
    metric = 'rate'
    sortKey = ''
    filter('')
  }
  service.onchange = () => filter(service.value)
  query.oninput = table
  $('#range').onclick = () => {
    start.min = end.min = data.dates[0]
    start.max = end.max = data.dates.at(-1)
    start.value = dates[0]
    end.value = dates.at(-1)
    end.setCustomValidity('')
    $('#picker').showModal()
  }
  document.querySelectorAll('[data-days]').forEach(
    (b) =>
      (b.onclick = () => {
        start.value = data.dates.at(-Number(b.dataset.days)) || data.dates[0]
        end.value = data.dates.at(-1)
        end.setCustomValidity('')
      }),
  )
  $('form').oninput = () =>
    end.setCustomValidity(
      start.value > end.value
        ? 'Choose an end date on or after the start.'
        : '',
    )
  $('form').onsubmit = (e) => {
    e.preventDefault()
    dates = data.dates.filter((d) => d >= start.value && d <= end.value)
    $('#picker').close()
    render()
  }
  $('#dashboard').hidden = $('.table').hidden = false
  $('#loading').hidden = true
  render()
  window.onresize = drawChart
}
init().catch((error) => {
  console.error(error)
  $('#loading').hidden = false
  $('#loading').innerHTML = 'Unable to load usage. <button>Retry</button>'
  $('#loading button').onclick = () => location.reload()
})
