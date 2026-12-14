// Halaman portal wajib sesi masuk (dicek ke server); kata sandi awal belum diganti -> layar ganti kata sandi;
// data SPMB Calon Siswa belum lengkap -> halaman Lengkapi Data (menu lain terkunci sampai lengkap);
// data master siswa berjalan belum lengkap -> halaman Lengkapi Data Master (blocking total).
// Urutan gerbang sama dengan server: ganti kata sandi -> lengkapi SPMB -> lengkapi master.
import type { SesiOrtuKlien } from '~/types/ortu'

const HAL_LENGKAPI = '/ortu/lengkapi-data'
const HAL_MASTER = '/ortu/lengkapi-master'

export default defineNuxtRouteMiddleware(async (to) => {
  const { sesi } = useOrtu()
  // Respons login tidak membawa status gerbang: undefined = belum dicek ke server.
  if (!sesi.value || sesi.value.wajibGanti || sesi.value.wajibLengkapi || sesi.value.wajibLengkapiMaster
    || sesi.value.wajibLengkapi === undefined || sesi.value.wajibLengkapiMaster === undefined) {
    sesi.value = await $fetch<SesiOrtuKlien>('/api/ortu/sesi').catch(() => null)
  }
  if (!sesi.value) return navigateTo('/ortu/login', { replace: true })
  if (sesi.value.wajibGanti) return navigateTo('/ortu/login?ganti=1', { replace: true })
  const path = to.path.replace(/\/$/, '')
  const diLengkapi = path === HAL_LENGKAPI
  const diMaster = path === HAL_MASTER
  if (sesi.value.wajibLengkapi && !diLengkapi) return navigateTo(HAL_LENGKAPI, { replace: true })
  if (!sesi.value.wajibLengkapi && diLengkapi) return navigateTo('/ortu/administrasi', { replace: true })
  if (sesi.value.wajibLengkapiMaster && !diMaster) return navigateTo(HAL_MASTER, { replace: true })
  if (!sesi.value.wajibLengkapiMaster && diMaster) return navigateTo('/ortu', { replace: true })
})
