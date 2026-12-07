import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import thirdPartyLicenses from './build/thirdPartyLicenses.js'

const wlfPlugin = () => ({
  name: 'vite-plugin-wlf',
  transform(code, id) {
    if (id.endsWith('.wlf')) {
      return {
        code: `export default ${code}`,
        map: null
      }
    }
  }
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wlfPlugin(), thirdPartyLicenses()],
  build: {
    chunkSizeWarningLimit: 600,   // keep: split the app chunk (lazy views, vendor chunks) instead of raising it
    rollupOptions: {
      output: {
        // Libraries change rarely, so they cache separately from the app code
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // d3 and use-sync-external-store serve both the charts and the canvas, so they sit in shared chunks
          // (in either library's chunk, the two chunks would import each other)
          if (/node_modules[\\/]d3-[^\\/]+[\\/]/.test(id)) return 'vendor-d3';
          if (/node_modules[\\/](recharts|victory-vendor|decimal\.js-light|es-toolkit|eventemitter3|immer|redux|@reduxjs|reselect|react-redux)[\\/]/.test(id)) return 'vendor-charts';
          if (/node_modules[\\/](@xyflow|zustand|classcat)[\\/]/.test(id)) return 'vendor-flow';
          if (/node_modules[\\/](react|react-dom|scheduler|use-sync-external-store)[\\/]/.test(id)) return 'vendor-react';
          if (/node_modules[\\/]@phosphor-icons[\\/]/.test(id)) return 'vendor-icons';
          if (/node_modules[\\/]axios[\\/]/.test(id)) return 'vendor-axios';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/test/setupCatalogs.js'],
    // Node 25+ ships its own (empty) localStorage global, which hides jsdom's.
    execArgv: ['--no-experimental-webstorage'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      },
      '/ws': {
        target: 'ws://127.0.0.1:8000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
