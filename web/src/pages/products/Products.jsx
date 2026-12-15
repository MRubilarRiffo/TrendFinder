import { startTransition, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
    FiArrowLeft,
    FiArrowRight,
    FiCreditCard,
    FiEye,
    FiFilter,
    FiLayers,
    FiPackage,
    FiShoppingCart,
    FiTrendingUp,
    FiTruck,
    FiX
} from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import CustomButton from '../../components/ui/CustomButton/CustomButton.jsx';
import CustomSelect from '../../components/ui/CustomSelect/CustomSelect.jsx';
import DataTable from '../../components/ui/DataTable/DataTable.jsx';
import ProductImage from '../../components/ui/ProductImage/ProductImage.jsx';
import SkeletonLoader from '../../components/ui/SkeletonLoader/SkeletonLoader.jsx';
import StatCard from '../../components/ui/StatCard/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import FinancialInputsPanel from '../../components/domain/FinancialInputsPanel/FinancialInputsPanel.jsx';
import LineChart from '../../components/domain/LineChart/LineChart.jsx';
import PeriodFilter from '../../components/domain/PeriodFilter/PeriodFilter.jsx';
import ProductSearch from '../../components/domain/ProductSearch/ProductSearch.jsx';
import SmartBadges from '../../components/domain/SmartBadges/SmartBadges.jsx';
import { getSellerDetails, getTrendingProducts } from '../../services/trendFinder.js';
import { COUNTRY_OPTIONS, resolveSellerBadgeStatus } from '../../utils/catalogConstants.js';
import styles from './Products.module.css';

const VALID_DAYS = new Set(['1', '7', '15', '30']);

const SORT_OPTIONS = [
    { value: 'profit', label: 'Mayor ganancia' },
    { value: 'sales', label: 'Mayor número de ventas' },
    { value: 'sales_asc', label: 'Menor número de ventas' },
    { value: 'dropScore', label: 'Mayor DropScore' },
    { value: 'revenue', label: 'Mayor facturación' },
    { value: 'performance', label: 'Mejor rendimiento (%)' },
    { value: 'trend', label: 'Mayor crecimiento' },
    { value: 'breakout', label: 'Mayor despegue' }
];

const VALID_SORT_VALUES = new Set(SORT_OPTIONS.map((option) => option.value));

const resolveScoreClass = (score) => {
    if (score >= 80) return styles.scoreHigh;
    if (score >= 50) return styles.scoreMedium;
    return styles.scoreLow;
};

const resolveStockStatus = (stock) => {
    if (stock > 10) return 'success';
    if (stock > 0) return 'warning';
    return 'error';
};

const resolveChartColor = (product) => {
    if (product.isBreakout) return '#b45309';
    return (product.trendGrowth || 0) >= 0 ? '#15803d' : '#b91c1c';
};

const parseFiltersFromSearchParams = (searchParams) => {
    const sellerId = (searchParams.get('sellerId') || '').trim();
    const startDate = (searchParams.get('startDate') || '').trim();
    const endDate = (searchParams.get('endDate') || '').trim();
    const rawDays = (searchParams.get('days') || '').trim();
    const country = (searchParams.get('country') || '').trim();
    const rawSortBy = (searchParams.get('sortBy') || '').trim();

    const periodQuery =
        startDate && endDate
            ? { days: null, startDate, endDate }
            : {
                  days: VALID_DAYS.has(rawDays) ? Number(rawDays) : 7,
                  startDate: null,
                  endDate: null
              };

    const sortBy = VALID_SORT_VALUES.has(rawSortBy) ? rawSortBy : 'profit';

    return { sellerId, periodQuery, country, sortBy };
};

/**
 * Centro unificado de análisis de productos: buscador global, simulador financiero,
 * cabecera contextual de vendedor (`?sellerId=`) y tabla analítica sincronizada con URL.
 */
function Products() {
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const { scrollMainToTop } = useAppShell();

    const { sellerId, periodQuery, country, sortBy } = parseFiltersFromSearchParams(searchParams);
    const { days, startDate, endDate } = periodQuery;
    const isCustomRange = Boolean(startDate && endDate);

    const [financialParams, setFinancialParams] = useState(null);
    const [products, setProducts] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [pagination, setPagination] = useState({ prevCursor: null, nextCursor: null });

    const [sellerState, setSellerState] = useState({
        id: '',
        data: null,
        error: '',
        loading: false
    });

    const seller = sellerId && sellerState.id === sellerId ? sellerState.data : null;
    const sellerError = sellerId && sellerState.id === sellerId ? sellerState.error : '';
    const loadingSeller = Boolean(sellerId && (sellerState.id !== sellerId || sellerState.loading));

    // El cursor se asocia a la clave de filtros activos para reiniciarse automáticamente en cambios o navegación Atrás/Adelante
    const filterKey = `${sellerId}|${days ?? ''}|${startDate ?? ''}|${endDate ?? ''}|${country}|${sortBy}|${JSON.stringify(financialParams)}`;
    const [cursorState, setCursorState] = useState({ key: filterKey, value: null });
    const activeCursor = cursorState.key === filterKey ? cursorState.value : null;

    const currentUrl = `${location.pathname}${location.search}`;

    const headerTitle = sellerId ? seller?.name || 'Productos del Vendedor' : 'Productos y Tendencias';
    const headerSubtitle = sellerId
        ? loadingSeller && !seller
            ? 'Cargando perfil y métricas del vendedor...'
            : seller
              ? `Dropi ID: ${seller.dropiId} · ${seller.country}`
              : 'Catálogo analítico filtrado por vendedor'
        : 'Búsqueda, simulador financiero COD/Prepago y ranking DropScore en tiempo real';

    useAppShellHeader({ title: headerTitle, subtitle: headerSubtitle });

    useEffect(() => {
        scrollMainToTop();
    }, [sellerId, scrollMainToTop]);

    useEffect(() => {
        if (!sellerId) {
            return undefined;
        }

        const controller = new AbortController();

        const fetchSeller = async () => {
            setSellerState((prev) => ({
                id: sellerId,
                data: prev.id === sellerId ? prev.data : null,
                error: '',
                loading: true
            }));
            try {
                const response = await getSellerDetails(sellerId, {
                    ...(isCustomRange ? { startDate, endDate } : { days }),
                    signal: controller.signal
                });

                if (controller.signal.aborted) {
                    return;
                }

                if (response && response.success && response.data) {
                    setSellerState({
                        id: sellerId,
                        data: response.data,
                        error: '',
                        loading: false
                    });
                } else {
                    setSellerState({
                        id: sellerId,
                        data: null,
                        error: 'No se encontraron datos para este vendedor.',
                        loading: false
                    });
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar detalle del vendedor:', err);
                    setSellerState({
                        id: sellerId,
                        data: null,
                        error: 'Error al consultar el perfil del vendedor.',
                        loading: false
                    });
                }
            }
        };

        fetchSeller();
        return () => controller.abort();
    }, [sellerId, isCustomRange, startDate, endDate, days]);

    useEffect(() => {
        const controller = new AbortController();

        const fetchProducts = async () => {
            setLoadingProducts(true);
            try {
                const response = await getTrendingProducts(
                    isCustomRange ? null : days,
                    country || null,
                    sortBy,
                    activeCursor,
                    financialParams,
                    {
                        ...(sellerId ? { sellerId } : {}),
                        ...(isCustomRange ? { startDate, endDate } : {}),
                        signal: controller.signal
                    }
                );

                if (!controller.signal.aborted && response) {
                    setProducts(Array.isArray(response.data) ? response.data : []);
                    setPagination(response.pagination || { prevCursor: null, nextCursor: null });
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar productos analíticos:', err);
                    setProducts([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingProducts(false);
                }
            }
        };

        fetchProducts();
        return () => controller.abort();
    }, [sellerId, isCustomRange, startDate, endDate, days, country, sortBy, activeCursor, financialParams]);

    const updateUrlParams = (updater) => {
        startTransition(() => {
            const next = new URLSearchParams(searchParams);
            updater(next);
            setSearchParams(next);
        });
    };

    const handlePeriodChange = (nextPeriodQuery) => {
        updateUrlParams((next) => {
            if (nextPeriodQuery.startDate && nextPeriodQuery.endDate) {
                next.delete('days');
                next.set('startDate', nextPeriodQuery.startDate);
                next.set('endDate', nextPeriodQuery.endDate);
            } else {
                next.delete('startDate');
                next.delete('endDate');
                next.set('days', String(nextPeriodQuery.days ?? 7));
            }
        });
    };

    const handleCountryChange = (event) => {
        const nextCountry = event.target.value;
        updateUrlParams((next) => {
            if (nextCountry) {
                next.set('country', nextCountry);
            } else {
                next.delete('country');
            }
        });
    };

    const handleSortChange = (event) => {
        const nextSort = event.target.value;
        updateUrlParams((next) => {
            if (nextSort && nextSort !== 'profit') {
                next.set('sortBy', nextSort);
            } else {
                next.delete('sortBy');
            }
        });
    };

    const handleClearSellerFilter = () => {
        updateUrlParams((next) => {
            next.delete('sellerId');
        });
    };

    const handleApplyFinancialParams = (newParams) => {
        startTransition(() => {
            setFinancialParams(newParams);
        });
    };

    const handleNextPage = () => {
        if (!pagination.nextCursor) return;
        startTransition(() => {
            setCursorState({ key: filterKey, value: pagination.nextCursor });
        });
    };

    const handlePrevPage = () => {
        if (!pagination.prevCursor && activeCursor === null) return;
        startTransition(() => {
            setCursorState({ key: filterKey, value: pagination.prevCursor ?? null });
        });
    };

    const columns = [
        {
            key: 'product',
            header: 'Producto',
            className: styles.productCell,
            render: (product, index) => (
                <div className={styles.productInfo}>
                    <ProductImage
                        className={styles.tableThumb}
                        src={product.image}
                        alt={product.name || 'Producto'}
                        size="sm"
                    />
                    <div className={styles.productText}>
                        <span className={styles.productTitle}>{product.name || `Producto ${index + 1}`}</span>
                        <span className={styles.productSubtitle}>País: {product.country || 'N/A'}</span>
                        <SmartBadges
                            isBreakout={product.isBreakout}
                            isHighTicket={product.isHighTicket}
                            isDeclining={product.isDeclining}
                            hasLowStock={product.hasLowStock}
                        />
                        <span className={styles.productMeta}>
                            Actualizado:{' '}
                            {product.calculatedAt
                                ? new Date(product.calculatedAt).toLocaleDateString()
                                : 'N/A'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            key: 'pricing',
            header: 'Costo & Sugeridos',
            className: styles.priceCell,
            render: (product) => (
                <div className={styles.cellStack}>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Costo Producto:</span>
                        <span className={styles.metricValue}>{product.price}</span>
                    </div>
                    <div className={`${styles.metricGroup} ${styles.metricSpacer}`}>
                        <span className={`${styles.metricLabel} ${styles.codLabel}`}>
                            <FiTruck aria-hidden="true" /> Sugerido COD:
                        </span>
                        <span className={`${styles.metricValue} ${styles.metricBold}`}>
                            {product.suggestedPriceCod}
                        </span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ganancia COD:</span>
                        <span className={`${styles.metricValue} ${styles.textSuccess} ${styles.metricBold}`}>
                            {product.unitProfitCod}
                        </span>
                    </div>
                    <div className={`${styles.metricGroup} ${styles.metricSpacer}`}>
                        <span className={`${styles.metricLabel} ${styles.prepaidLabel}`}>
                            <FiCreditCard aria-hidden="true" /> Sug. Anticipado:
                        </span>
                        <span className={`${styles.metricValue} ${styles.metricBold}`}>
                            {product.suggestedPricePrepaid}
                        </span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ganancia Anticipado:</span>
                        <span className={`${styles.metricValue} ${styles.textSuccess} ${styles.metricBold}`}>
                            {product.unitProfitPrepaid}
                        </span>
                    </div>
                </div>
            )
        },
        {
            key: 'stock',
            header: 'Stock',
            className: styles.stockCell,
            render: (product) => {
                const stock = Number(product.stock) || 0;
                return (
                    <StatusBadge
                        status={resolveStockStatus(stock)}
                        label={`${stock.toLocaleString()} uds.`}
                    />
                );
            }
        },
        {
            key: 'sales',
            header: 'Métricas de Venta',
            className: styles.salesCell,
            render: (product) => (
                <div className={styles.cellStack}>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ventas:</span>
                        <span className={styles.salesBadge}>
                            {(Number(product.totalQuantitySold) || 0).toLocaleString()}
                        </span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ingresos:</span>
                        <span className={styles.metricValue}>{product.totalRevenue || '$ 0'}</span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ganancia Total:</span>
                        <span className={`${styles.metricValue} ${styles.textSuccess}`}>
                            {product.totalProfit || '$ 0'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            key: 'trend',
            header: 'Tendencia',
            className: styles.trendCell,
            render: (product) => {
                const growth = product.trendGrowth || 0;
                const chartSeries =
                    product.dailySales && product.dailySales.length > 0 ? product.dailySales : [0, 0, 0];

                return (
                    <div className={styles.cellStack}>
                        <div className={styles.metricGroup}>
                            <span className={styles.metricLabel}>Crecimiento:</span>
                            <span
                                className={`${styles.metricValue} ${
                                    growth >= 0 ? styles.textSuccess : styles.textDanger
                                }`}
                            >
                                {growth > 0 ? '+' : ''}
                                {growth.toFixed(2)}%
                            </span>
                        </div>
                        <div className={styles.metricGroup}>
                            <span className={styles.metricLabel}>Rendimiento:</span>
                            <span className={styles.metricValue}>
                                {(product.performanceRate || 0).toFixed(2)}%
                            </span>
                        </div>
                        {product.breakoutScore > 0 && (
                            <div className={styles.metricGroup}>
                                <span className={styles.metricLabel}>Breakout Score:</span>
                                <span className={styles.breakoutText}>
                                    🔥 {product.breakoutScore.toFixed(2)}
                                </span>
                            </div>
                        )}
                        <div className={styles.sparklineWrapper}>
                            <LineChart
                                data={chartSeries}
                                color={resolveChartColor(product)}
                                height={42}
                                sparkline
                                ariaLabel={`Tendencia de ventas de ${product.name || 'producto'}`}
                            />
                        </div>
                    </div>
                );
            }
        },
        {
            key: 'viability',
            header: 'Viabilidad',
            className: styles.scoreCell,
            render: (product) => {
                const score = product.dropScore || 0;
                return (
                    <div className={styles.scoreWrapper}>
                        <div className={`${styles.scoreBadge} ${resolveScoreClass(score)}`}>{score}</div>
                        {score >= 85 && <StatusBadge status="success" label="🔥 GANADOR" />}
                    </div>
                );
            }
        },
        {
            key: 'action',
            header: 'Acción',
            className: styles.actionCell,
            render: (product) =>
                product.productId ? (
                    <Link
                        to={`/product/${product.productId}`}
                        state={{ from: currentUrl }}
                        className={styles.actionBtn}
                        aria-label="Ver Detalles"
                        title="Ver Detalles"
                    >
                        <FiEye aria-hidden="true" />
                    </Link>
                ) : (
                    <a
                        href={product.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.actionBtn}
                        aria-label="Ver en Dropi"
                        title="Ver en Dropi"
                    >
                        <FiArrowRight aria-hidden="true" />
                    </a>
                )
        }
    ];

    const tableControls = (
        <div className={styles.controlsContainer}>
            <div className={styles.controlsRow}>
                <PeriodFilter
                    value={periodQuery}
                    onChange={handlePeriodChange}
                    selectAriaLabel="Periodo de tendencia"
                />
                <CustomSelect
                    aria-label="Filtrar por país"
                    icon={<FiFilter aria-hidden="true" />}
                    value={country}
                    onChange={handleCountryChange}
                    options={COUNTRY_OPTIONS}
                    className={styles.controlSelect}
                />
                <CustomSelect
                    aria-label="Ordenar por criterio"
                    value={sortBy}
                    onChange={handleSortChange}
                    options={SORT_OPTIONS}
                    className={styles.controlSelect}
                />
            </div>
        </div>
    );

    const pageTitle = sellerId
        ? seller?.name
            ? `${seller.name} — Productos | TrendFinder`
            : 'Productos del Vendedor — TrendFinder'
        : 'Productos y Tendencias — TrendFinder';

    return (
        <>
            <title>{pageTitle}</title>
            <meta
                name="description"
                content="Analiza productos Dropi con métricas de ventas, stock, DropScore y simulador financiero COD/Prepago."
            />

            <div className={styles.pageContent}>
                {sellerId ? (
                    <section className={styles.sellerContext} aria-label="Perfil del vendedor filtrado">
                        <div className={styles.sellerTopBar}>
                            <Link to="/sellers" className={styles.backBtn}>
                                <FiArrowLeft aria-hidden="true" /> Vendedores
                            </Link>
                            <CustomButton variant="secondary" size="sm" onClick={handleClearSellerFilter}>
                                <FiX aria-hidden="true" /> Quitar filtro
                            </CustomButton>
                        </div>

                        {loadingSeller && !seller ? (
                            <SkeletonLoader
                                variant="card"
                                count={2}
                                ariaLabel="Cargando información del vendedor..."
                            />
                        ) : sellerError ? (
                            <div className={styles.sellerErrorBox} role="alert">
                                <h1 className={styles.sellerErrorTitle}>Vendedor no encontrado</h1>
                                <p className={styles.sellerErrorText}>{sellerError}</p>
                            </div>
                        ) : seller ? (
                            <>
                                <header className={styles.sellerCard}>
                                    <div className={styles.badges}>
                                        <StatusBadge status="info" label={seller.country} />
                                        <StatusBadge status="neutral" label={`Dropi ID: ${seller.dropiId}`} />
                                        <StatusBadge
                                            status={resolveSellerBadgeStatus(seller.badge)}
                                            label={seller.badge || 'Estándar'}
                                        />
                                        {seller.planName && (
                                            <StatusBadge status="neutral" label={seller.planName} />
                                        )}
                                    </div>
                                    <div className={styles.sellerIdentity}>
                                        <h1 className={styles.heroTitle}>{seller.name}</h1>
                                        <p className={styles.heroSubtitle}>
                                            {seller.storeName
                                                ? `Tienda: ${seller.storeName}`
                                                : 'Sin nombre de tienda registrado'}
                                        </p>
                                    </div>
                                </header>

                                <div className={styles.kpiGrid}>
                                    <StatCard
                                        title="Productos en catálogo"
                                        value={(Number(seller.productCount) || 0).toLocaleString()}
                                        icon={<FiPackage />}
                                        tone="info"
                                    />
                                    <StatCard
                                        title="Unidades vendidas"
                                        value={(Number(seller.totalUnitsSold) || 0).toLocaleString()}
                                        unit="uds"
                                        icon={<FiShoppingCart />}
                                        tone="success"
                                    />
                                    <StatCard
                                        title="Stock total"
                                        value={(Number(seller.totalStock) || 0).toLocaleString()}
                                        unit="uds"
                                        icon={<FiLayers />}
                                        tone="neutral"
                                    />
                                </div>
                            </>
                        ) : null}
                    </section>
                ) : (
                    <>
                        <header className={styles.hero}>
                            <div className={styles.heroCopy}>
                                <h1 className={styles.heroTitle}>Productos y Tendencias</h1>
                                <p className={styles.heroSubtitle}>
                                    Busca en el catálogo Dropi, ajusta tus costos COD/Prepago y ordena por
                                    rentabilidad o volumen real de ventas.
                                </p>
                            </div>
                            <StatusBadge
                                status="info"
                                icon={<FiTrendingUp aria-hidden="true" />}
                                label="Análisis DropScore"
                            />
                        </header>

                        <ProductSearch financialParams={financialParams} />
                    </>
                )}

                <FinancialInputsPanel defaultOpen={false} onApplyParams={handleApplyFinancialParams} />

                <DataTable
                    title={sellerId ? 'Catálogo Analítico del Vendedor' : 'Productos en Tendencia'}
                    subtitle={
                        sellerId
                            ? 'Todos los productos del vendedor (incluyendo productos sin ventas en el periodo).'
                            : 'Métricas de volumen, stock, márgenes COD y Pago Anticipado junto al puntaje DropScore.'
                    }
                    actions={tableControls}
                    columns={columns}
                    data={products}
                    getRowKey={(product, index) => product.productId || index}
                    loading={loadingProducts}
                    emptyMessage={
                        sellerId
                            ? 'Este vendedor no tiene productos registrados con los filtros seleccionados.'
                            : 'No hay productos en tendencia con los filtros seleccionados.'
                    }
                    ariaLabel="Tabla analítica de productos"
                    pagination={{
                        prevDisabled: !pagination.prevCursor && activeCursor === null,
                        nextDisabled: !pagination.nextCursor,
                        onPrev: handlePrevPage,
                        onNext: handleNextPage,
                        info: `${products.length} ${products.length === 1 ? 'producto' : 'productos'} en vista`
                    }}
                />
            </div>
        </>
    );
}

export default Products;
