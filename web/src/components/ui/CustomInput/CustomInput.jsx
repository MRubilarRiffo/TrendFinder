import { useId } from 'react';
import styles from './CustomInput.module.css';

/**
 * Campo de entrada Soft-UI con etiqueta vinculada por `useId()` y soporte nativo de `ref`.
 * @param {object} props
 * @param {string} [props.label]
 * @param {string} [props.error]
 * @param {import('react').ReactNode} [props.icon]
 * @param {string} [props.prefix]
 * @param {string} [props.suffix]
 * @param {import('react').Ref<HTMLInputElement>} [props.ref]
 * @param {string} [props.id]
 * @param {string} [props.className]
 * @param {string} [props.inputClassName]
 */
function CustomInput({
    label,
    error,
    icon,
    prefix,
    suffix,
    ref,
    id,
    className = '',
    inputClassName = '',
    ...props
}) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const describedBy = error ? errorId : props['aria-describedby'];

    const wrapperClasses = [styles.inputWrapper, error ? styles.hasError : ''].filter(Boolean).join(' ');
    const fieldClasses = [styles.field, className].filter(Boolean).join(' ');
    const inputClasses = [styles.input, inputClassName].filter(Boolean).join(' ');

    return (
        <div className={fieldClasses}>
            {label && (
                <label htmlFor={inputId} className={styles.label}>
                    {label}
                </label>
            )}
            <div className={wrapperClasses}>
                {icon && (
                    <span className={styles.icon} aria-hidden="true">
                        {icon}
                    </span>
                )}
                {prefix && (
                    <span className={styles.affix} aria-hidden="true">
                        {prefix}
                    </span>
                )}
                <input
                    {...props}
                    ref={ref}
                    id={inputId}
                    aria-invalid={error ? 'true' : props['aria-invalid']}
                    aria-describedby={describedBy}
                    className={inputClasses}
                />
                {suffix && (
                    <span className={styles.affix} aria-hidden="true">
                        {suffix}
                    </span>
                )}
            </div>
            {error && (
                <span id={errorId} role="alert" className={styles.errorText}>
                    {error}
                </span>
            )}
        </div>
    );
}

export default CustomInput;
