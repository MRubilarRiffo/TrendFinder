# Algoritmos de Guardrails e Integridad de Inventario

Esta guía documenta los filtros matemáticos y reglas de negocio implementadas en [`syncInventoryBatch.js`](../../packages/core/src/domain/useCases/syncInventoryBatch.js) y [`getSalesPerformance.js`](../../packages/core/src/domain/useCases/getSalesPerformance.js) para diferenciar ventas reales de ajustes manuales o pausas de proveedor en Dropi.

---

## 📌 1. El Problema del Ruido en Inventarios Mayoristas

En plataformas mayoristas (B2B), los proveedores frecuentemente:

- Retiran lotes completos de stock para otros canales.
- Pausan publicaciones bajando el stock a `0`.
- Ajustan discrepancias físicas en bodega.

Si toda caída de inventario se registrara como venta, el catálogo quedaría contaminado y distorsionaría el **DropScore**.

---

## 🛡️ 2. Guardrails Implementados en `syncInventoryBatch`

### 2.1 Guardrail 1: Agotamiento Masivo (_Stock Zeroing_)

- **Condición**:
  $$\text{stock}_{\text{anterior}} \ge 30 \quad \text{y} \quad \text{stock}_{\text{nuevo}} \le 2$$
- **Interpretación**: Vaciado manual o pausa del proveedor.
- **Acción**: Actualiza `Stocks`, pero **no inserta registros en `ProductSales`**.

---

### 2.2 Guardrail 2: Velocidad Máxima en Escaneos Regulares (_Batch Withdrawal_)

- **Límite de Ventas Orgánicas Creíbles**:
  $$\text{maxAllowedSales} = \max\left(75, \, \lceil \max(1, \text{hoursOffline}) \rceil \times 30\right)$$
- **Interpretación**: Una caída mayor a $\text{maxAllowedSales}$ en un escaneo horario corresponde a un retiro de lote.
- **Acción**: Nivela el stock en `Stocks` sin registrar ventas espurias.

---

### 2.3 Guardrail 3: Redistribución Retroactiva con `WorkerRuns`

Si el scraper estuvo detenido por más de 25 horas (por mantenimiento o caída de red):

- Imputar todas las unidades vendidas al instante de reconexión distorsionaría la serie temporal diaria.
- **Solución en PostgreSQL 19**:
    1. `syncInventoryBatch` utiliza el `lastFinishedRun` pre-cargado por el scraper (o consulta `workerRunRepository.getLastFinishedRun(workerName)` sobre **`WorkerRuns`** en PostgreSQL 19).
    2. Calcula los días transcurridos ($\text{daysOffline} = \lfloor \text{hoursOffline} / 24 \rfloor$).
    3. Distribuye las ventas equitativamente entre esos días con un techo de seguridad diario (`MAX_DAILY_OFFLINE_SALES = 250`).
    4. Inserta los registros en `ProductSales` con la fecha retroactiva de cada día.

---

## 📈 3. Suavizado Estadístico de Series Diarias: Winsorización de Tukey

En `getSalesPerformance` y `getProductPerformance`, al generar las series diarias (`dailySales` y `salesHistory`) sobre `ProductSales`, se aplica [`winsorizeDailySales()`](../../packages/core/src/domain/math/salesCalculations.js):

1. **Cuartiles**: Calcula percentil 25 ($Q1$) y percentil 75 ($Q3$) de las ventas diarias.
2. **Rango Intercuartílico**: $IQR = Q3 - Q1$.
3. **Valla Superior de Tukey**:
   $$\text{upperFence} = \max\left(15, \, Q3 + (3 \times \max(1, IQR))\right)$$
4. **Acotamiento Determinista**:
    - Solo actúa sobre días donde `quantitySold > 30` (`minOutlierThreshold = 30`) **y** `quantitySold > upperFence`.
    - Topa los valores extremos en las series diarias preservando intactos los totales de unidades, ingresos y profit.
