// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],

  // La barra de desarrollo de Astro tapa el panel de la demo en las capturas.
  devToolbar: { enabled: false },

  vite: {
    plugins: [tailwindcss()],
    // @meshsdk/core asume globals de Node en el bundle del navegador.
    // `src/lib/polyfills.ts` completa Buffer antes de evaluar Mesh.
    resolve: {
      alias: {
        events: "events/events.js",
        stream: "stream-browserify"
      }
    },
    define: {
      global: "globalThis",
      "process.env": "{}",
      "process.browser": "true",
      "process.version": '"v22.0.0"'
    }
  }
});