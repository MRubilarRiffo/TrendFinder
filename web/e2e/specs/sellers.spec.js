import { test, expect } from '@playwright/test';
import { SellersPage } from '../pages/SellersPage.js';
import { SellerDetailsPage } from '../pages/SellerDetailsPage.js';
import { ProductPage } from '../pages/ProductPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Directorio y Detalle de Vendedores', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('navega desde Sidebar a Vendedores, pagina por cursor, filtra y abre el detalle hasta un producto', async ({
        page
    }) => {
        const sellersPage = new SellersPage(page);
        const sellerDetailsPage = new SellerDetailsPage(page);

        // 1. Navegar desde Home usando el enlace Vendedores del Sidebar
        await page.goto('/');
        await sellersPage.sidebarLink.click();
        await expect(page).toHaveURL(/\/sellers$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Vendedores Dropi' })).toBeVisible();
        await expect(sellersPage.sidebarLink).toHaveAttribute('aria-current', 'page');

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

        // 4. Entrar al detalle del vendedor pulsando la fila de DataTable
        await page.getByText('Importadora Glopi').click();
        await expect(page).toHaveURL(/\/sellers\/12$/);

        await expect(page.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeVisible();
        await expect(page.getByText('Productos en catálogo')).toBeVisible();
        await expect(page.getByText('Unidades vendidas')).toBeVisible();
        await expect(page.getByText('Stock total')).toBeVisible();

        // Verificar que SellerDetails NO renderiza simulador financiero
        await expect(page.getByRole('button', { name: /Recalcular Precios/i })).not.toBeVisible();

        // Cambiar periodo a 30 días y comprobar recarga de KPIs
        const period30Promise = page.waitForRequest(
            (req) => req.url().includes('/api/sellers/12') && req.url().includes('days=30')
        );
        await sellerDetailsPage.periodSelect.selectOption('30');
        await period30Promise;
        await expect(page.getByText('890')).toBeVisible();

        // Paginar catálogo del vendedor por cursor y volver
        await expect(page.getByText('Depiladora Láser E2E')).toBeVisible();
        await sellerDetailsPage.nextProductsBtn.click();
        await expect(page.getByText('Reloj Deportivo E2E')).toBeVisible();
        await sellerDetailsPage.prevProductsBtn.click();
        await expect(page.getByText('Depiladora Láser E2E')).toBeVisible();

        // 5. Saltar desde la tarjeta de producto del vendedor hacia /product/:id y volver al vendedor
        await page.getByRole('link', { name: /Depiladora Láser E2E/i }).click();
        await expect(page).toHaveURL(/\/product\/e2e-prod-1$/);

        const productSellerLink = page.getByRole('link', { name: /Vendedor: Importadora Glopi/i });
        await expect(productSellerLink).toHaveAttribute('href', '/sellers/12');
        await productSellerLink.click();
        await expect(page).toHaveURL(/\/sellers\/12$/);
    });

    test('permite volver al detalle de vendedor desde ProductDetails cuando se navega desde la Home', async ({
        page
    }) => {
        const productPage = new ProductPage(page);
        await productPage.goto('e2e-prod-1');

        const sellerLink = page.getByRole('link', { name: /Vendedor: Importadora Glopi/i });
        await expect(sellerLink).toBeVisible();
        await sellerLink.click();

        await expect(page).toHaveURL(/\/sellers\/12$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeVisible();
    });
});
