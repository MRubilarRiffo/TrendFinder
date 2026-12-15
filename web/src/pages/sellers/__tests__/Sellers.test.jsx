import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { mockSellers } from '../../../test/handlers.js';
import Sellers from '../Sellers.jsx';

function ProductsDestinationProbe() {
    const location = useLocation();
    return (
        <div data-testid="products-destination">
            {location.pathname}
            {location.search}
        </div>
    );
}

describe('Sellers Page (MSW Integration)', () => {
    const renderSellers = () =>
        render(
            <MemoryRouter initialEntries={['/sellers']}>
                <Routes>
                    <Route path="/sellers" element={<Sellers />} />
                    <Route path="/products" element={<ProductsDestinationProbe />} />
                </Routes>
            </MemoryRouter>
        );

    it('renderiza el directorio de vendedores en DataTable y navega a /products?sellerId=:id preservando el periodo', async () => {
        const user = userEvent.setup();
        renderSellers();

        await waitFor(() => {
            expect(screen.getByText('Importadora Glopi')).toBeInTheDocument();
        });

        expect(screen.getByText('Tienda: glopi.cl')).toBeInTheDocument();
        expect(screen.getByText('Comercializadora Andes')).toBeInTheDocument();

        const table = screen.getByRole('table');
        const headers = within(table).getAllByRole('columnheader');
        expect(headers).toHaveLength(5);
        expect(within(table).getByText('380 uds.')).toBeInTheDocument();

        await user.click(within(table).getByText('Importadora Glopi'));
        expect(screen.getByTestId('products-destination')).toHaveTextContent('/products?sellerId=12&days=7');
    });

    it('filtra por búsqueda, país, insignia, orden y soporta periodo personalizado y paginación por cursor', async () => {
        const user = userEvent.setup();
        const capturedRequests = [];

        server.use(
            http.get('*/api/sellers', ({ request }) => {
                const url = new URL(request.url);
                capturedRequests.push({
                    q: url.searchParams.get('q'),
                    country: url.searchParams.get('country'),
                    badge: url.searchParams.get('badge'),
                    sortBy: url.searchParams.get('sortBy'),
                    days: url.searchParams.get('days'),
                    startDate: url.searchParams.get('startDate'),
                    endDate: url.searchParams.get('endDate'),
                    cursor: url.searchParams.get('cursor')
                });

                const cursor = url.searchParams.get('cursor');
                const isPage2 = cursor === 'sellers-next';
                return HttpResponse.json({
                    success: true,
                    periodDays: 7,
                    pagination: {
                        nextCursor: isPage2 ? null : 'sellers-next',
                        prevCursor: isPage2 ? 'sellers-prev' : null,
                        hasMore: !isPage2,
                        limit: 10
                    },
                    data: isPage2 ? [mockSellers[1]] : [mockSellers[0]]
                });
            })
        );

        renderSellers();

        await waitFor(() => {
            expect(screen.getByText('Importadora Glopi')).toBeInTheDocument();
        });

        await user.type(screen.getByRole('searchbox', { name: /Buscar vendedor/i }), 'glopi');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(capturedRequests.some((req) => req.q === 'glopi')).toBe(true);
        });

        await user.selectOptions(screen.getByLabelText(/País/i), 'Chile');
        await user.selectOptions(screen.getByLabelText(/Insignia/i), 'PREMIUM');
        await user.selectOptions(screen.getByLabelText(/Ordenar/i), 'name_asc');

        await waitFor(() => {
            expect(
                capturedRequests.some(
                    (req) => req.country === 'Chile' && req.badge === 'PREMIUM' && req.sortBy === 'name_asc'
                )
            ).toBe(true);
        });

        // Paginación por cursor
        const nextBtn = screen.getByRole('button', { name: /Siguiente/i });
        await user.click(nextBtn);

        await waitFor(() => {
            expect(screen.getByText('Comercializadora Andes')).toBeInTheDocument();
        });
        expect(capturedRequests.some((req) => req.cursor === 'sellers-next')).toBe(true);

        // Rango personalizado
        await user.selectOptions(screen.getByLabelText(/Periodo/i), 'custom');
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

        // Al pulsar una fila con rango personalizado, preserva startDate y endDate en /products
        await user.click(screen.getByText('Importadora Glopi'));
        expect(screen.getByTestId('products-destination')).toHaveTextContent(
            '/products?sellerId=12&startDate=2026-03-01&endDate=2026-03-10'
        );
    });

    it('muestra alerta de error cuando el endpoint de vendedores falla', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        server.use(http.get('*/api/sellers', () => HttpResponse.json({ success: false }, { status: 500 })));

        renderSellers();

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(
                /No se pudo cargar el listado de vendedores/i
            );
        });
        consoleSpy.mockRestore();
    });
});
