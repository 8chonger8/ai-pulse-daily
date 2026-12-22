import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('@react-three/fiber')) {
            return 'chunk-three';
          }
          if (id.includes('node_modules/matter-js')) {
            return 'chunk-physics';
          }
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) {
            return 'chunk-scroll-gsap';
          }
          if (id.includes('node_modules/swiper')) {
            return 'chunk-swiper';
          }
          if (id.includes('node_modules/lottie-web')) {
            return 'chunk-lottie';
          }
          if (id.includes('node_modules/motion') || id.includes('framer-motion')) {
            return 'chunk-motion';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'chunk-react';
          }
          return undefined;
        },
      },
    },
  },
});
