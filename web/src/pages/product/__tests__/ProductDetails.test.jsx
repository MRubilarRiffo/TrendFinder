import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

        // Insignias de identidad y DropScore
        expect(screen.getByText('Colombia')).toBeInTheDocument();
        expect(screen.getByText('Dropi ID: prod-101')).toBeInTheDocument();
        expect(screen.getByText('88')).toBeInTheDocument();

        // Bloques financieros COD y Anticipado
        expect(screen.getByText(/Costo Producto Base/i)).toBeInTheDocument();
        expect(screen.getByText('$ 45.000')).toBeInTheDocument();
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

        const backLink = screen.getByRole('link', { name: /Inicio/i });
        expect(backLink).toHaveAttribute('href', '/');
    });

    it('permite cambiar el periodo histórico de ventas y recalcular parámetros financieros', async () => {
        const user = userEvent.setup();
        const capturedUrls = [];

        server.use(
            http.get('*/api/products/stats/:id', ({ params, request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    period: { startDate: '2026-03-01', endDate: '2026-03-07' },
                    data: {
                        ...mockProductStats,
                        productId: params.id,
                        dropiId: params.id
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

        const periodSelect = screen.getByLabelText(/Periodo \(Días\)/i);
        await user.selectOptions(periodSelect, '7');
        expect(periodSelect).toHaveValue('7');

        await waitFor(() => {
            expect(screen.getByText(/Historial de Ventas \(7 Días\)/i)).toBeInTheDocument();
        });

        const deliveryRateInput = screen.getByLabelText(/Efectividad Entrega/i);
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '80');
        await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

        await waitFor(() => {
            expect(capturedUrls.some((url) => url.includes('deliveryRatePctCod=0.8'))).toBe(true);
        });
    });

    it('muestra el estado de error y botón para volver al inicio cuando el producto no existe', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        renderDetails('/product/error-id');

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: 'Error' })).toBeInTheDocument();
        });

        expect(screen.getByText(/No se encontraron datos para este producto/i)).toBeInTheDocument();
        const returnLink = screen.getByRole('link', { name: /Volver al Inicio/i });
        expect(returnLink).toHaveAttribute('href', '/');

        consoleSpy.mockRestore();
    });
});
