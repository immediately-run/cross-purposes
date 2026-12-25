import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Local dev and the type-checking build only; immediately.run transpiles `src/` itself.
export default defineConfig({ plugins: [react()] });
