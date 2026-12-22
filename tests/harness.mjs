import { createServer } from 'vite'
export async function modules(paths) {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
  const result = await Promise.all(paths.map(path => server.ssrLoadModule('/src/' + path + '.ts')))
  return { server, result }
}
