const SUPPORTED_COUNTRIES = ['Colombia', 'Chile', 'México', 'Panamá', 'Ecuador', 'Perú', 'España'];

const FINANCIAL_PARAMETER_DEFINITIONS = [
    {
        name: 'shippingCostPrepaid',
        description: 'Costo de envío estimado en modelo Prepago (moneda local).',
        schema: { type: 'number', minimum: 0, default: 5000 }
    },
    {
        name: 'cpaPrepaid',
        description: 'Costo por adquisición publicitaria (CPA) en modelo Prepago.',
        schema: { type: 'number', minimum: 0, default: 8000 }
    },
    {
        name: 'desiredProfitPrepaid',
        description: 'Utilidad neta deseada por venta en modelo Prepago.',
        schema: { type: 'number', minimum: 0, default: 8000 }
    },
    {
        name: 'commissionPctPrepaid',
        description: 'Comisión de pasarela/plataforma en modelo Prepago (decimal entre 0 y < 1).',
        schema: { type: 'number', minimum: 0, exclusiveMaximum: 1, default: 0.06 }
    },
    {
        name: 'shippingCostCod',
        description: 'Costo de envío en modelo Pago Contra Entrega (COD).',
        schema: { type: 'number', minimum: 0, default: 8000 }
    },
    {
        name: 'cpaCod',
        description: 'Costo por adquisición publicitaria (CPA) en modelo COD.',
        schema: { type: 'number', minimum: 0, default: 4000 }
    },
    {
        name: 'desiredProfitCod',
        description: 'Utilidad neta ponderada deseada por venta en modelo COD.',
        schema: { type: 'number', minimum: 0, default: 8000 }
    },
    {
        name: 'deliveryRatePctCod',
        description: 'Tasa efectiva de entrega en modelo COD (decimal > 0 y <= 1).',
        schema: { type: 'number', exclusiveMinimum: 0, maximum: 1, default: 0.7 }
    },
    {
        name: 'failedShippingCostCod',
        description: 'Costo de flete por devolución ante entrega fallida en modelo COD.',
        schema: { type: 'number', minimum: 0, default: 8000 }
    }
];

const FINANCIAL_PARAMETER_COMPONENTS = Object.fromEntries(
    FINANCIAL_PARAMETER_DEFINITIONS.map((param) => [
        param.name,
        {
            name: param.name,
            in: 'query',
            required: false,
            description: param.description,
            schema: param.schema
        }
    ])
);

const FINANCIAL_PARAMETER_REFS = FINANCIAL_PARAMETER_DEFINITIONS.map((param) => ({
    $ref: `#/components/parameters/${param.name}`
}));

const SHARED_ERROR_RESPONSES = {
    400: {
        description: 'Parámetros de consulta inválidos (ValidationError).',
        content: {
            'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' }
            }
        }
    },
    429: {
        description: 'Límite de peticiones excedido.',
        content: {
            'application/json': {
                schema: { $ref: '#/components/schemas/RateLimitResponse' }
            }
        }
    },
    500: {
        description: 'Error interno del servidor (sanitizado en producción).',
        content: {
            'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' }
            }
        }
    }
};

/**
 * Especificación OpenAPI 3.1.0 de la API REST de TrendFinder.
 */
export const openApiSpec = {
    openapi: '3.1.0',
    info: {
        title: 'TrendFinder API',
        version: '4.0.0',
        description:
            'API REST de inteligencia comercial para productos ganadores, directorio de vendedores, analítica de ventas y simulación financiera COD/Prepago sobre el catálogo Dropi.'
    },
    servers: [{ url: '/', description: 'Servidor actual' }],
    tags: [
        { name: 'Config', description: 'Configuración canónica del simulador financiero' },
        { name: 'Products', description: 'Catálogo reciente, búsqueda por cursor y analítica por producto' },
        {
            name: 'Sales',
            description:
                'Ranking de desempeño de ventas sobre ProductSales por periodo estándar o rango personalizado'
        },
        {
            name: 'Sellers',
            description: 'Directorio de vendedores Dropi, métricas dinámicas y catálogo mínimo por vendedor'
        }
    ],
    paths: {
        '/api/config/financial-defaults': {
            get: {
                tags: ['Config'],
                summary: 'Obtiene los valores financieros por defecto',
                description:
                    'Devuelve los 9 parámetros canónicos por defecto usados para calcular precios sugeridos Prepago y COD.',
                responses: {
                    200: {
                        description: 'Parámetros financieros por defecto.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/FinancialDefaultsResponse' }
                            }
                        }
                    },
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/products/latest': {
            get: {
                tags: ['Products'],
                summary: 'Lista los productos más recientes del catálogo',
                parameters: [
                    { $ref: '#/components/parameters/country' },
                    { $ref: '#/components/parameters/limit' }
                ],
                responses: {
                    200: {
                        description: 'Listado mínimo de productos recientes.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/LatestProductsResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/products/search': {
            get: {
                tags: ['Products'],
                summary: 'Busca productos por nombre o dropiId con simulación financiera',
                parameters: [
                    {
                        name: 'q',
                        in: 'query',
                        required: true,
                        description: 'Término de búsqueda (2-100 caracteres, mínimo 2 no comodines).',
                        schema: { type: 'string', minLength: 2, maxLength: 100 }
                    },
                    { $ref: '#/components/parameters/country' },
                    { $ref: '#/components/parameters/limit' },
                    { $ref: '#/components/parameters/cursor' },
                    {
                        name: 'sortBy',
                        in: 'query',
                        required: false,
                        description: 'Criterio de ordenamiento.',
                        schema: {
                            type: 'string',
                            enum: ['recent', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'name_desc'],
                            default: 'recent'
                        }
                    },
                    ...FINANCIAL_PARAMETER_REFS
                ],
                responses: {
                    200: {
                        description: 'Resultados paginados por cursor con precios COD y Prepago.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/SearchProductsResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/products/stats/{id}': {
            get: {
                tags: ['Products'],
                summary: 'Obtiene métricas detalladas e historial diario de un producto',
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        description: 'Identificador interno positivo del producto.',
                        schema: { type: 'integer', minimum: 1 }
                    },
                    { $ref: '#/components/parameters/startDate' },
                    { $ref: '#/components/parameters/endDate' },
                    { $ref: '#/components/parameters/country' },
                    ...FINANCIAL_PARAMETER_REFS
                ],
                responses: {
                    200: {
                        description: 'Analítica completa del producto e historial diario real de ventas.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/ProductStatsResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    404: {
                        description: 'Producto no encontrado o sin coincidencia de país.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/ErrorResponse' }
                            }
                        }
                    },
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/sales': {
            get: {
                tags: ['Sales'],
                summary: 'Obtiene el ranking de desempeño de ventas',
                description:
                    'Lee siempre desde ProductSales (única fuente de verdad) para ventanas estándar (days: 1, 7, 15, 30) o rango personalizado (startDate + endDate).',
                parameters: [
                    { $ref: '#/components/parameters/days' },
                    { $ref: '#/components/parameters/startDate' },
                    { $ref: '#/components/parameters/endDate' },
                    { $ref: '#/components/parameters/country' },
                    {
                        name: 'sortBy',
                        in: 'query',
                        required: false,
                        description: 'Métrica de ordenamiento.',
                        schema: {
                            type: 'string',
                            enum: ['profit', 'sales', 'revenue', 'performance', 'trend', 'breakout'],
                            default: 'profit'
                        }
                    },
                    { $ref: '#/components/parameters/limit' },
                    { $ref: '#/components/parameters/cursor' },
                    ...FINANCIAL_PARAMETER_REFS
                ],
                responses: {
                    200: {
                        description: 'Ranking paginado de productos por desempeño de ventas.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/SalesPerformanceResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/sellers': {
            get: {
                tags: ['Sellers'],
                summary: 'Lista vendedores con métricas dinámicas del periodo',
                description:
                    'Devuelve vendedores paginados por cursor keyset con productCount, totalStock y totalUnitsSold agregados en PostgreSQL sin fan-out.',
                parameters: [
                    { $ref: '#/components/parameters/days' },
                    { $ref: '#/components/parameters/startDate' },
                    { $ref: '#/components/parameters/endDate' },
                    { $ref: '#/components/parameters/country' },
                    {
                        name: 'badge',
                        in: 'query',
                        required: false,
                        description: 'Insignia opcional del vendedor (ej. PREMIUM, VERIFICADO).',
                        schema: { type: 'string', minLength: 1, maxLength: 50 }
                    },
                    {
                        name: 'q',
                        in: 'query',
                        required: false,
                        description: 'Término opcional para filtrar por nombre, tienda, id o dropiId.',
                        schema: { type: 'string', minLength: 2, maxLength: 100 }
                    },
                    {
                        name: 'sortBy',
                        in: 'query',
                        required: false,
                        description: 'Criterio de ordenamiento del directorio.',
                        schema: {
                            type: 'string',
                            enum: ['sales_desc', 'products_desc', 'stock_desc', 'name_asc'],
                            default: 'sales_desc'
                        }
                    },
                    { $ref: '#/components/parameters/cursor' },
                    { $ref: '#/components/parameters/limit' }
                ],
                responses: {
                    200: {
                        description: 'Listado paginado por cursor de vendedores.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/SellersResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/sellers/{id}': {
            get: {
                tags: ['Sellers'],
                summary: 'Obtiene la ficha detallada de un vendedor',
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        description: 'Identificador interno positivo del vendedor.',
                        schema: { type: 'integer', minimum: 1 }
                    },
                    { $ref: '#/components/parameters/days' },
                    { $ref: '#/components/parameters/startDate' },
                    { $ref: '#/components/parameters/endDate' }
                ],
                responses: {
                    200: {
                        description: 'Ficha detallada del vendedor con métricas agregadas del periodo.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/SellerDetailsResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    404: {
                        description: 'Vendedor no encontrado.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/ErrorResponse' }
                            }
                        }
                    },
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        },
        '/api/sellers/{id}/products': {
            get: {
                tags: ['Sellers'],
                summary: 'Lista productos de un vendedor con proyección mínima',
                description:
                    'Devuelve productos mínimos paginados por cursor con categorías, sin cálculos financieros ni precios sugeridos.',
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        description: 'Identificador interno positivo del vendedor.',
                        schema: { type: 'integer', minimum: 1 }
                    },
                    {
                        name: 'sortBy',
                        in: 'query',
                        required: false,
                        description: 'Criterio de ordenamiento de productos del vendedor.',
                        schema: {
                            type: 'string',
                            enum: ['recent', 'stock_desc', 'price_asc', 'price_desc'],
                            default: 'recent'
                        }
                    },
                    { $ref: '#/components/parameters/cursor' },
                    { $ref: '#/components/parameters/limit' }
                ],
                responses: {
                    200: {
                        description: 'Listado mínimo de productos del vendedor paginado por cursor.',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/SellerProductsResponse' }
                            }
                        }
                    },
                    400: SHARED_ERROR_RESPONSES[400],
                    429: SHARED_ERROR_RESPONSES[429],
                    500: SHARED_ERROR_RESPONSES[500]
                }
            }
        }
    },
    components: {
        parameters: {
            country: {
                name: 'country',
                in: 'query',
                required: false,
                description: 'País soportado (normalizado sin distinguir mayúsculas ni acentos).',
                schema: { type: 'string', enum: SUPPORTED_COUNTRIES }
            },
            limit: {
                name: 'limit',
                in: 'query',
                required: false,
                description: 'Cantidad máxima de resultados por página (1 a 50).',
                schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 }
            },
            cursor: {
                name: 'cursor',
                in: 'query',
                required: false,
                description: 'Cursor Base64 opaco para paginación keyset hacia adelante o atrás.',
                schema: { type: 'string' }
            },
            days: {
                name: 'days',
                in: 'query',
                required: false,
                description: 'Ventana estándar en días para consultar métricas.',
                schema: { type: 'integer', enum: [1, 7, 15, 30], default: 7 }
            },
            startDate: {
                name: 'startDate',
                in: 'query',
                required: false,
                description: 'Fecha inicial ISO UTC (YYYY-MM-DD).',
                schema: { type: 'string', format: 'date' }
            },
            endDate: {
                name: 'endDate',
                in: 'query',
                required: false,
                description: 'Fecha final ISO UTC (YYYY-MM-DD).',
                schema: { type: 'string', format: 'date' }
            },
            ...FINANCIAL_PARAMETER_COMPONENTS
        },
        schemas: {
            FinancialDefaults: {
                type: 'object',
                required: FINANCIAL_PARAMETER_DEFINITIONS.map((p) => p.name),
                properties: {
                    shippingCostPrepaid: { type: 'number', minimum: 0 },
                    cpaPrepaid: { type: 'number', minimum: 0 },
                    desiredProfitPrepaid: { type: 'number', minimum: 0 },
                    commissionPctPrepaid: { type: 'number', minimum: 0, exclusiveMaximum: 1 },
                    shippingCostCod: { type: 'number', minimum: 0 },
                    cpaCod: { type: 'number', minimum: 0 },
                    desiredProfitCod: { type: 'number', minimum: 0 },
                    deliveryRatePctCod: { type: 'number', exclusiveMinimum: 0, maximum: 1 },
                    failedShippingCostCod: { type: 'number', minimum: 0 }
                }
            },
            FinancialDefaultsResponse: {
                type: 'object',
                required: ['success', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    data: { $ref: '#/components/schemas/FinancialDefaults' }
                }
            },
            LatestProductItem: {
                type: 'object',
                required: ['productId', 'name', 'country', 'image', 'price', 'stock'],
                properties: {
                    productId: { type: 'integer' },
                    name: { type: 'string' },
                    country: { type: 'string' },
                    image: { type: ['string', 'null'] },
                    price: { type: 'string' },
                    stock: { type: 'integer' }
                }
            },
            LatestProductsResponse: {
                type: 'object',
                required: ['success', 'totalReturned', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    totalReturned: { type: 'integer' },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/LatestProductItem' }
                    }
                }
            },
            SearchProductItem: {
                type: 'object',
                required: [
                    'productId',
                    'name',
                    'country',
                    'image',
                    'stock',
                    'price',
                    'suggestedPriceCod',
                    'unitProfitCod',
                    'suggestedPricePrepaid',
                    'unitProfitPrepaid'
                ],
                properties: {
                    productId: { type: 'integer' },
                    name: { type: 'string' },
                    country: { type: 'string' },
                    image: { type: ['string', 'null'] },
                    stock: { type: 'integer' },
                    price: { type: 'string' },
                    suggestedPriceCod: { type: 'string' },
                    unitProfitCod: { type: 'string' },
                    suggestedPricePrepaid: { type: 'string' },
                    unitProfitPrepaid: { type: 'string' }
                }
            },
            CursorPagination: {
                type: 'object',
                required: ['nextCursor', 'prevCursor', 'hasMore', 'limit'],
                properties: {
                    nextCursor: { type: ['string', 'null'] },
                    prevCursor: { type: ['string', 'null'] },
                    hasMore: { type: 'boolean' },
                    limit: { type: 'integer' }
                }
            },
            SearchProductsResponse: {
                type: 'object',
                required: ['success', 'query', 'pagination', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    query: { type: 'string' },
                    pagination: { $ref: '#/components/schemas/CursorPagination' },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/SearchProductItem' }
                    }
                }
            },
            ProductStatsSalesInfo: {
                type: 'object',
                required: [
                    'totalQuantitySold',
                    'totalRevenue',
                    'trendGrowthPercentage',
                    'maxDailySales',
                    'isBreakout'
                ],
                properties: {
                    totalQuantitySold: { type: 'integer' },
                    totalRevenue: { type: 'string' },
                    trendGrowthPercentage: { type: 'number' },
                    maxDailySales: { type: 'integer' },
                    isBreakout: { type: 'boolean' }
                }
            },
            SalesHistoryPoint: {
                type: 'object',
                required: ['date', 'quantity'],
                properties: {
                    date: { type: 'string', format: 'date' },
                    quantity: { type: 'integer' }
                }
            },
            ProductVariation: {
                type: 'object',
                required: ['id', 'dropiVariationId', 'sku', 'price', 'stock', 'attributes'],
                properties: {
                    id: { type: 'integer' },
                    dropiVariationId: { type: ['integer', 'null'] },
                    sku: { type: ['string', 'null'] },
                    price: { type: 'string' },
                    stock: { type: 'integer' },
                    attributes: { type: ['array', 'object'] }
                }
            },
            ProductSeller: {
                type: 'object',
                required: ['id', 'dropiId', 'name', 'storeName', 'badge', 'planName'],
                properties: {
                    id: { type: 'integer' },
                    dropiId: { type: 'integer' },
                    name: { type: 'string' },
                    storeName: { type: ['string', 'null'] },
                    badge: { type: ['string', 'null'] },
                    planName: { type: ['string', 'null'] }
                }
            },
            ProductStatsData: {
                type: 'object',
                required: [
                    'productId',
                    'dropiId',
                    'name',
                    'country',
                    'image',
                    'url',
                    'stock',
                    'price',
                    'suggestedPriceCod',
                    'unitProfitCod',
                    'suggestedPricePrepaid',
                    'unitProfitPrepaid',
                    'seller',
                    'variations',
                    'dropScore',
                    'isHighTicket',
                    'isDeclining',
                    'hasLowStock',
                    'salesInfo',
                    'salesHistory'
                ],
                properties: {
                    productId: { type: 'integer' },
                    dropiId: { type: 'integer' },
                    name: { type: 'string' },
                    country: { type: 'string' },
                    image: { type: ['string', 'null'] },
                    url: { type: ['string', 'null'] },
                    stock: { type: 'integer' },
                    price: { type: 'string' },
                    suggestedPriceCod: { type: 'string' },
                    unitProfitCod: { type: 'string' },
                    suggestedPricePrepaid: { type: 'string' },
                    unitProfitPrepaid: { type: 'string' },
                    seller: {
                        oneOf: [{ $ref: '#/components/schemas/ProductSeller' }, { type: 'null' }]
                    },
                    variations: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/ProductVariation' }
                    },
                    dropScore: { type: 'integer', minimum: 0, maximum: 100 },
                    isHighTicket: { type: 'boolean' },
                    isDeclining: { type: 'boolean' },
                    hasLowStock: { type: 'boolean' },
                    salesInfo: { $ref: '#/components/schemas/ProductStatsSalesInfo' },
                    salesHistory: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/SalesHistoryPoint' }
                    }
                }
            },
            ProductStatsResponse: {
                type: 'object',
                required: ['success', 'period', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    period: {
                        type: 'object',
                        required: ['startDate', 'endDate', 'daysEvaluated'],
                        properties: {
                            startDate: { type: 'string', format: 'date' },
                            endDate: { type: 'string', format: 'date' },
                            daysEvaluated: { type: 'integer' }
                        }
                    },
                    data: { $ref: '#/components/schemas/ProductStatsData' }
                }
            },
            SalesPerformanceItem: {
                type: 'object',
                required: [
                    'productId',
                    'name',
                    'country',
                    'image',
                    'url',
                    'price',
                    'suggestedPriceCod',
                    'unitProfitCod',
                    'suggestedPricePrepaid',
                    'unitProfitPrepaid',
                    'isDeclining',
                    'isHighTicket',
                    'hasLowStock',
                    'isBreakout',
                    'totalQuantitySold',
                    'totalRevenue',
                    'totalProfit',
                    'performanceRate',
                    'trendGrowth',
                    'breakoutScore',
                    'calculatedAt',
                    'dailySales',
                    'dropScore'
                ],
                properties: {
                    productId: { type: 'integer' },
                    name: { type: 'string' },
                    country: { type: 'string' },
                    image: { type: ['string', 'null'] },
                    url: { type: ['string', 'null'] },
                    price: { type: 'string' },
                    suggestedPriceCod: { type: 'string' },
                    unitProfitCod: { type: 'string' },
                    suggestedPricePrepaid: { type: 'string' },
                    unitProfitPrepaid: { type: 'string' },
                    isDeclining: { type: 'boolean' },
                    isHighTicket: { type: 'boolean' },
                    hasLowStock: { type: 'boolean' },
                    isBreakout: { type: 'boolean' },
                    totalQuantitySold: { type: 'integer' },
                    totalRevenue: { type: 'string' },
                    totalProfit: { type: 'string' },
                    performanceRate: { type: 'number' },
                    trendGrowth: { type: 'number' },
                    breakoutScore: { type: 'number' },
                    calculatedAt: { type: ['string', 'null'], format: 'date-time' },
                    dailySales: { type: 'array', items: { type: 'number' } },
                    dropScore: { type: 'integer', minimum: 0, maximum: 100 }
                }
            },
            SalesPerformanceResponse: {
                type: 'object',
                required: ['success', 'source', 'periodDays', 'pagination', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    source: { type: 'string', const: 'product_sale' },
                    periodDays: { type: 'integer' },
                    startDate: { type: 'string', format: 'date' },
                    endDate: { type: 'string', format: 'date' },
                    pagination: {
                        type: 'object',
                        required: ['prevCursor', 'nextCursor'],
                        properties: {
                            prevCursor: { type: ['string', 'null'] },
                            nextCursor: { type: ['string', 'null'] }
                        }
                    },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/SalesPerformanceItem' }
                    }
                }
            },
            SellerSummary: {
                type: 'object',
                required: [
                    'id',
                    'dropiId',
                    'country',
                    'name',
                    'storeName',
                    'badge',
                    'planName',
                    'productCount',
                    'totalStock',
                    'totalUnitsSold'
                ],
                properties: {
                    id: { type: 'integer' },
                    dropiId: { type: 'integer' },
                    country: { type: 'string', enum: SUPPORTED_COUNTRIES },
                    name: { type: 'string' },
                    storeName: { type: ['string', 'null'] },
                    badge: { type: ['string', 'null'] },
                    planName: { type: ['string', 'null'] },
                    productCount: { type: 'integer' },
                    totalStock: { type: 'integer' },
                    totalUnitsSold: { type: 'integer' }
                }
            },
            SellersResponse: {
                type: 'object',
                required: ['success', 'periodDays', 'pagination', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    periodDays: { type: 'integer' },
                    startDate: { type: 'string', format: 'date' },
                    endDate: { type: 'string', format: 'date' },
                    pagination: { $ref: '#/components/schemas/CursorPagination' },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/SellerSummary' }
                    }
                }
            },
            SellerDetailsResponse: {
                type: 'object',
                required: ['success', 'periodDays', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    periodDays: { type: 'integer' },
                    startDate: { type: 'string', format: 'date' },
                    endDate: { type: 'string', format: 'date' },
                    data: { $ref: '#/components/schemas/SellerSummary' }
                }
            },
            SellerProductItem: {
                type: 'object',
                required: ['productId', 'name', 'country', 'image', 'price', 'stock', 'categories'],
                properties: {
                    productId: { type: 'integer' },
                    name: { type: 'string' },
                    country: { type: 'string' },
                    image: { type: ['string', 'null'] },
                    price: { type: 'string' },
                    stock: { type: 'integer' },
                    categories: {
                        type: 'array',
                        items: { type: 'string' }
                    }
                }
            },
            SellerProductsResponse: {
                type: 'object',
                required: ['success', 'sellerId', 'pagination', 'data'],
                properties: {
                    success: { type: 'boolean', const: true },
                    sellerId: { type: 'integer' },
                    pagination: { $ref: '#/components/schemas/CursorPagination' },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/SellerProductItem' }
                    }
                }
            },
            ErrorResponse: {
                type: 'object',
                required: ['success', 'error'],
                properties: {
                    success: { type: 'boolean', const: false },
                    error: { type: 'string' }
                }
            },
            RateLimitResponse: {
                type: 'object',
                required: ['status', 'message'],
                properties: {
                    status: { type: 'string' },
                    message: { type: 'string' }
                }
            }
        }
    }
};
