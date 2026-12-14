import { useId, useState } from 'react';
import { FiAlertCircle, FiSearch, FiX } from 'react-icons/fi';
import CustomButton from '../../ui/CustomButton/CustomButton.jsx';
import CustomInput from '../../ui/CustomInput/CustomInput.jsx';
import styles from './SearchBar.module.css';

/**
 * Barra de búsqueda reutilizable Soft-UI con validación mínima, botón de limpieza y filtros opcionales.
 * @param {object} props
 * @param {string} props.value - Valor controlado del campo de búsqueda.
 * @param {(nextValue: string) => void} props.onChange - Callback al editar el texto.
 * @param {(trimmedQuery: string) => void} props.onSubmit - Callback al enviar una búsqueda válida.
 * @param {() => void} [props.onClear] - Callback opcional al pulsar el botón de limpiar texto.
 * @param {string} [props.placeholder='Buscar...'] - Texto de marcador del campo.
 * @param {string} [props.ariaLabel='Término de búsqueda'] - Etiqueta accesible del input.
 * @param {string} [props.submitLabel='Buscar'] - Texto del botón de envío.
 * @param {string} [props.pendingLabel='Buscando...'] - Texto mientras está en curso.
 * @param {boolean} [props.loading=false] - Estado de envío en progreso.
 * @param {boolean} [props.allowEmpty=false] - Permite enviar vacío para limpiar un filtro activo.
 * @param {number} [props.minLength=2] - Longitud mínima requerida cuando hay texto.
 * @param {string} [props.externalError=''] - Error externo controlado por el padre.
 * @param {string} [props.className=''] - Clase CSS adicional del formulario.
 * @param {import('react').ReactNode} [props.children] - Filtros adicionales renderizados dentro del formulario.
 */
function SearchBar({
    value,
    onChange,
    onSubmit,
    onClear,
    placeholder = 'Buscar...',
    ariaLabel = 'Término de búsqueda',
    submitLabel = 'Buscar',
    pendingLabel = 'Buscando...',
    loading = false,
    allowEmpty = false,
    minLength = 2,
    externalError = '',
    className = '',
    children
}) {
    const inputId = useId();
    const [validationError, setValidationError] = useState('');

    const trimmedValue = value.trim();
    const isBelowMin = trimmedValue.length < minLength;
    const isSubmitDisabled = loading || (allowEmpty ? trimmedValue.length > 0 && isBelowMin : isBelowMin);
    const activeError = validationError || externalError;

    const handleInputChange = (event) => {
        if (validationError) {
            setValidationError('');
        }
        onChange(event.target.value);
    };

    const handleClear = () => {
        setValidationError('');
        onChange('');
        onClear?.();
    };

    const handleSubmit = (event) => {
        event.preventDefault();

        if (trimmedValue.length === 0 && allowEmpty) {
            setValidationError('');
            onSubmit('');
            return;
        }

        if (trimmedValue.length < minLength) {
            setValidationError(`Ingresa al menos ${minLength} caracteres para realizar la búsqueda.`);
            return;
        }

        setValidationError('');
        onSubmit(trimmedValue);
    };

    const formClasses = [styles.form, className].filter(Boolean).join(' ');
    const inputClasses = [styles.searchInput, value ? styles.withClearBtn : ''].filter(Boolean).join(' ');

    return (
        <form className={formClasses} role="search" onSubmit={handleSubmit} noValidate>
            <div className={styles.inputRow}>
                <div className={styles.inputBox}>
                    <CustomInput
                        id={inputId}
                        name="query"
                        type="search"
                        value={value}
                        onChange={handleInputChange}
                        placeholder={placeholder}
                        aria-label={ariaLabel}
                        icon={<FiSearch aria-hidden="true" />}
                        inputClassName={inputClasses}
                    />
                    {value && (
                        <button
                            type="button"
                            className={styles.clearBtn}
                            onClick={handleClear}
                            title="Limpiar texto"
                            aria-label="Limpiar texto"
                        >
                            <FiX aria-hidden="true" />
                        </button>
                    )}
                </div>

                <CustomButton
                    type="submit"
                    variant="primary"
                    loading={loading}
                    disabled={isSubmitDisabled}
                    className={styles.submitBtn}
                >
                    {!loading && <FiSearch aria-hidden="true" />}
                    {loading ? pendingLabel : submitLabel}
                </CustomButton>
            </div>

            {children}

            {activeError && (
                <p className={styles.errorText} role="alert">
                    <FiAlertCircle aria-hidden="true" /> {activeError}
                </p>
            )}
        </form>
    );
}

export default SearchBar;
