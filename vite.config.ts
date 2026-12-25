import { defineConfig } from 'vite'

// Relative base so the build works from any GitHub Pages repository path.
export default defineConfig({ base: './', build: { target: 'es2024' } })
