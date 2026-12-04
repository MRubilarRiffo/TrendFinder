/**
 * Definición declarativa de los campos para Pago Anticipado.
 */
export const PREPAID_FIELD_CONFIGS = [
    {
        name: 'shippingCostPrepaid',
        label: 'Costo Envío ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'truck'
    },
    {
        name: 'cpaPrepaid',
        label: 'CPA / Publicidad ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'target'
    },
    {
        name: 'desiredProfitPrepaid',
        label: 'Ganancia Deseada ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'dollar'
    },
    {
        name: 'commissionPctPrepaid',
        label: 'Comisión Pasarela (%)',
        placeholder: 'Ingresa %',
        min: '0',
        max: '99.9',
        step: '0.1',
        icon: 'percent'
    }
];

/**
 * Definición declarativa de los campos para Pago Contra Entrega (COD).
 */
export const COD_FIELD_CONFIGS = [
    {
        name: 'shippingCostCod',
        label: 'Costo Envío COD ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'truck'
    },
    {
        name: 'cpaCod',
        label: 'CPA / Publicidad ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'target'
    },
    {
        name: 'desiredProfitCod',
        label: 'Ganancia Deseada ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'dollar'
    },
    {
        name: 'deliveryRatePctCod',
        label: 'Efectividad Entrega (%)',
        placeholder: 'Ingresa %',
        min: '1',
        max: '100',
        step: '0.1',
        required: true,
        icon: 'percent'
    },
    {
        name: 'failedShippingCostCod',
        label: 'Flete Devolución ($)',
        placeholder: 'Ingresa monto',
        min: '0',
        step: 'any',
        icon: 'truck'
    }
];
