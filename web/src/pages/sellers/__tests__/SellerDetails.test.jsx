import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { mockSellerProducts } from '../../../test/handlers.js';
import SellerDetails from '../SellerDetails.jsx';

describe('SellerDetails Page (MSW Integration)', () => {
    const renderDetails = (initialEntry = '/sellers/12') =>
        render(
            <MemoryRouter initialEntries={[initialEntry]}>
                <Routes>
                    <Route path="/sellers/:id" element={<SellerDetails />} />
                    <Route path="/sellers" element={<div>Listado de Vendedores</div>} />
                    <Route path="/product/:id" element={<div>Ficha Producto</div>} />
                </Routes>
            </MemoryRouter>
        );

    it('renderiza perfil del vendedor, 3 StatCards y productos en ProductCard compact sin simulador financiero', async () => {
        const user = userEvent.setup();
        renderDetails();

        expect(screen.getByLabelText(/Cargando información del vendedor/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 1, name: 'Importadora Glopi' })).toBeInTheDocument();
        });

        expect(screen.getByText('Tienda: glopi.cl')).toBeInTheDocument();
        expect(screen.getByText('Dropi ID: 2563')).toBeInTheDocument();
        expect(screen.getByText('PREMIUM')).toBeInTheDocument();
        expect(screen.getByText('SUPPLIER PREMIUM')).toBeInTheDocument();

        // 3 StatCards
        expect(screen.getByText('Productos en catálogo')).toBeInTheDocument();
        expect(screen.getByText('24')).toBeInTheDocument();
        expect(screen.getByText('Unidades vendidas')).toBeInTheDocument();
        expect(screen.getByText('380')).toBeInTheDocument();
        expect(screen.getByText('Stock total')).toBeInTheDocument();

        // Sin simulador financiero
        expect(screen.queryByText(/Simulador Financiero/i)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Recalcular Precios/i })).not.toBeInTheDocument();

        // Productos en ProductCard compact
        const productLink = await screen.findByRole('link', { name: /Depiladora Láser IPL/i });
        expect(productLink).toHaveAttribute('href', '/product/prod-101');
        expect(screen.getByText('Belleza')).toBeInTheDocument();

        await user.click(productLink);
        expect(screen.getByText('Ficha Producto')).toBeInTheDocument();
    });

    it('actualiza métricas al cambiar periodo y soporta ordenamiento y paginación por cursor en productos', async () => {
        const user = userEvent.setup();
        const sellerDetailRequests = [];
        const sellerProductRequests = [];

        server.use(
            http.get('*/api/sellers/:id/products', ({ request }) => {
                const url = new URL(request.url);
                const sortBy = url.searchParams.get('sortBy');
                const cursor = url.searchParams.get('cursor');
                sellerProductRequests.push({ sortBy, cursor });

                const isPage2 = cursor === 'p-next';
                return HttpResponse.json({
                    success: true,
                    sellerId: 12,
                    pagination: {
                        nextCursor: isPage2 ? null : 'p-next',
                        prevCursor: isPage2 ? 'p-prev' : null,
                        hasMore: !isPage2,
                        limit: 12
                    },
                    data: isPage2 ? [mockSellerProducts[1]] : [mockSellerProducts[0]]
                });
            }),
            http.get('*/api/sellers/:id', ({ request }) => {
                const url = new URL(request.url);
                sellerDetailRequests.push({
                    days: url.searchParams.get('days'),
                    startDate: url.searchParams.get('startDate'),
                    endDate: url.searchParams.get('endDate')
                });

                const is30Days = url.searchParams.get('days') === '30';
                return HttpResponse.json({
                    success: true,
                    periodDays: Number(url.searchParams.get('days')) || 7,
                    data: {
                        id: 12,
                        dropiId: 2563,
                        country: 'Chile',
                        name: 'Importadora Glopi',
                        storeName: 'glopi.cl',
                        badge: 'PREMIUM',
                        planName: 'SUPPLIER PREMIUM',
                        productCount: 24,
                        totalStock: 1450,
                        totalUnitsSold: is30Days ? 999 : 380
                    }
                });
            })
        );

        renderDetails();

        await waitFor(() => {
            expect(screen.getByText('380')).toBeInTheDocument();
        });

        await user.selectOptions(screen.getByLabelText(/Periodo de métricas del vendedor/i), '30');
        await waitFor(() => {
            expect(screen.getByText('999')).toBeInTheDocument();
        });
        expect(sellerDetailRequests.some((req) => req.days === '30')).toBe(true);

        await user.selectOptions(screen.getByLabelText(/Ordenar productos/i), 'stock_desc');
        await waitFor(() => {
            expect(sellerProductRequests.some((req) => req.sortBy === 'stock_desc')).toBe(true);
        });

        await user.click(screen.getByRole('button', { name: /Página siguiente de productos/i }));
        await waitFor(() => {
            expect(screen.getByText('Reloj Smartwatch Ultra')).toBeInTheDocument();
        });
        expect(sellerProductRequests.some((req) => req.cursor === 'p-next')).toBe(true);
    });

    it('muestra estado de error con enlace de regreso cuando el vendedor no existe', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        renderDetails('/sellers/999');

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: 'Error' })).toBeInTheDocument();
        });

        expect(screen.getByText(/No se encontraron datos para este vendedor/i)).toBeInTheDocument();
        const backLink = screen.getByRole('link', { name: /Volver a Vendedores/i });
        expect(backLink).toHaveAttribute('href', '/sellers');
        consoleSpy.mockRestore();
    });
});
