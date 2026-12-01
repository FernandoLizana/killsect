import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'phaser', test: /[\\/]node_modules[\\/](?:\.pnpm[\\/]phaser@[^\\/]+[\\/]node_modules[\\/])?phaser[\\/]/ }],
        },
      },
    },
  },
});