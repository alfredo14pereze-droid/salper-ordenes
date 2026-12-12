import { esRolDeEstacion, estacionDeRol } from '../config/vistasPorRol'

// Reglas de permisos por rol, centralizadas en un solo lugar para que
// los componentes no dupliquen la lógica de "quién puede qué" — cada
// regla de aquí tiene su espejo validado del lado del servidor (ver los
// RPC en supabase/schema_v21_roles.sql), así que estos helpers son solo
// para decidir qué mostrar/ocultar en la UI, no la única línea de
// defensa: si alguien se salta la UI, el servidor igual lo rechaza.
//
// Desde V21 el modelo plano de 3 roles (admin/tienda/fabrica) se
// reemplazó por roles granulares:
//   Tienda:  ventas, contabilidad, admin_tienda
//   Fábrica: corte, bordado, sublimado, produccion, terminado, admin_fabrica
//   General: admin_general (acceso total a los dos dominios + usuarios)
// V30 agregó dos roles más, sin dominio propio:
//   lectura: ve todo el sistema (como cualquier rol normal), no puede
//     modificar NADA — ni una sola escritura pasa para este rol, ni
//     aquí ni del lado del servidor (ver schema_v30_roles_extra.sql).
//   tienda:  personal de tienda sin funciones de ventas/contabilidad —
//     solo ve Dashboard (para consultar órdenes) y Pendientes, y su
//     única escritura permitida es agregar un pendiente nuevo (no puede
//     resolverlos, ni tocar nada más del sistema).
// Ver la sección "Roles y permisos" de SALPER_Contexto.md para el
// detalle completo de la migración y sus decisiones.

// V125 — Roles y permisos editables (Fase 1). Los permisos centrales
// (inventario, finanzas, pendientes, producción) viven en la tabla
// rol_permisos de Supabase y se editan desde "Roles y permisos". AuthContext
// carga la tabla al iniciar sesión y la guarda aquí con setPermisosMap; los
// helpers de abajo la consultan. Si la tabla aún no se pudo cargar (o la
// migración V125 no está aplicada), cada helper usa el valor fijo de siempre
// (`fallback`) — así la app nunca se queda sin reglas. El servidor sigue
// siendo la autoridad: esto solo decide qué se muestra.
let permisosMap = null // Map<rol, Set<clave>> | null

export function setPermisosMap(filas) {
  if (!Array.isArray(filas) || filas.length === 0) {
    permisosMap = null
    return
  }
  const m = new Map()
  for (const { rol, clave } of filas) {
    if (!m.has(rol)) m.set(rol, new Set())
    m.get(rol).add(clave)
  }
  permisosMap = m
}

function tiene(role, clave, fallback) {
  if (!role) return false
  if (permisosMap) return permisosMap.get(role)?.has(clave) ?? false
  return fallback()
}

// V96 — exportado (antes privado) para que vistasPorRol.js y
// AuthContext.jsx (extensión de "Ver como" a admin_fabrica) lo reusen sin
// duplicar la lista.
// V111 — agrega 'costura' (rol nuevo para Carmen). 'produccion' se deja
// en la lista tal cual (deprecated, sin usuarios reales hoy) — no se
// quita nada, solo se agrega.
export const FABRICA_ETAPA_ROLES = ['corte', 'bordado', 'sublimado', 'produccion', 'terminado', 'costura']

export function canCreateOrder(role) {
  return role === 'ventas' || role === 'admin_tienda' || role === 'admin_general'
}

// V141 — ventas edita la orden en cualquier estado, igual que admin_tienda/
// admin_general (antes solo mientras seguía "en_confirmacion"). Si la orden
// ya estaba confirmada, el cambio de datos o prendas le pide a fábrica
// reconfirmar (V38), como cuando edita un administrador.
export function canEditOrder(role) {
  return role === 'ventas' || role === 'admin_tienda' || role === 'admin_general'
}

// Documentos de la orden (cotización/orden de compra/factura): espejo de
// add_order_documento/delete_order_documento en Supabase (V58). ventas y
// contabilidad pueden subir/quitar cotización y orden de compra en
// CUALQUIER momento (V58: antes solo mientras la orden seguía
// "en_confirmacion" — pedido explícito del usuario: que se pueda después de
// creada); la factura es exclusiva de contabilidad/admin_tienda/
// admin_general, también sin tope de estado. El parámetro `order` se
// conserva por compatibilidad con los llamadores, ya no se usa.
export function canEditOrderDocument(role, order, kind) {
  if (role === 'admin_tienda' || role === 'admin_general' || role === 'contabilidad') return true
  if (role === 'ventas') return kind !== 'factura'
  return false
}

// V42 — constancia de situación fiscal: es del CLIENTE, no de una orden
// en particular, así que no depende del estado de ninguna orden (a
// diferencia de canEditOrderDocument arriba). Mismos roles "tienda" de
// siempre, contabilidad incluida (es quien más la necesita al facturar).
export function canManageClienteDocuments(role) {
  return role === 'ventas' || role === 'contabilidad' || role === 'admin_tienda' || role === 'admin_general'
}

// Desde V23 (etapas paralelas, ver schema_v23_etapas_paralelas.sql) el
// límite estructural documentado en V21 quedó resuelto: cada rol de etapa
// ya NO comparte permiso sobre todo orders.status — solo puede tocar su
// propia fila en orden_etapas (ver canChangeEtapa abajo). Lo que queda en
// update_order_status son los dos "bookends" de todo el pedido:

// Confirmar un pedido nuevo (en_confirmacion -> confirmado): cualquier rol
// de etapa + admin_fabrica/admin_general, igual que antes.
export function canConfirmOrder(role) {
  return FABRICA_ETAPA_ROLES.includes(role) || role === 'admin_fabrica' || role === 'admin_general'
}

// Marcar una orden como completada: exclusivo de admin_fabrica/admin_general
// (antes cualquier rol de etapa podía — era justo el límite estructural
// que resolvió V23, ya que cerrar una orden es una decisión de todo el
// pedido, no de una sola etapa).
export function canCompleteOrder(role) {
  return role === 'admin_fabrica' || role === 'admin_general'
}

// true si el rol tiene AL MENOS uno de los dos permisos de arriba — para
// decidir si mostrar la sección de "cambiar estado" en el detalle de la
// orden.
export function canChangeStatus(role) {
  return canConfirmOrder(role) || canCompleteOrder(role) || canDeliverOrder(role)
}

// V160 — "Confirmar entrega al cliente" (entregar_orden): permiso editable
// 'orden.entregar' (admin_general, admin_tienda, admin_fabrica). La corrección
// manual de estado sigue siendo canCompleteOrder.
export function canDeliverOrder(role) {
  return tiene(role, 'orden.entregar', () => ['admin_general', 'admin_tienda', 'admin_fabrica'].includes(role))
}

// V160 — entregar de todos modos cuando falta precio o datos de factura
// (pide motivo y queda registrado): permiso 'orden.entregar_forzado'.
export function canForceDelivery(role) {
  return tiene(role, 'orden.entregar_forzado', () => ['admin_general', 'admin_tienda', 'admin_fabrica'].includes(role))
}

// V49 — "Etapas de producción" (OrderEtapasCard) es la herramienta real
// de corte/bordado/sublimado/producción/terminado para avanzar SU etapa
// — no es solo informativo para ellos. Para el lado de tienda
// (ventas/contabilidad/admin_tienda/tienda) y 'lectura' es puro
// duplicado de solo lectura de lo que ya muestra el StatusStepper de
// arriba — pedido explícito del usuario de quitarlo ahí por ser ruido
// visual. admin_general lo sigue viendo (ve todo el sistema).
export function canViewEtapas(role) {
  return FABRICA_ETAPA_ROLES.includes(role) || role === 'admin_fabrica' || role === 'admin_general' || role === 'admin_fabrica_lectura'
}

// V38 — "Confirmar cambios": una orden ya confirmada que se editó
// después (ver pending_reconfirmation_at) necesita que fábrica la
// revise de nuevo. Mismos roles que pueden confirmar una orden nueva —
// es la misma gente, solo que aquí no se mueve el status ni ninguna
// etapa, nada más se apaga la bandera (ver confirm_order_changes en
// schema_v38_fecha_creacion_y_reconfirmacion.sql).
export function canConfirmOrderChanges(role) {
  return canConfirmOrder(role)
}

// Avanzar UNA etapa individual (pendiente/en_proceso/completado) en
// orden_etapas — el nombre del rol dueño coincide 1:1 con el nombre de la
// etapa (rol 'corte' -> etapa 'corte', etc.); admin_fabrica/admin_general
// pueden todas. Ver update_orden_etapa en schema_v23_etapas_paralelas.sql.
// V111 — caso especial: 'costura' toca la etapa 'produccion' (esa etapa
// no se renombró — ver schema_v111_roles_fabrica_parte1.sql).
// V120 — dos casos más (ver schema_v120_sublimado_impresion_disenos.sql):
// la etapa nueva 'impresion' es del rol 'sublimado', y la etapa
// 'sublimado' pasa a ser del rol 'corte'. V131: la etapa 'sublimado' pasa al rol
// 'sublimado' (Samuel), que ahora reporta impresión y sublimado.
export function canChangeEtapa(role, etapa) {
  if (role === 'admin_fabrica' || role === 'admin_general') return true
  if (etapa === 'impresion') return role === 'sublimado'
  if (etapa === 'impresion_prenda') return role === 'terminado' // V134
  if (etapa === 'sublimado') return role === 'sublimado' // V131: antes 'corte'
  if (etapa === 'produccion') return role === 'produccion' || role === 'costura'
  // V155 — etapas de Frisa: descosido lo hace terminado; reflejante, costura.
  if (etapa === 'descosido') return role === 'terminado'
  if (etapa === 'reflejante') return role === 'produccion' || role === 'costura'
  return role === etapa
}

// fabrica captura el tiempo estimado solo mientras sigue en_confirmacion;
// admin_fabrica/admin_general siempre.
export function canSetEstimatedDays(role, order) {
  if (role === 'admin_fabrica' || role === 'admin_general') return true
  if (FABRICA_ETAPA_ROLES.includes(role)) return order?.status === 'en_confirmacion'
  return false
}

export function canCancelOrder(role) {
  return role === 'admin_tienda' || role === 'admin_general'
}

// Gestión de usuarios: se queda como una capacidad única sin dividir,
// igual que el 'admin' original — solo admin_general.
export function canManageUsers(role) {
  return role === 'admin_general'
}

// Hard-delete de catálogos (proveedores, clientes, telas, productos) y
// soft-delete de órdenes (V24) — exclusivo admin_general, sin excepción.
export function canManageCatalogs(role) {
  return role === 'admin_general'
}

// V36 — dar de alta clientes/telas desde Catálogos: antes toda la
// pantalla era exclusiva de admin_general (mismo candado que borrar). El
// usuario pidió abrirlo específicamente para dar de alta, sin tocar quién
// puede BORRAR (eso se queda en canManageCatalogs, sin excepción). Mismo
// candado espejado del lado del servidor en create_cliente/create_tela
// (ver schema_v36_permisos_catalogos.sql) — esto de aquí solo decide qué
// se muestra, la función SQL es la que de verdad lo hace cumplir.
export function canCreateCliente(role) {
  return role === 'ventas' || role === 'admin_general'
}

export function canCreateTela(role) {
  return role === 'ventas' || role === 'admin_fabrica' || role === 'admin_general'
}

// Productos: mismo criterio que Clientes (se capturan juntos — un
// producto siempre es "de" un cliente ya elegido en la misma pantalla).
export function canCreateProducto(role) {
  return canCreateCliente(role)
}

// V136 — crear/editar tipos de orden (y sus etapas): solo los tres
// administradores. Antes cualquiera que creara órdenes podía dar de alta
// un tipo con "+ Nuevo tipo…", y un tipo sin etapas dejaba sus órdenes
// invisibles para fábrica. El servidor lo exige en create_order_type /
// set_order_type_etapas / set_order_type_active.
export function canManageOrderTypes(role) {
  return role === 'admin_tienda' || role === 'admin_fabrica' || role === 'admin_general'
}

// V157 — "Editar etapas" de una orden: los mismos que pueden regresar una
// etapa. Mismo candado en set_orden_etapas.
export function canEditEtapasOrden(role) {
  return role === 'admin_fabrica' || role === 'admin_general'
}

// V155 — catálogo de productos de Frisa (alta, edición y secuencia de
// procesos). Mismo candado en guardar_producto_frisa.
export function canManageProductosFrisa(role) {
  return ['ventas', 'admin_tienda', 'admin_fabrica', 'admin_general'].includes(role)
}

// Quién puede ENTRAR a la pantalla de Catálogos — más amplio que quién
// puede borrar: cualquiera que pueda dar de alta algo ahí (cliente, tela
// o producto) también necesita ver la pantalla para hacerlo. Quien no
// tenga ninguno de esos permisos ni siquiera llega a la pantalla
// (RequireRole en CatalogosPage.jsx).
// V116 — consulta_tienda ve Catálogos (clientes/telas/productos/proveedores)
// de solo lectura — ningún canCreate*/canManageCatalogs lo incluye, así que
// dentro de la pantalla no aparece ningún botón de alta/baja para este rol.
export function canViewCatalogos(role) {
  return (
    canCreateCliente(role) || canCreateTela(role) || canCreateProducto(role) || canManageCatalogs(role) ||
    canManageOrderTypes(role) ||
    role === 'admin_fabrica_lectura' || role === 'consulta_tienda'
  )
}

// V100 — Inventario de tela: registrar entradas/ajustes es exclusivo de
// administrador de fábrica y administrador general (pedido del usuario;
// "super_admin" no existe como rol, se usa admin_general). El inventario
// calculado (columnas nuevas en Catálogos) es visible a quien ya ve
// Catálogos hoy — no necesita este candado aparte.
export function canGestionarInventarioTela(role) {
  return role === 'admin_fabrica' || role === 'admin_general'
}

// V111 — Juanis (captura_produccion) puede entrar a Inventario de tela
// SOLO para registrar entradas — ajustes/salidas siguen exclusivos de
// canGestionarInventarioTela. Entrar a la pantalla exige esto; dentro de
// ella, el formulario de "Ajuste" se oculta si no cumple
// canGestionarInventarioTela (ver InventarioTelaPage.jsx).
export function canRegistrarEntradaTela(role) {
  return canGestionarInventarioTela(role) || role === 'captura_produccion'
}

// V101 — Consumos por prenda (rendimientos de tela): exclusivo
// admin_fabrica/admin_general, igual que Inventario de tela.
export function canGestionarConsumosPrenda(role) {
  return role === 'admin_fabrica' || role === 'admin_general'
}

// V101 — comprometido/disponible de una tela: pedido explícito del
// usuario, "los roles de fábrica NO ven... los cálculos de comprometido y
// disponible" — se refiere a los 5 roles de ESTACIÓN (corte/bordado/
// sublimado/producción/terminado) y a la lectura-only de fábrica. Se
// evalúa independiente de canViewCatalogos porque también se usa en el
// panel "Tela" al crear/editar una orden, cuya audiencia (canEditOrder:
// ventas/admin_tienda/admin_general) no siempre coincide con quién ve
// Catálogos (admin_tienda no lo ve, por ejemplo, y sí debe ver esto).
export function canVerComprometidoTela(role) {
  return !!role && !esRolDeEstacion(role) && role !== 'admin_fabrica_lectura'
}

// Bordado condicional por prenda (V25): subir/borrar fotos en
// orden_bordados es exclusivo de bordado + admin_fabrica/admin_general —
// no de ventas/admin_tienda, que sí deciden CUÁLES prendas llevan bordado
// (ver canEditOrder, mismo gate que el resto de las prendas).
export function canManageBordado(role) {
  return role === 'bordado' || role === 'admin_fabrica' || role === 'admin_general'
}

// V120 — diseños de la orden (propuestas y diseño final): los sube/borra
// sublimado + admin_fabrica/admin_general. Cualquier sesión los ve.
export function canManageDisenos(role) {
  return role === 'sublimado' || role === 'admin_fabrica' || role === 'admin_general'
}

// V165 — autorizar el diseño de una orden de sublimación (dis.autorizar).
// V168: lo autoriza ventas (Gis), ya no sublimado. Fallback = permisos
// después de schema_v168_autorizar_diseno_ventas.sql.
export function canAutorizarDiseno(role) {
  return tiene(role, 'dis.autorizar', () => ['ventas', 'admin_fabrica', 'admin_general'].includes(role))
}

// Terminado (V26): capturar cantidad_surtida/comentario_surtido por línea
// es exclusivo de terminado + admin_fabrica/admin_general — el resto de
// la orden se queda de solo lectura para terminado (no puede tocar
// cliente, fechas, tipo, cantidades pedidas, ni otras etapas).
export function canManageSurtido(role) {
  return role === 'terminado' || role === 'admin_fabrica' || role === 'admin_general'
}

// V88 — admin_fabrica_lectura: ve la tarjeta de "Cantidad surtida" (mismo
// criterio que quien la administra), pero canManageSurtido sigue sin
// incluirlo, así que dentro de la tarjeta se le muestra de solo lectura.
export function canViewSurtido(role) {
  return canManageSurtido(role) || role === 'admin_fabrica_lectura'
}

// Remisión (V26): visible/descargable por ambos dominios — tienda
// (ventas/admin_tienda) y fábrica (admin_fabrica/terminado), ninguno
// restringido a un solo lado ya que ambos necesitan confirmar qué se
// surtió realmente. No se limita a esos roles: mismo criterio de
// visibilidad total que el resto de la app (invitado incluido) — no hay
// nada aquí que no esté ya visible en el detalle de la orden.
export function canViewRemision() {
  return true
}

export function canDeleteOrder(role) {
  return role === 'admin_general'
}

// Pedidos a Proveedor: dominio contabilidad (compra a proveedor) — ver
// create_pedido_tienda en schema_v21_roles.sql. ventas y fábrica no
// participan.
export function canManagePedidosTienda(role) {
  return role === 'contabilidad' || role === 'admin_tienda' || role === 'admin_general'
}

// A diferencia del resto de la app (que un invitado sí ve en modo
// lectura desde V10), este módulo trae costos reales de proveedor —
// solo visible con sesión, cualquier rol (la tabla ya está cerrada a
// `anon` del lado de la base, esto es el espejo en el frontend). Ver
// schema_v18_pedidos_tienda.sql.
export function canViewPedidosTienda(role) {
  return !!role
}

// V36 — Estadísticas: pantalla de análisis (tiempos de producción, % a
// tiempo) para quien toma decisiones, no para operarlo día a día. Pedido
// explícito del usuario: solo los 3 roles "admin_*" (general, tienda,
// fábrica) — ni ventas/contabilidad ni ningún rol de etapa de fábrica.
// KPIs (Fase 1) — el Tablero general de KPIs es solo de admin_general (el
// "super_admin" del pedido). Paso 1: vista de validación, solo lectura.
export function canViewKpisTablero(role) {
  return role === 'admin_general'
}

export function canViewEstadisticas(role) {
  return role === 'admin_general' || role === 'admin_tienda' || role === 'admin_fabrica' || role === 'admin_fabrica_lectura'
}

// Los 5 roles de etapa de fábrica solo necesitan ver Dashboard y Resumen
// (y el detalle de la orden a la que entran desde ahí) para hacer su
// trabajo — el resto de la navegación (Calendario, Pendientes, Anuncios,
// Órdenes pasadas, Pedidos a Proveedor) no les aplica. admin_fabrica NO
// entra aquí a propósito: sigue viendo todo el sistema, como el resto de
// los roles "admin_*".
export function hasRestrictedNav(role) {
  return FABRICA_ETAPA_ROLES.includes(role)
}

// V30 — rol 'tienda': nav todavía más angosto que hasRestrictedNav (ni
// Resumen, ni Calendario, ni Anuncios, ni Pedidos a Proveedor, ni Control
// rápido) — solo Dashboard (para ver órdenes) y Pendientes. Deliberadamente
// NO se junta con hasRestrictedNav porque las formas de restricción no
// coinciden (fábrica SÍ ve Resumen y NO ve Pendientes; tienda es al revés).
export function isTiendaBasica(role) {
  return role === 'tienda'
}

// V30 — Anuncios y fotos de referencia: hasta V29 cualquier cuenta con
// sesión podía hacer esto sin importar el rol (nunca se les puso un
// candado específico). Con los roles nuevos ('lectura' no debe escribir
// NADA; 'tienda' tampoco participa de esto) hizo falta ponerles uno.
// V66 — 'captura_produccion' (Juanis) tampoco escribe nada fuera de la captura
// de producción: solo consulta órdenes.
// V116 — 'consulta_tienda' (solo lectura de tienda) tampoco escribe nada.
const SIN_ESCRITURA_GENERAL = ['lectura', 'tienda', 'captura_produccion', 'admin_fabrica_lectura', 'consulta_tienda']

// V111 — pedido explícito: los roles de estación (y costura) ven
// Anuncios pero de solo lectura, admin_fabrica sigue publicando. Antes
// ni siquiera llegaban a la pantalla (V22), así que esto nunca se había
// necesitado — se separa de SIN_ESCRITURA_GENERAL a propósito, porque
// esa lista también gobierna canManageOrderPhotos, y los roles de
// estación SÍ pueden seguir subiendo fotos de referencia (sin cambio).
export function canManageAnnouncements(role) {
  if (!role || SIN_ESCRITURA_GENERAL.includes(role)) return false
  return !FABRICA_ETAPA_ROLES.includes(role)
}

export function canManageOrderPhotos(role) {
  return !!role && !SIN_ESCRITURA_GENERAL.includes(role)
}

// Pendientes: todos menos 'lectura' pueden agregar Y resolver — 'tienda'
// incluido a propósito (V31: puede marcar en verde/listo cuando ya
// terminó una reparación, no solo agregar). 'lectura' sigue sin poder
// tocar nada, como todo lo demás.
export function canCreatePendingItems(role) {
  return !!role && role !== 'lectura' && role !== 'captura_produccion'
}

export function canResolvePendingItems(role) {
  return !!role && role !== 'lectura' && role !== 'captura_produccion'
}

// V51 — Notas internas de una orden: comentario libre que NUNCA sale en
// ningún PDF ni se le muestra al cliente, solo vive dentro del sistema
// (ver OrderNotesCard.jsx / generateOrderPdf.jsx, que ni la referencia).
// Mismo criterio amplio que Pendientes (canCreatePendingItems): cualquier
// rol con sesión menos 'lectura' puede escribir una nota — es una
// bitácora de comunicación interna, no un dato de la orden en sí, así
// que no se restringe al mismo candado que canEditOrder. 'lectura' sigue
// pudiendo LEER las notas (ve todo el sistema), solo no puede escribir.
export function canManageOrderNotes(role) {
  return !!role && role !== 'lectura' && role !== 'captura_produccion'
}

// V130 — "Resolver" una nota: mismo criterio que escribirla, menos los roles de
// solo lectura (espejo de resolver_nota_orden en el servidor).
export function canResolverNotas(role) {
  return canManageOrderNotes(role) && role !== 'admin_fabrica_lectura' && role !== 'consulta_tienda'
}

// V57 — Pedidos Colegio (beta): módulo OCULTO, exclusivo admin_general —
// ni aparece en el menú para ningún otro rol. Espejo de lo que ya exige
// el servidor (RLS de SELECT solo admin_general, y los RPC create_colegio*/
// add_colegio_abono/etc. revisan el rol adentro) — esto solo decide qué
// se muestra. Usa el rol EFECTIVO de useAuth(), así que con "Ver como"
// (V53) el módulo desaparece igual que para cualquier otro rol.
export function canManagePedidosColegio(role) {
  return role === 'admin_general'
}


// V184 — Niveles de inventario Frisa (fn.ver / fn.capturar / fn.supuestos);
// fallback = siembra de schema_v184_frisa_niveles.sql (todos ven; capturan y
// editan supuestos admin_fabrica / admin_general).
export function canViewFrisaNiveles(role) {
  // 2026-11-06 — la ven solo los administradores; solo admin_general edita.
  return tiene(role, 'fn.ver', () => ['admin_general', 'admin_fabrica', 'admin_tienda'].includes(role))
}

export function canCapturarStockFrisa(role) {
  return tiene(role, 'fn.capturar', () => role === 'admin_general')
}

export function canEditarSupuestosFrisa(role) {
  return tiene(role, 'fn.supuestos', () => role === 'admin_general')
}

// V185 — Frisa surtido (fs.ver / fs.oc / fs.surtir / fs.entregar);
// fallback = siembra de schema_v185_frisa_surtido.sql.
export function canViewFrisaSurtido(role) {
  return tiene(role, 'fs.ver', () => ['admin_general', 'admin_fabrica', 'admin_tienda'].includes(role))
}

export function canSubirOCFrisa(role) {
  return tiene(role, 'fs.oc', () => role === 'admin_general')
}

export function canSurtirFrisa(role) {
  return tiene(role, 'fs.surtir', () => role === 'admin_general')
}

export function canEntregarFrisa(role) {
  return tiene(role, 'fs.entregar', () => role === 'admin_general')
}

// V186 — Frisa restock (fr.ordenes / fr.bodega / fr.compras); fallback =
// siembra de schema_v186_frisa_restock.sql. Crear órdenes FR: mismos roles
// que create_order_frisa (ventas / admin_tienda / admin_general).
export function canCrearOrdenesRestock(role) {
  return tiene(role, 'fr.ordenes', () => role === 'admin_general')
}

// V218 — folio externo de una orden Frisa: los que crean órdenes Frisa
// (create_order_frisa) o quien crea órdenes de taller desde Restock (fr.ordenes).
// Mismo criterio que frisa_set_folio_externo en el servidor.
export function canEditFolioExternoFrisa(role) {
  return ['ventas', 'admin_tienda', 'admin_general'].includes(role) || tiene(role, 'fr.ordenes', () => false)
}

export function canSubirBodegaFrisa(role) {
  return tiene(role, 'fr.bodega', () => role === 'admin_general')
}

export function canComprasFrisa(role) {
  return tiene(role, 'fr.compras', () => role === 'admin_general')
}

// V197 — quién recibe los pedidos de compra: pantalón (y bata, bolsa) Gis; playera lisa, fábrica.
export function canRecibirPantalonFrisa(role) {
  return tiene(role, 'fr.recibir_pantalon', () => role === 'admin_general')
}

export function canRecibirLisaFrisa(role) {
  return tiene(role, 'fr.recibir_lisa', () => role === 'admin_general')
}

// V188 — revisión contra Microsip (fm.revisar); fallback = siembra de schema_v188.
export function canRevisarMicrosip(role) {
  return tiene(role, 'fm.revisar', () => role === 'admin_general')
}

// V189 — inventario en plantas de Frisa (fp.ver / fp.importar); fallback = siembra de schema_v189.
export function canViewFrisaPlantas(role) {
  return tiene(role, 'fp.ver', () => ['admin_general', 'admin_fabrica', 'admin_tienda'].includes(role))
}

export function canImportarPlantasFrisa(role) {
  return tiene(role, 'fp.importar', () => role === 'admin_general')
}

// V192 — qué pestañas de Frisa ve cada quien (cada persona solo lo suyo). Los datos los
// sigue protegiendo fn.ver / fs.ver / fp.ver; esto solo decide qué pestañas aparecen.
// Fallback (si todavía no corre schema_v192) = como antes.
export const PESTANAS_FRISA = [
  ['niveles', 'Niveles de inventario', 'fx.niveles', (r) => canViewFrisaNiveles(r)],
  ['surtido', 'Órdenes de surtido', 'fx.surtido', (r) => canViewFrisaSurtido(r)],
  // 2026-11-08: Urgente se quitó; su contenido ahora está en Órdenes de surtido.
  ['restock', 'Restock', 'fx.restock', (r) => canViewFrisaNiveles(r)],
  ['movimientos', 'Movimientos', null, (r) => canVerMovimientosFrisa(r)], // 2026-11-12: solo Alfredo (admin general)
  ['microsip', 'Revisión Microsip', 'fx.microsip', (r) => canViewFrisaNiveles(r)],
  ['plantas', 'Plantas Frisa', 'fx.plantas', (r) => canViewFrisaPlantas(r)],
  ['reportes', 'Reportes', 'fx.reportes', (r) => canViewFrisaNiveles(r)],
]
// Quien ve la pestaña Niveles ve Frisa completa (aunque sea solo de vista).
export function canVerTodoFrisa(role) {
  return tiene(role, 'fx.niveles', () => canViewFrisaNiveles(role))
}

export function pestanasFrisa(role) {
  return PESTANAS_FRISA.filter(([, , clave, fallback]) => (clave ? tiene(role, clave, () => fallback(role)) : fallback(role))).map(([k, label]) => [k, label])
}

// La sección "Frisa" se ve si se puede ver cualquiera de sus partes.
export function canViewSeccionFrisa(role) {
  return pestanasFrisa(role).length > 0
}

// V116 — consulta_tienda ve Pedidos Colegio (folios, anticipos/abonos, PDFs)
// pero no crea/edita/elimina nada — eso se queda exclusivo de
// canManagePedidosColegio. Espejo de la política SELECT que ahora también
// incluye consulta_tienda (ver schema_v116_consulta_tienda.sql).
export function canViewPedidosColegio(role) {
  return canManagePedidosColegio(role) || role === 'consulta_tienda'
}

// V63 — Talleros (muestrarios que se prestan a clientes). Espejo de
// supabase/schema_v63_talleros.sql. Ver: cualquier rol con sesión salvo el
// básico `tienda` (incluye fábrica — a veces son quienes piden los
// talleros). Prestar/devolver: ventas y admins de tienda. Alta/edición/
// baja y catálogo de prendas: admin_tienda / admin_general.
export function canViewTalleros(role) {
  return !!role && role !== 'tienda' && role !== 'captura_produccion'
}

export function canLoanTalleros(role) {
  return role === 'ventas' || role === 'admin_tienda' || role === 'admin_general'
}

export function canManageTalleros(role) {
  return role === 'admin_tienda' || role === 'admin_general'
}

// V66 — Producción y Premios. `captura_produccion` (Juanis, secretaria):
// solo captura producción y consulta órdenes. Montos (valor generado,
// premios): admin_general y admin_fabrica — espejo de prod_puede_ver_montos()
// / prod_puede_capturar() en supabase/schema_v66_produccion_fase1.sql.
export function isCapturaProduccion(role) {
  return role === 'captura_produccion'
}

// V88 — admin_fabrica_lectura entra a Dashboard/Revisión/Admin/Estadísticas de
// producción como solo lectura: ninguna de esas pantallas usa esta función
// para decidir si guardar/aprobar/cerrar (eso lo valida el servidor con
// prod_puede_ver_montos(), que NO incluye este rol) — aquí solo se decide si
// se abre la pantalla.
export function canViewProduccionMontos(role) {
  return tiene(role, 'prod.ver_lectura', () => role === 'admin_general' || role === 'admin_fabrica' || role === 'admin_fabrica_lectura')
}

export function canCapturarProduccion(role) {
  return tiene(role, 'prod.capturar', () => role === 'admin_general' || role === 'admin_fabrica' || role === 'captura_produccion')
}

// 2026-10-21 — catálogo de operaciones de SOLO CONSULTA (/produccion/operaciones):
// quien captura (Juanis) lo ve, busca y filtra, sin editar nada. Los admins ya
// lo tienen, editable, en Admin producción. El servidor ya le permitía leerlo
// (política "prod catalogo operaciones": prod_puede_capturar()). Sin clave nueva
// en "Roles y permisos": se apoya en las de capturar / ver producción.
export function canVerOperacionesProduccion(role) {
  return canCapturarProduccion(role) || canViewProduccionMontos(role)
}

// Cotizador de destajo (/cotizador): solo admin_general ("admin general";
// en los prompts aparece como super_admin) y admin_fabrica. Sin clave en
// "Roles y permisos" a propósito: no se crean permisos ni roles nuevos.
// No toca la base: lee el catálogo de operaciones, que estos dos roles ya
// pueden leer (prod_puede_capturar()).
export function canUsarCotizador(role) {
  return role === 'admin_general' || role === 'admin_fabrica'
}

// V103 — pedido del usuario: Juanis (captura_produccion) ve el resultado
// ("valor generado") de cada operadora y puede imprimir el ranking —
// relaja, a propósito y SOLO para esto, la regla de "nunca ve montos".
// NO le abre Revisión ni Admin de producción (siguen exclusivos de
// canViewProduccionMontos, sin cambios) — dentro de Dashboard producción
// tampoco ve los premios/bonos reales (eso sigue detrás de
// prod_puede_ver_montos, ver schema_v103_produccion_ranking_captura.sql).
export function canVerRankingProduccion(role) {
  return tiene(role, 'prod.ver_ranking', () => canViewProduccionMontos(role) || role === 'captura_produccion')
}

// V77 — precios, totales, facturación y razones sociales: espejo de
// fin_puede_ver / fin_puede_editar / fin_puede_editar_razones en Supabase.
// Producción, corte, bordado, etc. no ven nada de esto.
export function canViewFinanzas(role) {
  return tiene(role, 'fin.ver', () => ['admin_general', 'admin_tienda', 'admin_fabrica', 'ventas', 'contabilidad', 'admin_fabrica_lectura'].includes(role))
}

export function canEditFinanzas(role) {
  return tiene(role, 'fin.editar', () => role === 'admin_general' || role === 'admin_tienda' || role === 'ventas')
}

export function canEditRazones(role) {
  return tiene(role, 'fin.editar_razones', () => role === 'admin_general' || role === 'admin_tienda' || role === 'ventas' || role === 'contabilidad')
}

// V78 — Pendientes tienda <-> fábrica: espejo de pf_es_tienda / pf_es_fabrica /
// pf_puede_ver en Supabase (el servidor valida cada transición).
const PF_TIENDA = ['ventas', 'contabilidad', 'admin_tienda', 'tienda', 'admin_general']
const PF_FABRICA = ['corte', 'bordado', 'sublimado', 'produccion', 'terminado', 'costura', 'admin_fabrica', 'admin_general']

export function pfEsTienda(role) {
  return tiene(role, 'pf.tienda', () => PF_TIENDA.includes(role))
}

// V194 — crear pendientes: tienda siempre; además quien tenga pf.crear (admin_fabrica).
export function canCrearPendienteFabrica(role) {
  return pfEsTienda(role) || tiene(role, 'pf.crear', () => false)
}

export function pfEsFabrica(role) {
  return tiene(role, 'pf.fabrica', () => PF_FABRICA.includes(role))
}

// V97 — antes cualquier rol con sesión (salvo captura_produccion) entraba
// a Pendientes. Los roles de estación ahora están recortados: terminado
// sigue viendo todo (pendientesCompleto), bordado/produccion solo su tipo
// de trabajo (pendientesTipo — ver EstacionPendientesPage.jsx), y
// corte/sublimado ya no tienen nada que ver ahí (no existe un tipo de
// trabajo "Corte"/"Sublimado" en Pendientes). Import perezoso de
// vistasPorRol.js para no crear un ciclo — ese archivo no importa nada de
// aquí.
export function canViewPendientes(role) {
  if (!tiene(role, 'pf.ver', () => !!role && role !== 'captura_produccion')) return false
  if (esRolDeEstacion(role)) {
    const est = estacionDeRol(role)
    return !!(est?.pendientesTipo || est?.pendientesCompleto)
  }
  return true
}

export function canManageTiposPendiente(role) {
  return role === 'admin_general' || role === 'admin_tienda' || role === 'admin_fabrica'
}

// V94 — "Marcar como entregado" (pendientes de cliente, tras recibido_en_tienda):
// espejo de pf_puede_entregar(). V113 — el usuario pidió agregar también el rol
// básico `tienda` (antes excluido a propósito); contabilidad se queda fuera.
export function canMarcarEntregado(role) {
  return tiene(role, 'pf.entregar', () => role === 'ventas' || role === 'admin_tienda' || role === 'admin_general' || role === 'tienda')
}

// V88 — admin_fabrica_lectura: ve todo lo que ve admin_fabrica (Dashboard,
// Estadísticas, Estadísticas de producción, Dashboard/Revisión/Admin de
// producción, Talleros, Pendientes, precios/facturación, etc.), pero no
// puede escribir nada — no está en NINGUNA función de arriba que autorice un
// cambio (confirmar/completar orden, avanzar etapa, editar surtido/bordado,
// aprobar/cerrar semana, guardar catálogos de producción, editar precios,
// confirmar pendientes, anuncios, fotos, notas). Espejo exacto del lado del
// servidor (ver supabase/schema_v88_admin_fabrica_lectura.sql). No entra a
// "Producción" (captura diaria, /produccion/captura): es una pantalla de
// captura pura, sin nada que valga la pena ver de solo lectura ahí.
// V177 — hojas impresas: las ven también admin_fabrica / admin_fabrica_lectura
// aunque les quiten los permisos de producción; las editan quien captura,
// admin_general y admin_fabrica (misma regla que puede_*_hojas_impresas()).
export function canVerHojasImpresas(role) {
  return canCapturarProduccion(role) || canViewProduccionMontos(role) || ['admin_general', 'admin_fabrica', 'admin_fabrica_lectura'].includes(role)
}

// V200 — costura (Carmen; 'produccion' es su rol viejo) solo CONSULTA las hojas
// impresas: verlas y volver a imprimirlas, sin registrar, editar ni quitar.
export function esCosturaConsultaHojas(role) {
  return role === 'costura' || role === 'produccion'
}

export function canConsultarHojasImpresas(role) {
  return canVerHojasImpresas(role) || esCosturaConsultaHojas(role)
}

export function canEditarHojasImpresas(role) {
  return canCapturarProduccion(role) || role === 'admin_general' || role === 'admin_fabrica'
}

export function esFabricaSoloLectura(role) {
  return role === 'admin_fabrica_lectura'
}

// V116 — consulta_tienda: rol de solo lectura sobre tienda (Dashboard +
// detalle + Control rápido, Pendientes, Pedidos Colegio, Talleros,
// Inventario de tienda, Catálogos, PDFs). No aparece en ninguna función
// canManage*/canEdit*/canCreate* de arriba, así que ningún botón de
// escritura se le muestra en ningún módulo — nada más hizo falta este
// helper para el badge del header y el recorte de nav (ver AppLayout.jsx).
export function esConsultaTiendaSoloLectura(role) {
  return role === 'consulta_tienda'
}

// V96 — "Ver como" (V53) se amplía de admin_general a también admin_fabrica,
// para que pueda probar cada estación de piso sin cerrar sesión. Se usa en
// AuthContext.jsx (guardas de setViewAsRole) y AppLayout.jsx (mostrar el
// selector). admin_fabrica solo puede simular los 5 roles de etapa — no
// tiene sentido que "vea como" ventas/contabilidad/tienda, eso es dominio
// de admin_general.
export function puedeVerComoOtroRol(trueRole) {
  return trueRole === 'admin_general' || trueRole === 'admin_fabrica'
}

// V89/V95 — Inventario (artículos por fuera de Microsip): espejo de
// inv_puede_ver()/inv_puede_mover()/inv_puede_editar() en
// supabase/schema_v89_inventario.sql / schema_v95_inventario_roles.sql.
// V89 lo dejó en "modo prueba" (oculto salvo para una cuenta, ver
// isInventarioBetaUser en el historial de git) mientras se probaba; V95 lo
// abrió de verdad por rol, a pedido explícito del usuario:
//   Ver:    admin_general, admin_tienda, admin_fabrica, ventas, tienda.
//   Mover (movimientos, traspasos, conteos): admin_tienda, admin_general,
//     tienda (el rol básico de tienda ya puede "cambiar" el inventario, no
//     solo verlo). admin_fabrica y ventas se quedan en solo lectura.
//   Editar (catálogos: secciones/ubicaciones/motivos/artículos en
//     Administración): admin_tienda, admin_general — a propósito NO
//     incluye a `tienda`, que ya no es un alias de "mover" (antes sí lo
//     era, cuando ambos grupos coincidían).
// El candado real sigue siendo el servidor (RLS en cada policy y RPC) —
// esto solo decide qué se muestra. inv_acceso_beta/inv_tiene_acceso()
// quedan en la base sin uso (no se borraron), por si se necesita algo así
// de nuevo más adelante.
// V116 — consulta_tienda entra en modo ver (nunca mover/editar, ver
// canMoverInventario/canEditarInventario abajo, sin cambio).
export function canViewInventario(role) {
  return tiene(role, 'inv.ver', () => (
    role === 'admin_general' || role === 'admin_tienda' || role === 'admin_fabrica' ||
    role === 'ventas' || role === 'tienda' || role === 'consulta_tienda'
  ))
}

export function canMoverInventario(role) {
  return tiene(role, 'inv.mover', () => role === 'admin_tienda' || role === 'admin_general' || role === 'tienda')
}

export function canEditarInventario(role) {
  return tiene(role, 'inv.editar', () => role === 'admin_tienda' || role === 'admin_general')
}

// V117 — /design (Parte 0 del rediseño visual, branch rediseno-visual): el
// documento original pedía "solo super_admin", rol que no existe en esta
// app — se usa admin_general (el único con acceso total a ambos dominios).
export function canViewDesignSystem(role) {
  return role === 'admin_general'
}

// V125 — única lista de roles que se pueden asignar a una cuenta (Usuarios) y
// editar en "Roles y permisos". 'produccion' (obsoleto, reemplazado por
// 'costura') ya no se ofrece; sigue permitido en la base.
export const ROLES_ASIGNABLES = [
  'ventas', 'contabilidad', 'admin_tienda',
  'corte', 'bordado', 'sublimado', 'terminado', 'costura', 'admin_fabrica', 'admin_fabrica_lectura',
  'captura_produccion',
  'tienda', 'consulta_tienda', 'lectura',
  'chofer',
  'admin_general',
]

export const ROLE_LABELS = {
  ventas: 'Ventas',
  contabilidad: 'Contabilidad',
  admin_tienda: 'Admin (Tienda)',
  corte: 'Corte',
  bordado: 'Bordado',
  sublimado: 'Sublimado',
  produccion: 'Costura (obsoleto — usa "costura")',
  terminado: 'Terminado',
  admin_fabrica: 'Admin (Fábrica)',
  admin_fabrica_lectura: 'Admin (Fábrica) — solo lectura',
  admin_general: 'Administrador general',
  lectura: 'Solo lectura',
  tienda: 'Tienda (básico)',
  captura_produccion: 'Captura de costura',
  costura: 'Costura',
  consulta_tienda: 'Consulta (Tienda) — solo lectura',
  chofer: 'Chofer',
}

// V169 — chofer: su propia pantalla (tareas, órdenes listas para entregar sin
// precios, pendientes tienda ↔ fábrica). Solo entra a esas rutas; ver
// AppLayout.jsx y pages/ChoferHomePage.jsx.
export function esChofer(role) {
  return role === 'chofer'
}
// V185 — + /frisa (surtido de órdenes de Frisa).
export const RUTAS_CHOFER = ['/', '/tareas', '/pendientes', '/frisa', '/manuales', '/procesos']

// V158 — Notas de tienda. Permisos editables en "Roles y permisos"
// (nt.ver / nt.escribir / nt.resolver); el fallback reproduce la siembra
// de schema_v158_notas_tienda.sql por si la tabla aún no carga.
export function canViewNotasTienda(role) {
  return tiene(role, 'nt.ver', () => (
    ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general', 'consulta_tienda', 'lectura'].includes(role)
  ))
}

export function canEscribirNotasTienda(role) {
  return tiene(role, 'nt.escribir', () => (
    ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general'].includes(role)
  ))
}

export function canResolverNotasTienda(role) {
  return tiene(role, 'nt.resolver', () => role === 'admin_tienda' || role === 'admin_general')
}

// V163 — Notas para el personal (segunda pestaña de Notas de tienda).
// np.ver / np.enterado / np.escribir; fallback = siembra de
// schema_v163_notas_para_personal.sql.
export function canViewNotasPersonal(role) {
  return tiene(role, 'np.ver', () => (
    ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general', 'consulta_tienda', 'lectura'].includes(role)
  ))
}

export function canEnteradoNotasPersonal(role) {
  return tiene(role, 'np.enterado', () => ['ventas', 'contabilidad', 'tienda'].includes(role))
}

export function canEscribirNotasPersonal(role) {
  return tiene(role, 'np.escribir', () => role === 'admin_tienda' || role === 'admin_general')
}

// La sección "Notas de tienda" se ve si se puede ver cualquiera de sus dos pestañas.
export function canViewSeccionNotas(role) {
  return canViewNotasTienda(role) || canViewNotasPersonal(role)
}

// V164 — Tareas para el personal. ta.ver / ta.completar / ta.asignar;
// fallback = siembra de schema_v164_tareas.sql.
export function canViewTareas(role) {
  return tiene(role, 'ta.ver', () => (
    ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general', 'consulta_tienda', 'lectura', 'chofer'].includes(role)
  ))
}

export function canCompletarTareas(role) {
  // V166 — también admin_tienda / admin_general.
  // V169 — y chofer.
  return tiene(role, 'ta.completar', () => ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general', 'chofer'].includes(role))
}

export function canAsignarTareas(role) {
  return tiene(role, 'ta.asignar', () => role === 'admin_tienda' || role === 'admin_general')
}

// V167 — marcar impresas varias órdenes en lote: los mismos que reportan la
// impresión (V146). Ver imprimir_lote en schema_v167_lotes_impresion.sql.
export function canImprimirLote(role) {
  return canChangeEtapa(role, 'impresion')
}

// V170 — anotarse tareas propias (las ven solo quien las anota y
// admin_general). Ver schema_v170_tareas_propias.sql.
export function canAnotarTareasPropias(role) {
  // V171 — todos los que completan tareas.
  return tiene(role, 'ta.propias', () => ['ventas', 'contabilidad', 'tienda', 'admin_tienda', 'admin_general', 'chofer'].includes(role))
}

// V196 — Manuales. Leer: cualquiera con sesión (sin permiso). Editar
// (crear/cambiar/eliminar/reordenar): man.editar; fallback = siembra de
// schema_v196_manuales.sql (solo admin_general, el "super_admin" del pedido).
export function canEditarManuales(role) {
  return tiene(role, 'man.editar', () => role === 'admin_general')
}

// V207 — CRM de prospectos. crm.usar = ver y editar todo el CRM;
// crm.importar = subir el CSV del Excel viejo. Fallback = siembra de
// schema_v207_crm_prospectos.sql (se cambia en "Roles y permisos").
export const CRM_ROLES_ACCESO = ['admin_general', 'admin_tienda', 'ventas']
export function canUsarCrm(role) {
  return tiene(role, 'crm.usar', () => CRM_ROLES_ACCESO.includes(role))
}
export function canImportarCrm(role) {
  return tiene(role, 'crm.importar', () => role === 'admin_general')
}

// 2026-11-11 — Demanda diaria en Niveles de Frisa: solo la ven los admins.
export function canVerDemandaFrisa(role) {
  return role === 'admin_general' || role === 'admin_fabrica' || role === 'admin_tienda'
}

// 2026-11-12 — Movimientos de Frisa (pestaña y reporte): solo el administrador general.
export function canVerMovimientosFrisa(role) {
  return role === 'admin_general'
}

// V209 — Inventario de batas de ATR. Fallback = siembra de
// schema_v209_atr_inventario.sql (se cambia en "Roles y permisos").
export function canVerAtr(role) {
  return tiene(role, 'atr.ver', () =>
    ['admin_general', 'admin_fabrica', 'admin_tienda', 'terminado', 'admin_fabrica_lectura', 'contabilidad'].includes(role))
}
export function canEntregarAtr(role) {
  return tiene(role, 'atr.entregar', () => ['admin_general', 'admin_fabrica', 'terminado'].includes(role))
}
export function canCargarAtr(role) {
  return tiene(role, 'atr.cargar', () => ['admin_general', 'admin_fabrica'].includes(role))
}
// V215 — subir/cancelar OC de ATR y crear órdenes de taller desde "Qué nos falta".
export function canOcAtr(role) {
  return tiene(role, 'atr.oc', () => ['admin_general', 'admin_fabrica'].includes(role))
}
// V221 — contabilidad confirma con la factura la entrega de un surtido de ATR.
export function canFacturarAtr(role) {
  return tiene(role, 'atr.facturar', () => ['contabilidad', 'admin_general'].includes(role))
}
// V216 — también contabilidad; quien la tiene crea la orden de taller de ATR
// aunque su rol no cree órdenes normales (atr_crear_orden_taller).
export function canTallerAtr(role) {
  return tiene(role, 'atr.taller', () => ['admin_general', 'admin_fabrica', 'contabilidad'].includes(role))
}

// V224 — subir a bodega las órdenes de ATR terminadas (ahí entran al inventario).
export function canSubirAtr(role) {
  return tiene(role, 'atr.subir', () => ['admin_general', 'admin_fabrica', 'terminado'].includes(role))
}

// V213 — Cotizaciones web (formulario de salperdeportes.com). Solo
// admin_general (el "super_admin" del pedido) y admin_tienda; fijo, sin
// clave en rol_permisos (igual que la política RLS de cotizaciones_web).
export function canVerCotizacionesWeb(role) {
  return role === 'admin_general' || role === 'admin_tienda'
}

// V229 — Caja Chica (información sensible). Un solo permiso, caja.usar,
// que también revisa la base (caja_chica_puede). Fallback = siembra de
// schema_v229_caja_chica.sql; se cambia en "Roles y permisos".
export const CAJA_CHICA_ROLES = ['admin_general']
export function canUsarCajaChica(role) {
  return tiene(role, 'caja.usar', () => CAJA_CHICA_ROLES.includes(role))
}

// V230 — solo vista (caja.ver). Quien captura también ve.
export const CAJA_CHICA_VER_ROLES = ['admin_general', 'admin_fabrica', 'admin_tienda']
export function canVerCajaChica(role) {
  return canUsarCajaChica(role) || tiene(role, 'caja.ver', () => CAJA_CHICA_VER_ROLES.includes(role))
}
