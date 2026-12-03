import { useId, useState } from 'react';
import { buildLabelIndices, formatChartLabel, processSeries } from './chartUtils.js';
import styles from './LineChart.module.css';

const TOOLTIP_POSITION_CLASSES = {
    10: styles.tooltipLeft10,
    15: styles.tooltipLeft15,
    20: styles.tooltipLeft20,
    25: styles.tooltipLeft25,
    30: styles.tooltipLeft30,
    35: styles.tooltipLeft35,
    40: styles.tooltipLeft40,
    45: styles.tooltipLeft45,
    50: styles.tooltipLeft50,
    55: styles.tooltipLeft55,
    60: styles.tooltipLeft60,
    65: styles.tooltipLeft65,
    70: styles.tooltipLeft70,
    75: styles.tooltipLeft75,
    80: styles.tooltipLeft80,
    85: styles.tooltipLeft85,
    90: styles.tooltipLeft90
};

/**
 * Gráfica lineal SVG Soft-UI con soporte para sparkline compacto, múltiples series, tooltip flotante y navegación por teclado.
 * @param {object} props
 * @param {number[]} [props.data] - Serie numérica única para modo simple o sparkline.
 * @param {Array<{ name?: string, data: number[], color?: string, dashed?: boolean, fill?: boolean, isCurrency?: boolean }>} [props.series] - Múltiples series comparativas.
 * @param {string[]} [props.labels] - Etiquetas de fecha del eje X.
 * @param {string} [props.color='var(--color-primary)'] - Color del trazo principal.
 * @param {number} [props.height=200] - Alto del lienzo SVG en píxeles.
 * @param {boolean} [props.sparkline] - Fuerza el modo compacto sin eje X.
 * @param {boolean} [props.interactive] - Habilita tooltip, foco por teclado y hitboxes.
 * @param {string} [props.ariaLabel='Gráfico interactivo de evolución'] - Etiqueta accesible de la región.
 * @param {(value: number, seriesIndex: number) => string} [props.formatValue] - Formateador personalizado para valores del tooltip.
 */
function LineChart({
    data,
    series,
    labels,
    color = 'var(--color-primary)',
    height = 200,
    sparkline,
    interactive,
    ariaLabel = 'Gráfico interactivo de evolución',
    formatValue
}) {
    const rawId = useId();
    const chartId = `chart-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const [hoveredIndex, setHoveredIndex] = useState(null);

    const hasArrayLabels = Array.isArray(labels);
    const isSparkline = sparkline ?? (Number(height) <= 50 || !hasArrayLabels || labels.length === 0);
    const isInteractive = interactive ?? !isSparkline;

    const {
        hasData,
        maxDataLength,
        series: computedSeries
    } = processSeries({
        data,
        series,
        color
    });

    const labelIndices = buildLabelIndices(labels);

    const handleKeyDown = (event) => {
        if (!isInteractive || maxDataLength === 0) return;
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            setHoveredIndex((prev) => (prev === null ? 0 : Math.min(prev + 1, maxDataLength - 1)));
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            setHoveredIndex((prev) => (prev === null ? 0 : Math.max(prev - 1, 0)));
        } else if (event.key === 'Escape') {
            setHoveredIndex(null);
        }
    };

    const resolvedHeight = Number(height);
    const heightClass =
        resolvedHeight <= 50
            ? styles.heightSparkline
            : resolvedHeight >= 220
              ? styles.heightTall
              : styles.heightDefault;

    if (!hasData) {
        return <div className={`${styles.noData} ${heightClass}`}>Sin datos para este periodo</div>;
    }

    const stepX = maxDataLength > 1 ? 100 / (maxDataLength - 1) : 100;
    const activeIndex = hoveredIndex !== null && hoveredIndex < maxDataLength ? hoveredIndex : null;

    const currentLabel =
        activeIndex !== null && hasArrayLabels && labels[activeIndex]
            ? formatChartLabel(labels[activeIndex])
            : null;

    const activeX = activeIndex !== null ? (maxDataLength === 1 ? 50 : activeIndex * stepX) : null;
    const tooltipLeft = activeX !== null ? Math.min(88, Math.max(12, activeX)) : 50;
    const quantizedTooltipLeft = Math.round(tooltipLeft / 5) * 5;
    const tooltipPosClass = TOOLTIP_POSITION_CLASSES[quantizedTooltipLeft] || styles.tooltipLeft50;

    return (
        <div
            className={styles.container}
            tabIndex={isInteractive ? 0 : undefined}
            onKeyDown={handleKeyDown}
            role="region"
            aria-label={ariaLabel}
        >
            <div className={`${styles.chartArea} ${heightClass}`}>
                <svg
                    className={styles.svgOuter}
                    width="100%"
                    height={height}
                    role="img"
                    aria-label={`Visualización gráfica con ${maxDataLength} puntos de datos`}
                >
                    <defs>
                        {computedSeries.map((serie, idx) => {
                            if (!serie.fill) return null;
                            const gradId = `${chartId}-grad-${idx}`;
                            return (
                                <linearGradient key={gradId} id={gradId} x1="0" x2="0" y1="0" y2="1">
                                    <stop offset="0%" stopColor={serie.color} stopOpacity="0.22" />
                                    <stop offset="100%" stopColor={serie.color} stopOpacity="0.0" />
                                </linearGradient>
                            );
                        })}
                    </defs>

                    {/* Curvas y áreas SVG */}
                    <svg
                        className={styles.svgCurve}
                        viewBox="0 0 100 100"
                        width="100%"
                        height={height}
                        preserveAspectRatio="none"
                    >
                        {computedSeries.map((serie, idx) => {
                            if (!serie.fill || !serie.areaPointsString) return null;
                            const gradId = `${chartId}-grad-${idx}`;
                            return (
                                <polygon
                                    key={`fill-${idx}`}
                                    fill={`url(#${gradId})`}
                                    points={serie.areaPointsString}
                                    pointerEvents="none"
                                />
                            );
                        })}

                        {computedSeries.map((serie, idx) => {
                            if (!serie.pointsString) return null;
                            return (
                                <polyline
                                    key={`line-${idx}`}
                                    fill="none"
                                    stroke={serie.color}
                                    strokeWidth={isSparkline ? '1.5' : '2'}
                                    strokeDasharray={serie.dashed ? '4 4' : undefined}
                                    points={serie.pointsString}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                    pointerEvents="none"
                                />
                            );
                        })}
                    </svg>

                    {/* Línea guía vertical punteada al pasar el puntero */}
                    {isInteractive && activeX !== null && (
                        <line
                            x1={`${activeX}%`}
                            y1="0"
                            x2={`${activeX}%`}
                            y2="100%"
                            stroke="var(--color-border)"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                            pointerEvents="none"
                        />
                    )}

                    {/* Marcadores circulares de puntos */}
                    {computedSeries.map((serie, sIdx) =>
                        serie.points.map((point, pIdx) => {
                            const isHovered = activeIndex === pIdx;
                            if (isSparkline && !isHovered) return null;
                            return (
                                <circle
                                    key={`dot-${sIdx}-${pIdx}`}
                                    cx={`${point.x}%`}
                                    cy={`${point.y}%`}
                                    r={isHovered ? 4.5 : 2.5}
                                    fill={isHovered ? 'var(--color-primary)' : serie.color}
                                    stroke="var(--surface-1)"
                                    strokeWidth={isHovered ? 2 : 1}
                                    pointerEvents="none"
                                />
                            );
                        })
                    )}

                    {/* Áreas transparentes de captura para ratón y tacto */}
                    {isInteractive &&
                        Array.from({ length: maxDataLength }).map((_, idx) => {
                            const x = maxDataLength === 1 ? 50 : idx * stepX;
                            const startX = Math.max(0, x - stepX / 2);
                            const endX = Math.min(100, x + stepX / 2);
                            const widthPercent = endX - startX;

                            return (
                                <rect
                                    key={`hitbox-${idx}`}
                                    x={`${startX}%`}
                                    y="0"
                                    width={`${widthPercent}%`}
                                    height="100%"
                                    fill="transparent"
                                    className={styles.hitRect}
                                    onMouseEnter={() => setHoveredIndex(idx)}
                                    onMouseLeave={() => setHoveredIndex(null)}
                                    onTouchStart={() => setHoveredIndex(idx)}
                                    onTouchMove={() => setHoveredIndex(idx)}
                                />
                            );
                        })}
                </svg>

                {/* Tooltip flotante Soft-UI */}
                {isInteractive && activeIndex !== null && (
                    <div className={`${styles.tooltip} ${tooltipPosClass}`} role="tooltip" aria-live="polite">
                        {currentLabel && <div className={styles.tooltipLabel}>{currentLabel}</div>}
                        <div className={styles.tooltipRows}>
                            {computedSeries.map((serie, idx) => {
                                const pt = serie.points[activeIndex];
                                if (!pt) return null;
                                const displayValue =
                                    typeof formatValue === 'function'
                                        ? formatValue(pt.value, idx)
                                        : serie.isCurrency
                                          ? `$${Math.round(pt.value).toLocaleString()}`
                                          : pt.value.toLocaleString();

                                return (
                                    <div key={idx} className={styles.tooltipRow}>
                                        <svg
                                            className={styles.tooltipDot}
                                            viewBox="0 0 8 8"
                                            aria-hidden="true"
                                        >
                                            <circle cx="4" cy="4" r="4" fill={serie.color} />
                                        </svg>
                                        <span>{serie.name}:</span>
                                        <span className={styles.tooltipValue}>{displayValue}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Eje X: Etiquetas de fechas sincronizadas */}
            {hasArrayLabels && labels.length > 0 && !isSparkline && (
                <div className={styles.labelsContainer}>
                    <svg className={styles.labelsSvg} width="100%" height="18" aria-hidden="true">
                        {labelIndices.map((idx) => {
                            const total = labels.length;
                            const x = total > 1 ? (idx * 100) / (total - 1) : 50;

                            return (
                                <text
                                    key={idx}
                                    x={`${x}%`}
                                    y="13"
                                    textAnchor={idx === 0 ? 'start' : idx === total - 1 ? 'end' : 'middle'}
                                    className={styles.labelText}
                                >
                                    {formatChartLabel(labels[idx])}
                                </text>
                            );
                        })}
                    </svg>
                </div>
            )}
        </div>
    );
}

export default LineChart;
