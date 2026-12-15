import { test, expect } from '@playwright/test';
import { SellersPage } from '../pages/SellersPage.js';
import { ProductsPage } from '../pages/ProductsPage.js';
import { ProductPage } from '../pages/ProductPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Directorio de Vendedores y Navegación a Productos del Vendedor', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('navega desde Sidebar a Vendedores, pagina por cursor, filtra con rango personalizado y abre /products?sellerId= preservando el periodo', async ({
        page
    }) => {
        const sellersPage = new SellersPage(page);
        const productsPage = new ProductsPage(page);

        // 1. Navegar desde Home usando el enlace Vendedores del Sidebar
        await page.goto('/');
        await page
            .getByRole('navigation', { name: 'Navegación principal' })
            .getByRole('link', { name: 'Vendedores', exact: true })
            .click();
        await expect(page).toHaveURL(/\/sellers$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Vendedores Dropi' })).toBeVisible();

        // 2. Verificar primera página y avanzar con paginación por cursor
        await expect(page.getByText('Importadora Glopi')).toBeVisible();
        await expect(sellersPage.prevBtn).toBeDisabled();
        await expect(sellersPage.nextBtn).toBeEnabled();

        await sellersPage.nextBtn.click();
        await expect(page.getByText('Comercializadora Andes')).toBeVisible();
        await expect(sellersPage.prevBtn).toBeEnabled();

        await sellersPage.prevBtn.click();
        await expect(page.getByText('Importadora Glopi')).toBeVisible();

        // 3. Filtrar por rango personalizado, país, insignia y búsqueda
        await sellersPage.periodSelect.selectOption('custom');
        await sellersPage.startDateInput.fill('2026-03-01');
        await sellersPage.endDateInput.fill('2026-03-10');

        const customReqPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/sellers') &&
                req.url().includes('startDate=2026-03-01') &&
                req.url().includes('endDate=2026-03-10')
        );
        await sellersPage.applyRangeBtn.click();
        await customReqPromise;

        await sellersPage.countrySelect.selectOption('Chile');
        await sellersPage.badgeSelect.selectOption('PREMIUM');
        await sellersPage.searchSeller('glopi');
        await expect(page.getByText('Importadora Glopi')).toBeVisible();

        // 4. Pulsar la fila navega a /products?sellerId=12 preservando startDate y endDate
        await page.getByText('Importadora Glopi').click();
        await expect(page).toHaveURL(/\/products\?sellerId=12&startDate=2026-03-01&endDate=2026-03-10$/);

        await expect(page.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeVisible();
        await expect(page.getByText('Productos en catálogo')).toBeVisible();
        await expect(page.getByText('Unidades vendidas')).toBeVisible();
        await expect(page.getByText('512')).toBeVisible();
        await expect(page.getByText('Stock total')).toBeVisible();

        // Incluye productos con 0 ventas del vendedor
        await expect(page.getByText('Lámpara Solar Sin Ventas E2E')).toBeVisible();

        // Cambiar periodo a 30 días y comprobar recarga de KPIs y URL
        const period30Promise = page.waitForRequest(
            (req) => req.url().includes('/api/sellers/12') && req.url().includes('days=30')
        );
        await productsPage.periodSelect.selectOption('30');
        await period30Promise;
        await expect(page).toHaveURL(/\/products\?sellerId=12&days=30$/);
        await expect(page.getByText('890')).toBeVisible();

        // 5. Saltar hacia /product/:id y volver al catálogo filtrado del vendedor
        await page.getByRole('link', { name: 'Ver Detalles' }).first().click();
        await expect(page).toHaveURL(/\/product\/e2e-prod-1$/);

        const productSellerLink = page.getByRole('link', { name: /Vendedor: Importadora Glopi/i });
        await expect(productSellerLink).toHaveAttribute('href', '/products?sellerId=12');
        await productSellerLink.click();
        await expect(page).toHaveURL(/\/products\?sellerId=12$/);
    });

    test('permite ir al catálogo filtrado del vendedor desde ProductDetails', async ({ page }) => {
        const productPage = new ProductPage(page);
        await productPage.goto('e2e-prod-1');

        const sellerLink = page.getByRole('link', { name: /Vendedor: Importadora Glopi/i });
        await expect(sellerLink).toBeVisible();
        await sellerLink.click();

        await expect(page).toHaveURL(/\/products\?sellerId=12$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeVisible();
    });
});
