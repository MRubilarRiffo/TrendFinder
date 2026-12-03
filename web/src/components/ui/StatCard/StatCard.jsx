import styles from './StatCard.module.css';

const VALID_TONES = new Set(['neutral', 'success', 'danger', 'info']);

/**
 * Tarjeta cápsula Soft-UI para métricas clave del tablero o detalle de producto.
 * @param {object} props
 * @param {string} props.title - Etiqueta descriptiva de la métrica.
 * @param {string|number} props.value - Valor numérico o formateado principal.
 * @param {string} [props.unit] - Unidad o sufijo opcional junto al valor.
 * @param {import('react').ReactNode} [props.icon] - Icono lineal de `react-icons/fi`.
 * @param {'neutral'|'success'|'danger'|'info'} [props.tone='neutral'] - Tono semántico del círculo del icono.
 * @param {import('react').ReactNode} [props.badge] - Insignia o variación opcional.
 * @param {string} [props.subtitle] - Texto auxiliar inferior opcional.
 * @param {string} [props.className]
 */
function StatCard({ title, value, unit, icon, tone = 'neutral', badge, subtitle, className = '', ...props }) {
    const safeTone = VALID_TONES.has(tone) ? tone : 'neutral';
    const cardClasses = [styles.card, className].filter(Boolean).join(' ');
    const iconClasses = [styles.iconCircle, styles[`tone-${safeTone}`]].join(' ');

    return (
        <article data-tone={safeTone} className={cardClasses} {...props}>
            <div className={styles.header}>
                <div className={styles.titleGroup}>
                    <span className={styles.title}>{title}</span>
                    {badge}
                </div>
                {icon && (
                    <span className={iconClasses} aria-hidden="true">
                        {icon}
                    </span>
                )}
            </div>
            <div className={styles.valueRow}>
                <span className={styles.value}>{value}</span>
                {unit && <span className={styles.unit}>{unit}</span>}
            </div>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </article>
    );
}

export default StatCard;
