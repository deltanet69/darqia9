import { gerbangSuperadminPengujian, konfigurasiTesCalon, PESAN_SQL_0186, tabelPengujianAda } from '../../../../utils/spmbPengujian'

// POST /api/admin/spmb/pengujian { jenjang, guruIds[], batas_at, mode, catatan }
// Superadmin menugaskan guru penguji. Mode persis menyalin jumlah/durasi/acak
// konfigurasi ujian calon terdekat; mode semua = seluruh bank tanpa durasi.
// Guru tanpa akun portal dilewati (tidak bisa membuka tugasnya) dan dilaporkan.
export default defineEventHandler(async (event) => {
  const { supabase, email } = await gerbangSuperadminPengujian(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, any> | null
  const jenjang = b?.jenjang === 'SMK' ? 'SMK' : b?.jenjang === 'SMP' ? 'SMP' : null
  const guruIds = Array.isArray(b?.guruIds) ? [...new Set(b.guruIds.filter((x: any) => typeof x === 'string'))].slice(0, 100) : []
  const mode = b?.mode === 'semua' ? 'semua' : 'persis'
  const batas = typeof b?.batas_at === 'string' ? new Date(b.batas_at) : new Date(NaN)
  if (!jenjang || !guruIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih jenjang dan minimal satu guru penguji.' })
  if (Number.isNaN(batas.getTime())) throw createError({ statusCode: 400, statusMessage: 'Batas selesai pengujian tidak valid.' })

  const cek = await supabase.from('spmb_pengujian_assignment').select('id').limit(1)
  if (!tabelPengujianAda(cek.error)) throw createError({ statusCode: 409, statusMessage: PESAN_SQL_0186 })

  const [{ data: guruRows }, { data: sets }, { data: ada }, konfig] = await Promise.all([
    supabase.from('teachers').select('id, name, user_id').in('id', guruIds),
    supabase.from('spmb_set_soal').select('id, nama').eq('jenjang', jenjang).order('created_at').limit(1),
    supabase.from('spmb_pengujian_assignment').select('guru_id, status').eq('jenjang', jenjang).in('guru_id', guruIds),
    konfigurasiTesCalon(supabase)
  ])
  const sudahAktif = new Set((ada || []).filter((t: any) => t.status !== 'selesai').map((t: any) => String(t.guru_id)))
  const baris: any[] = []
  const dilewati: string[] = []
  for (const g of guruRows || []) {
    if (!g.user_id) { dilewati.push(`${g.name} (belum punya akun portal)`); continue }
    if (sudahAktif.has(String(g.id))) { dilewati.push(`${g.name} (sudah ada assignment aktif)`); continue }
    baris.push({
      jenjang,
      set_id: sets?.[0]?.id || null,
      set_nama: sets?.[0]?.nama || `Bank Soal SPMB ${jenjang}`,
      guru_id: String(g.id),
      guru_nama: g.name,
      guru_user_id: g.user_id,
      mode,
      jumlah_soal: mode === 'persis' ? konfig.jumlah_soal : null,
      durasi_menit: mode === 'persis' ? konfig.durasi_menit : null,
      acak: mode === 'persis' ? konfig.acak_soal : false,
      batas_at: batas.toISOString(),
      catatan_superadmin: typeof b?.catatan === 'string' ? b.catatan.trim().slice(0, 1000) || null : null,
      ditugaskan_oleh: email
    })
  }
  if (baris.length) {
    const { error } = await supabase.from('spmb_pengujian_assignment').insert(baris)
    if (error) throw createError({ statusCode: 502, statusMessage: 'Assignment gagal disimpan. Coba lagi.' })
  }
  return { ok: true, ditugaskan: baris.length, dilewati }
})
