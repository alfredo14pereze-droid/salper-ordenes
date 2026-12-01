import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideNombre } from '../utils/buscarPorNombre'
import { enRango } from '../utils/filtrosUrl'
import { useAnnouncements } from '../hooks/useAnnouncements'
import { deleteAnnouncement } from '../services/announcementsService'
import AnnouncementCard from '../components/announcements/AnnouncementCard'
import AnnouncementForm from '../components/announcements/AnnouncementForm'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import { useAuth } from '../contexts/AuthContext'
import { canManageAnnouncements } from '../utils/permissions'
import AyudaModulo from '../components/common/AyudaModulo'

export default function AnnouncementsPage() {
  const { role } = useAuth()
  const { announcements, loading, error, refresh } = useAnnouncements()
  const editable = canManageAnnouncements(role)

  const filtros = useFiltrosUrl(['q', 'desde', 'hasta'])
  const { q, desde, hasta } = filtros.valores
  const visibles = announcements.filter((a) => enRango(a.created_at, desde, hasta) && coincideNombre(q, a.title, a.body))

  async function handleDelete(id) {
    if (!confirm('¿Eliminar este anuncio?')) return
    await deleteAnnouncement(id)
    refresh()
  }

  if (loading) return <Loading label="Cargando anuncios…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page page--narrow">
      <div className="section-header">
        <h2 className="section-title">Anuncios internos <AyudaModulo id="anuncios" /></h2>
      </div>

      {editable && <AnnouncementForm onCreated={refresh} />}

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar en los anuncios…"
        fechas={{ desde: 'desde', hasta: 'hasta' }}
        mostrando={visibles.length}
        total={announcements.length}
      />
      {announcements.length > 0 && visibles.length === 0 && <EmptyState>Ningún anuncio coincide con estos filtros.</EmptyState>}
      {announcements.length === 0 ? (
        <EmptyState>No hay anuncios todavía.</EmptyState>
      ) : (
        <div className="announcement-list">
          {visibles.map((a) => (
            <AnnouncementCard key={a.id} announcement={a} onDelete={editable ? handleDelete : undefined} />
          ))}
        </div>
      )}
    </div>
  )
}
