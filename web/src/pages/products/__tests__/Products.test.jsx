import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { mockTrendingProducts } from '../../../test/handlers.js';
import Products from '../Products.jsx';

function LocationProbe() {
    const location = useLocation();
    return (
        <div data-testid="location-probe">
            {location.pathname}
            {location.search}
        </div>
    );
}

function ProductTargetProbe() {
    const location = useLocation();
    return <div data-testid="product-from">{location.state?.from || 'none'}</div>;
}

describe('Products Page (MSW Integration)', () => {
    const renderProducts = (initialEntry = '/products') =>
        render(
            <MemoryRouter initialEntries={[initialEntry]}>
                <Routes>
                    <Route
                        path="/products"
                        element={
                            <>
                                <Products />
                                <LocationProbe />
                            </>
                        }
                    />
                    <Route path="/product/:id" element={<ProductTargetProbe />} />
                    <Route path="/sellers" element={<div>Vista Vendedores</div>} />
                </Routes>
            </MemoryRouter>
        );

    it('renderiza buscador, simulador colapsado por defecto y DataTable con stock y 8 criterios de ordenamiento', async () => {
        renderProducts();

        expect(screen.getByRole('heading', { level: 1, name: 'Productos y Tendencias' })).toBeInTheDocument();
        expect(screen.getByRole('searchbox', { name: /Término de búsqueda/i })).toBeInTheDocument();

        // El simulador inicia colapsado por defecto (defaultOpen={false})
        const toggleSimulatorBtn = screen.getByRole('button', { name: /Configurar/i });
        expect(toggleSimulatorBtn).toHaveAttribute('aria-expanded', 'false');

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        // Verifica DataTable con las 7 columnas (incluye Stock)
        const table = screen.getByRole('table');
        const headers = within(table).getAllByRole('columnheader');
        expect(headers).toHaveLength(7);
        expect(within(table).getByText('Stock')).toBeInTheDocument();
        expect(within(table).getByText('150 uds.')).toBeInTheDocument();
        expect(within(table).getByText('8 uds.')).toBeInTheDocument();
        expect(within(table).getByText('Reloj Smartwatch Ultra')).toBeInTheDocument();

        // Sin sellerId no se muestran productos con 0 ventas
        expect(within(table).queryByText('Lámpara Solar Jardín')).not.toBeInTheDocument();

        // Verifica los 8 criterios de ordenamiento
        const sortSelect = screen.getByLabelText(/Ordenar por criterio/i);
        const options = Array.from(sortSelect.options).map((opt) => opt.value);
        expect(options).toEqual([
            'profit',
            'sales',
            'sales_asc',
            'dropScore',
            'revenue',
            'performance',
            'trend',
            'breakout'
        ]);
    });

    it('sincroniza periodo, país y ordenamiento con URLSearchParams y pasa state.from al abrir /product/:id', async () => {
        const user = userEvent.setup();
        renderProducts();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        await user.selectOptions(screen.getByLabelText(/Periodo de tendencia/i), '30');
        await user.selectOptions(screen.getByLabelText(/Filtrar por país/i), 'Chile');
        await user.selectOptions(screen.getByLabelText(/Ordenar por criterio/i), 'dropScore');

        await waitFor(() => {
            const urlText = screen.getByTestId('location-probe').textContent;
            expect(urlText).toContain('days=30');
            expect(urlText).toContain('country=Chile');
            expect(urlText).toContain('sortBy=dropScore');
        });

        await waitFor(() => {
            expect(screen.getByText('Reloj Smartwatch Ultra')).toBeInTheDocument();
        });

        const detailLink = screen.getAllByRole('link', { name: /Ver Detalles/i })[0];
        await user.click(detailLink);

        expect(screen.getByTestId('product-from').textContent).toContain('/products?');
        expect(screen.getByTestId('product-from').textContent).toContain('country=Chile');
    });

    it('renderiza cabecera contextual de vendedor cuando sellerId está activo, incluye productos con 0 ventas y permite quitar el filtro', async () => {
        const user = userEvent.setup();
        renderProducts('/products?sellerId=12&days=15&sortBy=sales_asc');

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeInTheDocument();
        });

        // KPIs del vendedor y ocultamiento del buscador global cuando hay sellerId
        expect(screen.getByText('Productos en catálogo')).toBeInTheDocument();
        expect(screen.getByText('Unidades vendidas')).toBeInTheDocument();
        expect(screen.getByText('Stock total')).toBeInTheDocument();
        expect(screen.queryByRole('searchbox', { name: /Término de búsqueda/i })).not.toBeInTheDocument();

        // Periodo y orden inicializados desde la URL
        expect(screen.getByLabelText(/Periodo de tendencia/i)).toHaveValue('15');
        expect(screen.getByLabelText(/Ordenar por criterio/i)).toHaveValue('sales_asc');

        // Producto con 0 ventas aparece primero en sales_asc
        await waitFor(() => {
            expect(screen.getByText('Lámpara Solar Jardín')).toBeInTheDocument();
        });
        const rows = within(screen.getByRole('table')).getAllByRole('row');
        expect(within(rows[1]).getByText('Lámpara Solar Jardín')).toBeInTheDocument();

        // Quitar filtro limpia sellerId de la URL y restaura la vista global
        await user.click(screen.getByRole('button', { name: /Quitar filtro/i }));

        await waitFor(() => {
            expect(screen.getByTestId('location-probe').textContent).not.toContain('sellerId=');
            expect(
                screen.getByRole('heading', { level: 1, name: 'Productos y Tendencias' })
            ).toBeInTheDocument();
        });
    });

    it('muestra estado de error limpio cuando el vendedor filtrado devuelve 404', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        renderProducts('/products?sellerId=999');

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(
                /No se encontraron datos para este vendedor/i
            );
        });

        expect(screen.getByRole('link', { name: /Vendedores/i })).toHaveAttribute('href', '/sellers');
        expect(screen.getByRole('button', { name: /Quitar filtro/i })).toBeInTheDocument();
        consoleSpy.mockRestore();
    });

    it('permite expandir el simulador financiero y recalcular precios de la tabla y búsqueda activa', async () => {
        const user = userEvent.setup();
        renderProducts();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));
        await waitFor(() => {
            expect(screen.getByText('$ 59.900')).toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: /Configurar/i }));
        const deliveryRateInput = await screen.findByLabelText(/Efectividad Entrega/i);
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '85');
        await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

        expect(await screen.findByText('$ 48.529', {}, { timeout: 4000 })).toBeInTheDocument();
    });

    it('gestiona paginación por cursor Anterior y Siguiente y soporta rango personalizado', async () => {
        const user = userEvent.setup();
        const capturedRequests = [];

        server.use(
            http.get('*/api/sales', ({ request }) => {
                const url = new URL(request.url);
                capturedRequests.push({
                    days: url.searchParams.get('days'),
                    startDate: url.searchParams.get('startDate'),
                    endDate: url.searchParams.get('endDate'),
                    cursor: url.searchParams.get('cursor')
                });

                return HttpResponse.json({
                    success: true,
                    data: mockTrendingProducts.slice(0, 2),
                    pagination: { prevCursor: null, nextCursor: 'next-cursor-token' }
                });
            })
        );

        renderProducts();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: /Siguiente/i }));
        await waitFor(() => {
            expect(capturedRequests.some((req) => req.cursor === 'next-cursor-token')).toBe(true);
        });

        await user.selectOptions(screen.getByLabelText(/Periodo de tendencia/i), 'custom');
        await user.type(screen.getByLabelText(/Fecha inicio/i), '2026-03-01');
        await user.type(screen.getByLabelText(/Fecha fin/i), '2026-03-10');
        await user.click(screen.getByRole('button', { name: /Aplicar rango/i }));

        await waitFor(() => {
            expect(
                capturedRequests.some(
                    (req) =>
                        req.startDate === '2026-03-01' &&
                        req.endDate === '2026-03-10' &&
                        req.days === null &&
                        req.cursor === null
                )
            ).toBe(true);
        });
    });
});
