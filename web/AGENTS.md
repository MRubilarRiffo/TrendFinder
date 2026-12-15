# Guía del Agente — Frontend SPA (`web/`)

Este archivo define las directrices arquitectónicas, patrones modernos de **React 19.3.1**, reglas de diseño **Soft-UI v2.0** (`DESIGN.md`), consumo de servicios y verificación automatizada para la aplicación web ubicada en `web/`.

---

## 📌 Visión General del Stack

`web/` es una Single Page Application (SPA) desarrollada con:

- **React 19.3.1** con **React Compiler** (`babel-plugin-react-compiler` activo en Vite).
- **Vite 8** (`vite@^8.0.12`) y **React Router v7** (`react-router-dom@^7.15.1`).
- **CSS Modules** (`*.module.css`) + tokens en `src/styles/tokens.css` y `src/styles/globals.css`.
- **Iconografía exclusiva**: `react-icons/fi` (estilo lineal Feather).
- **Cliente HTTP**: `axios` centralizado únicamente en `src/services/trendFinder.js`.
- **Calidad y Testing**: Prettier (raíz del monorepo), ESLint flat config (0 errores, 0 advertencias), Vitest + React Testing Library + MSW v3 y Playwright E2E.

---

## 🏛️ Estructura del Frontend (`web/`)

```text
web/
├── DESIGN.md                       # Especificación oficial Soft-UI v2.0
├── AGENTS.md                       # Reglas del agente para web/ (este archivo)
├── index.html                      # Fuente Inter y raíz DOM
├── vite.config.js                  # @vitejs/plugin-react + babel-plugin-react-compiler + Vitest
├── eslint.config.js                # Flat config (react-hooks, react-refresh, prettier)
├── playwright.config.js            # E2E Chromium headless
├── e2e/
│   ├── fixtures/mockApi.js         # Interceptación hermética con page.route()
│   ├── pages/                      # Page Object Models (HomePage.js, ProductsPage.js, ProductPage.js, SellersPage.js)
│   └── specs/                      # Especificaciones E2E (incl. products.spec.js y sellers.spec.js)
└── src/
    ├── styles/
    │   ├── tokens.css              # Únicas custom properties Soft-UI v2.0
    │   └── globals.css             # Reset base, focus-visible, prefers-reduced-motion, ::view-transition
    ├── utils/
    │   └── catalogConstants.js     # COUNTRY_OPTIONS y resolveSellerBadgeStatus compartidos
    ├── services/
    │   └── trendFinder.js          # Único punto permitido para llamadas HTTP (/api/*)
    ├── components/
    │   ├── layout/AppShell/        # Marco administrativo: AppShell, Sidebar (3 rutas reales: /, /products, /sellers) y Header (64px)
    │   ├── ui/                     # Primitivas: CustomButton, CustomInput, CustomSelect, StatusBadge, StatCard, SkeletonLoader, ProductImage, DataTable
    │   └── domain/                 # Dominio: PeriodFilter, SearchBar, ProductCard, ProductSearch, FinancialInputsPanel (<Activity>), SmartBadges, LineChart
    ├── pages/
    │   ├── home/                   # Home.jsx (Dashboard ligero: Hero + CTAs y Últimos Productos)
    │   ├── products/               # Products.jsx (/products — Buscador, simulador, filtro ?sellerId= y DataTable analítica)
    │   ├── sellers/                # Sellers.jsx (/sellers — Directorio y ranking de vendedores)
    │   └── product/                # ProductDetails.jsx (Ficha técnica, PeriodFilter, enlace a /products?sellerId=, DropScore y simulador)
    ├── test/
    │   ├── handlers.js             # Handlers MSW v3 (/api/*)
    │   ├── server.js               # Servidor Node MSW
    │   └── setup.js                # Jest-DOM, axios.defaults.adapter = 'fetch', ciclo MSW
    ├── App.jsx                     # BrowserRouter, <AppShell>, Routes (/, /products, /sellers, /product/:id)
    └── main.jsx                    # createRoot React 19.3.1 + globals.css
```

---

## ⚛️ Reglas de React 19.3.1 y React Compiler

1. **Prop `ref` Nativa (PROHIBIDO `forwardRef`)**:
    - Todo componente que reenvíe referencias DOM (`CustomButton`, `CustomInput`, `CustomSelect`, etc.) recibe `ref` directamente como prop estándar (`function CustomInput({ ref, ...props })`). Nunca importar ni usar `React.forwardRef`.
2. **Contexto Moderno (`<Context value={...}>`)**:
    - Proveer contextos renderizando directamente `<MyContext value={...}>` en lugar de `<MyContext.Provider value={...}>`.
3. **Preservación de Estado y Defaults Guiados por API**:
    - `FinancialInputsPanel` obtiene los 9 parámetros canónicos desde `GET /api/config/financial-defaults` vía `getFinancialDefaults({ signal })` en `src/services/trendFinder.js` (mostrando `SkeletonLoader` durante la carga y alerta + botón `Reintentar` ante error). **PROHIBIDO** hardcodear defaults financieros (`DEFAULT_FINANCIAL_INPUTS`) en `web/`.
    - Usa `<Activity mode={isOpen ? 'visible' : 'hidden'}>` de `react` para conservar entradas al colapsar el panel.
    - En `ProductDetails.jsx`, `FinancialInputsPanel` debe permanecer montado durante recálculos y cambios de periodo (mostrando `<SkeletonLoader>` debajo mientras carga `productData`) para no perder los valores del usuario.
    - En `ProductSearch.jsx`, los cambios en `financialParams` recalculan automáticamente una búsqueda activa (`hasSearched && activeQuery.trim().length >= 2`) usando `startTransition`.
    - En `Home.jsx`, `getLatestProducts` se consulta sin `financialParams` y renderiza `{product.price}` directamente.
4. **Transiciones Declarativas con `<ViewTransition>`**:
    - Usar `<ViewTransition>` de `react` únicamente en elementos discretos que no estén dentro de contenedores con scroll sobre cabeceras fijas (`AppShell` mantiene `<Outlet />` dentro de `<main>` aislado para que la capa `::view-transition` nunca se superponga al `Header`), respetando `@media (prefers-reduced-motion: reduce)`.
5. **Formularios y Acciones con `useActionState`**:
    - Priorizar `useActionState` para manejar envíos, estados pendientes (`isPending`) y errores de formularios interactivos (`ProductSearch`, `FinancialInputsPanel`).
6. **IDs Accesibles con `useId`**:
    - Usar `useId()` para asociar `<label htmlFor={id}>`, `<input id={id}>`, `<select id={id}>` y `aria-describedby` sin colisiones entre instancias.
7. **Metadatos Nativos de Documento**:
    - Declarar `<title>` y `<meta name="description" ... />` nativamente dentro de las páginas (`Home.jsx`, `ProductDetails.jsx`) aprovechando el hoisting nativo de React 19.
8. **React Compiler Activo**:
    - `babel-plugin-react-compiler` optimiza automáticamente componentes y hooks. Escribir renderizados puros, sin mutar props/objetos en render ni depender de `useMemo`/`useCallback` salvo cuando una identidad referencial explícita sea necesaria para APIs externas.
    - Sin `import React from 'react'`. Importar únicamente APIs/hooks concretos de `'react'`.

---

## 🎨 Reglas de Estilo, Soft-UI v2.0 y Módulos

1. **Cumplimiento Estricto de [`DESIGN.md`](./DESIGN.md)**:
    - Paleta clara Soft-UI (`#EFF2F6`, `#FFFFFF`, `#111111` y estados pastel semánticos). Prohibido reintroducir temas oscuros o glassmorphism.
2. **CSS Modules Estrictos**:
    - **PROHIBIDO** crear archivos CSS globales o estilos sueltos fuera de `src/styles/tokens.css` y `src/styles/globals.css`.
    - Todo componente o página estiliza exclusivamente mediante `[Nombre].module.css`.
3. **Tabla Universal Obligatoria (`DataTable`)**:
    - **PROHIBIDO** escribir etiquetas `<table>` nativas directamente en páginas o vistas de negocio. Usar siempre `src/components/ui/DataTable/DataTable.jsx`.
4. **Iconografía Exclusiva (`react-icons/fi`)**:
    - Importar todos los iconos exclusivamente desde `react-icons/fi`. No mezclar packs ni instalar nuevas librerías de iconos.
5. **Cero Barrels `index.js` / `index.jsx`**:
    - **PROHIBIDO** crear archivos `index.js` o `index.jsx` de re-exportación en `web/src/`. Todo `import` debe apuntar al archivo exacto (ej. `../../components/ui/CustomButton/CustomButton`).
6. **Desacoplamiento de Red (`src/services/trendFinder.js`)**:
    - **PROHIBIDO** importar `axios` o invocar `fetch()` en páginas o componentes. Toda comunicación HTTP reside en `src/services/trendFinder.js` (`getFinancialDefaults`, `getTrendingProducts` con `sellerId` opcional, `getLatestProducts`, `getProductStats`, `searchProducts` por cursor, `getSellers`, `getSellerDetails`).
7. **Componentes Reutilizables, Productos Analíticos, Vendedores y Paginación por Cursor**:
    - `catalogConstants.js` centraliza `COUNTRY_OPTIONS` y `resolveSellerBadgeStatus` para evitar duplicación.
    - `PeriodFilter` encapsula presets (`1/7/15/30` días) + rango personalizado (`startDate`/`endDate`), con soporte controlado (`value`) para sincronización con URL en `Products.jsx`, `Sellers.jsx` y `ProductDetails.jsx`.
    - `SearchBar` encapsula `CustomInput` + `CustomButton`, `useId()`, botón limpiar y `role="search"`, compartido entre `ProductSearch.jsx` y `Sellers.jsx`.
    - `ProductCard` (`compact` | `detailed`) renderiza tarjetas en `Home.jsx` y `ProductSearch.jsx`.
    - `Sidebar.jsx` navega entre 3 rutas reales sin anclas hash: `Dashboard` (`/`), `Productos` (`/products`) y `Vendedores` (`/sellers`).
    - `Home.jsx` actúa como Dashboard ligero (Hero con CTAs a `/products` y `/sellers` + carrusel de "Últimos Productos").
    - `Products.jsx` (`/products`) sincroniza `sellerId`, periodo, `country` y `sortBy` (8 criterios: `profit`, `sales`, `sales_asc`, `dropScore`, `revenue`, `performance`, `trend`, `breakout`) vía `useSearchParams`, muestra cabecera contextual del vendedor (`GET /api/sellers/:id` + 3 `StatCard`s + `Quitar filtro`) cuando `?sellerId=` está activo, incluye columna `Stock`, inicia `FinancialInputsPanel` colapsado (`defaultOpen={false}`) y propaga `state={{ from: currentUrl }}` hacia `/product/:id`.
    - `Sellers.jsx` usa `DataTable` con filtros (`PeriodFilter`, país, insignia, `SearchBar`, orden) y paginación por cursor (`onRowClick` $\to$ `/products?sellerId=:id&...` preservando el periodo activo).
    - `ProductSearch.jsx` usa paginación 100% por cursor (`Anterior`/`Siguiente`, sin `page`/`totalPages`/`totalMatches`).
    - `ProductDetails.jsx` usa `PeriodFilter`, enlaza al vendedor en `/products?sellerId=:id` cuando `productData.seller` está presente y retorna a `location.state?.from || '/products'`.
8. **Compatible con Fast Refresh e Idioma**:
    - Respetar `react-refresh/only-export-components` (mantener metadatos de configuración estáticos como `PREPAID_FIELD_CONFIGS` y `COD_FIELD_CONFIGS` en archivos dedicados como `constants.js`, sin valores financieros por defecto hardcodeados).
    - Código, nombres de archivos e identificadores en inglés; textos de UI, comentarios inline y descripciones JSDoc (`@param`, `@returns`) obligatoriamente en español.

---

## 🛠️ Verificación y Comandos (Windows PowerShell / Linux)

En **Windows PowerShell** usar `npm.cmd`; en **Linux/macOS** usar `npm`:

```powershell
# Desde la raíz del monorepo: formato Prettier
npm.cmd run format:check
npm.cmd run format

# Desde web/: desarrollo, build y calidad
cd web
npm.cmd run dev            # Servidor Vite HMR (http://localhost:5173)
npm.cmd run build          # Compilación de producción en dist/
npm.cmd run lint           # ESLint (debe finalizar con 0 errores y 0 advertencias)
npm.cmd test               # Vitest + React Testing Library + MSW v3
npm.cmd run test:e2e       # Playwright E2E herméticos (Chromium headless)
```
