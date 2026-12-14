import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProductCard from '../ProductCard.jsx';

describe('ProductCard Component', () => {
    const baseProduct = {
        productId: 42,
        name: 'Cepillo Alisador Pro',
        country: 'Chile',
        image: 'https://via.placeholder.com/200',
        price: '$ 14.990',
        stock: 85,
        categories: ['Belleza', 'Hogar']
    };

    it('renderiza la variante compact con enlace al detalle, stock y categorías', () => {
        render(
            <MemoryRouter>
                <ProductCard product={baseProduct} variant="compact" />
            </MemoryRouter>
        );

        const link = screen.getByRole('link', { name: /Cepillo Alisador Pro/i });
        expect(link).toHaveAttribute('href', '/product/42');
        expect(screen.getByText('Chile')).toBeInTheDocument();
        expect(screen.getByText('Stock: 85')).toBeInTheDocument();
        expect(screen.getByText('Belleza')).toBeInTheDocument();
        expect(screen.getByText('Hogar')).toBeInTheDocument();
        expect(screen.getByText('$ 14.990')).toBeInTheDocument();
        expect(screen.queryByText(/Sug\. COD:/i)).not.toBeInTheDocument();
    });

    it('renderiza la variante detailed con desglose COD/Prepago y sin stock en rojo', () => {
        render(
            <MemoryRouter>
                <ProductCard
                    product={{
                        ...baseProduct,
                        stock: 0,
                        suggestedPriceCod: '$ 29.990',
                        unitProfitCod: '$ 8.500',
                        suggestedPricePrepaid: '$ 25.990',
                        unitProfitPrepaid: '$ 7.500'
                    }}
                    variant="detailed"
                />
            </MemoryRouter>
        );

        expect(screen.getByText('Sin stock')).toBeInTheDocument();
        expect(screen.getByText('$ 29.990')).toBeInTheDocument();
        expect(screen.getByText('+$ 8.500')).toBeInTheDocument();
        expect(screen.getByText('$ 25.990')).toBeInTheDocument();
        expect(screen.getByText('+$ 7.500')).toBeInTheDocument();
        expect(screen.getByText(/Ver Análisis y Métricas/i)).toBeInTheDocument();
    });
});
