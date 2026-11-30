import type { RekapUjian, UjianSiswa } from '~/utils/cbtSiswaJadwal'

// Sesi & data aplikasi CBT siswa. Satu panggilan login membawa profil + jadwal (tanpa soal) dan hasilnya
// disimpan di state bersama + sessionStorage: pindah tab/refresh tidak mengunduh ulang selama masih segar.
export interface ProfilSiswa {
  nama: string
  nis: string
  nisn: string
  jenjang: 'SMP' | 'SMK'
  gender: 'L' | 'P'
  kelas: string | null
  tempatLahir: string | null
  tanggalLahir: string | null
  agama: string | null
  angkatan: number | null
  token: string
  ruang: string | null
}

export interface SesiSiswa { nis: string, token: string, grade: 'SMP' | 'SMK' }

interface KeadaanSiswa {
  sesi: SesiSiswa | null
  siswa: ProfilSiswa | null
  ujian: UjianSiswa[]
  rekap: RekapUjian[] | null
  selisihJam: number // jam server - jam perangkat (ms), agar jam HP yang salah tidak berpengaruh
  jadwalAt: number
  rekapAt: number
  memuat: boolean
  wajibAplikasi: boolean // dari server: siswa ini di browser biasa dan tidak dikecualikan gerbang aplikasi
}

// Mode penguji (/api/cbt-uji) memakai kunci sendiri agar tidak menimpa sesi siswa di tab yang sama.
const kunciSesi = (uji: boolean) => uji ? { sesi: 'cbt_uji_sesi_v1', cache: 'cbt_uji_cache_v1', aktif: 'cbt_uji_aktif_v1' } : { sesi: 'cbt_sesi_v1', cache: 'cbt_cache_v1', aktif: 'cbt_aktif_v1' }
const SEGAR_MS = 60_000

const awal = (): KeadaanSiswa => ({ sesi: null, siswa: null, ujian: [], rekap: null, selisihJam: 0, jadwalAt: 0, rekapAt: 0, memuat: false, wajibAplikasi: false })

const simpanLokal = (kunci: string, nilai: unknown) => { try { sessionStorage.setItem(kunci, JSON.stringify(nilai)) } catch { /* penyimpanan tidak tersedia */ } }
const bacaLokal = <T>(kunci: string): T | null => { try { return JSON.parse(sessionStorage.getItem(kunci) || 'null') as T | null } catch { return null } }

export const useCbtSiswa = () => {
  const state = useState<KeadaanSiswa>('cbt-siswa', awal)
  const api = useState<string>('cbt-api', () => '/api/cbt')
  const kunci = () => kunciSesi(api.value !== '/api/cbt')

  const sekarang = () => Date.now() + state.value.selisihJam

  const terapkanLogin = (data: any) => {
    state.value.siswa = data.siswa
    state.value.ujian = data.ujian || []
    state.value.selisihJam = data.serverNow ? new Date(data.serverNow).getTime() - Date.now() : 0
    state.value.jadwalAt = Date.now()
    state.value.wajibAplikasi = data.wajibAplikasi === true
    simpanLokal(kunci().cache, { siswa: state.value.siswa, ujian: state.value.ujian, selisihJam: state.value.selisihJam, jadwalAt: state.value.jadwalAt, wajibAplikasi: state.value.wajibAplikasi })
  }

  const keluar = () => {
    Object.assign(state.value, awal())
    try { sessionStorage.removeItem(kunci().sesi); sessionStorage.removeItem(kunci().cache); sessionStorage.removeItem(kunci().aktif) } catch { /* abaikan */ }
  }

  const masuk = async (nis: string, token: string, grade: 'SMP' | 'SMK') => {
    const data = await $fetch<any>(`${api.value}/login`, { method: 'POST', body: { nis, token, grade } })
    Object.assign(state.value, awal())
    state.value.sesi = { nis: data.siswa.nis, token: data.siswa.token, grade }
    simpanLokal(kunci().sesi, state.value.sesi)
    terapkanLogin(data)
  }

  // Pulihkan sesi setelah refresh: data tersimpan tampil seketika, lalu disegarkan di latar belakang.
  const pulihkan = (): boolean => {
    if (state.value.sesi) return true
    const sesi = bacaLokal<SesiSiswa>(kunci().sesi)
    const cache = bacaLokal<{ siswa: ProfilSiswa, ujian: UjianSiswa[], selisihJam: number, jadwalAt: number, wajibAplikasi?: boolean }>(kunci().cache)
    if (!sesi || !cache) return false
    state.value.sesi = sesi
    state.value.siswa = cache.siswa
    state.value.ujian = cache.ujian
    state.value.selisihJam = cache.selisihJam
    state.value.jadwalAt = cache.jadwalAt
    state.value.wajibAplikasi = cache.wajibAplikasi === true
    return true
  }

  // Segarkan jadwal bila sudah lewat 1 menit (atau dipaksa). Sesi yang ditolak server (token berubah) dikeluarkan.
  const muatJadwal = async (paksa = false): Promise<boolean> => {
    const sesi = state.value.sesi
    if (!sesi || state.value.memuat) return false
    if (!paksa && Date.now() - state.value.jadwalAt < SEGAR_MS) return true
    state.value.memuat = true
    try {
      terapkanLogin(await $fetch<any>(`${api.value}/login`, { method: 'POST', body: { nis: sesi.nis, token: sesi.token, grade: sesi.grade } }))
      return true
    } catch (e: any) {
      if (e?.statusCode === 401) keluar()
      return false
    } finally { state.value.memuat = false }
  }

  const muatRekap = async (paksa = false) => {
    const sesi = state.value.sesi
    if (!sesi) return
    if (!paksa && state.value.rekap && Date.now() - state.value.rekapAt < SEGAR_MS) return
    try {
      state.value.rekap = await $fetch<RekapUjian[]>(`${api.value}/rekap`, { method: 'POST', body: { nis: sesi.nis, token: sesi.token, grade: sesi.grade } })
      state.value.rekapAt = Date.now()
    } catch { /* data lama tetap tampil; coba lagi saat tab dibuka */ }
  }

  // Dipakai setelah mengumpulkan ujian: jadwal & rekap harus diambil ulang.
  const kadaluwarsa = () => { state.value.jadwalAt = 0; state.value.rekapAt = 0 }

  return { state, kunci, sekarang, masuk, pulihkan, muatJadwal, muatRekap, kadaluwarsa, keluar }
}
