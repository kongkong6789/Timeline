import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const proxy = { '/api': process.env.TIMELINE_API_TARGET || 'http://127.0.0.1:8000' }

export default defineConfig({
  plugins: [vue(), {
    name: 'archive-wasm',
    apply: 'build',
    async buildStart() {
      const { readFile } = await import('node:fs/promises')
      this.emitFile({type:'asset', fileName:'assets/libarchive.wasm',
        source:await readFile('node_modules/libarchive.js/dist/libarchive.wasm')})
    }
  }],
  server: { proxy, strictPort: true },
  preview: { proxy, strictPort: true },
})
