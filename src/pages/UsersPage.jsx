import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideNombre } from '../utils/buscarPorNombre'
import { useCallback, useEffect, useState } from 'react'
import { useProfiles } from '../hooks/useProfiles'
import {
  createUser,
  deleteUser,
  setUserPassword,
  fetchUserEmails,
  suspendUser,
  unsuspendUser,
  updateUserProfile,
  updateUserRole,
} from '../services/usersService'
import RequireRole from '../components/common/RequireRole'
import { canManageUsers, ROLE_LABELS, ROLES_ASIGNABLES } from '../utils/permissions'
import { Loading, ErrorState } from '../components/common/States'
import { useAuth } from '../contexts/AuthContext'
import AyudaModulo from '../components/common/AyudaModulo'

const ROLES = ROLES_ASIGNABLES

function NewUserForm({ onCreated }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '', role: 'ventas' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  // Feedback inmediato mientras se escribe, sin esperar a que se intente
  // guardar — solo se muestra una vez que hay algo tecleado en la
  // confirmación (si ambos campos están vacíos, técnicamente "coinciden"
  // pero no hay nada que avisar todavía).
  const passwordsMismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.fullName.trim() || !form.email.trim() || !form.password || !form.confirmPassword) {
      setError(new Error('Completa nombre, correo, contraseña y confirmación.'))
      return
    }
    if (form.password.length < 6) {
      setError(new Error('La contraseña debe tener al menos 6 caracteres.'))
      return
    }
    // Bloquea el submit — no deja crear el usuario si no coinciden.
    // El backend (Edge Function admin-create-user) vuelve a validar esto
    // por si alguien se salta el frontend.
    if (form.password !== form.confirmPassword) {
      setError(new Error('Las contraseñas no coinciden.'))
      return
    }

    setSaving(true)
    setError(null)
    const { error: createError } = await createUser({
      email: form.email.trim(),
      password: form.password,
      confirmPassword: form.confirmPassword,
      fullName: form.fullName.trim(),
      role: form.role,
    })
    setSaving(false)

    if (createError) {
      setError(createError)
      return
    }

    setForm({ fullName: '', email: '', password: '', confirmPassword: '', role: 'ventas' })
    setOpen(false)
    onCreated?.()
  }

  if (!open) {
    return (
      <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>
        + Nuevo usuario
      </button>
    )
  }

  return (
    <form className="order-form" onSubmit={handleSubmit}>
      <div className="form-row">
        <label>
          Nombre completo
          <input
            type="text"
            className="input"
            value={form.fullName}
            onChange={(e) => updateField('fullName', e.target.value)}
            placeholder="Ej. Juan Pérez"
          />
        </label>
        <label>
          Correo
          <input
            type="email"
            className="input"
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="correo@salper.com"
          />
        </label>
      </div>
      <div className="form-row">
        <label>
          Contraseña inicial
          <input
            type="password"
            className="input"
            value={form.password}
            onChange={(e) => updateField('password', e.target.value)}
            placeholder="Mínimo 6 caracteres"
          />
        </label>
        <label>
          Confirmar contraseña
          <input
            type="password"
            className="input"
            value={form.confirmPassword}
            onChange={(e) => updateField('confirmPassword', e.target.value)}
            placeholder="Repite la contraseña"
          />
          {passwordsMismatch && (
            <span className="form-error" style={{ marginTop: 4, display: 'block' }}>
              Las contraseñas no coinciden.
            </span>
          )}
        </label>
      </div>

      <label>
        Rol
        <select className="input" value={form.role} onChange={(e) => updateField('role', e.target.value)}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </label>

      {error && <p className="form-error">{error.message}</p>}

      <div className="order-form__actions">
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary" disabled={saving || passwordsMismatch}>
          {saving ? 'Creando…' : 'Crear usuario'}
        </button>
      </div>
    </form>
  )
}

// admin_general puede editar el nombre, cambiar el rol, suspender
// (bloquea el login en Supabase Auth sin borrar nada) o eliminar
// definitivamente a cualquier usuario — ver supabase/functions/admin-create-user/index.ts.
// Nunca se muestra suspender/eliminar sobre el propio usuario en sesión
// (mismo resguardo que ya aplica el backend, para no bloquearse solo).
function UserRow({ profile, email, currentUserId, onUpdated }) {
  const [role, setRole] = useState(profile.role)
  const [editingName, setEditingName] = useState(false)
  const [name, setName] = useState(profile.full_name || '')
  const [saving, setSaving] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState(null)
  // 2026-11-22: contraseña nueva (para quien la olvidó).
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwOk, setPwOk] = useState(false)

  const isSelf = profile.id === currentUserId
  const isSuspended = !!profile.suspended_at

  async function handleRoleChange(newRole) {
    setRole(newRole)
    setSaving(true)
    setError(null)
    const { error: updateError } = await updateUserRole(profile.id, newRole)
    setSaving(false)

    if (updateError) {
      setError(updateError)
      setRole(profile.role)
      return
    }
    onUpdated?.()
  }

  async function handleSaveName() {
    if (!name.trim() || name.trim() === profile.full_name) {
      setEditingName(false)
      return
    }
    setSaving(true)
    setError(null)
    const { error: updateError } = await updateUserProfile(profile.id, { fullName: name.trim() })
    setSaving(false)
    if (updateError) {
      setError(updateError)
      return
    }
    setEditingName(false)
    onUpdated?.()
  }

  async function handleToggleSuspend() {
    setSaving(true)
    setError(null)
    const { error: toggleError } = isSuspended ? await unsuspendUser(profile.id) : await suspendUser(profile.id)
    setSaving(false)
    if (toggleError) {
      setError(toggleError)
      return
    }
    onUpdated?.()
  }

  function abrirPassword() {
    setPw('')
    setPw2('')
    setPwOk(false)
    setError(null)
    setPwOpen(true)
  }

  async function handleSetPassword(e) {
    e.preventDefault()
    if (pw.length < 6) return setError(new Error('La contraseña debe tener al menos 6 caracteres.'))
    if (pw !== pw2) return setError(new Error('Las contraseñas no coinciden.'))
    setSaving(true)
    setError(null)
    const { error: pwError } = await setUserPassword(profile.id, pw, pw2)
    setSaving(false)
    if (pwError) return setError(pwError)
    setPwOpen(false)
    setPw('')
    setPw2('')
    setPwOk(true)
  }

  async function handleDelete() {
    if (!confirmingDelete) {
      setConfirmingDelete(true)
      return
    }
    setSaving(true)
    setError(null)
    const { error: deleteError } = await deleteUser(profile.id)
    setSaving(false)
    if (deleteError) {
      setError(deleteError)
      setConfirmingDelete(false)
      return
    }
    onUpdated?.()
  }

  return (
    <div className="user-row">
      <div className="user-row__info">
        {editingName ? (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving}
              style={{ maxWidth: 220 }}
            />
            <button type="button" className="btn btn--small btn--primary" onClick={handleSaveName} disabled={saving}>
              Guardar
            </button>
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={() => {
                setName(profile.full_name || '')
                setEditingName(false)
              }}
              disabled={saving}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <span className="user-row__name">
            {profile.full_name || 'Sin nombre'}{' '}
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => setEditingName(true)}
              style={{ marginLeft: 4 }}
            >
              editar
            </button>
            {isSuspended && (
              <span className="form-error" style={{ marginLeft: 8 }}>
                Suspendido
              </span>
            )}
          </span>
        )}
        {/* V37: el correo vive en auth.users, no en profiles — se pide
            aparte (ver fetchUserEmails) y por eso puede tardar un
            instante en aparecer o faltar si esa llamada falló; el id
            crudo se queda como respaldo y como referencia en el title. */}
        <span className={email ? 'user-row__email' : 'user-row__id'} title={profile.id}>
          {email || profile.id}
        </span>
      </div>

      <select className="input" value={role} onChange={(e) => handleRoleChange(e.target.value)} disabled={saving}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </select>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {!pwOpen && (
          <button type="button" className="btn btn--small btn--ghost" onClick={abrirPassword} disabled={saving}>
            Cambiar contraseña
          </button>
        )}
      </div>

      {!isSelf && (
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn--small btn--ghost" onClick={handleToggleSuspend} disabled={saving}>
            {isSuspended ? 'Reactivar' : 'Suspender'}
          </button>
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={handleDelete}
            disabled={saving}
            style={confirmingDelete ? { borderColor: 'var(--color-danger)', color: 'var(--color-danger)' } : undefined}
          >
            {confirmingDelete ? '¿Seguro? Confirmar' : 'Eliminar'}
          </button>
          {confirmingDelete && (
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setConfirmingDelete(false)} disabled={saving}>
              Cancelar
            </button>
          )}
        </div>
      )}

      {pwOpen && (
        <form className="user-row__password" onSubmit={handleSetPassword}>
          <label>
            Contraseña nueva
            <input
              type="password"
              className="input"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              autoComplete="new-password"
              autoFocus
            />
          </label>
          <label>
            Confirmar contraseña
            <input
              type="password"
              className="input"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              placeholder="Repite la contraseña"
              autoComplete="new-password"
            />
          </label>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="submit" className="btn btn--small btn--primary" disabled={saving || !pw || !pw2}>
              {saving ? 'Guardando…' : 'Guardar contraseña'}
            </button>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setPwOpen(false)} disabled={saving}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {pwOk && (
        <p className="fin-ok" style={{ margin: 0 }}>
          ✓ Contraseña cambiada. Dásela a la persona; con ella ya puede entrar.
        </p>
      )}

      {error && <p className="form-error">{error.message}</p>}
    </div>
  )
}

function UsersPageContent() {
  const { profiles, loading, error, refresh } = useProfiles()
  const { user } = useAuth()
  // V37: el correo vive solo en auth.users (profiles no lo guarda) — se
  // pide aparte, una sola vez, y se cruza con cada perfil por id. Si esta
  // llamada falla no se bloquea la pantalla — cada fila cae de vuelta al
  // id crudo, como antes de V37.
  const [emailsById, setEmailsById] = useState({})
  const [emailsError, setEmailsError] = useState(null)

  const loadEmails = useCallback(async () => {
    const { data, error: fetchError } = await fetchUserEmails()
    if (fetchError) {
      setEmailsError(fetchError)
      return
    }
    setEmailsError(null)
    setEmailsById(Object.fromEntries((data || []).map((u) => [u.id, u.email])))
  }, [])

  useEffect(() => {
    loadEmails()
  }, [loadEmails])

  const filtros = useFiltrosUrl(['q', 'rol'])
  const { q, rol } = filtros.valores
  const visibles = profiles.filter((p) => (!rol || p.role === rol) && coincideNombre(q, p.full_name, emailsById[p.id]))
  const rolesUsados = [...new Set(profiles.map((p) => p.role))].map((r) => ({ valor: r, texto: ROLE_LABELS[r] || r })).sort((a, b) => a.texto.localeCompare(b.texto, 'es'))

  function refreshAll() {
    refresh()
    loadEmails()
  }

  if (loading) return <Loading label="Cargando usuarios…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page page--narrow">
      <h2 className="section-title">Usuarios <AyudaModulo id="usuarios" /></h2>
      <p className="page-subtitle">
        Crear cuentas nuevas, editar nombre/rol, suspender o eliminar (tienda: ventas / contabilidad / admin — fábrica:
        corte / bordado / sublimado / producción / terminado / admin — o administrador general).
      </p>
      {emailsError && (
        <p className="form-error">No se pudieron cargar los correos ({emailsError.message}) — se muestra el id.</p>
      )}

      <NewUserForm onCreated={refreshAll} />

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar nombre o correo…"
        selects={[{ nombre: 'rol', etiqueta: 'Rol', opciones: rolesUsados }]}
        mostrando={visibles.length}
        total={profiles.length}
      />
      {profiles.length > 0 && visibles.length === 0 && <p className="pantone-hint">Ningún usuario coincide con estos filtros.</p>}
      <div className="user-list">
        {visibles.map((p) => (
          <UserRow key={p.id} profile={p} email={emailsById[p.id]} currentUserId={user?.id} onUpdated={refreshAll} />
        ))}
      </div>
    </div>
  )
}

export default function UsersPage() {
  return (
    <RequireRole allow={canManageUsers}>
      <UsersPageContent />
    </RequireRole>
  )
}
