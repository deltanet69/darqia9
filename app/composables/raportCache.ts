// Cache data nilai Raport selama sesi halaman admin yang sama (modul, di luar komponen):
// sekali berhasil dimuat, pindah tab/modul lalu kembali TIDAK mengunduh ulang — tanpa
// batas waktu. Cache hanya hilang saat halaman browser dimuat ulang (F5) atau diinvalidasi
// oleh mutasi dari sesi ini sendiri (edit Leger, simpan nilai/kehadiran Agenda).
// Di server cache tidak dipakai (modul server dipakai bersama antar permintaan).

export interface CacheSesi<T> {
  ambil: (kunci: string, muat: () => Promise<T>) => Promise<T>
  punya: (kunci: string) => boolean
  invalidasi: (kecuali?: string) => void
}

export const buatCacheSesi = <T>(): CacheSesi<T> => {
  const isi = new Map<string, T>()
  const jalan = new Map<string, Promise<T>>()
  return {
    punya: kunci => isi.has(kunci),
    // kecuali = kunci yang datanya sudah diperbarui di tempat (mis. rombel yang sedang
    // diedit di Leger); cakupan lain (Semua Rombel, semester lain) dimuat ulang saat dibuka.
    invalidasi: (kecuali) => {
      for (const kunci of [...isi.keys()]) if (kunci !== kecuali) isi.delete(kunci)
    },
    ambil: (kunci, muat) => {
      if (import.meta.client === false) return muat()
      if (isi.has(kunci)) return Promise.resolve(isi.get(kunci) as T)
      // Permintaan yang sama sedang berjalan (mis. pindah tab sebelum selesai, lalu
      // kembali): pakai permintaan itu, jangan unduh dobel.
      const sedang = jalan.get(kunci)
      if (sedang) return sedang
      const permintaan = (async () => {
        const hasil = await muat()
        isi.set(kunci, hasil)
        return hasil
      })()
      jalan.set(kunci, permintaan)
      // Gagal/sebagian tidak pernah masuk cache: kunjungan berikutnya mencoba lagi.
      permintaan.then(
        () => jalan.delete(kunci),
        () => jalan.delete(kunci)
      )
      return permintaan
    }
  }
}

export const kunciKelasRaport = (grade: string, tahunAjaran: string) => `${grade}:${tahunAjaran}`
export const kunciSiswaRaport = (grade: string, tahunAjaran: string, semester: number, kelasId?: string | null) =>
  `${grade}:${tahunAjaran}:${semester}:${kelasId || 'all'}`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const cacheKelasRaport = buatCacheSesi<any>()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const cacheSiswaRaport = buatCacheSesi<any>()

// Mutasi nilai dari sesi ini (Agenda Mengajar, Leger) menginvalidasi data raport yang
// sudah terunduh agar kunjungan berikutnya mengambil data segar, bukan data basi.
export const invalidasiCacheRaport = (kecuali?: string) => cacheSiswaRaport.invalidasi(kecuali)
