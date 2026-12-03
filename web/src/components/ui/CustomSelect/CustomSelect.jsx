import { useId } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import styles from './CustomSelect.module.css';

/**
 * Selector desplegable Soft-UI accesible con `useId()` y soporte nativo de `ref`.
 * @param {object} props
 * @param {string} [props.label]
 * @param {Array<{value: string|number, label: string, disabled?: boolean}>} [props.options]
 * @param {string} [props.error]
 * @param {import('react').ReactNode} [props.icon]
 * @param {import('react').Ref<HTMLSelectElement>} [props.ref]
 * @param {string} [props.id]
 * @param {string} [props.className]
 * @param {string} [props.selectClassName]
 * @param {import('react').ReactNode} [props.children]
 */
function CustomSelect({
    label,
    options = [],
    error,
    icon,
    ref,
    id,
    className = '',
    selectClassName = '',
    children,
    ...props
}) {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;
    const describedBy = error ? errorId : props['aria-describedby'];

    const fieldClasses = [styles.field, className].filter(Boolean).join(' ');
    const wrapperClasses = [styles.selectWrapper, error ? styles.hasError : ''].filter(Boolean).join(' ');
    const selectClasses = [styles.select, icon ? styles.withIcon : '', selectClassName]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={fieldClasses}>
            {label && (
                <label htmlFor={selectId} className={styles.label}>
                    {label}
                </label>
            )}
            <div className={wrapperClasses}>
                {icon && (
                    <span className={styles.icon} aria-hidden="true">
                        {icon}
                    </span>
                )}
                <select
                    {...props}
                    ref={ref}
                    id={selectId}
                    aria-invalid={error ? 'true' : props['aria-invalid']}
                    aria-describedby={describedBy}
                    className={selectClasses}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value} disabled={option.disabled}>
                            {option.label}
                        </option>
                    ))}
                    {children}
                </select>
                <FiChevronDown className={styles.chevron} aria-hidden="true" />
            </div>
            {error && (
                <span id={errorId} role="alert" className={styles.errorText}>
                    {error}
                </span>
            )}
        </div>
    );
}

export default CustomSelect;
