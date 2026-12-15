import { Activity, useActionState, useEffect, useId, useState } from 'react';
import {
    FiAlertCircle,
    FiChevronDown,
    FiChevronUp,
    FiCreditCard,
    FiDollarSign,
    FiPercent,
    FiRefreshCw,
    FiRotateCcw,
    FiSliders,
    FiTarget,
    FiTruck
} from 'react-icons/fi';
import { getFinancialDefaults } from '../../../services/trendFinder.js';
import SkeletonLoader from '../../ui/SkeletonLoader/SkeletonLoader.jsx';
import { COD_FIELD_CONFIGS, PREPAID_FIELD_CONFIGS } from './constants.js';
import styles from './FinancialInputsPanel.module.css';

const FIELD_ICONS = {
    truck: FiTruck,
    target: FiTarget,
    dollar: FiDollarSign,
    percent: FiPercent
};

const toUiPercentage = (decimalValue) => Math.round(Number(decimalValue) * 10000) / 100;

const toApiDecimal = (val) => Number(((Number(val) || 0) / 100).toFixed(6));

/**
 * Convierte los parámetros decimales de la API al formato editable del formulario UI.
 * @param {Object} apiDefaults - Defaults canónicos entregados por `/api/config/financial-defaults`.
 * @returns {Object} Valores iniciales para los 9 campos del simulador.
 */
const mapApiDefaultsToInputs = (apiDefaults) => ({
    shippingCostPrepaid: Number(apiDefaults.shippingCostPrepaid),
    cpaPrepaid: Number(apiDefaults.cpaPrepaid),
    desiredProfitPrepaid: Number(apiDefaults.desiredProfitPrepaid),
    commissionPctPrepaid: toUiPercentage(apiDefaults.commissionPctPrepaid),

    shippingCostCod: Number(apiDefaults.shippingCostCod),
    cpaCod: Number(apiDefaults.cpaCod),
    desiredProfitCod: Number(apiDefaults.desiredProfitCod),
    deliveryRatePctCod: toUiPercentage(apiDefaults.deliveryRatePctCod),
    failedShippingCostCod: Number(apiDefaults.failedShippingCostCod)
});

/**
 * Convierte los valores ingresados en el formulario al formato normalizado que espera la API.
 * @param {Object} rawValues - Valores crudos de los 9 campos financieros.
 * @returns {Object} Parámetros financieros con porcentajes convertidos a decimales.
 */
const formatFinancialParams = (rawValues) => ({
    shippingCostPrepaid: Number(rawValues.shippingCostPrepaid) || 0,
    cpaPrepaid: Number(rawValues.cpaPrepaid) || 0,
    desiredProfitPrepaid: Number(rawValues.desiredProfitPrepaid) || 0,
    commissionPctPrepaid: toApiDecimal(rawValues.commissionPctPrepaid),

    shippingCostCod: Number(rawValues.shippingCostCod) || 0,
    cpaCod: Number(rawValues.cpaCod) || 0,
    desiredProfitCod: Number(rawValues.desiredProfitCod) || 0,
    deliveryRatePctCod: toApiDecimal(rawValues.deliveryRatePctCod),
    failedShippingCostCod: Number(rawValues.failedShippingCostCod) || 0
});

/**
 * Panel simulador de parámetros financieros independientes para Prepago y Contra Entrega (COD).
 * Carga los valores por defecto desde la API y usa `<Activity>` de React 19 para preservar los inputs al colapsar.
 * @param {Object} props - Propiedades del componente.
 * @param {Function} [props.onApplyParams] - Callback invocado con los parámetros normalizados.
 * @param {boolean} [props.defaultOpen=true] - Define si el panel inicia expandido o colapsado.
 */
const FinancialInputsPanel = ({ onApplyParams, defaultOpen = true }) => {
    const [apiDefaults, setApiDefaults] = useState(null);
    const [inputs, setInputs] = useState(null);
    const [loadingDefaults, setLoadingDefaults] = useState(true);
    const [defaultsError, setDefaultsError] = useState(null);
    const [retryTick, setRetryTick] = useState(0);
    const [isOpen, setIsOpen] = useState(defaultOpen);

    const baseId = useId();
    const panelContentId = `${baseId}-panel-content`;

    useEffect(() => {
        const controller = new AbortController();

        const fetchDefaults = async () => {
            setLoadingDefaults(true);
            setDefaultsError(null);
            try {
                const res = await getFinancialDefaults({ signal: controller.signal });
                if (controller.signal.aborted) {
                    return;
                }

                if (res && res.success && res.data) {
                    setApiDefaults(res.data);
                    setInputs(mapApiDefaultsToInputs(res.data));
                } else {
                    setApiDefaults(null);
                    setInputs(null);
                    setDefaultsError('No se pudieron cargar los parámetros financieros por defecto.');
                }
            } catch {
                if (!controller.signal.aborted) {
                    setApiDefaults(null);
                    setInputs(null);
                    setDefaultsError('Error al cargar los parámetros financieros por defecto.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingDefaults(false);
                }
            }
        };

        fetchDefaults();
        return () => controller.abort();
    }, [retryTick]);

    const [, formAction, isPending] = useActionState(async (_prevState, formData) => {
        const submittedValues = {};
        [...PREPAID_FIELD_CONFIGS, ...COD_FIELD_CONFIGS].forEach(({ name }) => {
            submittedValues[name] = formData.get(name);
        });

        const formattedParams = formatFinancialParams(submittedValues);
        if (onApplyParams) {
            await onApplyParams(formattedParams);
        }
        return formattedParams;
    }, null);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setInputs((prev) => ({
            ...prev,
            [name]: value === '' ? '' : Number(value)
        }));
    };

    const handleReset = () => {
        if (!apiDefaults) return;
        setInputs(mapApiDefaultsToInputs(apiDefaults));
        if (onApplyParams) {
            onApplyParams({ ...apiDefaults });
        }
    };

    const renderFieldGroup = (fields) =>
        fields.map((field) => {
            const inputId = `${baseId}-${field.name}`;
            const IconComponent = FIELD_ICONS[field.icon];
            return (
                <div key={field.name} className={styles.fieldGroup}>
                    <label htmlFor={inputId} className={styles.label}>
                        <IconComponent className={styles.inputIcon} aria-hidden="true" />
                        {field.label}
                    </label>
                    <input
                        id={inputId}
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        required={Boolean(field.required)}
                        name={field.name}
                        className={styles.input}
                        value={inputs[field.name]}
                        onChange={handleChange}
                        placeholder={field.placeholder}
                    />
                </div>
            );
        });

    return (
        <section className={styles.panelContainer} aria-label="Simulador financiero">
            <div className={styles.panelHeader}>
                <div className={styles.titleGroup}>
                    <span className={styles.iconCircle} aria-hidden="true">
                        <FiSliders className={styles.headerIcon} />
                    </span>
                    <div>
                        <h3 className={styles.title}>Parámetros Financieros Independientes</h3>
                        <p className={styles.subtitle}>
                            Configura las variables específicas para Pago Anticipado y Pago Contra Entrega.
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    className={styles.toggleBtn}
                    aria-expanded={isOpen}
                    aria-controls={panelContentId}
                    onClick={() => setIsOpen((prev) => !prev)}
                >
                    {isOpen ? (
                        <>
                            <FiChevronUp aria-hidden="true" /> Ocultar
                        </>
                    ) : (
                        <>
                            <FiChevronDown aria-hidden="true" /> Configurar
                        </>
                    )}
                </button>
            </div>

            {/* Mantiene los inputs montados y su estado preservado cuando el panel se oculta */}
            <Activity mode={isOpen ? 'visible' : 'hidden'}>
                <div id={panelContentId}>
                    {loadingDefaults ? (
                        <div className={styles.statusContainer}>
                            <SkeletonLoader
                                variant="card"
                                count={2}
                                ariaLabel="Cargando parámetros financieros..."
                            />
                        </div>
                    ) : defaultsError || !inputs ? (
                        <div className={styles.statusContainer}>
                            <div className={styles.errorBox} role="alert">
                                <span className={styles.errorContent}>
                                    <FiAlertCircle aria-hidden="true" />
                                    {defaultsError ||
                                        'No se pudieron cargar los parámetros financieros por defecto.'}
                                </span>
                                <button
                                    type="button"
                                    className={styles.retryBtn}
                                    onClick={() => setRetryTick((prev) => prev + 1)}
                                >
                                    <FiRefreshCw aria-hidden="true" /> Reintentar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <form action={formAction} className={styles.formContainer}>
                            <div className={styles.modelsGrid}>
                                {/* Modelo Pago Anticipado */}
                                <div className={styles.modelCard}>
                                    <div className={`${styles.modelHeader} ${styles.modelHeaderPrepaid}`}>
                                        <FiCreditCard className={styles.modelIcon} aria-hidden="true" />
                                        <h4>Pago Anticipado (E-commerce Tradicional)</h4>
                                    </div>
                                    <div className={styles.fieldGrid}>
                                        {renderFieldGroup(PREPAID_FIELD_CONFIGS)}
                                    </div>
                                </div>

                                {/* Modelo Pago Contra Entrega (COD) */}
                                <div className={styles.modelCard}>
                                    <div className={`${styles.modelHeader} ${styles.modelHeaderCod}`}>
                                        <FiTruck className={styles.modelIcon} aria-hidden="true" />
                                        <h4>Pago Contra Entrega (COD / Dropi)</h4>
                                    </div>
                                    <div className={styles.fieldGrid}>
                                        {renderFieldGroup(COD_FIELD_CONFIGS)}
                                    </div>
                                </div>
                            </div>

                            <div className={styles.actionsRow}>
                                <button type="button" onClick={handleReset} className={styles.resetBtn}>
                                    <FiRotateCcw className={styles.btnIcon} aria-hidden="true" /> Restablecer
                                    Defaults
                                </button>
                                <button type="submit" className={styles.submitBtn} disabled={isPending}>
                                    <FiRefreshCw className={styles.btnIcon} aria-hidden="true" />{' '}
                                    {isPending ? 'Recalculando...' : 'Recalcular Precios'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </Activity>
        </section>
    );
};

export default FinancialInputsPanel;
