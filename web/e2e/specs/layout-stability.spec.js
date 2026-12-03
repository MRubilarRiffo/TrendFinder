import { test, expect } from '@playwright/test';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Estabilidad del Layout Shell y LineChart', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('Sidebar y Header permanecen fijos sin saltos al pulsar botones del menú y cambiar de ruta', async ({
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

        const menuLabels = ['Buscar Productos', 'Últimos Productos', 'Tendencias', 'Dashboard'];

        for (const label of menuLabels) {
            await page.getByRole('link', { name: label }).click();

            const asideBox = await aside.boundingBox();
            const headerBox = await header.boundingBox();
            const windowScrollY = await page.evaluate(() => window.scrollY);
            const headerHitDebug = await header.evaluate((banner) => {
                const rect = banner.getBoundingClientRect();
                const x = rect.left + rect.width / 2;
                const y = rect.top + rect.height / 2;
                const hit = document.elementFromPoint(x, y);
                const stack = document.elementsFromPoint(x, y).map((el) => `${el.tagName}.${el.className}`);
                return {
                    isHeaderOnTop: Boolean(hit && banner.contains(hit)),
                    rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
                    hit: hit ? `${hit.tagName}.${hit.className}` : null,
                    stack
                };
            });

            expect(asideBox?.y).toBe(0);
            expect(headerBox?.y).toBe(0);
            expect(windowScrollY).toBe(0);
            expect(headerHitDebug, JSON.stringify(headerHitDebug)).toMatchObject({ isHeaderOnTop: true });
        }

        // Verificar que la gráfica sparkline LineChart se renderiza dentro de la tabla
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

        // Volver mediante el enlace del Sidebar y comprobar estabilidad en y=0
        await page.getByRole('link', { name: 'Tendencias' }).click();
        await expect(page).toHaveURL(/\/#trending/);
        expect((await aside.boundingBox())?.y).toBe(0);
        expect((await header.boundingBox())?.y).toBe(0);
    });
});
