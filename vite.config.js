import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' 让打包结果放在任何子路径下都能打开（GitHub Pages、Netlify、Vercel 都行）
export default defineConfig({
  plugins: [react()],
  base: './',
})
