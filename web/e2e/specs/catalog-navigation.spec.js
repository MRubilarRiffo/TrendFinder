import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage.js';
import { ProductPage } from '../pages/ProductPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Exploración de Catálogo y Navegación a Detalle', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('el usuario navega desde el catálogo a la ficha técnica del producto', async ({ page }) => {
        const homePage = new HomePage(page);
        const productPage = new ProductPage(page);

        // 1. Cargar la Home
        await homePage.goto();

        // 2. Verificar que se renderiza el producto en tendencia en DataTable
        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();
        await expect(page.getByText('🔥 GANADOR')).toBeVisible();

        // 3. Hacer clic en "Ver Detalles"
        const detailsBtn = page.getByRole('link', { name: 'Ver Detalles' });
        await detailsBtn.click();

        // 4. Validar redirección a la ruta /product/e2e-prod-1
        await expect(page).toHaveURL(/\/product\/e2e-prod-1/);

        // 5. Verificar métricas clave y tabla de variaciones en la ficha técnica
        await expect(page.getByRole('heading', { level: 1, name: 'Depiladora Láser E2E' })).toBeVisible();
        await expect(page.getByText('$ 89.900').first()).toBeVisible();
        await expect(
            page.getByRole('heading', { level: 2, name: /Variaciones del Producto/i })
        ).toBeVisible();
        await expect(page.getByText('IPL-E2E-BLK')).toBeVisible();
        await expect(page.getByText('Color: Negro')).toBeVisible();
        await expect(productPage.providerLink).toHaveAttribute('href', 'https://dropi.co/products/e2e-1');

        // 6. Volver a la Home
        await productPage.backBtn.click();
        await expect(page).toHaveURL('/');
    });

    test('permite seleccionar 15 días, validar y aplicar rango personalizado y reiniciar al volver a preset', async ({
        page
    }) => {
        const homePage = new HomePage(page);
        await homePage.goto();

        await expect(page.getByText('Depiladora Láser E2E').first()).toBeVisible();

        // 1. Seleccionar 15 días
        const req15DaysPromise = page.waitForRequest(
            (req) => req.url().includes('/api/sales') && req.url().includes('days=15')
        );
        await homePage.periodSelect.selectOption('15');
        await req15DaysPromise;

        // 2. Cambiar a rango personalizado y validar fechas inválidas (startDate > endDate)
        await homePage.periodSelect.selectOption('custom');
        await expect(homePage.startDateInput).toBeVisible();
        await expect(homePage.endDateInput).toBeVisible();

        await homePage.startDateInput.fill('2026-03-20');
        await homePage.endDateInput.fill('2026-03-10');
        await homePage.applyRangeBtn.click();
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
        await homePage.endDateInput.fill('2026-03-25');
        await homePage.applyRangeBtn.click();
        await customRangeReqPromise;

        // 4. Volver a 7 días y confirmar ocultamiento del rango personalizado
        const resetReqPromise = page.waitForRequest(
            (req) =>
                req.url().includes('/api/sales') &&
                req.url().includes('days=7') &&
                !req.url().includes('startDate=')
        );
        await homePage.periodSelect.selectOption('7');
        await resetReqPromise;
        await expect(homePage.startDateInput).not.toBeVisible();
    });
});
