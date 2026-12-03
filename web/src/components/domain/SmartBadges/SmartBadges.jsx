import styles from './SmartBadges.module.css';

/**
 * Insignias pastel Soft-UI que resumen las señales comerciales y de inventario de un producto.
 * @param {Object} props - Banderas de inteligencia del producto.
 * @param {boolean} [props.isBreakout] - Indica si el producto presenta despegue reciente de ventas.
 * @param {boolean} [props.isHighTicket] - Indica si el producto tiene precio/ticket alto.
 * @param {boolean} [props.isDeclining] - Indica tendencia de ventas a la baja.
 * @param {boolean} [props.hasLowStock] - Indica nivel crítico o bajo de inventario.
 */
const SmartBadges = ({ isBreakout, isHighTicket, isDeclining, hasLowStock }) => {
    const activeBadges = [
        isBreakout && { key: 'breakout', label: '🔥 Despegue', className: styles.breakoutBadge },
        isHighTicket && { key: 'highTicket', label: '💎 High Ticket', className: styles.highTicketBadge },
        isDeclining && { key: 'declining', label: '🧊 En Declive', className: styles.decliningBadge },
        hasLowStock && { key: 'lowStock', label: '⚠️ Poco Stock', className: styles.lowStockBadge }
    ].filter(Boolean);

    if (activeBadges.length === 0) {
        return null;
    }

    return (
        <div className={styles.badgesWrapper}>
            {activeBadges.map((badge) => (
                <span key={badge.key} className={`${styles.badge} ${badge.className}`}>
                    {badge.label}
                </span>
            ))}
        </div>
    );
};

export default SmartBadges;
