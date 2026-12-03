import { describe, it, expect } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../../test/server.js';
import ProductSearch from '../ProductSearch.jsx';

describe('ProductSearch Component (MSW Integration)', () => {
    const renderWithRouter = (ui) => {
        return render(<MemoryRouter>{ui}</MemoryRouter>);
    };

    it('valida que la consulta tenga al menos 2 caracteres, deshabilita el botón y muestra role="alert" si se envía vacía', async () => {
        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        const searchForm = screen.getByRole('search');
        const searchInput = screen.getByRole('searchbox', { name: /Término de búsqueda/i });
        const submitBtn = screen.getByRole('button', { name: /Buscar/i });

        expect(submitBtn).toBeDisabled();

        await user.type(searchInput, 'a');
        expect(submitBtn).toBeDisabled();

        // Al forzar el envío del formulario con menos de 2 caracteres, aparece alerta accesible
        fireEvent.submit(searchForm);
        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(
                /Ingresa al menos 2 caracteres para realizar la búsqueda/i
            );
        });

        await user.type(searchInput, 'b');
        await waitFor(() => {
            expect(submitBtn).not.toBeDisabled();
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });
    });

    it('asocia etiquetas accesibles con useId y ofrece los 7 países de Dropi y 6 criterios de orden', () => {
        renderWithRouter(<ProductSearch />);

        const countrySelect = screen.getByLabelText(/País/i);
        const sortSelect = screen.getByLabelText(/Ordenar/i);

        expect(countrySelect).toHaveAttribute('id');
        expect(sortSelect).toHaveAttribute('id');
        expect(countrySelect.querySelectorAll('option')).toHaveLength(8);
        expect(sortSelect.querySelectorAll('option')).toHaveLength(6);
    });

    it('ejecuta la búsqueda mediante useActionState y renderiza la tarjeta Soft-UI con enlace al detalle', async () => {
        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        const searchInput = screen.getByRole('searchbox', { name: /Término de búsqueda/i });
        await user.type(searchInput, 'depiladora');

        const submitBtn = screen.getByRole('button', { name: /Buscar/i });
        await user.click(submitBtn);

        await waitFor(() => {
            expect(screen.getByText(/Resultados para “depiladora”/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Producto con término depiladora/i)).toBeInTheDocument();
        expect(screen.getByText('Costo:')).toBeInTheDocument();
        expect(screen.getByText('Sug. COD:')).toBeInTheDocument();
        expect(screen.getByText('Ganancia COD:')).toBeInTheDocument();
        expect(screen.getByText('Anticipado:')).toBeInTheDocument();
        expect(screen.getByText('Ganancia Ant.:')).toBeInTheDocument();
        expect(screen.getByText('Stock: 45')).toBeInTheDocument();
        expect(screen.getByText(/Ver Análisis y Métricas/i)).toBeInTheDocument();

        const detailLink = screen.getByRole('link', { name: /Producto con término depiladora/i });
        expect(detailLink).toHaveAttribute('href', '/product/search-1');
    });

    it('soporta paginación por página ("Anterior", "Siguiente" y "Página X de Y")', async () => {
        server.use(
            http.get('*/api/products/search', ({ request }) => {
                const url = new URL(request.url);
                const page = Number(url.searchParams.get('page')) || 1;
                return HttpResponse.json({
                    success: true,
                    query: 'reloj',
                    data: [
                        {
                            productId: `p-${page}`,
                            name: `Reloj Página ${page}`,
                            country: 'Colombia',
                            price: '$ 20.000',
                            suggestedPriceCod: '$ 50.000',
                            unitProfitCod: '$ 12.000',
                            suggestedPricePrepaid: '$ 45.000',
                            unitProfitPrepaid: '$ 10.000',
                            stock: page === 1 ? 0 : 120
                        }
                    ],
                    pagination: {
                        page,
                        limit: 12,
                        totalMatches: 24,
                        totalPages: 2,
                        hasNextPage: page < 2,
                        hasPrevPage: page > 1
                    }
                });
            })
        );

        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
        });
        expect(screen.getByText('Sin stock')).toBeInTheDocument();

        const prevBtn = screen.getByRole('button', { name: /Página anterior/i });
        const nextBtn = screen.getByRole('button', { name: /Página siguiente/i });
        expect(prevBtn).toBeDisabled();
        expect(nextBtn).not.toBeDisabled();

        await user.click(nextBtn);
        await waitFor(() => {
            expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
        });
        expect(screen.getByText('Reloj Página 2')).toBeInTheDocument();
        expect(screen.getByText('Stock: 120')).toBeInTheDocument();
    });

    it('re-ejecuta la búsqueda al cambiar el filtro de país cuando hay una búsqueda activa', async () => {
        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText(/Producto con término reloj/i)).toBeInTheDocument();
        });

        await user.selectOptions(screen.getByLabelText(/País/i), 'Chile');

        await waitFor(() => {
            expect(screen.getByText('Chile', { selector: 'span' })).toBeInTheDocument();
        });
    });

    it('muestra el estado vacío cuando no existen coincidencias para el término', async () => {
        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'nada');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText(/No se encontraron productos coincidentes/i)).toBeInTheDocument();
        });
    });

    it('permite limpiar el input y cerrar el panel de resultados', async () => {
        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        const searchInput = screen.getByRole('searchbox', { name: /Término de búsqueda/i });
        await user.type(searchInput, 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText(/Resultados para “reloj”/i)).toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: /Cerrar Resultados/i }));
        expect(screen.queryByText(/Resultados para “reloj”/i)).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Limpiar texto/i }));
        expect(searchInput).toHaveValue('');
    });
});
