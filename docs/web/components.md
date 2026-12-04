# Catálogo y Especificación de Componentes UI (Soft-UI v2.0)

Esta guía documenta el marco de aplicación (`AppShell`), las primitivas base de `web/src/components/ui/` y los componentes de dominio de **TrendFinder**. Todos siguen [`web/DESIGN.md`](../../web/DESIGN.md), utilizan **CSS Modules** (`*.module.css`), aceptan `ref` nativo de **React 19.3.1** (cero `forwardRef`) e importan iconos exclusivamente desde **`react-icons/fi`**.

---

## 🧱 1. Layout Shell: `AppShell` (`web/src/components/layout/AppShell/`)

Marco administrativo Soft-UI a pantalla completa sobre `--canvas-bg` (`#EFF2F6`), compuesto por `AppShell.jsx`, `Sidebar.jsx` y `Header.jsx`:
- **Sidebar (`260px`, sticky `100vh`, fondo `#FFFFFF`)**:
  - Marca **TrendFinder**, enlaces de navegación en píldora (`border-radius: 9999px`) con ítem activo en negro carbón `#111111` y texto `#FFFFFF` (Dashboard `/` y secciones `/#search`, `/#latest`, `/#trending`).
  - En pantallas estrechas se convierte en menú lateral desplegable accesible con controles `FiMenu` / `FiX` y cierre mediante tecla `Escape`.
- **Header (`64px`, fondo `#FFFFFF`, borde inferior `1px solid var(--color-border)`)**:
  - Muestra botón de menú móvil, badge en vivo con punto verde `Catálogo Dropi en vivo` y slot de título/subtítulo contextual.
- **Área Principal**: Contenedor desplazable (`overflow-y: auto`, `isolation: isolate`) que renderiza `<Outlet />` para las rutas `Home` (`/`) y `ProductDetails` (`/product/:id`), manteniendo fija la barra lateral y la cabecera sin solapamientos ni saltos. (`<ViewTransition>` se reserva únicamente para elementos discretos sin desbordamiento para evitar que `::view-transition` pinte sobre el `Header`).

---

## 🧩 2. Primitivas UI (`web/src/components/ui/`)

### 2.1 `CustomButton`
Botón tipo píldora (`9999px`) o circular (`icon*`) con prop `ref` nativa.
- **Variantes**: `primary` (`#111111`), `secondary` (`--surface-3`), `outlined` (`1px solid var(--color-border)`), `icon`, `icon-light`, `icon-error`.
- **Regla visual**: Máximo un botón `primary` por bloque; texto en capitalización normal (sin `uppercase` forzado) y efecto activo `scale(0.98)`.

### 2.2 `CustomInput`
Campo de entrada con borde `1px solid var(--color-border)`, radio `14px` y foco `#111111` con halo suave.
- Genera automáticamente su `id` con `useId()` para asociar `<label htmlFor={id}>` y `aria-describedby` cuando muestra errores.
- Admite icono izquierdo de `react-icons/fi`, prefijo numérico/moneda y `ref` nativo.

### 2.3 `CustomSelect`
Selector desplegable Soft-UI con radio `14px`, icono `FiChevronDown`, etiqueta accesible vía `useId()` y soporte de `ref` nativo. Usado para país, ventana de días (`1`, `7`, `30`) y ordenamiento.

### 2.4 `StatusBadge`
Píldora semántica pastel (`border-radius: 9999px`) para estados e indicadores:
- **Estados**: `success` (`#DCFCE7`/`#15803D`), `pending` (`#F3F4F6`/`#4B5563`), `warning` (`#FEF3C7`/`#B45309`), `error` (`#FEE2E2`/`#B91C1C`), `info` (`#E0F2FE`/`#0369A1`), `neutral`.
- **Props**: `status`, `label`, `dot` *(boolean)*, `icon` *(node opcional de `react-icons/fi`)*.

### 2.5 `StatCard`
Tarjeta blanca (`--surface-1`, radio `24px`, `--shadow-card`) para métricas resumidas:
- **Props**: `title`, `value`, `unit`, `icon` (icono lineal de `react-icons/fi`), `tone` (`neutral` | `success` | `danger` | `info`).

### 2.6 `SkeletonLoader`
Placeholders visuales suaves (`variant`: `card` | `table` | `text`, `count`, `ariaLabel`) para estados de carga sin saltos de layout, respetando `@media (prefers-reduced-motion: reduce)`.

### 2.7 `ProductImage`
Componente de imagen de producto con fallback declarativo Soft-UI (`--surface-2`, borde `--color-border` e icono `FiImage`) ante URLs vacías o errores de carga (`onError`), con recuperación automática si cambia `src`:
- **Props**: `src`, `alt`, `size` (`sm` | `md` | `lg`), `loading`, `ref` nativo.

### 2.8 `DataTable` — Componente Tabular Universal
Todas las vistas tabulares de TrendFinder deben utilizar `DataTable` (**prohibido** escribir `<table>` nativo en páginas).
- **Props principales**:
  - `title` / `subtitle` / `actions`: Cabecera integrada de tarjeta (`24px`, `--shadow-card`) con barra de filtros derecha.
  - `columns`: `[{ key, header, render: (item, index) => node, className, headerClassName }]`.
  - `data`: Arreglo de elementos a mostrar.
  - `getRowKey`: Función para clave estable por fila.
  - `loading`: Renderiza estado de carga con `SkeletonLoader`.
  - `pagination`: `{ prevDisabled, nextDisabled, onPrev, onNext, info }`.
  - `emptyMessage`: Mensaje limpio cuando no hay coincidencias.

---

## 📊 3. Componentes de Dominio (`web/src/components/domain/`)

### 3.1 `SmartBadges` (Insignias de Viabilidad de Producto)
Ubicado en `web/src/components/domain/SmartBadges/`. Renderiza píldoras pastel Soft-UI según las banderas recibidas:
```jsx
<SmartBadges
  isBreakout={product.isBreakout}
  isHighTicket={product.isHighTicket}
  isDeclining={product.isDeclining}
  hasLowStock={product.hasLowStock}
/>
```
- **🔥 Despegue (`isBreakout`)**: Aceleración reciente desde cero ventas previas.
- **💎 High Ticket (`isHighTicket`)**: Mayor costo base y margen nominal atractivo.
- **🧊 En Declive (`isDeclining`)**: Desaceleración en la segunda mitad del periodo.
- **⚠️ Poco Stock (`hasLowStock`)**: Inventario crítico en bodega ($\le 10$ unidades).

> [!NOTE]
> El puntaje numérico de **DropScore** (`0–100`) y su clasificación semántica (`85–100` Ganador, `80–84` Alto, `50–79` Medio, `0–49` Bajo) se muestran en tarjetas `StatCard` / celdas de `DataTable` en `Home.jsx` y en la cabecera de `ProductDetails.jsx` usando la paleta pastel de `StatusBadge`.

### 3.2 `FinancialInputsPanel` (Simulador COD vs Prepago con `<Activity>`)
Ubicado en `web/src/components/domain/FinancialInputsPanel/`. Permite personalizar costos logísticos y publicitarios en dos modelos independientes:
1. **Pago Anticipado (Prepago)**: `shippingCostPrepaid` ($5.000), `cpaPrepaid` ($8.000), `desiredProfitPrepaid` ($8.000), `commissionPctPrepaid` (6%).
2. **Pago Contra Entrega (COD)**: `shippingCostCod` ($8.000), `cpaCod` ($4.000), `desiredProfitCod` ($8.000), `deliveryRatePctCod` (70%), `failedShippingCostCod` ($8.000).

- Utiliza **`<Activity mode={isOpen ? 'visible' : 'hidden'}>`** de React 19.3.1 para contraer o expandir el panel sin desmontar el árbol ni perder los valores editados (`aria-expanded={isOpen}`).
- Emplea `useId()` en los 9 campos y `useActionState` para emitir parámetros normalizados (`commissionPctPrepaid / 100`, `deliveryRatePctCod / 100`) hacia la vista padre mediante "Recalcular Precios", además de un botón para restablecer valores por defecto.

### 3.3 `ProductSearch` (Buscador Reactivo)
Ubicado en `web/src/components/domain/ProductSearch/`.
- Formulario `role="search"` con `useActionState`, los 7 países Dropi + `Todos los países`, 6 criterios de ordenamiento y validación mínima de 2 caracteres (`role="alert"`).
- Presenta los resultados en tarjetas Soft-UI (`Costo`, `Sug. COD`, `Ganancia COD`, `Anticipado`, `Ganancia Ant.`, píldora de stock y enlace `/product/:id`) con paginación por página (`Anterior` / `Siguiente`, `Página X de Y`) llamando exclusivamente a `searchProducts` de `src/services/trendFinder.js`.

### 3.4 Gráfica Unificada de Tendencias: `LineChart`
Ubicada en `web/src/components/domain/LineChart/` (`LineChart.jsx`, `LineChart.module.css`, `chartUtils.js`):
- Admite una serie simple (`data`), múltiples series comparativas (`series` con soporte `color`, `dashed`, `fill`, `isCurrency`), modo compacto (`sparkline`), altura configurable (`42px` sparkline, `200px` estándar, `280px` detalle) y formateador de valores personalizado.
- Genera IDs únicos de `<linearGradient>` mediante `useId()`, muestra tooltip flotante Soft-UI con sombras `--shadow-floating`, soporta navegación por teclado (`ArrowLeft`, `ArrowRight`, `Escape`) y formatea fechas `DD/MM` sobre la serie diaria winsorizada (Tukey) entregada por el backend.
