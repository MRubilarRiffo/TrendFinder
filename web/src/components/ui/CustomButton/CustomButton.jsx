import { FiLoader } from 'react-icons/fi';
import styles from './CustomButton.module.css';

const ICON_VARIANTS = new Set(['icon', 'icon-light', 'icon-error']);

/**
 * Botón accesible estilo píldora Soft-UI.
 * @param {object} props
 * @param {'primary'|'secondary'|'outlined'|'icon'|'icon-light'|'icon-error'} [props.variant='primary']
 * @param {'sm'|'md'|'lg'} [props.size='md']
 * @param {boolean} [props.loading=false]
 * @param {boolean} [props.disabled=false]
 * @param {'button'|'submit'|'reset'} [props.type='button']
 * @param {import('react').Ref<HTMLButtonElement>} [props.ref]
 * @param {string} [props.className]
 * @param {import('react').ReactNode} [props.children]
 */
function CustomButton({
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    type = 'button',
    ref,
    className = '',
    children,
    ...props
}) {
    const isIconVariant = ICON_VARIANTS.has(variant);
    const classes = [
        styles.button,
        styles[`variant-${variant}`] ?? styles['variant-primary'],
        styles[`size-${size}`] ?? styles['size-md'],
        isIconVariant ? styles.iconButton : '',
        className
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <button
            ref={ref}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading ? 'true' : undefined}
            data-variant={variant}
            data-size={size}
            className={classes}
            {...props}
        >
            {loading && <FiLoader className={styles.spinner} aria-hidden="true" />}
            {children}
        </button>
    );
}

export default CustomButton;
