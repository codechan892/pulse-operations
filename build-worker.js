// Package this fixed snapshot for a Fetch-compatible worker without a bundler.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { clean } from './usage.js'

const read = (file) => readFileSync(file, 'utf8')
const routes = {
  '/': ['text/html', read('public/index.html')],
  '/app.js': ['text/javascript', read('public/app.js')],
  '/usage.js': ['text/javascript', read('usage.js')],
  '/style.css': ['text/css', read('public/style.css')],
  '/api/usage': ['application/json', JSON.stringify(clean(JSON.parse(read('service-usage.json'))))],
}

function handle(request) {
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const path = new URL(request.url).pathname
  if (!Object.hasOwn(routes, path)) return new Response('Not found', { status: 404 })
  const [type, content] = routes[path]
  return new Response(request.method === 'HEAD' ? null : content, {
    headers: {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

mkdirSync('dist/server', { recursive: true })
writeFileSync('dist/server/index.js',
  'const routes = ' + JSON.stringify(routes) + '\nexport default {fetch: ' + handle.toString() + '}\n')
