import { startTransition, useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    FiArrowRight,
    FiCalendar,
    FiClock,
    FiCreditCard,
    FiEye,
    FiTrendingUp,
    FiTruck
} from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import CustomButton from '../../components/ui/CustomButton/CustomButton.jsx';
import CustomInput from '../../components/ui/CustomInput/CustomInput.jsx';
import CustomSelect from '../../components/ui/CustomSelect/CustomSelect.jsx';
import DataTable from '../../components/ui/DataTable/DataTable.jsx';
import ProductImage from '../../components/ui/ProductImage/ProductImage.jsx';
import SkeletonLoader from '../../components/ui/SkeletonLoader/SkeletonLoader.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import FinancialInputsPanel from '../../components/domain/FinancialInputsPanel/FinancialInputsPanel.jsx';
import LineChart from '../../components/domain/LineChart/LineChart.jsx';
import ProductSearch from '../../components/domain/ProductSearch/ProductSearch.jsx';
import SmartBadges from '../../components/domain/SmartBadges/SmartBadges.jsx';
import { getLatestProducts, getTrendingProducts } from '../../services/trendFinder.js';
import styles from './Home.module.css';

const CUSTOM_PERIOD = 'custom';

const PERIOD_OPTIONS = [
    { value: '1', label: 'Último Día' },
    { value: '7', label: 'Últimos 7 Días' },
    { value: '15', label: 'Últimos 15 Días' },
    { value: '30', label: 'Últimos 30 Días' },
    { value: CUSTOM_PERIOD, label: 'Rango personalizado' }
];

const SORT_OPTIONS = [
    { value: 'profit', label: 'Ordenar por: Ganancia' },
    { value: 'sales', label: 'Ordenar por: Ventas' },
    { value: 'revenue', label: 'Ordenar por: Ingresos' },
    { value: 'performance', label: 'Ordenar por: Rendimiento' },
    { value: 'trend', label: 'Ordenar por: Tendencia' },
    { value: 'breakout', label: 'Ordenar por: 🔥 Despegue' }
];

const resolveScoreClass = (score) => {
    if (score >= 80) return styles.scoreHigh;
    if (score >= 50) return styles.scoreMedium;
    return styles.scoreLow;
};

const resolveChartColor = (product) => {
    if (product.isBreakout) return '#b45309';
    return (product.trendGrowth || 0) >= 0 ? '#15803d' : '#b91c1c';
};

/**
 * Vista principal del tablero TrendFinder con buscador, últimos ingresos y tabla de tendencias.
 */
function Home() {
    const location = useLocation();
    const { scrollMainToSection } = useAppShell();
    useAppShellHeader({
        title: 'Panel de Tendencias',
        subtitle: 'Inteligencia de mercado y rentabilidad Dropi en tiempo real'
    });

    const [latestProducts, setLatestProducts] = useState([]);
    const [trendingProducts, setTrendingProducts] = useState([]);
    const [financialParams, setFinancialParams] = useState(null);

    const [loadingLatest, setLoadingLatest] = useState(true);
    const [loadingTrending, setLoadingTrending] = useState(true);

    const startDateId = useId();
    const endDateId = useId();

    const [period, setPeriod] = useState('7');
    const [draftStartDate, setDraftStartDate] = useState('');
    const [draftEndDate, setDraftEndDate] = useState('');
    const [appliedRange, setAppliedRange] = useState(null);
    const [dateRangeError, setDateRangeError] = useState('');
    const [sortBy, setSortBy] = useState('profit');
    const [cursor, setCursor] = useState(null);
    const [pagination, setPagination] = useState({ prevCursor: null, nextCursor: null });

    useEffect(() => {
        if (location.hash) {
            scrollMainToSection(location.hash.slice(1));
        }
    }, [location.hash, scrollMainToSection]);

    useEffect(() => {
        const controller = new AbortController();

        const fetchLatest = async () => {
            setLoadingLatest(true);
            try {
                const latestData = await getLatestProducts({ signal: controller.signal });
                if (!controller.signal.aborted && latestData && Array.isArray(latestData.data)) {
                    setLatestProducts(latestData.data);
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar últimos productos:', err);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingLatest(false);
                }
            }
        };

        fetchLatest();
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (period === CUSTOM_PERIOD && !appliedRange) {
            return undefined;
        }

        const controller = new AbortController();

        const fetchTrending = async () => {
            setLoadingTrending(true);
            try {
                const isCustomRange = period === CUSTOM_PERIOD && appliedRange;
                const trendingData = await getTrendingProducts(
                    isCustomRange ? null : Number(period),
                    null,
                    sortBy,
                    cursor,
                    financialParams,
                    {
                        ...(isCustomRange
                            ? {
                                  startDate: appliedRange.startDate,
                                  endDate: appliedRange.endDate
                              }
                            : {}),
                        signal: controller.signal
                    }
                );
                if (!controller.signal.aborted && trendingData) {
                    setTrendingProducts(trendingData.data || []);
                    setPagination(trendingData.pagination || { prevCursor: null, nextCursor: null });
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar productos en tendencia:', err);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingTrending(false);
                }
            }
        };

        fetchTrending();
        return () => controller.abort();
    }, [period, appliedRange, sortBy, cursor, financialParams]);

    const handleApplyFinancialParams = (newParams) => {
        startTransition(() => {
            setFinancialParams(newParams);
            setCursor(null);
        });
    };

    const handleSortChange = (event) => {
        const nextSort = event.target.value;
        startTransition(() => {
            setSortBy(nextSort);
            setCursor(null);
        });
    };

    const handlePeriodChange = (event) => {
        const nextPeriod = event.target.value;
        setDateRangeError('');
        startTransition(() => {
            setPeriod(nextPeriod);
            if (nextPeriod === CUSTOM_PERIOD) {
                setAppliedRange(null);
            } else {
                setDraftStartDate('');
                setDraftEndDate('');
                setAppliedRange(null);
                setCursor(null);
            }
        });
    };

    const handleApplyCustomRange = (event) => {
        event.preventDefault();

        if (!draftStartDate || !draftEndDate) {
            setDateRangeError('Selecciona fecha de inicio y fecha de fin.');
            return;
        }

        if (draftStartDate > draftEndDate) {
            setDateRangeError('La fecha de inicio debe ser menor o igual a la fecha de fin.');
            return;
        }

        setDateRangeError('');
        startTransition(() => {
            setAppliedRange({ startDate: draftStartDate, endDate: draftEndDate });
            setCursor(null);
        });
    };

    const handleNextPage = () => {
        if (!pagination.nextCursor) return;
        startTransition(() => {
            setCursor(pagination.nextCursor);
        });
    };

    const handlePrevPage = () => {
        if (!pagination.prevCursor && cursor === null) return;
        startTransition(() => {
            setCursor(pagination.prevCursor ?? null);
        });
    };

    const trendingColumns = [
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
            key: 'sales',
            header: 'Métricas de Venta',
            className: styles.salesCell,
            render: (product) => (
                <div className={styles.cellStack}>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ventas:</span>
                        <span className={styles.salesBadge}>
                            {product.totalQuantitySold?.toLocaleString() || 0}
                        </span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ingresos:</span>
                        <span className={styles.metricValue}>
                            {product.totalRevenue?.toLocaleString() || 0}
                        </span>
                    </div>
                    <div className={styles.metricGroup}>
                        <span className={styles.metricLabel}>Ganancia Total:</span>
                        <span className={`${styles.metricValue} ${styles.textSuccess}`}>
                            {product.totalProfit?.toLocaleString() || 0}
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
                <CustomSelect
                    aria-label="Periodo de tendencia"
                    value={period}
                    onChange={handlePeriodChange}
                    options={PERIOD_OPTIONS}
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

            {period === CUSTOM_PERIOD && (
                <form
                    className={styles.customRangeForm}
                    onSubmit={handleApplyCustomRange}
                    noValidate
                    aria-label="Filtro por rango de fechas personalizado"
                >
                    <div className={styles.customRangeInputs}>
                        <CustomInput
                            id={startDateId}
                            label="Fecha inicio"
                            type="date"
                            value={draftStartDate}
                            max={draftEndDate || undefined}
                            onChange={(event) => {
                                setDraftStartDate(event.target.value);
                                if (dateRangeError) setDateRangeError('');
                            }}
                            className={styles.dateInputField}
                        />
                        <CustomInput
                            id={endDateId}
                            label="Fecha fin"
                            type="date"
                            value={draftEndDate}
                            min={draftStartDate || undefined}
                            onChange={(event) => {
                                setDraftEndDate(event.target.value);
                                if (dateRangeError) setDateRangeError('');
                            }}
                            className={styles.dateInputField}
                        />
                        <CustomButton
                            type="submit"
                            variant="primary"
                            size="sm"
                            className={styles.applyRangeBtn}
                        >
                            <FiCalendar aria-hidden="true" />
                            Aplicar rango
                        </CustomButton>
                    </div>
                    {dateRangeError && (
                        <p role="alert" className={styles.dateRangeError}>
                            {dateRangeError}
                        </p>
                    )}
                </form>
            )}
        </div>
    );

    return (
        <>
            <title>TrendFinder — Panel de Tendencias</title>
            <meta
                name="description"
                content="Descubre los productos ganadores con mejor DropScore, rentabilidad COD/Prepago y aceleración de ventas en el catálogo Dropi."
            />

            <div className={styles.pageContent}>
                <header className={styles.hero}>
                    <div className={styles.heroCopy}>
                        <h1 className={styles.heroTitle}>TrendFinder Dashboard</h1>
                        <p className={styles.heroSubtitle}>
                            Descubre los productos con mejor rendimiento en tiempo real.
                        </p>
                    </div>
                    <StatusBadge
                        status="info"
                        icon={<FiTrendingUp aria-hidden="true" />}
                        label="DropScore Activo"
                    />
                </header>

                {/* Buscador principal del catálogo */}
                <section id="search" className={styles.section}>
                    <ProductSearch financialParams={financialParams} />
                </section>

                {/* Carrusel horizontal de últimos ingresos */}
                <section id="latest" className={styles.section} aria-label="Últimos productos">
                    <div className={styles.sectionHeader}>
                        <span className={styles.sectionIconCircle} aria-hidden="true">
                            <FiClock />
                        </span>
                        <div>
                            <h2 className={styles.sectionTitle}>Últimos Productos</h2>
                            <p className={styles.sectionSubtitle}>
                                Incorporaciones recientes al catálogo listas para validación.
                            </p>
                        </div>
                    </div>

                    {loadingLatest ? (
                        <SkeletonLoader variant="card" count={4} ariaLabel="Cargando últimos productos..." />
                    ) : (
                        <div className={styles.carouselContainer}>
                            <div className={styles.carouselTrack}>
                                {latestProducts.map((product, index) => (
                                    <Link
                                        to={`/product/${product.productId}`}
                                        key={product.productId || index}
                                        className={styles.card}
                                    >
                                        <div className={styles.cardImageWrapper}>
                                            <ProductImage
                                                src={product.image}
                                                alt={product.name || 'Producto'}
                                                size="md"
                                            />
                                        </div>
                                        <div className={styles.cardContent}>
                                            <div className={styles.cardHeader}>
                                                <h3 className={styles.cardTitle}>
                                                    {product.name || 'Producto Sin Nombre'}
                                                </h3>
                                                {product.country && (
                                                    <StatusBadge
                                                        status="neutral"
                                                        label={product.country}
                                                        className={styles.cardCountryBadge}
                                                    />
                                                )}
                                            </div>
                                            <div className={styles.cardFooter}>
                                                <p className={styles.cardPrice}>{product.price}</p>
                                                {product.stock > 0 && (
                                                    <StatusBadge
                                                        status="success"
                                                        label={`Stock: ${product.stock}`}
                                                    />
                                                )}
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                                {latestProducts.length === 0 && (
                                    <p className={styles.emptyText}>No hay productos recientes.</p>
                                )}
                            </div>
                        </div>
                    )}
                </section>

                {/* Simulador financiero y tabla universal de tendencias */}
                <section id="trending" className={styles.section} aria-label="Productos en tendencia">
                    <FinancialInputsPanel onApplyParams={handleApplyFinancialParams} />

                    <DataTable
                        title="Productos en Tendencia"
                        subtitle="Métricas de volumen, márgenes COD y Pago Anticipado junto al puntaje DropScore."
                        actions={tableControls}
                        columns={trendingColumns}
                        data={trendingProducts}
                        getRowKey={(product, index) => product.productId || index}
                        loading={loadingTrending}
                        emptyMessage="No hay productos en tendencia actualmente."
                        pagination={{
                            prevDisabled: !pagination.prevCursor && cursor === null,
                            nextDisabled: !pagination.nextCursor,
                            onPrev: handlePrevPage,
                            onNext: handleNextPage,
                            info: `${trendingProducts.length} ${
                                trendingProducts.length === 1 ? 'producto' : 'productos'
                            } en vista`
                        }}
                    />
                </section>
            </div>
        </>
    );
}

export default Home;
