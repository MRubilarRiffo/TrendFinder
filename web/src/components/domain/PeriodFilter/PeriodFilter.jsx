import { useId, useState } from 'react';
import { FiCalendar } from 'react-icons/fi';
import CustomButton from '../../ui/CustomButton/CustomButton.jsx';
import CustomInput from '../../ui/CustomInput/CustomInput.jsx';
import CustomSelect from '../../ui/CustomSelect/CustomSelect.jsx';
import styles from './PeriodFilter.module.css';

const CUSTOM_PERIOD_VALUE = 'custom';

const PERIOD_OPTIONS = [
    { value: '1', label: 'Último Día' },
    { value: '7', label: 'Últimos 7 Días' },
    { value: '15', label: 'Últimos 15 Días' },
    { value: '30', label: 'Últimos 30 Días' },
    { value: CUSTOM_PERIOD_VALUE, label: 'Rango personalizado' }
];

/**
 * Selector reutilizable de ventana temporal predefinida (1/7/15/30 días) o rango de fechas personalizado.
 * @param {object} props
 * @param {string} [props.defaultPeriod='7'] - Periodo inicial seleccionado.
 * @param {(periodQuery: { days: number|null, startDate: string|null, endDate: string|null }) => void} props.onChange - Callback invocado al seleccionar preset o aplicar rango válido.
 * @param {string} [props.label] - Etiqueta visible opcional para el selector de periodo.
 * @param {string} [props.selectAriaLabel='Periodo de tendencia'] - Etiqueta accesible cuando no se muestra `label` visible.
 * @param {string} [props.className=''] - Clases CSS adicionales para el contenedor raíz.
 * @param {string} [props.selectClassName=''] - Clases CSS adicionales para el selector.
 */
function PeriodFilter({
    defaultPeriod = '7',
    onChange,
    label,
    selectAriaLabel = 'Periodo de tendencia',
    className = '',
    selectClassName = ''
}) {
    const startDateId = useId();
    const endDateId = useId();

    const [period, setPeriod] = useState(String(defaultPeriod));
    const [draftStartDate, setDraftStartDate] = useState('');
    const [draftEndDate, setDraftEndDate] = useState('');
    const [dateRangeError, setDateRangeError] = useState('');

    const handlePeriodChange = (event) => {
        const nextPeriod = event.target.value;
        setDateRangeError('');
        setPeriod(nextPeriod);

        if (nextPeriod === CUSTOM_PERIOD_VALUE) {
            return;
        }

        setDraftStartDate('');
        setDraftEndDate('');
        onChange?.({
            days: Number(nextPeriod),
            startDate: null,
            endDate: null
        });
    };

    const handleApplyCustomRange = (event) => {
        event.preventDefault();

        if (!draftStartDate || !draftEndDate) {
            setDateRangeError('Selecciona fecha de inicio y fecha de fin.');
            return;
        }

        if (draftStartDate > draftEndDate) {
            setDateRangeError('La fecha de inicio debe ser menor o igual a la fecha de fin.');
            return;
        }

        setDateRangeError('');
        onChange?.({
            days: null,
            startDate: draftStartDate,
            endDate: draftEndDate
        });
    };

    const containerClasses = [styles.container, className].filter(Boolean).join(' ');
    const selectClasses = [styles.selectField, selectClassName].filter(Boolean).join(' ');

    return (
        <div className={containerClasses}>
            <CustomSelect
                label={label}
                aria-label={label ? undefined : selectAriaLabel}
                value={period}
                onChange={handlePeriodChange}
                options={PERIOD_OPTIONS}
                className={selectClasses}
            />

            {period === CUSTOM_PERIOD_VALUE && (
                <form
                    className={styles.customRangeForm}
                    onSubmit={handleApplyCustomRange}
                    noValidate
                    aria-label="Filtro por rango de fechas personalizado"
                >
                    <div className={styles.customRangeInputs}>
                        <CustomInput
                            id={startDateId}
                            label="Fecha inicio"
                            type="date"
                            value={draftStartDate}
                            max={draftEndDate || undefined}
                            onChange={(event) => {
                                setDraftStartDate(event.target.value);
                                if (dateRangeError) setDateRangeError('');
                            }}
                            className={styles.dateInputField}
                        />
                        <CustomInput
                            id={endDateId}
                            label="Fecha fin"
                            type="date"
                            value={draftEndDate}
                            min={draftStartDate || undefined}
                            onChange={(event) => {
                                setDraftEndDate(event.target.value);
                                if (dateRangeError) setDateRangeError('');
                            }}
                            className={styles.dateInputField}
                        />
                        <CustomButton
                            type="submit"
                            variant="primary"
                            size="sm"
                            className={styles.applyRangeBtn}
                        >
                            <FiCalendar aria-hidden="true" />
                            Aplicar rango
                        </CustomButton>
                    </div>
                    {dateRangeError && (
                        <p role="alert" className={styles.dateRangeError}>
                            {dateRangeError}
                        </p>
                    )}
                </form>
            )}
        </div>
    );
}

export default PeriodFilter;
