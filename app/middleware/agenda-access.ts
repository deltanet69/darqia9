import { KUNCI_STATE_PROFIL_AGENDA, type AgendaProfilState } from '~/composables/agendaCache'

export default defineNuxtRouteMiddleware(async () => {
  const user = useSupabaseUser()
  if (!user.value) {
    return navigateTo('/adminV2/login')
  }

  const client = useSupabaseClient()
  const [adminResult, teacherResult] = await Promise.all([
    client.rpc('agenda_is_admin'),
    client.rpc('agenda_current_teacher_id')
  ])

  if (adminResult.error || teacherResult.error) {
    return navigateTo('/adminV2?agenda=verifikasi-akses-gagal')
  }

  if (adminResult.data === true || teacherResult.data) {
    // Halaman memakai hasil ini (useState) dan tidak mengulang 2 RPC yang sama.
    const profil = useState<AgendaProfilState | null>(KUNCI_STATE_PROFIL_AGENDA, () => null)
    profil.value = {
      userId: String((user.value as any)?.id ?? (user.value as any)?.sub ?? ''),
      admin: adminResult.data === true,
      guruId: typeof teacherResult.data === 'string' ? teacherResult.data : null
    }
    return
  }

  return navigateTo('/adminV2?agenda=akses-ditolak')
})
