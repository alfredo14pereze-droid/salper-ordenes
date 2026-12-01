import { idSeccion } from '../../hooks/useDesplegables'
import ExportarBoton from './ExportarBoton'

// Sección que se abre y se cierra tocando todo su renglón.
//   control: lo que regresa useDesplegables(pantalla, secciones).
//   exportar: props de ExportarBoton (va a la derecha, fuera del renglón
//     clicable: descargar no abre ni cierra la sección).
// Cerrada, su contenido no se renderiza. Para que tampoco se CALCULE, pásalo
// como función: {() => <Grafica />}.
export default function SeccionDesplegable({ control, id, titulo, contador, exportar, className = '', children }) {
  const abierta = control.abierta(id)
  const raiz = idSeccion(control.pantalla, id)
  return (
    <section id={raiz} className={`card desplegable ${className}`.trim()}>
      <div className="desplegable__cabeza">
        <h3 className="desplegable__h">
          <button
            type="button"
            className="desplegable__boton"
            aria-expanded={abierta}
            aria-controls={`${raiz}-contenido`}
            onClick={() => control.alternar(id)}
          >
            <span className="desplegable__chevron" aria-hidden="true">{abierta ? '▾' : '▸'}</span>
            <span className="desplegable__titulo">{titulo}</span>
            {contador !== undefined && contador !== null && <span className="desplegable__contador">{contador}</span>}
          </button>
        </h3>
        {exportar && <ExportarBoton compacto {...exportar} />}
      </div>
      <div id={`${raiz}-contenido`} className="desplegable__contenido" hidden={!abierta}>
        {abierta && (typeof children === 'function' ? children() : children)}
      </div>
    </section>
  )
}

// Índice rápido (un chip por sección) con "Abrir todo" / "Cerrar todo".
export function IndiceSecciones({ control }) {
  if (control.secciones.length < 2) return null
  return (
    <nav className="desplegable-indice" aria-label="Secciones">
      <div className="desplegable-indice__chips">
        {control.secciones.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`chip${control.abierta(s.id) ? ' chip--active' : ''}`}
            onClick={() => control.irA(s.id)}
          >
            {s.titulo}
          </button>
        ))}
      </div>
      <div className="desplegable-indice__todo">
        <button type="button" className="btn btn--ghost btn--small" onClick={control.abrirTodo}>Abrir todo</button>
        <button type="button" className="btn btn--ghost btn--small" onClick={control.cerrarTodo}>Cerrar todo</button>
      </div>
    </nav>
  )
}
