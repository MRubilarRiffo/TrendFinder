import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PeriodFilter from '../PeriodFilter.jsx';

describe('PeriodFilter Component', () => {
    it('emite los días predefinidos al cambiar de periodo y oculta el calendario personalizado', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();

        render(<PeriodFilter onChange={onChange} />);

        const select = screen.getByLabelText(/Periodo de tendencia/i);
        expect(select).toHaveValue('7');

        await user.selectOptions(select, '15');
        expect(onChange).toHaveBeenCalledWith({
            days: 15,
            startDate: null,
            endDate: null
        });
        expect(screen.queryByLabelText(/Fecha inicio/i)).not.toBeInTheDocument();
    });

    it('valida fechas vacías, startDate > endDate, aplica rango válido y enlaza min/max', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();

        render(<PeriodFilter onChange={onChange} label="Ventana temporal" />);

        const select = screen.getByLabelText(/Ventana temporal/i);
        await user.selectOptions(select, 'custom');

        expect(onChange).not.toHaveBeenCalled();

        const startInput = screen.getByLabelText(/Fecha inicio/i);
        const endInput = screen.getByLabelText(/Fecha fin/i);
        const applyBtn = screen.getByRole('button', { name: /Aplicar rango/i });

        await user.click(applyBtn);
        expect(screen.getByRole('alert')).toHaveTextContent(/Selecciona fecha de inicio y fecha de fin/i);
        expect(onChange).not.toHaveBeenCalled();

        await user.type(startInput, '2026-03-20');
        expect(endInput).toHaveAttribute('min', '2026-03-20');

        await user.type(endInput, '2026-03-10');
        expect(startInput).toHaveAttribute('max', '2026-03-10');

        await user.click(applyBtn);
        expect(screen.getByRole('alert')).toHaveTextContent(
            /La fecha de inicio debe ser menor o igual a la fecha de fin/i
        );
        expect(onChange).not.toHaveBeenCalled();

        await user.clear(endInput);
        await user.type(endInput, '2026-03-25');
        await user.click(applyBtn);

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(onChange).toHaveBeenCalledWith({
            days: null,
            startDate: '2026-03-20',
            endDate: '2026-03-25'
        });

        await user.selectOptions(select, '7');
        expect(screen.queryByLabelText(/Fecha inicio/i)).not.toBeInTheDocument();
        expect(onChange).toHaveBeenLastCalledWith({
            days: 7,
            startDate: null,
            endDate: null
        });
    });

    it('sincroniza su estado cuando se utiliza en modo controlado con prop value (URL / Atrás-Adelante)', () => {
        const onChange = vi.fn();
        const { rerender } = render(
            <PeriodFilter value={{ days: 15, startDate: null, endDate: null }} onChange={onChange} />
        );

        const select = screen.getByLabelText(/Periodo de tendencia/i);
        expect(select).toHaveValue('15');
        expect(screen.queryByLabelText(/Fecha inicio/i)).not.toBeInTheDocument();

        rerender(
            <PeriodFilter
                value={{ days: null, startDate: '2026-03-01', endDate: '2026-03-10' }}
                onChange={onChange}
            />
        );

        expect(select).toHaveValue('custom');
        expect(screen.getByLabelText(/Fecha inicio/i)).toHaveValue('2026-03-01');
        expect(screen.getByLabelText(/Fecha fin/i)).toHaveValue('2026-03-10');

        rerender(<PeriodFilter value={{ days: 30, startDate: null, endDate: null }} onChange={onChange} />);

        expect(select).toHaveValue('30');
        expect(screen.queryByLabelText(/Fecha inicio/i)).not.toBeInTheDocument();
    });
});
