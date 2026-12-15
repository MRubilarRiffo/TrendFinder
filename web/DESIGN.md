# Sistema de Diseño — TrendFinder Web v2.0 (Jobgio Soft-UI Minimalista)

Documento oficial de especificación técnica del sistema de diseño para la aplicación frontend **`web/`** (`@trendfinder/web`). Adapta la arquitectura estética **Jobgio Soft-UI v2.0** a la plataforma de inteligencia de mercado y e-commerce **TrendFinder**, sobre **Vite 8**, **React 19.3.1** con **React Compiler**, **CSS Modules** estrictos e iconografía exclusiva de **`react-icons/fi`**.

---

## 1. Metadata y Gobernanza

- **Versión del Sistema**: `2.0.0`
- **Estado**: `Oficial / Producción`
- **Ámbito**: `web/` (SPA Frontend de TrendFinder)
- **Stack Tecnológico**: Vite 8 + React 19.3.1 + React Compiler (`babel-plugin-react-compiler`) + React Router v7 + CSS Modules (`*.module.css`) + `react-icons/fi` exclusivo.
- **Filosofía**: Soft-UI minimalista en modo claro, iluminación difusa sin bordes oscuros rígidos, contraste monocromático de alto impacto (negro carbón `#111111`), acentos semánticos pastel de alta legibilidad y geometría de píldora continua (`border-radius: 9999px`).

---

## 2. Fundaciones y Tokens de Diseño (`tokens.css` y `globals.css`)

Los tokens viven exclusivamente en `web/src/styles/tokens.css` y se importan en `web/src/styles/globals.css`, que define únicamente el reset base, la tipografía del `body`, `:focus-visible`, `@media (prefers-reduced-motion: reduce)` y las reglas de `::view-transition`.

### 2.1 Colores y Superficies

| Token                   | Valor Hex / RGBA | Caso de Uso                                                                 | Contraste WCAG              |
| :---------------------- | :--------------- | :-------------------------------------------------------------------------- | :-------------------------- |
| `--canvas-bg`           | `#EFF2F6`        | Fondo exterior general del viewport (canvas gris claro)                     | —                           |
| `--surface-1`           | `#FFFFFF`        | Superficie primaria de tarjetas, sidebar, header y tablas                   | `16.5:1` vs `#111827` (AAA) |
| `--surface-2`           | `#F8FAFC`        | Fondo de inputs, selects y hover de filas en `DataTable`                    | —                           |
| `--surface-3`           | `#F1F4F9`        | Píldoras secundarias, círculos de iconos en `StatCard`, botones secundarios | —                           |
| `--surface-4`           | `#E9EEF5`        | Hover en elementos de superficie secundaria                                 | —                           |
| `--color-primary`       | `#111111`        | Botones primarios, tab/ruta activa en Sidebar, énfasis máximo               | `16.5:1` vs `#FFFFFF` (AAA) |
| `--color-primary-light` | `#27272A`        | Hover sobre botón primario y controles activos                              | `14.2:1` vs `#FFFFFF` (AAA) |
| `--color-text-high`     | `#111827`        | Títulos, métricas numéricas, encabezados y texto principal                  | `>15:1` (AAA)               |
| `--color-text-medium`   | `#71717A`        | Subtítulos, etiquetas secundarias, navegación inactiva                      | `4.6:1` (AA)                |
| `--color-text-disabled` | `#A1A1AA`        | Estados deshabilitados y placeholders                                       | —                           |
| `--color-border`        | `#E4E7EC`        | Delimitadores estructurales ultra sutiles (`1px`)                           | —                           |
| `--color-border-subtle` | `#F1F3F5`        | Separadores de filas en `DataTable` y divisiones internas                   | —                           |

#### Estados Semánticos (Paleta Pastel Suave)

Usados en `StatusBadge`, `SmartBadges` y diagnósticos de **DropScore** (sin fondos neón saturados):

| Estado                | Fondo (`bg`) | Texto (`text`) | Borde (`border`)          | Uso en TrendFinder                                                                |
| :-------------------- | :----------- | :------------- | :------------------------ | :-------------------------------------------------------------------------------- |
| **Success**           | `#DCFCE7`    | `#15803D`      | `rgba(21, 128, 61, 0.12)` | DropScore Ganador (`85-100`) / Alto (`80-84`), tendencia positiva, `active`       |
| **Pending / Neutral** | `#F3F4F6`    | `#4B5563`      | `rgba(0, 0, 0, 0.04)`     | Estados en proceso, neutro, etiquetas informativas secundarias                    |
| **Warning**           | `#FEF3C7`    | `#B45309`      | `rgba(180, 83, 9, 0.12)`  | DropScore Medio (`50-79`), `hasLowStock` ($\le 10$ unidades), advertencias        |
| **Error**             | `#FEE2E2`    | `#B91C1C`      | `rgba(185, 28, 28, 0.12)` | DropScore Bajo (`0-49`), errores de API, alertas críticas                         |
| **Info**              | `#E0F2FE`    | `#0369A1`      | `rgba(3, 105, 161, 0.12)` | `isBreakout` (Despegue), `isHighTicket`, `isDeclining` (tono frío) o info prepago |

---

### 2.2 Escala Tipográfica

Familia principal: `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (cargada en `web/index.html` con fallback limpio del sistema).

| Rol                      | Token             | Tamaño            | Line Height | Peso             | Tracking   | Uso                                                       |
| :----------------------- | :---------------- | :---------------- | :---------- | :--------------- | :--------- | :-------------------------------------------------------- |
| **Display / Page Title** | `--font-size-2xl` | `2.0rem (32px)`   | `1.2`       | `700 (Bold)`     | `-0.03em`  | Título principal de página (`Home`, `ProductDetails`)     |
| **Big Metric Value**     | `--font-size-xl`  | `1.625rem (26px)` | `1.2`       | `700 (Bold)`     | `-0.025em` | Cifras clave en `StatCard` y DropScore numérico           |
| **Card / Widget Title**  | `--font-size-lg`  | `1.125rem (18px)` | `1.3`       | `700 (Bold)`     | `-0.02em`  | Cabeceras de `DataTable`, gráficas y simulador financiero |
| **Body / Table Cell**    | `--font-size-sm`  | `0.875rem (14px)` | `1.5`       | `400 (Regular)`  | `0`        | Celdas de tabla, descripciones y párrafos                 |
| **Label / Button Text**  | `--font-size-sm`  | `0.875rem (14px)` | `1.25`      | `500 (Medium)`   | `-0.01em`  | Botones, inputs, selects, tabs de navegación              |
| **Column Header**        | `--font-size-xs`  | `0.75rem (12px)`  | `1.0`       | `600 (Semibold)` | `0.04em`   | Encabezados de columnas en `DataTable` (`uppercase`)      |
| **Micro / Status Badge** | `--font-size-xs`  | `0.75rem (12px)`  | `1.0`       | `500 (Medium)`   | `-0.01em`  | `StatusBadge`, `SmartBadges` y chips compactos            |

---

### 2.3 Sistema Espacial & Grid (Múltiplos de `4px` / `8px`)

- `--space-xs`: `0.25rem (4px)`
- `--space-sm`: `0.5rem (8px)`
- `--space-md`: `1.0rem (16px)`
- `--space-lg`: `1.5rem (24px)`
- `--space-xl`: `2.0rem (32px)`
- `--space-xxl`: `2.5rem (40px)`
- `--space-xxxl`: `3.0rem (48px)`

**Layout general**: Pantalla completa (`min-height: 100vh`, `width: 100%`) sin márgenes artificiales en el marco exterior. El canvas gris (`#EFF2F6`) aloja la barra lateral sticky (`260px`) y la columna derecha fluida con el encabezado (`64px`) y la grilla de contenido.

---

### 2.4 Elevaciones y Sombras (Fórmula Difusa Soft-UI)

Las sombras son difusas y de baja opacidad para transmitir profundidad sin bordes oscuros rígidos:

```css
/* Elevación sutil para inputs y botones secundarios */
--shadow-1: 0px 2px 4px rgba(0, 0, 0, 0.02), 0px 1px 2px rgba(0, 0, 0, 0.02);
--shadow-sm: var(--shadow-1);

/* Elevación estándar de tarjetas StatCard, simulador y DataTable */
--shadow-card: 0px 12px 32px -4px rgba(0, 0, 0, 0.04), 0px 4px 12px -2px rgba(0, 0, 0, 0.02);

/* Elevación en hover de tarjetas interactivas, dropdowns y popovers */
--shadow-floating: 0px 20px 40px -8px rgba(0, 0, 0, 0.06);

/* Sensación táctil en cápsulas y paneles destacados */
--shadow-capsule: 0px 8px 24px -4px rgba(0, 0, 0, 0.03), inset 0 1px 0 rgba(255, 255, 255, 0.9);
```

---

### 2.5 Radios y Geometría

- `--border-radius-xs`: `6px` (chips compactos, tooltips)
- `--border-radius-sm`: `10px` (miniaturas de producto en tabla, botones icon/compactos)
- `--border-radius-md`: `14px` (inputs, selects, contenedores internos del simulador)
- `--border-radius-xl`: `24px` (`StatCard`, `DataTable`, tarjetas de gráficos y formularios)
- `--border-radius-2xl`: `32px` (tarjetas hero o paneles principales de detalle)
- `--border-radius-full`: `9999px` (píldoras de navegación en Sidebar, botones primarios/secundarios, `StatusBadge` y `SmartBadges`)

---

### 2.6 Movimiento, Transiciones y Accesibilidad Motriz

- **Duración estándar**: `--transition-fast: 150ms` para hover/focus y microinteracciones; `--transition-base: 250ms` para aperturas de paneles, cambios de estado y transiciones de vista.
- **Curva de aceleración**: `--ease-soft: cubic-bezier(0.2, 0, 0, 1)`.
- **Microinteracción activa**: `transform: scale(0.98)` al pulsar botones.
- **Transiciones entre vistas (`<ViewTransition>`)**: React 19.3.1 `<ViewTransition>` envuelve las transiciones de ruta y cambios principales de catálogo/detalle, estilizadas en `globals.css` mediante pseudoelementos nativos `::view-transition-old(root)` y `::view-transition-new(root)` con `250ms cubic-bezier(0.2, 0, 0, 1)`.
- **Movimiento reducido (`prefers-reduced-motion`)**: `globals.css` incluye `@media (prefers-reduced-motion: reduce)` para anular animaciones, transiciones y `::view-transition-*`, garantizando confort visual.

---

## 3. Catálogo y Especificación de Primitivas UI (`src/components/ui/`)

Todas las primitivas aceptan la prop nativa `ref` de **React 19.3.1** (sin `React.forwardRef`) y usan `useId()` cuando vinculan etiquetas accesibles.

### 3.1 `CustomButton` (`src/components/ui/CustomButton/`)

Botón interactivo accesible en forma de píldora (`9999px`) o circular para acciones puntuales.

- **Variantes**:
    - `primary`: Fondo `#111111` (`--color-primary`), texto `#FFFFFF`, hover `#27272A`. Máximo uno por bloque visual.
    - `secondary`: Fondo `var(--surface-3)`, texto `var(--color-text-high)`, hover `var(--surface-4)`.
    - `outlined`: Fondo transparente, borde `1px solid var(--color-border)`, texto `var(--color-text-high)`.
    - `icon`: Botón circular transparente para acciones de fila o paginación.
    - `icon-light`: Botón circular sobre `var(--surface-3)` para acciones secundarias.
    - `icon-error`: Botón circular con hover rojo pastel suave (`#FEE2E2` / `#B91C1C`).

### 3.2 `CustomInput` (`src/components/ui/CustomInput/`)

Campo de texto/numérico Soft-UI con asociación automática `htmlFor`/`id` mediante `useId()`.

- Contenedor `var(--surface-2)` o `var(--surface-1)` con borde `1px solid var(--color-border)` y radio `14px` (`--border-radius-md`).
- Soporta icono izquierdo opcional de `react-icons/fi`, sufijo/prefijo de unidad, mensaje de error accesible (`aria-invalid`, `aria-describedby`) y halo de foco `rgba(17, 17, 17, 0.06)` sobre borde `#111111`.

### 3.3 `CustomSelect` (`src/components/ui/CustomSelect/`)

Selector desplegable estilizado con geometría de `14px`, icono `FiChevronDown` de `react-icons/fi` y etiqueta accesible vía `useId()`.

- Usado para selector de país (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`), ventana temporal (`1`, `7`, `15`, `30` días o rango personalizado) y criterio de ordenamiento (`profit`, `volume`, `dropScore`, `trend`, `breakout`).

### 3.4 `StatusBadge` (`src/components/ui/StatusBadge/`)

Píldora semántica (`border-radius: 9999px`) con paleta pastel Soft-UI.

- **Props**: `status` (`success` | `pending` | `warning` | `error` | `info` | `neutral`), `label`, `dot` _(boolean)_, `icon` _(node opcional de `react-icons/fi`)_.
- **Uso**: Indicadores de DropScore, estado de stock, badges de país o estado de conexión en cabecera.

### 3.5 `StatCard` (`src/components/ui/StatCard/`)

Tarjeta cápsula blanca (`--surface-1`, radio `24px`, `--shadow-card`) para métricas clave del dashboard y ficha de producto.

- **Props**: `title`, `value`, `unit`, `icon` (icono lineal de `react-icons/fi`), `tone` (`neutral` | `success` | `danger` | `info`).

### 3.6 `SkeletonLoader` (`src/components/ui/SkeletonLoader/`)

Marcadores de carga suaves sobre `--surface-3` / `--surface-4` con animación sutil de pulso (respetando `prefers-reduced-motion`).

- **Props**: `variant` (`card` | `table` | `text`), `count`, `ariaLabel` para evitar saltos de layout (_Cumulative Layout Shift_) en `Home` y `ProductDetails`.

### 3.7 `ProductImage` (`src/components/ui/ProductImage/`)

Imagen de producto con respaldo automático CSS Soft-UI (`--surface-2`, borde punteado `--color-border`) e icono `FiImage` cuando la URL falta o falla al cargar.

- **Props**: `src`, `alt`, `size` (`sm` solo icono en miniaturas `56px` | `md` tarjeta | `lg` ficha técnica), `loading`, `ref` nativo.

### 3.8 `DataTable` (`src/components/ui/DataTable/`) — Componente Tabular Universal

**Todas las tablas y listados tabulares del sistema utilizan obligatoriamente `DataTable`**.

- **Props**:
    - `title` _(string|node)_: Título en cabecera de la tarjeta (`24px`, `--shadow-card`).
    - `subtitle` _(string|node)_: Descripción secundaria bajo el título.
    - `actions` _(node)_: Controles alineados a la derecha (filtros de periodo, ordenamiento, país).
    - `columns` _(array)_: `[{ key, header, render: (item, index) => node, className, headerClassName }]`.
    - `data` _(array)_: Arreglo de filas a renderizar.
    - `getRowKey` _(function)_: Extractor de clave única estable por fila.
    - `pagination` _(object opcional)_: `{ prevDisabled, nextDisabled, onPrev, onNext, info }`.
    - `loading` _(boolean)_: Estado de carga con `SkeletonLoader` o atenuación accesible.
    - `emptyMessage` _(string|node opcional)_: Mensaje vacío limpio cuando `data.length === 0`.

---

## 4. Arquitectura del Layout Shell (`AppShell`) y Componentes de Dominio

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Canvas Viewport (min-height: 100vh, background: #EFF2F6)               │
├──────────────┬─────────────────────────────────────────────────────────┤
│ Sidebar      │ Right Column                                            │
│ (260px,      ├─────────────────────────────────────────────────────────┤
│ sticky 100vh,│ Header (64px, fondo #FFFFFF, borde sutil #E4E7EC)       │
│ fondo        │ - Left: Contexto/País activo o breadcrumb de producto   │
│ #FFFFFF)     │ - Right: Acceso rápido a búsqueda / estado API          │
│              ├─────────────────────────────────────────────────────────┤
│ - Brand      │ Main Content Area (padding: 2rem 2.5rem, fluido)        │
│   TrendFinder│                                                         │
│ - Nav Pills  │ - Page Heading + <title> / <meta> nativos React 19      │
│   (Active:   │ - Quick Stats Row (StatCard en grilla responsiva)       │
│    #111111)  │ - ProductSearch (CustomInput + CustomSelect + resultados)│
│ - Enlaces    │ - FinancialInputsPanel (<Activity> preserva estado)     │
│   Catálogo   │ - DataTable de Tendencias / Últimos Productos           │
│              │ - Gráfica Unificada (LineChart)                         │
└──────────────┴─────────────────────────────────────────────────────────┘
```

### Layout Shell (`src/components/layout/AppShell/`) y Componentes de Dominio (`src/components/domain/`)

- **`AppShell`** (`src/components/layout/AppShell/` — compuesto por `AppShell.jsx`, `AppShellContext.js`, `Sidebar.jsx`, `Header.jsx`): Marco administrativo Soft-UI montado de forma persistente en la ruta padre (`App.jsx`), con **Sidebar** (`260px`, fija al viewport, fondo `#FFFFFF`, navegación por píldoras con ítem activo en `#111111`, 3 rutas reales: `Dashboard` `/`, `Productos` `/products` y `Vendedores` `/sellers`) y **Header** (`64px`, fijo sobre el área desplazable `<main>`, fondo `#FFFFFF`, borde inferior `1px solid var(--color-border)`, badge `Catálogo Dropi en vivo` y metadatos sincronizados vía `useAppShellHeader`). En viewports móviles colapsa la barra lateral en un drawer accesible con botón `FiMenu`/`FiX` y cierre por `Escape`.
- **`ProductSearch`** (`src/components/domain/ProductSearch/`): Buscador reactivo (`role="search"`) con filtros de país y orden, validación mínima de 2 caracteres (`role="alert"`), gestión de envío con `useActionState`, grilla de tarjetas Soft-UI y paginación por página.
- **`FinancialInputsPanel`** (`src/components/domain/FinancialInputsPanel/`): Simulador dual de márgenes **Pago Anticipado (Prepago)** y **Pago Contra Entrega (COD)** sobre tarjeta `#FFFFFF`. Utiliza el componente nativo **`<Activity mode={isOpen ? 'visible' : 'hidden'}>`** de React 19.3.1 para ocultar/mostrar el formulario sin perder los valores ingresados ni desmontar los inputs, `useActionState` y `useId()` en sus 9 campos.
- **`SmartBadges`** (`src/components/domain/SmartBadges/`): Renderiza las insignias de inteligencia de producto (`🔥 Despegue`, `💎 High Ticket`, `🧊 En Declive`, `⚠️ Poco Stock`) con paleta pastel Soft-UI.
- **`LineChart`** (`src/components/domain/LineChart/`): Componente unificado de gráfica SVG responsiva (sparklines compactos y gráficas interactivas simples o multi-serie) adaptado a la paleta Soft-UI de `tokens.css`. Incluye ID único de `<linearGradient>` mediante `useId()`, área degradada suave, línea vertical guía (`var(--color-border)`), tooltip flotante (`--shadow-floating`), navegación por teclado (`ArrowLeft`, `ArrowRight`, `Escape`) y eje X formateado (`chartUtils.js`).

---

## 5. Accesibilidad (a11y) y Estándares WCAG 2.1 AA

1. **Ratios de Contraste**: Ningún texto informativo tiene un ratio menor a `4.5:1` sobre su superficie (`#111827` y `#71717A` sobre `#FFFFFF` / `#EFF2F6`).
2. **Foco por Teclado**: Todo botón, enlace, fila interactiva e input aplica `:focus-visible` con `outline: 2px solid var(--color-primary)` y `outline-offset: 2px`.
3. **Áreas de Toque (Touch Targets)**: Controles accionables con altura mínima entre `38px` y `44px`.
4. **Semántica HTML y ARIA**:
    - `DataTable` renderiza `<table>`, `<thead>`, `<tbody>` y encabezados `<th scope="col">`.
    - Formularios asociados mediante `useId()` (`htmlFor` + `id` + `aria-describedby` en errores).
    - Landmarks claros (`<aside>`, `<header>`, `<main>`, `<nav aria-label="...">`) y metadatos nativos `<title>` / `<meta>` por vista.

---

## 6. Do's and Don'ts (Reglas Obligatorias)

### ✅ Hacer (Do's)

- Usar siempre [`DataTable`](./src/components/ui/DataTable/DataTable.jsx) para cualquier tabla o listado tabular estructurado.
- Usar forma de píldora (`border-radius: 9999px`) en botones primarios/secundarios, navegación activa y badges de estado.
- Mantener el 100% de los estilos encapsulados en CSS Modules (`*.module.css`), consumiendo tokens de `src/styles/tokens.css`.
- Importar iconos exclusivamente desde `react-icons/fi`.
- Pasar `ref` como prop estándar de React 19.3.1 en primitivas reutilizables.
- Preservar el estado de paneles colapsables como `FinancialInputsPanel` con `<Activity>`.

### ❌ No Hacer (Don'ts)

- **Cero `<table>` nativos directos en páginas o vistas**: Usar obligatoriamente `DataTable`.
- **Cero `React.forwardRef`**: Usar la prop `ref` nativa de React 19.
- **Cero archivos `index.js` / `index.jsx` barrel**: Importar siempre la ruta explícita del archivo.
- **Cero CSS global fuera de `tokens.css` y `globals.css`**: Prohibido crear hojas sueltas o estilos inline para layouts/temas.
- **No usar bordes oscuros gruesos ni estética dark/glassmorphism**: Respetar estrictamente la superficie clara `#EFF2F6` / `#FFFFFF` Soft-UI.
- **No colocar más de un botón primario `#111111` en el mismo bloque visual** ni forzar `text-transform: uppercase` en botones.
- **No instalar librerías adicionales de iconos ni de componentes UI**: `react-icons/fi` + primitivas propias cubren todo el sistema.
