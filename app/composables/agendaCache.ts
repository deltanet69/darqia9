// Cache sesi Agenda Mengajar di lapisan HALAMAN (bukan composable loadTab:
// KelasDetailNilai polling loadTab 30 detik dan harus selalu segar).
// Pola sama dengan raportCache: modul di luar komponen, hidup selama sesi
// browser, hilang saat F5 atau diinvalidasi mutasi dari sesi ini sendiri.
// Di server cache tidak dipakai (modul server dipakai bersama antar permintaan).
// Nilai disimpan & dikembalikan sebagai salinan (structuredClone) agar mutasi
// lokal halaman (tambah pertemuan, ubah nilai di tabData, kehadiran_mulai di
// buku) tidak ikut mengubah isi cache.

export interface CacheAgenda<T> {
  ambil: (kunci: string, muat: () => Promise<T>, ttlMs?: number) => Promise<T>
  punya: (kunci: string) => boolean
  invalidasi: () => void
}

export const buatCacheAgenda = <T>(sekarang: () => number = () => Date.now()): CacheAgenda<T> => {
  const isi = new Map<string, { data: T, pada: number }>()
  const jalan = new Map<string, Promise<T>>()
  return {
    punya: kunci => isi.has(kunci),
    invalidasi: () => { isi.clear() },
    ambil: (kunci, muat, ttlMs) => {
      if (import.meta.client === false) return muat()
      const tersimpan = isi.get(kunci)
      if (tersimpan && (ttlMs === undefined || sekarang() - tersimpan.pada < ttlMs)) {
        return Promise.resolve(structuredClone(tersimpan.data))
      }
      if (tersimpan) isi.delete(kunci)
      // Permintaan yang sama sedang berjalan: pakai permintaan itu, jangan unduh dobel.
      const sedang = jalan.get(kunci)
      if (sedang) return sedang.then(hasil => structuredClone(hasil))
      const permintaan = (async () => {
        const hasil = await muat()
        isi.set(kunci, { data: structuredClone(hasil), pada: sekarang() })
        return hasil
      })()
      jalan.set(kunci, permintaan)
      // Gagal tidak pernah masuk cache: kunjungan berikutnya mencoba lagi.
      permintaan.then(
        () => jalan.delete(kunci),
        () => jalan.delete(kunci)
      )
      return permintaan.then(hasil => structuredClone(hasil))
    }
  }
}

// Data tab boleh basi paling lama 60 detik (nilai bisa berubah dari sesi lain,
// mis. sinkron CBT); context/rekap/KKM hanya berubah lewat mutasi sesi ini
// yang menginvalidasi, jadi tanpa TTL selama sesi.
export const TTL_TAB_AGENDA_MS = 60_000

export const kunciContextAgenda = (tahunAjaran: string, semester: number, grade: string | null, identitas: string) =>
  `${tahunAjaran}:${semester}:${grade || 'saya'}:${identitas}`
export const kunciTabAgenda = (bukuId: string, tab: string) => `${bukuId}:${tab}`
export const kunciRekapAgenda = (tahunAjaran: string, jenjang: string) => `${tahunAjaran}:${jenjang}`
export const kunciKkmAgenda = (kelasId: string, tahunAjaran: string, semester: number) =>
  `${kelasId}:${tahunAjaran}:${semester}`

/* eslint-disable @typescript-eslint/no-explicit-any */
export const cacheContextAgenda = buatCacheAgenda<any>()
export const cacheTabAgenda = buatCacheAgenda<any>()
export const cacheRekapAgenda = buatCacheAgenda<any>()
export const cacheKkmAgenda = buatCacheAgenda<any>()
/* eslint-enable @typescript-eslint/no-explicit-any */

// Mutasi agenda dari sesi ini (pertemuan/kehadiran/nilai/impor/kehadiran-mulai)
// menginvalidasi data tab + rekap agar kunjungan berikutnya segar. Context
// (daftar buku) tidak berubah oleh mutasi itu, jadi tetap ter-cache.
export const invalidasiCacheAgenda = () => {
  cacheTabAgenda.invalidasi()
  cacheRekapAgenda.invalidasi()
}
export const invalidasiCacheKkmAgenda = () => cacheKkmAgenda.invalidasi()

// Hasil verifikasi middleware agenda-access diteruskan ke halaman lewat
// useState agar halaman tidak mengulang 2 RPC yang sama. agenda_is_admin
// (profiles.role superadmin/admin/operator) BUKAN superadmin RBAC; keduanya
// tetap sumber terpisah.
export interface AgendaProfilState {
  userId: string
  admin: boolean
  guruId: string | null
}
export const KUNCI_STATE_PROFIL_AGENDA = 'agenda-profil'
