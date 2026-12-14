/**
 * Page Object Model de la vista de directorio de vendedores (`/sellers`).
 */
export class SellersPage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.sidebarLink = page.getByRole('link', { name: /Vendedores/i });
        this.searchInput = page.getByRole('searchbox', { name: /Buscar vendedor/i });
        this.searchSubmitBtn = page.getByRole('button', { name: /Buscar/i });
        this.periodSelect = page.getByRole('combobox', { name: /Periodo/i });
        this.startDateInput = page.getByLabel(/Fecha inicio/i);
        this.endDateInput = page.getByLabel(/Fecha fin/i);
        this.applyRangeBtn = page.getByRole('button', { name: /Aplicar rango/i });
        this.countrySelect = page.getByRole('combobox', { name: /País/i });
        this.badgeSelect = page.getByRole('combobox', { name: /Insignia/i });
        this.sortSelect = page.getByRole('combobox', { name: /Ordenar/i });
        this.prevBtn = page.getByRole('button', { name: /Anterior/i });
        this.nextBtn = page.getByRole('button', { name: /Siguiente/i });
    }

    /**
     * Navega directamente a la ruta `/sellers`.
     */
    async goto() {
        await this.page.goto('/sellers');
    }

    /**
     * Ejecuta una búsqueda de vendedores por nombre, tienda o Dropi ID.
     * @param {string} query - Término de búsqueda.
     */
    async searchSeller(query) {
        await this.searchInput.fill(query);
        await this.searchSubmitBtn.click();
    }
}
