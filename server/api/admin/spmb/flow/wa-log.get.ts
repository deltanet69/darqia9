import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { FUNGSI_WA, fungsiWaDariLabel, type FungsiWa } from '../../../../../app/utils/spmbFlowCore'

// GET /api/admin/spmb/flow/wa-log?jenjang=SMK&tab=semua&fungsi=semua&template=&q=&rentang=semua&offset=0&limit=50
// Log & antrean WA terstruktur per fungsi/template (migrasi 0165).
// Query ringan: satu halaman 50 baris + satu agregat kolom sempit untuk
// hitungan per keadaan/fungsi/template jenjang itu.
// Toleran sebelum 0165 dijalankan: kolom baru belum ada -> fungsi/template
// dipetakan dari label wa_outbox.status dan filter diterjemahkan ke pola label.
// shortcut: agregat dibaca maks 5000 baris sempit per jenjang; ganti RPC
// agregat di database bila log per jenjang melewati itu.
const STATUS_PENDAFTARAN = ['Menunggu verifikasi', 'Pembayaran terverifikasi', 'Diterima', 'Ditolak']
const KOLOM_BARU = 'fungsi, template_kunci, sumber, batch_id, dikirim_oleh, ulang_dari'
const KOLOM_DASAR = 'id, reg_id, jenjang, status, tujuan, isi, keadaan, percobaan, galat, dibuat_at, terkirim_at, lampiran'

const bersih = (v: unknown, maks = 80) => String(v ?? '').trim().slice(0, maks)
// Nilai yang masuk klausa or() PostgREST tidak boleh membawa pemisahnya.
const amanOr = (v: string) => v.replace(/[,()*%\\"]/g, ' ').trim()

function awalHariWib(): string {
  const wib = new Date(Date.now() + 7 * 3600_000)
  wib.setUTCHours(0, 0, 0, 0)
  return new Date(wib.getTime() - 7 * 3600_000).toISOString()
}

export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const q = getQuery(event)
  const jenjang = String(q.jenjang || 'SMK').toUpperCase() === 'SMP' ? 'SMP' : 'SMK'
  const tab = ['antre', 'terkirim', 'gagal'].includes(String(q.tab)) ? String(q.tab) : 'semua'
  const fungsi = FUNGSI_WA.some(f => f.id === q.fungsi) ? String(q.fungsi) as FungsiWa : 'semua'
  const template = bersih(q.template, 80)
  const templateLabel = bersih(q.templateLabel, 120)
  const cari = bersih(q.q, 80)
  const rentang = ['hari', '7hari'].includes(String(q.rentang)) ? String(q.rentang) : 'semua'
  const limit = Math.min(50, Math.max(1, Number(q.limit) || 50))
  const offset = Math.max(0, Number(q.offset) || 0)
  const sejak = rentang === 'hari' ? awalHariWib() : rentang === '7hari' ? new Date(Date.now() - 7 * 86400_000).toISOString() : null

  const admin = await serverSupabaseServiceRole(event)

  // Agregat hitungan jenjang ini (+rentang): sekaligus deteksi kolom 0165.
  const agregat = (kolom: string) => {
    let qb = admin.from('wa_outbox').select(kolom).ilike('jenjang', `${jenjang}%`).limit(5000)
    if (sejak) qb = qb.gte('dibuat_at', sejak)
    return qb
  }
  let kolomBaru = true
  let agg = await agregat(`status, keadaan, ${KOLOM_BARU.split(', ').slice(0, 2).join(', ')}`)
  if (agg.error) {
    kolomBaru = false
    agg = await agregat('status, keadaan')
  }
  const ringkasan: any = {
    antre: 0, terkirim: 0, gagal: 0, total: 0,
    perFungsi: {} as Record<string, any>, perTemplate: {} as Record<string, any>
  }
  for (const o of (agg.data || []) as any[]) {
    const petakan = fungsiWaDariLabel(o.status, o.template_kunci)
    const f = o.fungsi || petakan.fungsi
    const kunci = o.template_kunci || petakan.templateKunci
    ringkasan.total++
    if (o.keadaan === 'antre' || o.keadaan === 'terkirim' || o.keadaan === 'gagal') ringkasan[o.keadaan]++
    const pf = (ringkasan.perFungsi[f] ||= { antre: 0, terkirim: 0, gagal: 0, total: 0 })
    const pt = (ringkasan.perTemplate[kunci] ||= { kunci, label: o.status, fungsi: f, antre: 0, terkirim: 0, gagal: 0, total: 0 })
    pf.total++; pt.total++
    if (o.keadaan === 'antre' || o.keadaan === 'terkirim' || o.keadaan === 'gagal') { pf[o.keadaan]++; pt[o.keadaan]++ }
  }

  // Filter fungsi/template sebelum migrasi 0165: diterjemahkan ke pola label.
  const saringFungsiLama = (qb: any, f: string) => {
    switch (f) {
      case 'pendaftaran': return qb.ilike('status', 'Bukti Pendaftaran%')
      case 'status': return qb.in('status', STATUS_PENDAFTARAN)
      case 'tes': return qb.or('status.eq.Kirim Link Tes,status.ilike.Pengingat%')
      case 'hasil': return qb.ilike('status', 'Hasil Tes%')
      case 'akses': return qb.ilike('status', 'Akses Portal%')
      case 'pengumuman': return qb
        .not('status', 'in', `(${STATUS_PENDAFTARAN.map(s => `"${s}"`).join(',')},"Kirim Link Tes")`)
        .not('status', 'ilike', 'Bukti Pendaftaran%')
        .not('status', 'ilike', 'Pengingat%')
        .not('status', 'ilike', 'Hasil Tes%')
        .not('status', 'ilike', 'Akses Portal%')
      default: return qb
    }
  }
  const saringTemplateLama = (qb: any) => {
    const pola: Record<string, () => any> = {
      bukti_pendaftaran: () => qb.ilike('status', 'Bukti Pendaftaran%'),
      linktes: () => qb.eq('status', 'Kirim Link Tes'),
      pengingat: () => qb.ilike('status', 'Pengingat%'),
      hasil_lulus: () => qb.eq('status', 'Hasil Tes — Lulus'),
      hasil_tidak: () => qb.eq('status', 'Hasil Tes — Tidak Lulus'),
      akses_portal: () => qb.ilike('status', 'Akses Portal%'),
      info: () => qb.eq('status', 'Pengumuman Umum'),
      alert: () => qb.eq('status', 'Pemberitahuan Penting')
    }
    if (pola[template]) return pola[template]!()
    if (templateLabel) return qb.eq('status', templateLabel)
    return qb
  }

  let qb = admin.from('wa_outbox')
    .select(kolomBaru ? `${KOLOM_DASAR}, ${KOLOM_BARU}` : KOLOM_DASAR, { count: 'exact' })
    .ilike('jenjang', `${jenjang}%`)
  if (sejak) qb = qb.gte('dibuat_at', sejak)
  if (tab !== 'semua') qb = qb.eq('keadaan', tab)
  if (fungsi !== 'semua') qb = kolomBaru ? qb.eq('fungsi', fungsi) : saringFungsiLama(qb, fungsi)
  if (template) {
    qb = kolomBaru
      ? (templateLabel
          ? qb.or(`template_kunci.eq.${amanOr(template)},status.eq.${amanOr(templateLabel)}`)
          : qb.eq('template_kunci', template))
      : saringTemplateLama(qb)
  }
  if (cari) {
    const pola = `%${cari.replace(/[%_]/g, ' ')}%`
    const { data: regs } = await admin.from('spmb_registrations')
      .select('id').or(`s_nama.ilike.${amanOr(pola)},id.ilike.${amanOr(pola)}`).limit(200)
    const ids = (regs || []).map((r: any) => r.id).filter((x: string) => /^[A-Za-z0-9-]+$/.test(x))
    const klausa = [
      ...(ids.length ? [`reg_id.in.(${ids.join(',')})`] : []),
      `tujuan.ilike.${amanOr(pola)}`,
      `status.ilike.${amanOr(pola)}`
    ]
    qb = qb.or(klausa.join(','))
  }
  // Tab antrean = urutan kirim (paling lama duluan); tab lain terbaru duluan.
  qb = qb.order('dibuat_at', { ascending: tab === 'antre' }).range(offset, offset + limit - 1)
  const { data: rows, count, error } = await qb
  if (error) throw createError({ statusCode: 502, statusMessage: 'Log WA gagal dimuat.' })

  const regIds = [...new Set((rows || []).map((o: any) => o.reg_id))]
  const { data: regs } = regIds.length
    ? await admin.from('spmb_registrations').select('id, s_nama').in('id', regIds)
    : { data: [] }
  const namaMap = new Map((regs || []).map((r: any) => [r.id, r.s_nama]))

  const baris = (rows || []).map((o: any) => {
    const petakan = fungsiWaDariLabel(o.status, o.template_kunci)
    const f = o.fungsi || petakan.fungsi
    return {
      id: o.id,
      reg_id: o.reg_id,
      nama: namaMap.get(o.reg_id) || o.reg_id,
      label: o.status,
      fungsi: f,
      templateKunci: o.template_kunci || petakan.templateKunci,
      keadaan: o.keadaan,
      tujuan: o.tujuan,
      // Isi akses portal berisi kata sandi awal: tidak pernah dikirim ke client.
      isi: f === 'akses' ? 'Isi disembunyikan — berisi kata sandi awal.' : o.isi,
      galat: o.galat,
      percobaan: o.percobaan || 0,
      sumber: o.sumber || null,
      batchId: o.batch_id || null,
      dikirimOleh: o.dikirim_oleh || null,
      ulangDari: o.ulang_dari || null,
      lampiranAda: !!o.lampiran,
      dibuat_at: o.dibuat_at,
      terkirim_at: o.terkirim_at
    }
  })

  return { ok: true, jenjang, tab, total: count ?? baris.length, offset, limit, kolomBaru, ringkasan, baris }
})
