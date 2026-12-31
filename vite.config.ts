import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'data/polindra_buildings.geojson'],
      manifest: {
        name: 'Polindra Campus Quest',
        short_name: 'Polindra Quest',
        description: 'Game RPG Eksplorasi & Orientasi Kampus Politeknik Negeri Indramayu',
        theme_color: '#4a2c1d',
        background_color: '#89cf77',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,geojson}'],
        runtimeCaching: [
          {
            urlPattern: /\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'polindra-api-cache',
              networkTimeoutSeconds: 4,
            },
          },
        ],
      },
    }),
  ],
});
