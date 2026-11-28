-- =====================================================================
-- Datos 2026-11-28 — Manuales "Seguimiento de una orden" y "Entrega masiva":
-- entrega con cobro (V226) y crédito / abonos (V227).
-- Fuente: supabase/manuales/ordenes/2_detalle-orden.md y 5_entrega-masiva.md.
-- Reemplaza el texto completo SOLO si nadie lo cambió en la app (md5 igual al
-- del 22-nov); si lo cambiaron, no hace nada y la comprobación sale false.
-- =====================================================================
update public.manuales set contenido = $m$## Resumen

El **detalle de la orden** es su ficha completa: datos del cliente, prendas, etapas de producción, documentos, precios, pagos y su historial. Aquí cada área hace lo que le toca: tienda corrige datos y cobra, fábrica confirma y avanza etapas, y al final se confirma la entrega.

## ¿Quién lo usa?

Todos los que trabajan con órdenes, pero cada quien ve y cambia solo lo de su área:

- **Ventas tienda**, **Admin tienda** y **Administración general**: editan datos y prendas, precios, factura y pagos.
- **Contabilidad**: ve precios y pagos, y captura razones sociales.
- **Admin fábrica** y roles de etapa (**Corte**, **Bordado**, **Sublimado**, **Costura**, **Terminado**): confirman la orden y avanzan etapas.
- **Admin tienda**, **Admin fábrica** y **Administración general**: confirman la entrega al cliente.
- **Consulta** y **Solo consulta**: solo ven.

## Antes de empezar

- Abre la orden desde el **Dashboard** (dale clic a su tarjeta) o búscala por su número o folio.

## Procesos paso a paso

### Cómo leer la orden

1. Arriba ves **Orden #** con su número, el cliente y, si tiene, sus folios externos, equipo o número de corte.
2. A la derecha sale el tipo de orden y, si aplica, **Cancelada** o **Eliminada**.
3. Abajo está la barra de estados: el punto marcado es donde va la orden.
4. Más abajo están las tarjetas: **Detalles**, **Notas internas**, **Fotos de especificación**, **Etapas de producción**, **Documentos**, **Precios y facturación**, **Pagos**, **Prendas** e **Historial de estados**. Solo ves las que te tocan.

### Cómo corregir los datos o las prendas

Solo **Ventas tienda**, **Admin tienda** y **Administración general**.

1. En **Detalles** dale **Editar**.
2. Corrige lo que necesites: **Cliente**, **Teléfono del cliente**, **Correo del cliente**, **Fecha de entrega solicitada**, **Equipo**, **Número de corte**, **Folios externos (control anterior)** o **Descripción / especificaciones**.
3. Dale **Guardar cambios**.
4. Para las prendas, en **Prendas** dale **Editar**, corrige y dale **Guardar cambios de prendas**.

> Si la orden ya estaba confirmada, fábrica tiene que aceptar los cambios (ver el siguiente proceso).

### Cómo aceptar cambios hechos después de confirmar (fábrica)

1. Si tienda cambió algo después de que fábrica confirmó, arriba sale un aviso: "Fábrica todavía no acepta estos cambios".
2. Revisa qué cambió. Abajo del aviso está el historial con quién cambió qué y cuándo.
3. Si todo está bien, dale **✓ Aceptar cambios**. El aviso se quita.

### Cómo confirmar la orden (fábrica)

1. Una orden nueva llega en **Por Confirmar**.
2. Revisa prendas, tallas, fotos y fecha.
3. En **Estado de la orden** dale **Confirmar pedido**.
4. Si te toca, pon el **Tiempo estimado de producción** en días y dale **Guardar**. Con eso se calcula la ventana de producción del calendario.

### Cómo avanzar las etapas de producción (fábrica)

1. En **Etapas de producción** ves cada etapa con su estado.
2. Dale **Iniciar** cuando empiece una etapa y **Marcar completado** cuando termine.
3. Cada etapa avanza por su cuenta: pueden ir varias en proceso al mismo tiempo.
4. Si te equivocaste, usa **Regresar a "en proceso"** o **Regresar a "pendiente"**.
5. Para corregir la hora de inicio o fin, dale **Corregir horas**, pon el **Motivo de la corrección** y dale **Guardar corrección**.
6. Para agregar o quitar etapas, dale **Editar etapas**. Usa **+ Agregar etapa…** y dale **Guardar etapas**.

> Normalmente cada estación avanza su etapa desde **Órdenes de tu estación**. Ver ese manual.

### Cómo subir documentos

1. En **Documentos** está cada tipo: **Cotización**, **Orden de compra**, **Factura** y **Constancia de situación fiscal (del cliente)**.
2. Dale **Subir PDF o foto (o arrastra aquí)**.
3. Para cambiarlo usa **Reemplazar**, o **Quitar** para borrarlo. Con **+ Agregar otro** subes más de uno.

### Cómo capturar precios y facturación

1. En **Precios y facturación** revisa el precio de cada prenda.
2. Contesta **¿Requiere factura?**. Si sí, elige la **Razón social para la factura** o dale **+ Nueva** para dar de alta una (razón social, RFC, régimen, código postal y uso de CFDI).
3. Dale **Guardar precios y facturación**.
4. Revisa el **Subtotal**, el **IVA 16%**, el **Total** y el **Saldo pendiente**.
5. Si todo está completo, sale "✓ Precios y facturación completos: la orden puede entregarse".

### Cómo registrar un anticipo o pago

1. En **Pagos** dale **+ Registrar anticipo**.
2. Pon el **Monto**, el **Método de pago** y **Quién lo recibió**. **Notas** es opcional.
3. Dale **Guardar anticipo**.
4. Arriba ves el **Total de la orden**, el **Anticipo recibido** y el **Restante**.

> Si la orden está en un pedido, los anticipos y abonos se registran en el pedido, no aquí.

### Cómo meter la orden en un pedido o sacarla

1. En la tarjeta **Pedido**, si la orden está suelta dale **Agregar a un pedido** y elige el pedido, o **Nuevo pedido con esta orden**.
2. Para sacarla, dale **Quitar del pedido**. Queda como orden suelta.

### Cómo dejar una nota interna

1. En **Notas internas** dale **+ Agregar nota**.
2. Escribe el aviso (ej. "Cliente pidió que se apure") y dale **Guardar nota**.
3. Cuando ya se atendió, dale **✓ Resolver**. Si hace falta, **Reabrir**.

> El cliente nunca ve estas notas: no salen en ningún PDF.

### Cómo sacar los PDF y la remisión

1. **Descargar PDF**: la hoja interna con todo, para fábrica.
2. **PDF para cliente**: la versión para mandarle al cliente.
3. **Descargar remisión**: solo aparece cuando la orden ya está **Entregada**.
4. Primero se abre la vista previa; desde ahí lo descargas.

### Cómo confirmar la entrega al cliente (y cobrar)

1. Cuando la orden está **Lista para entregar**, arriba sale un recuadro verde: "✓ Lista para entregar".
2. Cuando el cliente la reciba, dale **Confirmar entrega al cliente**. Se abre la cuenta de la orden.
3. Revisa la tabla: **Prenda / talla**, **Cant. surtida**, **Precio unitario** e **Importe**. Se cobra lo que Terminado surtió; si una talla no tiene surtida, sale un aviso amarillo y se cobra lo pedido.
4. Abajo ves el **Total**, los anticipos y abonos que ya dio (con fecha y método) y el **Resto por cobrar**. Si pide factura, sale la razón social como recordatorio.
5. Elige cómo se entrega:
   - **Liquidar ahora**: el cliente paga todo el resto. Escoge el método (efectivo, transferencia, tarjeta de débito o crédito, cheque, depósito u otro), el monto y, si quieres, la referencia (folio de transferencia, últimos 4 de la tarjeta, número de cheque). Si paga con dos métodos, dale **+ Agregar otro método**. Los pagos deben sumar **exacto** el resto; si falta, te pregunta si lo registras como abono y dejas el resto a crédito.
   - **Entregar a crédito**: paga después. Puedes poner fecha límite (atajos 15, 30 y 60 días), una nota y, si deja algo, palomea **Registrar un abono ahora**.
6. Dale **Cobrar y entregar** o **Entregar a crédito**. La orden pasa a **Entregada** y se va a **Órdenes pasadas**.

> Si el anticipo ya cubrió todo, sale **Pagado ✓** y solo das **Confirmar entrega**.
>
> Las órdenes de **Venta de mostrador**, del cliente **Salper** (stock) y de **ATR** no llevan cobro: solo te pregunta "¿Marcar como entregada?".
>
> Si la orden está en un **pedido**, la cuenta es la del pedido completo (dice cuántas órdenes incluye) y el pago se guarda en el pedido.
>
> Para entregar, los precios y los datos de factura tienen que estar completos. Si ya se entregó aunque falten, escribe el motivo y dale **Entregar a crédito de todos modos**: queda registrado con tu nombre y la orden muestra **Entregada de todos modos**. Como el total no está completo, solo se puede a crédito.

### Cómo registrar un abono a una orden entregada a crédito

1. Abre la orden. En **Cobro de la entrega** ves si quedó **Liquidada ✓**, **Entregada sin cobro** o **Crédito · $X pendiente** (en rojo si ya pasó la fecha límite), y todos sus pagos.
2. Dale **Registrar abono**, captura el método, el monto y la referencia (puedes agregar otro método) y dale **Guardar abono**.
3. Cuando el saldo llega a $0.00, la orden pasa sola a **Liquidada ✓**.

> En la lista de órdenes, las entregadas a crédito con saldo muestran la etiqueta **Crédito · $X pendiente**.

### Cómo cancelar, reactivar o eliminar una orden

Está hasta abajo, en **Zona de administrador**.

1. **Cancelar orden** (Admin tienda y Administración general): la orden queda marcada como **Cancelada**. Se puede deshacer con **Reactivar orden**.
2. **Eliminar orden** (solo Administración general): dale **Eliminar orden** y luego **¿Seguro? Confirmar eliminación**. La orden deja de aparecer en Dashboard, Resumen y Calendario, y ya nadie la puede editar. Los documentos que tenga se conservan.

> Una orden eliminada todavía se encuentra en **Control rápido de órdenes**.

## Qué significa cada estado o color

Los estados de la barra, en orden:

| Estado | Qué quiere decir |
|---|---|
| **Por Confirmar** (rojo) | Fábrica todavía no la acepta. |
| **Confirmada** | Fábrica la aceptó; aún no empieza. |
| **En impresión** / **Impresa** | Impresión (sublimación o por prenda). |
| **En corte** / **Cortado** | Corte. |
| **En sublimado** / **Sublimado** | Sublimación. |
| **En costura** / **Costura terminada** | Costura. |
| **En bordado** / **Bordado** | Bordado. |
| **En terminado** | Terminado y empaque. |
| **Lista para entregar** | Todas las etapas listas; falta que el cliente la reciba. |
| **Entregada** (verde) | Ya se entregó. |

Otros avisos:

- **Cancelada** / **Eliminada** (rojo): la orden ya no sigue.
- **✎ Se modificó después de confirmarse**: hay cambios que fábrica debe aceptar.
- **Entregada de todos modos**: se entregó faltando precios o factura; muestra el motivo.

## Si eres de…

- **Tienda (ventas, admin tienda)**: editas datos, prendas, precios, factura y pagos. No avanzas etapas.
- **Fábrica (admin fábrica y estaciones)**: confirmas, aceptas cambios y avanzas etapas. No cambias cliente, fechas ni precios.
- **Tienda (mostrador)**: ves la orden y sus fotos, pero no precios ni pagos.
- **Solo consulta**: ves todo lo de tu área, sin cambiar nada.

## Problemas comunes

- **No me sale el botón Confirmar entrega al cliente** → La orden todavía no está **Lista para entregar**, o tu rol no entrega. Pídeselo a Admin tienda, Admin fábrica o Administración general.
- **Me dice que faltan precios o datos fiscales al entregar** → Completa **Precios y facturación**. Si ya se entregó de todos modos, escribe el motivo y entrégala a crédito de todos modos.
- **No me deja Cobrar y entregar** → Los pagos deben sumar exacto el **Resto por cobrar**. Si el cliente dejó menos, regístralo como abono y entrégala a crédito.
- **No veo Registrar abono** → Solo sale en órdenes entregadas a crédito, para Ventas, Contabilidad, Admin tienda y Administración general.
- **No me deja editar** → Solo Ventas tienda, Admin tienda y Administración general editan datos y prendas. Una orden **Eliminada** ya no admite cambios de nadie.
- **No veo la tarjeta de Pagos** → Los pagos solo los ven los roles de finanzas. En las órdenes de Frisa no hay pagos.
- **Marqué una etapa por error** → Usa **Regresar a "en proceso"** o **Regresar a "pendiente"** en **Etapas de producción**.

## Se conecta con

- [Crear una orden](manual:nueva-orden): cómo nace la orden.
- [Órdenes de tu estación](manual:estacion): donde cada estación inicia y termina su parte.
- [Pedidos](manual:pedidos): cuando la orden va junto con otras.
- [Buscar y consultar órdenes](manual:dashboard): para encontrar la orden.
- [Entrega masiva](manual:entrega-masiva): para entregar varias juntas.
$m$, actualizado_en = now()
 where clave = 'detalle-orden' and eliminado_en is null and md5(contenido) = 'fb71a0c8e3ef22465d9dcf42ea034a9c';

update public.manuales set contenido = $m$## Resumen

**Entrega masiva** sirve para marcar varias órdenes como entregadas al mismo tiempo, en vez de abrirlas una por una. Cada orden se revisa igual que en su detalle: si le faltan precios o datos de factura, no se entrega y te dice por qué. Aquí solo se entregan directo las que **no llevan cobro** (mostrador, Salper, ATR) o que **ya están pagadas**; las que tienen saldo se cobran una por una.

## ¿Quién lo usa?

- **Admin tienda**, **Admin fábrica** y **Administración general**: son los que pueden confirmar entregas.
- Los demás roles no ven esta pantalla en el menú.

## Antes de empezar

- Que las órdenes ya se hayan entregado de verdad al cliente.
- Que tengan capturados sus precios y, si piden factura, sus datos fiscales.

## Procesos paso a paso

### Cómo entregar varias órdenes juntas

1. En el menú, entra a **Entrega masiva**.
2. Arriba elige **Listas para entregar** (lo normal) o **Todas sin entregar** si también quieres ver las que siguen en producción.
3. Si buscas unas en particular, escribe en **Buscar folio, cliente o equipo…**.
4. Palomea las órdenes que ya se entregaron. Para marcarlas todas, usa **Seleccionar todas**.
5. Dale **Marcar 5 como entregadas** (el número cambia según cuántas elijas).
6. Confirma en el mensaje. Mientras trabaja, el botón dice "Entregando 2 de 5…".
7. Al terminar sale un resumen: cuáles se entregaron, cuáles tienen saldo y cuáles no se pudieron.

> Las órdenes entregadas pasan a **Órdenes pasadas**.

### Cómo cobrar las que tienen saldo

1. En el resumen salen en **"N tienen saldo: cóbralas al entregar, una por una"**, con el resto de cada una.
2. Dale **Cobrar al entregar** en una orden: se abre la misma cuenta que en su detalle.
3. Elige **Liquidar ahora** o **Entregar a crédito** y confirma. Ver [Seguimiento de una orden](manual:detalle-orden).

### Qué hacer con las que no se pudieron entregar

1. En el resumen salen las órdenes que no se entregaron por falta de precio o de datos de factura, con lo que les falta.
2. Dale clic al folio para abrir esa orden y completar **Precios y facturación**.
3. Regresa a **Entrega masiva** y vuelve a intentarlo.

### Cómo entregar de todos modos (con motivo)

Solo si ya se entregaron aunque falten datos.

1. En el resumen, abajo de las que no se pudieron, escribe el motivo (mínimo 5 letras). Ej. "Órdenes entregadas en septiembre; los precios se capturan después."
2. Dale **Entregar de todos modos** y confirma.
3. El motivo queda registrado en cada orden con tu nombre, y la orden muestra **Entregada de todos modos**. Las que llevan cobro quedan **a crédito**, porque su total no está completo.

### Cómo cerrar el resumen

1. Dale **Cerrar resumen** cuando ya lo revisaste.

## Qué significa cada estado o color

- La etiqueta de color de cada orden es su estado actual (ej. **Lista para entregar**). Ver el manual [Seguimiento de una orden](manual:detalle-orden).
- Renglón marcado: esa orden está seleccionada.
- **✓ 5 órdenes entregadas**: las que sí quedaron.
- **Tienen saldo**: hay que cobrarlas con **Cobrar al entregar**.
- Texto en rojo: las que no se entregaron y por qué.

## Si eres de…

- **Admin tienda / Admin fábrica / Administración general**: puedes entregar y entregar de todos modos.
- **Otros roles**: no tienen esta pantalla. Pídele la entrega a alguno de los de arriba.

## Problemas comunes

- **No me sale la orden en la lista** → Si estás en **Listas para entregar**, solo salen las que ya terminaron producción: cambia a **Todas sin entregar**. Las canceladas, eliminadas y las de Frisa nunca salen aquí.
- **"No hay órdenes listas para entregar"** → Ninguna orden ha terminado sus etapas. Prueba con **Todas sin entregar**.
- **El botón Entregar de todos modos no se activa** → Escribe un motivo de al menos 5 letras.
- **Alguna salió en "No se pudieron entregar" con otro error** → Ábrela y entrégala desde su detalle; si sigue fallando, avísale a Administración general.

## Se conecta con

- [Seguimiento de una orden](manual:detalle-orden): para entregar una sola orden o completar sus precios.
- [Buscar y consultar órdenes](manual:dashboard): las entregadas se encuentran en **Órdenes pasadas**.
$m$, actualizado_en = now()
 where clave = 'entrega-masiva' and eliminado_en is null and md5(contenido) = '79bea69a821f05a07477a17cea6d1abd';

-- Comprobación (debe dar: true · true)
select
  (select bool_and(md5(contenido) = '6f50d1a9d93c241be0496a4aeb3735f8') from public.manuales where clave = 'detalle-orden' and eliminado_en is null) as detalle_orden,
  (select bool_and(md5(contenido) = 'ddbdd5a8269c3bb9e2d50b72a1fb791c') from public.manuales where clave = 'entrega-masiva' and eliminado_en is null) as entrega_masiva;
