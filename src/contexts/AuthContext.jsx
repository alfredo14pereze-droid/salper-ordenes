import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fetchMyProfile, signIn as signInRequest, signOut as signOutRequest } from '../services/authService'
import { fetchRolPermisos } from '../services/permisosService'
import { puedeVerComoOtroRol, FABRICA_ETAPA_ROLES, setPermisosMap } from '../utils/permissions'

const AuthContext = createContext(null)

const VIEW_AS_STORAGE_KEY = 'salper:viewAsRole'

function loadStoredViewAs() {
  try {
    return localStorage.getItem(VIEW_AS_STORAGE_KEY) || null
  } catch {
    return null
  }
}

// Expone el usuario de Supabase Auth + su perfil (nombre, rol) a toda la
// app. `loading` cubre tanto "todavía no sabemos si hay sesión" como
// "hay sesión pero aún no llega el perfil" — mientras loading es true,
// no hay que decidir nada basado en `role` (podría ser info vieja).
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  // V53 — "ver como": admin_general puede simular la vista de cualquier
  // otro rol (nav, botones, tarjetas — todo lo que ya depende de `role`
  // en el resto de la app), SIN dejar de ser admin_general de verdad. Es
  // puramente de pantalla: los RPC de Supabase validan el rol real del
  // lado del servidor (current_user_role() lee el perfil, nunca confía
  // en nada que mande el cliente), así que esto no otorga ni quita
  // permisos reales — solo cambia qué ve la pantalla, para que el admin
  // pueda revisar cómo se ve el sistema para cada rol sin tener que
  // cerrar sesión y volver a entrar con otra cuenta. Se guarda en
  // localStorage (lazy init) para que sobreviva un refresh mientras se
  // está probando; se borra al cerrar sesión para que no se le quede
  // pegado a otra cuenta que entre después en el mismo navegador.
  const [viewAsRole, setViewAsRoleState] = useState(loadStoredViewAs)

  // V125 — la tabla de permisos por rol se carga junto con el perfil, antes
  // de que `loading` pase a false, para que la primera pantalla ya use los
  // permisos reales. Si falla (o V125 aún no está aplicada) setPermisosMap
  // queda en null y permissions.js usa sus valores fijos de siempre.
  // `enFondo`: recarga sin que el usuario haya hecho nada (volver a la app,
  // refrescar el token). Si la red falla en ese momento NO se borra el perfil
  // ni los permisos que ya había: con el perfil en null la pantalla se
  // quedaría sin rol y escondería lo que la persona estaba usando.
  const loadProfile = useCallback(async (userId, { enFondo = false } = {}) => {
    if (!userId) {
      setProfile(null)
      setPermisosMap(null)
      return
    }
    const [{ data }, permisos] = await Promise.all([fetchMyProfile(userId), fetchRolPermisos()])
    if (!permisos.error) setPermisosMap(permisos.data)
    else if (!enFondo) setPermisosMap(null)
    if (data || !enFondo) setProfile(data || null)
  }, [])

  // Usuario con el que ya está armada la pantalla (undefined = todavía no se sabe).
  const usuarioCargado = useRef(undefined)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      setSession(initialSession)
      await loadProfile(initialSession?.user?.id)
      usuarioCargado.current = initialSession?.user?.id || null
      setLoading(false)
    })

    // V44 — bug encontrado: esto ponía `loading=true` en CUALQUIER
    // evento de auth, incluido 'TOKEN_REFRESHED' — que Supabase dispara
    // solo con volver a la pestaña/app (revisa el token al recuperar
    // visibilidad), sin que el usuario haga nada. Como App.jsx muestra
    // <Loading/> en vez de las rutas mientras loading es true, TODA la
    // app (incluido "Nueva orden") se desmontaba y volvía a montar en
    // cada cambio de pestaña — perdiendo las fotos/PDFs elegidos (que
    // viven en memoria, no en el borrador de localStorage) aunque el
    // usuario no hubiera hecho nada. Ahora `loading` solo se usa para
    // una transición real de sesión (entrar/salir) — un refresco de
    // token de fondo actualiza el perfil sin desmontar nada.
    //
    // 2026-12-02 — seguía pasando: al regresar a la app (minimizar, cambiar
    // de app o de pestaña) Supabase revisa la sesión guardada y vuelve a
    // avisar 'SIGNED_IN' con el MISMO usuario (auth-js, _recoverAndRefresh).
    // Eso caía en la rama de entrar/salir → <Loading/> → se desmontaba todo
    // y se perdía lo capturado en cualquier pantalla. Ahora solo es
    // transición real si cambia el usuario (entró alguien o se salió); con
    // el mismo usuario se actualiza el perfil en segundo plano.
    const { data: listener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      // Mismo usuario → se conserva el mismo objeto `user`, para que las
      // pantallas que dependen de él no vuelvan a cargar ni limpien nada.
      setSession((prev) =>
        nextSession && prev?.user && prev.user.id === nextSession.user?.id
          ? { ...nextSession, user: prev.user }
          : nextSession,
      )
      const usuario = nextSession?.user?.id || null
      if (usuario !== usuarioCargado.current) {
        setLoading(true)
        await loadProfile(usuario)
        usuarioCargado.current = usuario
        setLoading(false)
      } else {
        await loadProfile(usuario, { enFondo: true })
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [loadProfile])

  const trueRole = profile?.role || null

  // Si por lo que sea queda guardado un viewAsRole y la cuenta real ya no
  // puede "ver como" (cambió de cuenta, o a esta cuenta le quitaron el
  // rol), se limpia solo — nunca debe quedar "atorado" viendo como otro
  // rol sin ser admin_general/admin_fabrica de verdad.
  useEffect(() => {
    if (!puedeVerComoOtroRol(trueRole) && viewAsRole) {
      setViewAsRoleState(null)
      try {
        localStorage.removeItem(VIEW_AS_STORAGE_KEY)
      } catch {
        // localStorage no disponible (modo privado, etc.) — no es crítico.
      }
    }
  }, [trueRole, viewAsRole])

  // V96 — admin_fabrica solo puede simular los 5 roles de etapa (probar
  // cada estación de piso), no cualquier rol como admin_general.
  function setViewAsRole(nextRole) {
    if (!puedeVerComoOtroRol(trueRole)) return
    if (trueRole === 'admin_fabrica' && nextRole && !FABRICA_ETAPA_ROLES.includes(nextRole)) return
    setViewAsRoleState(nextRole)
    try {
      if (nextRole) {
        localStorage.setItem(VIEW_AS_STORAGE_KEY, nextRole)
      } else {
        localStorage.removeItem(VIEW_AS_STORAGE_KEY)
      }
    } catch {
      // localStorage no disponible — la vista igual cambia para esta sesión.
    }
  }

  async function signIn(email, password) {
    return signInRequest(email, password)
  }

  async function signOut() {
    setViewAsRoleState(null)
    try {
      localStorage.removeItem(VIEW_AS_STORAGE_KEY)
    } catch {
      // no crítico
    }
    return signOutRequest()
  }

  const effectiveRole = puedeVerComoOtroRol(trueRole) && viewAsRole ? viewAsRole : trueRole

  const value = {
    user: session?.user || null,
    profile,
    role: effectiveRole,
    trueRole,
    viewAsRole: puedeVerComoOtroRol(trueRole) ? viewAsRole : null,
    setViewAsRole,
    loading,
    signIn,
    signOut,
    refreshProfile: () => loadProfile(session?.user?.id),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
