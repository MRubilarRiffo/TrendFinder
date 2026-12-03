/**
 * Adaptador de persistencia para mutaciones atómicas de inventario, productos, stock y categorías.
 */
export class InventoryRepository {
    constructor({ Product, Stock, Category, sequelize }) {
        this.Product = Product;
        this.Stock = Stock;
        this.Category = Category;
        this.sequelize = sequelize;
    }

    /**
     * Busca productos existentes por sus identificadores de Dropi y país opcional.
     * @param {number[]} dropiIds Identificadores externos de Dropi.
     * @param {string} [country] País para filtrar los productos.
     * @returns {Promise<object[]>}
     */
    async findProductsByDropiIds(dropiIds, country) {
        if (!Array.isArray(dropiIds) || dropiIds.length === 0) return [];
        const where = { dropiId: dropiIds };
        if (country) where.country = country;
        return this.Product.findAll({
            attributes: ['id', 'dropiId'],
            where
        });
    }

    async findStocksByProductIds(productIds) {
        if (!Array.isArray(productIds) || productIds.length === 0) return [];
        return this.Stock.findAll({
            attributes: ['id', 'ProductId', 'quantity', 'updatedAt'],
            where: { ProductId: productIds }
        });
    }

    /**
     * Actualiza la cantidad de stock de un registro o instancia Sequelize.
     * @param {object|number} stockItem Instancia Stock, objeto con id o identificador numérico.
     * @param {number} quantity Nueva cantidad de inventario.
     * @param {object|null} [transaction=null] Transacción Sequelize activa.
     * @returns {Promise<object|number[]>}
     */
    async updateStockQuantity(stockItem, quantity, transaction = null) {
        const options = transaction ? { transaction } : {};
        if (typeof stockItem?.update === 'function') {
            return stockItem.update({ quantity }, options);
        }
        const stockId = stockItem?.id ?? stockItem;
        return this.Stock.update({ quantity }, { where: { id: stockId }, ...options });
    }

    async findAllCategories() {
        return this.Category.findAll();
    }

    /**
     * Crea productos nuevos junto con su stock inicial y asociaciones de categoría en una sola transacción.
     * @param {object[]} preparedProducts Lista de productos normalizados con stock y categorías coincidentes.
     * @returns {Promise<object[]>} Productos persistidos con su id generado.
     */
    async createProductsWithStockAndCategories(preparedProducts) {
        if (!Array.isArray(preparedProducts) || preparedProducts.length === 0) return [];

        return this.sequelize.transaction(async (transaction) => {
            const productPayload = preparedProducts.map((item) => ({
                dropiId: item.dropiId,
                name: item.name,
                image: item.image,
                sale_price: item.sale_price,
                suggested_price: item.suggested_price,
                url: item.url,
                country: item.country
            }));

            const createdProducts = await this.Product.bulkCreate(productPayload, {
                transaction,
                returning: true
            });

            const preparedByDropiId = new Map(
                preparedProducts.map((item) => [item.dropiId, item])
            );

            const stockEntries = [];
            const associationPromises = [];

            for (let i = 0; i < createdProducts.length; i++) {
                const product = createdProducts[i];
                const source = preparedByDropiId.get(product.dropiId) ?? preparedProducts[i];

                stockEntries.push({
                    ProductId: product.id,
                    quantity: source.stock
                });

                if (
                    Array.isArray(source.matchedCategoryIds) &&
                    source.matchedCategoryIds.length > 0 &&
                    typeof product.addCategories === 'function'
                ) {
                    associationPromises.push(
                        product.addCategories(source.matchedCategoryIds, { transaction })
                    );
                }
            }

            if (stockEntries.length > 0) {
                await this.Stock.bulkCreate(stockEntries, { transaction });
            }
            if (associationPromises.length > 0) {
                await Promise.all(associationPromises);
            }

            return createdProducts;
        });
    }
}
