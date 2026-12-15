import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import Home from '../Home.jsx';

describe('Home Page (MSW Integration)', () => {
    const renderHome = () =>
        render(
            <MemoryRouter initialEntries={['/']}>
                <Home />
            </MemoryRouter>
        );

    it('renderiza el Hero con accesos directos a /products y /sellers y el carrusel de últimos productos', async () => {
        renderHome();

        expect(screen.getByRole('heading', { level: 1, name: 'TrendFinder Dashboard' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Explorar Productos/i })).toHaveAttribute(
            'href',
            '/products'
        );
        expect(screen.getByRole('link', { name: /Ver Vendedores/i })).toHaveAttribute('href', '/sellers');

        expect(screen.getByLabelText(/Cargando últimos productos/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByText('Humidificador Ultrasónico LED')).toBeInTheDocument();
        });

        const latestLink = screen.getByRole('link', { name: /Humidificador Ultrasónico LED/i });
        expect(latestLink).toHaveAttribute('href', '/product/prod-201');
        expect(screen.getByText('$ 32.000')).toBeInTheDocument();

        // Verifica que no renderiza tabla de tendencias ni simulador financiero en la Home
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Recalcular Precios/i })).not.toBeInTheDocument();
    });

    it('muestra mensaje vacío cuando no hay productos recientes', async () => {
        server.use(
            http.get('*/api/products/latest', () =>
                HttpResponse.json({
                    success: true,
                    totalReturned: 0,
                    data: []
                })
            )
        );

        renderHome();

        await waitFor(() => {
            expect(screen.getByText('No hay productos recientes.')).toBeInTheDocument();
        });
    });
});
