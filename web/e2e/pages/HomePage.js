/**
 * Page Object Model de la vista principal (`/`).
 */
export class HomePage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.searchInput = page.getByRole('searchbox', { name: /Término de búsqueda/i });
        this.searchSubmitBtn = page.getByRole('button', { name: /Buscar/i });
        this.countrySelect = page.getByRole('combobox', { name: /País/i });
        this.closeSearchResultsBtn = page.getByRole('button', { name: /Cerrar Resultados/i });
        this.recalculatePricesBtn = page.getByRole('button', { name: /Recalcular Precios/i });
        this.deliveryRateInput = page.getByLabel(/Efectividad Entrega/i);
        this.periodSelect = page.getByRole('combobox', { name: /Periodo de tendencia/i });
        this.startDateInput = page.getByLabel(/Fecha inicio/i);
        this.endDateInput = page.getByLabel(/Fecha fin/i);
        this.applyRangeBtn = page.getByRole('button', { name: /Aplicar rango/i });
    }

    /**
     * Navega hacia la ruta raíz de la aplicación.
     */
    async goto() {
        await this.page.goto('/');
    }

    /**
     * Ejecuta una búsqueda de productos por nombre o Dropi ID.
     * @param {string} query - Término de búsqueda a ingresar.
     */
    async searchProduct(query) {
        await this.searchInput.fill(query);
        await this.searchSubmitBtn.click();
    }

    /**
     * Selecciona un país en el filtro del buscador.
     * @param {string} countryName - Nombre del país a seleccionar.
     */
    async filterByCountry(countryName) {
        await this.countrySelect.selectOption(countryName);
    }
}
