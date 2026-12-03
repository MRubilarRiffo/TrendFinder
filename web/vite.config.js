import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        react({
            babel: {
                plugins: ['babel-plugin-react-compiler']
            }
        })
    ],
    test: {
        globals: true,
        environment: 'jsdom',
        setupFiles: './src/test/setup.js',
        css: true,
        env: {
            VITE_API_URL: 'http://localhost:3005/api/'
        },
        include: ['src/**/*.{test,spec}.{js,jsx}'],
        exclude: ['e2e/**', 'node_modules/**', 'dist/**']
    }
});
