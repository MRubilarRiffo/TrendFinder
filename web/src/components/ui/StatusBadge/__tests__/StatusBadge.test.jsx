import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FiZap } from 'react-icons/fi';
import StatusBadge from '../StatusBadge.jsx';

describe('StatusBadge', () => {
    it('renders label or children with semantic status attribute', () => {
        const { rerender } = render(<StatusBadge status="success" label="Ganador" />);
        const badge = screen.getByText('Ganador').closest('[data-status]');
        expect(badge).toHaveAttribute('data-status', 'success');

        rerender(<StatusBadge status="info">Despegue</StatusBadge>);
        expect(screen.getByText('Despegue').closest('[data-status]')).toHaveAttribute('data-status', 'info');
    });

    it('maps legacy/alias status names gracefully', () => {
        const { rerender } = render(<StatusBadge status="active" label="Activo" />);
        expect(screen.getByText('Activo').closest('[data-status]')).toHaveAttribute('data-status', 'success');

        rerender(<StatusBadge status="published" label="Publicado" />);
        expect(screen.getByText('Publicado').closest('[data-status]')).toHaveAttribute(
            'data-status',
            'success'
        );

        rerender(<StatusBadge status="draft" label="Borrador" />);
        expect(screen.getByText('Borrador').closest('[data-status]')).toHaveAttribute(
            'data-status',
            'warning'
        );

        rerender(<StatusBadge status="inactive" label="Inactivo" />);
        expect(screen.getByText('Inactivo').closest('[data-status]')).toHaveAttribute('data-status', 'error');

        rerender(<StatusBadge status="expired" label="Vencido" />);
        expect(screen.getByText('Vencido').closest('[data-status]')).toHaveAttribute('data-status', 'error');
    });

    it('renders optional dot and icon', () => {
        const { container } = render(
            <StatusBadge status="success" dot icon={<FiZap data-testid="badge-icon" />} label="En vivo" />
        );

        expect(screen.getByTestId('badge-icon')).toBeInTheDocument();
        expect(container.querySelector('[data-dot="true"]')).toBeInTheDocument();
    });
});
