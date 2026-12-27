import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: the Managed Runtime plugin insists on owning a dev server.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
