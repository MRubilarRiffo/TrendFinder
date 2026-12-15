# Estrategia de Testing y Calidad en Frontend

Esta guía describe los estándares de verificación, suites automatizadas y comandos para validar la aplicación web de **TrendFinder** (`web/`).

---

## 📌 1. Pirámide de Verificación

1. **Formato y Análisis Estático**:
    - **Prettier** desde la raíz del monorepo (`.prettierrc`) para mantener formato uniforme en `.js`, `.jsx`, `.css`, `.html` y `.json`.
    - **ESLint** en `web/` (`eslint.config.js` con `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` y `eslint-config-prettier`), exigiendo **0 errores y 0 advertencias**.
2. **Pruebas Unitarias y de Integración (Vitest + React Testing Library + MSW v3)**:
    - Validan primitivas UI (`DataTable`, `CustomButton`, `CustomInput`, `CustomSelect`, `StatusBadge`, `StatCard`, `SkeletonLoader`, `ProductImage`), componentes de dominio (`PeriodFilter`, `SearchBar`, `ProductCard`, `SmartBadges`, `FinancialInputsPanel`, `ProductSearch`, `LineChart`), servicio `trendFinder.js` y flujos completos de páginas (`Home`, `Products`, `Sellers`, `ProductDetails`) en `jsdom`.
3. **Pruebas End-to-End Herméticas (Playwright)**:
    - Validan flujos completos en Chromium headless bajo arquitectura **Page Object Model (POM)** e interceptación determinista de red.

---

## 🧹 2. Formato y Linting

En **Windows PowerShell** usar `npm.cmd`; en **Linux/macOS** usar `npm`:

```powershell
# Desde la raíz del monorepo: verificar o aplicar Prettier
npm.cmd run format:check
npm.cmd run format

# Desde web/: ejecutar ESLint (debe finalizar con 0 errores y 0 advertencias)
cd web
npm.cmd run lint

# Verificar compilación de producción con Vite 8 + React Compiler
npm.cmd run build
```

---

## 🧪 3. Pruebas Unitarias e Integración (Vitest + MSW v3)

### Comandos

```powershell
cd web

# Ejecutar toda la suite unitaria e integración
npm.cmd test

# Modo interactivo para desarrollo (watch)
npm.cmd run test:watch

# Reporte de cobertura
npm.cmd run test:coverage
```

### 3.1 Infraestructura MSW (`web/src/test/`)

- **`handlers.js`**: Define mocks realistas para `/api/config/financial-defaults`, `/api/sales` (con soporte `sellerId`, productos con `0` ventas, `stock` y los 8 criterios `sortBy`), `/api/products/latest`, `/api/products/stats/:id` (incluyendo `seller`), `/api/products/search` (paginación por cursor), `/api/sellers` y `/api/sellers/:id`.
- **`server.js`**: Instancia el servidor MSW para Node.js con `setupServer(...handlers)`.
- **`setup.js`**:
    - Importa `@testing-library/jest-dom`.
    - Configura `axios.defaults.adapter = 'fetch';` para que MSW v3 intercepte limpiamente las peticiones de Axios dentro de `jsdom`.
    - Conecta `beforeAll(() => server.listen())`, `afterEach(() => server.resetHandlers())` y `afterAll(() => server.close())`.

### 3.2 Buenas Prácticas en Vitest y RTL

- Consultar el DOM exclusivamente mediante selectores accesibles (`getByRole`, `getByLabelText`, `getByText`, `getByPlaceholderText`), nunca acoplándose a nombres de clases CSS Modules ni estados internos.
- Validar el comportamiento de `<Activity>` verificando que los valores en `FinancialInputsPanel` persisten al ocultar y volver a mostrar el panel.
- En pruebas que simulen respuestas HTTP 404/500 intencionales, espiar `console.error` con `vi.spyOn(console, 'error')` para mantener limpia la salida.

---

## 🎭 4. Pruebas End-to-End Herméticas (Playwright)

### Comandos

```powershell
cd web

# Ejecutar suite E2E en modo headless
npm.cmd run test:e2e

# Modo interactivo con interfaz visual o navegador visible
npx playwright test --ui
npx playwright test --headed
```

### 4.1 Page Object Model (`web/e2e/pages/`)

Los selectores accesibles y acciones de usuario viven encapsulados en clases POM:

- **`HomePage.js`**: Navegación desde el Dashboard raíz (`/`) y accesos directos hacia `/products` y `/sellers`.
- **`ProductsPage.js`**: Filtros de periodo (`1`, `7`, `15`, `30` días o rango personalizado), país, 8 criterios `sortBy` (`profit`, `sales`, `sales_asc`, `dropScore`, `revenue`, `performance`, `trend`, `breakout`), búsqueda con `ProductSearch`, simulación financiera expandible, filtro contextual por vendedor (`?sellerId=`) y paginación por cursor en `DataTable`.
- **`ProductPage.js`**: Inspección de ficha técnica, `PeriodFilter`, enlace a `/products?sellerId=`, DropScore, historial de ventas, recálculo de márgenes COD/Prepago y retorno contextual (`location.state?.from || '/products'`).
- **`SellersPage.js`**: Navegación a `/sellers`, búsqueda en `SearchBar`, filtros de periodo/país/insignia/orden, paginación por cursor y navegación a `/products?sellerId=:id&...` preservando el periodo activo.

Las especificaciones en `web/e2e/specs/` incluyen `catalog-navigation.spec.js`, `financial-simulator.spec.js`, `layout-stability.spec.js`, `products.spec.js`, `search-workflow.spec.js` y `sellers.spec.js`.

### 4.2 Mocking Hermético (`web/e2e/fixtures/mockApi.js`)

- Todas las llamadas `/api/*` se interceptan mediante `page.route()` devolviendo fixtures JSON deterministas, sin requerir PostgreSQL ni servidor Express levantado.
- **Cero esperas fijas**: Está prohibido `page.waitForTimeout()`; utilizar siempre las aserciones y auto-waits nativos de Playwright (`await expect(locator).toBeVisible()`).
