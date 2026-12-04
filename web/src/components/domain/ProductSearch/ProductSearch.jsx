import { startTransition, useActionState, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    FiAlertCircle,
    FiChevronLeft,
    FiChevronRight,
    FiCreditCard,
    FiEye,
    FiFilter,
    FiMapPin,
    FiPackage,
    FiSearch,
    FiTruck,
    FiX
} from 'react-icons/fi';
import ProductImage from '../../ui/ProductImage/ProductImage.jsx';
import { searchProducts } from '../../../services/trendFinder.js';
import styles from './ProductSearch.module.css';

const SUPPORTED_COUNTRIES = [
    { value: '', label: 'Todos los países' },
    { value: 'Colombia', label: 'Colombia' },
    { value: 'Chile', label: 'Chile' },
    { value: 'México', label: 'México' },
    { value: 'Panamá', label: 'Panamá' },
    { value: 'Ecuador', label: 'Ecuador' },
    { value: 'Perú', label: 'Perú' },
    { value: 'España', label: 'España' }
];

const SORT_OPTIONS = [
    { value: 'recent', label: 'Más recientes' },
    { value: 'oldest', label: 'Más antiguos' },
    { value: 'price_asc', label: 'Menor precio' },
    { value: 'price_desc', label: 'Mayor precio' },
    { value: 'name_asc', label: 'Nombre (A-Z)' },
    { value: 'name_desc', label: 'Nombre (Z-A)' }
];

const EMPTY_PAGINATION = {
    totalMatches: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false
};

const INITIAL_SEARCH_STATE = {
    hasSearched: false,
    activeQuery: '',
    page: 1,
    results: [],
    pagination: EMPTY_PAGINATION,
    errorMessage: ''
};

/**
 * Buscador reactivo de productos por nombre o Dropi ID con filtros de país, orden y paginación.
 * @param {Object} props - Propiedades del buscador.
 * @param {Object|null} [props.financialParams=null] - Parámetros financieros activos para recalcular precios.
 */
const ProductSearch = ({ financialParams = null }) => {
    const [query, setQuery] = useState('');
    const [country, setCountry] = useState('');
    const [sortBy, setSortBy] = useState('recent');

    const baseId = useId();
    const searchInputId = `${baseId}-query`;
    const countrySelectId = `${baseId}-country`;
    const sortSelectId = `${baseId}-sort`;

    const resultsRef = useRef(null);
    const abortControllerRef = useRef(null);
    const isFirstFinancialEffectRef = useRef(true);
    const latestSearchContextRef = useRef({
        hasSearched: false,
        activeQuery: '',
        country: '',
        sortBy: 'recent',
        page: 1
    });

    const [searchState, dispatchSearch, isPending] = useActionState(async (prevState, payload) => {
        if (payload?.type === 'close') {
            abortControllerRef.current?.abort();
            return INITIAL_SEARCH_STATE;
        }

        if (payload?.type === 'clearError') {
            return { ...prevState, errorMessage: '' };
        }

        const isFormSubmit = payload instanceof FormData;
        const targetQuery = isFormSubmit ? String(payload.get('query') ?? query) : payload.query;
        const targetCountry = isFormSubmit ? String(payload.get('country') ?? country) : payload.country;
        const targetSort = isFormSubmit ? String(payload.get('sortBy') ?? sortBy) : payload.sortBy;
        const targetPage = isFormSubmit ? 1 : payload.page;

        const trimmed = targetQuery.trim();
        if (trimmed.length < 2) {
            return {
                ...prevState,
                errorMessage: 'Ingresa al menos 2 caracteres para realizar la búsqueda.'
            };
        }

        abortControllerRef.current?.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
            const response = await searchProducts(trimmed, {
                country: targetCountry || undefined,
                page: targetPage,
                limit: 12,
                sortBy: targetSort,
                financialParams,
                signal: controller.signal
            });

            if (controller.signal.aborted) {
                return prevState;
            }

            if (response && response.success) {
                return {
                    hasSearched: true,
                    activeQuery: trimmed,
                    page: targetPage,
                    results: response.data || [],
                    pagination: response.pagination || EMPTY_PAGINATION,
                    errorMessage: ''
                };
            }

            return {
                hasSearched: true,
                activeQuery: trimmed,
                page: targetPage,
                results: [],
                pagination: EMPTY_PAGINATION,
                errorMessage: response?.error || ''
            };
        } catch (err) {
            if (controller.signal.aborted) {
                return prevState;
            }
            console.error('Error al ejecutar la búsqueda de productos:', err);
            return {
                ...prevState,
                hasSearched: true,
                activeQuery: trimmed,
                page: targetPage,
                results: [],
                pagination: EMPTY_PAGINATION,
                errorMessage: 'Error al realizar la búsqueda. Por favor intenta de nuevo.'
            };
        }
    }, INITIAL_SEARCH_STATE);

    useEffect(() => {
        latestSearchContextRef.current = {
            hasSearched: searchState.hasSearched,
            activeQuery: searchState.activeQuery,
            country,
            sortBy,
            page: searchState.page
        };
    });

    useEffect(() => {
        if (isFirstFinancialEffectRef.current) {
            isFirstFinancialEffectRef.current = false;
            return;
        }

        const {
            hasSearched: isActiveSearch,
            activeQuery: currentQuery,
            country: currentCountry,
            sortBy: currentSort,
            page: currentPage
        } = latestSearchContextRef.current;

        if (isActiveSearch && currentQuery.trim().length >= 2) {
            startTransition(() => {
                dispatchSearch({
                    query: currentQuery,
                    country: currentCountry,
                    sortBy: currentSort,
                    page: currentPage
                });
            });
        }
    }, [financialParams, dispatchSearch]);

    const handleQueryChange = (event) => {
        setQuery(event.target.value);
        if (searchState.errorMessage) {
            startTransition(() => {
                dispatchSearch({ type: 'clearError' });
            });
        }
    };

    const handleClear = () => {
        setQuery('');
        if (searchState.errorMessage) {
            startTransition(() => {
                dispatchSearch({ type: 'clearError' });
            });
        }
    };

    const handleCloseResults = () => {
        startTransition(() => {
            dispatchSearch({ type: 'close' });
        });
    };

    const handleCountryChange = (event) => {
        const nextCountry = event.target.value;
        setCountry(nextCountry);
        if (searchState.hasSearched && query.trim().length >= 2) {
            startTransition(() => {
                dispatchSearch({ query, country: nextCountry, sortBy, page: 1 });
            });
        }
    };

    const handleSortChange = (event) => {
        const nextSort = event.target.value;
        setSortBy(nextSort);
        if (searchState.hasSearched && query.trim().length >= 2) {
            startTransition(() => {
                dispatchSearch({ query, country, sortBy: nextSort, page: 1 });
            });
        }
    };

    const handlePageChange = (nextPage) => {
        startTransition(() => {
            dispatchSearch({ query: searchState.activeQuery, country, sortBy, page: nextPage });
        });
        if (resultsRef.current) {
            resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const { hasSearched, activeQuery, page, results, pagination, errorMessage } = searchState;

    return (
        <section className={styles.searchSection} aria-label="Buscador de productos">
            <div className={styles.searchHeader}>
                <FiSearch className={styles.icon} aria-hidden="true" />
                <h2>Buscador de Productos</h2>
            </div>

            <div className={styles.searchCard}>
                <form className={styles.form} role="search" action={dispatchSearch}>
                    <div className={styles.inputRow}>
                        <div className={styles.inputWrapper}>
                            <FiSearch className={styles.searchIcon} aria-hidden="true" />
                            <input
                                id={searchInputId}
                                name="query"
                                type="search"
                                className={styles.input}
                                placeholder="Buscar por nombre (ej. cepillo, reloj, audífonos) o Dropi ID..."
                                value={query}
                                onChange={handleQueryChange}
                                aria-label="Término de búsqueda de producto"
                            />
                            {query && (
                                <button
                                    type="button"
                                    className={styles.clearBtn}
                                    onClick={handleClear}
                                    title="Limpiar texto"
                                    aria-label="Limpiar texto"
                                >
                                    <FiX aria-hidden="true" />
                                </button>
                            )}
                        </div>

                        <button
                            type="submit"
                            className={styles.submitBtn}
                            disabled={isPending || query.trim().length < 2}
                        >
                            <FiSearch aria-hidden="true" />
                            {isPending ? 'Buscando...' : 'Buscar'}
                        </button>
                    </div>

                    <div className={styles.filtersRow}>
                        <div className={styles.filterGroup}>
                            <label htmlFor={countrySelectId} className={styles.filterLabel}>
                                <FiFilter aria-hidden="true" /> País:
                            </label>
                            <select
                                id={countrySelectId}
                                name="country"
                                className={styles.select}
                                value={country}
                                onChange={handleCountryChange}
                            >
                                {SUPPORTED_COUNTRIES.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {c.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className={styles.filterGroup}>
                            <label htmlFor={sortSelectId} className={styles.filterLabel}>
                                Ordenar:
                            </label>
                            <select
                                id={sortSelectId}
                                name="sortBy"
                                className={styles.select}
                                value={sortBy}
                                onChange={handleSortChange}
                            >
                                {SORT_OPTIONS.map((s) => (
                                    <option key={s.value} value={s.value}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {errorMessage && (
                            <p className={styles.hintText} role="alert">
                                <FiAlertCircle aria-hidden="true" /> {errorMessage}
                            </p>
                        )}
                    </div>
                </form>
            </div>

            {hasSearched && (
                <div ref={resultsRef} className={styles.resultsContainer}>
                    <div className={styles.resultsHeader}>
                        <div className={styles.resultsSummary}>
                            <FiPackage className={styles.icon} aria-hidden="true" />
                            <h3>Resultados para &ldquo;{activeQuery}&rdquo;</h3>
                            <span className={styles.badgeMatches}>
                                {pagination.totalMatches}{' '}
                                {pagination.totalMatches === 1 ? 'producto' : 'productos'}
                            </span>
                        </div>
                        <button
                            type="button"
                            className={styles.closeResultsBtn}
                            onClick={handleCloseResults}
                            title="Cerrar resultados de búsqueda"
                        >
                            <FiX aria-hidden="true" /> Cerrar Resultados
                        </button>
                    </div>

                    {isPending ? (
                        <div className={styles.loader} role="status">
                            Buscando coincidencias en el catálogo...
                        </div>
                    ) : results.length > 0 ? (
                        <>
                            <div className={styles.grid}>
                                {results.map((product) => {
                                    const stockQty = product.stock || 0;
                                    const isOutOfStock = stockQty === 0;
                                    const isLowStock = stockQty > 0 && stockQty <= 50;

                                    return (
                                        <Link
                                            to={`/product/${product.productId}`}
                                            key={product.productId}
                                            className={styles.productCard}
                                        >
                                            <div className={styles.cardImageWrapper}>
                                                <ProductImage
                                                    src={product.image}
                                                    alt={product.name}
                                                    size="md"
                                                    className={styles.cardImage}
                                                />
                                            </div>
                                            <div className={styles.cardBody}>
                                                <h4 className={styles.cardTitle} title={product.name}>
                                                    {product.name}
                                                </h4>

                                                <div className={styles.cardTags}>
                                                    {product.country && (
                                                        <span className={styles.countryTag}>
                                                            <FiMapPin aria-hidden="true" /> {product.country}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={`${styles.stockTag} ${
                                                            isOutOfStock
                                                                ? styles.stockOut
                                                                : isLowStock
                                                                  ? styles.stockLow
                                                                  : styles.stockGood
                                                        }`}
                                                    >
                                                        {isOutOfStock ? 'Sin stock' : `Stock: ${stockQty}`}
                                                    </span>
                                                </div>

                                                <div className={styles.financialBlock}>
                                                    <div className={styles.financialRow}>
                                                        <span className={styles.financialLabel}>Costo:</span>
                                                        <span className={styles.financialVal}>
                                                            {product.price}
                                                        </span>
                                                    </div>
                                                    <div className={styles.financialRow}>
                                                        <span className={styles.financialLabel}>
                                                            <FiTruck aria-hidden="true" /> Sug. COD:
                                                        </span>
                                                        <span className={styles.financialVal}>
                                                            {product.suggestedPriceCod}
                                                        </span>
                                                    </div>
                                                    <div className={styles.financialRow}>
                                                        <span className={styles.financialLabel}>
                                                            Ganancia COD:
                                                        </span>
                                                        <span className={styles.profitVal}>
                                                            +{product.unitProfitCod}
                                                        </span>
                                                    </div>
                                                    <div className={styles.financialRow}>
                                                        <span className={styles.financialLabel}>
                                                            <FiCreditCard aria-hidden="true" /> Anticipado:
                                                        </span>
                                                        <span className={styles.financialVal}>
                                                            {product.suggestedPricePrepaid}
                                                        </span>
                                                    </div>
                                                    <div className={styles.financialRow}>
                                                        <span className={styles.financialLabel}>
                                                            Ganancia Ant.:
                                                        </span>
                                                        <span className={styles.profitVal}>
                                                            +{product.unitProfitPrepaid}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className={styles.cardAction}>
                                                    <FiEye aria-hidden="true" /> Ver Análisis y Métricas
                                                </div>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>

                            {pagination.totalPages > 1 && (
                                <div className={styles.pagination}>
                                    <button
                                        type="button"
                                        className={styles.pageBtn}
                                        onClick={() => handlePageChange(page - 1)}
                                        disabled={!pagination.hasPrevPage}
                                        aria-label="Página anterior"
                                    >
                                        <FiChevronLeft aria-hidden="true" /> Anterior
                                    </button>
                                    <span className={styles.pageInfo}>
                                        Página {page} de {pagination.totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        className={styles.pageBtn}
                                        onClick={() => handlePageChange(page + 1)}
                                        disabled={!pagination.hasNextPage}
                                        aria-label="Página siguiente"
                                    >
                                        Siguiente <FiChevronRight aria-hidden="true" />
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className={styles.emptyCard}>
                            <FiAlertCircle className={styles.emptyIcon} aria-hidden="true" />
                            <h4 className={styles.emptyTitle}>No se encontraron productos coincidentes</h4>
                            <p className={styles.emptySubtitle}>
                                No encontramos ningún producto para &ldquo;{activeQuery}&rdquo;
                                {country ? ` en ${country}` : ''}. Intenta con términos más generales o
                                seleccionando otro país.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};

export default ProductSearch;
