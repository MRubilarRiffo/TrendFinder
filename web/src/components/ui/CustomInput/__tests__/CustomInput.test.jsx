import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FiSearch } from 'react-icons/fi';
import CustomInput from '../CustomInput.jsx';

describe('CustomInput', () => {
    it('associates label and input automatically using useId when no id is provided', () => {
        render(<CustomInput label="Nombre del producto" placeholder="Ej: Depiladora" />);
        const input = screen.getByLabelText('Nombre del producto');
        expect(input).toBeInTheDocument();
        expect(input.id).toBeTruthy();
        expect(input).toHaveAttribute('placeholder', 'Ej: Depiladora');
    });

    it('uses explicit id when provided and forwards native ref', () => {
        const ref = createRef();
        render(<CustomInput id="precio-producto" label="Costo" ref={ref} defaultValue="45000" />);
        const input = screen.getByLabelText('Costo');
        expect(input).toHaveAttribute('id', 'precio-producto');
        expect(ref.current).toBeInstanceOf(HTMLInputElement);
        expect(ref.current.value).toBe('45000');
    });

    it('renders optional icon and handles user typing', async () => {
        const user = userEvent.setup();
        const handleChange = vi.fn();
        render(
            <CustomInput
                label="Buscar"
                icon={<FiSearch data-testid="search-icon" />}
                onChange={handleChange}
            />
        );

        expect(screen.getByTestId('search-icon')).toBeInTheDocument();
        const input = screen.getByLabelText('Buscar');
        await user.type(input, 'Láser');
        expect(input).toHaveValue('Láser');
        expect(handleChange).toHaveBeenCalled();
    });

    it('displays accessible error message with role="alert" and aria-describedby', () => {
        render(<CustomInput label="Término" error="Ingresa al menos 2 caracteres" />);
        const input = screen.getByLabelText('Término');
        const alert = screen.getByRole('alert');

        expect(alert).toHaveTextContent('Ingresa al menos 2 caracteres');
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(input).toHaveAttribute('aria-describedby', alert.id);
    });
});
