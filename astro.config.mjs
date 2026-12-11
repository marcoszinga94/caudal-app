// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],

  // La barra de desarrollo de Astro tapa el panel de la demo en las capturas.
  devToolbar: { enabled: false },

  // CSP con hashes generados en build. Los scripts inline de Astro y las islas
  // de React quedan cubiertos por hash; no hace falta `'unsafe-inline'` para
  // scripts. `wasm-unsafe-eval` es para el WASM de Mesh.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "connect-src 'self' https://*.supabase.co",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
        "manifest-src 'self'",
        "upgrade-insecure-requests",
      ],
      scriptDirective: {
        resources: ["'self'", "'wasm-unsafe-eval'"],
      },
      styleDirective: {
        // Los atributos `style` (barra de progreso y `--i` del menú) no se
        // pueden hashear; se permiten solo en atributos, no en <style>.
        resources: [
          { resource: "'self'", kind: "element" },
          { resource: "'unsafe-inline'", kind: "attribute" },
        ],
      },
    },
  },

  vite: {
    plugins: [tailwindcss()],
    // `/api/koios` es un proxy mismo-origen a Koios. En Vercel lo resuelve
    // `vercel.json`; acá cubrimos `astro dev` y `astro preview` para que el
    // navegador nunca hable cross-origin con Koios (que no manda CORS en GET).
    server: {
      proxy: {
        "/api/koios": {
          target: "https://preprod.koios.rest/api/v1",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/koios/, ""),
        },
      },
    },
    preview: {
      proxy: {
        "/api/koios": {
          target: "https://preprod.koios.rest/api/v1",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/koios/, ""),
        },
      },
    },
    // @meshsdk/core asume globals de Node en el bundle del navegador.
    // `src/lib/polyfills.ts` completa Buffer antes de evaluar Mesh.
    resolve: {
      alias: {
        // MeshWallet deriva la raíz BIP32 con pbkdf2Sync; el stub de Vite para
        // `crypto` no la implementa. Con crypto-browserify las cuentas de prueba
        // por frase semilla funcionan en el navegador.
        crypto: "crypto-browserify",
        events: "events/events.js",
        stream: "stream-browserify",
      },
    },
    define: {
      global: "globalThis",
      "process.env": "{}",
      "process.browser": "true",
      "process.version": '"v22.0.0"'
    }
  }
});