import { gerbangAdminUsers } from '../../../../utils/adminUsersGate'
import { catatLogServer } from '../../../../utils/catatLogServer'
import { hashSandiOrtu, sandiAcakOrtu } from '../../../../utils/ortuSandi'
import { DOMAIN_SPMB, antrikanWaFlow, jenjangKeyDariJenjang, renderTemplateFlow, type BarisRegFlow } from '../../../../utils/spmbFlow'
import { nomorWa62 } from '../../../../utils/spmbWaTemplate'
import { LABEL_WA_AKSES } from '../../../../../app/utils/spmbFlowCore'

const ISI_AKSES_BAWAAN = 'Assalamu’alaikum Bapak/Ibu {nama_wali}.\n\nAkses Portal Orang Tua untuk ananda {nama_anak} sudah aktif.\n\nAlamat: {link_portal}\nMasuk dengan NISN: {nisn}\nKata sandi sementara: {kata_sandi}\n\nMohon ganti kata sandi saat pertama kali masuk dan jangan dibagikan kepada siapa pun. Di portal ini Bapak/Ibu dapat melihat tagihan administrasi ananda.\n\nTerima kasih.'

// POST /api/admin/spmb/flow/akses-ortu { regIds }
// Buat akses Portal Orang Tua untuk Siswa SPMB (login NISN + kata sandi acak) lalu kirim lewat antrean WA.
// Membuat kata sandi dan mengirimnya satu aksi: database hanya menyimpan hash, jadi kata sandi tidak
// bisa dikirim belakangan. Kata sandi tidak dikembalikan ke admin dan tidak masuk log.
// Orang tua yang sudah mengganti kata sandi dilewati (tidak direset diam-diam); yang belum pernah
// masuk boleh dikirimi ulang (kata sandi diganti baru, sesi lama dihapus).
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { supabase: db, caller, uid, email } = await gerbangAdminUsers(event, 'ubah', 'SPMB')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu siswa.' })
  if (regIds.length > 200) throw createError({ statusCode: 400, statusMessage: 'Maksimal 200 siswa sekali kirim.' })

  const admin = db
  const { data: regs } = await admin.from('spmb_registrations')
    .select('id, jenjang, jurusan, s_nama, s_nisn, nis, o_nama, o_hp, status, student_id').in('id', regIds)
  const idSiswa = (regs || []).map((r: any) => r.student_id).filter(Boolean)
  const { data: akunAda, error: eAkun } = idSiswa.length
    ? await admin.from('parent_accounts').select('student_id, must_change_password').in('student_id', idSiswa)
    : { data: [], error: null }
  if (eAkun) throw createError({ statusCode: 503, statusMessage: 'Portal orang tua belum siap. Terapkan migrasi 0080.' })
  const akunMap = new Map<string, { must_change_password: boolean }>((akunAda || []).map((a: any) => [a.student_id, a]))

  // Akses yang masih menunggu giliran kirim tidak boleh ditimpa kata sandi baru (kata sandi di WA pertama jadi tidak berlaku).
  const { data: menunggu } = await admin.from('wa_outbox').select('reg_id').in('reg_id', regIds).eq('status', LABEL_WA_AKSES).eq('keadaan', 'antre')
  const sedangAntre = new Set((menunggu || []).map((o: any) => o.reg_id))

  // Isi pesan dari template sistem (bisa diubah admin di Langkah 2); bawaan dipakai bila template belum ada (migrasi 0119).
  const { data: tpl } = await admin.from('spmb_wa_templates').select('isi').eq('kunci', 'akses_portal').maybeSingle()
  const isiTemplate = (tpl as { isi?: string } | null)?.isi?.trim() || ISI_AKSES_BAWAAN

  const batchId = `akses-${Date.now().toString(36)}`
  const metaAkses = { fungsi: 'akses', templateKunci: 'akses_portal', sumber: 'admin', batchId, dikirimOleh: caller.user_metadata?.name || email || null }
  const hasil = { diantrikan: 0, sudahAntre: 0, tanpaNomor: 0, gagal: 0, sudahAktif: 0, belumDicatat: 0, tidakDitemukan: 0 }
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as (BarisRegFlow & { student_id: string | null }) | undefined
    if (!r) { hasil.tidakDitemukan++; continue }
    if (!r.student_id) { hasil.belumDicatat++; continue }
    if (sedangAntre.has(id)) { hasil.sudahAntre++; continue }
    const akun = akunMap.get(r.student_id)
    if (akun && !akun.must_change_password) { hasil.sudahAktif++; continue }
    // Nomor diperiksa dulu: tanpa nomor WA yang valid, kata sandi tidak boleh diganti sia-sia.
    // Kegagalannya tetap dicatat di log WA (isi penanda, tanpa kata sandi) agar tidak hilang diam-diam.
    if (!nomorWa62(r.o_hp || '')) {
      await antrikanWaFlow(admin, r, LABEL_WA_AKSES, 'Isi tidak dibuat: nomor WA wali tidak valid, kata sandi tidak diganti.', `${r.id}:akses:tanpa-nomor:${Date.now()}`, null, metaAkses)
      hasil.tanpaNomor++; continue
    }
    // Login memakai NISN; data impor TU tanpa NISN memakai NIS sementara sampai orang tua melengkapi NISN.
    const nisn = String((r as any).s_nisn || '').trim()
    const nis = String((r as any).nis || '').trim()
    if (!nisn && !nis) { hasil.gagal++; continue }

    const sandi = sandiAcakOrtu()
    const { error } = await admin.from('parent_accounts').upsert({
      student_id: r.student_id, password_hash: await hashSandiOrtu(sandi), must_change_password: true,
      failed_count: 0, locked_until: null, updated_at: new Date().toISOString()
    }, { onConflict: 'student_id' })
    if (error) { hasil.gagal++; continue }
    if (akun) await admin.from('parent_sessions').delete().eq('student_id', r.student_id)

    const key = jenjangKeyDariJenjang(r.jenjang)
    const alamat = `https://parent.${DOMAIN_SPMB[key].replace(/^spmb\./, '')}`
    const pesan = nisn ? renderTemplateFlow(isiTemplate, r, null) : renderTemplateFlow(isiTemplate, r, null).split('NISN: {nisn}').join(`NIS: ${nis}`)
    const isi = [['{nisn}', nisn || nis], ['{kata_sandi}', sandi], ['{link_portal}', alamat]]
      .reduce((t, [tag, nilai]) => t.split(tag).join(nilai), pesan)
    const keadaan = await antrikanWaFlow(admin, r, LABEL_WA_AKSES, isi, `${r.id}:akses:${Date.now()}`, null, metaAkses)
    if (keadaan === 'antre') hasil.diantrikan++
    else if (keadaan === 'sudah_antre') hasil.sudahAntre++
    else hasil.gagal++
  }

  if (hasil.diantrikan) {
    await catatLogServer(db, { id: uid, nama: caller.user_metadata?.name || email }, 'SPMB', 'kirim akses portal orang tua', `${hasil.diantrikan} siswa SPMB`)
  }
  return { ok: true, ...hasil }
})
