import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage.js';
import { ProductPage } from '../pages/ProductPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Simulador Financiero en Tiempo Real', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('recalcula tendencias y búsqueda activa sin recargar últimos productos al aplicar parámetros', async ({
        page
    }) => {
        let latestRequestsCount = 0;
        page.on('request', (req) => {
            if (req.url().includes('/api/products/latest')) {
                latestRequestsCount += 1;
            }
        });

        const homePage = new HomePage(page);
        await homePage.goto();

        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();
        await expect(homePage.deliveryRateInput).toHaveValue('70');
        const initialLatestCount = latestRequestsCount;
        expect(initialLatestCount).toBeGreaterThan(0);

        // Ejecutar búsqueda activa para verificar recálculo en vivo
        await homePage.searchProduct('auriculares');
        await expect(page.getByText('Producto E2E auriculares')).toBeVisible();
        await expect(page.getByText('$ 65.000')).toBeVisible();

        const salesRequestPromise = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('deliveryRatePctCod=0.85')
        );
        const searchRequestPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/products/search') && req.url().includes('deliveryRatePctCod=0.85')
        );

        await homePage.deliveryRateInput.fill('85');
        await homePage.recalculatePricesBtn.click();

        const [salesReq, searchReq] = await Promise.all([salesRequestPromise, searchRequestPromise]);
        expect(salesReq.url()).toContain('deliveryRatePctCod=0.85');
        expect(searchReq.url()).toContain('deliveryRatePctCod=0.85');

        await expect(page.getByText('$ 68.529').first()).toBeVisible();
        await expect(page.getByText('$ 53.529')).toBeVisible();
        expect(latestRequestsCount).toBe(initialLatestCount);
    });

    test('muestra error y permite reintentar cuando falla /api/config/financial-defaults', async ({
        page
    }) => {
        let shouldFail = true;
        await page.route('**/api/config/financial-defaults*', async (route) => {
            if (shouldFail) {
                await route.fulfill({
                    status: 500,
                    contentType: 'application/json',
                    body: JSON.stringify({ success: false })
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    success: true,
                    data: {
                        shippingCostPrepaid: 5000,
                        cpaPrepaid: 8000,
                        desiredProfitPrepaid: 8000,
                        commissionPctPrepaid: 0.06,
                        shippingCostCod: 8000,
                        cpaCod: 4000,
                        desiredProfitCod: 8000,
                        deliveryRatePctCod: 0.7,
                        failedShippingCostCod: 8000
                    }
                })
            });
        });

        const homePage = new HomePage(page);
        await homePage.goto();

        await expect(page.getByRole('alert')).toContainText(/parámetros financieros/i);
        await expect(homePage.deliveryRateInput).not.toBeVisible();

        shouldFail = false;
        await page.getByRole('button', { name: /Reintentar/i }).click();
        await expect(homePage.deliveryRateInput).toHaveValue('70');
    });

    test('preserva los inputs editados en ProductDetails al recalcular y actualiza precios', async ({
        page
    }) => {
        const productPage = new ProductPage(page);
        await productPage.goto('e2e-prod-1');

        await expect(page.getByRole('heading', { level: 1, name: 'Depiladora Láser E2E' })).toBeVisible();
        await expect(page.getByText('$ 89.900')).toBeVisible();

        const deliveryRateInput = page.getByLabel(/Efectividad Entrega/i);
        await expect(deliveryRateInput).toHaveValue('70');

        const statsRequestPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/products/stats/e2e-prod-1') &&
                req.url().includes('deliveryRatePctCod=0.8')
        );

        await deliveryRateInput.fill('80');
        await page.getByRole('button', { name: /Recalcular Precios/i }).click();

        await statsRequestPromise;
        await expect(page.getByText('$ 70.000')).toBeVisible();
        await expect(deliveryRateInput).toHaveValue('80');
    });

    test('modifica los 9 parámetros financieros, los envía todos al API y actualiza precios COD y Prepago en la UI', async ({
        page
    }) => {
        const homePage = new HomePage(page);
        await homePage.goto();

        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();
        await expect(page.getByText('$ 89.900').first()).toBeVisible();
        await expect(page.getByText('$ 79.900').first()).toBeVisible();

        const inputs = [
            { name: 'shippingCostPrepaid', uiValue: '6000', queryValue: '6000' },
            { name: 'cpaPrepaid', uiValue: '9000', queryValue: '9000' },
            { name: 'desiredProfitPrepaid', uiValue: '15000', queryValue: '15000' },
            { name: 'commissionPctPrepaid', uiValue: '10', queryValue: '0.1' },
            { name: 'shippingCostCod', uiValue: '9000', queryValue: '9000' },
            { name: 'cpaCod', uiValue: '5000', queryValue: '5000' },
            { name: 'desiredProfitCod', uiValue: '12000', queryValue: '12000' },
            { name: 'deliveryRatePctCod', uiValue: '80', queryValue: '0.8' },
            { name: 'failedShippingCostCod', uiValue: '10000', queryValue: '10000' }
        ];

        for (const field of inputs) {
            await page.locator(`input[name="${field.name}"]`).fill(field.uiValue);
        }

        const salesRequestPromise = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('desiredProfitCod=12000')
        );

        await homePage.recalculatePricesBtn.click();

        const salesReq = await salesRequestPromise;
        const reqUrl = new URL(salesReq.url());

        for (const field of inputs) {
            expect(reqUrl.searchParams.get(field.name)).toBe(field.queryValue);
        }

        await expect(page.getByText('$ 77.750').first()).toBeVisible();
        await expect(page.getByText('$ 12.000').first()).toBeVisible();
        await expect(page.getByText('$ 83.333').first()).toBeVisible();
        await expect(page.getByText('$ 15.000').first()).toBeVisible();
    });
});
