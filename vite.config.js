
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        carrito: fileURLToPath(new URL('./carrito.html', import.meta.url)),
        gracias: fileURLToPath(new URL('./gracias.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url))
      }
    }
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: [
      'littlein-stre.onrender.com'
    ]
  }
})
