import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { mockProductStats } from '../../../test/handlers.js';
import ProductDetails from '../ProductDetails.jsx';

describe('ProductDetails Page (MSW Integration)', () => {
    const renderDetails = (initialEntry = '/product/prod-101') =>
        render(
            <MemoryRouter initialEntries={[initialEntry]}>
                <Routes>
                    <Route path="/product/:id" element={<ProductDetails />} />
                    <Route path="/products" element={<div>Vista Productos</div>} />
                    <Route path="/" element={<div>Página de Inicio</div>} />
                </Routes>
            </MemoryRouter>
        );

    it('renderiza la ficha técnica completa, bloques financieros, KPIs y gráfica desde MSW', async () => {
        renderDetails();

        expect(screen.getByLabelText(/Cargando estadísticas del producto/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: 'Depiladora Láser IPL' })
            ).toBeInTheDocument();
        });

        // Insignias de identidad, vendedor y DropScore
        expect(screen.getByText('Colombia')).toBeInTheDocument();
        expect(screen.getByText('Dropi ID: prod-101')).toBeInTheDocument();
        expect(screen.getByText('88')).toBeInTheDocument();
        const sellerLink = screen.getByRole('link', { name: /Vendedor: Importadora Glopi/i });
        expect(sellerLink).toHaveAttribute('href', '/products?sellerId=12');
        expect(within(sellerLink).getByText('PREMIUM')).toBeInTheDocument();

        // Bloques financieros COD y Anticipado
        expect(screen.getByText(/Costo Producto Base/i)).toBeInTheDocument();
        expect(screen.getAllByText('$ 45.000').length).toBeGreaterThan(0);
        expect(screen.getByText(/150 uds\./i)).toBeInTheDocument();

        expect(screen.getByText(/Sugerido Contra Entrega/i)).toBeInTheDocument();
        expect(screen.getByText('$ 89.900')).toBeInTheDocument();
        expect(screen.getByText('$ 24.500')).toBeInTheDocument();

        expect(screen.getByText(/Sugerido Pago Anticipado/i)).toBeInTheDocument();
        expect(screen.getByText('$ 79.900')).toBeInTheDocument();
        expect(screen.getByText('$ 21.000')).toBeInTheDocument();

        // 4 tarjetas StatCard KPIs
        expect(screen.getByText('Total Ventas')).toBeInTheDocument();
        expect(screen.getByText('120')).toBeInTheDocument();
        expect(screen.getByText('Ingresos Totales')).toBeInTheDocument();
        expect(screen.getByText('$ 10.788.000')).toBeInTheDocument();
        expect(screen.getByText('Stock Actual')).toBeInTheDocument();
        expect(screen.getByText('150')).toBeInTheDocument();
        expect(screen.getByText('Crecimiento')).toBeInTheDocument();
        expect(screen.getByText('+45.5%')).toBeInTheDocument();

        // Tabla de variaciones del producto (DataTable)
        expect(
            screen.getByRole('heading', { level: 2, name: /Variaciones del Producto/i })
        ).toBeInTheDocument();
        const variationsTable = screen.getByRole('table');
        expect(within(variationsTable).getByText('IPL-BLK-01')).toBeInTheDocument();
        expect(within(variationsTable).getByText('Color: Negro')).toBeInTheDocument();
        expect(within(variationsTable).getByText('Voltaje: 110V')).toBeInTheDocument();
        expect(within(variationsTable).getByText('100 uds.')).toBeInTheDocument();
        expect(within(variationsTable).getByText('IPL-WHT-02')).toBeInTheDocument();
        expect(within(variationsTable).getByText('$ 48.000')).toBeInTheDocument();
        expect(within(variationsTable).getByText('8 uds.')).toBeInTheDocument();

        // Gráfica histórica y Día Récord
        expect(screen.getByText(/Historial de Ventas \(30 Días\)/i)).toBeInTheDocument();
        expect(screen.getByText(/Día Récord:\s*30 uds\./i)).toBeInTheDocument();
        expect(screen.getByRole('region', { name: /Gráfica de tendencia de ventas/i })).toBeInTheDocument();
        expect(
            screen.getByRole('img', { name: /Visualización gráfica con 7 puntos de datos/i })
        ).toBeInTheDocument();

        // Enlace externo al proveedor y enlace único de regreso al inicio
        const providerLink = screen.getByRole('link', { name: /Ver en Proveedor/i });
        expect(providerLink).toHaveAttribute('href', 'https://dropi.co/products/999');
        expect(providerLink).toHaveAttribute('target', '_blank');
        expect(providerLink).toHaveAttribute('rel', 'noopener noreferrer');

        const backLink = screen.getByRole('link', { name: /Volver/i });
        expect(backLink).toHaveAttribute('href', '/products');
    });

    it('preserva los inputs del simulador durante la recarga y actualiza los precios recalculados', async () => {
        const user = userEvent.setup();
        const capturedUrls = [];
        let resolveRecalculation;
        let callCount = 0;

        server.use(
            http.get('*/api/products/stats/:id', async ({ params, request }) => {
                callCount += 1;
                capturedUrls.push(request.url);
                const url = new URL(request.url);
                const deliveryRate = url.searchParams.get('deliveryRatePctCod');

                if (callCount === 3) {
                    await new Promise((resolve) => {
                        resolveRecalculation = resolve;
                    });
                }

                const isCustomRate = deliveryRate === '0.8';
                return HttpResponse.json({
                    success: true,
                    period: { startDate: '2026-03-01', endDate: '2026-03-07' },
                    data: {
                        ...mockProductStats,
                        productId: params.id,
                        dropiId: params.id,
                        suggestedPriceCod: isCustomRate ? '$ 70.000' : mockProductStats.suggestedPriceCod,
                        unitProfitCod: isCustomRate ? '$ 13.000' : mockProductStats.unitProfitCod
                    }
                });
            })
        );

        renderDetails();

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: 'Depiladora Láser IPL' })
            ).toBeInTheDocument();
        });

        const periodSelect = screen.getByLabelText(/Periodo/i);
        await user.selectOptions(periodSelect, '7');
        expect(periodSelect).toHaveValue('7');

        await waitFor(() => {
            expect(screen.getByText(/Historial de Ventas \(7 Días\)/i)).toBeInTheDocument();
        });

        const deliveryRateInput = await screen.findByLabelText(/Efectividad Entrega/i);
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '80');
        await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

        await waitFor(() => {
            expect(capturedUrls.some((url) => url.includes('deliveryRatePctCod=0.8'))).toBe(true);
            expect(screen.getByLabelText(/Recalculando estadísticas del producto/i)).toBeInTheDocument();
        });

        // El panel financiero permanece montado y preserva el valor editado mientras carga
        expect(screen.getByLabelText(/Efectividad Entrega/i)).toHaveValue(80);

        resolveRecalculation();

        await waitFor(() => {
            expect(screen.getByText('$ 70.000')).toBeInTheDocument();
            expect(screen.getByText('$ 13.000')).toBeInTheDocument();
        });
        expect(screen.getByLabelText(/Efectividad Entrega/i)).toHaveValue(80);
    });

    it('muestra el estado de error y botón para volver al inicio cuando el producto no existe', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        renderDetails('/product/error-id');

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: 'Error' })).toBeInTheDocument();
        });

        expect(screen.getByText(/No se encontraron datos para este producto/i)).toBeInTheDocument();
        const returnLink = screen.getByRole('link', { name: /Volver/i });
        expect(returnLink).toHaveAttribute('href', '/products');

        consoleSpy.mockRestore();
    });

    it('utiliza location.state.from para el enlace Volver cuando proviene de /products filtrado', async () => {
        renderDetails({
            pathname: '/product/prod-101',
            state: { from: '/products?sellerId=12&days=15' }
        });

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: 'Depiladora Láser IPL' })
            ).toBeInTheDocument();
        });

        const backLink = screen.getByRole('link', { name: /Volver/i });
        expect(backLink).toHaveAttribute('href', '/products?sellerId=12&days=15');
    });

    it('oculta la tabla de variaciones y el enlace de vendedor cuando no están presentes', async () => {
        server.use(
            http.get('*/api/products/stats/:id', ({ params }) =>
                HttpResponse.json({
                    success: true,
                    data: {
                        ...mockProductStats,
                        productId: params.id,
                        dropiId: params.id,
                        seller: null,
                        variations: []
                    }
                })
            )
        );

        renderDetails('/product/prod-no-vars');

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: 'Depiladora Láser IPL' })
            ).toBeInTheDocument();
        });

        expect(
            screen.queryByRole('heading', { level: 2, name: /Variaciones del Producto/i })
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Vendedor:/i })).not.toBeInTheDocument();
    });
});
