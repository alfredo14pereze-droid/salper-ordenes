-- =====================================================================
-- Datos 2026-12-10 — Manuales: sección "Administración" (6 manuales)
-- =====================================================================
-- Generado con: node scripts/manuales-sql.mjs administracion 2026-12-10
-- Fuente: supabase/manuales/administracion/*.md (no edites este archivo a mano).
-- Requiere V196 (manuales) y V214 (columna clave).
-- Solo agrega: crea la sección si no existe e inserta cada manual si su
-- clave todavía no está. No cambia ni borra ningún manual existente.
-- Se puede correr dos veces sin duplicar.
-- Manuales: usuarios, catalogos, cotizador, manuales, procesos, kpis
-- =====================================================================
do $$
declare v_sec uuid;
begin
  if to_regclass('public.manuales') is null then
    raise exception 'Falta aplicar V196 (schema_v196_manuales.sql). No se cargó nada.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'manuales' and column_name = 'clave') then
    raise exception 'Falta aplicar V214 (schema_v214_manuales_clave.sql). No se cargó nada.';
  end if;

  select id into v_sec from public.manual_secciones
   where eliminado_en is null and lower(btrim(nombre)) = lower($s$Administración$s$);
  if v_sec is null then
    insert into public.manual_secciones (nombre, descripcion, icono, orden)
    values ($s$Administración$s$, $s$Usuarios y permisos, catálogos, cotizador de destajo y cómo usar los manuales.$s$, $s$⚙️$s$,
            coalesce((select max(orden) from public.manual_secciones where eliminado_en is null), 0) + 1)
    returning id into v_sec;
  end if;

  insert into public.manuales (seccion_id, clave, titulo, contenido, orden, actualizado_por_nombre)
  select v_sec, x.clave, x.titulo, x.contenido, x.orden, 'Carga inicial'
    from (values
      (1, $c$usuarios$c$, $t$Usuarios y permisos$t$,
$man$## Resumen

En **Usuarios** se dan de alta las cuentas de las personas que usan el sistema, se les cambia el nombre o el rol, y se suspenden o eliminan. El **rol** decide qué ve y qué puede hacer cada quien. En **Roles y permisos** se ajusta lo que puede hacer cada rol, sin pedir un cambio al sistema.

## ¿Quién lo usa?

- **Administración general**: es el único que entra a **Usuarios** y a **Roles y permisos**.

## Antes de empezar

- Para una cuenta nueva: el nombre completo de la persona, su correo y una contraseña inicial (mínimo 6 caracteres).
- Saber qué rol le toca (ej. Ventas tienda, Corte, Admin fábrica).

## Procesos paso a paso

### Cómo dar de alta a alguien

1. En el menú, entra a **Usuarios** y dale **+ Nuevo usuario**.
2. Llena **Nombre completo**, **Correo**, **Contraseña inicial** y **Confirmar contraseña**.
3. Elige el **Rol**.
4. Dale **Crear usuario**.
5. Dale a la persona su correo y su contraseña inicial.

### Cómo cambiar el nombre o el rol

1. Busca a la persona en la lista.
2. Para el nombre, dale clic al nombre, corrígelo y dale **Guardar**.
3. Para el rol, elige el nuevo en la lista de roles de su renglón. Se guarda solo.

> La persona ve el cambio la próxima vez que abra o recargue la app.

### Cómo ponerle una contraseña nueva a alguien (si la olvidó)

1. Busca a la persona en la lista y dale **Cambiar contraseña**.
2. Escribe la **Contraseña nueva** (mínimo 6 caracteres) y repítela en **Confirmar contraseña**.
3. Dale **Guardar contraseña**. Sale "✓ Contraseña cambiada".
4. Dásela a la persona. Con ella ya puede entrar; la anterior deja de servir.

> En la pantalla de inicio de sesión dice: "¿Olvidaste tu contraseña? Pídele al administrador que te ponga una nueva."

### Cómo quitarle el acceso a alguien

1. Si ya no trabaja aquí, dale **Suspender**. Ya no puede entrar y su renglón dice **Suspendido**.
2. Si regresa, dale **Reactivar**.
3. Solo si la cuenta se creó por error, dale **Eliminar** y luego **¿Seguro? Confirmar**.

> Es mejor suspender que eliminar: así se conserva quién hizo qué en el historial.

### Cómo cambiar lo que puede hacer un rol

1. En el menú, entra a **Roles y permisos**.
2. Elige el **Rol**.
3. Palomea o despalomea cada permiso. Cada uno dice si es **Puede modificar** o **Solo ver**.
4. Se guarda al instante. La persona lo ve al abrir o recargar la app.
5. Abajo, en **Últimos cambios**, ves quién permitió o quitó cada permiso.

> Por ahora aquí se controlan Inventario de tienda, Precios y facturación, Pendientes y Producción, entre otros. Los demás módulos se irán agregando.

### Cómo ver el sistema como lo ve otro rol

1. Abajo del menú, en **Ver como**, elige un rol.
2. Arriba sale "Viendo como …". Así revisas qué ve esa persona.
3. Para regresar, elige otra vez tu rol en **Ver como**.

> Solo cambia lo que ves en pantalla; el sistema sigue usando tu rol real para guardar. Admin fábrica también puede usarlo, pero solo con las estaciones de fábrica.

## Qué significa cada estado o color

| Lo que ves | Qué quiere decir |
|---|---|
| **Suspendido** | La cuenta no puede entrar. |
| **Puede modificar** | El permiso deja cambiar datos. |
| **Solo ver** | El permiso solo deja consultar. |
| "Viendo como …" | Estás viendo el sistema como otro rol. |

## Si eres de…

- **Administración general**: manejas todas las cuentas y permisos. Tu rol siempre tiene todo y no se puede quitar, para que nunca te quedes sin acceso.
- **Otros roles**: no ven estas pantallas. Si necesitas acceso a algo, pídeselo a Administración general.

## Problemas comunes

- **"La contraseña debe tener al menos 6 caracteres"** → Usa una más larga.
- **"Las contraseñas no coinciden"** → Escríbela igual en las dos casillas.
- **Le cambié el rol y sigue viendo lo mismo** → Que cierre y vuelva a abrir la app, o que recargue la página.
- **Alguien olvidó su contraseña** → Dale **Cambiar contraseña** en su renglón y ponle una nueva (ver arriba).

## Se conecta con

- [Catálogos](manual:catalogos): los otros datos base del sistema.
- [Manuales](manual:manuales): cada rol encuentra aquí cómo hacer su trabajo.
$man$),
      (2, $c$catalogos$c$, $t$Catálogos$t$,
$man$## Resumen

**Catálogos** guarda las listas base del sistema: **Clientes** (con sus razones sociales y su catálogo de prendas), **Telas**, **Tipos de orden** (con las etapas que lleva cada uno) y los **productos de Frisa**. Si esto está al día, al crear una orden ya salen el cliente, sus prendas y las telas listos para elegir.

## ¿Quién lo usa?

- **Ventas tienda** y **Administración general**: dan de alta clientes y sus productos.
- **Ventas tienda**, **Admin fábrica** y **Administración general**: dan de alta telas.
- **Admin tienda**, **Admin fábrica** y **Administración general**: manejan los tipos de orden.
- **Ventas tienda**, **Admin tienda**, **Admin fábrica** y **Administración general**: manejan los productos de Frisa.
- **Administración general**: es el único que elimina.
- **Consulta fábrica** y **Consulta tienda**: solo consultan.

## Antes de empezar

- Para un cliente: su nombre y, si lo tienes, teléfono, correo y su categoría (tipo de orden).
- Para un producto de maquila: fotos, la tela y los bordados (dónde va y la foto del logo).

## Procesos paso a paso

### Cómo buscar en un catálogo

1. En el menú, entra a **Catálogos**.
2. Abre el catálogo que necesites (**Clientes**, **Telas**, **Tipos de orden**…).
3. Escribe en el buscador por nombre.

### Cómo dar de alta un cliente

1. En **Clientes** dale **+ Cliente nuevo**.
2. Escribe el **Nombre del cliente** y, si quieres, **Teléfono** y **Correo**.
3. Marca la **Categoría del cliente** (puede ser más de una): es el tipo de orden en el que aparecerá.
4. Dale **Guardar cliente**.
5. Para cambiar su categoría después, dale **Editar categoría**.

> En **Nueva orden**, la lista de clientes solo muestra los de la categoría del tipo de orden elegido.

### Cómo agregar las razones sociales de un cliente

1. En el cliente, dale **Razones sociales (facturación)**.
2. Agrega la razón social con su RFC, régimen, código postal y uso de CFDI.

### Cómo armar el catálogo de prendas de un cliente

1. En el cliente, dale **Ver catálogo de prendas**.
2. Dale **+ Producto nuevo**.
3. Llena sus datos, elige la **Tela** y sube **Fotos del producto** con **+ Foto o PDF**.
4. En **Bordados**, dale **+ Agregar bordado**: escribe dónde va (ej. "Pecho izquierdo"), qué es (ej. "Logo del colegio") y sube la foto del logo.
5. Si es cliente de maquila, marca los **Procesos que se le hacen**: sus órdenes nacen con esas etapas.
6. Marca **Datos validados** cuando todo esté revisado.
7. Dale **Guardar producto**.

> Un producto con **⚠️ Datos por validar** necesita revisión: dale **Completar datos**.

### Cómo dar de alta una tela

1. En **Telas** dale **+ Tela nueva**.
2. Escribe el **Nombre de la tela** y dale **Guardar tela**.
3. Dale **Editar unidad** y elige **Metro** o **Kilo**. Sin unidad, la tela no se puede usar en **Inventario de tela**.
4. Con **Ver historial** ves sus entradas, consumos y ajustes.

### Cómo manejar los tipos de orden

1. Abre **Tipos de orden**.
2. Para uno nuevo, dale **+ Agregar tipo de orden**, escribe el **Nombre del tipo**, elige sus **Etapas** y dale **Crear tipo**.
3. Para cambiar las etapas de uno que existe, dale **Editar etapas** y **Guardar etapas**.
4. Usa **Desactivar** para que ya no salga en **Nueva orden**.

> Los cambios de etapas aplican a las órdenes nuevas; las que ya existen no cambian. Un tipo sin etapas no le aparece a fábrica.

### Cómo dar de alta un producto de Frisa

1. Abre el catálogo de productos de Frisa y agrega uno.
2. Llena **Código** (ej. FR-CAM-BAS), **Nombre**, **Origen**, **Tallas**, **Color**, **Tela**, **Proveedor** y **Descripción**.
3. En **Procesos, en orden**, agrega cada proceso con **+ Agregar proceso…**, ordénalos con ↑ y ↓, y pon las **Impresiones** donde aplique.
4. Guarda.

### Cómo eliminar (Administración general)

1. Dale **Eliminar** y luego **¿Seguro? Confirmar**.

> Eliminar es definitivo. El sistema te avisa si el registro se usa en órdenes.

## Qué significa cada estado o color

| Lo que ves | Qué quiere decir |
|---|---|
| **⚠️ Datos por validar** | El producto se dio de alta rápido y falta revisarlo. |
| **⚠️ 3 por validar** junto al cliente | Ese cliente tiene productos sin revisar. |
| **Activo** / **Desactivado** | Si el tipo de orden sale o no en **Nueva orden**. |
| "Sin etapas — sus órdenes no le aparecerían a fábrica" | Hay que asignarle etapas al tipo. |

## Si eres de…

- **Ventas tienda**: das de alta clientes, sus productos y telas.
- **Admin fábrica**: das de alta telas y manejas tipos de orden y productos de Frisa.
- **Administración general**: todo, y eres el único que elimina.
- **Consulta**: solo ves.

## Problemas comunes

- **El cliente no sale en Nueva orden** → Revisa su **Categoría del cliente**: tiene que coincidir con el tipo de orden.
- **La tela no sale en Inventario de tela** → Le falta la unidad: dale **Editar unidad**.
- **"Elige al menos una etapa para el tipo de orden"** → Todo tipo necesita etapas.
- **Cambié las etapas y una orden vieja no cambió** → Es lo normal: solo aplica a órdenes nuevas.

## Se conecta con

- [Crear una orden](manual:nueva-orden): usa clientes, productos y tipos de orden.
- [Inventario de tela y consumos por prenda](manual:inventario-tela).
- [Usuarios y permisos](manual:usuarios).
$man$),
      (3, $c$cotizador$c$, $t$Cotizador de destajo$t$,
$man$## Resumen

El **Cotizador** calcula cuánto cuesta el destajo de una prenda con base en sus operaciones: el costo por pieza, el costo del lote y cuántos días de producción lleva. Usa los tiempos y el precio por segundo de **Admin producción**.

> Solo es costo de destajo: **no incluye** sueldo base, indirectos ni margen.

## ¿Quién lo usa?

- **Admin fábrica** y **Administración general**.

## Antes de empezar

- Saber qué prenda es y qué operaciones lleva, o tener la hoja de operaciones impresa (foto o PDF).
- Cuántas piezas son y cuántas operadoras trabajarían.

## Procesos paso a paso

### Cómo cotizar por prenda

1. En el menú, entra a **Cotizador**, pestaña **Cotizar**, y elige **Por prenda**.
2. En **1. Prenda**, elige la prenda.
3. Marca las operaciones que lleva (o **Seleccionar todas**; **Limpiar** para quitar).
4. En **Lote** pon las **Piezas** y las **Operadoras**.
5. En **Resultado** ves **Segundos por pieza**, **Costo unitario**, **Costo total del lote**, **Minutos por pieza**, **Tiempo total (min)**, **Días de producción** y **Días (redondeado hacia arriba)**.
6. En **Guardar cotización**, ponle un **Nombre** (ej. "Playera Colegio Americano") y, si quieres, una **Nota**. Dale **Guardar cotización**.

### Cómo cotizar desde una hoja de operaciones

1. En **Cotizar**, elige **Subir hoja de operaciones**.
2. Dale **Subir hoja (foto o PDF)**. La página lee los folios y los busca en el catálogo.
3. En **Revisa las operaciones**, compara **Seg. hoja** con **Seg. catálogo**. Corrige el folio donde haga falta, **Quitar** los que sobran o agrega con **+ Agregar folio**.
4. Sigue con **Lote**, **Resultado** y **Guardar cotización** igual que por prenda.

### Cómo ver una cotización guardada

1. Entra a la pestaña **Guardadas** y busca por nombre, prenda o nota.
2. Ábrela para ver sus operaciones, tiempos y precios.
3. Dale **Imprimir hoja de operaciones**, **Volver a cotizar** (para cambiarla) o **Borrar**.

### Cómo empezar otra cotización

1. Dale **Empezar una nueva**.

## Qué significa cada estado o color

| Lo que ves | Qué quiere decir |
|---|---|
| **⚠ sin tiempo** / "tiempo 0 / sin precio" | Esa operación no tiene tiempo en el catálogo: cuenta como 0. |
| "… operaciones ya no están en el catálogo" | Al volver a cotizar, esas operaciones se desactivaron y no se cuentan. |
| Datos resaltados | **Costo total del lote** y **Días de producción**: los más importantes. |

## Si eres de…

- **Admin fábrica / Administración general**: cotizas, guardas e imprimes hojas.

## Problemas comunes

- **El costo sale más bajo de lo esperado** → Revisa si hay operaciones **⚠ sin tiempo**: ponles su tiempo en **Admin producción**.
- **La hoja no se leyó bien** → Corrige los folios a mano en la tabla o sube una foto más clara.
- **"Ponle un nombre para encontrarla después"** → Escribe el nombre antes de guardar.

## Se conecta con

- [Administración de producción](manual:produccion-admin): de ahí salen los tiempos y el precio por segundo.
- [Captura de producción](manual:produccion-captura): usa los mismos folios.
$man$),
      (4, $c$manuales$c$, $t$Cómo usar los manuales$t$,
$man$## Resumen

**Manuales** explica cómo se hace cada proceso del sistema, paso a paso. Están ordenados por sección (Órdenes, Tienda, Fábrica, Frisa, CRM, Administración…). Todos pueden leerlos; solo Administración general los escribe y los cambia.

## ¿Quién lo usa?

- **Todos**: leen los manuales.
- **Administración general**: crea, edita, ordena y elimina secciones y manuales.

## Antes de empezar

- Nada en especial.

## Procesos paso a paso

### Cómo encontrar un manual

1. En el menú, entra a **Manuales**.
2. Escribe en **Buscar en todos los manuales…** lo que quieres hacer (ej. "abono", "traspaso"). Busca en títulos y en el texto.
3. O dale clic a una sección y luego al manual.

### Cómo leer un manual

1. Cada manual empieza con un **Resumen** y quién lo usa.
2. En **Procesos paso a paso** está cada tarea con sus pasos numerados.
3. Los nombres en **negritas** son los botones y campos tal como salen en la pantalla.
4. Los enlaces de **Se conecta con** te llevan a otros manuales relacionados.

### Cómo abrir el manual desde una pantalla

1. En casi todas las pantallas, junto al título, hay un botón de ayuda **¿Cómo se usa?**.
2. Ábrelo para ver los pasos rápidos.
3. Dale **Ver manual completo →** para abrir el manual de esa pantalla.

### Cómo imprimir un manual

1. Abre el manual y dale **Imprimir**.
2. Elige tu impresora o "Guardar como PDF".

### Cómo crear una sección (Administración general)

1. En **Manuales**, dale **+ Nueva sección**.
2. Pon el **Icono** (ej. 📦), el **Nombre** y, si quieres, la **Descripción (opcional)**.
3. Dale **Guardar**.
4. Ordena las secciones con ↑ y ↓. Usa **Editar** o **Eliminar** en cada una.

### Cómo escribir o corregir un manual (Administración general)

1. Entra a la sección y dale **+ Nuevo manual**, o abre uno y dale **Editar**.
2. Escribe el **Título** y elige la **Sección**.
3. En **Escribir**, redacta el texto. Usa `##` para un título de parte, `###` para un proceso, `1.` para pasos y `**texto**` para negritas.
4. Revisa cómo queda en **Vista previa**.
5. Dale **Guardar**.
6. Para quitar un manual, ábrelo y dale **Eliminar**.

> Sigue la misma estructura de los demás manuales: Resumen, ¿Quién lo usa?, Antes de empezar, Procesos paso a paso, Qué significa cada estado o color, Si eres de…, Problemas comunes y Se conecta con.

## Qué significa cada estado o color

- **Negritas**: un botón, campo o pestaña de la pantalla.
- Recuadro con texto (nota): un aviso importante o un tip.

## Si eres de…

- **Cualquier rol**: lees todo y lo imprimes.
- **Administración general**: además escribes y corriges.

## Problemas comunes

- **"No se encontró nada"** → Prueba con otra palabra (ej. "entregar" en vez de "entrega").
- **El manual dice algo distinto a lo que veo** → Puede que cambió la pantalla. Avísale a Administración general para corregirlo.
- **No me sale + Nuevo manual** → Solo Administración general escribe manuales.

## Se conecta con

- [Usuarios y permisos](manual:usuarios): el rol decide qué pantallas ves.
$man$),
      (5, $c$procesos$c$, $t$Manual Procesos$t$,
$man$## Resumen

**Manual Procesos** dice cómo se hace cada proceso del trabajo diario, para que todos lo hagan igual: cuándo aplica, en dónde se hace (Microsip, la página o el papelito de Salper), los pasos en orden, lo que **nunca** se debe hacer y qué hacer si algo sale distinto. Es distinto de **Manuales**: Manuales explica cómo se usa cada pantalla de la página; Manual Procesos explica cómo se hace el trabajo, aunque se haga en Microsip o en papel.

## ¿Quién lo usa?

- **Todos**: lo leen y lo imprimen. Nadie lo edita desde la página.

## Antes de empezar

- Nada en especial. Está en el menú como **📖 Manual Procesos** (en celular, en **Más**).

## Procesos paso a paso

### Cómo encontrar un proceso

1. En el menú, entra a **📖 Manual Procesos**.
2. Escoge la pestaña: **Tienda**, **Fábrica** o **Frisa**.
3. O escribe en **Buscar por nombre…** (ej. "crédito", "pendiente"). Busca en todas las secciones.
4. Dale clic a la tarjeta del proceso.

### Cómo leer un proceso

1. En las etapas de fábrica (Corte, Sublimado, Bordado, Costura, Terminado), hasta arriba salen dos cajas: **▶ Se da Inicio cuando…** y **■ Se da Terminado cuando…**, con el **Botón** que hay que apretar en la página (ej. **Iniciar** y **Cortado**). Es lo más importante de cada etapa.
2. Luego dice **Cuándo aplica** y **Dónde se hace**. Cada sistema tiene su color: **Microsip** azul, **Página** verde, **Papelito Salper** amarillo, **Calendario** morado.
3. En **Pasos** está todo en orden. Hazlos en ese orden.
4. Si la etapa captura un reporte, sale una lista para palomear (ej. **Al dar Cortado, captura:**) con lo que pide la página.
5. La caja roja **⛔ Nunca** son las reglas que no se rompen.
6. En **Si pasa esto → haz esto** está qué hacer cuando algo sale distinto.
7. Abajo, **Manuales relacionados** te lleva a otros procesos, aunque sean de otra sección (ej. de Fábrica a Tienda).
8. Si sale **Ver también: … (manual físico, no está en la página)**, ese manual está en papel (ej. Recepción de mercancía en Microsip).

### Cómo ir a la pantalla del proceso

1. Si el proceso se hace en la página, arriba sale **Ir al módulo →**.
2. Dale clic y te lleva a esa pantalla (ej. Inventario, Pendientes, Nueva orden).
3. Si el proceso se hace en Microsip o en papel, no sale el botón.

### Cómo imprimir un proceso para pegarlo en tienda

1. Abre el proceso y dale **🖨 Imprimir**.
2. Elige tu impresora o "Guardar como PDF".
3. Sale una hoja limpia, sin menú ni botones.

## Qué significa cada estado o color

- **Microsip** (azul): se hace en Microsip.
- **Página** (verde): se hace en la página de Salper.
- **Papelito Salper** (amarillo): se anota en el papelito de Salper.
- **Calendario** (morado): se ve en el Calendario de producción.
- Caja **verde ▶**: cuándo se da Inicio a la etapa y con qué botón.
- Caja **azul ■**: cuándo se da Terminado a la etapa y con qué botón.
- Lista con **☐**: lo que se captura al terminar.
- Nota **gris** "Ver también": un manual en papel, fuera de la página.
- Caja **roja**: lo que nunca se debe hacer.
- Tarjeta **amarilla**: "Si pasa esto → haz esto".
- **Próximamente**: esa sección todavía no tiene procesos.

## Si eres de…

- **Tienda (ventas, mostrador)**: revisa la pestaña **Tienda**: ventas, remisiones, pendientes, salidas de almacén, entregas y pedidos nuevos.
- **Fábrica**: revisa la pestaña **Fábrica**: el flujo de una orden, cada etapa (cuándo dar Inicio y Terminado) y la entrega.
- **Frisa**: sus procesos van a salir en su pestaña cuando estén listos.
- **Administración general**: si un proceso cambia, pide que se actualice (se cambia en el código de la página, no desde la pantalla).

## Problemas comunes

- **"No hay ningún manual con ese nombre"** → Busca con otra palabra, o quita lo que escribiste y revisa la pestaña.
- **La pestaña dice "Próximamente"** → Todavía no hay procesos en esa sección.
- **El proceso dice algo distinto a como se hace** → Avísale a Administración general para corregirlo.
- **No sale "Ir al módulo"** → Ese proceso se hace en Microsip o en papel, no en la página.

## Se conecta con

- [Cómo usar los manuales](manual:manuales): manuales de cada pantalla de la página.
- [Inventario](manual:inventario): donde se descuentan las ventas por fuera.
- [Pendientes](manual:pendientes): donde se sube un pendiente nuevo.
- [Nueva orden](manual:nueva-orden): donde se toma un pedido nuevo.
$man$),
      (6, $c$kpis$c$, $t$KPIs (indicadores)$t$,
$man$## Resumen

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
$man$)
    ) as x(orden, clave, titulo, contenido)
   where not exists (select 1 from public.manuales m
                      where m.clave = x.clave and m.eliminado_en is null);
end $$;

-- Verificación: debe regresar 6 filas.
-- select clave, titulo, length(contenido) from public.manuales
--  where clave in ('usuarios', 'catalogos', 'cotizador', 'manuales', 'procesos', 'kpis') and eliminado_en is null order by orden;
