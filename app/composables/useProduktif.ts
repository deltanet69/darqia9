// Mapel Produktif SMK (migrasi 0132): per kelas, sub mapel dibagi ke paket ujian Produktif 1 / 2 beserta guru pengampunya.
// Bila migrasi belum dijalankan, semua fungsi mengembalikan data kosong (fitur lain tetap jalan).
export interface BarisProduktif {
  id?: string
  kelas_id: string
  paket: 1 | 2
  mapel_id: string
  induk_mapel_id: string | null
  guru_id: string | null
  urutan: number
}

export interface DataProduktif {
  siap: boolean
  baris: BarisProduktif[]
  // Id mapel ujian "Produktif 1" / "Produktif 2".
  mapelPaket: Partial<Record<1 | 2, string>>
}

export const paketDariMapel = (data: DataProduktif, subjectId?: string | null): 1 | 2 | null =>
  subjectId === data.mapelPaket[1] ? 1 : subjectId === data.mapelPaket[2] ? 2 : null

// Penugasan sub mapel diperlakukan seperti baris jadwal (kelas, mapel, guru) tanpa jam:
// CBT memakai mapel ujian Produktif 1/2, LMS & agenda memakai sub mapelnya.
export const barisAmpuProduktif = (data: DataProduktif, sumber: 'cbt' | 'ujian_harian') => data.baris
  .filter(b => b.guru_id)
  .map(b => ({ class_id: b.kelas_id, subject_id: sumber === 'cbt' ? data.mapelPaket[b.paket] ?? '' : b.mapel_id, teacher_id: b.guru_id }))
  .filter(b => b.subject_id)

// Cache sesi klien: produktif jarang berubah, jangan 2 query tiap halaman admin dibuka.
let cacheProduktif: Promise<DataProduktif> | null = null

export const useProduktif = () => {
  const client = useSupabaseClient()

  const muatBaru = async (): Promise<DataProduktif> => {
    const [baris, paket] = await Promise.all([
      client.from('produktif_sub_mapel' as any).select('id, kelas_id, paket, mapel_id, induk_mapel_id, guru_id, urutan').order('urutan'),
      client.from('subjects').select('id, produktif_paket' as any).not('produktif_paket' as any, 'is', null)
    ])
    if (baris.error || paket.error) return { siap: false, baris: [], mapelPaket: {} }
    const mapelPaket: DataProduktif['mapelPaket'] = {}
    for (const s of (paket.data ?? []) as any[]) if (s.produktif_paket === 1 || s.produktif_paket === 2) mapelPaket[s.produktif_paket as 1 | 2] = s.id
    return { siap: true, baris: (baris.data ?? []) as unknown as BarisProduktif[], mapelPaket }
  }

  const muat = (): Promise<DataProduktif> => {
    if (import.meta.client === false) return muatBaru()
    cacheProduktif ??= muatBaru().catch((e) => { cacheProduktif = null; throw e })
    return cacheProduktif
  }

  // Ganti seluruh pembagian untuk kelas-kelas satu kelompok (mis. X TKJ 1–3) dengan `baru`.
  const simpanKelompok = async (kelasIds: string[], lama: BarisProduktif[], baru: BarisProduktif[]) => {
    const kunci = (b: BarisProduktif) => `${b.kelas_id}:${b.mapel_id}`
    const tetap = new Set(baru.map(kunci))
    const hapus = lama.filter(b => kelasIds.includes(b.kelas_id) && b.id && !tetap.has(kunci(b))).map(b => b.id!)
    cacheProduktif = null
    if (hapus.length) {
      const { error } = await client.from('produktif_sub_mapel' as any).delete().in('id', hapus)
      if (error) throw error
    }
    if (baru.length) {
      const { error } = await client.from('produktif_sub_mapel' as any)
        .upsert(baru.map(({ id: _id, ...b }) => b) as any, { onConflict: 'kelas_id,mapel_id' })
      if (error) throw error
    }
  }

  return { muat, simpanKelompok }
}
