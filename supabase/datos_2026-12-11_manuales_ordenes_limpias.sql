-- =====================================================================
-- Datos 2026-12-11 — Manuales «Crear una orden» y «Detalle de orden»: pantallas
-- más limpias (recuadro compacto, Datos de la orden, Detalles de la prenda,
-- Más datos, botón PDF y secciones plegables del detalle).
-- Fuente: supabase/manuales/ordenes/1_nueva-orden.md y 2_detalle-orden.md.
-- Cambia SOLO los párrafos afectados (replace), y solo si todos siguen como
-- estaban; si alguien los cambió en la app, no hace nada y la comprobación sale false.
-- =====================================================================
update public.manuales set contenido = replace(replace(replace(replace(contenido, $a$2. Si toda la orden es de mostrador, prende **Venta de mostrador** (ver "Cómo hacer una orden de venta de mostrador").
3. Elige el **Tipo de orden**.$a$, $b$2. Si toda la orden es de mostrador, prende **Venta de mostrador** en el recuadro de arriba (ver "Cómo hacer una orden de venta de mostrador").
3. En **Datos de la orden** elige el **Tipo de orden**.$b$), $a$6. Captura las **Prendas** (ver "Cómo capturar las prendas y sus tallas").
7. Abre **Notas y fotos (opcional)** si quieres agregar **Notas de la orden** o **Fotos de referencia**.$a$, $b$6. Captura las **Prendas** (ver "Cómo capturar las prendas y sus tallas"). A la vista están prenda, color, tela, bordado/impresión y tallas; **manga, vivos, cuello, puños, logotipos y números** van en **Detalles de la prenda** (tócalo para abrirlo; si ya tiene algo capturado, se abre solo).
7. Abre **Más datos (opcional)** si quieres agregar **Folios del control anterior**, **Notas de la orden** o **Fotos de referencia**.$b$), $a$1. Hasta arriba prende **Venta de mostrador**.$a$, $b$1. En el recuadro de hasta arriba prende **Venta de mostrador**.$b$), $a$1. En **Pedido** elige:
   - **Orden suelta**: la orden va sola (lo normal).
   - **Nuevo pedido**: se crea un pedido con esta orden. Abajo sale **Pedido nuevo**, donde pones el anticipo del pedido y si **¿Requiere factura?**.
   - **Agregar a pedido existente**: elige el pedido de la lista (sale su folio, cliente y saldo).$a$, $b$1. En **Pedido** (recuadro de hasta arriba) elige:
   - **Suelta**: la orden va sola (lo normal).
   - **Nuevo**: se crea un pedido con esta orden. Abajo sale **Pedido nuevo**, donde pones el anticipo del pedido y si **¿Requiere factura?**.
   - **Existente**: elige el pedido de la lista (sale su folio, cliente y saldo).$b$), actualizado_en = now()
 where clave = 'nueva-orden' and eliminado_en is null
   and strpos(contenido, $a$2. Si toda la orden es de mostrador, prende **Venta de mostrador** (ver "Cómo hacer una orden de venta de mostrador").
3. Elige el **Tipo de orden**.$a$) > 0 and strpos(contenido, $a$6. Captura las **Prendas** (ver "Cómo capturar las prendas y sus tallas").
7. Abre **Notas y fotos (opcional)** si quieres agregar **Notas de la orden** o **Fotos de referencia**.$a$) > 0 and strpos(contenido, $a$1. Hasta arriba prende **Venta de mostrador**.$a$) > 0 and strpos(contenido, $a$1. En **Pedido** elige:
   - **Orden suelta**: la orden va sola (lo normal).
   - **Nuevo pedido**: se crea un pedido con esta orden. Abajo sale **Pedido nuevo**, donde pones el anticipo del pedido y si **¿Requiere factura?**.
   - **Agregar a pedido existente**: elige el pedido de la lista (sale su folio, cliente y saldo).$a$) > 0;

update public.manuales set contenido = replace(replace(replace(replace(replace(replace(replace(replace(contenido, $a$1. Arriba ves **Orden #** con su número, el cliente y, si tiene, sus folios externos, equipo o número de corte.
2. A la derecha sale el tipo de orden y, si aplica, **Cancelada** o **Eliminada**.
3. Abajo está la barra de estados: el punto marcado es donde va la orden.
4. Más abajo están las tarjetas: **Detalles**, **Notas internas**, **Fotos de especificación**, **Etapas de producción**, **Documentos**, **Precios y facturación**, **Pagos**, **Prendas** e **Historial de estados**. Solo ves las que te tocan.$a$, $b$1. Arriba ves **Orden #** con su número, el cliente, el tipo de orden, la fecha de entrega y, si aplica, **Cancelada** o **Eliminada**. A la derecha está el botón **PDF**.
2. Abajo está la barra de estados: el punto marcado es donde va la orden.
3. A la vista quedan **Estado de la orden** (si te toca moverlo), **Prendas** y **Fotos de especificación**.
4. Lo demás está en secciones que se abren tocando su título: **Detalles** (folios externos, equipo, número de corte, contacto, descripción y fechas), **Dinero y documentos** (Pagos, Pedido, Precios y facturación, Cobro de la entrega y Documentos), **Producción** (Etapas, Bordado, Diseños, Cantidad surtida), **Notas internas** (dice **Pendiente** si hay una nota sin resolver), **Historial** y **Zona de administrador**. Solo ves las que te tocan, y la app recuerda cuáles dejaste abiertas.$b$), $a$1. En **Detalles** dale **Editar**.$a$, $b$1. Abre **Detalles** y dale **Editar**.$b$), $a$1. En **Etapas de producción** ves cada etapa con su estado.$a$, $b$1. Abre **Producción**. En **Etapas de producción** ves cada etapa con su estado.$b$), $a$1. En **Precios y facturación** revisa el precio de cada prenda.$a$, $b$1. Abre **Dinero y documentos**. En **Precios y facturación** revisa el precio de cada prenda.$b$), $a$1. En la tarjeta **Pedido**, si la orden está suelta dale **Agregar a un pedido** y elige el pedido, o **Nuevo pedido con esta orden**.$a$, $b$1. Abre **Dinero y documentos**. En **Pedido**, si la orden está suelta dale **Agregar a un pedido** y elige el pedido, o **Nuevo pedido con esta orden**.$b$), $a$1. En **Notas internas** dale **+ Agregar nota**.$a$, $b$1. Abre **Notas internas** y dale **+ Agregar nota**.$b$), $a$1. **Descargar PDF**: la hoja interna con todo, para fábrica.
2. **PDF para cliente**: la versión para mandarle al cliente.
3. **Descargar remisión**: solo aparece cuando la orden ya está **Entregada**.
4. Primero se abre la vista previa; desde ahí lo descargas.$a$, $b$1. Dale clic en **PDF** (arriba a la derecha) y elige:
   - **PDF interno**: la hoja interna con todo, para fábrica.
   - **PDF para cliente**: la versión para mandarle al cliente.
   - **Remisión**: solo aparece cuando la orden ya está **Entregada**.
2. Primero se abre la vista previa; desde ahí lo descargas.$b$), $a$- **No veo la tarjeta de Pagos** → Los pagos solo los ven los roles de finanzas. En las órdenes de Frisa no hay pagos.$a$, $b$- **No veo la tarjeta de Pagos** → Está dentro de **Dinero y documentos** (tócalo para abrirlo). Los pagos solo los ven los roles de finanzas. En las órdenes de Frisa no hay pagos.$b$), actualizado_en = now()
 where clave = 'detalle-orden' and eliminado_en is null
   and strpos(contenido, $a$1. Arriba ves **Orden #** con su número, el cliente y, si tiene, sus folios externos, equipo o número de corte.
2. A la derecha sale el tipo de orden y, si aplica, **Cancelada** o **Eliminada**.
3. Abajo está la barra de estados: el punto marcado es donde va la orden.
4. Más abajo están las tarjetas: **Detalles**, **Notas internas**, **Fotos de especificación**, **Etapas de producción**, **Documentos**, **Precios y facturación**, **Pagos**, **Prendas** e **Historial de estados**. Solo ves las que te tocan.$a$) > 0 and strpos(contenido, $a$1. En **Detalles** dale **Editar**.$a$) > 0 and strpos(contenido, $a$1. En **Etapas de producción** ves cada etapa con su estado.$a$) > 0 and strpos(contenido, $a$1. En **Precios y facturación** revisa el precio de cada prenda.$a$) > 0 and strpos(contenido, $a$1. En la tarjeta **Pedido**, si la orden está suelta dale **Agregar a un pedido** y elige el pedido, o **Nuevo pedido con esta orden**.$a$) > 0 and strpos(contenido, $a$1. En **Notas internas** dale **+ Agregar nota**.$a$) > 0 and strpos(contenido, $a$1. **Descargar PDF**: la hoja interna con todo, para fábrica.
2. **PDF para cliente**: la versión para mandarle al cliente.
3. **Descargar remisión**: solo aparece cuando la orden ya está **Entregada**.
4. Primero se abre la vista previa; desde ahí lo descargas.$a$) > 0 and strpos(contenido, $a$- **No veo la tarjeta de Pagos** → Los pagos solo los ven los roles de finanzas. En las órdenes de Frisa no hay pagos.$a$) > 0;

-- Comprobación: true · true
select
  (select bool_and(strpos(contenido, $b$2. Si toda la orden es de mostrador, prende **Venta de mostrador** en el recuadro de arriba (ver "Cómo hacer una orden de venta de mostrador").
3. En **Datos de la orden** elige el **Tipo de orden**.$b$) > 0 and strpos(contenido, $b$6. Captura las **Prendas** (ver "Cómo capturar las prendas y sus tallas"). A la vista están prenda, color, tela, bordado/impresión y tallas; **manga, vivos, cuello, puños, logotipos y números** van en **Detalles de la prenda** (tócalo para abrirlo; si ya tiene algo capturado, se abre solo).
7. Abre **Más datos (opcional)** si quieres agregar **Folios del control anterior**, **Notas de la orden** o **Fotos de referencia**.$b$) > 0 and strpos(contenido, $b$1. En el recuadro de hasta arriba prende **Venta de mostrador**.$b$) > 0 and strpos(contenido, $b$1. En **Pedido** (recuadro de hasta arriba) elige:
   - **Suelta**: la orden va sola (lo normal).
   - **Nuevo**: se crea un pedido con esta orden. Abajo sale **Pedido nuevo**, donde pones el anticipo del pedido y si **¿Requiere factura?**.
   - **Existente**: elige el pedido de la lista (sale su folio, cliente y saldo).$b$) > 0) from public.manuales where clave = 'nueva-orden' and eliminado_en is null) as nueva_orden,
  (select bool_and(strpos(contenido, $b$1. Arriba ves **Orden #** con su número, el cliente, el tipo de orden, la fecha de entrega y, si aplica, **Cancelada** o **Eliminada**. A la derecha está el botón **PDF**.
2. Abajo está la barra de estados: el punto marcado es donde va la orden.
3. A la vista quedan **Estado de la orden** (si te toca moverlo), **Prendas** y **Fotos de especificación**.
4. Lo demás está en secciones que se abren tocando su título: **Detalles** (folios externos, equipo, número de corte, contacto, descripción y fechas), **Dinero y documentos** (Pagos, Pedido, Precios y facturación, Cobro de la entrega y Documentos), **Producción** (Etapas, Bordado, Diseños, Cantidad surtida), **Notas internas** (dice **Pendiente** si hay una nota sin resolver), **Historial** y **Zona de administrador**. Solo ves las que te tocan, y la app recuerda cuáles dejaste abiertas.$b$) > 0 and strpos(contenido, $b$1. Abre **Detalles** y dale **Editar**.$b$) > 0 and strpos(contenido, $b$1. Abre **Producción**. En **Etapas de producción** ves cada etapa con su estado.$b$) > 0 and strpos(contenido, $b$1. Abre **Dinero y documentos**. En **Precios y facturación** revisa el precio de cada prenda.$b$) > 0 and strpos(contenido, $b$1. Abre **Dinero y documentos**. En **Pedido**, si la orden está suelta dale **Agregar a un pedido** y elige el pedido, o **Nuevo pedido con esta orden**.$b$) > 0 and strpos(contenido, $b$1. Abre **Notas internas** y dale **+ Agregar nota**.$b$) > 0 and strpos(contenido, $b$1. Dale clic en **PDF** (arriba a la derecha) y elige:
   - **PDF interno**: la hoja interna con todo, para fábrica.
   - **PDF para cliente**: la versión para mandarle al cliente.
   - **Remisión**: solo aparece cuando la orden ya está **Entregada**.
2. Primero se abre la vista previa; desde ahí lo descargas.$b$) > 0 and strpos(contenido, $b$- **No veo la tarjeta de Pagos** → Está dentro de **Dinero y documentos** (tócalo para abrirlo). Los pagos solo los ven los roles de finanzas. En las órdenes de Frisa no hay pagos.$b$) > 0) from public.manuales where clave = 'detalle-orden' and eliminado_en is null) as detalle_orden;
