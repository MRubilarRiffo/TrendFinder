import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FiGlobe } from 'react-icons/fi';
import CustomSelect from '../CustomSelect.jsx';

describe('CustomSelect', () => {
    const countryOptions = [
        { value: '', label: 'Todos los países' },
        { value: 'Colombia', label: 'Colombia' },
        { value: 'Chile', label: 'Chile' }
    ];

    it('associates label with select via useId and renders options array', () => {
        render(<CustomSelect label="País" options={countryOptions} defaultValue="Colombia" />);
        const select = screen.getByLabelText('País');
        expect(select).toBeInTheDocument();
        expect(select.id).toBeTruthy();
        expect(select).toHaveValue('Colombia');
        expect(screen.getAllByRole('option')).toHaveLength(3);
    });

    it('supports children options, explicit id, icon, and native ref forwarding', async () => {
        const user = userEvent.setup();
        const ref = createRef();
        const handleChange = vi.fn();

        render(
            <CustomSelect
                id="sort-select"
                label="Ordenar por"
                icon={<FiGlobe data-testid="select-icon" />}
                ref={ref}
                onChange={handleChange}
                defaultValue="dropScore"
            >
                <option value="dropScore">Mayor DropScore</option>
                <option value="volume">Mayor Volumen</option>
            </CustomSelect>
        );

        expect(screen.getByTestId('select-icon')).toBeInTheDocument();
        const select = screen.getByLabelText('Ordenar por');
        expect(select).toHaveAttribute('id', 'sort-select');
        expect(ref.current).toBeInstanceOf(HTMLSelectElement);

        await user.selectOptions(select, 'volume');
        expect(select).toHaveValue('volume');
        expect(handleChange).toHaveBeenCalled();
    });

    it('renders accessible error message with role="alert" and aria-describedby', () => {
        render(<CustomSelect label="Periodo" options={countryOptions} error="Selección requerida" />);
        const select = screen.getByLabelText('Periodo');
        const alert = screen.getByRole('alert');

        expect(alert).toHaveTextContent('Selección requerida');
        expect(select).toHaveAttribute('aria-invalid', 'true');
        expect(select).toHaveAttribute('aria-describedby', alert.id);
    });
});
