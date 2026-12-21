import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, useLocation } from 'react-router-dom'
import { cerrarSesion } from '../../lib/rutas'
import ErrorBoundary from '../common/ErrorBoundary'
import Logo from './Logo'
import BuscadorGlobal from './BuscadorGlobal'
import ChatWidget from '../chat/ChatWidget'
import { useAuth } from '../../contexts/AuthContext'
import { useEnterComoTab } from '../../hooks/useEnterComoTab'
import {
  canCreateOrder,
  canViewCatalogos,
  canManageUsers,
  canViewDesignSystem,
  canViewPedidosColegio,
  canViewSeccionFrisa,
  canViewTalleros,
  isCapturaProduccion,
  canCapturarProduccion,
  canViewProduccionMontos, canViewKpisTablero, canVerOperacionesProduccion, canUsarCotizador, esCosturaConsultaHojas,
  canVerRankingProduccion,
  canViewPedidosTienda,
  canViewEstadisticas,
  canViewPendientes,
  canViewSeccionNotas,
  canViewTareas,
  canUsarCrm,
  canDeliverOrder,
  canViewFinanzas,
  canViewInventario,
  canRegistrarEntradaTela,
  canGestionarConsumosPrenda,
  hasRestrictedNav,
  isTiendaBasica,
  esConsultaTiendaSoloLectura,
  puedeVerComoOtroRol,
  FABRICA_ETAPA_ROLES,
  ROLE_LABELS,
  esChofer,
  RUTAS_CHOFER, canVerAtr, canVerCotizacionesWeb, canVerCajaChica } from '../../utils/permissions'
import { esRolDeEstacion } from '../../config/vistasPorRol'
import { PEDIDOS_PROVEEDOR_HABILITADO } from '../../utils/featureFlags'
import useCrmContador from '../crm/useCrmContador'
import useCotizacionesNuevas from '../cotizaciones/useCotizacionesNuevas'

// V34: el nav pasó de barra horizontal arriba a menú lateral (pedido
// explícito del usuario — con tantas secciones, la barra de arriba se
// empezaba a amontonar). "Órdenes pasadas", "Control rápido" y "Resumen"
// ya no viven aquí — se movieron a ser botones dentro del propio
// Dashboard (ver DashboardPage.jsx) para dejar el menú más corto todavía.
// "Estadísticas" (V35) empezó ahí también, pero V36 la subió a su propia
// pestaña aquí — el usuario la quiso separada, no como botón, y visible
// solo para los 3 roles admin_* (ver canViewEstadisticas).
//
// En celular el sidebar se esconde fuera de la pantalla (ver
// .app-sidebar en index.css) y se abre con el botón de hamburguesa de
// la barra superior — `sidebarOpen` controla eso; se cierra solo al
// navegar (onClick en cada link) o al tocar el overlay oscuro detrás.
// V53 — orden fijo de opciones para "Ver como" (mismos roles que
// ROLE_LABELS, sin admin_general: ese es "mi vista", no una opción de
// disfraz).
const VIEW_AS_ROLES = [
  'ventas',
  'contabilidad',
  'admin_tienda',
  'corte',
  'bordado',
  'sublimado',
  'costura',
  'terminado',
  'admin_fabrica',
  'admin_fabrica_lectura',
  'lectura',
  'tienda',
  'captura_produccion',
  'consulta_tienda',
  'chofer',
]

export default function AppLayout({ children }) {
  const { user, profile, role, trueRole, viewAsRole, setViewAsRole, signOut } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  useEnterComoTab() // V127 — Enter avanza de campo en los formularios
  // CRM Parte 2 — seguimientos vencidos + de hoy del usuario, junto a "CRM".
  const crmPendientes = useCrmContador(canUsarCrm(role) ? user?.id : null)
  // V213 — cotizaciones web en estado "nueva" (admin_general / admin_tienda).
  const cotizacionesNuevas = useCotizacionesNuevas(canVerCotizacionesWeb(role))
  // Los 5 roles de etapa de fábrica (corte/bordado/sublimado/producción/
  // terminado) solo necesitan Dashboard + Resumen para hacer su trabajo —
  // ver hasRestrictedNav en utils/permissions.js. admin_fabrica sigue
  // viendo todo.
  const restricted = hasRestrictedNav(role)
  // V30 — rol 'tienda': todavía más angosto, solo Dashboard + Pendientes
  // ("que no le aparezca nada más", pedido explícito del usuario). No se
  // combina con `restricted` porque las formas no coinciden (ver
  // isTiendaBasica en utils/permissions.js).
  const tiendaBasica = isTiendaBasica(role)
  // V116 — consulta_tienda (solo lectura de tienda): menú recortado al
  // allow-list exacto de la Parte 1B — ni Calendario ni Anuncios están en
  // esa lista (aunque ambos son de lectura abierta para cualquier sesión),
  // así que se excluyen aquí a propósito para que el menú coincida con la
  // tabla que confirmó el usuario.
  const soloConsultaTienda = esConsultaTiendaSoloLectura(role)
  // V117 — rediseño visual (branch rediseno-visual): "Dónde aplicar" del
  // documento ya cubrió Dashboard, detalle de orden y formularios uno por
  // uno (con overrides CSS específicos para cada pantalla); este último
  // paso ("resto de módulos") prende el shell nuevo para TODAS las rutas
  // — los overrides ya escritos son sobre clases muy compartidas
  // (.card/.btn*/.input/.chip*/.badge*/.order-filters*/.simple-table/
  // sidebar/topbar/bottomnav), así que la mayoría de pantallas ya heredan
  // el look nuevo solo con esto. Las vistas de estación (esEstacion, más
  // abajo) y el shell de "Ver como" no se tocan — siguen su propio layout
  // mínimo de siempre.
  const useRediseno = true
  // V66 — Juanis (captura_produccion): solo Dashboard (consultar órdenes) y,
  // desde la Fase 3, la pantalla de captura. V111 amplía la lista blanca:
  // Anuncios (solo lectura), Control rápido, e Inventario de tela (solo
  // entradas). Nada más en el menú.
  const soloCaptura = isCapturaProduccion(role)
  const RUTAS_CAPTURA = ['/', '/anuncios', '/control-rapido', '/inventario-tela', '/manuales', '/procesos']
  // V96 — los 5 roles de etapa de fábrica (o admin_fabrica "viendo como"
  // uno de ellos) no llevan sidebar ni chat — vista de estación, mínima
  // de verdad. Usa `role` (el efectivo), no `trueRole`, a propósito: así
  // admin_fabrica ve exactamente el mismo shell que vería ese rol.
  const esEstacion = esRolDeEstacion(role)
  // V169 — chofer: el mismo shell mínimo, con Inicio / Tareas / Pendientes, y
  // cualquier otra ruta lo regresa a su inicio (ahí no hay precios).
  const chofer = esChofer(role)
  // V96 — "Ver como" (V53) ya no es exclusivo de admin_general: admin_fabrica
  // también lo tiene, pero solo para probar los 5 roles de etapa (no
  // ventas/contabilidad/etc., eso es dominio de admin_general).
  const opcionesVerComo = trueRole === 'admin_fabrica' ? FABRICA_ETAPA_ROLES : VIEW_AS_ROLES

  const navItems = [
    { to: '/', label: 'Dashboard', end: true, show: true },
    { to: '/nueva', label: 'Nueva orden', show: canCreateOrder(role) },
    // 2026-11-08: Frisa arriba (pedido de Alfredo).
    { to: '/frisa', label: 'Frisa', show: canViewSeccionFrisa(role) },
    // V209 — inventario y órdenes de compra de ATR (atr.ver). 2026-12-21: se llama «ATR» y va abajo de Frisa.
    { to: '/atr', label: 'ATR', show: canVerAtr(role) },
    { to: '/estadisticas', label: 'Estadísticas', show: canViewEstadisticas(role) },
    // V72 — estadísticas de producción (admin_general / admin_fabrica).
    { to: '/estadisticas-produccion', label: 'Estadísticas de producción', show: canViewProduccionMontos(role) },
    // KPIs Fase 1 — Tablero general de KPIs (solo admin_general).
    { to: '/kpis/tablero', label: 'Tablero KPIs', show: canViewKpisTablero(role) },
    { to: '/calendario', label: 'Calendario', show: !restricted && !tiendaBasica && !soloConsultaTienda },
    // V78 — pendientes tienda <-> fábrica: los roles de fábrica también lo ven.
    { to: '/pendientes', label: 'Pendientes', show: canViewPendientes(role) },
    // V158 — notas del personal de tienda (faltantes, notas del día, errores).
    // V163 — con dos pestañas: del personal y para el personal.
    { to: '/notas-tienda', label: 'Notas de tienda', show: canViewSeccionNotas(role) },
    // V164 — tareas que los administrativos le asignan al personal.
    { to: '/tareas', label: 'Tareas', show: canViewTareas(role) },
    // V207 — CRM de prospectos (crm.usar: ventas, admin_tienda, admin_general).
    { to: '/crm', label: 'CRM', show: canUsarCrm(role), contador: crmPendientes },
    // V213 — solicitudes del formulario de la página pública.
    { to: '/cotizaciones-web', label: 'Cotizaciones web', show: canVerCotizacionesWeb(role), contador: cotizacionesNuevas },
    // V229 — efectivo: movimientos y arqueo (caja.usar captura; caja.ver solo mira).
    { to: '/caja-chica', label: 'Caja Chica', icono: '💵', show: canVerCajaChica(role) },
    // V196 — manuales de cada proceso: todos los roles los leen.
    { to: '/manuales', label: 'Manuales', show: true },
    // Manual de Procesos (solo lectura, todos los roles). Contenido en src/data/manualesProcesos.js.
    { to: '/procesos', label: 'Manual Procesos', icono: '📖', show: true },
    // Entrega masiva: marcar varias órdenes como entregadas a la vez (permiso orden.entregar).
    { to: '/entregas', label: 'Entrega masiva', show: canDeliverOrder(role) },
    // V176 — pedidos de clientes (varias órdenes, un anticipo, abonos y factura).
    { to: '/pedidos', label: 'Pedidos', show: canViewFinanzas(role) },
    // V24 — de solo lectura para todos, invitados incluidos; le faltaba
    // aparecer en el menú (antes solo se llegaba por URL directa).
    { to: '/control-rapido', label: 'Control rápido', show: true },
    // V111 — antes oculto para los 5 roles de estación (V22); ahora lo
    // ven de solo lectura (canManageAnnouncements ya los excluye de
    // publicar/borrar).
    { to: '/anuncios', label: 'Anuncios', show: !tiendaBasica && !soloConsultaTienda },
    // Módulo independiente de órdenes, sin modo invitado — solo aparece
    // con sesión (ver canViewPedidosTienda). V31: apagado en producción
    // por ahora (PEDIDOS_PROVEEDOR_HABILITADO) — sigue completo en la
    // rama `dev`.
    {
      to: '/pedidos-proveedor',
      label: 'Pedidos a Proveedor',
      show: PEDIDOS_PROVEEDOR_HABILITADO && !restricted && !tiendaBasica && !soloConsultaTienda && canViewPedidosTienda(role),
    },
    // V68 — captura de producción (Juanis + admin_general/admin_fabrica).
    { to: '/produccion/captura', label: 'Producción', show: canCapturarProduccion(role) },
    // V69 — revisión/aprobación semanal (con montos: solo admin_general/admin_fabrica).
    { to: '/produccion/revision', label: 'Revisión producción', show: canViewProduccionMontos(role) },
    // V70 — dashboard/imprimibles y administración de catálogos de producción.
    // V103 — también captura_produccion (Juanis), ver ranking/valor generado.
    { to: '/produccion/dashboard', label: 'Dashboard producción', show: canVerRankingProduccion(role) },
    { to: '/produccion/admin', label: 'Admin producción', show: canViewProduccionMontos(role) },
    // 2026-10-21 — catálogo de operaciones de solo consulta (Juanis). Los admins
    // ya lo tienen, editable, en Admin producción.
    { to: '/produccion/operaciones', label: 'Operaciones', show: canVerOperacionesProduccion(role) && !canViewProduccionMontos(role) },
    // Cotizador de destajo (solo admin_general / admin_fabrica).
    { to: '/cotizador', label: 'Cotizador', show: canUsarCotizador(role) },
    // V63 — visible también para fábrica (ver canViewTalleros).
    { to: '/talleros', label: 'Talleros', show: canViewTalleros(role) },
    // V95 — Inventario ya abierto por rol (ver canViewInventario).
    { to: '/inventario', label: 'Inventario', show: canViewInventario(role) },
    // V100 — Entrada/Ajuste de tela, admin_fabrica/admin_general.
    // V111 — también captura_produccion (Juanis), solo para entradas —
    // dentro de la pantalla se le oculta "Ajuste" (ver InventarioTelaPage.jsx).
    { to: '/inventario-tela', label: 'Inventario de tela', show: canRegistrarEntradaTela(role) },
    // V101 — rendimientos de tela por prenda, exclusivo admin_fabrica/admin_general.
    { to: '/consumos-prenda', label: 'Consumos por prenda', show: canGestionarConsumosPrenda(role) },
    { to: '/catalogos', label: 'Catálogos', show: canViewCatalogos(role) },
    // V57 — beta oculta: solo admin_general. V116 — también consulta_tienda,
    // de solo lectura (ver canViewPedidosColegio).
    { to: '/pedidos-colegio', label: 'Pedidos Colegio', show: canViewPedidosColegio(role) },
    { to: '/usuarios', label: 'Usuarios', show: canManageUsers(role) },
    // V125 — qué puede hacer cada rol (editable), solo admin_general.
    { to: '/roles-permisos', label: 'Roles y permisos', show: canManageUsers(role) },
    // V117 — Parte 0 del rediseño visual (branch rediseno-visual): solo
    // admin_general, mientras se espera su visto bueno (ver canViewDesignSystem).
    { to: '/design', label: 'Sistema de diseño', show: canViewDesignSystem(role) },
  ]

  // Buscador global: cada grupo, solo si el rol puede ver ese módulo. Las
  // estaciones y el chofer usan otro shell y no lo llevan (ver abajo).
  const gruposBuscador = [
    'ordenes',
    ...(canViewPedidosColegio(role) ? ['colegio'] : []),
    ...(canViewPendientes(role) ? ['pendientes'] : []),
  ]

  function closeSidebar() {
    setSidebarOpen(false)
  }

  // V122 — en celular la lista del menú hace scroll por dentro (ver
  // .app-nav en index.css): al abrirlo, que la opción activa quede a la
  // vista aunque haya muchas (admin).
  useEffect(() => {
    if (!sidebarOpen) return
    document.querySelector('.app-sidebar .app-nav__link--active')?.scrollIntoView({ block: 'nearest' })
  }, [sidebarOpen])

  // V96/V97 — shell mínimo para las vistas de estación: sin sidebar
  // completo ni ChatWidget, pero SÍ con 2 links ("Órdenes" y "Pendientes"
  // — este último ya era parte de su trabajo desde V78) para no dejar a
  // alguien varado en una pantalla sin forma de volver a la lista de
  // órdenes. El banner de "Ver como" se conserva — es la única forma de
  // que admin_fabrica regrese a su vista completa mientras prueba una
  // estación.
  if (esEstacion || chofer) {
    const links = chofer
      ? [
          { to: '/', label: 'Inicio', end: true },
          { to: '/tareas', label: 'Tareas' },
          { to: '/pendientes', label: 'Pendientes' },
          // V185 — Leo surte las órdenes de Frisa (solo si su rol puede ver Frisa).
          ...(canViewSeccionFrisa(role) ? [{ to: '/frisa', label: 'Surtido Frisa' }] : []),
          { to: '/manuales', label: 'Manuales' },
          { to: '/procesos', label: '📖 Procesos' },
        ]
      : [
          { to: '/', label: 'Órdenes', end: true },
          ...(canViewPendientes(role) ? [{ to: '/pendientes', label: 'Pendientes' }] : []),
          // 2026-11-09 — Jackie y Adriana (terminado) suben a bodega y reciben la playera lisa de Frisa.
          ...(canViewSeccionFrisa(role) ? [{ to: '/frisa', label: 'Frisa' }] : []),
          // V209 — terminado registra entregas de batas a ATR.
          ...(canVerAtr(role) ? [{ to: '/atr', label: 'ATR' }] : []),
          // V200 — costura consulta las hojas de operaciones impresas.
          ...(esCosturaConsultaHojas(role) ? [{ to: '/hojas-impresas', label: 'Hojas impresas' }] : []),
          { to: '/manuales', label: 'Manuales' },
          { to: '/procesos', label: '📖 Procesos' },
        ]
    const rutaPermitida = !chofer || RUTAS_CHOFER.some((r) => location.pathname === r || (r !== '/' && location.pathname.startsWith(r + '/')))
    return (
      <div className={'app-shell app-shell--estacion' + (useRediseno ? ' design-root' : '')}>
        <div className="app-topbar app-topbar--estacion">
          <Logo />
          <EstacionNav pathname={location.pathname}>
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => 'estacion-nav__link' + (isActive ? ' estacion-nav__link--active' : '')}>
                {l.label}
              </NavLink>
            ))}
          </EstacionNav>
          {user && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => cerrarSesion(signOut)}>
              Cerrar sesión
            </button>
          )}
        </div>
        <main className="app-main">
          {viewAsRole && (
            <div className="view-as-banner">
              Viendo como <strong>{ROLE_LABELS[viewAsRole] || viewAsRole}</strong> — así es como se ve el sistema para ese rol.
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setViewAsRole(null)}>
                Volver a mi vista
              </button>
            </div>
          )}
          <ErrorBoundary key={location.pathname}>{rutaPermitida ? children : <Navigate to="/" replace />}</ErrorBoundary>
        </main>
      </div>
    )
  }

  return (
    <div className={'app-shell' + (useRediseno ? ' design-root' : '')}>
      {/* Barra superior — solo visible en celular (ver @media en
          index.css); en escritorio el sidebar ya está siempre abierto. */}
      <div className="app-topbar">
        <button
          type="button"
          className="app-topbar__menu-btn"
          onClick={() => setSidebarOpen(true)}
          aria-label="Abrir menú"
        >
          ☰
        </button>
        <Logo />
        {soloConsultaTienda && <span className="badge badge--outline app-header__readonly-badge">Solo lectura</span>}
      </div>

      {sidebarOpen && <div className="app-sidebar-overlay" onClick={closeSidebar} />}

      <aside className={'app-sidebar' + (sidebarOpen ? ' app-sidebar--open' : '')}>
        <div className="app-sidebar__brand">
          <Logo />
          <span className="app-header__subtitle">Sistema Operativo</span>
        </div>

        <nav className="app-nav">
          {navItems
            .filter((item) => item.show && (!soloCaptura || RUTAS_CAPTURA.includes(item.to) || item.to.startsWith('/produccion')))
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={closeSidebar}
                className={({ isActive }) => 'app-nav__link' + (isActive ? ' app-nav__link--active' : '')}
              >
                {item.icono && <span className="app-nav__icono" aria-hidden="true">{item.icono} </span>}
                {item.label}
                {item.contador > 0 && (
                  <span className="app-nav__contador" aria-label={`${item.contador} pendientes`}>
                    {item.contador}
                  </span>
                )}
              </NavLink>
            ))}
        </nav>

        <div className="app-sidebar__user">
          {/* V53/V96 — "Ver como": admin_general (cualquier rol) y
              admin_fabrica (solo las 5 estaciones — ver opcionesVerComo).
              Usa trueRole, no `role` — si ya se está viendo como otro rol,
              el selector debe seguir apareciendo para poder regresar o
              cambiar a un tercero. Solo cambia qué se ve en pantalla — el
              servidor sigue validando el rol real en cada RPC. */}
          {puedeVerComoOtroRol(trueRole) && (
            <label className="view-as-picker">
              Ver como
              <select
                className="input input--small"
                value={viewAsRole || ''}
                onChange={(e) => setViewAsRole(e.target.value || null)}
              >
                <option value="">Mi vista ({ROLE_LABELS[trueRole] || trueRole})</option>
                {opcionesVerComo.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {user ? (
            <>
              <span className="app-header__user-name">
                {profile?.full_name || 'Sin nombre'}
                {/* V116 — badge naranja "Solo lectura" para consulta_tienda,
                    pedido explícito del usuario (no existía ningún componente
                    así antes de esto — se verificó que la referencia a "mismo
                    que Juanis" no correspondía a nada real en el código). */}
                {soloConsultaTienda && <span className="badge badge--outline app-header__readonly-badge">Solo lectura</span>}
                <span className="app-header__user-role">{ROLE_LABELS[role] || role}</span>
              </span>
              {/* V122 — botón completo y visible (antes era un link fantasma
                  que en el sidebar oscuro casi no se veía, y en celular
                  quedaba fuera de la pantalla — ver .app-sidebar__signout). */}
              <button type="button" className="btn app-sidebar__signout" onClick={() => cerrarSesion(signOut)}>
                Cerrar sesión
              </button>
            </>
          ) : (
            <>
              <span className="app-header__user-name">
                Invitado
                <span className="app-header__user-role">Solo lectura</span>
              </span>
              <NavLink
                to="/login"
                onClick={closeSidebar}
                className="btn btn--primary btn--small"
                style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
              >
                Iniciar sesión
              </NavLink>
            </>
          )}
        </div>
      </aside>

      <main className="app-main">
        {user && <BuscadorGlobal key={role} grupos={gruposBuscador} />}
        {viewAsRole && (
          <div className="view-as-banner">
            Viendo como <strong>{ROLE_LABELS[viewAsRole] || viewAsRole}</strong> — así es como se ve el sistema para ese rol.
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setViewAsRole(null)}>
              Volver a mi vista
            </button>
          </div>
        )}
        {/* V59: un error al pintar una pantalla ya no deja toda la app en
            blanco — se contiene aquí (ver ErrorBoundary). `key` lo reinicia al
            cambiar de ruta. */}
        <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>
      </main>
      {/* V117 — BottomNav del rediseño (solo celular, vía @media en
          dashboard-redesign.css) — no reemplaza el menú hamburguesa de
          arriba, que sigue abriendo el sidebar completo; esto es solo un
          atajo a lo más común. "Más" abre ese mismo sidebar. */}
      {useRediseno && (
        <nav className="app-bottomnav">
          <NavLink to="/" end className={({ isActive }) => 'app-bottomnav__item' + (isActive ? ' app-bottomnav__item--active' : '')}>
            <span className="app-bottomnav__icon">📋</span>
            Órdenes
          </NavLink>
          {canViewPendientes(role) && (
            <NavLink to="/pendientes" className={({ isActive }) => 'app-bottomnav__item' + (isActive ? ' app-bottomnav__item--active' : '')}>
              <span className="app-bottomnav__icon">🔁</span>
              Pendientes
            </NavLink>
          )}
          <button type="button" className="app-bottomnav__item app-bottomnav__item--btn" onClick={() => setSidebarOpen(true)}>
            <span className="app-bottomnav__icon">⋯</span>
            Más
          </button>
        </nav>
      )}
      {!soloCaptura && <ChatWidget />}
    </div>
  )
}

// 2026-11-26 — En el celular los botones de la barra de estación se
// amontonaban: ahora van en su propio renglón y se deslizan de lado. La
// sombra de la orilla avisa que hay más; el botón activo se pone a la vista.
function EstacionNav({ pathname, children }) {
  const ref = useRef(null)
  const [mas, setMas] = useState({ izq: false, der: false })
  const medir = useCallback(() => {
    const el = ref.current
    if (!el) return
    const izq = el.scrollLeft > 4
    const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setMas((m) => (m.izq === izq && m.der === der ? m : { izq, der }))
  }, [])
  useEffect(() => {
    const el = ref.current
    const activo = el?.querySelector('.estacion-nav__link--active')
    if (el && activo && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = Math.max(0, activo.offsetLeft - (el.clientWidth - activo.offsetWidth) / 2)
    }
    medir()
  }, [pathname, medir])
  useEffect(() => {
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [medir])
  return (
    <nav
      ref={ref}
      onScroll={medir}
      className={'estacion-nav' + (mas.izq ? ' estacion-nav--mas-izq' : '') + (mas.der ? ' estacion-nav--mas-der' : '')}
    >
      {children}
    </nav>
  )
}
