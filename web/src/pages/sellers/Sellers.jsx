import { startTransition, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAward, FiFilter, FiUsers } from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import CustomSelect from '../../components/ui/CustomSelect/CustomSelect.jsx';
import DataTable from '../../components/ui/DataTable/DataTable.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import PeriodFilter from '../../components/domain/PeriodFilter/PeriodFilter.jsx';
import SearchBar from '../../components/domain/SearchBar/SearchBar.jsx';
import { getSellers } from '../../services/trendFinder.js';
import { COUNTRY_OPTIONS, resolveSellerBadgeStatus } from '../../utils/catalogConstants.js';
import styles from './Sellers.module.css';

const BADGE_OPTIONS = [
    { value: '', label: 'Todos' },
    { value: 'PREMIUM', label: 'PREMIUM' },
    { value: 'VERIFICADO', label: 'VERIFICADO' }
];

const SORT_OPTIONS = [
    { value: 'sales_desc', label: 'Más ventas' },
    { value: 'products_desc', label: 'Más productos' },
    { value: 'stock_desc', label: 'Mayor stock' },
    { value: 'name_asc', label: 'Nombre A-Z' }
];

/**
 * Vista de directorio y ranking de vendedores Dropi con filtros, periodo y paginación por cursor.
 */
function Sellers() {
    const navigate = useNavigate();
    const { scrollMainToTop } = useAppShell();
    useAppShellHeader({
        title: 'Vendedores Dropi',
        subtitle: 'Directorio de proveedores por ventas, catálogo y stock disponible'
    });

    const [draftQuery, setDraftQuery] = useState('');
    const [activeQuery, setActiveQuery] = useState('');
    const [periodQuery, setPeriodQuery] = useState({
        days: 7,
        startDate: null,
        endDate: null
    });
    const [country, setCountry] = useState('');
    const [badge, setBadge] = useState('');
    const [sortBy, setSortBy] = useState('sales_desc');
    const [cursor, setCursor] = useState(null);

    const [sellers, setSellers] = useState([]);
    const [pagination, setPagination] = useState({
        nextCursor: null,
        prevCursor: null,
        hasMore: false,
        limit: 10
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        scrollMainToTop();
    }, [scrollMainToTop]);

    useEffect(() => {
        const controller = new AbortController();

        const fetchSellers = async () => {
            setLoading(true);
            setError('');
            try {
                const isCustomRange = Boolean(periodQuery.startDate && periodQuery.endDate);
                const response = await getSellers({
                    ...(isCustomRange
                        ? {
                              startDate: periodQuery.startDate,
                              endDate: periodQuery.endDate
                          }
                        : { days: periodQuery.days }),
                    country: country || undefined,
                    badge: badge || undefined,
                    q: activeQuery || undefined,
                    sortBy,
                    cursor: cursor || undefined,
                    limit: 10,
                    signal: controller.signal
                });

                if (controller.signal.aborted) {
                    return;
                }

                if (response && response.success) {
                    setSellers(Array.isArray(response.data) ? response.data : []);
                    setPagination(
                        response.pagination || {
                            nextCursor: null,
                            prevCursor: null,
                            hasMore: false,
                            limit: 10
                        }
                    );
                } else {
                    setSellers([]);
                    setPagination({ nextCursor: null, prevCursor: null, hasMore: false, limit: 10 });
                    setError('No se pudo cargar el listado de vendedores.');
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    console.error('Error al cargar vendedores:', err);
                    setSellers([]);
                    setError('Error de conexión al consultar los vendedores.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchSellers();
        return () => controller.abort();
    }, [periodQuery, country, badge, activeQuery, sortBy, cursor]);

    const handleSearchSubmit = (trimmedQuery) => {
        startTransition(() => {
            setActiveQuery(trimmedQuery);
            setCursor(null);
        });
    };

    const handleClearSearch = () => {
        startTransition(() => {
            setDraftQuery('');
            setActiveQuery('');
            setCursor(null);
        });
    };

    const handlePeriodChange = (nextPeriodQuery) => {
        startTransition(() => {
            setPeriodQuery(nextPeriodQuery);
            setCursor(null);
        });
    };

    const handleCountryChange = (event) => {
        const nextCountry = event.target.value;
        startTransition(() => {
            setCountry(nextCountry);
            setCursor(null);
        });
    };

    const handleBadgeChange = (event) => {
        const nextBadge = event.target.value;
        startTransition(() => {
            setBadge(nextBadge);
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

    const handlePrevPage = () => {
        if (!pagination.prevCursor) return;
        startTransition(() => {
            setCursor(pagination.prevCursor);
        });
    };

    const handleNextPage = () => {
        if (!pagination.nextCursor) return;
        startTransition(() => {
            setCursor(pagination.nextCursor);
        });
    };

    const columns = [
        {
            key: 'seller',
            header: 'Vendedor',
            className: styles.sellerCell,
            render: (seller) => (
                <div className={styles.sellerInfo}>
                    <span className={styles.sellerName}>{seller.name}</span>
                    <span className={styles.sellerStore}>
                        {seller.storeName ? `Tienda: ${seller.storeName}` : 'Sin nombre de tienda'}
                    </span>
                    <span className={styles.sellerMeta}>
                        Dropi ID: {seller.dropiId} · {seller.country}
                    </span>
                </div>
            )
        },
        {
            key: 'badge',
            header: 'Insignia',
            render: (seller) => (
                <StatusBadge
                    status={resolveSellerBadgeStatus(seller.badge)}
                    label={seller.badge || 'Estándar'}
                />
            )
        },
        {
            key: 'productCount',
            header: 'Productos',
            render: (seller) => (
                <span className={styles.metricValue}>
                    {(Number(seller.productCount) || 0).toLocaleString()}
                </span>
            )
        },
        {
            key: 'totalStock',
            header: 'Stock Total',
            render: (seller) => (
                <span className={styles.metricValue}>
                    {(Number(seller.totalStock) || 0).toLocaleString()}
                </span>
            )
        },
        {
            key: 'totalUnitsSold',
            header: 'Unidades Vendidas',
            render: (seller) => (
                <span className={styles.salesPill}>
                    {(Number(seller.totalUnitsSold) || 0).toLocaleString()} uds.
                </span>
            )
        }
    ];

    const subtitleText = activeQuery
        ? `Filtrado por "${activeQuery}"`
        : periodQuery.startDate && periodQuery.endDate
          ? `Periodo personalizado: ${periodQuery.startDate} a ${periodQuery.endDate}`
          : `Métricas agregadas de los últimos ${periodQuery.days} días`;

    return (
        <>
            <title>Vendedores Dropi — TrendFinder</title>
            <meta
                name="description"
                content="Explora el directorio de vendedores y proveedores Dropi por ventas, stock, insignias y catálogo disponible."
            />

            <div className={styles.pageContent}>
                <header className={styles.hero}>
                    <div className={styles.heroCopy}>
                        <h1 className={styles.heroTitle}>Vendedores Dropi</h1>
                        <p className={styles.heroSubtitle}>
                            Analiza proveedores por volumen real de ventas, inventario disponible e insignias.
                        </p>
                    </div>
                    <StatusBadge
                        status="info"
                        icon={<FiUsers aria-hidden="true" />}
                        label="Catálogo de Proveedores"
                    />
                </header>

                <section className={styles.filtersCard} aria-label="Filtros de vendedores">
                    <SearchBar
                        value={draftQuery}
                        onChange={setDraftQuery}
                        onSubmit={handleSearchSubmit}
                        onClear={handleClearSearch}
                        allowEmpty
                        loading={loading}
                        placeholder="Buscar vendedor por nombre, tienda o Dropi ID..."
                        ariaLabel="Buscar vendedor"
                    />
                    <div className={styles.filtersGrid}>
                        <PeriodFilter
                            label="Periodo"
                            onChange={handlePeriodChange}
                            className={styles.periodControl}
                        />
                        <CustomSelect
                            label="País"
                            icon={<FiFilter aria-hidden="true" />}
                            value={country}
                            onChange={handleCountryChange}
                            options={COUNTRY_OPTIONS}
                            className={styles.filterField}
                        />
                        <CustomSelect
                            label="Insignia"
                            icon={<FiAward aria-hidden="true" />}
                            value={badge}
                            onChange={handleBadgeChange}
                            options={BADGE_OPTIONS}
                            className={styles.filterField}
                        />
                        <CustomSelect
                            label="Ordenar"
                            value={sortBy}
                            onChange={handleSortChange}
                            options={SORT_OPTIONS}
                            className={styles.filterField}
                        />
                    </div>
                </section>

                {error && (
                    <div className={styles.errorBanner} role="alert">
                        {error}
                    </div>
                )}

                <DataTable
                    title="Directorio de Vendedores"
                    subtitle={subtitleText}
                    columns={columns}
                    data={sellers}
                    getRowKey={(seller) => seller.id}
                    onRowClick={(seller) => {
                        const params = new URLSearchParams({ sellerId: String(seller.id) });
                        if (periodQuery.startDate && periodQuery.endDate) {
                            params.set('startDate', periodQuery.startDate);
                            params.set('endDate', periodQuery.endDate);
                        } else if (periodQuery.days) {
                            params.set('days', String(periodQuery.days));
                        }
                        navigate(`/products?${params.toString()}`);
                    }}
                    loading={loading}
                    emptyMessage="No se encontraron vendedores con los filtros seleccionados."
                    ariaLabel="Directorio de vendedores"
                    pagination={{
                        prevDisabled: !pagination.prevCursor,
                        nextDisabled: !pagination.nextCursor,
                        onPrev: handlePrevPage,
                        onNext: handleNextPage,
                        info: `${sellers.length} ${sellers.length === 1 ? 'vendedor' : 'vendedores'} en vista`
                    }}
                />
            </div>
        </>
    );
}

export default Sellers;
