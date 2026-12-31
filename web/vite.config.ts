import { defineConfig } from 'vite'
import { messages } from './src/i18n.ts'

export default defineConfig({
  plugins: [
    {
      // Chave de texto do HTML que não existe no dicionário derruba o build.
      name: 'i18n-keys',
      transformIndexHtml(html) {
        for (const [, key] of html.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)) {
          if (!(key in messages.pt)) throw new Error(`index.html usa a chave de texto desconhecida "${key}"`)
        }
      },
    },
  ],
})
