# Documentación Técnica — Frontend SPA (`web/`)

Esta sección reúne las guías técnicas de la aplicación web de **TrendFinder** (`web/`), construida bajo el sistema de diseño **Soft-UI v2.0** con **React 19.3.1**, **React Compiler**, **Vite 8**, **CSS Modules** y **`react-icons/fi`**.

---

## 📌 Guías Especializadas del Frontend

| Guía | Contenido Principal | Archivo |
| :--- | :--- | :--- |
| 🎨 **Sistema de Diseño Soft-UI v2.0** | Tokens (`tokens.css`/`globals.css`), paleta clara, tipografía `Inter`, sombras difusas, primitivas UI y reglas visuales obligatorias. | [`web/DESIGN.md`](../../web/DESIGN.md) |
| 🤖 **Reglas de Desarrollo (`AGENTS.md`)** | Patrones React 19.3.1 (`ref` nativo, `<Activity>`, `<ViewTransition>`, `useActionState`, `useId`), React Compiler, CSS Modules y cero barrels. | [`web/AGENTS.md`](../../web/AGENTS.md) |
| 🏛️ **Arquitectura y Servicios** | Layout `AppShell`, React Router v7, cliente Axios centralizado (`src/services/trendFinder.js`), Prettier + ESLint y ciclo de vida moderno. | [`architecture.md`](architecture.md) |
| 🧩 **Catálogo de Componentes** | Primitivas (`CustomButton`, `CustomInput`, `CustomSelect`, `StatusBadge`, `StatCard`, `SkeletonLoader`, `DataTable`) y componentes de dominio (`ProductSearch`, `FinancialInputsPanel`, `SmartBadges`, gráficas). | [`components.md`](components.md) |
| 🧪 **Estrategia de Testing y Calidad** | Prettier, ESLint (0 advertencias), Vitest + React Testing Library + MSW v3 y pruebas E2E herméticas con Playwright POM. | [`testing.md`](testing.md) |

---

## 🔄 Flujo de Navegación y Vistas

Toda la aplicación se renderiza dentro de **`AppShell`** (Sidebar fija de `260px` + Header fijo de `64px` + `<main>` desplazable aislado):

```mermaid
flowchart LR
    Shell["AppShell (Sidebar 260px + Header 64px)"] --> Home
    Shell --> Product
    Home["Home (/)\n- Quick Stats (StatCard)\n- Buscador ProductSearch\n- Simulador FinancialInputsPanel (<Activity>)\n- Tabla Tendencias (DataTable + cursor)"]
    Product["ProductDetails (/product/:id)\n- Ficha Técnica y DropScore\n- Gráfica Diaria (LineChart)\n- Simulador de Costos COD vs Prepago"]

    Home -->|Click en fila o botón ver detalle| Product
    Product -->|Volver al dashboard / Sidebar| Home
```

---

## 🚀 Requisitos y Comandos Esenciales

- **Runtime**: Node.js `24+` y npm.
- **API Backend**: Servicio `@trendfinder/api` configurado obligatoriamente en `VITE_API_URL` dentro de `web/.env` (ver `web/.env.example`: `http://localhost:3005/api/`).
- **Ejecución en Windows PowerShell** (`npm.cmd`) o **Linux/macOS** (`npm`):
  - Desarrollo local: `cd web && npm.cmd run dev`
  - Compilación de producción: `cd web && npm.cmd run build`
  - Linter (0 advertencias): `cd web && npm.cmd run lint`
  - Formato (desde la raíz): `npm.cmd run format:check`
  - Pruebas unitarias/integración: `cd web && npm.cmd test`
  - Pruebas E2E: `cd web && npm.cmd run test:e2e`
