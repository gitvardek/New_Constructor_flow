//@ts-nocheck
import { defineConfig } from 'vite'
import path from "path";
import vue from '@vitejs/plugin-vue'

const isProduction = process.env.NODE_ENV === 'production'
const base = '/dev_modeller/'

// https://vitejs.dev/config/
export default defineConfig({
  base,
  root: "./",
  server: {
    port: 5000,
    proxy: {
      '/api': {
        target: 'https://dev.vardek.online',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api/, '/api'),
      },
      [`${base}upload/`]: {
        target: 'https://dev.vardek.online',
        changeOrigin: true,
        rewrite: (url) => url.slice(base.length - 1),
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    }
  },
  plugins: [vue()],
  css: {
    preprocessorOptions: {
      scss: {
           additionalData: `@use "@/assets/styles/colors.scss" as *;`

      }
    }
  },
  // build: {
  //   emptyOutDir: true,
  //   sourcemap: false,
  //   declaration: false,
  //   declarationMap: false,
  //   minify: true,
  //   rollupOptions: {
  //     output: {
  //       entryFileNames: "[name].js",
  //       chunkFileNames: "[name].js",
  //       assetFileNames: ({ name, extname }) => {

  //         if (/\.css$/.test(name ?? '')) {
  //           return 'assets/style[extname]';
  //         }
  //         return 'assets/[name][extname]';
  //       },
  //     },
  //   },
  // },
  build: {
  emptyOutDir: true,
  sourcemap: false,
  declaration: false,
  declarationMap: false,
  minify: true,
  // Измените assetsDir
  assetsDir: 'assets',
  rollupOptions: {
    output: {
      entryFileNames: "assets/js/[name]-[hash].js",
      chunkFileNames: "assets/js/[name]-[hash].js",
      assetFileNames: ({ name }) => {
          const fileName = name ?? '';

          if (/\.css$/.test(fileName)) {
            return 'assets/style-[hash][extname]';
          }

          // Шрифты — с хешем содержимого в имени. Без него URL шрифта не меняется
          // при добавлении новых иконок, и браузер продолжает использовать старый
          // закешированный файл, в котором новых глифов нет (иконка не рисуется).
          if (/\.(woff2?|ttf|eot|otf)$/.test(fileName)) {
            return 'assets/fonts/[name]-[hash][extname]';
          }

          return 'assets/[name][extname]';
      },
    },
  },
}
})
