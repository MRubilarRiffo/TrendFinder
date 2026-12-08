/**
 * Adaptador de persistencia para mutaciones atómicas por lotes de inventario,
 * productos, variaciones, stock, categorías y eventos de venta.
 */
export class InventoryRepository {
    constructor({ Product, ProductVariation, Stock, Category, ProductSale, sequelize }) {
        this.Product = Product;
        this.ProductVariation = ProductVariation;
        this.Stock = Stock;
        this.Category = Category;
        this.ProductSale = ProductSale;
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

    /**
     * Recupera productos existentes con su stock, variaciones y categorías en una consulta por lote.
     * @param {number[]} productIds Identificadores internos de productos.
     * @returns {Promise<object[]>}
     */
    async findExistingProductsForSync(productIds) {
        if (!Array.isArray(productIds) || productIds.length === 0) return [];
        return this.Product.findAll({
            attributes: ['id', 'dropiId', 'name', 'image', 'sale_price', 'url', 'country'],
            where: { id: productIds },
            include: [
                {
                    model: this.Stock,
                    attributes: ['id', 'ProductId', 'quantity', 'updatedAt']
                },
                {
                    model: this.ProductVariation,
                    attributes: ['id', 'dropiVariationId', 'sku', 'sale_price', 'stock', 'attributes']
                },
                {
                    model: this.Category,
                    attributes: ['id', 'name'],
                    through: { attributes: [] }
                }
            ]
        });
    }

    /**
     * Garantiza la existencia de todas las categorías indicadas usando bulkCreate + ignoreDuplicates
     * y retorna sus registros con id.
     * @param {string[]} categoryNames Nombres normalizados de categorías.
     * @returns {Promise<object[]>}
     */
    async ensureCategoriesByNames(categoryNames) {
        if (!Array.isArray(categoryNames) || categoryNames.length === 0) return [];
        const uniqueNames = Array.from(new Set(categoryNames.filter(Boolean)));
        if (uniqueNames.length === 0) return [];

        await this.Category.bulkCreate(
            uniqueNames.map((name) => ({ name })),
            { ignoreDuplicates: true }
        );

        return this.Category.findAll({
            attributes: ['id', 'name'],
            where: { name: uniqueNames }
        });
    }

    /**
     * Aplica en una única transacción por lotes todas las actualizaciones de productos existentes:
     * metadatos de producto, stock, reemplazo de variaciones, reemplazo de categorías y ventas generadas.
     *
     * @param {object} batchPayload Lotes de mutaciones calculados por syncInventoryBatch.
     * @returns {Promise<void>}
     */
    async applyExistingProductUpdates({
        productUpdates = [],
        stockUpdates = [],
        variationReplacements = [],
        categoryReplacements = [],
        salesToCreate = []
    } = {}) {
        return this.sequelize.transaction(async (transaction) => {
            if (productUpdates.length > 0) {
                await this.Product.bulkCreate(productUpdates, {
                    updateOnDuplicate: ['name', 'image', 'sale_price', 'url', 'updatedAt'],
                    transaction
                });
            }

            if (stockUpdates.length > 0) {
                await this.Stock.bulkCreate(stockUpdates, {
                    updateOnDuplicate: ['quantity', 'updatedAt'],
                    transaction
                });
            }

            if (variationReplacements.length > 0) {
                const productIds = variationReplacements.map((entry) => entry.productId);
                await this.ProductVariation.destroy({
                    where: { ProductId: productIds },
                    transaction
                });

                const variationRows = [];
                for (const { productId, variations } of variationReplacements) {
                    for (const variation of variations) {
                        variationRows.push({
                            ProductId: productId,
                            dropiVariationId: variation.dropiVariationId ?? null,
                            sku: variation.sku ?? null,
                            sale_price: variation.sale_price ?? 0,
                            stock: variation.stock ?? 0,
                            attributes: Array.isArray(variation.attributes) ? variation.attributes : []
                        });
                    }
                }

                if (variationRows.length > 0) {
                    await this.ProductVariation.bulkCreate(variationRows, { transaction });
                }
            }

            if (categoryReplacements.length > 0) {
                const queryInterface = this.sequelize.getQueryInterface();
                const productIds = categoryReplacements.map((entry) => entry.productId);
                await queryInterface.bulkDelete(
                    'ProductCategory',
                    { ProductId: productIds },
                    { transaction }
                );

                const now = new Date();
                const pivotRows = [];
                for (const { productId, categoryIds } of categoryReplacements) {
                    for (const categoryId of categoryIds) {
                        pivotRows.push({
                            ProductId: productId,
                            CategoryId: categoryId,
                            createdAt: now,
                            updatedAt: now
                        });
                    }
                }

                if (pivotRows.length > 0) {
                    await queryInterface.bulkInsert('ProductCategory', pivotRows, { transaction });
                }
            }

            if (salesToCreate.length > 0) {
                await this.ProductSale.bulkCreate(salesToCreate, { transaction });
            }
        });
    }

    /**
     * Crea productos nuevos junto con su stock, variaciones y categorías en una única transacción por lotes.
     * @param {object[]} preparedProducts Lista de productos normalizados con variaciones y categorías.
     * @returns {Promise<object[]>} Productos persistidos con su id generado.
     */
    async createProductsWithDetails(preparedProducts) {
        if (!Array.isArray(preparedProducts) || preparedProducts.length === 0) return [];

        return this.sequelize.transaction(async (transaction) => {
            const productPayload = preparedProducts.map((item) => ({
                dropiId: item.dropiId,
                name: item.name,
                image: item.image,
                sale_price: item.sale_price,
                url: item.url,
                country: item.country
            }));

            const createdProducts = await this.Product.bulkCreate(productPayload, {
                transaction,
                returning: true
            });

            const preparedByKey = new Map(
                preparedProducts.map((item) => [`${item.dropiId}:${item.country}`, item])
            );

            const stockEntries = [];
            const variationEntries = [];
            const categoryPivotEntries = [];
            const now = new Date();

            for (let i = 0; i < createdProducts.length; i++) {
                const product = createdProducts[i];
                const source =
                    preparedByKey.get(`${product.dropiId}:${product.country}`) ?? preparedProducts[i];

                stockEntries.push({
                    ProductId: product.id,
                    quantity: source.stock
                });

                for (const variation of source.variations || []) {
                    variationEntries.push({
                        ProductId: product.id,
                        dropiVariationId: variation.dropiVariationId ?? null,
                        sku: variation.sku ?? null,
                        sale_price: variation.sale_price ?? 0,
                        stock: variation.stock ?? 0,
                        attributes: Array.isArray(variation.attributes) ? variation.attributes : []
                    });
                }

                for (const categoryId of source.matchedCategoryIds || []) {
                    categoryPivotEntries.push({
                        ProductId: product.id,
                        CategoryId: categoryId,
                        createdAt: now,
                        updatedAt: now
                    });
                }
            }

            if (stockEntries.length > 0) {
                await this.Stock.bulkCreate(stockEntries, { transaction });
            }

            if (variationEntries.length > 0) {
                await this.ProductVariation.bulkCreate(variationEntries, { transaction });
            }

            if (categoryPivotEntries.length > 0) {
                const queryInterface = this.sequelize.getQueryInterface();
                await queryInterface.bulkInsert('ProductCategory', categoryPivotEntries, { transaction });
            }

            return createdProducts;
        });
    }
}
