# Arquitectura del Frontend Soft-UI v2.0 y Servicios HTTP

Esta guía detalla la arquitectura de la Single Page Application (SPA) de **TrendFinder** en `web/`, sus patrones modernos de **React 19.3.1**, el sistema de estilos **Soft-UI v2.0**, el consumo desacoplado de la API REST y las herramientas de formato y calidad.

---

## 📌 1. Stack Tecnológico Central

- **React 19.3.1 + React Compiler**: Compilación optimizada con `babel-plugin-react-compiler` en Vite. Prescinde de `import React from 'react'`, de `React.forwardRef` y de boilerplate heredado.
- **Vite 8**: Servidor de desarrollo HMR instantáneo y empaquetado de producción en `web/dist/`.
- **React Router v7**: Enrutamiento declarativo del lado del cliente (`BrowserRouter`, `Routes`, `Route`, `useParams`, `useNavigate`, `NavLink`).
- **Axios (`src/services/trendFinder.js`)**: Cliente HTTP único y centralizado.
- **CSS Modules (`*.module.css`) + Tokens Soft-UI v2.0**: Estilizado encapsulado sin frameworks CSS externos y con paleta clara `#EFF2F6` / `#FFFFFF` / `#111111`.
- **Iconografía (`react-icons/fi`)**: Conjunto exclusivo de iconos lineales Feather.

---

## 🏛️ 2. Estructura de Directorios (`web/src/`)

```text
web/src/
├── styles/
│   ├── tokens.css                # Custom properties Soft-UI (colores, sombras, tipografía, radios)
│   └── globals.css               # Reset base, :focus-visible, prefers-reduced-motion, ::view-transition
├── utils/
│   └── catalogConstants.js       # COUNTRY_OPTIONS y resolveSellerBadgeStatus compartidos
├── services/
│   └── trendFinder.js            # Cliente Axios centralizado (/api/config/*, /api/sales, /api/products/*, /api/sellers*)
├── components/
│   ├── layout/AppShell/          # Marco fijo: AppShell, Sidebar (3 rutas reales: /, /products, /sellers) y Header (64px)
│   ├── ui/                       # Primitivas Soft-UI reutilizables
│   │   ├── CustomButton/
│   │   ├── CustomInput/
│   │   ├── CustomSelect/
│   │   ├── StatusBadge/
│   │   ├── StatCard/
│   │   ├── SkeletonLoader/
│   │   ├── ProductImage/         # Imagen de producto con placeholder Soft-UI ante error
│   │   └── DataTable/            # Componente tabular único obligatorio
│   └── domain/                   # Componentes de dominio desacoplados
│       ├── PeriodFilter/         # Selector reutilizable de periodo (1/7/15/30 días o rango personalizado) con soporte controlado
│       ├── SearchBar/            # Barra de búsqueda reutilizable con validación mínima y limpieza
│       ├── ProductCard/          # Tarjeta reutilizable de producto (variantes compact y detailed)
│       ├── ProductSearch/        # Buscador de productos con filtros y paginación por cursor
│       ├── FinancialInputsPanel/ # Simulador financiero con <Activity> y defaultOpen
│       ├── SmartBadges/          # Insignias semánticas pastel
│       └── LineChart/            # Gráfica SVG unificada (sparkline y multi-serie interactiva)
├── pages/
│   ├── home/
│   │   ├── Home.jsx              # Dashboard ligero (Hero con CTAs a /products y /sellers + Últimos Productos)
│   │   └── Home.module.css
│   ├── products/
│   │   ├── Products.jsx          # Centro analítico unificado (/products) con ?sellerId=, 8 criterios sortBy y DataTable
│   │   └── Products.module.css
│   ├── sellers/
│   │   ├── Sellers.jsx           # Directorio de vendedores (/sellers) con filtros y paginación por cursor
│   │   └── Sellers.module.css
│   └── product/
│       ├── ProductDetails.jsx    # Detalle de producto, PeriodFilter, enlace a /products?sellerId=, DropScore y simulador financiero
│       └── ProductDetails.module.css
├── test/                         # Setup de Vitest + MSW v3 (handlers.js, server.js, setup.js)
├── App.jsx                       # Router, <AppShell> y Routes (/, /products, /sellers, /product/:id)
└── main.jsx                      # Punto de entrada React 19.3.1 + globals.css
```

> [!IMPORTANT]
> **Cero Archivos Barrel (`index.js` / `index.jsx`)**:
> Ningún directorio de `web/src/` utiliza archivos `index.js` de re-exportación. Todos los módulos se importan por su ruta y nombre exacto.

---

## ⚛️ 3. Patrones Modernos de React 19.3.1

1. **Prop `ref` Nativa**: Todas las primitivas de `src/components/ui/` reciben `ref` directamente en sus props (`{ ref, ...rest }`) sin `React.forwardRef`.
2. **Contextos con `<Context value={...}>`**: Cualquier contexto React se provee directamente mediante `<MiContexto value={valor}>` sin `.Provider`.
3. **Preservación de Estado con `<Activity>`**: `FinancialInputsPanel` utiliza `<Activity mode={isOpen ? 'visible' : 'hidden'}>` para ocultar el formulario manteniendo intactos los parámetros financieros escritos por el usuario.
4. **Transiciones con `<ViewTransition>`**: Se reserva exclusivamente para elementos discretos sin desbordamiento (nunca alrededor del `<Outlet />` dentro de `<main>` scrollable, para evitar que la capa superior `::view-transition` tape la cabecera fija), respetando `@media (prefers-reduced-motion: reduce)` en `src/styles/globals.css`.
5. **Acciones de Formulario con `useActionState`**: Los formularios interactivos (`ProductSearch`, `FinancialInputsPanel`) gestionan validación, estado pendiente y resultado mediante `useActionState`.
6. **Accesibilidad de Formularios con `useId`**: `CustomInput`, `CustomSelect` y filtros generan IDs únicos mediante `useId()` para vincular `<label htmlFor>` y mensajes de error (`aria-describedby`).
7. **Metadatos Nativos en Páginas**: `Home.jsx`, `Products.jsx`, `Sellers.jsx` y `ProductDetails.jsx` declaran `<title>` y `<meta>` directamente en su JSX aprovechando el soporte nativo de React 19.

---

## 🔌 4. Capa de Servicios: Desacoplamiento de Red (`src/services/trendFinder.js`)

> [!IMPORTANT]
> **Regla Arquitectónica Obligatoria**:
> Ningún componente JSX ni página puede importar `axios` ni ejecutar `fetch()` directamente. Toda comunicación HTTP reside exclusivamente en [`web/src/services/trendFinder.js`](../../web/src/services/trendFinder.js).

### Configuración Base

```javascript
import axios from 'axios';

const apiBaseUrl = import.meta.env.VITE_API_URL?.trim();

if (!apiBaseUrl) {
    throw new Error('Falta la variable de entorno obligatoria VITE_API_URL.');
}

const api = axios.create({
    baseURL: apiBaseUrl,
    headers: { 'Content-Type': 'application/json' }
});
```

### Funciones Exportadas

1. **`getFinancialDefaults(options = {})`**:
    - Consulta `GET /api/config/financial-defaults` (con soporte `AbortSignal`) para obtener los 9 parámetros financieros canónicos por defecto desde `@trendfinder/core` sin duplicarlos ni hardcodearlos en el cliente.
2. **`getTrendingProducts(days, country, sortBy, cursor, financialParams = null, options = {})`**:
    - Consulta `GET /api/sales` con paginación por cursor (`prevCursor`, `nextCursor`), `sellerId` opcional (`options.sellerId`), los 8 criterios `sortBy` (`profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout`, `dropScore`) y ventana `days` (`1`, `7`, `15` o `30`) o rango personalizado (`startDate`, `endDate`).
3. **`getLatestProducts(options = {})`**:
    - Consulta `GET /api/products/latest` para obtener las incorporaciones más recientes del catálogo (proyección mínima sin parámetros financieros).
4. **`getProductStats(productId, startDate, endDate, country, financialParams = null, options = {})`**:
    - Consulta `GET /api/products/stats/:id` con historial diario real de ventas, `seller`, `variations`, DropScore y desglose COD/Prepago.
5. **`searchProducts(query, { country, cursor, limit, sortBy, financialParams, signal } = {})`**:
    - Consulta `GET /api/products/search` con paginación 100% por cursor (`cursor`), recálculo financiero opcional y cancelación mediante `AbortSignal`.
6. **`getSellers({ days, startDate, endDate, country, badge, q, sortBy, cursor, limit, signal } = {})`**:
    - Consulta `GET /api/sellers` con filtros de periodo, país, insignia, búsqueda y ordenamiento paginados por cursor.
7. **`getSellerDetails(id, { days, startDate, endDate, signal } = {})`**:
    - Consulta `GET /api/sellers/:id` con el detalle y métricas agregadas del vendedor para la ventana temporal elegida.

### Flujo de Defaults, Productos Analíticos, Vendedores y Recálculo en Vistas

- **`FinancialInputsPanel`**: Obtiene los valores iniciales vía `getFinancialDefaults({ signal })` al montar (mostrando `SkeletonLoader` durante la carga y alerta + botón `Reintentar` ante error), acepta `defaultOpen` (`true` por defecto; `false` en `Products.jsx`) y emite parámetros normalizados al usuario al enviar o restablecer (`{ ...apiDefaults }`).
- **`Home.jsx`**: Dashboard ligero con Hero (CTAs hacia `/products` y `/sellers`) y carrusel de `getLatestProducts` renderizado con `ProductCard` (`variant="compact"`), sin tabla analítica ni simulador.
- **`Products.jsx`**: Sincroniza `sellerId`, `days`/`startDate`/`endDate`, `country` y `sortBy` (8 criterios) con `useSearchParams`. Cuando `?sellerId=` está activo, consulta `GET /api/sellers/:id` y renderiza una cabecera contextual del vendedor (insignias, 3 `StatCard`s, `Quitar filtro`, `← Vendedores`) sobre la `DataTable` analítica (que incluye productos con `0` ventas y columna `Stock`). Sin `sellerId`, muestra `ProductSearch` compartiendo `financialParams`. Pasa `state={{ from: currentUrl }}` al navegar hacia `/product/:id`.
- **`Sellers.jsx`**: Renderiza `SearchBar`, `PeriodFilter`, filtros por país/insignia/orden y `DataTable` paginada por cursor (`onRowClick` navega a `/products?sellerId=:id&...` preservando el periodo activo).
- **`ProductDetails.jsx`**: Usa `PeriodFilter`, mantiene la barra superior y `FinancialInputsPanel` montados durante recálculos y cambios de periodo (`loading && productData`), renderizando `<SkeletonLoader>` debajo para preservar intactas las entradas del usuario, muestra un enlace clicable hacia `/products?sellerId=:id` cuando `productData.seller` existe y vuelve a `location.state?.from || '/products'`.
- **`ProductSearch.jsx`**: Usa `SearchBar` + `ProductCard` (`variant="detailed"`) con paginación por cursor (`Anterior` / `Siguiente`) y observa cambios en `financialParams` (omitiendo el montaje inicial mediante ref) para disparar `startTransition(() => dispatchSearch(...))` cuando existe una búsqueda activa (`hasSearched && activeQuery.trim().length >= 2`).

---

## 🎨 5. Convención de Estilos y Diseño Soft-UI v2.0

- **CSS Modules estrictos**: Solo `src/styles/tokens.css` y `src/styles/globals.css` son globales. Todo componente y página define sus estilos en `[Componente].module.css`.
- **Tokens Semánticos**: Los estilos consumen variables de `tokens.css` (`--canvas-bg: #EFF2F6`, `--surface-1: #FFFFFF`, `--color-primary: #111111`, `--shadow-card`, `--border-radius-xl`).
- **Tablas Unificadas**: Las vistas nunca escriben etiquetas `<table>` directas; toda tabla se compone mediante `DataTable`.

---

## ✨ 6. Formato (Prettier) y Linting (ESLint)

- **Prettier (configuración raíz)**: `.prettierrc` en la raíz del monorepo (`singleQuote: true`, `trailingComma: "none"`, `semi: true`, `tabWidth: 4`, `printWidth: 110`, `endOfLine: "lf"`).
    - Verificar formato: `npm.cmd run format:check` (Windows) / `npm run format:check` (Linux).
    - Aplicar formato: `npm.cmd run format` (Windows) / `npm run format` (Linux).
- **ESLint (`web/eslint.config.js`)**: Flat config con `@eslint/js`, `eslint-plugin-react-hooks` (reglas de hooks y React Compiler), `eslint-plugin-react-refresh` y `eslint-config-prettier` al final.
    - Verificar linter (0 errores, 0 advertencias): `cd web && npm.cmd run lint`.
