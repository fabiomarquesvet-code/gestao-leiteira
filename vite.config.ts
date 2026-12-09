import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Gestão Leiteira',
        short_name: 'Leiteira',
        lang: 'pt-BR',
        description: 'Gestão zootécnica de rebanho leiteiro',
        theme_color: '#1B5C9C',
        background_color: '#F2F4F1',
        display: 'standalone',
        icons: [{ src: 'icone.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    }),
  ],
  test: { environment: 'node' },
} as never)
