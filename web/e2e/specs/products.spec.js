import { test, expect } from '@playwright/test';
import { ProductsPage } from '../pages/ProductsPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Centro Analítico de Productos (/products)', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('ordena productos por sales, sales_asc y dropScore con filtro de vendedor y permite quitar el filtro', async ({
        page
    }) => {
        const productsPage = new ProductsPage(page);
        await productsPage.goto('?sellerId=12');

        await expect(page.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeVisible();
        await expect(page.getByText('Depiladora Láser E2E')).toBeVisible();
        await expect(page.getByText('Lámpara Solar Sin Ventas E2E')).toBeVisible();

        // Ordenar por menor número de ventas (sales_asc): el producto con 0 ventas aparece primero
        const salesAscReq = page.waitForRequest(
            (req) =>
                req.url().includes('/api/sales') &&
                req.url().includes('sellerId=12') &&
                req.url().includes('sortBy=sales_asc')
        );
        await productsPage.sortSelect.selectOption('sales_asc');
        await salesAscReq;
        await expect(page).toHaveURL(/sortBy=sales_asc/);

        const firstRowTextAsc = await page.locator('tbody tr').first().textContent();
        expect(firstRowTextAsc).toContain('Lámpara Solar Sin Ventas E2E');

        // Ordenar por mayor número de ventas (sales)
        const salesDescReq = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('sortBy=sales')
        );
        await productsPage.sortSelect.selectOption('sales');
        await salesDescReq;
        const firstRowTextSales = await page.locator('tbody tr').first().textContent();
        expect(firstRowTextSales).toContain('Depiladora Láser E2E');

        // Ordenar por DropScore
        const dropScoreReq = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('sortBy=dropScore')
        );
        await productsPage.sortSelect.selectOption('dropScore');
        await dropScoreReq;
        await expect(page).toHaveURL(/sortBy=dropScore/);

        // Quitar filtro de vendedor oculta cabecera contextual y productos con 0 ventas
        await productsPage.clearSellerFilterBtn.click();
        await expect(page).not.toHaveURL(/sellerId=/);
        await expect(page.getByRole('heading', { level: 1, name: 'Productos y Tendencias' })).toBeVisible();
        await expect(page.getByText('Lámpara Solar Sin Ventas E2E')).not.toBeVisible();
    });
});
