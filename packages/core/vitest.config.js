import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.js'],
        setupFiles: ['tests/setupEnv.js'],
        fileParallelism: false,
        clearMocks: true
    }
});
