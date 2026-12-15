import { test, expect } from '@playwright/test';
import { ProductsPage } from '../pages/ProductsPage.js';
import { setupMockApi } from '../fixtures/mockApi.js';

test.describe('E2E: Flujo de Búsqueda y Filtros de Catálogo', () => {
    test.beforeEach(async ({ page }) => {
        await setupMockApi(page);
    });

    test('el usuario busca un término, filtra por país y cierra los resultados en /products', async ({
        page
    }) => {
        const productsPage = new ProductsPage(page);
        await productsPage.goto();

        // 1. Realizar búsqueda
        await productsPage.searchProduct('auriculares');

        // 2. Verificar que se despliegan los resultados
        await expect(page.getByText('Resultados para “auriculares”')).toBeVisible();
        await expect(page.getByText('Producto E2E auriculares')).toBeVisible();

        // 3. Filtrar por Chile dentro del buscador
        await productsPage.filterSearchByCountry('Chile');
        const resultCard = page.getByRole('link', { name: /Producto E2E auriculares/i });
        await expect(resultCard.getByText('Chile', { exact: true })).toBeVisible();

        // 4. Cerrar el panel de resultados
        await productsPage.closeSearchResultsBtn.click();
        await expect(page.getByText('Resultados para “auriculares”')).not.toBeVisible();
    });
});
