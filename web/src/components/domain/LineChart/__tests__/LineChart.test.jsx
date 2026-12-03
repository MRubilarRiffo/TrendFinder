import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LineChart from '../LineChart.jsx';
import { formatChartLabel, processSeries } from '../chartUtils.js';

describe('LineChart y utilidades', () => {
    it('formatChartLabel formatea fechas ISO y YYYY-MM-DD a DD/MM', () => {
        expect(formatChartLabel('2026-03-07')).toBe('07/03');
        expect(formatChartLabel('2026-03-01T14:30:00.000Z')).toBe('01/03');
        expect(formatChartLabel('Semana 1')).toBe('Semana 1');
        expect(formatChartLabel('')).toBe('');
        expect(formatChartLabel(null)).toBe('');
    });

    it('processSeries normaliza series simples, planas y múltiples', () => {
        const empty = processSeries({ data: [] });
        expect(empty.hasData).toBe(false);
        expect(empty.maxDataLength).toBe(0);

        const flat = processSeries({ data: [10, 10, 10] });
        expect(flat.hasData).toBe(true);
        expect(flat.series[0].points.every((point) => point.y === 50)).toBe(true);

        const multi = processSeries({
            series: [
                { name: 'Ventas', data: [10, 20], color: '#111111' },
                { name: 'Visitas', data: [100, 200], dashed: true, isCurrency: false }
            ]
        });
        expect(multi.hasData).toBe(true);
        expect(multi.maxDataLength).toBe(2);
        expect(multi.series).toHaveLength(2);
        expect(multi.series[1].dashed).toBe(true);
        expect(multi.series[0].fill).toBe(true);
        expect(multi.series[1].fill).toBe(false);
    });

    it('muestra estado vacío accesible cuando no hay datos', () => {
        render(<LineChart data={[]} height={200} />);
        expect(screen.getByText('Sin datos para este periodo')).toBeInTheDocument();
    });

    it('renderiza en modo sparkline sin etiquetas X ni puntos fijos', () => {
        const { container } = render(<LineChart data={[10, 20, 15, 30]} height={42} />);
        expect(container.querySelector('polyline')).toBeInTheDocument();
        expect(container.querySelectorAll('circle')).toHaveLength(0);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('genera gradientes SVG únicos mediante useId entre múltiples instancias', () => {
        const { container } = render(
            <div>
                <LineChart data={[1, 2, 3]} height={42} />
                <LineChart data={[4, 5, 6]} height={42} />
            </div>
        );

        const gradients = Array.from(container.querySelectorAll('linearGradient'));
        expect(gradients).toHaveLength(2);
        expect(gradients[0].id).not.toBe(gradients[1].id);
    });

    it('muestra tooltip flotante al interactuar con ratón y teclado en modo interactivo', () => {
        render(
            <LineChart
                data={[10, 25, 40]}
                labels={['2026-03-01', '2026-03-02', '2026-03-03']}
                height={280}
                ariaLabel="Gráfica de tendencia de ventas"
            />
        );

        const region = screen.getByRole('region', { name: 'Gráfica de tendencia de ventas' });
        expect(screen.getByText('01/03')).toBeInTheDocument();
        expect(screen.getByText('03/03')).toBeInTheDocument();

        // Navegación por teclado: ArrowRight selecciona el primer y segundo punto
        fireEvent.keyDown(region, { key: 'ArrowRight' });
        expect(screen.getByRole('tooltip')).toHaveTextContent('01/03');
        expect(screen.getByRole('tooltip')).toHaveTextContent('10');

        fireEvent.keyDown(region, { key: 'ArrowRight' });
        expect(screen.getByRole('tooltip')).toHaveTextContent('02/03');
        expect(screen.getByRole('tooltip')).toHaveTextContent('25');

        fireEvent.keyDown(region, { key: 'ArrowLeft' });
        expect(screen.getByRole('tooltip')).toHaveTextContent('01/03');

        fireEvent.keyDown(region, { key: 'Escape' });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });
});
