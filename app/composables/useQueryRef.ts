import { computed } from 'vue'
import type { LocationQueryRaw } from 'vue-router'

// State tampilan yang disimpan di URL (?key=nilai): tombol Back mengembalikan ke tampilan sebelumnya,
// dan reload tetap di tampilan yang sama. Nilai bawaan tidak ditulis ke URL.
export function useQueryRef<T extends string>(key: string, awal: T, sah: readonly T[]) {
  const route = useRoute()
  const router = useRouter()
  const hasil = computed<T>({
    get: () => {
      const v = route.query[key]
      return typeof v === 'string' && (sah as readonly string[]).includes(v) ? v as T : awal
    },
    set: (v) => { void router.push({ query: { ...route.query, [key]: v === awal ? undefined : v } }) }
  })
  // Koreksi otomatis (mis. guard RBAC) memakai replace agar tidak
  // menambah langkah riwayat palsu yang menjebak tombol Back.
  ;(hasil as unknown as { gantiReplace: (v: T) => void }).gantiReplace = (v: T) => {
    void router.replace({ query: { ...route.query, [key]: v === awal ? undefined : v } })
  }
  return hasil
}

/**
 * Navigasi sub-tampilan dalam satu halaman modul (detail/formulir di rute yang sama).
 * dorong() menambah langkah riwayat; kembali() memundurkan riwayat itu sehingga
 * halaman/menu/tab sebelumnya tampil PERSIS seperti ditinggalkan. Bila halaman
 * dibuka langsung dari tautan (tidak ada langkah yang didorong sesi ini),
 * kembali() mengganti query ke tampilan cadangan, bukan keluar modul.
 */
export function useRiwayatTampilan() {
  const route = useRoute()
  const router = useRouter()
  let didorong = false
  const dorong = (query: LocationQueryRaw) => {
    didorong = true
    void router.push({ query: { ...route.query, ...query } })
  }
  const ganti = (query: LocationQueryRaw) => {
    didorong = false
    void router.replace({ query: { ...route.query, ...query } })
  }
  const kembali = (cadangan: LocationQueryRaw = {}) => {
    if (didorong) {
      didorong = false
      router.back()
    } else {
      ganti(cadangan)
    }
  }
  return { dorong, ganti, kembali }
}

/**
 * Tombol Kembali di halaman detail ber-rute sendiri: mundur ke halaman
 * sebelumnya persis (menu/tab/filter asal), bukan lompat ke daftar bawaan.
 * Cadangan hanya dipakai bila halaman dibuka langsung tanpa riwayat aplikasi.
 */
export function useKembaliPersis(cadangan: string) {
  const router = useRouter()
  return () => {
    const adaRiwayat = typeof window !== 'undefined'
      && !!(window.history.state as { back?: string | null } | null)?.back
    if (adaRiwayat) router.back()
    else void router.push(cadangan)
  }
}
