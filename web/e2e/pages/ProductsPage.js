/**
 * Page Object Model de la vista unificada de Productos y Tendencias (`/products`).
 */
export class ProductsPage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.sidebarLink = page.getByRole('link', { name: /^Productos$/i });
        this.searchInput = page.getByRole('searchbox', { name: /Término de búsqueda/i });
        this.searchSubmitBtn = page.getByRole('button', { name: /Buscar/i });
        this.searchCountrySelect = page.getByRole('combobox', { name: /^País$/i });
        this.closeSearchResultsBtn = page.getByRole('button', { name: /Cerrar Resultados/i });
        this.openSimulatorBtn = page.getByRole('button', { name: /Configurar/i });
        this.recalculatePricesBtn = page.getByRole('button', { name: /Recalcular Precios/i });
        this.deliveryRateInput = page.getByLabel(/Efectividad Entrega/i);
        this.periodSelect = page.getByRole('combobox', { name: /Periodo de tendencia/i });
        this.tableCountrySelect = page.getByRole('combobox', { name: /Filtrar por país/i });
        this.sortSelect = page.getByRole('combobox', { name: /Ordenar por criterio/i });
        this.startDateInput = page.getByLabel(/Fecha inicio/i);
        this.endDateInput = page.getByLabel(/Fecha fin/i);
        this.applyRangeBtn = page.getByRole('button', { name: /Aplicar rango/i });
        this.clearSellerFilterBtn = page.getByRole('button', { name: /Quitar filtro/i });
    }

    /**
     * Navega a la ruta `/products` con query string opcional.
     * @param {string} [queryString=''] - Cadena de consulta opcional (ej. `?sellerId=12`).
     */
    async goto(queryString = '') {
        await this.page.goto(`/products${queryString}`);
    }

    /**
     * Expande el simulador financiero si está colapsado.
     */
    async openFinancialSimulator() {
        if (await this.openSimulatorBtn.isVisible()) {
            await this.openSimulatorBtn.click();
        }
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
    async filterSearchByCountry(countryName) {
        await this.searchCountrySelect.selectOption(countryName);
    }
}
