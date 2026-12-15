import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(__dirname, '../../src');

const collectJsFiles = (dir) => {
    const entries = readdirSync(dir);
    const files = [];
    for (const entry of entries) {
        const fullPath = join(dir, entry);
        if (statSync(fullPath).isDirectory()) {
            files.push(...collectJsFiles(fullPath));
        } else if (entry.endsWith('.js')) {
            files.push(fullPath);
        }
    }
    return files;
};

describe('Subpath Exports & Hygiene', () => {
    it('imports all domain/* and infra/* modules cleanly via package subpath exports', async () => {
        const domainErrorMod = await import('@trendfinder/core/domain/errors/DomainError.js');
        const validationErrorMod = await import('@trendfinder/core/domain/errors/ValidationError.js');
        const notFoundErrorMod = await import('@trendfinder/core/domain/errors/NotFoundError.js');
        const salesCalcMod = await import('@trendfinder/core/domain/math/salesCalculations.js');
        const financialCalcMod = await import('@trendfinder/core/domain/math/financialCalculations.js');
        const formatPriceMod = await import('@trendfinder/core/domain/math/formatPrice.js');
        const getSalesPerfMod = await import('@trendfinder/core/domain/useCases/getSalesPerformance.js');
        const getProductPerfMod = await import('@trendfinder/core/domain/useCases/getProductPerformance.js');
        const getLatestMod = await import('@trendfinder/core/domain/useCases/getLatestProducts.js');
        const searchProductsMod = await import('@trendfinder/core/domain/useCases/searchProducts.js');
        const getSellersMod = await import('@trendfinder/core/domain/useCases/getSellers.js');
        const getSellerDetailsMod = await import('@trendfinder/core/domain/useCases/getSellerDetails.js');
        const getFinancialDefaultsMod =
            await import('@trendfinder/core/domain/useCases/getFinancialDefaults.js');
        const syncInventoryMod = await import('@trendfinder/core/domain/useCases/syncInventoryBatch.js');
        const utcDateMod = await import('@trendfinder/core/domain/useCases/shared/utcDate.js');
        const dateWindowMod = await import('@trendfinder/core/domain/useCases/shared/dateWindow.js');
        const validatorsMod = await import('@trendfinder/core/domain/useCases/shared/validators.js');
        const dropiNormMod = await import('@trendfinder/core/domain/useCases/shared/dropiNormalization.js');
        const productMapperMod = await import('@trendfinder/core/domain/useCases/shared/productMapper.js');

        expect(typeof domainErrorMod.DomainError).toBe('function');
        expect(typeof validationErrorMod.ValidationError).toBe('function');
        expect(typeof notFoundErrorMod.NotFoundError).toBe('function');
        expect(typeof salesCalcMod.calculateDropScore).toBe('function');
        expect(typeof salesCalcMod.calculatePerformanceRate).toBe('function');
        expect(Array.isArray(financialCalcMod.FINANCIAL_PARAM_KEYS)).toBe(true);
        expect(typeof financialCalcMod.calculateSuggestedPrices).toBe('function');
        expect(typeof formatPriceMod.formatPrice).toBe('function');
        expect(typeof getSalesPerfMod.getSalesPerformance).toBe('function');
        expect(typeof getSalesPerfMod.SALES_SORT_CONFIG).toBe('object');
        expect(Object.keys(getSalesPerfMod.SALES_SORT_OPTIONS)).toHaveLength(8);
        expect(getSalesPerfMod.VALID_SALES_PERIODS).toEqual([1, 7, 15, 30]);
        expect(typeof getProductPerfMod.getProductPerformance).toBe('function');
        expect(typeof getLatestMod.getLatestProducts).toBe('function');
        expect(typeof searchProductsMod.searchProducts).toBe('function');
        expect(typeof getSellersMod.getSellers).toBe('function');
        expect(typeof getSellerDetailsMod.getSellerDetails).toBe('function');
        expect(typeof getFinancialDefaultsMod.getFinancialDefaults).toBe('function');
        expect(typeof syncInventoryMod.syncInventoryBatch).toBe('function');
        expect(typeof utcDateMod.toUtcStartOfDay).toBe('function');
        expect(typeof dateWindowMod.resolveSalesWindow).toBe('function');
        expect(dateWindowMod.VALID_SALES_PERIODS).toEqual([1, 7, 15, 30]);
        expect(validatorsMod.MAX_PG_INT).toBe(2147483647);
        expect(typeof validatorsMod.validatePositiveInteger).toBe('function');
        expect(typeof validatorsMod.clampLimit).toBe('function');
        expect(typeof dropiNormMod.extractDropiProductData).toBe('function');
        expect(typeof dropiNormMod.extractDropiSeller).toBe('function');
        expect(typeof dropiNormMod.extractDropiVariations).toBe('function');
        expect(typeof dropiNormMod.extractDropiCategories).toBe('function');
        expect(typeof productMapperMod.mapLatestProduct).toBe('function');
        expect(typeof productMapperMod.mapSearchProduct).toBe('function');
        expect(typeof productMapperMod.mapProductVariation).toBe('function');
        expect(typeof productMapperMod.buildSalesPerformanceRow).toBe('function');

        const dbConfigMod = await import('@trendfinder/core/infra/config/dbConfig.js');
        const databaseMod = await import('@trendfinder/core/infra/database.js');
        const categoryModelMod = await import('@trendfinder/core/infra/models/Category.js');
        const productModelMod = await import('@trendfinder/core/infra/models/Product.js');
        const sellerModelMod = await import('@trendfinder/core/infra/models/Seller.js');
        const productVarModelMod = await import('@trendfinder/core/infra/models/ProductVariation.js');
        const productSaleModelMod = await import('@trendfinder/core/infra/models/ProductSale.js');
        const stockModelMod = await import('@trendfinder/core/infra/models/Stock.js');
        const workerRunModelMod = await import('@trendfinder/core/infra/models/WorkerRun.js');
        const salesRepoMod = await import('@trendfinder/core/infra/repositories/SalesRepository.js');
        const productPerfRepoMod =
            await import('@trendfinder/core/infra/repositories/ProductPerformanceRepository.js');
        const productCatRepoMod =
            await import('@trendfinder/core/infra/repositories/ProductCatalogueRepository.js');
        const productSearchRepoMod =
            await import('@trendfinder/core/infra/repositories/ProductSearchRepository.js');
        const sellerRepoMod = await import('@trendfinder/core/infra/repositories/SellerRepository.js');
        const inventoryRepoMod = await import('@trendfinder/core/infra/repositories/InventoryRepository.js');
        const workerRunRepoMod = await import('@trendfinder/core/infra/repositories/WorkerRunRepository.js');
        const sqlProjectionsMod = await import('@trendfinder/core/infra/repositories/sqlProjections.js');
        const sqlSearchMod = await import('@trendfinder/core/infra/repositories/sqlSearch.js');
        const createReposMod = await import('@trendfinder/core/infra/repositories/createRepositories.js');
        const seedDbMod = await import('@trendfinder/core/infra/seeders/seedDatabase.js');
        const runSeedMod = await import('@trendfinder/core/infra/seeders/runSeed.js');

        expect(typeof dbConfigMod.loadDbConfig).toBe('function');
        expect(typeof databaseMod.createDatabase).toBe('function');
        expect(typeof categoryModelMod.defineCategory).toBe('function');
        expect(typeof productModelMod.defineProduct).toBe('function');
        expect(typeof sellerModelMod.defineSeller).toBe('function');
        expect(typeof productVarModelMod.defineProductVariation).toBe('function');
        expect(typeof productSaleModelMod.defineProductSale).toBe('function');
        expect(typeof stockModelMod.defineStock).toBe('function');
        expect(typeof workerRunModelMod.defineWorkerRun).toBe('function');
        expect(typeof salesRepoMod.SalesRepository).toBe('function');
        expect(typeof productPerfRepoMod.ProductPerformanceRepository).toBe('function');
        expect(typeof productCatRepoMod.ProductCatalogueRepository).toBe('function');
        expect(typeof productSearchRepoMod.ProductSearchRepository).toBe('function');
        expect(typeof sellerRepoMod.SellerRepository).toBe('function');
        expect(typeof inventoryRepoMod.InventoryRepository).toBe('function');
        expect(typeof workerRunRepoMod.WorkerRunRepository).toBe('function');
        expect(typeof sqlProjectionsMod.primaryImageAttribute).toBe('function');
        expect(typeof sqlSearchMod.extractSearchTokens).toBe('function');
        expect(typeof sqlSearchMod.buildKeysetClause).toBe('function');
        expect(typeof createReposMod.createRepositories).toBe('function');
        expect(typeof seedDbMod.seedDatabase).toBe('function');
        expect(typeof runSeedMod.runSeedCli).toBe('function');
    });

    it('contains zero index.js barrel files anywhere under packages/core/src/', () => {
        const files = collectJsFiles(srcRoot);
        const indexFiles = files.filter((file) => basename(file) === 'index.js');
        expect(indexFiles).toEqual([]);
    });

    it('contains zero residual SalesSnapshot, suggested_price, CATEGORY_KEYWORDS, dotenv, sqlite, lockManager, or bot_state references in src/', () => {
        const files = collectJsFiles(srcRoot);
        const forbidden = [
            /SalesSnapshot/i,
            /buildSalesSnapshots/,
            /suggested_price/,
            /CATEGORY_KEYWORDS/,
            /compareCategories/,
            /dotenv/i,
            /sqlite/i,
            /getDialect/,
            /mysql/i,
            /lockManager/i,
            /bot_state/i,
            /botState/i,
            /\.lock\b/i,
            /readdirSync/,
            /transactionHelper/,
            /getSellerProducts/,
            /findSellerProducts/,
            /mapSellerProduct/
        ];
        for (const file of files) {
            const content = readFileSync(file, 'utf8');
            for (const pattern of forbidden) {
                expect(content, `Forbidden pattern ${pattern} in ${file}`).not.toMatch(pattern);
            }
        }
    });
});
