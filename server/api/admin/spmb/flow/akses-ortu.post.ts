import { gerbangAdminUsers } from '../../../../utils/adminUsersGate'
import { catatLogServer } from '../../../../utils/catatLogServer'
import { hashSandiOrtu, sandiAcakOrtu } from '../../../../utils/ortuSandi'
import { DOMAIN_SPMB, antrikanWaFlow, jenjangKeyDariJenjang, kolomLanjutanAda, renderTemplateFlow, type BarisRegFlow } from '../../../../utils/spmbFlow'
import { nomorWa62 } from '../../../../utils/spmbWaTemplate'
import { LABEL_WA_AKSES } from '../../../../../app/utils/spmbFlowCore'
import { KUNCI_TPL_LUNAS, LABEL_WA_LUNAS, setinganTahapAwalLengkap } from '../../../../../app/utils/spmbTahapAwalCore'
import { ambilSetinganTahapAwal, isiTemplateTahapAwal, konteksTahapAwal, variabelTahapAwal } from '../../../../utils/spmbTahapAwal'

const ISI_AKSES_BAWAAN = 'Assalamu’alaikum Bapak/Ibu {nama_wali}.\n\nAkses Portal Orang Tua untuk ananda {nama_anak} sudah aktif.\n\nAlamat: {link_portal}\nMasuk dengan NISN: {nisn}\nKata sandi sementara: {kata_sandi}\n\nMohon ganti kata sandi saat pertama kali masuk dan jangan dibagikan kepada siapa pun. Di portal ini Bapak/Ibu dapat melihat tagihan administrasi ananda.\n\nTerima kasih.'

// POST /api/admin/spmb/flow/akses-ortu { regIds }
// Buat akses Portal Orang Tua untuk Siswa SPMB (login NISN + kata sandi acak) lalu kirim lewat antrean WA.
// Membuat kata sandi dan mengirimnya satu aksi: database hanya menyimpan hash, jadi kata sandi tidak
// bisa dikirim belakangan. Kata sandi tidak dikembalikan ke admin dan tidak masuk log.
// Orang tua yang sudah mengganti kata sandi dilewati (tidak direset diam-diam); yang belum pernah
// masuk boleh dikirimi ulang (kata sandi diganti baru, sesi lama dihapus).
// GERBANG TAHAP AWAL (owner 23 Des 2026): akses hanya dikirim setelah administrasi
// Tahap 1 LUNAS. Pesan memakai template tahap_awal_lunas (satu peristiwa = satu
// pesan, menggantikan peran akses_portal untuk calon SPMB); template akses_portal
// lama hanya cadangan bila setingan tahap awal belum lengkap.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { supabase: db, caller, uid, email } = await gerbangAdminUsers(event, 'ubah', 'SPMB')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu siswa.' })
  if (regIds.length > 200) throw createError({ statusCode: 400, statusMessage: 'Maksimal 200 siswa sekali kirim.' })

  const admin = db
  const { data: regs } = await admin.from('spmb_registrations')
    .select('id, jenjang, jurusan, s_nama, s_nisn, nis, o_nama, o_hp, status, gelombang, keputusan_tes, student_id, ditempatkan_at').in('id', regIds)
  const idSiswa = (regs || []).map((r: any) => r.student_id).filter(Boolean)
  const { data: akunAda, error: eAkun } = idSiswa.length
    ? await admin.from('parent_accounts').select('student_id, must_change_password').in('student_id', idSiswa)
    : { data: [], error: null }
  if (eAkun) throw createError({ statusCode: 503, statusMessage: 'Portal orang tua belum siap. Terapkan migrasi 0080.' })
  const akunMap = new Map<string, { must_change_password: boolean }>((akunAda || []).map((a: any) => [a.student_id, a]))

  // Anak lanjutan internal (0193): akun portal orang tua yang SAMA dipakai
  // untuk enrollment tujuan. Bila akun jenjang asal sudah aktif (kata sandi
  // sudah diganti orang tua), hash-nya disalin ke record tujuan dan WA hanya
  // berisi info NIS + tagihan — tidak ada kata sandi baru, tidak ada reset.
  const kolomLanjutan = await kolomLanjutanAda(admin)
  const asalDariSiswa = new Map<string, string>()
  const akunAsalMap = new Map<string, { password_hash: string, must_change_password: boolean }>()
  if (kolomLanjutan.siswaAsal && idSiswa.length) {
    const { data: siswaTujuan } = await admin.from('students').select('id, siswa_asal_id').in('id', idSiswa)
    for (const s of siswaTujuan || []) if (s.siswa_asal_id) asalDariSiswa.set(s.id, s.siswa_asal_id)
    const idAsal = [...new Set(asalDariSiswa.values())]
    if (idAsal.length) {
      const { data: akunAsal } = await admin.from('parent_accounts')
        .select('student_id, password_hash, must_change_password').in('student_id', idAsal)
      for (const a of akunAsal || []) akunAsalMap.set(a.student_id, a)
    }
  }

  // Akses yang masih menunggu giliran kirim tidak boleh ditimpa kata sandi baru (kata sandi di WA pertama jadi tidak berlaku).
  const { data: menunggu } = await admin.from('wa_outbox').select('reg_id').in('reg_id', regIds).in('status', [LABEL_WA_AKSES, LABEL_WA_LUNAS]).eq('keadaan', 'antre')
  const sedangAntre = new Set((menunggu || []).map((o: any) => o.reg_id))

  // Template lunas tahap awal (bisa diubah admin di Langkah 2; bawaan dipakai
  // sebelum SQL 0187). Setingan belum lengkap: jatuh ke template akses lama
  // agar akses orang tua yang sudah lunas tidak ikut tertahan.
  const setingan = await ambilSetinganTahapAwal(admin)
  const pakaiTemplateLunas = setinganTahapAwalLengkap(setingan).lengkap
  const { data: tpl } = await admin.from('spmb_wa_templates').select('isi').eq('kunci', 'akses_portal').maybeSingle()
  const isiTemplate = pakaiTemplateLunas
    ? await isiTemplateTahapAwal(admin, KUNCI_TPL_LUNAS)
    : (tpl as { isi?: string } | null)?.isi?.trim() || ISI_AKSES_BAWAAN
  const labelPesan = pakaiTemplateLunas ? LABEL_WA_LUNAS : LABEL_WA_AKSES
  const konteks = await konteksTahapAwal(admin, (regs || []) as any[], setingan)

  const batchId = `akses-${Date.now().toString(36)}`
  const metaAkses = pakaiTemplateLunas
    ? { fungsi: 'pembayaran', templateKunci: KUNCI_TPL_LUNAS, sumber: 'admin', batchId, dikirimOleh: caller.user_metadata?.name || email || null }
    : { fungsi: 'akses', templateKunci: 'akses_portal', sumber: 'admin', batchId, dikirimOleh: caller.user_metadata?.name || email || null }
  const hasil = { diantrikan: 0, sudahAntre: 0, tanpaNomor: 0, gagal: 0, sudahAktif: 0, belumDicatat: 0, tidakDitemukan: 0, belumLunas: 0, saklarMati: 0, infoLanjutan: 0 }
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as (BarisRegFlow & { student_id: string | null }) | undefined
    if (!r) { hasil.tidakDitemukan++; continue }
    if (!r.student_id) { hasil.belumDicatat++; continue }
    if (!setingan.kirimLunasOtomatis) { hasil.saklarMati++; continue }
    // Gerbang keseriusan: belum lunas Tahap 1 = akses portal belum dikirim.
    if (konteks[id]?.tahap1 !== 'Lunas') { hasil.belumLunas++; continue }
    if (sedangAntre.has(id)) { hasil.sudahAntre++; continue }
    const akun = akunMap.get(r.student_id)
    if (akun && !akun.must_change_password) { hasil.sudahAktif++; continue }
    // Nomor diperiksa dulu: tanpa nomor WA yang valid, kata sandi tidak boleh diganti sia-sia.
    // Kegagalannya tetap dicatat di log WA (isi penanda, tanpa kata sandi) agar tidak hilang diam-diam.
    if (!nomorWa62(r.o_hp || '')) {
      await antrikanWaFlow(admin, r, labelPesan, 'Isi tidak dibuat: nomor WA wali tidak valid, kata sandi tidak diganti.', `${r.id}:akses:tanpa-nomor:${Date.now()}`, null, metaAkses)
      hasil.tanpaNomor++; continue
    }
    // Login memakai NISN; data impor TU tanpa NISN memakai NIS sementara sampai orang tua melengkapi NISN.
    const nisn = String((r as any).s_nisn || '').trim()
    const nis = String((r as any).nis || '').trim()
    if (!nisn && !nis) { hasil.gagal++; continue }

    // Lanjutan internal berakun asal aktif: salin hash yang sama, kirim info
    // NIS & tagihan saja. Akun tujuan yang sudah aktif tidak disentuh.
    const asalId = asalDariSiswa.get(r.student_id)
    const akunAsal = asalId ? akunAsalMap.get(asalId) : undefined
    if (akunAsal && !akunAsal.must_change_password) {
      const { error: eSalin } = await admin.from('parent_accounts').upsert({
        student_id: r.student_id, password_hash: akunAsal.password_hash, must_change_password: false,
        failed_count: 0, locked_until: null, updated_at: new Date().toISOString()
      }, { onConflict: 'student_id' })
      if (eSalin) { hasil.gagal++; continue }
      const keyInfo = jenjangKeyDariJenjang(r.jenjang)
      const alamatInfo = `https://parent.${DOMAIN_SPMB[keyInfo].replace(/^spmb\./, '')}`
      const renderInfo = renderTemplateFlow(isiTemplate, r, null, { variabel: variabelTahapAwal(konteks[id]) })
      const isiInfo = [['{nisn}', nisn || nis], ['{kata_sandi}', '(kata sandi yang sama seperti akun sebelumnya)'], ['{link_portal}', alamatInfo]]
        .reduce((t, [tag, nilai]) => t.split(tag).join(nilai), renderInfo)
        + `\n\nNIS ${keyInfo} ananda: ${nis}. Bapak/Ibu masuk dengan NISN dan kata sandi yang sama seperti sebelumnya — tidak ada kata sandi baru.`
      const keadaanInfo = await antrikanWaFlow(admin, r, labelPesan, isiInfo, `${r.id}:akses:${Date.now()}`, null, metaAkses)
      if (keadaanInfo === 'antre') { hasil.diantrikan++; hasil.infoLanjutan++ }
      else if (keadaanInfo === 'sudah_antre') hasil.sudahAntre++
      else hasil.gagal++
      continue
    }

    const sandi = sandiAcakOrtu()
    const { error } = await admin.from('parent_accounts').upsert({
      student_id: r.student_id, password_hash: await hashSandiOrtu(sandi), must_change_password: true,
      failed_count: 0, locked_until: null, updated_at: new Date().toISOString()
    }, { onConflict: 'student_id' })
    if (error) { hasil.gagal++; continue }
    if (akun) await admin.from('parent_sessions').delete().eq('student_id', r.student_id)

    const key = jenjangKeyDariJenjang(r.jenjang)
    const alamat = `https://parent.${DOMAIN_SPMB[key].replace(/^spmb\./, '')}`
    const render = renderTemplateFlow(isiTemplate, r, null, { variabel: variabelTahapAwal(konteks[id]) })
    const pesan = nisn ? render : render.split('NISN: {nisn}').join(`NIS: ${nis}`)
    const isi = [['{nisn}', nisn || nis], ['{kata_sandi}', sandi], ['{link_portal}', alamat]]
      .reduce((t, [tag, nilai]) => t.split(tag).join(nilai), pesan)
    const keadaan = await antrikanWaFlow(admin, r, labelPesan, isi, `${r.id}:akses:${Date.now()}`, null, metaAkses)
    if (keadaan === 'antre') hasil.diantrikan++
    else if (keadaan === 'sudah_antre') hasil.sudahAntre++
    else hasil.gagal++
  }

  if (hasil.diantrikan) {
    await catatLogServer(db, { id: uid, nama: caller.user_metadata?.name || email }, 'SPMB', 'kirim akses portal orang tua', `${hasil.diantrikan} siswa SPMB`)
  }
  return { ok: true, ...hasil }
})
