import { defineConfig } from 'vite';
import { multiplayerWsPlugin } from './server/mpPlugin';

export default defineConfig({
  base: './',
  plugins: [multiplayerWsPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
