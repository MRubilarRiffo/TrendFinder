---
trigger: always_on
description: Flujo estricto de versionado SemVer, verificación previa del monorepo y commits estructurados para Git y GitHub.
---

# Regla: Flujo de Trabajo en Git y Publicación de Cambios

Esta regla describe el protocolo obligatorio para validar, versionar y publicar cambios en el monorepo **TrendFinder**, alineado con el skill `git-commit-push`.

---

## 1. Verificación Previa Obligatoria

Antes de ejecutar cualquier `git commit` o `git push`, el 100% de las pruebas y linters aplicables debe aprobar sin omisiones ni fallos:

1. **Workspaces Backend (`@trendfinder/core`, `@trendfinder/api`, `@trendfinder/workers`)**:
    - En Windows PowerShell (usar `npm.cmd`):
        ```powershell
        npm.cmd test
        ```
        O de forma granular por workspace:
        ```powershell
        npm.cmd run test:core
        npm.cmd run test:api
        npm.cmd run test:workers
        ```
    - En Linux / macOS:
        ```bash
        npm test
        ```
2. **Frontend SPA (`web/`)**:
    ```powershell
    # Windows PowerShell
    cd web
    npm.cmd test
    npm.cmd run test:e2e
    npm.cmd run lint
    ```
    (En Linux/macOS sustituir `npm.cmd` por `npm`). Debe pasar el 100% de las pruebas Vitest/MSW, E2E Playwright y ESLint con `0` errores y `0` advertencias.
3. **Auditoría de Archivos en Staging (`git status`)**:
    - Confirmar rigurosamente que ningún archivo excluido (`.env`, `.env.*`, `.env.test`, `accounts.txt`, `*.lock`, `bot_state.json`, `logs/`, `*.log`, `package-lock.json`, `test-results/`, `playwright-report/`) esté en staging ni tracked.

---

## 2. Versionado Semántico (SemVer)

Incrementar la versión en el `package.json` del paquete o aplicación modificada (`packages/core/package.json`, `apps/api/package.json`, `apps/workers/package.json`, `web/package.json`, o raíz `package.json`):

- **MINOR** (`1.0.0` $\to$ `1.1.0`): Nuevas funcionalidades compatibles hacia atrás (`feat:`).
- **PATCH** (`1.0.0` $\to$ `1.0.1`): Correcciones de errores (`fix:`), refactorizaciones (`refactor:`), rendimiento (`perf:`) o documentación (`docs:`).
- **MAJOR** (`1.0.0` $\to$ `2.0.0`): Cambios incompatibles o roturas de contrato público (`BREAKING CHANGE:`).

---

## 3. Formato Estructurado del Mensaje de Commit

Seguir Conventional Commits con exactamente 4 bloques:

```text
<tipo>(<ámbito>): <descripción corta en imperativo>

Por qué:
- Explicación del problema, contexto de negocio o motivación del cambio.

Qué se hizo:
- Lista de cambios técnicos puntuales realizados en el código o documentación.

Verificación:
- Comandos ejecutados y resultados observados tras la última edición.
```

### Tipos y Ámbitos Recomendados

- **Tipos**: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`.
- **Ámbitos**: `core`, `api`, `workers`, `web`, `monorepo`, `docs`, `ops`.

---

## 4. Procedimiento de Push

1. Revisar rama activa y estado (`git status`, `git branch`).
2. Ejecutar `git push origin <rama>`.
3. Confirmar que el remoto recibió los commits sin conflictos.
