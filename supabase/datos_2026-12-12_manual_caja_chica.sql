-- Datos 2026-12-12 — Manual «Caja Chica» en la sección Administración.
-- Fuente: supabase/manuales/administracion/7_caja-chica.md. Requiere V196 y V214.
-- Solo agrega el manual si su clave no existe; no cambia ningún otro.
do $$
declare v_sec uuid;
begin
  select seccion_id into v_sec from public.manuales
   where clave = 'kpis' and eliminado_en is null;
  if v_sec is null then
    raise exception 'No encontré la sección del manual de KPIs. No se cargó nada.';
  end if;

  insert into public.manuales (seccion_id, clave, titulo, contenido, orden, actualizado_por_nombre)
  select v_sec, 'caja-chica', 'Caja Chica', $man$## Resumen

**Caja Chica** es el libro del efectivo. Cada renglón es un **cargo** (sale dinero) o un **depósito** (entra dinero) y la página calcula el saldo sola. También sirve para contar los billetes y ver si el dinero cuadra.

## ¿Quién lo usa?

- **Solo administración general.** A los demás no les sale en el menú y no pueden leer sus datos.

## Antes de empezar

- Captura solo aquí. El Google Sheet ya no se usa: si capturas en los dos, los saldos dejan de coincidir.
- El saldo inicial ya está cargado y solo puede haber uno.

## Procesos paso a paso

### Cómo capturar un movimiento

1. En el menú, entra a **Caja Chica**.
2. Revisa la **Fecha**. Se queda la última que usaste, para capturar varios del mismo día.
3. Escribe el **Beneficiario / concepto** y dale Enter.
4. Escribe el **Monto**. Si es depósito, oprime **+**; para regresar a cargo, oprime **−**.
5. Dale Enter otra vez. Se guarda y regresas al concepto para capturar el siguiente.

Después de guardar un depósito, la captura regresa a **Cargo**.

### Cómo corregir o eliminar un movimiento

1. Busca el renglón en la tabla y dale **Editar**.
2. Cambia lo que esté mal y guarda, o dale eliminar y confirma.
3. Los saldos de los renglones siguientes se recalculan solos.

### Cómo contar el dinero (arqueo)

1. En el panel **Dinero**, pon cuántos billetes y monedas hay de cada uno. **CAMBIO** es un monto directo, no una cantidad.
2. Abajo sale el **Total** y la **Diferencia**: **Cuadra**, **Sobra** o **Falta**.
3. Si quieres, escribe una nota.
4. Dale **Guardar arqueo**. Queda en **Historial de arqueos** con la fecha, quién lo hizo y el saldo de ese momento.

Al volver a entrar aparece el último conteo guardado, para que solo cambies lo que se movió.

### Cómo registrar una diferencia

1. Con el conteo hecho, dale **Registrar diferencia como movimiento**.
2. La captura se llena sola con el concepto, el tipo y el monto. **Todavía no se guarda.**
3. Revísala y dale **Guardar**. La diferencia debe quedar en **Cuadra**.

### Cómo buscar y descargar

1. Busca por concepto o escoge las fechas **Desde** y **Hasta**.
2. Los totales de cargos y depósitos cambian con el filtro. El saldo no: siempre es el real.
3. **Descargar Excel** baja lo que se ve en la tabla.

## ¿Qué hacer si…?

- **Sale "No se confirmó"**: se fue la red. Revisa que el movimiento no esté ya en la tabla y luego dale **Reintentar**.
- **Sobra o falta dinero**: primero busca un movimiento sin capturar o con el monto mal. Registra la diferencia solo si no aparece la causa.
- **No ves lo que acabas de guardar**: hay un filtro puesto. Quítalo.

## Nunca

- **Nunca** guardes un arqueo de prueba: los arqueos no se editan ni se borran.
- **Nunca** cambies un movimiento viejo para que cuadre el saldo de hoy: registra la diferencia con la fecha de hoy.
$man$, 7, 'Carga inicial'
   where not exists (select 1 from public.manuales
                      where clave = 'caja-chica' and eliminado_en is null);
end $$;

-- Comprobación (debe dar: 1 · true)
select count(*) as manuales, bool_and(length(contenido) = 2807) as completo
  from public.manuales where clave = 'caja-chica' and eliminado_en is null;
