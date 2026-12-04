import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProductImage from '../ProductImage.jsx';

describe('ProductImage', () => {
    it('renderiza la etiqueta img con src, alt, loading lazy y ref nativa cuando la URL es válida', () => {
        const ref = createRef();
        render(<ProductImage ref={ref} src="https://cdn.example.com/producto.jpg" alt="Cepillo Térmico" />);

        const img = screen.getByRole('img', { name: 'Cepillo Térmico' });
        expect(img.tagName).toBe('IMG');
        expect(img).toHaveAttribute('src', 'https://cdn.example.com/producto.jpg');
        expect(img).toHaveAttribute('loading', 'lazy');
        expect(ref.current).toBe(img);
    });

    it('muestra el placeholder Soft-UI cuando la imagen falla al cargar', () => {
        const { container } = render(
            <ProductImage src="https://cdn.dropi.co/roto.jpg" alt="Reloj Inteligente" size="md" />
        );

        const img = screen.getByRole('img', { name: 'Reloj Inteligente' });
        fireEvent.error(img);

        expect(container.querySelector('img')).not.toBeInTheDocument();
        const placeholder = screen.getByRole('img', { name: 'Reloj Inteligente' });
        expect(placeholder.tagName).toBe('DIV');
        expect(placeholder.querySelector('svg')).toBeInTheDocument();
        expect(screen.getByText('Sin imagen')).toBeInTheDocument();
    });

    it('muestra el placeholder inmediatamente cuando src es nulo, indefinido o vacío', () => {
        const { rerender, container } = render(<ProductImage src={null} alt="Sin URL" size="sm" />);
        expect(container.querySelector('img')).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Sin URL' })).toBeInTheDocument();
        // En tamaño pequeño (miniaturas de tabla) oculta el texto para no saturar
        expect(screen.queryByText('Sin imagen')).not.toBeInTheDocument();

        rerender(<ProductImage src="   " alt="Espacios" size="lg" />);
        expect(container.querySelector('img')).not.toBeInTheDocument();
        expect(screen.getByText('Sin imagen')).toBeInTheDocument();
    });

    it('recupera la etiqueta img automáticamente si la prop src cambia a una nueva URL', () => {
        const { rerender, container } = render(
            <ProductImage src="https://cdn.dropi.co/roto.jpg" alt="Producto" />
        );

        fireEvent.error(screen.getByRole('img', { name: 'Producto' }));
        expect(container.querySelector('img')).not.toBeInTheDocument();

        rerender(<ProductImage src="https://cdn.example.com/nuevo.jpg" alt="Producto" />);
        const recoveredImg = screen.getByRole('img', { name: 'Producto' });
        expect(recoveredImg.tagName).toBe('IMG');
        expect(recoveredImg).toHaveAttribute('src', 'https://cdn.example.com/nuevo.jpg');
    });
});
