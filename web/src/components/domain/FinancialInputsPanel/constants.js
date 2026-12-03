export const DEFAULT_FINANCIAL_INPUTS = {
    // Modelo Pago Anticipado
    shippingCostPrepaid: 5000,
    cpaPrepaid: 8000,
    desiredProfitPrepaid: 8000,
    commissionPctPrepaid: 6,

    // Modelo Pago Contra Entrega (COD)
    shippingCostCod: 8000,
    cpaCod: 4000,
    desiredProfitCod: 8000,
    deliveryRatePctCod: 70,
    failedShippingCostCod: 8000
};

/**
 * Definición declarativa de los campos para Pago Anticipado.
 */
export const PREPAID_FIELD_CONFIGS = [
    { name: 'shippingCostPrepaid', label: 'Costo Envío ($)', placeholder: '5000', icon: 'truck' },
    { name: 'cpaPrepaid', label: 'CPA / Publicidad ($)', placeholder: '8000', icon: 'target' },
    { name: 'desiredProfitPrepaid', label: 'Ganancia Deseada ($)', placeholder: '8000', icon: 'dollar' },
    {
        name: 'commissionPctPrepaid',
        label: 'Comisión Pasarela (%)',
        placeholder: '6',
        step: '0.5',
        icon: 'percent'
    }
];

/**
 * Definición declarativa de los campos para Pago Contra Entrega (COD).
 */
export const COD_FIELD_CONFIGS = [
    { name: 'shippingCostCod', label: 'Costo Envío COD ($)', placeholder: '8000', icon: 'truck' },
    { name: 'cpaCod', label: 'CPA / Publicidad ($)', placeholder: '4000', icon: 'target' },
    { name: 'desiredProfitCod', label: 'Ganancia Deseada ($)', placeholder: '8000', icon: 'dollar' },
    {
        name: 'deliveryRatePctCod',
        label: 'Efectividad Entrega (%)',
        placeholder: '70',
        step: '1',
        icon: 'percent'
    },
    { name: 'failedShippingCostCod', label: 'Flete Devolución ($)', placeholder: '8000', icon: 'truck' }
];
