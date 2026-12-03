import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Sella el service worker con un identificador único por compilación.
 *
 * Cada despliegue produce un archivo distinto, así el navegador detecta que hay
 * una versión nueva, la instala en segundo plano y la app puede ofrecer el
 * botón "Actualizar" sin romper la sesión en curso.
 */
function versionServiceWorker(): Plugin {
  return {
    name: 'appbb-version-service-worker',
    apply: 'build',
    async closeBundle() {
      const file = path.resolve(import.meta.dirname, 'dist/service-worker.js')
      const version = `${Date.now()}`

      const contents = await readFile(file, 'utf8')

      if (!contents.includes('__BUILD_VERSION__')) {
        throw new Error('No se encontró el marcador __BUILD_VERSION__ en dist/service-worker.js')
      }

      await writeFile(file, contents.replaceAll('__BUILD_VERSION__', version))
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss(), versionServiceWorker()],
    server: {
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET ?? 'http://localhost:8000',
          changeOrigin: true,
        },
        '/sanctum': {
          target: env.VITE_API_PROXY_TARGET ?? 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
  }
})
