/**
 * Page Object Model del Dashboard principal (`/`).
 */
export class HomePage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.exploreProductsCta = page.getByRole('link', { name: /Explorar Productos/i });
        this.viewSellersCta = page.getByRole('link', { name: /Ver Vendedores/i });
    }

    /**
     * Navega hacia la ruta raíz de la aplicación.
     */
    async goto() {
        await this.page.goto('/');
    }
}
