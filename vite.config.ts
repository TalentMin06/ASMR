import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const notices = 'third-party-notices.txt'
const licenses = ['three', 'ws', 'fredoka', 'nunito']
function thirdPartyNotices() {
  const index = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8')
  return [index, ...licenses.map(name => {
    const file = name + '-license.txt'
    return '## ' + file + '\n\n' + readFileSync('public/' + file, 'utf8')
  })].join('\n\n')
}

export default defineConfig({
  plugins: [{
    name: 'game-publication',
    configureServer(server) {
      server.middlewares.use('/' + notices, (_, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(thirdPartyNotices())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: notices, source: thirdPartyNotices() })
    },
    transformIndexHtml(html) {
      const site = process.env.VITE_SITE_ORIGIN
      if (!site) return html
      const url = new URL(site)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid VITE_SITE_ORIGIN')
      const home = url.origin + '/'
      return {
        html: html.replace('content="/og-cover.webp"', 'content="' + home + 'og-cover.webp"'),
        tags: [
          { tag: 'link', attrs: { rel: 'canonical', href: home } },
          { tag: 'meta', attrs: { property: 'og:url', content: home } },
        ],
      }
    },
  }],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/three.core')) return 'three-core'
          if (id.includes('/three/build/')) return 'three-webgl'
        },
      },
    },
  },
})
