// Halaman portal wajib sesi masuk (dicek ke server); kata sandi awal belum diganti -> layar ganti kata sandi;
// data SPMB Calon Siswa belum lengkap -> halaman Lengkapi Data (menu lain terkunci sampai lengkap).
import type { SesiOrtuKlien } from '~/types/ortu'

const HAL_LENGKAPI = '/ortu/lengkapi-data'

export default defineNuxtRouteMiddleware(async (to) => {
  const { sesi } = useOrtu()
  if (!sesi.value || sesi.value.wajibGanti || sesi.value.wajibLengkapi) {
    sesi.value = await $fetch<SesiOrtuKlien>('/api/ortu/sesi').catch(() => null)
  }
  if (!sesi.value) return navigateTo('/ortu/login', { replace: true })
  if (sesi.value.wajibGanti) return navigateTo('/ortu/login?ganti=1', { replace: true })
  const diLengkapi = to.path.replace(/\/$/, '') === HAL_LENGKAPI
  if (sesi.value.wajibLengkapi && !diLengkapi) return navigateTo(HAL_LENGKAPI, { replace: true })
  if (!sesi.value.wajibLengkapi && diLengkapi) return navigateTo('/ortu/administrasi', { replace: true })
})
