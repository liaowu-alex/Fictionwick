import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Inlined in the built HTML so the selected coast can arrive alongside
// the runtime. Keep the query/storage precedence in sync with i18n.tsx.
function previewHome(files: Record<string, string>) {
  const query = new URLSearchParams(location.search)
  if (!['/', '/index.html'].includes(location.pathname) || query.get('view') || query.has('project_id')) return
  const moods = ['monet', 'clear', 'night']
  let mood = query.get('scene') || ''
  if (!moods.includes(mood)) {
    try { mood = localStorage.getItem('fictionwick.home.mood') || '' } catch { /* Fall back to Monet. */ }
  }
  if (!moods.includes(mood)) mood = 'monet'
  document.documentElement.dataset.scene = mood
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.fetchPriority = 'high'
  const source = files[mood + (matchMedia('(max-aspect-ratio:1/1)').matches ? '-tall' : '')]
  link.href = source
  document.documentElement.style.setProperty('--coast-preview', 'url("' + source + '")')
  document.head.append(link)
}

export default defineConfig({
  envDir: false,
  publicDir: false,
  resolve: {
    alias: [{
      find: /^(?:\.\.\/)+assets\/(signature\.svg|swallow\.png)$/,
      replacement: join(process.cwd(), 'src/assets/screen/$1'),
    }],
  },
  plugins: [tailwindcss(), react(), {
    name: 'studio-entry',
    transformIndexHtml(html, { bundle }) {
      if (!bundle) return
      const files: Record<string, string> = {}
      for (const file of Object.keys(bundle)) {
        const match = /^assets\/coast-((?:monet|clear|night)(?:-tall)?)-preview-[\w-]+\.jpg$/.exec(file)
        if (match) files[match[1]] = '/' + file
      }
      if (Object.keys(files).length !== 6) throw new Error('首页风景预览不完整。')
      // Run after charset and viewport, before the preload scanner reaches the runtime.
      const script = '(' + previewHome.toString() + ')(' + JSON.stringify(files) + ')'
      return html.replace('<!-- home-preview -->', '<script>' + script + '</script>')
    },
    async writeBundle(options) {
      if (!options.dir) return
      await copyFile('src/boardui/LICENSE', join(options.dir, 'BoardUI-LICENSE.txt'))
      await copyFile('../../../licenses/ChenYuluoyan-OFL.txt', join(options.dir, 'ChenYuluoyan-OFL.txt'))
      await copyFile(join(options.dir, 'studio.html'), join(options.dir, 'index.html'))
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.match(/^\/(index\.html)?(\?|$)/)) {
          req.url = req.url.replace(/^\/[^?]*/, '/studio.html')
        }
        next()
      })
    },
  }],
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
  preview: { host: '127.0.0.1' },
  optimizeDeps: { entries: ['studio.html'] },
  build: {
    rollupOptions: { input: 'studio.html', output: {
      manualChunks(id) {
        if (id.includes('/node_modules/react-dom/')) return 'react-runtime'
      },
    } },
  },
})
