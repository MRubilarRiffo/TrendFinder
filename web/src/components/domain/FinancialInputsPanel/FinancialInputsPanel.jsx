import { Activity, useActionState, useId, useState } from 'react';
import {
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
import { COD_FIELD_CONFIGS, DEFAULT_FINANCIAL_INPUTS, PREPAID_FIELD_CONFIGS } from './constants.js';
import styles from './FinancialInputsPanel.module.css';

const FIELD_ICONS = {
    truck: FiTruck,
    target: FiTarget,
    dollar: FiDollarSign,
    percent: FiPercent
};

/**
 * Convierte los valores ingresados en el formulario al formato normalizado que espera la API.
 * @param {Object} rawValues - Valores crudos de los 9 campos financieros.
 * @returns {Object} Parámetros financieros con porcentajes convertidos a decimales.
 */
const formatFinancialParams = (rawValues) => ({
    shippingCostPrepaid: Number(rawValues.shippingCostPrepaid) || 0,
    cpaPrepaid: Number(rawValues.cpaPrepaid) || 0,
    desiredProfitPrepaid: Number(rawValues.desiredProfitPrepaid) || 0,
    commissionPctPrepaid: (Number(rawValues.commissionPctPrepaid) || 0) / 100,

    shippingCostCod: Number(rawValues.shippingCostCod) || 0,
    cpaCod: Number(rawValues.cpaCod) || 0,
    desiredProfitCod: Number(rawValues.desiredProfitCod) || 0,
    deliveryRatePctCod: (Number(rawValues.deliveryRatePctCod) || 0) / 100,
    failedShippingCostCod: Number(rawValues.failedShippingCostCod) || 0
});

/**
 * Panel simulador de parámetros financieros independientes para Prepago y Contra Entrega (COD).
 * Utiliza `<Activity>` de React 19 para preservar el estado de los inputs al colapsar.
 * @param {Object} props - Propiedades del componente.
 * @param {Function} [props.onApplyParams] - Callback invocado con los parámetros normalizados.
 * @param {Object} [props.initialValues] - Valores iniciales opcionales para sobreescribir los defaults.
 */
const FinancialInputsPanel = ({ onApplyParams, initialValues = DEFAULT_FINANCIAL_INPUTS }) => {
    const [inputs, setInputs] = useState({ ...DEFAULT_FINANCIAL_INPUTS, ...initialValues });
    const [isOpen, setIsOpen] = useState(true);
    const baseId = useId();
    const panelContentId = `${baseId}-panel-content`;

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
        setInputs({ ...DEFAULT_FINANCIAL_INPUTS });
        const formattedDefaults = formatFinancialParams(DEFAULT_FINANCIAL_INPUTS);
        if (onApplyParams) {
            onApplyParams(formattedDefaults);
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
                        step={field.step}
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
                                <div className={styles.fieldGrid}>{renderFieldGroup(COD_FIELD_CONFIGS)}</div>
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
                </div>
            </Activity>
        </section>
    );
};

export default FinancialInputsPanel;
