// Temporary local target for cloudflared. No environment config or payment keys.
'use strict'
const http = require('node:http')
const path = '/api/payments/payos/webhook'
const limit = 64 * 1024

function reply(res, status) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status, {
    'Content-Length': '0',
    'Cache-Control': 'no-store',
    ...(status === 405 ? { Allow: 'POST' } : {}),
  })
  res.end()
}

const server = http.createServer({
  maxHeaderSize: 16384,
  headersTimeout: 10000, requestTimeout: 15000, keepAliveTimeout: 5000,
  connectionsCheckingInterval: 3000, requireHostHeader: true,
}, (req, res) => {
  if (req.url !== path) return reply(res, 404)
  if (req.method !== 'POST') return reply(res, 405)
  if (req.headers.upgrade || req.headers['content-encoding']) return reply(res, 415)
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(req.headers['content-type'] || '')) {
    return reply(res, 415)
  }
  if (Number(req.headers['content-length']) > limit) return reply(res, 413)
  const chunks = []
  let size = 0
  req.on('error', () => reply(res, 400))
  req.on('data', chunk => {
    size += chunk.length
    if (size > limit) return reply(res, 413)
    chunks.push(chunk)
  })
  req.on('end', () => {
    if (size > limit || res.writableEnded || res.destroyed) return
    if (!size || !req.complete) return reply(res, 400)
    // Preserve the raw body for Billing. Never proxy client headers or dynamic destinations.
    const upstream = http.request({
      hostname: '127.0.0.1', port: 8080, path, method: 'POST', agent: false,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': size },
      signal: AbortSignal.timeout(12000),
    }, response => {
      response.resume()
      const status = response.statusCode
      console.log(new Date().toISOString(), 'Gateway', status)
      reply(res, status >= 300 && status < 400 ? 502 : status)
    })
    upstream.on('error', () => {
      console.log(new Date().toISOString(), 'Gateway unavailable')
      reply(res, 502)
    })
    upstream.end(Buffer.concat(chunks, size))
  })
})
server.maxConnections = 64
server.listen(18787, '127.0.0.1')
