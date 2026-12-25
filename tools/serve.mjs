// Local preview only. Serve the app, keeping project instructions and tools private.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { extname } from 'node:path'

const root = new URL('../dist/', import.meta.url)
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.woff2', 'font/woff2'],
  ['.txt', 'text/plain; charset=utf-8']
])

export function appServer() {
  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }
    const path = req.url.split('?')[0]
    const name = path === '/' ? 'index.html' : path.slice(1)
    const mime = types.get(extname(name))
    if (!mime || !/^\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(path) && path !== '/') {
      res.writeHead(404).end()
      return
    }
    try {
      const content = await readFile(new URL(name, root))
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': content.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      res.end(req.method === 'HEAD' ? undefined : content)
    } catch (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500).end()
    }
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.argv[2] ?? process.env.PORT ?? 4173)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Use a port between 1 and 65535.')
  }
  const server = appServer()
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? 'Port in use. Try npm run dev -- 5173' : err.message)
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + port + '/'
    console.log('Serving ' + fileURLToPath(root))
    console.log('App     ' + url)
    console.log('Gallery ' + url + 'screens.html')
  })
}
