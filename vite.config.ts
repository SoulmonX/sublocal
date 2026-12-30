import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function removeOversizedOrtWasm(): Plugin {
  return {
    name: 'remove-oversized-ort-wasm',
    closeBundle() {
      const assetsDir = path.resolve(process.cwd(), 'dist', 'assets')
      if (!fs.existsSync(assetsDir)) return
      for (const file of fs.readdirSync(assetsDir)) {
        if (file.startsWith('ort-wasm-') && file.endsWith('.wasm')) {
          fs.unlinkSync(path.join(assetsDir, file))
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), removeOversizedOrtWasm()],
})