import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiClock, FiPackage, FiTrendingUp, FiUsers } from 'react-icons/fi';
import { useAppShell, useAppShellHeader } from '../../components/layout/AppShell/AppShellContext.js';
import SkeletonLoader from '../../components/ui/SkeletonLoader/SkeletonLoader.jsx';
import StatusBadge from '../../components/ui/StatusBadge/StatusBadge.jsx';
import ProductCard from '../../components/domain/ProductCard/ProductCard.jsx';
import { getLatestProducts } from '../../services/trendFinder.js';
import styles from './Home.module.css';

/**
 * Vista principal del Dashboard TrendFinder con accesos rápidos a Productos y Vendedores,
 * y el carrusel horizontal de últimos ingresos del catálogo Dropi.
 */
function Home() {
    const { scrollMainToTop } = useAppShell();
    useAppShellHeader({
        title: 'Dashboard',
        subtitle: 'Inteligencia de mercado y rentabilidad Dropi en tiempo real'
    });

    const [latestProducts, setLatestProducts] = useState([]);
    const [loadingLatest, setLoadingLatest] = useState(true);

    useEffect(() => {
        scrollMainToTop();
    }, [scrollMainToTop]);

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

    return (
        <>
            <title>TrendFinder — Dashboard</title>
            <meta
                name="description"
                content="Descubre los productos ganadores con mejor DropScore, rentabilidad COD/Prepago y vendedores destacados del catálogo Dropi."
            />

            <div className={styles.pageContent}>
                <header className={styles.hero}>
                    <div className={styles.heroCopy}>
                        <div className={styles.heroBadgeRow}>
                            <StatusBadge
                                status="info"
                                icon={<FiTrendingUp aria-hidden="true" />}
                                label="DropScore Activo"
                            />
                        </div>
                        <h1 className={styles.heroTitle}>TrendFinder Dashboard</h1>
                        <p className={styles.heroSubtitle}>
                            Explora productos ganadores, simula márgenes COD/Prepago y analiza proveedores en
                            tiempo real.
                        </p>
                    </div>
                    <div className={styles.heroActions}>
                        <Link to="/products" className={styles.primaryCta}>
                            <FiPackage aria-hidden="true" /> Explorar Productos
                        </Link>
                        <Link to="/sellers" className={styles.secondaryCta}>
                            <FiUsers aria-hidden="true" /> Ver Vendedores
                        </Link>
                    </div>
                </header>

                {/* Carrusel horizontal de últimos ingresos */}
                <section className={styles.section} aria-label="Últimos productos">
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
                                    <ProductCard
                                        key={product.productId || index}
                                        product={product}
                                        variant="compact"
                                        className={styles.carouselCard}
                                    />
                                ))}
                                {latestProducts.length === 0 && (
                                    <p className={styles.emptyText}>No hay productos recientes.</p>
                                )}
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </>
    );
}

export default Home;
