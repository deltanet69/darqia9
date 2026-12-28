import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { cariSiswaAsalLanjutan, jenjangKeyDariJenjang, kolomLanjutanAda, nisSementaraDariId, ortuSiswaDariReg } from '../../../../utils/spmbFlow'
import { salinFotoSiswa } from '../../../../utils/fotoSiswa'
import { aksiPenempatanLanjutan } from '../../../../../app/utils/spmbFlowCore'
import { KOLOM_BARU_0163, KOLOM_BARU_0164, calonDariSpmb, selaraskanMasterDariSpmb } from '../../../../../app/utils/dataMasterSiswa'
import { kirimTagihanTahapAwalOtomatis } from '../../../../utils/spmbTahapAwal'

// POST /api/admin/spmb/flow/penempatan
// Langkah terakhir alur SPMB: pendaftar yang LULUS dibuatkan data di tabel
// students sebagai "Calon Siswa" (tanpa kelas/rombel, jadi tidak muncul di
// Manajemen Kelas). Data tetap tercatat supaya Keuangan dan Portal Orang Tua
// terhubung. NIS = NIS sementara dari ID pendaftaran (diganti NIS resmi saat
// tahun ajaran dimulai); jurusan tetap dibaca dari data pendaftaran.
// NIS & student_id ditulis juga ke pendaftaran agar semua panel tetap sinkron.
// Idempoten: menjalankan ulang tidak membuat siswa ganda (kunci student_id pendaftaran, lalu NISN sejenjang bila ada).
// NISN boleh kosong (data impor TU): orang tua melengkapinya di Portal Orang Tua, login sementara memakai NIS.
// Body `kode` (opsional): Kode Keuangan aktif sejenjang. Dipasang ke keuangan_siswa tanpa menimpa kode
// yang sudah ada, lalu tagihan Tingkat 1 (= administrasi Tahap 1) dirilis. Hanya untuk siswa Calon Siswa;
// gagal memasang kode tidak menggagalkan penempatan (kode bisa dipasang belakangan di menu Keuangan).
//
// LANJUTAN INTERNAL (migrasi 0193): pendaftar yang NISN-nya (cadangan NIK+
// tanggal lahir) sama dengan siswa AKTIF jenjang lain adalah anak lanjutan
// (mis. SMP IT BCA -> SMK). Satu orang, dua enrollment: record jenjang asal
// TIDAK disentuh; dibuatkan record Calon Siswa BARU di jenjang tujuan dengan
// NIS sementara sendiri, biodata+foto disalin, siswa_asal_id menunjuk record
// asal, kode keuangan tujuan dipasang hanya di record baru. Admin wajib
// mengonfirmasi dulu (endpoint lanjutan): belum konfirmasi = penempatan
// ditahan ('menunggu_konfirmasi_lanjutan'), tidak menaut diam-diam. "Bukan
// orang yang sama" = record baru tanpa tautan, tanda di pendaftaran tetap
// terbaca TU. Pendaftaran lama yang terlanjur tertaut ke record jenjang asal
// diperbaiki di sini juga ('diperbaiki_lanjutan') selama belum ada kode/
// pembayaran di jenjang tujuan; bila sudah ada, ditolak aman
// ('perlu_perbaikan_manual') agar tidak ada data keuangan yang berpindah diam-diam.
const NAMA_KELAS = 'SPMB 2027/2028'
// Kolom biodata yang boleh disalin dari record asal mengisi yang kosong di calon.
const KOLOM_SALIN_ASAL = [
  'gender', 'birth_place', 'birth_date', 'nik', 'family_card_number', 'religion',
  'child_status', 'address', 'rt', 'rw', 'village', 'district', 'city',
  'province', 'postal_code', 'phone', 'email'
]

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
  const kolomLanjutan = await kolomLanjutanAda(admin)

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

  // Buat record Calon Siswa baru di jenjang tujuan. `asal` (baris students
  // jenjang asal, bila lanjutan terkonfirmasi) hanya MENGISI biodata yang
  // kosong dari pendaftaran; record asal sendiri tidak diubah sama sekali.
  const buatCalonBaru = async (r: any, jenjang: string, nis: string, nisn: string, asal: any | null) => {
    const calon: Record<string, unknown> = { ...calonDariSpmb(r) }
    if (asal) {
      for (const k of [...KOLOM_SALIN_ASAL, ...Object.keys(asal).filter(k => /^(father|mother|guardian)_/.test(k))]) {
        if ((calon[k] === '' || calon[k] === null || calon[k] === undefined) && asal[k] !== '' && asal[k] !== null && asal[k] !== undefined) {
          calon[k] = asal[k]
        }
      }
      if (!calon.previous_school) {
        calon.previous_school = asal.grade === 'SMP' ? 'SMP IT Bina Cendekia Assalam (BCA)' : 'SMK IT Attaqwa 9'
      }
    }
    const bersih = saringKolom(calon)
    const { data: baru, error } = await admin.from('students').insert({
      ...bersih,
      nis,
      nisn: nisn || null,
      name: r.s_nama,
      gender: bersih.gender || 'L',
      grade: jenjang,
      class_id: null,
      religion: bersih.religion || 'Islam',
      phone: bersih.phone || r.o_hp || null,
      entry_year: 2027,
      student_status: 'Calon Siswa',
      active: true,
      ...(asal && kolomLanjutan.siswaAsal ? { siswa_asal_id: asal.id } : {})
    }).select('id').single()
    if (error || !baru) {
      // Hanya kode error + id pendaftaran: detail Postgres bisa memuat NIK/NISN.
      console.error('[spmb-penempatan] gagal buat siswa', r.id, error?.code || 'tanpa-data')
      return null
    }
    const studentId = baru.id as string
    // Data orang tua/wali ke student_parents (dari blok formulir 0109 bila ada,
    // jika tidak dari kolom penerima notifikasi; anak lanjutan tanpa blok
    // formulir menyalin baris orang tua dari record asal).
    let ortu = ortuSiswaDariReg(r, studentId)
    if (!ortu.length && asal) {
      const { data: ortuAsal } = await admin.from('student_parents').select('*').eq('student_id', asal.id)
      ortu = (ortuAsal || []).map((o: any) => {
        const { id: _id, created_at: _c, updated_at: _u, ...sisa } = o
        return { ...sisa, student_id: studentId }
      })
    }
    if (ortu.length) await admin.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship' })
    if (asal?.nis) await salinFotoSiswa(String(asal.nis), nis)
    return studentId
  }

  const sinkronPendaftaran = async (id: string, nis: string, studentId: string, asalId: string | null) => {
    const { error } = await admin.from('spmb_registrations').update({
      kelas: NAMA_KELAS,
      nis,
      student_id: studentId,
      ditempatkan_at: new Date().toISOString(),
      status: 'Diterima',
      ...(kolomLanjutan.regLanjutan && asalId
        ? { lanjutan_student_id: asalId, lanjutan_status: 'tertaut', lanjutan_dicatat_at: new Date().toISOString() }
        : {})
    }).eq('id', id)
    if (error) console.error('[spmb-penempatan] gagal sinkron pendaftaran', id, error.code || 'tanpa-kode')
    return !error
  }

  const hasil: Array<{ id: string, keadaan: string, nis?: string, kode?: 'terpasang' | 'gagal' | 'beda_jenjang' }> = []
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as any
    if (!r) { hasil.push({ id, keadaan: 'tidak_ditemukan' }); continue }
    const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))
    const nisn = String(r.s_nisn || '').trim()

    if (r.student_id) {
      const { data: s } = await admin.from('students')
        .select(`id, nis, grade, student_status${kolomLanjutan.siswaAsal ? ', siswa_asal_id' : ''}`)
        .eq('id', r.student_id).maybeSingle()
      if (s && s.grade !== jenjang) {
        // Terlanjur tertaut ke record jenjang asal (kasus Soma & Iqbal):
        // perbaiki jadi enrollment tujuan terpisah, asal tidak disentuh.
        // Guard: belum ada kode/pembayaran jenjang tujuan dan belum ada
        // record tujuan lain ber-NISN sama — kalau sudah ada, jangan nebak.
        const nisBaru = nisSementaraDariId(r.id)
        const [{ data: kodeTujuan }, { data: rekapTujuan }, { data: tujuanLain }] = await Promise.all([
          admin.from('keuangan_siswa').select('kode').eq('grade', jenjang).eq('nis', nisBaru).maybeSingle(),
          admin.from('keuangan_rekap').select('dibayar').eq('grade', jenjang).eq('nis', nisBaru),
          nisn
            ? admin.from('students').select('id').eq('grade', jenjang).eq('nisn', nisn).maybeSingle()
            : Promise.resolve({ data: null })
        ])
        const sudahBayarTujuan = (rekapTujuan || []).some((x: any) => Number(x.dibayar) > 0)
        if (kodeTujuan || sudahBayarTujuan || tujuanLain) {
          hasil.push({ id, keadaan: 'perlu_perbaikan_manual', nis: r.nis || undefined })
          continue
        }
        const { data: asal } = await admin.from('students').select('*').eq('id', s.id).maybeSingle()
        const studentId = await buatCalonBaru(r, jenjang, nisBaru, nisn, asal)
        if (!studentId) { hasil.push({ id, keadaan: 'gagal_buat_siswa' }); continue }
        if (!(await sinkronPendaftaran(id, nisBaru, studentId, s.id))) {
          hasil.push({ id, keadaan: 'gagal_sinkron_pendaftaran' }); continue
        }
        const kodeHasil = !paket ? undefined
          : paket.grade !== jenjang ? 'beda_jenjang' as const
            : await pasangTahap1(admin, jenjang, nisBaru, paket.kode)
        hasil.push({ id, keadaan: 'diperbaiki_lanjutan', nis: nisBaru, kode: kodeHasil })
        continue
      }
      // Sudah tercatat di jenjang tujuan: selaraskan field master yang kosong
      // dari SPMB (idempoten).
      await selaraskanSiswa(r.student_id, r)
      // Kode keuangan tetap bisa dipasang dari Langkah 5 selama masih Calon Siswa.
      let kodeHasil: 'terpasang' | 'gagal' | 'beda_jenjang' | undefined
      if (paket && r.nis) {
        if (s?.student_status === 'Calon Siswa') kodeHasil = paket.grade !== jenjang ? 'beda_jenjang' : await pasangTahap1(admin, jenjang, r.nis, paket.kode)
      }
      hasil.push({ id, keadaan: 'sudah_ditempatkan', nis: r.nis || undefined, kode: kodeHasil })
      continue
    }
    if (r.keputusan_tes !== 'Lulus') { hasil.push({ id, keadaan: 'belum_lulus' }); continue }

    // Siswa sejenjang dengan NISN sama sudah ada -> tautkan, jangan buat ganda.
    // Siswa jenjang LAIN dengan NISN/NIK sama = kandidat lanjutan internal.
    const { data: sejenjang } = nisn
      ? await admin.from('students').select('id, nis, student_status').eq('nisn', nisn).eq('grade', jenjang).maybeSingle()
      : { data: null }
    const kandidat = sejenjang ? null : await cariSiswaAsalLanjutan(admin, r)
    const konfirmasi = kolomLanjutan.regLanjutan && (r.lanjutan_status === 'tertaut' || r.lanjutan_status === 'bukan')
      ? r.lanjutan_status as 'tertaut' | 'bukan'
      : null
    const aksi = aksiPenempatanLanjutan({
      jenjangTujuan: jenjang,
      gradeTertaut: null,
      adaSejenjang: !!sejenjang,
      adaKandidatBedaJenjang: !!kandidat,
      konfirmasi
    })

    if (aksi === 'menunggu_konfirmasi') {
      // Jangan menaut diam-diam ke record jenjang asal (itu bug lamanya):
      // admin konfirmasi dulu di Langkah 4/5.
      hasil.push({ id, keadaan: 'menunggu_konfirmasi_lanjutan' })
      continue
    }
    if (aksi === 'taut_sejenjang' && sejenjang) {
      const nis = (sejenjang.nis as string) || String(r.nis || '') || nisSementaraDariId(r.id)
      await selaraskanSiswa(sejenjang.id, r)
      if (!(await sinkronPendaftaran(id, nis, sejenjang.id, null))) {
        hasil.push({ id, keadaan: 'gagal_sinkron_pendaftaran' }); continue
      }
      // Siswa sejenjang yang sudah aktif tidak disentuh keuangannya.
      const kodeHasil = !paket || sejenjang.student_status !== 'Calon Siswa' ? undefined
        : paket.grade !== jenjang ? 'beda_jenjang' as const
          : await pasangTahap1(admin, jenjang, nis, paket.kode)
      hasil.push({ id, keadaan: 'tertaut_siswa_lama', nis, kode: kodeHasil })
      continue
    }

    // Record Calon Siswa baru (pendaftar luar, bukan orang yang sama, atau
    // lanjutan terkonfirmasi dengan tautan ke record asal).
    let asal: any = null
    if (aksi === 'buat_baru_tertaut') {
      const asalId = (kolomLanjutan.regLanjutan && r.lanjutan_student_id) || kandidat?.id
      if (asalId) {
        const { data } = await admin.from('students').select('*').eq('id', asalId).maybeSingle()
        if (data && data.grade !== jenjang) asal = data
      }
      if (!asal) { hasil.push({ id, keadaan: 'menunggu_konfirmasi_lanjutan' }); continue }
    }
    const nis = String(r.nis || '') || nisSementaraDariId(r.id)
    const studentId = await buatCalonBaru(r, jenjang, nis, nisn, asal)
    if (!studentId) { hasil.push({ id, keadaan: 'gagal_buat_siswa' }); continue }
    if (!(await sinkronPendaftaran(id, nis, studentId, asal?.id || null))) {
      hasil.push({ id, keadaan: 'gagal_sinkron_pendaftaran' }); continue
    }
    const kodeHasil = !paket ? undefined
      : paket.grade !== jenjang ? 'beda_jenjang' as const
        : await pasangTahap1(admin, jenjang, nis, paket.kode)
    hasil.push({ id, keadaan: asal ? 'ditempatkan_lanjutan' : 'ditempatkan', nis, kode: kodeHasil })
  }
  // Tercatat sebagai Siswa SPMB: tagihan Pembayaran Tahap Awal masuk antrean
  // WA (saklar otomatis + setingan lengkap; dedupe sama dengan pemicu
  // keputusan Lulus, jadi tidak pernah dobel).
  const baruTercatat = hasil
    .filter(h => ['ditempatkan', 'ditempatkan_lanjutan', 'diperbaiki_lanjutan', 'tertaut_siswa_lama', 'sudah_ditempatkan'].includes(h.keadaan))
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
