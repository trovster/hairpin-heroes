import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Vite leaves classic (non-module) scripts out of the build: copy those index.html names to the same path in dist/. */
const classicScripts: Plugin = {
  name: 'classic-scripts',
  apply: 'build',
  generateBundle() {
    for (const [, src] of readFileSync('index.html', 'utf8').matchAll(/<script defer src="(src\/[^"]+)"/g))
      this.emitFile({ type: 'asset', fileName: src, source: readFileSync(src) })
  },
}

/** Emits sw.js: precaches every built and public file so the game runs offline once it has loaded online. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  enforce: 'post', // after Vite has added index.html to the bundle
  generateBundle(_, bundle) {
    const pub = (dir: string): string[] =>
      readdirSync(`public/${dir}`, { withFileTypes: true }).flatMap((e) =>
        e.name.startsWith('.') ? [] : e.isDirectory() ? pub(`${dir}${e.name}/`) : [`${dir}${e.name}`],
      )
    const assets = pub('').filter((f) => !f.startsWith('assets/startup/')).sort() // launch images are only read by iOS at install
    const files = ['./', ...[...Object.keys(bundle), ...assets].sort()]
    const hash = createHash('sha1').update(JSON.stringify(files))
    for (const f of assets) hash.update(readFileSync(`public/${f}`))
    for (const out of Object.values(bundle)) hash.update(out.type === 'asset' ? out.source : out.code) // index.html and the classic scripts keep their names
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: `const CACHE = 'hairpin-heroes-${hash.digest('hex').slice(0, 10)}'
const FILES = ${JSON.stringify(files)}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('hairpin-heroes-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).catch(() => e.request.mode === 'navigate' ? caches.match('./') : Response.error())))
})
`,
    })
  },
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  const site = (env.VITE_SITE_URL || 'https://hairpin-heroes.games.trovster.com/').replace(/\/?$/, '/')
  return {
    // Works at a domain root or a GitHub Pages repository subpath.
    base: './',
    server: { host: '0.0.0.0' },
    plugins: [classicScripts, offline, { name: 'site-metadata', transformIndexHtml: (html: string) => html.replaceAll('__SITE_URL__', site) }],
  }
})
