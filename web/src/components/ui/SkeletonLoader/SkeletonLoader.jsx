import styles from './SkeletonLoader.module.css';

/**
 * Marcador de carga Soft-UI accesible para tarjetas, tablas o líneas de texto.
 * @param {object} props
 * @param {'card'|'table'|'text'} [props.variant='text'] - Geometría visual del esqueleto.
 * @param {number} [props.count=1] - Cantidad de elementos o filas a renderizar.
 * @param {string} [props.ariaLabel='Cargando contenido...'] - Etiqueta accesible para lectores de pantalla.
 * @param {string} [props.className]
 */
function SkeletonLoader({
    variant = 'text',
    count = 1,
    ariaLabel = 'Cargando contenido...',
    className = '',
    ...props
}) {
    const safeCount = Math.max(1, Number(count) || 1);
    const items = Array.from({ length: safeCount }, (_, index) => index);
    const containerClasses = [styles.container, className].filter(Boolean).join(' ');

    return (
        <div
            role="status"
            aria-busy="true"
            aria-label={ariaLabel}
            data-variant={variant}
            className={containerClasses}
            {...props}
        >
            {variant === 'card' && (
                <div className={styles.cardGrid}>
                    {items.map((idx) => (
                        <div
                            key={idx}
                            data-skeleton-item="true"
                            className={`${styles.pulse} ${styles.cardSkeleton}`}
                        />
                    ))}
                </div>
            )}

            {variant === 'table' && (
                <div className={styles.tableWrapper}>
                    <div className={`${styles.pulse} ${styles.tableHeader}`} />
                    {items.map((idx) => (
                        <div
                            key={idx}
                            data-skeleton-row="true"
                            className={`${styles.pulse} ${styles.tableRow}`}
                        />
                    ))}
                </div>
            )}

            {variant !== 'card' && variant !== 'table' && (
                <>
                    {items.map((idx) => (
                        <div
                            key={idx}
                            data-skeleton-item="true"
                            className={`${styles.pulse} ${styles.textLine} ${
                                idx === items.length - 1 && items.length > 1 ? styles.textLineShort : ''
                            }`}
                        />
                    ))}
                </>
            )}
        </div>
    );
}

export default SkeletonLoader;
