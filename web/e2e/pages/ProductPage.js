/**
 * Page Object Model de la vista de detalle de producto (`/product/:id`).
 */
export class ProductPage {
    /**
     * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
     */
    constructor(page) {
        this.page = page;
        this.backBtn = page.getByRole('link', { name: /Inicio/i });
        this.providerLink = page.getByRole('link', { name: /Ver en Proveedor/i });
    }

    /**
     * Navega directamente hacia la ficha técnica de un producto por su ID.
     * @param {string|number} productId - Identificador del producto.
     */
    async goto(productId) {
        await this.page.goto(`/product/${productId}`);
    }
}
