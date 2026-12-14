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

    it('soporta paginación por cursor ("Anterior" y "Siguiente") sin botones numerados ni page', async () => {
        const capturedCursors = [];
        server.use(
            http.get('*/api/products/search', ({ request }) => {
                const url = new URL(request.url);
                const cursor = url.searchParams.get('cursor');
                capturedCursors.push(cursor);
                expect(url.searchParams.get('page')).toBeNull();

                const isSecondPage = cursor === 'cursor-page-2';
                return HttpResponse.json({
                    success: true,
                    query: 'reloj',
                    data: [
                        {
                            productId: isSecondPage ? 'p-2' : 'p-1',
                            name: isSecondPage ? 'Reloj Cursor 2' : 'Reloj Cursor 1',
                            country: 'Colombia',
                            price: '$ 20.000',
                            suggestedPriceCod: '$ 50.000',
                            unitProfitCod: '$ 12.000',
                            suggestedPricePrepaid: '$ 45.000',
                            unitProfitPrepaid: '$ 10.000',
                            stock: isSecondPage ? 120 : 0
                        }
                    ],
                    pagination: {
                        nextCursor: isSecondPage ? null : 'cursor-page-2',
                        prevCursor: isSecondPage ? 'cursor-page-1' : null,
                        hasMore: !isSecondPage,
                        limit: 12
                    }
                });
            })
        );

        const user = userEvent.setup();
        renderWithRouter(<ProductSearch />);

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText('Reloj Cursor 1')).toBeInTheDocument();
        });
        expect(screen.getByText('Sin stock')).toBeInTheDocument();

        const prevBtn = screen.getByRole('button', { name: /Página anterior/i });
        const nextBtn = screen.getByRole('button', { name: /Página siguiente/i });
        expect(prevBtn).toBeDisabled();
        expect(nextBtn).toBeEnabled();

        await user.click(nextBtn);
        await waitFor(() => {
            expect(screen.getByText('Reloj Cursor 2')).toBeInTheDocument();
        });
        expect(screen.getByText('Stock: 120')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Página anterior/i })).toBeEnabled();
        expect(screen.getByRole('button', { name: /Página siguiente/i })).toBeDisabled();
        expect(capturedCursors).toEqual([null, 'cursor-page-2']);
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
        await waitFor(() => {
            expect(screen.queryByText(/Resultados para “reloj”/i)).not.toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: /Limpiar texto/i }));
        expect(searchInput).toHaveValue('');
    });

    it('recalcula los resultados activos cuando cambian los parámetros financieros sin disparar búsqueda al montar', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/products/search', ({ request }) => {
                capturedUrls.push(request.url);
                const url = new URL(request.url);
                const desiredProfitCod = url.searchParams.get('desiredProfitCod');
                const isRecalculated = desiredProfitCod === '25000';

                return HttpResponse.json({
                    success: true,
                    query: 'reloj',
                    data: [
                        {
                            productId: 'search-1',
                            name: 'Reloj Deportivo',
                            country: 'Colombia',
                            image: 'https://via.placeholder.com/200',
                            price: '$ 25.000',
                            suggestedPriceCod: isRecalculated ? '$ 77.857' : '$ 59.900',
                            unitProfitCod: isRecalculated ? '$ 40.857' : '$ 15.000',
                            suggestedPricePrepaid: '$ 49.900',
                            unitProfitPrepaid: '$ 12.000',
                            stock: 45
                        }
                    ],
                    pagination: {
                        nextCursor: null,
                        prevCursor: null,
                        hasMore: false,
                        limit: 12
                    }
                });
            })
        );

        const user = userEvent.setup();
        const { rerender } = render(
            <MemoryRouter>
                <ProductSearch financialParams={null} />
            </MemoryRouter>
        );

        expect(capturedUrls).toHaveLength(0);

        // Si no hay búsqueda activa, cambiar financialParams no debe disparar búsqueda
        rerender(
            <MemoryRouter>
                <ProductSearch financialParams={{ desiredProfitCod: 15000 }} />
            </MemoryRouter>
        );
        expect(capturedUrls).toHaveLength(0);

        await user.type(screen.getByRole('searchbox', { name: /Término de búsqueda/i }), 'reloj');
        await user.click(screen.getByRole('button', { name: /Buscar/i }));

        await waitFor(() => {
            expect(screen.getByText('$ 59.900')).toBeInTheDocument();
        });

        rerender(
            <MemoryRouter>
                <ProductSearch financialParams={{ desiredProfitCod: 25000 }} />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('$ 77.857')).toBeInTheDocument();
            expect(screen.getByText('+$ 40.857')).toBeInTheDocument();
        });
        expect(capturedUrls.some((url) => url.includes('desiredProfitCod=25000'))).toBe(true);
    });
});
