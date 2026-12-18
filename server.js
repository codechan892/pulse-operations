import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { clean } from './usage.js'

const data = clean(JSON.parse(readFileSync('service-usage.json', 'utf8')))
const routes = new Map([
  ['/', ['text/html', readFileSync('public/index.html')]],
  ['/style.css', ['text/css', readFileSync('public/style.css')]],
  ['/app.js', ['text/javascript', readFileSync('public/app.js')]],
  ['/usage.js', ['text/javascript', readFileSync('usage.js')]],
  ['/api/usage', ['application/json', JSON.stringify(data)]],
])

const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '127.0.0.1'
const server = createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method))
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  const route = routes.get(req.url.split('?')[0])
  if (!route) return res.writeHead(404).end('Not found')
  res.writeHead(200, {
    'Content-Type': route[0] + '; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  })
  res.end(route[1])
})
server.listen(port, host, () =>
  console.log('Open http://' + host + ':' + server.address().port),
)
