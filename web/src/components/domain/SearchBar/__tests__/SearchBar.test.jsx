import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchBar from '../SearchBar.jsx';

describe('SearchBar Component', () => {
    it('valida mínimo 2 caracteres, limpia el texto y dispara onSubmit con el valor recortado', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        const onClear = vi.fn();

        function Harness() {
            const [value, setValue] = useState('');
            return (
                <SearchBar
                    value={value}
                    onChange={setValue}
                    onSubmit={onSubmit}
                    onClear={onClear}
                    ariaLabel="Buscar elemento"
                />
            );
        }

        render(<Harness />);

        const form = screen.getByRole('search');
        const input = screen.getByRole('searchbox', { name: /Buscar elemento/i });
        const submitBtn = screen.getByRole('button', { name: /Buscar/i });

        expect(input).toHaveAttribute('id');
        expect(submitBtn).toBeDisabled();

        await user.type(input, 'a');
        expect(submitBtn).toBeDisabled();

        fireEvent.submit(form);
        expect(screen.getByRole('alert')).toHaveTextContent(
            /Ingresa al menos 2 caracteres para realizar la búsqueda/i
        );
        expect(onSubmit).not.toHaveBeenCalled();

        await user.type(input, 'bc  ');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(submitBtn).toBeEnabled();

        await user.click(submitBtn);
        expect(onSubmit).toHaveBeenCalledWith('abc');

        await user.click(screen.getByRole('button', { name: /Limpiar texto/i }));
        expect(input).toHaveValue('');
        expect(onClear).toHaveBeenCalledTimes(1);
    });

    it('permite enviar vacío cuando allowEmpty es true sin permitir 1 carácter', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();

        function Harness() {
            const [value, setValue] = useState('');
            return (
                <SearchBar
                    value={value}
                    onChange={setValue}
                    onSubmit={onSubmit}
                    allowEmpty
                    ariaLabel="Buscar vendedor"
                />
            );
        }

        render(<Harness />);

        const submitBtn = screen.getByRole('button', { name: /Buscar/i });
        expect(submitBtn).toBeEnabled();

        await user.click(submitBtn);
        expect(onSubmit).toHaveBeenCalledWith('');

        await user.type(screen.getByRole('searchbox', { name: /Buscar vendedor/i }), 'x');
        expect(submitBtn).toBeDisabled();
    });
});
