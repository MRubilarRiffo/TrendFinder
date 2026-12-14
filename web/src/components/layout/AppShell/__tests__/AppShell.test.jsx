import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AppShell from '../AppShell.jsx';
import { useAppShellHeader } from '../AppShellContext.js';

describe('AppShell', () => {
    it('renders Sidebar brand, navigation links, Header live badge, title, subtitle, and main content', () => {
        render(
            <MemoryRouter initialEntries={['/']}>
                <AppShell
                    title="Panel de Tendencias"
                    subtitle="Monitoreo en tiempo real del catálogo Dropi"
                    headerActions={<button type="button">Actualizar</button>}
                >
                    <section>Contenido principal</section>
                </AppShell>
            </MemoryRouter>
        );

        expect(screen.getByText('TrendFinder')).toBeInTheDocument();

        const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
        expect(nav).toBeInTheDocument();

        const dashboardLink = screen.getByRole('link', { name: /Dashboard/i });
        const searchLink = screen.getByRole('link', { name: /Buscar Productos/i });
        const latestLink = screen.getByRole('link', { name: /Últimos Productos/i });
        const trendingLink = screen.getByRole('link', { name: /Tendencias/i });
        const sellersLink = screen.getByRole('link', { name: /Vendedores/i });

        expect(dashboardLink).toHaveAttribute('href', '/');
        expect(dashboardLink).toHaveAttribute('aria-current', 'page');
        expect(searchLink).toHaveAttribute('href', '/#search');
        expect(latestLink).toHaveAttribute('href', '/#latest');
        expect(trendingLink).toHaveAttribute('href', '/#trending');
        expect(sellersLink).toHaveAttribute('href', '/sellers');
        expect(sellersLink).not.toHaveAttribute('aria-current', 'page');

        expect(screen.getByText('Panel de Tendencias')).toBeInTheDocument();
        expect(screen.getByText('Monitoreo en tiempo real del catálogo Dropi')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeInTheDocument();

        const liveBadge = screen.getByText('Catálogo Dropi en vivo').closest('[data-status]');
        expect(liveBadge).toHaveAttribute('data-status', 'success');
        expect(liveBadge.querySelector('[data-dot="true"]')).toBeInTheDocument();

        const main = screen.getByRole('main');
        expect(main).toHaveTextContent('Contenido principal');
    });

    it('highlights the active anchor navigation link based on URL hash', () => {
        render(
            <MemoryRouter initialEntries={['/#trending']}>
                <AppShell title="Dashboard">
                    <div>Contenido</div>
                </AppShell>
            </MemoryRouter>
        );

        const trendingLink = screen.getByRole('link', { name: /Tendencias/i });
        const dashboardLink = screen.getByRole('link', { name: /Dashboard/i });

        expect(trendingLink).toHaveAttribute('aria-current', 'page');
        expect(dashboardLink).not.toHaveAttribute('aria-current', 'page');
    });

    it('opens mobile drawer with menu button and closes with close button or Escape key', async () => {
        const user = userEvent.setup();

        render(
            <MemoryRouter initialEntries={['/']}>
                <AppShell title="Dashboard">
                    <div>Contenido</div>
                </AppShell>
            </MemoryRouter>
        );

        const openBtn = screen.getByLabelText('Abrir menú de navegación');
        const aside = screen.getByRole('complementary');

        expect(openBtn).toHaveAttribute('aria-expanded', 'false');
        expect(aside).toHaveAttribute('data-open', 'false');

        await user.click(openBtn);
        expect(openBtn).toHaveAttribute('aria-expanded', 'true');
        expect(aside).toHaveAttribute('data-open', 'true');

        await user.keyboard('{Escape}');
        expect(aside).toHaveAttribute('data-open', 'false');
        expect(openBtn).toHaveAttribute('aria-expanded', 'false');

        await user.click(openBtn);
        expect(aside).toHaveAttribute('data-open', 'true');

        const closeBtn = screen.getByLabelText('Cerrar menú de navegación');
        await user.click(closeBtn);
        expect(aside).toHaveAttribute('data-open', 'false');
    });

    it('preserves Sidebar and Header instances across route navigation and scrolls only main container', async () => {
        const user = userEvent.setup();

        function DummyHome() {
            useAppShellHeader({ title: 'Panel de Tendencias', subtitle: 'Vista principal' });
            return (
                <div>
                    <section id="search">Sección búsqueda</section>
                    <Link to="/product/101">Ir al producto</Link>
                </div>
            );
        }

        function DummyProduct() {
            useAppShellHeader({ title: 'Detalle Producto', subtitle: 'Dropi ID: 101' });
            return <Link to="/">Volver</Link>;
        }

        render(
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route element={<AppShell />}>
                        <Route path="/" element={<DummyHome />} />
                        <Route path="/product/:id" element={<DummyProduct />} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        const initialAside = screen.getByRole('complementary');
        const initialHeader = screen.getByRole('banner');
        const mainElement = screen.getByRole('main');
        mainElement.scrollTo = vi.fn();

        await user.click(screen.getByRole('link', { name: /Buscar Productos/i }));
        expect(mainElement.scrollTo).toHaveBeenCalled();

        await user.click(screen.getByRole('link', { name: 'Ir al producto' }));
        expect(screen.getByText('Detalle Producto')).toBeInTheDocument();
        expect(screen.getByRole('complementary')).toBe(initialAside);
        expect(screen.getByRole('banner')).toBe(initialHeader);
    });

    it('marca Vendedores como ruta activa en /sellers y /sellers/:id y navega desde / hacia /sellers sin interceptar', async () => {
        const user = userEvent.setup();

        render(
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route element={<AppShell />}>
                        <Route path="/" element={<div>Vista Dashboard</div>} />
                        <Route path="/sellers" element={<div>Vista Vendedores</div>} />
                        <Route path="/sellers/:id" element={<div>Detalle Vendedor</div>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        const sellersLink = screen.getByRole('link', { name: /Vendedores/i });
        await user.click(sellersLink);

        expect(screen.getByText('Vista Vendedores')).toBeInTheDocument();
        expect(sellersLink).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: /Dashboard/i })).not.toHaveAttribute('aria-current', 'page');

        render(
            <MemoryRouter initialEntries={['/sellers/12']}>
                <Routes>
                    <Route element={<AppShell />}>
                        <Route path="/sellers/:id" element={<div>Detalle Vendedor</div>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        const activeSellersLinks = screen.getAllByRole('link', { name: /Vendedores/i });
        expect(activeSellersLinks[1]).toHaveAttribute('aria-current', 'page');
    });
});
