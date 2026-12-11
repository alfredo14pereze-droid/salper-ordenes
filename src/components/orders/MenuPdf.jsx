import { useEffect, useRef, useState } from 'react'

// 2026-12-11 — los botones de PDF del detalle de orden (interno, para cliente
// y remisión) en un solo botón "PDF ▾". opciones: [{ key, label, onClick }].
// `generando` es la key que se está generando (o null).
export default function MenuPdf({ opciones, generando }) {
  const [abierto, setAbierto] = useState(false)
  const raiz = useRef(null)

  useEffect(() => {
    if (!abierto) return
    function fuera(e) {
      if (!raiz.current?.contains(e.target)) setAbierto(false)
    }
    function tecla(e) {
      if (e.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  const generandoLabel = opciones.find((o) => o.key === generando)?.label
  return (
    <div className="menu-pdf" ref={raiz}>
      <button
        type="button"
        className="btn btn--ghost"
        aria-haspopup="menu"
        aria-expanded={abierto}
        disabled={!!generando}
        onClick={() => setAbierto((v) => !v)}
      >
        {generando ? `Generando${generandoLabel ? ` ${generandoLabel.toLowerCase()}` : ''}…` : 'PDF ▾'}
      </button>
      {abierto && (
        <div className="menu-pdf__lista" role="menu">
          {opciones.map((o) => (
            <button
              key={o.key}
              type="button"
              role="menuitem"
              onClick={() => {
                setAbierto(false)
                o.onClick()
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
