import { FiMenu } from 'react-icons/fi';
import CustomButton from '../../ui/CustomButton/CustomButton.jsx';
import StatusBadge from '../../ui/StatusBadge/StatusBadge.jsx';
import styles from './Header.module.css';

/**
 * Cabecera administrativa Soft-UI con botón de menú móvil, título contextual y estado en vivo.
 * @param {object} props
 * @param {import('react').ReactNode} [props.title] - Título contextual de la vista actual.
 * @param {import('react').ReactNode} [props.subtitle] - Subtítulo o ruta de contexto opcional.
 * @param {import('react').ReactNode} [props.actions] - Controles adicionales alineados a la derecha.
 * @param {() => void} props.onOpenMenu - Manejador para abrir el cajón lateral en móvil.
 * @param {boolean} props.isMenuOpen - Indica si el cajón lateral móvil está abierto.
 * @param {string} props.sidebarId - Identificador del elemento lateral controlado.
 */
function Header({ title, subtitle, actions, onOpenMenu, isMenuOpen, sidebarId }) {
    return (
        <header className={styles.header}>
            <div className={styles.left}>
                <CustomButton
                    variant="icon"
                    className={styles.menuButton}
                    aria-label="Abrir menú de navegación"
                    aria-expanded={isMenuOpen}
                    aria-controls={sidebarId}
                    onClick={onOpenMenu}
                >
                    <FiMenu aria-hidden="true" />
                </CustomButton>

                {(title || subtitle) && (
                    <div className={styles.titleGroup}>
                        {title && <span className={styles.title}>{title}</span>}
                        {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
                    </div>
                )}
            </div>

            <div className={styles.right}>
                {actions}
                <StatusBadge status="success" dot label="Catálogo Dropi en vivo" />
            </div>
        </header>
    );
}

export default Header;
