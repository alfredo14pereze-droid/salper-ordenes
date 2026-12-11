import { useEffect, useRef, useState } from 'react'
import { cambioDePrenda, esComprada, marcarComprada, puedeSerComprada } from '../../utils/prendaComprada'
import { GARMENT_COLORS, GARMENT_MANGA_FIJA_SUBLIMACION, GARMENT_OPTIONS_SUBLIMACION, GARMENT_SHORT_KEYS_SUBLIMACION, GARMENT_SIN_ROSTER_SUBLIMACION, GARMENT_TOP_KEYS_SUBLIMACION, ORDER_TYPES_REQUIRING_PANTONE } from '../../lib/constants'
import TelaSelect from './TelaSelect'
import ProductoAutocomplete from './ProductoAutocomplete'
import OrderTelaResumen from './OrderTelaResumen'
import BordadosPrenda from './BordadosPrenda'
import BordadoItemsEditor from './BordadoItemsEditor'
import { esOrdenSimple, procesoDeOrden } from '../../utils/bordadoOrden'
import { FILA_ROSTER_VACIA, filaRosterConDatos } from '../../utils/roster'
import { usePrendasOperaciones } from '../../hooks/usePrendasOperaciones'
import { esHoja, prendaOperacionesDe } from '../../utils/operacionesOrden'

const OTRO_COLOR = '__otro__'

// Editor de las prendas de una orden: cada prenda tiene nombre, color,
// Pantone (solo si el tipo de orden lo requiere — ver constants.js), tela
// (catálogo opcional — ver telas/tela_id/tela_nombre) y una tabla de
// tallas+cantidades con filas que se agregan solas al llenar la última.
//
// Es "controlado": recibe `items` y `onChange`, no tiene estado propio de
// los datos. Así el mismo componente sirve tanto para armar una orden nueva
// (estado en memoria) como para editar una ya creada (se guarda con un
// botón). `telas`/`clienteId` son opcionales: si no se pasan, el selector de
// tela y el autocompletado de producto simplemente no aparecen (una orden
// vieja sin cliente catalogado se sigue viendo y editando sin error).
//
// V39 — solo para sublimación (pedido explícito del usuario, casi siempre
// son las mismas 5 prendas): "Prenda" pasa de texto libre a opciones
// cerradas, "Color" pasa AL REVÉS (de opciones cerradas a texto libre,
// hay demasiados tonos distintos), cuello/manga solo aplican a las 3
// prendas "de arriba" (playera/chamarra/sudadera), y aparece el roster de
// nombres+números (o solo números, para short) — ver GARMENT_TOP_KEYS_SUBLIMACION
// y GARMENT_OPTIONS_SUBLIMACION en utils/constants.js. Los demás tipos de
// orden (escolar, industrial) se quedan exactamente como estaban.
function OrderItemsEditorGeneral({
  items,
  onChange,
  orderTypeKey,
  telas = [],
  onTelaCreated,
  clienteId = null,
  clienteNombre = '',
  productos = [],
  onProductoCreated,
  // V223 — ATR: la talla se elige de una lista fija (las de Microsip) y la
  // cantidad puede ser 0; junto a ella se ve el faltante (size.faltan) como
  // referencia, sin bloquear nada.
  tallasFijas = null,
  cantidadCero = false,
}) {
  const needsPantone = ORDER_TYPES_REQUIRING_PANTONE.includes(orderTypeKey)
  const isSublimacion = orderTypeKey === 'sublimacion'
  // V174 — prenda del catálogo de operaciones: su hoja sale en el PDF interno.
  const prendasOps = usePrendasOperaciones()

  // V43 — "Otro" en Color (solo escolar/industrial, sublimación ya es
  // texto libre desde V39): la lista de colores no siempre alcanza, pero
  // no se puede saber "está en modo Otro" solo con item.color porque
  // arranca vacío en cuanto se elige "Otro" (y '' es indistinguible de
  // "nada elegido todavía") — por eso este set aparte, por id de prenda.
  // Si una prenda YA trae un color que no está en la lista (por ejemplo
  // al editar una orden vieja), se detecta sola sin tener que estar en
  // este set (ver colorIsOtro más abajo).
  const [otroColorIds, setOtroColorIds] = useState(() => new Set())

  function updateItem(index, patch) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function removeItem(index) {
    onChange(items.filter((_, i) => i !== index))
  }

  function addItem() {
    onChange([
      ...items,
      {
        id: crypto.randomUUID(),
        garment: '',
        color: '',
        pantone: '',
        tela_id: '',
        tela_nombre: '',
        foto_url: '',
        lleva_bordado: false,
        bordado_ubicacion: '',
        lleva_bolsas: false,
        manga: '',
        vivos: '',
        cuello: '',
        punos: '',
        logotipos: '',
        numeros: '',
        tiene_roster: false,
        roster: [],
        sizes: [{ talla: '', cantidad: '' }],
      },
    ])
  }

  function updateSize(itemIndex, sizeIndex, patch) {
    const item = items[itemIndex]
    const sizes = item.sizes.map((s, i) => (i === sizeIndex ? { ...s, ...patch } : s))
    updateItem(itemIndex, { sizes })

    // Auto-agregar fila: si la que se acaba de editar es la última y ya
    // quedó completa (talla + cantidad), se agrega una fila vacía nueva
    // sola, sin que haga falta darle "+ Agregar talla". No duplica: una vez
    // que la fila nueva vacía existe, editarla no vuelve a disparar esto
    // hasta que ELLA quede completa (en ese punto ya es la última de nuevo).
    const isLastRow = sizeIndex === sizes.length - 1
    const rowFilled = sizes[sizeIndex].talla.trim() !== '' && Number(sizes[sizeIndex].cantidad) > 0
    if (isLastRow && rowFilled) {
      updateItem(itemIndex, { sizes: [...sizes, { talla: '', cantidad: '' }] })
    }
  }

  function addSize(itemIndex) {
    const item = items[itemIndex]
    updateItem(itemIndex, { sizes: [...item.sizes, { talla: '', cantidad: '' }] })
  }

  function removeSize(itemIndex, sizeIndex) {
    const item = items[itemIndex]
    updateItem(itemIndex, { sizes: item.sizes.filter((_, i) => i !== sizeIndex) })
  }

  // Roster (V39 / V126): lista de talla/nombre/número (o solo talla/número
  // para short) — para equipos, casi siempre llevan nombre y número en la
  // espalda. Vive aparte de "Tallas y cantidades" (esa sigue siendo el
  // total a producir); el roster es el detalle de QUIÉN lleva cuál. Desde
  // V126 siempre se ve en sublimación (sin botón que activar) y se llena
  // con el teclado: Enter pasa al siguiente campo y, en el último, abre una
  // fila nueva con la misma talla (casi siempre vienen agrupados por talla).
  const pendingFocus = useRef(null)
  useEffect(() => {
    if (!pendingFocus.current) return
    const el = document.querySelector(`[data-roster="${pendingFocus.current}"]`)
    pendingFocus.current = null
    el?.focus()
  })

  const rosterRows = (item) => (item.roster && item.roster.length > 0 ? item.roster : [FILA_ROSTER_VACIA])

  function saveRoster(itemIndex, rows) {
    updateItem(itemIndex, { roster: rows, tiene_roster: rows.some(filaRosterConDatos) })
  }

  function removeRosterRow(itemIndex, rowIndex) {
    const rows = rosterRows(items[itemIndex]).filter((_, i) => i !== rowIndex)
    saveRoster(itemIndex, rows.length > 0 ? rows : [{ ...FILA_ROSTER_VACIA }])
  }

  function updateRosterRow(itemIndex, rowIndex, patch) {
    saveRoster(itemIndex, rosterRows(items[itemIndex]).map((r, i) => (i === rowIndex ? { ...r, ...patch } : r)))
  }

  // La talla se escribe a mano pero tiene que ser una de las que ya están en
  // "Tallas y cantidades" de la misma prenda (pedido de V39, "para asegurarnos
  // de que esté bien"): al salir del campo se acomoda a mayúsculas/minúsculas
  // de la talla real, y si no existe se marca en rojo.
  function normalizarTalla(valor, tallasDisponibles) {
    const v = valor.trim()
    return tallasDisponibles.find((t) => t.toLowerCase() === v.toLowerCase()) ?? valor
  }

  function handleRosterKeyDown(e, itemIndex, rowIndex, col, cols) {
    if (e.key !== 'Enter') return
    const rows = rosterRows(items[itemIndex])
    const ci = cols.indexOf(col)
    const esUltimaFila = rowIndex >= rows.length - 1
    // Última fila y vacía: no hay nada más que capturar aquí, así que se deja
    // pasar el Enter (useEnterComoTab lo manda al siguiente campo del formulario).
    if (ci === cols.length - 1 && esUltimaFila && !filaRosterConDatos(rows[rowIndex])) return
    e.preventDefault() // dentro del <form>, Enter mandaría "Crear orden"
    if (ci < cols.length - 1) {
      pendingFocus.current = `${itemIndex}:${rowIndex}:${cols[ci + 1]}`
    } else if (!esUltimaFila) {
      pendingFocus.current = `${itemIndex}:${rowIndex + 1}:${cols[0]}`
    } else {
      saveRoster(itemIndex, [...rows, { ...FILA_ROSTER_VACIA, talla: rows[rowIndex].talla }])
      pendingFocus.current = `${itemIndex}:${rowIndex + 1}:${cols[0]}`
    }
    // Si el campo ya existe (solo se pasa a otro campo), el foco se aplica ya.
    const el = document.querySelector(`[data-roster="${pendingFocus.current}"]`)
    if (el) {
      pendingFocus.current = null
      el.focus()
    }
  }

  // 2026-12-11 — "Detalles de la prenda": abierto si la prenda ya trae algo de
  // eso (al editar o si el catálogo lo llenó), o si se abrió a mano.
  const [detallesManual, setDetallesManual] = useState(() => new Map())
  function capturadosDetalles(item) {
    const campos = ['manga', 'vivos', 'cuello', 'punos', 'logotipos', 'numeros', 'observaciones']
    const n = campos.filter((c) => String(item[c] ?? '').trim()).length
    return n + (typeof item.prenda_operaciones === 'string' && item.prenda_operaciones ? 1 : 0)
  }
  // Prendas de órdenes viejas pueden no traer id: se usa su posición.
  const llaveDetalles = (item) => item.id ?? `i${items.indexOf(item)}`
  function detallesAbierto(item) {
    const k = llaveDetalles(item)
    return detallesManual.has(k) ? detallesManual.get(k) : capturadosDetalles(item) > 0
  }
  function marcarDetalles(item, abierto) {
    if (abierto === detallesAbierto(item)) return
    setDetallesManual((m) => new Map(m).set(llaveDetalles(item), abierto))
  }

  const grandTotal = items.reduce(
    (sum, item) => sum + item.sizes.reduce((s, sz) => s + (Number(sz.cantidad) || 0), 0),
    0
  )

  return (
    <div className="items-editor">
      {items.map((item, itemIndex) => {
        const itemTotal = item.sizes.reduce((s, sz) => s + (Number(sz.cantidad) || 0), 0)
        // Solo aplica dentro de sublimación (fuera de ahí "Prenda" sigue
        // siendo texto libre, así que esto no significa nada).
        const isTopGarment = isSublimacion && GARMENT_TOP_KEYS_SUBLIMACION.includes(item.garment)
        const isShort = isSublimacion && GARMENT_SHORT_KEYS_SUBLIMACION.includes(item.garment)
        const showCuelloManga = !isSublimacion || isTopGarment
        // V126 — el roster se ve siempre en sublimación (menos pantalonera y bandera, que no llevan).
        const showRoster = isSublimacion && !GARMENT_SIN_ROSTER_SUBLIMACION.includes(item.garment)
        const isBandera = isSublimacion && item.garment === 'Bandera'
        const tallasDisponibles = [...new Set(item.sizes.map((s) => s.talla.trim()).filter(Boolean))]
        // V43: "otro" si se eligió a propósito (el set) O si ya trae un
        // color que no está en la lista (orden vieja, o cambió de tipo).
        const colorIsOtro = otroColorIds.has(item.id) || (!!item.color && !GARMENT_COLORS.includes(item.color))

        return (
          <div key={itemIndex} className="item-block">
            <div className="item-block__top">
              <span className="item-block__title">Prenda {itemIndex + 1}</span>
              {items.length > 1 && (
                <button
                  type="button"
                  className="item-block__remove"
                  onClick={() => removeItem(itemIndex)}
                  aria-label="Quitar prenda"
                >
                  ×
                </button>
              )}
            </div>

            {clienteId && (
              <ProductoAutocomplete
                clienteId={clienteId}
                clienteNombre={clienteNombre}
                productos={productos}
                telas={telas}
                item={item}
                onApply={(patch) =>
                  // V183 — un producto del catálogo trae su tela: la prenda vuelve a ser fabricada.
                  updateItem(itemIndex, { ...patch, ...(esComprada(item) ? marcarComprada(false) : {}) })
                }
                onProductoCreated={onProductoCreated}
                canSaveAsProducto={!isSublimacion}
              />
            )}

            {/* V61 — mismo orden que la orden física en papel: Prenda, Color,
                Manga, Vivos, Cuello, Puños, Tela, Logotipos, Números, Tallas.
                2026-12-11: a la vista solo Prenda, Color, Tela, bordado/impresión
                y Tallas; el resto en "Detalles de la prenda" (más abajo). */}
            <div className="item-fields">
              <label>
                Prenda
                {isSublimacion ? (
                  <select
                    className="input"
                    value={item.garment}
                    onChange={(e) => {
                      const garment = e.target.value
                      const cambios = cambioDePrenda(item, garment)
                      // 2026-12-11 — playera con gorro: manga larga por defecto.
                      const manga = GARMENT_MANGA_FIJA_SUBLIMACION[garment]
                      if (manga && !String(item.manga || '').trim()) cambios.manga = manga
                      updateItem(itemIndex, cambios)
                    }}
                  >
                    <option value="">Selecciona…</option>
                    {GARMENT_OPTIONS_SUBLIMACION.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. Playera, Short, Chamarra…"
                    value={item.garment}
                    onChange={(e) => updateItem(itemIndex, cambioDePrenda(item, e.target.value))}
                  />
                )}
              </label>
              {/* V183 — playeras: Fabricada (por defecto) o Comprada. Comprada no
                  lleva tela y no le aparece a corte. */}
              {puedeSerComprada(item.garment) && (
                <div>
                  <span className="field-label" style={{ marginBottom: 6, display: 'block' }}>
                    ¿Se fabrica o se compra?
                  </span>
                  <div className="seg" role="group" aria-label={`¿${item.garment} se fabrica o se compra?`}>
                    <button
                      type="button"
                      className={'seg__btn' + (!esComprada(item) ? ' seg__btn--on' : '')}
                      aria-pressed={!esComprada(item)}
                      onClick={() => updateItem(itemIndex, marcarComprada(false))}
                    >
                      Fabricada
                    </button>
                    <button
                      type="button"
                      className={'seg__btn' + (esComprada(item) ? ' seg__btn--on' : '')}
                      aria-pressed={esComprada(item)}
                      onClick={() => updateItem(itemIndex, marcarComprada(true))}
                    >
                      Comprada
                    </button>
                  </div>
                </div>
              )}
              <label>
                Color
                {isSublimacion ? (
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. Azul cielo, verde bandera oscuro…"
                    value={item.color}
                    onChange={(e) => updateItem(itemIndex, { color: e.target.value })}
                  />
                ) : (
                  <>
                    <select
                      className="input"
                      value={colorIsOtro ? OTRO_COLOR : item.color}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === OTRO_COLOR) {
                          setOtroColorIds((ids) => new Set(ids).add(item.id))
                          updateItem(itemIndex, { color: '' })
                        } else {
                          setOtroColorIds((ids) => {
                            if (!ids.has(item.id)) return ids
                            const next = new Set(ids)
                            next.delete(item.id)
                            return next
                          })
                          updateItem(itemIndex, { color: v })
                        }
                      }}
                    >
                      <option value="">Selecciona…</option>
                      {GARMENT_COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value={OTRO_COLOR}>Otro…</option>
                    </select>
                    {colorIsOtro && (
                      <input
                        type="text"
                        className="input"
                        style={{ marginTop: 6 }}
                        placeholder="Escribe el color"
                        value={item.color}
                        onChange={(e) => updateItem(itemIndex, { color: e.target.value })}
                        autoFocus
                      />
                    )}
                  </>
                )}
              </label>
              {needsPantone && (
                <label>
                  Pantone / especificación
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. PMS 289 C"
                    value={item.pantone}
                    onChange={(e) => updateItem(itemIndex, { pantone: e.target.value })}
                  />
                </label>
              )}
              {/* V47 — pedido explícito: el botón de bolsas se movió de
                  "Detalles de la prenda" a junto a Prenda/Color/Pantone, y
                  pasó de un botón ghost (fácil de pasar por alto) a un
                  selector Sí/No siempre pintado de un color u otro — nunca
                  se ve "vacío", así no se puede dejar sin contestar sin
                  querer. */}
              {isShort && (
                <div>
                  <span className="field-label" style={{ marginBottom: 6, display: 'block' }}>
                    ¿Lleva bolsas?
                  </span>
                  <div className="bolsas-toggle">
                    <button
                      type="button"
                      className={'bolsas-toggle__btn' + (item.lleva_bolsas ? ' bolsas-toggle__btn--si' : '')}
                      onClick={() => updateItem(itemIndex, { lleva_bolsas: true })}
                    >
                      Sí lleva
                    </button>
                    <button
                      type="button"
                      className={'bolsas-toggle__btn' + (!item.lleva_bolsas ? ' bolsas-toggle__btn--no' : '')}
                      onClick={() => updateItem(itemIndex, { lleva_bolsas: false })}
                    >
                      Sin bolsas
                    </button>
                  </div>
                </div>
              )}
              <div>
                <span className="field-label" style={{ marginBottom: 6, display: 'block' }}>
                  Tela{esComprada(item) ? '' : ' *'}
                </span>
              {esComprada(item) ? (
                <p className="template-hint" style={{ margin: 0 }}>Comprada: no usa tela ni pasa por corte.</p>
              ) : (
              <TelaSelect
                telas={telas}
                value={item.tela_id}
                onChange={(telaId, telaNombre) => updateItem(itemIndex, { tela_id: telaId, tela_nombre: telaNombre })}
                onTelaCreated={onTelaCreated}
              />
              )}
              </div>
              {/* Bordado e impresión van junto a Logotipos (pedido explícito:
                  a la vista, no hasta abajo de la prenda). V40: sublimación
                  nunca lleva bordado — los botones ni se ofrecen; si una prenda
                  vieja de sublimación ya tenía lleva_bordado=true, el dato se
                  queda como está, solo deja de poder tocarse desde aquí.
                  V134 — "Lleva impresión" pide foto y dónde va, y le crea a la
                  orden la etapa de impresión (la reporta terminado). */}
              {!isSublimacion && (
                <div>
                  <div className="prenda-marcas">
                    <button
                      type="button"
                      className={item.lleva_bordado ? 'btn btn--secondary btn--small' : 'btn btn--ghost btn--small'}
                      onClick={() => updateItem(itemIndex, { lleva_bordado: !item.lleva_bordado })}
                    >
                      {item.lleva_bordado ? '✓ Lleva bordado' : '¿Lleva bordado?'}
                    </button>
                    <button
                      type="button"
                      className={item.lleva_impresion ? 'btn btn--secondary btn--small' : 'btn btn--ghost btn--small'}
                      onClick={() => updateItem(itemIndex, { lleva_impresion: !item.lleva_impresion })}
                    >
                      {item.lleva_impresion ? '✓ Lleva impresión' : '¿Lleva impresión?'}
                    </button>
                  </div>
                  {item.lleva_bordado && (
                    <BordadosPrenda
                      item={item}
                      onPatch={(fn) => onChange((prev) => prev.map((it, i) => (i === itemIndex ? { ...it, ...fn(it) } : it)))}
                    />
                  )}
                  {item.lleva_impresion && (
                    <BordadosPrenda
                      tipo="impresion"
                      item={item}
                      onPatch={(fn) => onChange((prev) => prev.map((it, i) => (i === itemIndex ? { ...it, ...fn(it) } : it)))}
                    />
                  )}
                </div>
              )}
            </div>

            <div>
              <span className="field-label">Tallas y cantidades</span>
              <div className="sizes-table" style={{ marginTop: 8 }}>
                <div className="sizes-row-header">
                  <span>Talla</span>
                  <span>Cantidad</span>
                  <span />
                </div>
                {item.sizes.map((size, sizeIndex) => (
                  <div key={sizeIndex} className="sizes-row">
                    {tallasFijas ? (
                      <select
                        className="input"
                        value={size.talla}
                        onChange={(e) => updateSize(itemIndex, sizeIndex, { talla: e.target.value })}
                        aria-label="Talla"
                      >
                        <option value="">Talla…</option>
                        {(tallasFijas.includes(size.talla) || !size.talla ? tallasFijas : [size.talla, ...tallasFijas]).map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    ) : (
                    <input
                      type="text"
                      className="input"
                      placeholder={isBandera ? 'Medida, ej. 1 × 1.5 m' : 'Ej. 8, CH, 34…'}
                      value={size.talla}
                      onChange={(e) => updateSize(itemIndex, sizeIndex, { talla: e.target.value })}
                    />
                    )}
                    <div className="sizes-row__cantidad">
                      <input
                        type="number"
                        min={cantidadCero ? '0' : '1'}
                        className="input"
                        placeholder="0"
                        value={size.cantidad}
                        onChange={(e) => updateSize(itemIndex, sizeIndex, { cantidad: e.target.value })}
                        aria-label="Cantidad"
                      />
                      {size.faltan != null && <span className="sizes-row__ref">faltan {Number(size.faltan).toLocaleString('es-MX')}</span>}
                    </div>
                    {item.sizes.length > 1 && (
                      <button
                        type="button"
                        className="sizes-row__remove"
                        onClick={() => removeSize(itemIndex, sizeIndex)}
                        aria-label="Quitar talla"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" className="add-size-btn" style={{ marginTop: 8 }} onClick={() => addSize(itemIndex)}>
                + Agregar talla
              </button>
            </div>

            {showRoster && (() => {
              const rows = rosterRows(item)
              const cols = isShort ? ['talla', 'numero'] : ['talla', 'nombre', 'numero']
              const tallaInvalida = (t) =>
                !!t.trim() && !tallasDisponibles.some((d) => d.toLowerCase() === t.trim().toLowerCase())
              const hayInvalidas = rows.some((r) => tallaInvalida(r.talla))
              return (
                <div className="roster" style={{ marginTop: 12 }}>
                  <div className="roster__titulo">{isShort ? 'Números' : 'Nombres y números'}</div>
                  <div className={'roster-table' + (isShort ? ' roster-table--numero-only' : '')}>
                    <div className={'roster-row-header' + (isShort ? ' roster-row--numero-only' : '')}>
                      <span>Talla</span>
                      {!isShort && <span>Nombre</span>}
                      <span>Número</span>
                      <span />
                    </div>
                    {rows.map((row, rowIndex) => (
                      <div key={rowIndex} className={'roster-row' + (isShort ? ' roster-row--numero-only' : '')}>
                        <input
                          type="text"
                          className={'input' + (tallaInvalida(row.talla) ? ' input--invalid' : '')}
                          placeholder="Talla"
                          value={row.talla}
                          data-roster={`${itemIndex}:${rowIndex}:talla`}
                          aria-invalid={tallaInvalida(row.talla) || undefined}
                          autoComplete="off"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => updateRosterRow(itemIndex, rowIndex, { talla: e.target.value })}
                          onBlur={(e) => {
                            const n = normalizarTalla(e.target.value, tallasDisponibles)
                            if (n !== row.talla) updateRosterRow(itemIndex, rowIndex, { talla: n })
                          }}
                          onKeyDown={(e) => handleRosterKeyDown(e, itemIndex, rowIndex, 'talla', cols)}
                        />
                        {!isShort && (
                          <input
                            type="text"
                            className="input"
                            placeholder="Nombre"
                            value={row.nombre}
                            data-roster={`${itemIndex}:${rowIndex}:nombre`}
                            autoComplete="off"
                            onChange={(e) => updateRosterRow(itemIndex, rowIndex, { nombre: e.target.value })}
                            onKeyDown={(e) => handleRosterKeyDown(e, itemIndex, rowIndex, 'nombre', cols)}
                          />
                        )}
                        <input
                          type="text"
                          className="input"
                          placeholder="Número"
                          value={row.numero}
                          data-roster={`${itemIndex}:${rowIndex}:numero`}
                          autoComplete="off"
                          onChange={(e) => updateRosterRow(itemIndex, rowIndex, { numero: e.target.value })}
                          onKeyDown={(e) => handleRosterKeyDown(e, itemIndex, rowIndex, 'numero', cols)}
                        />
                        {rows.length > 1 ? (
                          <button
                            type="button"
                            className="sizes-row__remove"
                            onClick={() => removeRosterRow(itemIndex, rowIndex)}
                            aria-label={isShort ? 'Quitar número' : 'Quitar nombre y número'}
                          >
                            ×
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    ))}
                  </div>
                  {hayInvalidas && (
                    <p className="form-error" style={{ marginTop: 6 }}>
                      {tallasDisponibles.length === 0
                        ? 'Primero agrega las tallas en «Tallas y cantidades».'
                        : `Esa talla no está en «Tallas y cantidades». Tallas de esta prenda: ${tallasDisponibles.join(', ')}.`}
                    </p>
                  )}
                  <p className="roster__ayuda">
                    Escribe y presiona Enter para pasar al siguiente campo; en el último se abre otra fila.
                  </p>
                </div>
              )
            })()}

            {/* 2026-12-11 — manga, vivos, cuello, puños, logotipos, números,
                observaciones y hoja de operaciones en "Detalles de la prenda";
                se abre solo si la prenda ya trae algo de eso. */}
            <details
              className="form-optional prenda-detalles"
              open={detallesAbierto(item)}
              onToggle={(e) => marcarDetalles(item, e.currentTarget.open)}
            >
              <summary>
                Detalles de la prenda{' '}
                <span className="form-optional__que">
                  · {showCuelloManga ? 'manga, vivos, cuello, puños' : 'vivos, puños'}, logotipos, números
                  {capturadosDetalles(item) > 0 && !detallesAbierto(item) ? ` (${capturadosDetalles(item)} capturado${capturadosDetalles(item) === 1 ? '' : 's'})` : ''}
                </span>
              </summary>
              <div className="form-optional__body">
                <div className="item-fields">
                  {showCuelloManga && (
                  <label>
                    Manga
                    <input
                      type="text"
                      className="input"
                      value={item.manga || ''}
                      onChange={(e) => updateItem(itemIndex, { manga: e.target.value })}
                    />
                  </label>
                  )}
                  <label>
                    Vivos
                    <input
                      type="text"
                      className="input"
                      value={item.vivos || ''}
                      onChange={(e) => updateItem(itemIndex, { vivos: e.target.value })}
                    />
                  </label>
                  {showCuelloManga && (
                  <label>
                    Cuello
                    <input
                      type="text"
                      className="input"
                      value={item.cuello || ''}
                      onChange={(e) => updateItem(itemIndex, { cuello: e.target.value })}
                    />
                  </label>
                  )}
                  <label>
                    Puños
                    <input
                      type="text"
                      className="input"
                      value={item.punos || ''}
                      onChange={(e) => updateItem(itemIndex, { punos: e.target.value })}
                    />
                  </label>
                  <label>
                    Logotipos
                    <input
                      type="text"
                      className="input"
                      value={item.logotipos || ''}
                      onChange={(e) => updateItem(itemIndex, { logotipos: e.target.value })}
                    />
                  </label>
                  <label>
                    Números
                    <input
                      type="text"
                      className="input"
                      value={item.numeros || ''}
                      onChange={(e) => updateItem(itemIndex, { numeros: e.target.value })}
                    />
                  </label>
                  {/* V133 — viene del catálogo de productos (se puede editar o
                      borrar aquí sin tocar el catálogo). Solo se muestra si la
                      prenda la trae, para no agregar un campo vacío a todas. */}
                  {!!item.producto_id && (
                    <label>
                      Observaciones
                      <input
                        type="text"
                        className="input"
                        value={item.observaciones || ''}
                        onChange={(e) => updateItem(itemIndex, { observaciones: e.target.value })}
                      />
                    </label>
                  )}
                  {prendasOps && prendasOps.length > 0 && (() => {
                    const valor = prendaOperacionesDe(item, clienteNombre, prendasOps)
                    const sugerida = typeof item.prenda_operaciones !== 'string' && valor
                    const catalogo = prendasOps.filter((o) => !esHoja(o.valor))
                    const hojas = prendasOps.filter((o) => esHoja(o.valor))
                    return (
                      <label>
                        Operaciones (hoja para fábrica)
                        <select
                          className="input"
                          value={valor}
                          onChange={(e) => updateItem(itemIndex, { prenda_operaciones: e.target.value })}
                        >
                          <option value="">Sin hoja de operaciones</option>
                          {hojas.length > 0 && (
                            <optgroup label="Hojas guardadas">
                              {hojas.map((o) => (
                                <option key={o.valor} value={o.valor}>
                                  {o.etiqueta}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Prenda completa del catálogo">
                            {catalogo.map((o) => (
                              <option key={o.valor} value={o.valor}>
                                {o.etiqueta}
                              </option>
                            ))}
                          </optgroup>
                          {valor && !prendasOps.some((o) => o.valor === valor) && (
                            <option value={valor}>{esHoja(valor) ? 'Hoja guardada' : valor} (ya no existe)</option>
                          )}
                        </select>
                        {sugerida && <span className="template-hint">Sugerida por la prenda y el cliente. Sale en el PDF interno.</span>}
                      </label>
                    )
                  })()}
                </div>
              </div>
            </details>

            <div className="item-block__total">
              Piezas en esta prenda: <b>{itemTotal}</b>
            </div>
          </div>
        )
      })}

      <button type="button" className="add-item-btn" onClick={addItem}>
        + Agregar otra prenda a esta orden
      </button>

      <div className="items-grand-total">
        <span>Total de piezas en la orden</span>
        <b>{grandTotal}</b>
      </div>

      <OrderTelaResumen items={items} />
    </div>
  )
}

// V132 — las órdenes de tipo bordado usan un editor mucho más simple (prenda,
// tallas y bordados con foto). V220 — las de tipo impresión, el mismo editor
// con impresiones. El resto de los tipos sigue igual.
export default function OrderItemsEditor(props) {
  if (esOrdenSimple(props.orderTypeKey)) {
    return <BordadoItemsEditor items={props.items} onChange={props.onChange} proceso={procesoDeOrden(props.orderTypeKey)} />
  }
  return <OrderItemsEditorGeneral {...props} />
}
