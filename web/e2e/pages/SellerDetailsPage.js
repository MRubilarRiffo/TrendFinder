/**
 * Page Object Model de la vista de detalle de vendedor (`/sellers/:id`).
 */
export class SellerDetailsPage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.backBtn = page.getByRole('link', { name: /Volver a Vendedores/i });
        this.periodSelect = page.getByRole('combobox', { name: /Periodo de métricas del vendedor/i });
        this.sortSelect = page.getByRole('combobox', { name: /Ordenar productos/i });
        this.prevProductsBtn = page.getByRole('button', { name: /Página anterior de productos/i });
        this.nextProductsBtn = page.getByRole('button', { name: /Página siguiente de productos/i });
    }

    /**
     * Navega directamente al detalle de un vendedor por su ID.
     * @param {string|number} sellerId - Identificador interno del vendedor.
     */
    async goto(sellerId) {
        await this.page.goto(`/sellers/${sellerId}`);
    }
}
