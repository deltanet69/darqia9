import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang, nisSementaraDariId, ortuSiswaDariReg } from '../../../../utils/spmbFlow'
import { KOLOM_BARU_0163, KOLOM_BARU_0164, calonDariSpmb, selaraskanMasterDariSpmb } from '../../../../../app/utils/dataMasterSiswa'
import { kirimTagihanTahapAwalOtomatis } from '../../../../utils/spmbTahapAwal'

// POST /api/admin/spmb/flow/penempatan
// Langkah terakhir alur SPMB: pendaftar yang LULUS dibuatkan data di tabel
// students sebagai "Calon Siswa" (tanpa kelas/rombel, jadi tidak muncul di
// Manajemen Kelas). Data tetap tercatat supaya Keuangan dan Portal Orang Tua
// terhubung. NIS = NIS sementara dari ID pendaftaran (diganti NIS resmi saat
// tahun ajaran dimulai); jurusan tetap dibaca dari data pendaftaran.
// NIS & student_id ditulis juga ke pendaftaran agar semua panel tetap sinkron.
// Idempoten: menjalankan ulang tidak membuat siswa ganda (kunci student_id pendaftaran, lalu NISN bila ada).
// NISN boleh kosong (data impor TU): orang tua melengkapinya di Portal Orang Tua, login sementara memakai NIS.
// Body `kode` (opsional): Kode Keuangan aktif sejenjang. Dipasang ke keuangan_siswa tanpa menimpa kode
// yang sudah ada, lalu tagihan Tingkat 1 (= administrasi Tahap 1) dirilis. Hanya untuk siswa Calon Siswa;
// gagal memasang kode tidak menggagalkan penempatan (kode bisa dipasang belakangan di menu Keuangan).
const NAMA_KELAS = 'SPMB 2027/2028'

export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu siswa.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 siswa sekali proses.' })
  const kode = typeof b?.kode === 'string' ? b.kode.trim() : ''

  const admin = await serverSupabaseServiceRole(event)
  let paket: { kode: string, grade: string } | null = null
  if (kode) {
    const { data } = await admin.from('keuangan_paket').select('kode, grade, aktif').eq('kode', kode).maybeSingle()
    if (!data?.aktif) throw createError({ statusCode: 400, statusMessage: 'Kode Keuangan tidak ditemukan atau sudah nonaktif.' })
    paket = data
  }
  const { data: regs } = await admin.from('spmb_registrations').select('*').in('id', regIds)

  // Kolom migrasi 0163/0164 mungkin belum ada: patch/insert hanya menyertakan
  // kolom yang benar-benar ada (probe per migrasi) agar penempatan tidak gagal.
  const [{ error: e0163 }, { error: e0164 }] = await Promise.all([
    admin.from('students').select(KOLOM_BARU_0163.join(', ')).limit(1),
    admin.from('students').select(KOLOM_BARU_0164.join(', ')).limit(1)
  ])
  const kolomBelumAda = [...(e0163 ? KOLOM_BARU_0163 : []), ...(e0164 ? KOLOM_BARU_0164 : [])]
  const saringKolom = (obj: Record<string, unknown>) => Object.fromEntries(
    Object.entries(obj).filter(([k, v]) => v !== null && v !== undefined && v !== '' && !kolomBelumAda.includes(k))
  )
  // Isi field master yang kosong dari SPMB (master dipertahankan, kontak terbaru).
  // Dipakai untuk siswa tertaut lama maupun yang sudah pernah ditempatkan, agar
  // data orang tua yang dulu hanya nama+pekerjaan ikut terisi HP/email/dll.
  const selaraskanSiswa = async (studentId: string, reg: any) => {
    const { data: baris } = await admin.from('students').select('*').eq('id', studentId).maybeSingle()
    if (!baris) return
    const { patch } = selaraskanMasterDariSpmb(baris, reg, { kolomAda: Object.keys(baris) })
    if (Object.keys(patch).length) await admin.from('students').update(patch).eq('id', studentId)
    const ortu = ortuSiswaDariReg(reg, studentId)
    if (ortu.length) await admin.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship', ignoreDuplicates: true })
  }

  const hasil: Array<{ id: string, keadaan: string, nis?: string, kode?: 'terpasang' | 'gagal' | 'beda_jenjang' }> = []
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as any
    if (!r) { hasil.push({ id, keadaan: 'tidak_ditemukan' }); continue }
    if (r.student_id) {
      // Sudah tercatat: tetap selaraskan field master yang kosong dari SPMB (idempoten).
      await selaraskanSiswa(r.student_id, r)
      // Kode keuangan tetap bisa dipasang dari Langkah 5 selama masih Calon Siswa.
      let kodeHasil: 'terpasang' | 'gagal' | 'beda_jenjang' | undefined
      if (paket && r.nis) {
        const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))
        const { data: s } = await admin.from('students').select('student_status').eq('id', r.student_id).maybeSingle()
        if (s?.student_status === 'Calon Siswa') kodeHasil = paket.grade !== jenjang ? 'beda_jenjang' : await pasangTahap1(admin, jenjang, r.nis, paket.kode)
      }
      hasil.push({ id, keadaan: 'sudah_ditempatkan', nis: r.nis || undefined, kode: kodeHasil })
      continue
    }
    if (r.keputusan_tes !== 'Lulus') { hasil.push({ id, keadaan: 'belum_lulus' }); continue }
    const nisn = String(r.s_nisn || '').trim()
    const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))

    // Siswa dengan NISN yang sama sudah ada -> tautkan, jangan buat ganda.
    const { data: lama } = nisn ? await admin.from('students').select('id, nis, student_status').eq('nisn', nisn).maybeSingle() : { data: null }
    let studentId = lama?.id as string | undefined
    let nis = (lama?.nis as string) || String(r.nis || '')
    if (studentId) {
      // Taut siswa lama: master dipertahankan, yang kosong diisi dari SPMB.
      await selaraskanSiswa(studentId, r)
    }
    if (!studentId) {
      if (!nis) nis = nisSementaraDariId(r.id)
      // Siswa baru langsung terisi selengkap mungkin dari SPMB (termasuk
      // father_*/mother_* penuh), bukan hanya sebagian field pokok.
      const calon = saringKolom(calonDariSpmb(r))
      const { data: baru, error } = await admin.from('students').insert({
        ...calon,
        nis,
        nisn: nisn || null,
        name: r.s_nama,
        gender: calon.gender || 'L',
        grade: jenjang,
        class_id: null,
        religion: calon.religion || 'Islam',
        phone: calon.phone || r.o_hp || null,
        entry_year: 2027,
        student_status: 'Calon Siswa',
        active: true
      }).select('id').single()
      if (error || !baru) { hasil.push({ id, keadaan: 'gagal_buat_siswa' }); continue }
      studentId = baru.id

      // Data orang tua/wali ke student_parents (dari blok formulir 0109 bila ada, jika tidak dari kolom penerima notifikasi).
      const ortu = ortuSiswaDariReg(r, studentId!)
      if (ortu.length) await admin.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship' })
    }

    const { error: eUp } = await admin.from('spmb_registrations').update({
      kelas: NAMA_KELAS,
      nis,
      student_id: studentId,
      ditempatkan_at: new Date().toISOString(),
      status: 'Diterima'
    }).eq('id', id)
    if (eUp) { hasil.push({ id, keadaan: 'gagal_sinkron_pendaftaran' }); continue }
    // Siswa lama yang sudah aktif (tertaut lewat NISN) tidak disentuh keuangannya.
    const kodeHasil = !paket || (lama && lama.student_status !== 'Calon Siswa') ? undefined
      : paket.grade !== jenjang ? 'beda_jenjang' as const
        : await pasangTahap1(admin, jenjang, nis, paket.kode)
    hasil.push({ id, keadaan: lama ? 'tertaut_siswa_lama' : 'ditempatkan', nis, kode: kodeHasil })
  }
  // Tercatat sebagai Siswa SPMB: tagihan Pembayaran Tahap Awal masuk antrean
  // WA (saklar otomatis + setingan lengkap; dedupe sama dengan pemicu
  // keputusan Lulus, jadi tidak pernah dobel).
  const baruTercatat = hasil
    .filter(h => ['ditempatkan', 'tertaut_siswa_lama', 'sudah_ditempatkan'].includes(h.keadaan))
    .map(h => h.id)
  const tagihanTahapAwal = baruTercatat.length
    ? await kirimTagihanTahapAwalOtomatis(admin, baruTercatat)
    : null
  return { ok: true, hasil, tagihanTahapAwal }
})

// ignoreDuplicates: penetapan kode & rilis yang sudah ada tidak ditimpa (idempoten).
async function pasangTahap1(admin: any, grade: string, nis: string, kode: string): Promise<'terpasang' | 'gagal'> {
  const { error: eKode } = await admin.from('keuangan_siswa').upsert({ grade, nis, kode }, { onConflict: 'grade,nis', ignoreDuplicates: true })
  if (eKode) return 'gagal'
  const { error: eRilis } = await admin.from('keuangan_rilis_tagihan').upsert({ grade, nis, tingkat: 0, oleh: 'Panitia SPMB' }, { onConflict: 'grade,nis,tingkat', ignoreDuplicates: true })
  return eRilis ? 'gagal' : 'terpasang'
}
