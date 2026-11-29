// Setup Absensi (Sistem Apps) — pembagian halaman absensi per tingkat.
// Satu-satunya pembaca/penulis tabel absensi_settings (migrasi 0098).
// Ditulis di Sistem Apps > Setup Absensi; dibaca halaman Absensi Siswa
// (Rekap per Kelas) — satu sumber, bukan salinan kedua.
// Query ringan: 1x select config per jenjang, hasil di-cache di state
// bersama (useState) sehingga berpindah halaman tidak query ulang.
// Bila tabel belum ada (migrasi belum jalan), nilai bawaan dipakai agar
// halaman tetap jalan; Setup Absensi menampilkan peringatan migrasi.

export interface AbsensiHalaman { a: number; b: number }
export type AbsensiSettingsConfig = Record<string, AbsensiHalaman>
export type JenjangAbsensi = 'SMP' | 'SMK'

export const TINGKAT_PER_JENJANG: Record<JenjangAbsensi, string[]> = {
  SMP: ['VII', 'VIII', 'IX'],
  SMK: ['X', 'XI', 'XII']
}

export const LABEL_TINGKAT: Record<string, string> = {
  VII: 'Kelas 7', VIII: 'Kelas 8', IX: 'Kelas 9',
  X: 'Kelas 10', XI: 'Kelas 11', XII: 'Kelas 12'
}

const clampHalaman = (n: unknown): number => {
  const v = Math.round(Number(n) || 0)
  return Math.min(8, Math.max(1, v || 3))
}

export const absensiSettingsBawaan = (jenjang: JenjangAbsensi): AbsensiSettingsConfig => {
  const cfg: AbsensiSettingsConfig = {}
  for (const t of TINGKAT_PER_JENJANG[jenjang]) cfg[t] = { a: 3, b: 3 }
  // Contoh yang diminta owner: Kelas 8 bisa 7 kelas — Halaman A 4, Halaman B 3.
  if (jenjang === 'SMP') cfg['VIII'] = { a: 4, b: 3 }
  return cfg
}

export const rapikanAbsensiSettings = (jenjang: JenjangAbsensi, mentah: unknown): AbsensiSettingsConfig => {
  const cfg = absensiSettingsBawaan(jenjang)
  if (mentah && typeof mentah === 'object') {
    for (const t of TINGKAT_PER_JENJANG[jenjang]) {
      const v = (mentah as Record<string, any>)[t]
      if (v) cfg[t] = { a: clampHalaman(v.a), b: clampHalaman(v.b) }
    }
  }
  return cfg
}

// Tingkat (romawi) dari nama kelas — pola sama dengan tingkatDariNamaKelas
// di useJadwalPelajaran: "VII-A" -> VII, "8 A" -> VIII, "X RPL 1" -> X.
export const tingkatDariNamaKelasAbsensi = (nama: string): string => {
  const teks = String(nama || '').trim().toUpperCase()
  const cocok = teks.match(/^(XII|XI|IX|VIII|VII|X)(?=[\s-]|$)/)
  if (cocok) return cocok[1]
  const angka = teks.match(/^(\d{1,2})(?=[\s.\-]|$)/)
  return angka ? ({ 7: 'VII', 8: 'VIII', 9: 'IX', 10: 'X', 11: 'XI', 12: 'XII' } as Record<number, string>)[Number(angka[1])] ?? '' : ''
}

// Bagi daftar kelas satu tingkat menjadi Halaman A, Halaman B, dan sisa
// (sisa = kelas di luar A+B; ditampilkan sebagai peringatan, tidak disembunyikan diam-diam).
export const bagiHalamanAbsensi = <T,>(items: T[], cfg: AbsensiHalaman): { halamanA: T[]; halamanB: T[]; sisa: T[] } => ({
  halamanA: items.slice(0, cfg.a),
  halamanB: items.slice(cfg.a, cfg.a + cfg.b),
  sisa: items.slice(cfg.a + cfg.b)
})

export const useAbsensiSettings = () => {
  const client = useSupabaseClient()
  const cache = useState<Record<JenjangAbsensi, AbsensiSettingsConfig | null>>('absensi-settings', () => ({ SMP: null, SMK: null }))
  const dariDb = useState<Record<JenjangAbsensi, boolean>>('absensi-settings-db', () => ({ SMP: false, SMK: false }))
  const memuat = ref(false)

  const muat = async (jenjang: JenjangAbsensi): Promise<AbsensiSettingsConfig> => {
    if (cache.value[jenjang]) return cache.value[jenjang]!
    memuat.value = true
    try {
      const { data, error } = await client.from('absensi_settings').select('config').eq('jenjang', jenjang).maybeSingle()
      if (!error) {
        // Tabel ADA (query lolos). Baris belum ada = setup belum pernah
        // disimpan: pakai nilai bawaan, tapi tabel dianggap TERSEDIA —
        // jangan tampilkan peringatan "tabel belum ada".
        dariDb.value[jenjang] = true
        cache.value[jenjang] = data?.config
          ? rapikanAbsensiSettings(jenjang, data.config)
          : absensiSettingsBawaan(jenjang)
      } else {
        // Query gagal (tabel belum dibuat / RLS): pakai bawaan + peringatan.
        cache.value[jenjang] = absensiSettingsBawaan(jenjang)
        dariDb.value[jenjang] = false
      }
    } catch {
      cache.value[jenjang] = absensiSettingsBawaan(jenjang)
      dariDb.value[jenjang] = false
    } finally {
      memuat.value = false
    }
    return cache.value[jenjang]!
  }

  const config = (jenjang: JenjangAbsensi): AbsensiSettingsConfig =>
    cache.value[jenjang] ?? absensiSettingsBawaan(jenjang)

  const simpan = async (jenjang: JenjangAbsensi, cfgMentah: AbsensiSettingsConfig): Promise<void> => {
    const cfg = rapikanAbsensiSettings(jenjang, cfgMentah)
    const { error } = await client
      .from('absensi_settings')
      .upsert({ jenjang, config: cfg, updated_at: new Date().toISOString() }, { onConflict: 'jenjang' })
    if (error) {
      if (String(error.message || '').includes('absensi_settings')) {
        throw new Error('Tabel pengaturan absensi belum tersedia. Jalankan migrasi 0098_absensi_settings.sql di Supabase terlebih dahulu.')
      }
      throw error
    }
    cache.value[jenjang] = cfg
    dariDb.value[jenjang] = true
  }

  return { cache, dariDb, memuat, muat, config, simpan }
}
