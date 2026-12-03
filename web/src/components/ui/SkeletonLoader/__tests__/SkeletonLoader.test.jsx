import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SkeletonLoader from '../SkeletonLoader.jsx';

describe('SkeletonLoader', () => {
    it('renders accessible status container with default text variant', () => {
        render(<SkeletonLoader />);
        const loader = screen.getByRole('status', { name: 'Cargando contenido...' });
        expect(loader).toBeInTheDocument();
        expect(loader).toHaveAttribute('aria-busy', 'true');
        expect(loader).toHaveAttribute('data-variant', 'text');
    });

    it('renders specified count of card or table skeleton items with custom ariaLabel', () => {
        const { rerender } = render(
            <SkeletonLoader variant="card" count={3} ariaLabel="Cargando tarjetas" />
        );
        let loader = screen.getByRole('status', { name: 'Cargando tarjetas' });
        expect(loader).toHaveAttribute('data-variant', 'card');
        expect(loader.querySelectorAll('[data-skeleton-item="true"]')).toHaveLength(3);

        rerender(<SkeletonLoader variant="table" count={4} ariaLabel="Cargando tabla" />);
        loader = screen.getByRole('status', { name: 'Cargando tabla' });
        expect(loader).toHaveAttribute('data-variant', 'table');
        expect(loader.querySelectorAll('[data-skeleton-row="true"]')).toHaveLength(4);
    });
});
