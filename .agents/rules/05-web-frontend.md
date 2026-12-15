---
trigger: always_on
description: Estándares de React 19.3.1, Soft-UI v2.0 (DESIGN.md), CSS Modules estrictos, cero barrels y testing frontend en web/.
---

# Regla: Frontend SPA y Sistema de Diseño Soft-UI v2.0 (`web/`)

Esta regla establece los estándares obligatorios de arquitectura, diseño visual, React 19.3.1 y calidad para la aplicación frontend en `web/`.

---

## 1. Sistema de Diseño Soft-UI v2.0 y CSS Modules

- **Fuente de verdad visual**: Cumplir estrictamente [`web/DESIGN.md`](../../web/DESIGN.md) (paleta clara `#EFF2F6` / `#FFFFFF`, acento primario `#111111`, estados pastel semánticos, tipografía `Inter`, sombras difusas y geometría de píldora `9999px`). Prohibido usar estética dark/glassmorphism.
- **CSS Modules estrictos**: Todo componente y página debe usar `[Nombre].module.css`. **PROHIBIDO** añadir hojas CSS globales fuera de `web/src/styles/tokens.css` y `web/src/styles/globals.css`.
- **Tabla universal obligatoria**: Todo listado tabular debe renderizarse con `DataTable` (`web/src/components/ui/DataTable/DataTable.jsx`). **PROHIBIDO** usar elementos `<table>` nativos directamente en páginas o vistas.
- **Iconografía exclusiva**: Importar iconos únicamente desde `react-icons/fi`.

---

## 2. Patrones Modernos de React 19.3.1 y React Compiler

- **React Compiler activo**: `babel-plugin-react-compiler` está habilitado en `web/vite.config.js`. Escribir componentes y hooks puros e idempotentes.
- **Prop `ref` nativa**: Pasar `ref` como prop normal en primitivas UI. **PROHIBIDO** usar `React.forwardRef`.
- **Contextos modernos**: Renderizar `<Context value={...}>` en lugar de `<Context.Provider>`.
- **Estado persistente y transiciones**:
    - Usar `<Activity mode={...}>` para preservar estado en paneles colapsables (como `FinancialInputsPanel`).
    - Mantener `FinancialInputsPanel` montado durante recálculos y cambios de periodo en `ProductDetails` (mostrando `<SkeletonLoader>` debajo mientras recarga) para no perder los valores ingresados por el usuario.
    - Usar `<ViewTransition>` para transiciones suaves respetando `prefers-reduced-motion`.
- **Formularios e IDs**: Usar `useActionState` para flujos de envío/estado pendiente y `useId()` para vincular `htmlFor`/`id` accesibles.
- **Metadatos nativos**: Declarar `<title>` y `<meta>` directamente en los componentes de página (`Home.jsx`, `Products.jsx`, `Sellers.jsx`, `ProductDetails.jsx`).
- **Rutas, Productos Analíticos, Vendedores y Componentes Reutilizables**:
    - `App.jsx` define exactamente 4 rutas reales sin anclas hash: `/`, `/products`, `/sellers` y `/product/:id`; `Sidebar.jsx` expone `Dashboard` (`/`), `Productos` (`/products`) y `Vendedores` (`/sellers`).
    - `catalogConstants.js` centraliza `COUNTRY_OPTIONS` y `resolveSellerBadgeStatus`.
    - Reutilizar `PeriodFilter` (con prop controlada `value` en `Products`, `ProductDetails`, y uso en `Sellers`), `SearchBar` (`ProductSearch`, `Sellers`) y `ProductCard` (`compact` | `detailed` en `Home` y `ProductSearch`).
    - `Home` es un Dashboard ligero (Hero con enlaces a `/products` y `/sellers` + carrusel de "Últimos Productos").
    - `Products` (`/products`) sincroniza `sellerId`, periodo, `country` y los 8 criterios `sortBy` con `useSearchParams`, renderiza cabecera contextual de vendedor (`GET /api/sellers/:id`) cuando `?sellerId=` está activo, inicia `FinancialInputsPanel` con `defaultOpen={false}`, muestra columna `Stock` y pasa `state={{ from: currentUrl }}` hacia `/product/:id`.
    - `Sellers` navega al pulsar una fila hacia `/products?sellerId=:id&...` preservando el periodo activo (`days` o `startDate`+`endDate`).
    - `ProductSearch` opera 100% por cursor (`Anterior`/`Siguiente`, sin `page`); `ProductDetails` usa `PeriodFilter`, enlaza a `/products?sellerId=:id` cuando existe `productData.seller` y vuelve a `location.state?.from || '/products'`.

---

## 3. Fronteras de Arquitectura y Calidad

- **Cero barrels `index.js`/`index.jsx`**: Importar siempre la ruta exacta del módulo.
- **Desacoplamiento HTTP**: **PROHIBIDO** usar `axios` o `fetch()` fuera de `web/src/services/trendFinder.js`.
- **Defaults Financieros Guiados por API (Cero Hardcodeo)**: **PROHIBIDO** definir valores financieros por defecto hardcodeados (`DEFAULT_FINANCIAL_INPUTS` o equivalentes) en `web/`. `FinancialInputsPanel` debe consultar `GET /api/config/financial-defaults` vía `getFinancialDefaults({ signal })` al montar (mostrando `<SkeletonLoader>` en carga y alerta + botón `Reintentar` en error). `constants.js` solo declara metadatos de los campos (`PREPAID_FIELD_CONFIGS` y `COD_FIELD_CONFIGS`).
- **Idioma en código**: Identificadores y símbolos en inglés; textos visibles, comentarios inline y descripciones JSDoc (`@param`, `@returns`) en español.
- **Formato y Linting**:
    - Prettier configurado en la raíz (`.prettierrc`): verificar con `npm.cmd run format:check` (Windows) / `npm run format:check` (Linux).
    - ESLint en `web/`: `npm.cmd run lint` debe pasar con `0` errores y `0` advertencias.
- **Testing**:
    - Unitarias e integración: `npm.cmd test` en `web/` (Vitest + RTL + MSW v3 con `axios.defaults.adapter = 'fetch'`).
    - E2E herméticas: `npm.cmd run test:e2e` en `web/` (Playwright POM + `page.route()`, prohibido `page.waitForTimeout()`).
