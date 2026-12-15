import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell/AppShell.jsx';
import Home from './pages/home/Home.jsx';
import ProductDetails from './pages/product/ProductDetails.jsx';
import Products from './pages/products/Products.jsx';
import Sellers from './pages/sellers/Sellers.jsx';

/**
 * Componente raíz de enrutamiento de TrendFinder SPA con AppShell persistente.
 */
function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route element={<AppShell />}>
                    <Route path="/" element={<Home />} />
                    <Route path="/products" element={<Products />} />
                    <Route path="/sellers" element={<Sellers />} />
                    <Route path="/product/:id" element={<ProductDetails />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
}

export default App;
