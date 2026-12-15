import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage.js';
import { ProductsPage } from '../pages/ProductsPage.js';
import { ProductPage } from '../pages/ProductPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Exploración de Catálogo y Navegación a Detalle', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('el usuario navega desde el Dashboard a Productos y abre la ficha técnica regresando a Productos', async ({
        page
    }) => {
        const homePage = new HomePage(page);
        const productsPage = new ProductsPage(page);
        const productPage = new ProductPage(page);

        // 1. Cargar el Dashboard Home y verificar CTAs + Últimos Productos
        await homePage.goto();
        await expect(page.getByRole('heading', { level: 1, name: 'TrendFinder Dashboard' })).toBeVisible();
        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();

        // 2. Entrar a /products desde el CTA principal
        await homePage.exploreProductsCta.click();
        await expect(page).toHaveURL(/\/products$/);

        // 3. Verificar que se renderiza el producto en tendencia en DataTable con stock y GANADOR
        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();
        await expect(page.getByText('120 uds.')).toBeVisible();
        await expect(page.getByText('🔥 GANADOR')).toBeVisible();

        // 4. Hacer clic en "Ver Detalles"
        const detailsBtn = page.getByRole('link', { name: 'Ver Detalles' }).first();
        await detailsBtn.click();

        // 5. Validar redirección a la ruta /product/e2e-prod-1
        await expect(page).toHaveURL(/\/product\/e2e-prod-1/);

        // 6. Verificar métricas clave y tabla de variaciones en la ficha técnica
        await expect(page.getByRole('heading', { level: 1, name: 'Depiladora Láser E2E' })).toBeVisible();
        await expect(page.getByText('$ 89.900').first()).toBeVisible();
        await expect(
            page.getByRole('heading', { level: 2, name: /Variaciones del Producto/i })
        ).toBeVisible();
        await expect(page.getByText('IPL-E2E-BLK')).toBeVisible();
        await expect(page.getByText('Color: Negro')).toBeVisible();
        await expect(productPage.providerLink).toHaveAttribute('href', 'https://dropi.co/products/e2e-1');

        // 7. Volver a /products respetando location.state.from
        await productPage.backBtn.click();
        await expect(page).toHaveURL(/\/products$/);
        await expect(productsPage.periodSelect).toBeVisible();
    });

    test('permite seleccionar 15 días, validar y aplicar rango personalizado y reiniciar al volver a preset en /products', async ({
        page
    }) => {
        const productsPage = new ProductsPage(page);
        await productsPage.goto();

        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();

        // 1. Seleccionar 15 días
        const req15DaysPromise = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('days=15')
        );
        await productsPage.periodSelect.selectOption('15');
        await req15DaysPromise;

        // 2. Cambiar a rango personalizado y validar fechas inválidas (startDate > endDate)
        await productsPage.periodSelect.selectOption('custom');
        await expect(productsPage.startDateInput).toBeVisible();
        await expect(productsPage.endDateInput).toBeVisible();

        await productsPage.startDateInput.fill('2026-03-20');
        await productsPage.endDateInput.fill('2026-03-10');
        await productsPage.applyRangeBtn.click();
        await expect(page.getByRole('alert')).toContainText(
            /La fecha de inicio debe ser menor o igual a la fecha de fin/i
        );

        // 3. Aplicar rango personalizado válido
        const customRangeReqPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/sales') &&
                req.url().includes('startDate=2026-03-20') &&
                req.url().includes('endDate=2026-03-25') &&
                !req.url().includes('days=')
        );
        await productsPage.endDateInput.fill('2026-03-25');
        await productsPage.applyRangeBtn.click();
        await customRangeReqPromise;

        // 4. Volver a 7 días y confirmar ocultamiento del rango personalizado
        const resetReqPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/sales') &&
                req.url().includes('days=7') &&
                !req.url().includes('startDate=')
        );
        await productsPage.periodSelect.selectOption('7');
        await resetReqPromise;
        await expect(productsPage.startDateInput).not.toBeVisible();
    });
});
