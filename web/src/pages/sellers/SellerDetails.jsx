import { startTransition, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    FiArrowLeft,
    FiChevronLeft,
    FiChevronRight,
    FiLayers,
    FiPackage,
    FiShoppingCart
} from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import CustomButton from '../../components/ui/CustomButton/CustomButton.jsx';
import CustomSelect from '../../components/ui/CustomSelect/CustomSelect.jsx';
import SkeletonLoader from '../../components/ui/SkeletonLoader/SkeletonLoader.jsx';
import StatCard from '../../components/ui/StatCard/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import PeriodFilter from '../../components/domain/PeriodFilter/PeriodFilter.jsx';
import ProductCard from '../../components/domain/ProductCard/ProductCard.jsx';
import { getSellerDetails, getSellerProducts } from '../../services/trendFinder.js';
import styles from './SellerDetails.module.css';

const PRODUCT_SORT_OPTIONS = [
    { value: 'recent', label: 'Más recientes' },
    { value: 'stock_desc', label: 'Mayor stock' },
    { value: 'price_asc', label: 'Menor precio' },
    { value: 'price_desc', label: 'Mayor precio' }
];

const resolveBadgeStatus = (badge) => {
    if (badge === 'PREMIUM') return 'warning';
    if (badge === 'VERIFICADO') return 'info';
    return 'neutral';
};

/**
 * Ficha detallada de un vendedor con KPIs por periodo y catálogo mínimo paginado por cursor.
 */
function SellerDetails() {
    const { id } = useParams();
    const { scrollMainToTop } = useAppShell();

    const [seller, setSeller] = useState(null);
    const [loadingSeller, setLoadingSeller] = useState(true);
    const [sellerError, setSellerError] = useState('');

    const [periodQuery, setPeriodQuery] = useState({
        days: 7,
        startDate: null,
        endDate: null
    });

    const [products, setProducts] = useState([]);
    const [productsSortBy, setProductsSortBy] = useState('recent');
    const [productsCursor, setProductsCursor] = useState(null);
    const [productsPagination, setProductsPagination] = useState({
        nextCursor: null,
        prevCursor: null,
        hasMore: false,
        limit: 12
    });
    const [loadingProducts, setLoadingProducts] = useState(true);

    const headerTitle = seller?.name || 'Detalle de Vendedor';
    const headerSubtitle =
        loadingSeller && !seller
            ? 'Cargando perfil y métricas del vendedor...'
            : sellerError && !seller
              ? 'Vendedor no disponible'
              : seller
                ? `Dropi ID: ${seller.dropiId} · ${seller.country}`
                : 'Vendedor no disponible';

    useAppShellHeader({ title: headerTitle, subtitle: headerSubtitle });

    useEffect(() => {
        scrollMainToTop();
    }, [id, scrollMainToTop]);

    useEffect(() => {
        if (!id) return undefined;

        const controller = new AbortController();

        const fetchSellerDetails = async () => {
            setLoadingSeller(true);
            setSellerError('');
            try {
                const isCustomRange = Boolean(periodQuery.startDate && periodQuery.endDate);
                const response = await getSellerDetails(id, {
                    ...(isCustomRange
                        ? {
                              startDate: periodQuery.startDate,
                              endDate: periodQuery.endDate
                          }
                        : { days: periodQuery.days }),
                    signal: controller.signal
                });

                if (controller.signal.aborted) {
                    return;
                }

                if (response && response.success && response.data) {
                    setSeller(response.data);
                } else {
                    setSeller(null);
                    setSellerError('No se encontraron datos para este vendedor.');
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar detalle del vendedor:', err);
                    setSeller(null);
                    setSellerError('Error al consultar el perfil del vendedor.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingSeller(false);
                }
            }
        };

        fetchSellerDetails();
        return () => controller.abort();
    }, [id, periodQuery]);

    useEffect(() => {
        if (!id) return undefined;

        const controller = new AbortController();

        const fetchProducts = async () => {
            setLoadingProducts(true);
            try {
                const response = await getSellerProducts(id, {
                    sortBy: productsSortBy,
                    cursor: productsCursor || undefined,
                    limit: 12,
                    signal: controller.signal
                });

                if (controller.signal.aborted) {
                    return;
                }

                if (response && response.success) {
                    setProducts(Array.isArray(response.data) ? response.data : []);
                    setProductsPagination(
                        response.pagination || {
                            nextCursor: null,
                            prevCursor: null,
                            hasMore: false,
                            limit: 12
                        }
                    );
                } else {
                    setProducts([]);
                    setProductsPagination({
                        nextCursor: null,
                        prevCursor: null,
                        hasMore: false,
                        limit: 12
                    });
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar productos del vendedor:', err);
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
    }, [id, productsSortBy, productsCursor]);

    const handlePeriodChange = (nextPeriodQuery) => {
        startTransition(() => {
            setPeriodQuery(nextPeriodQuery);
        });
    };

    const handleProductSortChange = (event) => {
        const nextSort = event.target.value;
        startTransition(() => {
            setProductsSortBy(nextSort);
            setProductsCursor(null);
        });
    };

    const handlePrevProducts = () => {
        if (!productsPagination.prevCursor) return;
        startTransition(() => {
            setProductsCursor(productsPagination.prevCursor);
        });
    };

    const handleNextProducts = () => {
        if (!productsPagination.nextCursor) return;
        startTransition(() => {
            setProductsCursor(productsPagination.nextCursor);
        });
    };

    const pageTitle = seller?.name
        ? `${seller.name} — Vendedor Dropi | TrendFinder`
        : 'Detalle de Vendedor — TrendFinder';

    if (loadingSeller && !seller) {
        return (
            <>
                <title>{pageTitle}</title>
                <meta
                    name="description"
                    content="Perfil comercial, métricas de ventas y catálogo de productos del vendedor en Dropi."
                />
                <div className={styles.pageContent}>
                    <SkeletonLoader
                        variant="card"
                        count={3}
                        ariaLabel="Cargando información del vendedor..."
                    />
                </div>
            </>
        );
    }

    if ((sellerError || !seller) && !seller) {
        return (
            <>
                <title>Vendedor no encontrado — TrendFinder</title>
                <meta name="description" content="No se encontraron datos disponibles para este vendedor." />
                <div className={styles.errorContainer}>
                    <h2>Error</h2>
                    <p>{sellerError || 'No se encontraron datos para este vendedor.'}</p>
                    <Link to="/sellers" className={styles.backBtn}>
                        <FiArrowLeft aria-hidden="true" /> Volver a Vendedores
                    </Link>
                </div>
            </>
        );
    }

    const hasProductPagination = Boolean(productsPagination.prevCursor || productsPagination.nextCursor);

    return (
        <>
            <title>{pageTitle}</title>
            <meta
                name="description"
                content={`Catálogo de productos, stock e historial de unidades vendidas de ${seller.name}.`}
            />

            <div className={styles.pageContent}>
                <div className={styles.topBar}>
                    <Link to="/sellers" className={styles.backBtn}>
                        <FiArrowLeft aria-hidden="true" /> Volver a Vendedores
                    </Link>
                    <PeriodFilter
                        onChange={handlePeriodChange}
                        selectAriaLabel="Periodo de métricas del vendedor"
                    />
                </div>

                <section className={styles.profileCard} aria-label="Perfil del vendedor">
                    <div className={styles.badges}>
                        <StatusBadge status="info" label={seller.country} />
                        <StatusBadge status="neutral" label={`Dropi ID: ${seller.dropiId}`} />
                        <StatusBadge
                            status={resolveBadgeStatus(seller.badge)}
                            label={seller.badge || 'Estándar'}
                        />
                        {seller.planName && <StatusBadge status="neutral" label={seller.planName} />}
                    </div>

                    <div className={styles.identityBlock}>
                        <h1 className={styles.sellerName}>{seller.name}</h1>
                        <p className={styles.storeName}>
                            {seller.storeName
                                ? `Tienda: ${seller.storeName}`
                                : 'Sin nombre de tienda registrado'}
                        </p>
                    </div>
                </section>

                <section className={styles.kpiGrid} aria-label="Métricas del vendedor">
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
                </section>

                <section className={styles.catalogSection} aria-label="Catálogo del vendedor">
                    <div className={styles.catalogHeader}>
                        <div>
                            <h2 className={styles.catalogTitle}>Catálogo del Vendedor</h2>
                            <p className={styles.catalogSubtitle}>
                                Productos publicados por este proveedor en Dropi.
                            </p>
                        </div>
                        <CustomSelect
                            label="Ordenar productos"
                            value={productsSortBy}
                            onChange={handleProductSortChange}
                            options={PRODUCT_SORT_OPTIONS}
                            className={styles.sortSelect}
                        />
                    </div>

                    {loadingProducts ? (
                        <SkeletonLoader
                            variant="card"
                            count={4}
                            ariaLabel="Cargando productos del vendedor..."
                        />
                    ) : products.length > 0 ? (
                        <>
                            <div className={styles.productsGrid}>
                                {products.map((product) => (
                                    <ProductCard
                                        key={product.productId}
                                        product={product}
                                        variant="compact"
                                    />
                                ))}
                            </div>

                            {hasProductPagination && (
                                <div className={styles.pagination}>
                                    <CustomButton
                                        variant="secondary"
                                        size="sm"
                                        onClick={handlePrevProducts}
                                        disabled={!productsPagination.prevCursor || loadingProducts}
                                        aria-label="Página anterior de productos"
                                    >
                                        <FiChevronLeft aria-hidden="true" /> Anterior
                                    </CustomButton>
                                    <CustomButton
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleNextProducts}
                                        disabled={!productsPagination.nextCursor || loadingProducts}
                                        aria-label="Página siguiente de productos"
                                    >
                                        Siguiente <FiChevronRight aria-hidden="true" />
                                    </CustomButton>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className={styles.emptyCatalog}>
                            Este vendedor no tiene productos activos registrados en el catálogo.
                        </div>
                    )}
                </section>
            </div>
        </>
    );
}

export default SellerDetails;
