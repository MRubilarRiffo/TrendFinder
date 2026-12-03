import styles from './StatusBadge.module.css';

const STATUS_ALIASES = {
    success: 'success',
    active: 'success',
    published: 'success',
    pending: 'pending',
    warning: 'warning',
    draft: 'warning',
    error: 'error',
    inactive: 'error',
    expired: 'error',
    info: 'info',
    neutral: 'neutral'
};

/**
 * Píldora semántica pastel Soft-UI para estados e insignias.
 * @param {object} props
 * @param {'success'|'pending'|'warning'|'error'|'info'|'neutral'|'active'|'published'|'draft'|'inactive'|'expired'} [props.status='neutral']
 * @param {string} [props.label]
 * @param {boolean} [props.dot=false]
 * @param {import('react').ReactNode} [props.icon]
 * @param {import('react').ReactNode} [props.children]
 * @param {string} [props.className]
 */
function StatusBadge({ status = 'neutral', label, dot = false, icon, children, className = '', ...props }) {
    const normalizedStatus = STATUS_ALIASES[status] ?? 'neutral';
    const classes = [styles.badge, styles[`status-${normalizedStatus}`], className].filter(Boolean).join(' ');

    return (
        <span data-status={normalizedStatus} className={classes} {...props}>
            {dot && <span className={styles.dot} data-dot="true" aria-hidden="true" />}
            {icon && (
                <span className={styles.icon} aria-hidden="true">
                    {icon}
                </span>
            )}
            <span>{label ?? children}</span>
        </span>
    );
}

export default StatusBadge;
