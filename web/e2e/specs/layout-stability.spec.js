import { test, expect } from '@playwright/test';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Estabilidad del Layout Shell y LineChart', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('Sidebar y Header permanecen fijos sin saltos al navegar entre las 3 rutas reales y detalle de producto', async ({
        page
    }) => {
        await page.goto('/');
        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();

        const aside = page.locator('aside');
        const header = page.getByRole('banner');

        const initialAsideBox = await aside.boundingBox();
        const initialHeaderBox = await header.boundingBox();

        expect(initialAsideBox?.y).toBe(0);
        expect(initialHeaderBox?.y).toBe(0);

        const nav = page.getByRole('navigation', { name: 'Navegación principal' });
        const routes = [
            { label: 'Productos', url: /\/products$/ },
            { label: 'Vendedores', url: /\/sellers$/ },
            { label: 'Dashboard', url: /\/$/ },
            { label: 'Productos', url: /\/products$/ }
        ];

        for (const routeItem of routes) {
            await nav.getByRole('link', { name: routeItem.label, exact: true }).click();
            await expect(page).toHaveURL(routeItem.url);

            const asideBox = await aside.boundingBox();
            const headerBox = await header.boundingBox();
            const windowScrollY = await page.evaluate(() => window.scrollY);
            const headerHitDebug = await header.evaluate((banner) => {
                const rect = banner.getBoundingClientRect();
                const x = rect.left + rect.width / 2;
                const y = rect.top + rect.height / 2;
                const hit = document.elementFromPoint(x, y);
                return {
                    isHeaderOnTop: Boolean(hit && banner.contains(hit))
                };
            });

            expect(asideBox?.y).toBe(0);
            expect(headerBox?.y).toBe(0);
            expect(windowScrollY).toBe(0);
            expect(headerHitDebug).toMatchObject({ isHeaderOnTop: true });
        }

        // Verificar que la gráfica sparkline LineChart se renderiza dentro de la tabla en /products
        const sparklineRegion = page.getByRole('region', {
            name: /Tendencia de ventas de Depiladora Láser E2E/i
        });
        await expect(sparklineRegion).toBeVisible();

        // Navegar a detalle de producto y verificar que Sidebar y Header siguen anclados en y=0
        await page.getByRole('link', { name: 'Ver Detalles' }).first().click();
        await expect(page).toHaveURL(/\/product\/e2e-prod-1/);
        await expect(page.getByRole('heading', { level: 1, name: 'Depiladora Láser E2E' })).toBeVisible();

        const detailAsideBox = await aside.boundingBox();
        const detailHeaderBox = await header.boundingBox();
        expect(detailAsideBox?.y).toBe(0);
        expect(detailHeaderBox?.y).toBe(0);

        // Verificar LineChart interactivo en ProductDetails y tooltip al usar teclado
        const detailChart = page.getByRole('region', { name: 'Gráfica de tendencia de ventas' });
        await expect(detailChart).toBeVisible();
        await detailChart.focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('tooltip')).toBeVisible();

        // Volver a Productos mediante el enlace del Sidebar y comprobar estabilidad en y=0
        await nav.getByRole('link', { name: 'Productos', exact: true }).click();
        await expect(page).toHaveURL(/\/products$/);
        expect((await aside.boundingBox())?.y).toBe(0);
        expect((await header.boundingBox())?.y).toBe(0);
    });
});
