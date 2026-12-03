/**
 * Normaliza y formatea etiquetas de fecha ISO o YYYY-MM-DD a DD/MM.
 * @param {string|null|undefined} label - Etiqueta original del eje X.
 * @returns {string} Etiqueta formateada para visualización.
 */
export function formatChartLabel(label) {
    if (!label || typeof label !== 'string') return '';
    const clean = label.includes('T') ? label.split('T')[0] : label;
    if (clean.includes('-')) {
        return clean.split('-').slice(1).reverse().join('/');
    }
    return clean;
}

/**
 * Calcula los índices de etiquetas del eje X distribuidos uniformemente.
 * @param {string[]|undefined} labels - Arreglo de etiquetas del eje X.
 * @returns {number[]} Índices seleccionados para evitar solapamientos.
 */
export function buildLabelIndices(labels) {
    if (!Array.isArray(labels) || labels.length === 0) return [];
    const total = labels.length;
    if (total <= 6) {
        return Array.from({ length: total }, (_, index) => index);
    }

    const maxLabels = 5;
    const indices = [];
    for (let i = 0; i < maxLabels; i += 1) {
        const idx = Math.round((i * (total - 1)) / (maxLabels - 1));
        if (!indices.includes(idx)) {
            indices.push(idx);
        }
    }
    return indices;
}

/**
 * Normaliza una o múltiples series numéricas a coordenadas SVG porcentuales (0-100).
 * @param {object} params
 * @param {number[]} [params.data] - Serie numérica única.
 * @param {Array<{ name?: string, data: number[], color?: string, dashed?: boolean, fill?: boolean, isCurrency?: boolean }>} [params.series] - Colección de series.
 * @param {string} [params.color='var(--color-primary)'] - Color por defecto de la serie principal.
 * @returns {{ hasData: boolean, maxDataLength: number, series: Array<object> }} Geometría calculada.
 */
export function processSeries({ data, series: inputSeries, color = 'var(--color-primary)' }) {
    let resolvedSeries = [];

    if (Array.isArray(inputSeries) && inputSeries.length > 0) {
        resolvedSeries = inputSeries.map((item, idx) => ({
            name: item.name || `Serie ${idx + 1}`,
            data: Array.isArray(item.data) ? item.data : [],
            color: item.color || (idx === 0 ? color : 'var(--color-text-disabled)'),
            dashed: Boolean(item.dashed),
            fill: item.fill !== undefined ? Boolean(item.fill) : idx === 0,
            isCurrency: Boolean(item.isCurrency)
        }));
    } else if (Array.isArray(data) && data.length > 0) {
        resolvedSeries.push({
            name: 'Valor',
            data,
            color,
            dashed: false,
            fill: true,
            isCurrency: false
        });
    }

    const hasData = resolvedSeries.some((item) => item.data.length > 0);
    const maxDataLength = Math.max(0, ...resolvedSeries.map((item) => item.data.length));

    const computedSeries = resolvedSeries.map((item) => {
        const values = item.data;
        if (values.length === 0) {
            return { ...item, points: [], pointsString: '', areaPointsString: '', min: 0, max: 0 };
        }

        const maxVal = Math.max(...values);
        const minVal = Math.min(...values);
        const isFlat = maxVal === minVal;
        const range = isFlat ? 1 : maxVal - minVal;
        const stepX = values.length > 1 ? 100 / (values.length - 1) : 50;

        const points = values.map((val, index) => {
            const x = values.length === 1 ? 50 : index * stepX;
            // Centrar series planas en 50%; en el resto dejar 10% de margen superior e inferior
            const normalizedY = isFlat ? 50 : ((val - minVal) / range) * 80 + 10;
            const y = 100 - normalizedY;
            return {
                x: Number(x.toFixed(2)),
                y: Number(y.toFixed(2)),
                value: val
            };
        });

        const pointsString = points.map((point) => `${point.x},${point.y}`).join(' ');
        const firstX = points[0]?.x ?? 0;
        const lastX = points[points.length - 1]?.x ?? 100;
        const areaPointsString = `${firstX},100 ${pointsString} ${lastX},100`;

        return {
            ...item,
            points,
            pointsString,
            areaPointsString,
            min: minVal,
            max: maxVal
        };
    });

    return {
        hasData,
        maxDataLength,
        series: computedSeries
    };
}
