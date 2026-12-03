import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FiPlus } from 'react-icons/fi';
import CustomButton from '../CustomButton.jsx';

describe('CustomButton', () => {
    it('renders children and defaults to type="button"', () => {
        render(<CustomButton>Guardar cambios</CustomButton>);
        const button = screen.getByRole('button', { name: 'Guardar cambios' });
        expect(button).toBeInTheDocument();
        expect(button).toHaveAttribute('type', 'button');
    });

    it('applies variant and size data/class attributes and custom className', () => {
        const { rerender } = render(
            <CustomButton variant="secondary" size="lg" className="custom-extra">
                Secundario
            </CustomButton>
        );
        const button = screen.getByRole('button', { name: 'Secundario' });
        expect(button).toHaveAttribute('data-variant', 'secondary');
        expect(button).toHaveAttribute('data-size', 'lg');
        expect(button).toHaveClass('custom-extra');

        for (const variant of ['primary', 'outlined', 'icon', 'icon-light', 'icon-error']) {
            rerender(
                <CustomButton variant={variant} aria-label={`Botón ${variant}`}>
                    <FiPlus />
                </CustomButton>
            );
            expect(screen.getByRole('button', { name: `Botón ${variant}` })).toHaveAttribute(
                'data-variant',
                variant
            );
        }
    });

    it('forwards native ref directly to the button element', () => {
        const ref = createRef();
        render(<CustomButton ref={ref}>Referencia</CustomButton>);
        expect(ref.current).toBeInstanceOf(HTMLButtonElement);
        expect(ref.current.textContent).toContain('Referencia');
    });

    it('handles click events and disables interaction when disabled or loading', async () => {
        const user = userEvent.setup();
        const handleClick = vi.fn();

        const { rerender } = render(<CustomButton onClick={handleClick}>Enviar</CustomButton>);
        await user.click(screen.getByRole('button', { name: 'Enviar' }));
        expect(handleClick).toHaveBeenCalledTimes(1);

        rerender(
            <CustomButton onClick={handleClick} disabled>
                Deshabilitado
            </CustomButton>
        );
        const disabledBtn = screen.getByRole('button', { name: 'Deshabilitado' });
        expect(disabledBtn).toBeDisabled();
        await user.click(disabledBtn);
        expect(handleClick).toHaveBeenCalledTimes(1);

        rerender(
            <CustomButton onClick={handleClick} loading>
                Procesando
            </CustomButton>
        );
        const loadingBtn = screen.getByRole('button', { name: /Procesando/i });
        expect(loadingBtn).toBeDisabled();
        expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
        await user.click(loadingBtn);
        expect(handleClick).toHaveBeenCalledTimes(1);
    });
});
