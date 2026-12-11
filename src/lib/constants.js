// Estados posibles de una orden, en el orden en que normalmente ocurren.
// Este orden se usa para el stepper visual y para saber qué tan "avanzada"
// va una orden. El estado en sí se guarda como texto (ver
// supabase/schema_v14_bordado_y_reparaciones.sql, columna orders.status con
// CHECK constraint) — si algún día se necesita agregar o quitar un estado,
// hay que actualizar AMBOS lugares (y la lista de p_new_status válidos
// dentro de la función update_order_status).
//
// Cada etapa de producción (confirmación, corte, sublimado, terminado)
// tiene su PROPIA familia de color, y dentro de cada una hay dos tonos: uno
// claro para "entrando a esa etapa" y uno sólido/completo para "esa etapa
// ya terminada" — así se ve de un vistazo no solo EN QUÉ etapa va una orden,
// sino si esa etapa específica ya se cerró o sigue en proceso. "Completado"
// sigue siendo la única etapa en verde (el único juicio real de "bien" en
// el sentido semántico de la marca) — el resto usa ámbar/azul/rosa/morado a
// propósito, nunca rojo (reservado para urgencia de fecha de entrega, ver
// OrderCard). `textColor` es el color de texto que da buen contraste sobre
// `color`.
// Excepción deliberada a la regla de rojo/verde exclusivos (ver arriba):
// a petición explícita del usuario, "Por Confirmar" (recién creada, aún
// sin revisar por fábrica) usa el mismo rojo de urgencia — para que salte
// a la vista qué orden todavía necesita que fábrica la revise.
// V117 — rediseño visual: "Confirmada" SÍ se sacó de esta excepción —
// antes compartía el mismo verde que "Completado", y en el Calendario
// (donde se ven muchas órdenes a la vez, casi todas en estado
// "Confirmada" nada más por haber arrancado) eso pintaba todo de verde y
// daba la impresión falsa de que la producción iba muy bien, cuando
// "confirmada" no significa "terminada". Ahora usa un gris neutro propio
// — ni rojo (no es urgente) ni verde (no está en absoluto terminada) —
// consistente con el resto de etapas intermedias, que tampoco usan
// rojo/verde. El resto de la paleta se probó reemplazar por la tabla
// "Etapas → chip" del nuevo sistema de diseño (rediseño visual, Parte 0),
// pero el usuario pidió conservar estos colores originales — el resto
// del rediseño (tipografía, forma de tarjetas, sidebar, etc.) sí sigue
// aplicándose.
export const STATUSES = [
  { key: 'en_confirmacion', label: 'Por Confirmar', color: '#c7351f', textColor: '#ffffff' },
  { key: 'confirmado', label: 'Confirmada', color: '#64748b', textColor: '#ffffff' },
  // V150 — impresión (la de papel de sublimación y la impresión por prenda):
  // antes no tenían estado propio y la orden se quedaba en el anterior.
  // Familia índigo, sin usar antes. Van aquí porque en sublimación la
  // impresión es el primer paso.
  { key: 'en_impresion', label: 'En impresión', color: '#d3dbfa', textColor: '#16130f' },
  { key: 'impreso', label: 'Impresa', color: '#4a5bd0', textColor: '#ffffff' },
  { key: 'en_corte', label: 'En corte', color: '#bfe3fa', textColor: '#16130f' },
  { key: 'cortado', label: 'Cortado', color: '#1f7dc4', textColor: '#ffffff' },
  { key: 'en_sublimado', label: 'En sublimado', color: '#f8cfe3', textColor: '#16130f' },
  { key: 'sublimado', label: 'Sublimado', color: '#d6488a', textColor: '#ffffff' },
  // Agregados en V23 (etapas paralelas) — "producción" no tenía pareja
  // propia en el flujo lineal viejo; ahora sí, como resumen de un vistazo
  // de la etapa 'produccion' en orden_etapas (ver recompute_order_status
  // en schema_v23_etapas_paralelas.sql). Familia ámbar, sin usar antes en
  // esta lista.
  { key: 'en_produccion', label: 'En costura', color: '#fde6b8', textColor: '#16130f' },
  { key: 'produccion', label: 'Costura terminada', color: '#d98c0a', textColor: '#ffffff' },
  { key: 'en_bordado', label: 'En bordado', color: '#bdeae2', textColor: '#16130f' },
  { key: 'bordado', label: 'Bordado', color: '#158a76', textColor: '#ffffff' },
  { key: 'en_terminado', label: 'En terminado', color: '#ddd0f5', textColor: '#16130f' },
  // 'terminado' = todas las etapas listas, falta entregar: se muestra como
  // "Lista para entregar" (mismo valor en la base, solo cambia el nombre).
  { key: 'terminado', label: 'Lista para entregar', color: '#7c4dc4', textColor: '#ffffff' },
  { key: 'completado', label: 'Entregada', color: '#2f8f4e', textColor: '#ffffff' },
]

export const STATUS_KEYS = STATUSES.map((s) => s.key)

// Para el filtro de estado del Dashboard: en vez de 11 chips (una por cada
// "entrando"/"terminada"), se agrupan por actividad — un chip "Cortado"
// filtra órdenes en "en_corte" O "cortado", así no hay que adivinar en cuál
// de las dos anda una orden para encontrarla. El badge de cada tarjeta
// sigue mostrando el estado exacto (STATUSES arriba) — esto es solo para
// filtrar, no cambia lo que se guarda ni lo que se muestra por orden.
export const STATUS_GROUPS = [
  { key: 'confirmado', label: 'Confirmación', keys: ['en_confirmacion', 'confirmado'] },
  { key: 'impresion', label: 'Impresión', keys: ['en_impresion', 'impreso'] },
  { key: 'cortado', label: 'Cortado', keys: ['en_corte', 'cortado'] },
  { key: 'sublimado', label: 'Sublimado', keys: ['en_sublimado', 'sublimado'] },
  { key: 'produccion', label: 'Costura', keys: ['en_produccion', 'produccion'] },
  { key: 'bordado', label: 'Bordado', keys: ['en_bordado', 'bordado'] },
  { key: 'terminado', label: 'En terminado', keys: ['en_terminado'] },
  // Chip propio para encontrar rápido lo que ya se puede entregar.
  { key: 'lista_entregar', label: 'Lista para entregar', keys: ['terminado'] },
  { key: 'completado', label: 'Entregada', keys: ['completado'] },
]

// Etapas paralelas (V23, ver supabase/schema_v23_etapas_paralelas.sql) —
// cada orden tiene una fila por etapa aplicable a su tipo en la tabla
// orden_etapas, independiente de orders.status. El nombre de cada etapa
// coincide 1:1 con el rol de fábrica dueño (rol 'corte' -> etapa 'corte',
// etc.), así que no hace falta un mapeo aparte para permisos — ver
// canChangeEtapa en utils/permissions.js.
// V120 — 'impresion' (solo órdenes de sublimación, va antes de sublimado)
// es la excepción al 1:1: la reporta el rol 'sublimado', y la etapa
// 'sublimado' la reporta el rol 'sublimado' (V131; antes 'corte').
export const ETAPA_LABELS = {
  impresion: 'Impresión',
  corte: 'Corte',
  sublimado: 'Sublimado',
  produccion: 'Costura',
  bordado: 'Bordado',
  // V134 — impresión de una prenda escolar/industrial ("Lleva impresión"); la
  // reporta terminado. No es la 'impresion' de sublimación (nunca coinciden
  // en la misma orden, por eso comparten etiqueta).
  impresion_prenda: 'Impresión',
  terminado: 'Terminado',
  // V155 — etapas de los productos de Frisa; las reporta costura.
  descosido: 'Descosido',
  reflejante: 'Reflejante',
}

// V136 — etapas que se pueden poner en la plantilla de un tipo de orden, en
// el orden en que se recorren. 'bordado' no está: se decide por orden
// ("¿Lleva bordado?"), no por tipo.
export const ETAPAS_PLANTILLA_OPTIONS = [
  { key: 'impresion', label: 'Impresión de sublimación' },
  { key: 'sublimado', label: 'Sublimado' },
  { key: 'corte', label: 'Corte' },
  { key: 'produccion', label: 'Costura' },
  { key: 'terminado', label: 'Terminado' },
]
export const ETAPAS_PLANTILLA_DEFAULT = ['corte', 'produccion', 'terminado']

// V135/V136 — las órdenes de "Venta Mostrador" son producción para la tienda
// propia: su cliente siempre es "Salper" (el servidor lo fuerza también).
export const TIPO_VENTA_MOSTRADOR = 'venta_mostrador'
export const CLIENTE_SALPER_NOMBRE = 'Salper'

// V143 — órdenes de "Maquila" (servicio a clientes externos): sus etapas no
// salen de la plantilla del tipo sino de los procesos del producto del
// cliente. Mismas claves que las etapas; van en el orden del flujo.
export const TIPO_MAQUILA = 'maquila'
export const PROCESOS_MAQUILA_OPTIONS = [
  { key: 'sublimado', label: 'Sublimado' },
  { key: 'corte', label: 'Corte' },
  { key: 'produccion', label: 'Costura' },
  { key: 'bordado', label: 'Bordado' },
  { key: 'terminado', label: 'Terminado' },
]

// V155 — órdenes de Frisa: sin cliente del catálogo (el cliente es "Frisa"),
// sin precio, y sus etapas son la secuencia del producto de Frisa, en el
// orden guardado. Mismas claves que procesos_catalogo (ver
// schema_v155_frisa_productos.sql); "impresion" es la etapa
// 'impresion_prenda' y "costura" la etapa 'produccion'.
export const TIPO_FRISA = 'frisa'
export const CLIENTE_FRISA_NOMBRE = 'Frisa'
export const PROCESOS_FRISA_OPTIONS = [
  { key: 'descosido', label: 'Descosido', etapa: 'descosido' },
  { key: 'corte', label: 'Corte', etapa: 'corte' },
  { key: 'sublimado', label: 'Sublimado', etapa: 'sublimado' },
  { key: 'costura', label: 'Costura', etapa: 'produccion' },
  { key: 'reflejante', label: 'Reflejante', etapa: 'reflejante' },
  { key: 'bordado', label: 'Bordado', etapa: 'bordado' },
  { key: 'impresion', label: 'Impresión', etapa: 'impresion_prenda' },
  { key: 'terminado', label: 'Terminado', etapa: 'terminado' },
]

// V157 — etapas que un administrador puede ponerle a una orden ("Editar
// etapas"), en el orden habitual del flujo. Las dos "impresión" se distinguen.
export const ETAPAS_ORDEN_OPTIONS = [
  { key: 'impresion', label: 'Impresión de sublimación' },
  { key: 'sublimado', label: 'Sublimado' },
  { key: 'descosido', label: 'Descosido' },
  { key: 'corte', label: 'Corte' },
  { key: 'produccion', label: 'Costura' },
  { key: 'reflejante', label: 'Reflejante' },
  { key: 'bordado', label: 'Bordado' },
  { key: 'impresion_prenda', label: 'Impresión (prenda)' },
  { key: 'terminado', label: 'Terminado' },
]

export const ETAPA_ESTADO_LABELS = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completado: 'Entregada',
}

// Colores del estado de una etapa individual (para el badge en
// OrderEtapasCard) — neutral/ámbar/verde, mismo criterio de "rojo/verde
// solo para urgencia/completado" que el resto de la app.
export const ETAPA_ESTADO_COLORS = {
  pendiente: { color: '#e5e1d8', textColor: '#16130f' },
  en_proceso: { color: '#fde6b8', textColor: '#16130f' },
  completado: { color: '#2f8f4e', textColor: '#ffffff' },
}

// Estados del módulo "Pedidos a Proveedor" (ver
// schema_v18_pedidos_tienda.sql) — módulo independiente del flujo de
// órdenes de producción, pero reusa la misma paleta ya aprobada en vez
// de inventar colores nuevos: "pedido" en el mismo ámbar claro de
// "recién creado", "recibido" en el mismo azul de una etapa intermedia
// ya alcanzada, "verificado" en verde (mismo significado que
// "Completado" — cerró bien) y "con_problema" en rojo (mismo
// significado que "Atrasada" — necesita atención).
export const PEDIDO_TIENDA_ESTADOS = [
  { key: 'pedido', label: 'Pedido', color: '#f5d38a', textColor: '#16130f' },
  { key: 'recibido', label: 'Recibido', color: '#1f7dc4', textColor: '#ffffff' },
  { key: 'verificado', label: 'Verificado', color: '#2f8f4e', textColor: '#ffffff' },
  { key: 'con_problema', label: 'Con problema', color: '#c7351f', textColor: '#ffffff' },
]

export const DEFAULT_ORDER_TYPE_COLOR = '#e8720c'

// Colores predefinidos para las prendas de una orden (ver OrderItemsEditor).
// Lista fija por ahora — si más adelante se necesita que cualquiera pueda
// agregar colores nuevos sin pedírselo a un programador, se puede migrar a
// una tabla en Supabase igual que order_types.
export const GARMENT_COLORS = [
  'Blanco',
  'Negro',
  'Gris',
  'Azul marino',
  'Azul rey',
  'Rojo',
  'Verde bandera',
  'Amarillo',
  'Naranja',
  'Vino',
]

// Tipos de orden cuyas prendas necesitan especificar el Pantone exacto
// (ej. sublimación). El resto de los tipos solo piden el color general.
export const ORDER_TYPES_REQUIRING_PANTONE = ['sublimacion']

// V45 — categorías fijas de cliente (independientes de order_types, que es
// una tabla dinámica donde se pueden agregar tipos nuevos). Un cliente
// puede tener 0, 1, 2 o las 3 a la vez (ej. una fábrica "industrial" que
// también pide playeras sublimadas de vez en cuando) — ver
// clientes.tipo_orden en schema_v45_categorias_cliente.sql. Coinciden a
// propósito con los `key` sembrados desde el arranque (schema_v5_folios.sql)
// para que "cliente de tipo X" y "orden de tipo X" filtren con el mismo
// valor.
export const CLIENTE_TIPO_ORDEN_OPTIONS = [
  { key: 'escolar', label: 'Escolar' },
  { key: 'industrial', label: 'Industrial' },
  { key: 'sublimacion', label: 'Sublimación' },
  // V143 — cliente externo al que se le maquila (ver utils/maquila.js).
  { key: 'maquila', label: 'Maquila' },
]

// V39 — en sublimación casi siempre son las mismas 5 prendas: cerrado en
// vez de texto libre (evita variaciones tipo "playera"/"Playera "/"jersey"
// para lo mismo, pedido explícito del usuario). Los demás tipos de orden
// (escolar, industrial) se quedan con el campo de texto libre de siempre
// — ver isSublimacion en OrderItemsEditor.jsx.
export const GARMENT_OPTIONS_SUBLIMACION = [
  'Playera',
  'Playera dama',
  'Playera caballero',
  'Playera infantil',
  'Camisola abierta',
  'Camisola cerrada',
  'Short',
  'Falda short',
  'Chamarra',
  'Sudadera',
  'Pantalonera',
  // 2026-12-11 — playera con gorro: prenda de arriba (nombres y números),
  // manga larga (se llena sola al escogerla) y sin bolsa.
  'Playera con gorro',
  // 2026-10-24 — banderas: sin cuello/manga ni nombres y números; en
  // "Tallas y cantidades" se escribe la medida (ej. 1 × 1.5 m).
  'Bandera',
]

// Prendas que se capturan como el short: solo números (sin nombre) y la
// pregunta "¿Lleva bolsas?". La falda short (2026-10-09) va aquí.
export const GARMENT_SHORT_KEYS_SUBLIMACION = ['Short', 'Falda short']

// Prendas de sublimación que no llevan lista de nombres y números.
export const GARMENT_SIN_ROSTER_SUBLIMACION = ['Pantalonera', 'Bandera']

// De esas 5, solo estas 3 llevan cuello y manga ("las de arriba") — short
// y pantalonera no. Short (y solo short) además lleva su propia lista de
// números sin nombre — ver GARMENT_TOP_KEYS_SUBLIMACION/roster en
// OrderItemsEditor.jsx.
// Las camisolas y las playeras dama/caballero/infantil (2026-10-08) son
// prenda de arriba: llevan nombres y números.
export const GARMENT_TOP_KEYS_SUBLIMACION = [
  'Playera',
  'Playera dama',
  'Playera caballero',
  'Playera infantil',
  'Camisola abierta',
  'Camisola cerrada',
  'Chamarra',
  'Sudadera',
  'Playera con gorro',
]

// Prendas de sublimación con manga ya definida: al escogerlas, el campo Manga
// se llena solo (si está vacío). Se puede cambiar a mano.
export const GARMENT_MANGA_FIJA_SUBLIMACION = { 'Playera con gorro': 'Larga' }
