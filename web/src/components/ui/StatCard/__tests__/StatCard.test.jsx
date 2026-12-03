import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FiTrendingUp } from 'react-icons/fi';
import StatCard from '../StatCard.jsx';

describe('StatCard', () => {
    it('renders title, value, unit, and optional icon', () => {
        render(
            <StatCard
                title="DropScore Promedio"
                value={88}
                unit="pts"
                icon={<FiTrendingUp data-testid="stat-icon" />}
                tone="success"
            />
        );

        expect(screen.getByText('DropScore Promedio')).toBeInTheDocument();
        expect(screen.getByText('88')).toBeInTheDocument();
        expect(screen.getByText('pts')).toBeInTheDocument();
        expect(screen.getByTestId('stat-icon')).toBeInTheDocument();
    });

    it('applies semantic tone attribute and custom className', () => {
        const { container, rerender } = render(
            <StatCard title="Stock Crítico" value={4} tone="danger" className="extra-card" />
        );
        expect(container.firstChild).toHaveAttribute('data-tone', 'danger');
        expect(container.firstChild).toHaveClass('extra-card');

        rerender(<StatCard title="Productos" value={120} tone="info" />);
        expect(container.firstChild).toHaveAttribute('data-tone', 'info');
    });
});
