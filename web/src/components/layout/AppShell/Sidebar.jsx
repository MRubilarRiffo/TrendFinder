import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FiActivity, FiClock, FiHome, FiSearch, FiTrendingUp, FiUsers, FiX } from 'react-icons/fi';
import CustomButton from '../../ui/CustomButton/CustomButton.jsx';
import { useAppShell } from './AppShellContext.js';
import styles from './Sidebar.module.css';

const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', to: '/', hash: '', icon: FiHome },
    { id: 'search', label: 'Buscar Productos', to: '/#search', hash: '#search', icon: FiSearch },
    { id: 'latest', label: 'Últimos Productos', to: '/#latest', hash: '#latest', icon: FiClock },
    { id: 'trending', label: 'Tendencias', to: '/#trending', hash: '#trending', icon: FiTrendingUp },
    { id: 'sellers', label: 'Vendedores', to: '/sellers', icon: FiUsers }
];

/**
 * Barra lateral Soft-UI con navegación por píldoras y soporte de cajón móvil accesible.
 * @param {object} props
 * @param {string} props.id - Identificador DOM del panel lateral para `aria-controls`.
 * @param {boolean} props.isOpen - Estado de apertura en pantallas móviles.
 * @param {() => void} props.onClose - Callback para cerrar el menú móvil.
 */
function Sidebar({ id, isOpen, onClose }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { scrollMainToTop, scrollMainToSection } = useAppShell();

    const isItemActive = (item) => {
        if (item.to === '/sellers') {
            return location.pathname.startsWith('/sellers');
        }
        if (!item.hash) {
            return location.pathname === '/' && !location.hash;
        }
        return location.pathname === '/' && location.hash === item.hash;
    };

    const handleLinkClick = (event, item) => {
        onClose();
        const isHomeTarget = item.to === '/' || item.to.startsWith('/#');
        if (!isHomeTarget || location.pathname !== '/') {
            return;
        }
        // Evitar el salto nativo de ancla del navegador y desplazar únicamente el contenedor <main>
        event.preventDefault();
        navigate(item.to, { preventScrollReset: true });
        if (item.hash) {
            scrollMainToSection(item.hash.slice(1));
        } else {
            scrollMainToTop();
        }
    };

    return (
        <>
            {isOpen && (
                <button
                    type="button"
                    className={styles.backdrop}
                    aria-label="Cerrar fondo del menú"
                    onClick={onClose}
                    tabIndex={-1}
                />
            )}
            <aside id={id} data-open={isOpen ? 'true' : 'false'} className={styles.sidebar}>
                <div className={styles.brandRow}>
                    <Link to="/" className={styles.brandLink} onClick={onClose}>
                        <span className={styles.brandMark} aria-hidden="true">
                            <FiActivity />
                        </span>
                        <span className={styles.brandText}>TrendFinder</span>
                    </Link>

                    <CustomButton
                        variant="icon"
                        className={styles.closeButton}
                        aria-label="Cerrar menú de navegación"
                        onClick={onClose}
                    >
                        <FiX aria-hidden="true" />
                    </CustomButton>
                </div>

                <nav className={styles.nav} aria-label="Navegación principal">
                    <ul className={styles.navList}>
                        {NAV_ITEMS.map((item) => {
                            const Icon = item.icon;
                            const active = isItemActive(item);
                            const linkClasses = [styles.navLink, active ? styles.navLinkActive : '']
                                .filter(Boolean)
                                .join(' ');

                            return (
                                <li key={item.id}>
                                    <Link
                                        to={item.to}
                                        aria-current={active ? 'page' : undefined}
                                        className={linkClasses}
                                        onClick={(event) => handleLinkClick(event, item)}
                                    >
                                        <Icon className={styles.navIcon} aria-hidden="true" />
                                        <span>{item.label}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </nav>

                <div className={styles.footerNote}>
                    Inteligencia de mercado y DropScore sobre catálogo Dropi Latam &amp; España.
                </div>
            </aside>
        </>
    );
}

export default Sidebar;
