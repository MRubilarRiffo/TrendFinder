import { defineConfig, devices } from '@playwright/test';

const devCommand = process.platform === 'win32' ? 'npm.cmd run dev' : 'npm run dev';

export default defineConfig({
    testDir: './e2e/specs',
    timeout: 30000,
    expect: {
        timeout: 5000
    },
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'list',
    use: {
        baseURL: 'http://localhost:5173',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure'
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] }
        }
    ],
    webServer: {
        command: devCommand,
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
        env: {
            VITE_API_URL: 'http://localhost:3005/api/'
        }
    }
});
