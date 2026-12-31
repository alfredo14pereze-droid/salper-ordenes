-- Datos 2026-12-31 — Manual «Cotizador de destajo»: cotizar con fotos de la prenda (V237).
-- Solo agrega la sección nueva, y solo si todavía no está. Se puede correr dos veces.
update public.manuales
   set contenido = replace(contenido, '### Cómo ver una cotización guardada', $m$### Cómo cotizar con fotos de la prenda

1. En **Cotizar**, elige **Subir fotos de la prenda**.
2. Dale **Subir fotos**: de 1 a 4 de la misma prenda (frente, espalda, interior y detalles).
3. En **Prenda**, elige cuál es, o deja **Que la reconozca sola**.
4. Dale **Proponer operaciones**. Puede tardar hasta un par de minutos.
5. En **Revisa las operaciones**, desmarca las que sobran y agrega las que faltan con **+ Agregar folio** o **Ver todas las de…**. Fíjate en las que dicen **Por confirmar** y en **Falta saber**.
6. Sigue con **Lote**, **Resultado** y **Guardar cotización** igual que por prenda.

> Es una propuesta hecha con las fotos: puede faltar o sobrar algo. Siempre revísala antes de cotizar.

### Cómo ver una cotización guardada$m$)
 where clave = 'cotizador'
   and eliminado_en is null
   and contenido not like '%### Cómo cotizar con fotos de la prenda%';

-- Comprobación (debe dar: 1)
select count(*) from public.manuales
 where clave = 'cotizador' and eliminado_en is null
   and contenido like '%### Cómo cotizar con fotos de la prenda%';
