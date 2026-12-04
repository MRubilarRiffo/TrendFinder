import { describe, it, expect } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { mockTrendingProducts } from '../../../test/handlers.js';
import Home from '../Home.jsx';

describe('Home Page (MSW Integration)', () => {
    const renderHome = () =>
        render(
            <MemoryRouter initialEntries={['/']}>
                <Home />
            </MemoryRouter>
        );

    it('renderiza marcadores de carga iniciales y luego el catálogo de últimos productos y tabla de tendencias', async () => {
        renderHome();

        expect(screen.getByLabelText(/Cargando últimos productos/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Cargando datos de la tabla/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        // Verifica anclas de navegación para el Sidebar
        expect(document.getElementById('search')).toBeInTheDocument();
        expect(document.getElementById('latest')).toBeInTheDocument();
        expect(document.getElementById('trending')).toBeInTheDocument();

        // Verifica el carrusel de últimos productos
        expect(screen.getByText('Humidificador Ultrasónico LED')).toBeInTheDocument();
        const latestLink = screen.getByRole('link', { name: /Humidificador Ultrasónico LED/i });
        expect(latestLink).toHaveAttribute('href', '/product/prod-201');

        // Verifica la tabla semántica DataTable con las 6 columnas y filas
        const table = screen.getByRole('table');
        const headers = within(table).getAllByRole('columnheader');
        expect(headers).toHaveLength(6);
        expect(within(table).getByText('Reloj Smartwatch Ultra')).toBeInTheDocument();

        // Verifica insignia GANADOR para DropScore >= 85 y SmartBadges
        expect(within(table).getByText('🔥 GANADOR')).toBeInTheDocument();
        expect(within(table).getByText('🔥 Despegue')).toBeInTheDocument();
        expect(within(table).getByText('💎 High Ticket')).toBeInTheDocument();
        expect(within(table).getByText('⚠️ Poco Stock')).toBeInTheDocument();

        // Verifica enlaces de acción hacia detalle de producto
        const detailLinks = within(table).getAllByRole('link', { name: /Ver Detalles/i });
        expect(detailLinks[0]).toHaveAttribute('href', '/product/prod-101');
    });

    it('muestra enlace externo a Dropi cuando un producto en tendencia carece de productId', async () => {
        server.use(
            http.get('*/api/sales', () =>
                HttpResponse.json({
                    success: true,
                    source: 'snapshot',
                    periodDays: 7,
                    data: [
                        {
                            ...mockTrendingProducts[0],
                            productId: null,
                            name: 'Producto Externo Dropi',
                            url: 'https://dropi.co/products/ext-1'
                        }
                    ],
                    pagination: { prevCursor: null, nextCursor: null }
                })
            )
        );

        renderHome();

        await waitFor(() => {
            expect(screen.getByText('Producto Externo Dropi')).toBeInTheDocument();
        });

        const externalLink = screen.getByRole('link', { name: /Ver en Dropi/i });
        expect(externalLink).toHaveAttribute('href', 'https://dropi.co/products/ext-1');
        expect(externalLink).toHaveAttribute('target', '_blank');
        expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('permite cambiar el filtro de días y ordenamiento disparando nuevas consultas y reiniciando el cursor', async () => {
        const user = userEvent.setup();
        const capturedRequests = [];

        server.use(
            http.get('*/api/sales', ({ request }) => {
                const url = new URL(request.url);
                capturedRequests.push({
                    days: url.searchParams.get('days'),
                    sortBy: url.searchParams.get('sortBy'),
                    cursor: url.searchParams.get('cursor')
                });

                return HttpResponse.json({
                    success: true,
                    source: 'snapshot',
                    periodDays: Number(url.searchParams.get('days')) || 7,
                    data: mockTrendingProducts,
                    pagination: { prevCursor: null, nextCursor: 'next-cursor-token' }
                });
            })
        );

        renderHome();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        const daysSelect = screen.getByLabelText(/Periodo/i);
        await user.selectOptions(daysSelect, '30');
        expect(daysSelect).toHaveValue('30');

        const sortSelect = screen.getByLabelText(/Ordenar por/i);
        await user.selectOptions(sortSelect, 'breakout');
        expect(sortSelect).toHaveValue('breakout');

        await waitFor(() => {
            expect(
                capturedRequests.some(
                    (req) => req.days === '30' && req.sortBy === 'breakout' && req.cursor === null
                )
            ).toBe(true);
        });
    });

    it('gestiona la paginación por cursor Anterior y Siguiente correctamente', async () => {
        const user = userEvent.setup();
        const capturedCursors = [];

        server.use(
            http.get('*/api/sales', ({ request }) => {
                const url = new URL(request.url);
                const reqCursor = url.searchParams.get('cursor');
                capturedCursors.push(reqCursor);

                return HttpResponse.json({
                    success: true,
                    source: 'snapshot',
                    periodDays: 7,
                    data: mockTrendingProducts,
                    pagination: {
                        prevCursor: reqCursor ? null : null,
                        nextCursor: 'next-cursor-token'
                    }
                });
            })
        );

        renderHome();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        const prevBtn = screen.getByRole('button', { name: /Anterior/i });
        const nextBtn = screen.getByRole('button', { name: /Siguiente/i });

        expect(prevBtn).toBeDisabled();
        expect(nextBtn).toBeEnabled();

        await user.click(nextBtn);

        await waitFor(() => {
            expect(capturedCursors).toContain('next-cursor-token');
            expect(prevBtn).toBeEnabled();
        });
    });

    it('recalcula tendencias y reinicia cursor sin volver a consultar /api/products/latest al aplicar parámetros financieros', async () => {
        const user = userEvent.setup();
        const capturedSalesUrls = [];
        let latestCalls = 0;

        server.use(
            http.get('*/api/products/latest', () => {
                latestCalls += 1;
                return HttpResponse.json({
                    success: true,
                    totalReturned: 1,
                    data: [
                        {
                            productId: 'prod-201',
                            name: 'Humidificador Ultrasónico LED',
                            country: 'Colombia',
                            price: '$ 32.000',
                            stock: 80,
                            image: 'https://via.placeholder.com/200'
                        }
                    ]
                });
            }),
            http.get('*/api/sales', ({ request }) => {
                capturedSalesUrls.push(request.url);
                const url = new URL(request.url);
                const isCustomRate = url.searchParams.get('deliveryRatePctCod') === '0.85';
                return HttpResponse.json({
                    success: true,
                    source: 'snapshot',
                    periodDays: 7,
                    data: mockTrendingProducts.map((item) =>
                        isCustomRate
                            ? { ...item, suggestedPriceCod: '$ 68.529', unitProfitCod: '$ 11.529' }
                            : item
                    ),
                    pagination: { prevCursor: null, nextCursor: 'next-cursor-token' }
                });
            })
        );

        renderHome();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });
        expect(screen.getByText('$ 32.000')).toBeInTheDocument();
        expect(latestCalls).toBe(1);

        // Avanzar una página primero para verificar que el simulador reinicia el cursor
        await user.click(screen.getByRole('button', { name: /Siguiente/i }));
        await waitFor(() => {
            expect(capturedSalesUrls.some((url) => url.includes('cursor=next-cursor-token'))).toBe(true);
        });

        const deliveryRateInput = await screen.findByLabelText(/Efectividad Entrega/i);
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '85');
        await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

        await waitFor(() => {
            const latestSalesUrl = capturedSalesUrls[capturedSalesUrls.length - 1];
            expect(latestSalesUrl).toContain('deliveryRatePctCod=0.85');
            expect(latestSalesUrl).not.toContain('cursor=');
            expect(screen.getAllByText('$ 68.529').length).toBeGreaterThan(0);
        });
        expect(latestCalls).toBe(1);
    });

    it('recalcula en vivo la búsqueda activa al aplicar parámetros en FinancialInputsPanel', async () => {
        const user = userEvent.setup();
        renderHome();

        await waitFor(() => {
            expect(screen.getByText('Depiladora Láser IPL')).toBeInTheDocument();
        });

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText('$ 59.900')).toBeInTheDocument();
        });

        const deliveryRateInput = await screen.findByLabelText(/Efectividad Entrega/i);
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '85');
        await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

        await waitFor(() => {
            expect(screen.getByText('$ 48.529')).toBeInTheDocument();
        });
    });
});
