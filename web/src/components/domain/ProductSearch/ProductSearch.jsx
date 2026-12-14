import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import {
    FiAlertCircle,
    FiChevronLeft,
    FiChevronRight,
    FiFilter,
    FiPackage,
    FiSearch,
    FiX
} from 'react-icons/fi';
import CustomButton from '../../ui/CustomButton/CustomButton.jsx';
import CustomSelect from '../../ui/CustomSelect/CustomSelect.jsx';
import StatusBadge from '../../ui/StatusBadge/StatusBadge.jsx';
import ProductCard from '../ProductCard/ProductCard.jsx';
import SearchBar from '../SearchBar/SearchBar.jsx';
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
    nextCursor: null,
    prevCursor: null,
    hasMore: false,
    limit: 12
};

const INITIAL_SEARCH_STATE = {
    hasSearched: false,
    activeQuery: '',
    cursor: null,
    results: [],
    pagination: EMPTY_PAGINATION,
    errorMessage: ''
};

/**
 * Buscador reactivo de productos por nombre o Dropi ID con filtros de país, orden y paginación por cursor.
 * @param {Object} props - Propiedades del buscador.
 * @param {Object|null} [props.financialParams=null] - Parámetros financieros activos para recalcular precios.
 */
const ProductSearch = ({ financialParams = null }) => {
    const [query, setQuery] = useState('');
    const [country, setCountry] = useState('');
    const [sortBy, setSortBy] = useState('recent');

    const resultsRef = useRef(null);
    const abortControllerRef = useRef(null);
    const isFirstFinancialEffectRef = useRef(true);
    const latestSearchContextRef = useRef({
        hasSearched: false,
        activeQuery: '',
        country: '',
        sortBy: 'recent',
        cursor: null
    });

    const [searchState, dispatchSearch, isPending] = useActionState(async (prevState, payload) => {
        if (payload?.type === 'close') {
            abortControllerRef.current?.abort();
            return INITIAL_SEARCH_STATE;
        }

        if (payload?.type === 'clearError') {
            return { ...prevState, errorMessage: '' };
        }

        const targetQuery = payload?.query ?? '';
        const targetCountry = payload?.country ?? '';
        const targetSort = payload?.sortBy ?? 'recent';
        const targetCursor = payload?.cursor ?? null;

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
                cursor: targetCursor || undefined,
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
                    cursor: targetCursor,
                    results: response.data || [],
                    pagination: response.pagination || EMPTY_PAGINATION,
                    errorMessage: ''
                };
            }

            return {
                hasSearched: true,
                activeQuery: trimmed,
                cursor: targetCursor,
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
                cursor: targetCursor,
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
            cursor: searchState.cursor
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
            cursor: currentCursor
        } = latestSearchContextRef.current;

        if (isActiveSearch && currentQuery.trim().length >= 2) {
            startTransition(() => {
                dispatchSearch({
                    query: currentQuery,
                    country: currentCountry,
                    sortBy: currentSort,
                    cursor: currentCursor
                });
            });
        }
    }, [financialParams, dispatchSearch]);

    const handleQueryChange = (nextQuery) => {
        setQuery(nextQuery);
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

    const handleSearchSubmit = (trimmedQuery) => {
        startTransition(() => {
            dispatchSearch({
                query: trimmedQuery,
                country,
                sortBy,
                cursor: null
            });
        });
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
                dispatchSearch({ query, country: nextCountry, sortBy, cursor: null });
            });
        }
    };

    const handleSortChange = (event) => {
        const nextSort = event.target.value;
        setSortBy(nextSort);
        if (searchState.hasSearched && query.trim().length >= 2) {
            startTransition(() => {
                dispatchSearch({ query, country, sortBy: nextSort, cursor: null });
            });
        }
    };

    const handleCursorChange = (nextCursor) => {
        if (!nextCursor) return;
        startTransition(() => {
            dispatchSearch({
                query: searchState.activeQuery,
                country,
                sortBy,
                cursor: nextCursor
            });
        });
        if (resultsRef.current) {
            resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const { hasSearched, activeQuery, results, pagination, errorMessage } = searchState;
    const hasPaginationControls = Boolean(pagination.prevCursor || pagination.nextCursor);

    return (
        <section className={styles.searchSection} aria-label="Buscador de productos">
            <div className={styles.searchHeader}>
                <FiSearch className={styles.icon} aria-hidden="true" />
                <h2>Buscador de Productos</h2>
            </div>

            <div className={styles.searchCard}>
                <SearchBar
                    value={query}
                    onChange={handleQueryChange}
                    onSubmit={handleSearchSubmit}
                    onClear={handleClear}
                    placeholder="Buscar por nombre (ej. cepillo, reloj, audífonos) o Dropi ID..."
                    ariaLabel="Término de búsqueda de producto"
                    loading={isPending}
                    externalError={errorMessage}
                >
                    <div className={styles.filtersRow}>
                        <CustomSelect
                            label="País"
                            icon={<FiFilter aria-hidden="true" />}
                            value={country}
                            onChange={handleCountryChange}
                            options={SUPPORTED_COUNTRIES}
                            className={styles.filterSelect}
                        />
                        <CustomSelect
                            label="Ordenar"
                            value={sortBy}
                            onChange={handleSortChange}
                            options={SORT_OPTIONS}
                            className={styles.filterSelect}
                        />
                    </div>
                </SearchBar>
            </div>

            {hasSearched && (
                <div ref={resultsRef} className={styles.resultsContainer}>
                    <div className={styles.resultsHeader}>
                        <div className={styles.resultsSummary}>
                            <FiPackage className={styles.icon} aria-hidden="true" />
                            <h3>Resultados para &ldquo;{activeQuery}&rdquo;</h3>
                            <StatusBadge
                                status="info"
                                label={`${results.length} ${
                                    results.length === 1 ? 'producto' : 'productos'
                                } en vista`}
                            />
                        </div>
                        <CustomButton
                            variant="secondary"
                            size="sm"
                            onClick={handleCloseResults}
                            title="Cerrar resultados de búsqueda"
                        >
                            <FiX aria-hidden="true" /> Cerrar Resultados
                        </CustomButton>
                    </div>

                    {isPending ? (
                        <div className={styles.loader} role="status">
                            Buscando coincidencias en el catálogo...
                        </div>
                    ) : results.length > 0 ? (
                        <>
                            <div className={styles.grid}>
                                {results.map((product) => (
                                    <ProductCard
                                        key={product.productId}
                                        product={product}
                                        variant="detailed"
                                    />
                                ))}
                            </div>

                            {hasPaginationControls && (
                                <div className={styles.pagination}>
                                    <CustomButton
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => handleCursorChange(pagination.prevCursor)}
                                        disabled={!pagination.prevCursor || isPending}
                                        aria-label="Página anterior"
                                    >
                                        <FiChevronLeft aria-hidden="true" /> Anterior
                                    </CustomButton>
                                    <CustomButton
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => handleCursorChange(pagination.nextCursor)}
                                        disabled={!pagination.nextCursor || isPending}
                                        aria-label="Página siguiente"
                                    >
                                        Siguiente <FiChevronRight aria-hidden="true" />
                                    </CustomButton>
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
