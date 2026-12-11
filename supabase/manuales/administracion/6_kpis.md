---
clave: kpis
titulo: KPIs (indicadores)
---
## Resumen

Los **KPIs** son números que miden cómo va el trabajo: órdenes a tiempo, cuántas órdenes completó cada etapa, cuánto tardan, si las remisiones salieron exactas, la producción de cada operadora y cómo va Frisa. **Nadie los captura**: la página los calcula sola con lo que ya se registra (Iniciar, Terminado, la captura de producción, los surtidos de Frisa).

Hay dos pantallas:

- **Mis KPIs**: sale arriba del inicio de cada persona que tiene KPIs asignados. Cada quien ve solo los suyos.
- **Tablero KPIs** (menú, solo administración general): todos los KPIs de todas las personas, el cumplimiento general y la lista de operadoras.

## ¿Quién lo usa?

- **Todos los que tengan KPIs asignados**: ven **Mis KPIs** en su inicio. Solo consultan.
- **Administración general**: ve el **Tablero KPIs** y decide las metas.

## Antes de empezar

- Para que a alguien le salga **Mis KPIs**, tiene que tener asignaciones en la tabla `kpi_asignaciones`. Si no tiene, su inicio se ve igual que antes.
- La semana es de **miércoles a martes**, igual que en Producción.

## Procesos paso a paso

### Cómo leer Mis KPIs

1. Entra a la página. Hasta arriba de tu inicio está **Mis KPIs**.
2. Cada cuadro es un número tuyo. Abajo del cuadro dice de qué fechas es.
3. **Ahora** es la semana en curso; **Anterior** es la semana pasada. Los que son "foto de hoy" (por ejemplo, órdenes atrasadas hoy) no cambian.
4. El color dice cómo vas:
   - **Verde · En meta**
   - **Amarillo · Cerca de la meta**
   - **Rojo · Fuera de meta**
   - **Gris · En observación**: todavía no hay meta, solo se está midiendo.
   - **Sin datos**: en ese periodo no hubo nada que medir. No es un cero.
5. Toca **¿Cómo se calcula?** para ver la regla.

### Cómo usar el Tablero KPIs

1. En el menú, entra a **Tablero KPIs**.
2. Escoge el periodo: **Semana actual**, **Semana anterior**, **Mes actual** o **Mes anterior**. Al lado dice las fechas.
3. Arriba está el **Cumplimiento general** (de 0 a 100) y cuántos KPIs van en verde, amarillo, rojo y en observación.
4. Abajo están los KPIs de cada persona. **¿Cómo se calcula?** muestra la regla y la lista de órdenes que entraron al número.
5. Al final está la lista de **Operadoras**, de mayor a menor valor generado. Toca un número para ver cómo salió.
6. Dale **Actualizar** para volver a leer los datos.

### Cómo sale el cumplimiento general

1. Cada KPI **con meta** y **con datos** vale: verde = 100, amarillo = 50, rojo = 0.
2. El cumplimiento es el promedio de esos valores.
3. Los KPIs en observación o sin datos **no cuentan**. Si ninguno tiene meta, dice **Sin metas definidas**.

### Catálogo de KPIs

| Clave | Qué mide | Mejor si es |
|---|---|---|
| `ordenes_a_tiempo_pct` | % de órdenes terminadas (etapa Terminado) en o antes de su fecha de entrega | más alto |
| `ordenes_atrasadas_hoy` | Órdenes sin terminar con fecha de entrega ya pasada (foto de hoy) | más bajo |
| `lead_time_promedio_horas` | Horas hábiles de la confirmación a Terminado, promedio | más bajo |
| `etapa_completadas` | Órdenes que completaron una etapa (parámetro `etapa`) | más alto |
| `etapa_horas_promedio` | Horas hábiles promedio por orden en una etapa, sin pausas (parámetro `etapa`) | más bajo |
| `remisiones_exactas_pct` | % de órdenes terminadas cuyo surtido coincide talla por talla con lo pedido | más alto |
| `valor_generado_semana` | Valor generado de una operadora, el mismo de Premios (parámetro `operadora_id`) | más alto |
| `mejora_vs_4sem_pct` | Mejora de una operadora contra el promedio de sus últimas 4 semanas (parámetro `operadora_id`) | más alto |
| `captura_produccion_a_tiempo` | Semana capturada completa antes del jueves 11:00 (1 = sí, 0 = no; en mes, % de semanas) | más alto |
| `frisa_skus_bajo_reorden` | Claves de Frisa en reorden o por debajo (foto de hoy) | más bajo |
| `frisa_surtidos_vencidos_hoy` | Surtidos de Frisa sin entregar con fecha límite vencida (foto de hoy) | más bajo |

Etapas válidas para el parámetro `etapa`: `corte`, `produccion` (costura), `bordado`, `sublimado`, `impresion`, `impresion_prenda`, `reflejante`, `descosido`, `terminado`.

### Cómo poner o cambiar una meta (por SQL, mientras no haya pantalla)

1. Entra al **SQL Editor** de Supabase.
2. Para pasar un KPI a modo meta, por ejemplo órdenes a tiempo de Salva con meta 90% y amarillo desde 80%:

```sql
update public.kpi_asignaciones
   set modo = 'meta', meta = 90, umbral_amarillo = 80
 where etiqueta_persona = 'Salva' and kpi_codigo = 'ordenes_a_tiempo_pct';
```

3. Para los KPIs donde **menos es mejor** (horas, atrasadas, Frisa), el amarillo va **arriba** de la meta. Ejemplo: meta 24 h, amarillo hasta 40 h.
4. Para volver a observación: `set modo = 'observacion'`.
5. Para quitarle un KPI a alguien sin borrarlo: `set activo = false`.

### Cómo asignar un KPI a alguien

```sql
insert into public.kpi_asignaciones (usuario_id, etiqueta_persona, kpi_codigo, parametros, periodo, orden)
select id, 'Pancho', 'etapa_completadas', '{"etapa":"sublimado"}', 'semanal', 3
  from public.profiles where full_name ilike 'Pancho%';
```

- `periodo`: `semanal`, `mensual` o `actual` (foto de hoy).
- `usuario_id` nulo = solo sale en el Tablero, no en el inicio de nadie.

## ¿Qué hacer si…?

- **Un cuadro dice "KPI desconocido"**: el código de esa asignación no está en el catálogo. Corrige `kpi_codigo` o desactívala.
- **Un número no cuadra**: abre **¿Cómo se calcula?** y revisa la lista de órdenes. Casi siempre es una etapa que no se marcó con Iniciar/Terminado o una fecha de entrega mal capturada.
- **A alguien no le sale Mis KPIs**: revisa que su asignación tenga su `usuario_id` y `activo = true`.

## Nunca

- **Nunca** borres filas de `kpi_asignaciones` para "limpiar": usa `activo = false`.
- **Nunca** uses el Tablero para premios o descuentos sin revisar antes el detalle: los KPIs dependen de que se capture bien.
