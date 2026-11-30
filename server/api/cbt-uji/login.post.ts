import { bukaUji, galatDb, petaBankUji, type PengujiBaris, type SesiBaris } from '../../utils/cbtUji'

// Profil + daftar pengujian milik pengguna yang login (juga dipakai kartu dashboard).
export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const { db, uid } = ctx
  const { data: penguji, error } = await db.from('uji_bank_penguji').select('id, source, bank_id, user_id').eq('user_id', uid).order('created_at', { ascending: false })
  galatDb(error)
  const daftar = (penguji || []) as PengujiBaris[]
  const bank = await petaBankUji(db, daftar)
  const ada = daftar.filter(p => bank.has(p.id))

  const { data: profil } = await db.from('profiles').select('name').eq('id', uid).maybeSingle()
  const nama = String(profil?.name || '').trim() || ctx.email

  const mulaiSesi = new Set<string>()
  if (ada.length) {
    const { data: sesi } = await db.from('uji_bank_sesi').select('penguji_id, mulai_pada').in('penguji_id', ada.map(p => p.id)).is('dikumpulkan', null)
    for (const s of (sesi || []) as Pick<SesiBaris, 'penguji_id' | 'mulai_pada'>[]) if (s.mulai_pada) mulaiSesi.add(s.penguji_id)
  }

  // Satu kueri per bank: jumlah soal tersedia per jenis.
  const tersedia = async (p: PengujiBaris) => {
    const { data } = await db.from(p.source === 'cbt' ? 'questions' : 'ujian_harian_questions').select('type').eq('bank_id', p.bank_id).limit(5000)
    const j = { pg: 0, isian: 0, esai: 0, interaktif: 0 }
    for (const r of data || []) {
      const k = String((r as any).type).toLowerCase() as keyof typeof j
      if (k in j) j[k]++
    }
    return j
  }
  const jumlah = await Promise.all(ada.map(tersedia))

  const g = ctx.body.grade === 'SMP' || ctx.body.grade === 'SMK' ? ctx.body.grade : 'SMK'
  const mulai = new Date(Date.now() - 60_000).toISOString()
  return {
    serverNow: new Date().toISOString(),
    wajibAplikasi: false,
    siswa: {
      nama, nis: ctx.email, nisn: '', jenjang: g, gender: 'L', kelas: null, tempatLahir: null, tanggalLahir: null,
      agama: null, angkatan: null, token: 'UJI', ruang: null
    },
    ujian: ada.map((p, i) => {
      const b = bank.get(p.id)
      return {
        source: 'uji', id: p.id, jenis: 'uji', mulai, durasi: 90, terkunci: false,
        nama: b.name || b.code, mapel: b.subject, statusUjian: 'berlangsung',
        statusSiswa: mulaiSesi.has(p.id) ? 'berlangsung' : 'belum_mulai', dikumpulkan: null,
        kelas: b.classroom, bankSource: p.source, jumlahTersedia: jumlah[i]
      }
    })
  }
})
