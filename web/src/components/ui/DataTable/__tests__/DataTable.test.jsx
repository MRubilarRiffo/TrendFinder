import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DataTable from '../DataTable.jsx';

describe('DataTable', () => {
    const columns = [
        {
            key: 'name',
            header: 'Producto',
            render: (item) => <strong>{item.name}</strong>
        },
        {
            key: 'country',
            header: 'País'
        },
        {
            key: 'dropScore',
            header: 'DropScore',
            headerClassName: 'score-header',
            className: 'score-cell'
        }
    ];

    const sampleData = [
        { productId: 'p-1', name: 'Depiladora IPL', country: 'Colombia', dropScore: 88 },
        { productId: 'p-2', name: 'Smartwatch Ultra', country: 'Chile', dropScore: 65 }
    ];

    it('renders title, subtitle, actions, semantic table headers, and rows', () => {
        render(
            <DataTable
                title="Top Tendencias"
                subtitle="Productos con mayor aceleración"
                actions={<button type="button">Filtrar</button>}
                columns={columns}
                data={sampleData}
                getRowKey={(item) => item.productId}
            />
        );

        expect(screen.getByText('Top Tendencias')).toBeInTheDocument();
        expect(screen.getByText('Productos con mayor aceleración')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Filtrar' })).toBeInTheDocument();

        const table = screen.getByRole('table');
        expect(table).toBeInTheDocument();

        const scrollRegion = table.parentElement;
        expect(scrollRegion).toHaveAttribute('tabindex', '0');
        expect(scrollRegion).toHaveAttribute('aria-label');

        const headers = within(table).getAllByRole('columnheader');
        expect(headers).toHaveLength(3);
        headers.forEach((th) => expect(th).toHaveAttribute('scope', 'col'));
        expect(headers[2]).toHaveClass('score-header');

        const rows = within(table).getAllByRole('row');
        expect(rows).toHaveLength(3); // 1 fila de cabecera + 2 filas de cuerpo
        expect(screen.getByText('Depiladora IPL').tagName).toBe('STRONG');
        expect(screen.getByText('Chile')).toBeInTheDocument();
    });

    it('renders SkeletonLoader when loading is true', () => {
        render(<DataTable title="Cargando catálogo" columns={columns} data={sampleData} loading />);

        expect(screen.getByRole('status')).toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('renders emptyMessage when data is empty and not loading', () => {
        render(
            <DataTable
                title="Sin resultados"
                columns={columns}
                data={[]}
                emptyMessage="No hay productos disponibles para este filtro."
            />
        );

        expect(screen.getByText('No hay productos disponibles para este filtro.')).toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('renders cursor pagination controls and fires callbacks', async () => {
        const user = userEvent.setup();
        const onPrev = vi.fn();
        const onNext = vi.fn();

        render(
            <DataTable
                title="Paginación"
                columns={columns}
                data={sampleData}
                pagination={{
                    prevDisabled: true,
                    nextDisabled: false,
                    onPrev,
                    onNext,
                    info: 'Página 1'
                }}
            />
        );

        const prevBtn = screen.getByRole('button', { name: /Anterior/i });
        const nextBtn = screen.getByRole('button', { name: /Siguiente/i });

        expect(prevBtn).toBeDisabled();
        expect(nextBtn).toBeEnabled();
        expect(screen.getByText('Página 1')).toBeInTheDocument();

        await user.click(nextBtn);
        expect(onNext).toHaveBeenCalledTimes(1);
        expect(onPrev).not.toHaveBeenCalled();
    });
});
