import { defineEventHandler, getQuery } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'

// Data TV Absensi (halaman publik /absensi/[kode]):
// roster siswa ASLI per kelas dari tabel students + presensi HARI INI dari
// tabel attendance — sumber yang sama dengan Admin Portal & Portal Ortu.
// Kelas ditentukan lewat ?kelas=Nama1,Nama2 (dari Setup Absensi) atau
// di-resolve dari ?kode=10abc (tingkat 10, 3 kelas pertama tingkat itu).
const PETA_TINGKAT: Record<string, string> = { '7': 'VII', '8': 'VIII', '9': 'IX', '10': 'X', '11': 'XI', '12': 'XII' }

const tingkatDariNama = (nama: string): string => {
  const bersih = String(nama || '').trim().toUpperCase()
  const romawi = bersih.match(/^(XII|XI|IX|VIII|VII|X)(?=[\s.\-]|$)/)
  if (romawi) return romawi[1]
  const angka = bersih.match(/^(\d{1,2})(?=[\s.\-]|$)/)
  if (angka && PETA_TINGKAT[angka[1]]) return PETA_TINGKAT[angka[1]]
  return ''
}

const STATUS_TV: Record<string, string> = {
  tepat_waktu: 'tepat', terlambat: 'terlambat', alpa: 'alpa', izin: 'izin', sakit: 'sakit'
}
const tvCache = new Map<string, { at: number; data: any }>()
const TTL_TV_MS = 10_000

export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const supabase = serverSupabaseServiceRole(event)

  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]))
  const tanggal = `${parts.year}-${parts.month}-${parts.day}`
  const cacheKey = `${String(q.kelas || '')}|${String(q.kode || '')}|${tanggal}`
  const cached = tvCache.get(cacheKey)
  if (cached && Date.now() - cached.at < TTL_TV_MS) return cached.data
  const menitWib = (Number(parts.hour) % 24) * 60 + Number(parts.minute)
  const jamDariTs = (ts: string | null) => {
    if (!ts) return null
    const d = new Date(ts)
    if (Number.isNaN(d.getTime())) return null
    return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).replace(/\./g, ':')
  }

  let namaKelas: string[] = String(q.kelas || '').split(',').map(x => x.trim()).filter(Boolean)

  // Mode HALAMAN dari Setup Absensi: slug simpel <tingkat-angka><a|b>,
  // contoh 10a = Kelas 10 Halaman A, 8b = Kelas 8 Halaman B. Pembagian
  // kelasnya membaca absensi_settings (sumber yang sama dengan Setup).
  const kodeMentah = String(q.kode || '')
  const cocokHalaman = kodeMentah.match(/^(\d{1,2})([ab])$/i)
  let modeHalaman: { tingkat: string; halaman: 'A' | 'B'; jenjang: 'SMP' | 'SMK' } | null = null
  if (cocokHalaman && !namaKelas.length) {
    const angka = cocokHalaman[1]
    const tingkat = PETA_TINGKAT[angka]
    if (tingkat) {
      modeHalaman = {
        tingkat,
        halaman: cocokHalaman[2].toUpperCase() as 'A' | 'B',
        jenjang: Number(angka) <= 9 ? 'SMP' : 'SMK'
      }
    }
  }


  const { data: semuaKelas } = await supabase.from('classes').select('id, name').eq('active', true).order('name')
  const daftarKelas = semuaKelas || []

  if (!namaKelas.length) {
    const kode = String(q.kode || '10abc')
    const cocokKode = kode.match(/^(\d+)([a-z]+)$/i)
    const tingkat = PETA_TINGKAT[cocokKode ? cocokKode[1] : '10'] || 'X'
    const jumlah = cocokKode ? cocokKode[2].length : 3
    namaKelas = daftarKelas.filter(k => tingkatDariNama(k.name) === tingkat).slice(0, jumlah).map(k => k.name)
  }

  if (modeHalaman) {
    const bawaan: Record<string, { a: number; b: number }> = {
      VII: { a: 3, b: 3 }, VIII: { a: 4, b: 3 }, IX: { a: 3, b: 3 },
      X: { a: 3, b: 3 }, XI: { a: 3, b: 3 }, XII: { a: 3, b: 3 }
    }
    let cfg = bawaan[modeHalaman.tingkat] || { a: 3, b: 3 }
    try {
      const { data: setelan } = await supabase.from('absensi_settings').select('config').eq('jenjang', modeHalaman.jenjang).maybeSingle()
      const dariDb = (setelan as any)?.config?.[modeHalaman.tingkat]
      if (dariDb && Number(dariDb.a) > 0) cfg = { a: Number(dariDb.a), b: Number(dariDb.b) || 0 }
    } catch { /* tabel belum ada: pakai bawaan */ }
    const kelasTingkat = daftarKelas.filter(k => tingkatDariNama(k.name) === modeHalaman.tingkat).map(k => k.name)
    namaKelas = modeHalaman.halaman === 'A'
      ? kelasTingkat.slice(0, cfg.a)
      : kelasTingkat.slice(cfg.a, cfg.a + cfg.b)
  }

  const kelasTerpilih = daftarKelas.filter(k => namaKelas.includes(k.name))
  if (!kelasTerpilih.length) return { tanggal, classes: [] }

  const { data: siswaRows } = await supabase
    .from('students')
    .select('id, name, nis, class_id')
    .eq('active', true)
    .in('class_id', kelasTerpilih.map(k => k.id))
    .order('name')
  const siswa = siswaRows || []

  // Presensi hari ini untuk semua siswa (difilter di server per tanggal,
  // lalu dipasangkan per siswa di sini) — satu query, tanpa N+1.
  let presRes: any = await supabase
    .from('attendance')
    .select('student_id, time_in, time_out, status, deleted_at')
    .eq('attendance_date', tanggal)
    .is('deleted_at', null)
    .limit(5000)
  if (presRes.error) {
    presRes = await supabase
      .from('attendance')
      .select('student_id, time_in, time_out, status')
      .eq('attendance_date', tanggal)
      .limit(5000)
  }
  const presRows = presRes.data
  const petaPres = new Map<string, any>()
  for (const r of presRows || []) petaPres.set(r.student_id, r)

  // Batas alpa mengikuti ambang Setup Absensi (kolom siswa_toleransi_max).
  let batasAlpa = 7 * 60
  try {
    const { data: aturTv } = await supabase.from('absensi_pengaturan').select('siswa_toleransi_max').eq('id', 1).maybeSingle()
    const m = String((aturTv as any)?.siswa_toleransi_max || '').match(/^(\d{1,2}):(\d{2})$/)
    if (m) batasAlpa = Number(m[1]) * 60 + Number(m[2])
  } catch { /* pakai bawaan 07:00 */ }
  const lewatBatasAlpa = menitWib > batasAlpa
  const namaDariId = new Map(kelasTerpilih.map(k => [k.id, k.name]))

  const payload = {
    tanggal,
    classes: namaKelas.map(nama => ({
      name: nama,
      students: siswa
        .filter(s => namaDariId.get(s.class_id) === nama)
        .map(s => {
          const pres = petaPres.get(s.id)
          const status = pres ? (STATUS_TV[pres.status] || 'menunggu') : (lewatBatasAlpa ? 'alpa' : 'menunggu')
          return {
            id: s.id,
            name: s.name,
            nis: s.nis || '',
            masuk: jamDariTs(pres?.time_in ?? null),
            keluar: jamDariTs(pres?.time_out ?? null),
            status
          }
        })
    }))
  }
  if (tvCache.size > 40) tvCache.clear()
  tvCache.set(cacheKey, { at: Date.now(), data: payload })
  return payload
})
