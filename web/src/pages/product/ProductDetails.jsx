import { startTransition, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
    FiActivity,
    FiArrowLeft,
    FiCreditCard,
    FiDollarSign,
    FiExternalLink,
    FiShoppingCart,
    FiTrendingUp,
    FiTruck,
    FiUser
} from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import DataTable from '../../components/ui/DataTable/DataTable.jsx';
import ProductImage from '../../components/ui/ProductImage/ProductImage.jsx';
import SkeletonLoader from '../../components/ui/SkeletonLoader/SkeletonLoader.jsx';
import StatCard from '../../components/ui/StatCard/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import FinancialInputsPanel from '../../components/domain/FinancialInputsPanel/FinancialInputsPanel.jsx';
import LineChart from '../../components/domain/LineChart/LineChart.jsx';
import PeriodFilter from '../../components/domain/PeriodFilter/PeriodFilter.jsx';
import SmartBadges from '../../components/domain/SmartBadges/SmartBadges.jsx';
import { getProductStats } from '../../services/trendFinder.js';
import { resolveSellerBadgeStatus } from '../../utils/catalogConstants.js';
import styles from './ProductDetails.module.css';

const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const resolveScoreCircleClass = (score) => {
    if (score >= 80) return styles.scoreHigh;
    if (score >= 50) return styles.scoreMedium;
    return styles.scoreLow;
};

const resolveVariationStockStatus = (stock) => {
    if (stock > 10) return 'success';
    if (stock > 0) return 'warning';
    return 'error';
};

const formatVariationAttributes = (attributes) => {
    if (!attributes) return [];
    if (Array.isArray(attributes)) {
        return attributes
            .map((entry) => {
                if (typeof entry === 'string') return entry.trim();
                if (entry && typeof entry === 'object') {
                    const label = entry.name ?? entry.attribute ?? entry.description ?? '';
                    const value = entry.value ?? entry.value_name ?? '';
                    if (label && value) return `${label}: ${value}`;
                    return String(value || label).trim();
                }
                return '';
            })
            .filter(Boolean);
    }
    if (typeof attributes === 'object') {
        return Object.entries(attributes)
            .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
            .map(([key, value]) => `${key}: ${value}`);
    }
    return [];
};

/**
 * Ficha técnica detallada del producto con simulador financiero, KPIs y serie histórica diaria.
 */
function ProductDetails() {
    const { id } = useParams();
    const location = useLocation();
    const { scrollMainToTop } = useAppShell();
    const backDestination = location.state?.from || '/products';

    const [productData, setProductData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [periodQuery, setPeriodQuery] = useState({
        days: 30,
        startDate: null,
        endDate: null
    });
    const [financialParams, setFinancialParams] = useState(null);

    const headerTitle = productData?.name || 'Ficha de Producto';
    const headerSubtitle =
        loading && !productData
            ? 'Cargando métricas históricas y rentabilidad...'
            : error && !productData
              ? 'Producto no disponible'
              : !productData
                ? 'Producto no disponible'
                : loading
                  ? 'Recalculando métricas históricas y rentabilidad...'
                  : `Dropi ID: ${productData.dropiId} · ${productData.country || 'Global'}`;

    useAppShellHeader({ title: headerTitle, subtitle: headerSubtitle });

    useEffect(() => {
        scrollMainToTop();
    }, [id, scrollMainToTop]);

    useEffect(() => {
        if (!id) return undefined;

        const controller = new AbortController();

        const fetchProduct = async () => {
            setLoading(true);
            setError(null);
            try {
                let startDateStr = periodQuery.startDate;
                let endDateStr = periodQuery.endDate;

                if (!startDateStr || !endDateStr) {
                    const end = new Date();
                    const start = new Date();
                    start.setDate(end.getDate() - (periodQuery.days || 30));
                    startDateStr = formatLocalDate(start);
                    endDateStr = formatLocalDate(end);
                }

                const res = await getProductStats(id, startDateStr, endDateStr, null, financialParams, {
                    signal: controller.signal
                });

                if (controller.signal.aborted) {
                    return;
                }

                if (res && res.success && res.data) {
                    setProductData(res.data);
                } else {
                    setProductData(null);
                    setError('No se encontraron datos para este producto.');
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al obtener estadísticas del producto:', err);
                    setProductData(null);
                    setError('Error al obtener los detalles del producto.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchProduct();
        return () => controller.abort();
    }, [id, periodQuery, financialParams]);

    const handleApplyFinancialParams = (newParams) => {
        startTransition(() => {
            setFinancialParams(newParams);
        });
    };

    const handlePeriodChange = (nextPeriodQuery) => {
        startTransition(() => {
            setPeriodQuery(nextPeriodQuery);
        });
    };

    const pageTitle = productData?.name
        ? `${productData.name} — TrendFinder`
        : 'Detalle de Producto — TrendFinder';

    if (loading && !productData) {
        return (
            <>
                <title>{pageTitle}</title>
                <meta
                    name="description"
                    content="Consulta métricas de ventas, rentabilidad COD y Pago Anticipado y DropScore del producto."
                />
                <div className={styles.pageContent}>
                    <SkeletonLoader
                        variant="card"
                        count={3}
                        ariaLabel="Cargando estadísticas del producto..."
                    />
                </div>
            </>
        );
    }

    if ((error || !productData) && !productData) {
        return (
            <>
                <title>Producto no encontrado — TrendFinder</title>
                <meta name="description" content="No se encontraron datos disponibles para este producto." />
                <div className={styles.errorContainer}>
                    <h2>Error</h2>
                    <p>{error || 'No se encontraron datos para este producto.'}</p>
                    <Link to={backDestination} className={styles.backBtn}>
                        <FiArrowLeft aria-hidden="true" /> Volver
                    </Link>
                </div>
            </>
        );
    }

    const { salesInfo } = productData;
    const growthValue = salesInfo?.trendGrowthPercentage || 0;
    const isTrendingPositive = growthValue >= 0;
    const history = productData.salesHistory || [];
    const chartValues = history.map((item) => item.quantity);
    const chartLabels = history.map((item) => item.date);
    const variations = Array.isArray(productData.variations) ? productData.variations : [];

    const variationColumns = [
        {
            key: 'sku',
            header: 'SKU',
            render: (variation) => (
                <div className={styles.variationSkuCell}>
                    <span className={styles.variationSku}>{variation.sku || 'Sin SKU'}</span>
                    {variation.dropiVariationId !== null && variation.dropiVariationId !== undefined && (
                        <span className={styles.variationIdMeta}>ID: {variation.dropiVariationId}</span>
                    )}
                </div>
            )
        },
        {
            key: 'attributes',
            header: 'Atributos',
            render: (variation) => {
                const formattedAttributes = formatVariationAttributes(variation.attributes);
                if (formattedAttributes.length === 0) {
                    return <StatusBadge status="neutral" label="Única" />;
                }
                return (
                    <div className={styles.variationAttributes}>
                        {formattedAttributes.map((attrText) => (
                            <StatusBadge key={attrText} status="neutral" label={attrText} />
                        ))}
                    </div>
                );
            }
        },
        {
            key: 'price',
            header: 'Costo Proveedor',
            render: (variation) => <span className={styles.variationPrice}>{variation.price}</span>
        },
        {
            key: 'stock',
            header: 'Stock',
            render: (variation) => {
                const stock = Number(variation.stock) || 0;
                return <StatusBadge status={resolveVariationStockStatus(stock)} label={`${stock} uds.`} />;
            }
        }
    ];

    return (
        <>
            <title>{pageTitle}</title>
            <meta
                name="description"
                content={`Análisis comercial, precios sugeridos COD/Prepago y evolución de ventas de ${productData.name}.`}
            />

            <div className={styles.pageContent}>
                {/* Barra superior de navegación y selector de periodo */}
                <div className={styles.topBar}>
                    <Link to={backDestination} className={styles.backBtn}>
                        <FiArrowLeft aria-hidden="true" /> Volver
                    </Link>
                    <div className={styles.periodFilter}>
                        <PeriodFilter
                            defaultPeriod="30"
                            value={periodQuery}
                            onChange={handlePeriodChange}
                            label="Periodo"
                            selectClassName={styles.periodSelect}
                        />
                    </div>
                </div>

                {/* Simulador financiero para recalcular precios del producto (siempre montado para preservar inputs) */}
                <FinancialInputsPanel onApplyParams={handleApplyFinancialParams} />

                {loading ? (
                    <SkeletonLoader
                        variant="card"
                        count={3}
                        ariaLabel="Recalculando estadísticas del producto..."
                    />
                ) : error ? (
                    <div className={styles.errorContainer}>
                        <h2>Error</h2>
                        <p>{error}</p>
                        <Link to="/" className={styles.backBtn}>
                            <FiArrowLeft aria-hidden="true" /> Volver al Inicio
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* Tarjeta principal de perfil del producto */}
                        <section className={styles.profileSection} aria-label="Perfil del producto">
                            <div className={styles.productIdentity}>
                                <div className={styles.imageWrapper}>
                                    <ProductImage src={productData.image} alt={productData.name} size="lg" />
                                </div>

                                <div className={styles.productDetails}>
                                    <div className={styles.badges}>
                                        <StatusBadge status="info" label={productData.country || 'Global'} />
                                        <StatusBadge
                                            status="neutral"
                                            label={`Dropi ID: ${productData.dropiId}`}
                                        />
                                    </div>

                                    <div className={styles.titleRow}>
                                        <h1 className={styles.productName}>{productData.name}</h1>
                                        {productData.dropScore !== undefined && (
                                            <div
                                                className={`${styles.scoreCircle} ${resolveScoreCircleClass(
                                                    productData.dropScore
                                                )}`}
                                                aria-label={`DropScore ${productData.dropScore}`}
                                            >
                                                {productData.dropScore}
                                            </div>
                                        )}
                                    </div>

                                    {productData.seller && (
                                        <div className={styles.sellerRow}>
                                            <Link
                                                to={`/products?sellerId=${productData.seller.id}`}
                                                className={styles.sellerLink}
                                            >
                                                <FiUser aria-hidden="true" />
                                                <span>
                                                    Vendedor: {productData.seller.name}
                                                    {productData.seller.storeName
                                                        ? ` · ${productData.seller.storeName}`
                                                        : ''}
                                                </span>
                                                {productData.seller.badge && (
                                                    <StatusBadge
                                                        status={resolveSellerBadgeStatus(
                                                            productData.seller.badge
                                                        )}
                                                        label={productData.seller.badge}
                                                    />
                                                )}
                                            </Link>
                                        </div>
                                    )}

                                    {productData.url && (
                                        <a
                                            href={productData.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={styles.providerBtn}
                                        >
                                            <FiExternalLink aria-hidden="true" /> Ver en Proveedor
                                        </a>
                                    )}

                                    <SmartBadges
                                        isBreakout={salesInfo?.isBreakout}
                                        isHighTicket={productData.isHighTicket}
                                        isDeclining={productData.isDeclining}
                                        hasLowStock={productData.hasLowStock}
                                    />

                                    <div className={styles.priceGrid}>
                                        <div className={styles.priceCard}>
                                            <span className={styles.priceLabel}>Costo Producto Base</span>
                                            <span className={styles.priceValue}>{productData.price}</span>
                                            <div className={styles.subMetric}>
                                                <span className={styles.subMetricLabel}>Stock Bodega:</span>
                                                <span className={styles.stockValue}>
                                                    {productData.stock || 0} uds.
                                                </span>
                                            </div>
                                        </div>

                                        <div className={`${styles.priceCard} ${styles.priceCardCod}`}>
                                            <span className={`${styles.priceLabel} ${styles.codHeader}`}>
                                                <FiTruck aria-hidden="true" /> Sugerido Contra Entrega
                                            </span>
                                            <span className={styles.priceValue}>
                                                {productData.suggestedPriceCod}
                                            </span>
                                            <div className={styles.subMetric}>
                                                <span className={styles.subMetricLabel}>
                                                    Ganancia Real Limpia COD:
                                                </span>
                                                <span
                                                    className={`${styles.subMetricValue} ${styles.textSuccess}`}
                                                >
                                                    {productData.unitProfitCod}
                                                </span>
                                            </div>
                                        </div>

                                        <div className={`${styles.priceCard} ${styles.priceCardPrepaid}`}>
                                            <span className={`${styles.priceLabel} ${styles.prepaidHeader}`}>
                                                <FiCreditCard aria-hidden="true" /> Sugerido Pago Anticipado
                                            </span>
                                            <span className={styles.priceValue}>
                                                {productData.suggestedPricePrepaid}
                                            </span>
                                            <div className={styles.subMetric}>
                                                <span className={styles.subMetricLabel}>
                                                    Ganancia Neta Pago Anticipado:
                                                </span>
                                                <span
                                                    className={`${styles.subMetricValue} ${styles.textSuccess}`}
                                                >
                                                    {productData.unitProfitPrepaid}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Grilla de 4 tarjetas StatCard KPI */}
                        <section className={styles.kpiGrid} aria-label="Indicadores clave de rendimiento">
                            <StatCard
                                title="Total Ventas"
                                value={salesInfo?.totalQuantitySold?.toLocaleString() || 0}
                                unit="uds"
                                icon={<FiShoppingCart />}
                                tone="info"
                            />
                            <StatCard
                                title="Ingresos Totales"
                                value={salesInfo?.totalRevenue || '$0'}
                                icon={<FiDollarSign />}
                                tone="neutral"
                            />
                            <StatCard
                                title="Stock Actual"
                                value={productData.stock || 0}
                                unit="uds"
                                icon={<FiActivity />}
                                tone="success"
                            />
                            <StatCard
                                title="Crecimiento"
                                value={`${isTrendingPositive ? '+' : ''}${growthValue}%`}
                                icon={<FiTrendingUp />}
                                tone={isTrendingPositive ? 'success' : 'danger'}
                            />
                        </section>

                        {/* Tabla de variaciones del producto */}
                        {variations.length > 0 && (
                            <DataTable
                                title="Variaciones del Producto"
                                subtitle={`${variations.length} ${
                                    variations.length === 1
                                        ? 'variación disponible'
                                        : 'variaciones disponibles'
                                } en el proveedor.`}
                                columns={variationColumns}
                                data={variations}
                                getRowKey={(variation, index) =>
                                    variation.id ?? variation.dropiVariationId ?? variation.sku ?? index
                                }
                                ariaLabel="Variaciones del producto"
                            />
                        )}

                        {/* Gráfica de historial diario */}
                        <section className={styles.chartSection} aria-label="Historial diario de ventas">
                            <div className={styles.sectionHeader}>
                                <h2>
                                    {periodQuery.startDate && periodQuery.endDate
                                        ? `Historial de Ventas (${periodQuery.startDate} a ${periodQuery.endDate})`
                                        : `Historial de Ventas (${periodQuery.days} Días)`}
                                </h2>
                                <StatusBadge
                                    status="info"
                                    label={`Día Récord: ${salesInfo?.maxDailySales || 0} uds.`}
                                />
                            </div>

                            {chartValues.length > 0 ? (
                                <div className={styles.chartWrapper}>
                                    <LineChart
                                        series={[
                                            {
                                                name: 'Unidades vendidas',
                                                data: chartValues,
                                                color: 'var(--color-primary)'
                                            }
                                        ]}
                                        labels={chartLabels}
                                        height={280}
                                        ariaLabel="Gráfica de tendencia de ventas"
                                    />
                                </div>
                            ) : (
                                <div className={styles.emptyChart}>
                                    No hay historial de ventas en este periodo.
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </>
    );
}

export default ProductDetails;
