// Server: setingan + konteks Pembayaran Tahap Awal SPMB.
// Setingan di spmb_settings (key 'pembayaran_tahap_awal', JSON) — pola sama
// dengan kuota/rombel. Template di spmb_wa_templates (seed SQL 0187); sebelum
// SQL dijalankan, isi bawaan dari spmbTahapAwalCore dipakai agar fitur tetap
// jalan dan tidak crash.
import { hitungSiswa, type PaketKeuangan } from '../../app/composables/keuanganCore'
import {
  KUNCI_SETINGAN_TAHAP_AWAL, KUNCI_TPL_PENGINGAT, KUNCI_TPL_TAGIHAN,
  LABEL_WA_PENGINGAT_TAHAP_AWAL, LABEL_WA_TAGIHAN, TEMPLATE_TAHAP_AWAL_BAWAAN,
  batasBayarTeks, dedupePengingatTahapAwal, dedupeTagihanTahapAwal,
  formatRupiahTahapAwal, formatTanggalTahapAwal, nominalTahapAwal, statusLunasTahapAwal,
  normalisasiSetinganTahapAwal, setinganTahapAwalLengkap,
  type SetinganTahapAwal
} from '../../app/utils/spmbTahapAwalCore'
import { antrikanWaFlow, renderTemplateFlow, type BarisRegFlow } from './spmbFlow'

export interface KonteksTahapAwal {
  nominal: number
  nominalTeks: string
  batasBayar: string
  caraBayar: string
  tanggalBayar: string
  tahap1: string // status lunas tahap awal; '' = belum jadi siswa (belum ada NIS)
  kodePaket: string
  dibayarTingkat1: number
  totalTingkat1: number
  sisaTingkat1: number
}

export async function ambilSetinganTahapAwal(admin: any): Promise<SetinganTahapAwal> {
  try {
    const { data } = await admin.from('spmb_settings').select('value').eq('key', KUNCI_SETINGAN_TAHAP_AWAL).maybeSingle()
    return normalisasiSetinganTahapAwal(data?.value)
  } catch {
    return normalisasiSetinganTahapAwal(null)
  }
}

export async function simpanSetinganTahapAwal(admin: any, mentah: unknown): Promise<SetinganTahapAwal> {
  const setingan = normalisasiSetinganTahapAwal(mentah)
  const { error } = await admin.from('spmb_settings').upsert(
    { key: KUNCI_SETINGAN_TAHAP_AWAL, value: setingan, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  )
  if (error) throw createError({ statusCode: 502, statusMessage: 'Setingan Pembayaran Tahap Awal gagal disimpan: ' + error.message })
  return setingan
}

/** Isi template sistem tahap awal: versi database menang, bawaan jadi cadangan pra-SQL 0187. */
export async function isiTemplateTahapAwal(admin: any, kunci: string): Promise<string> {
  try {
    const { data } = await admin.from('spmb_wa_templates').select('isi').eq('kunci', kunci).maybeSingle()
    const isi = String(data?.isi || '').trim()
    if (isi) return isi
  } catch { /* tabel/template belum ada — pakai bawaan */ }
  return TEMPLATE_TAHAP_AWAL_BAWAAN[kunci]?.isi || ''
}

const potong150 = <T>(arr: T[]) => Array.from({ length: Math.ceil(arr.length / 150) }, (_, i) => arr.slice(i * 150, i * 150 + 150))

/**
 * Konteks variabel tahap awal per pendaftaran: nominal (paket spmb1 calon
 * bila terpasang, selain itu setingan — total Tingkat 1 paket lain BUKAN
 * tahap awal), batas bayar, cara bayar, tanggal pembayaran terakhir, dan
 * status lunas tahap awal (dibayar Tingkat 1 >= nominal tahap awal).
 * Rumus keuangan sama dengan data.get.ts / modul Keuangan.
 */
export async function konteksTahapAwal(
  admin: any,
  regs: Array<BarisRegFlow & { student_id?: string | null, ditempatkan_at?: string | null }>,
  setingan?: SetinganTahapAwal
): Promise<Record<string, KonteksTahapAwal>> {
  const s = setingan || await ambilSetinganTahapAwal(admin)
  const hasil: Record<string, KonteksTahapAwal> = {}
  const ids = regs.map(r => r.student_id).filter(Boolean) as string[]

  const siswa: any[] = []
  for (const bag of potong150(ids)) {
    siswa.push(...((await admin.from('students').select('id, nis, grade, student_status').in('id', bag)).data || []))
  }
  const nisList = [...new Set(siswa.map(x => x.nis).filter(Boolean))] as string[]
  const tetap: any[] = []
  const rekap: any[] = []
  const bayar: any[] = []
  for (const bag of potong150(nisList)) {
    const [t, r, b] = await Promise.all([
      admin.from('keuangan_siswa').select('grade, nis, kode, tambahan_1, tambahan_2, tambahan_3, tambahan_akhir').in('nis', bag),
      admin.from('keuangan_rekap').select('grade, nis, tingkat, dibayar, terarah').in('nis', bag),
      admin.from('keuangan_pembayaran').select('grade, nis, tanggal, created_at').in('nis', bag).is('dihapus_pada', null).order('created_at', { ascending: false })
    ])
    tetap.push(...(t.data || []))
    rekap.push(...(r.data || []))
    bayar.push(...(b.data || []))
  }
  const { data: paketRows } = await admin.from('keuangan_paket')
    .select('kode, nama, grade, nominal_1, nominal_2, nominal_3, nominal_akhir, aktif')
  const paket: PaketKeuangan[] = (paketRows || []).map((p: any) => ({
    kode: p.kode, nama: p.nama, grade: p.grade,
    nominal: [p.nominal_1, p.nominal_2, p.nominal_3, p.nominal_akhir], aktif: p.aktif
  }))
  const petaSiswa = new Map(siswa.map(x => [x.id, x]))
  const petaPaket = new Map(paket.map(p => [p.kode, p]))

  for (const r of regs) {
    const siswaRow = r.student_id ? petaSiswa.get(r.student_id) : null
    const t = siswaRow ? tetap.find(x => x.grade === siswaRow.grade && x.nis === siswaRow.nis) : null
    const h = siswaRow
      ? hitungSiswa(t ? petaPaket.get(t.kode) : undefined,
          t ? [t.tambahan_1, t.tambahan_2, t.tambahan_3, t.tambahan_akhir] : [0, 0, 0, 0],
          rekap.filter(x => x.grade === siswaRow.grade && x.nis === siswaRow.nis)
            .map(x => ({ nis: x.nis, tingkat: x.tingkat, dibayar: Number(x.dibayar), terarah: !!x.terarah })))
      : null
    const total1 = h ? h.per[0]!.total : 0
    const nominal = nominalTahapAwal(s, r.jenjang, r.jurusan, { kode: t?.kode || null, totalTingkat1: total1 })
    const bayarTerakhir = siswaRow
      ? bayar.find(x => x.grade === siswaRow.grade && x.nis === siswaRow.nis)
      : null
    hasil[r.id] = {
      nominal,
      nominalTeks: formatRupiahTahapAwal(nominal),
      batasBayar: batasBayarTeks(s, r.ditempatkan_at || null),
      caraBayar: s.caraBayar.trim(),
      tanggalBayar: bayarTerakhir?.tanggal || formatTanggalTahapAwal(new Date()),
      // Tanpa kode keuangan, pembayaran tetap tercatat per NIS: totalBayar
      // mentah yang dibandingkan ke nominal tahap awal.
      tahap1: siswaRow && h ? statusLunasTahapAwal(nominal, t ? h.per[0]!.bayar : h.totalBayar) : '',
      kodePaket: t?.kode || '',
      dibayarTingkat1: h ? (t ? h.per[0]!.bayar : h.totalBayar) : 0,
      totalTingkat1: total1,
      sisaTingkat1: h ? h.per[0]!.sisa : 0
    }
  }
  return hasil
}

/** Peta variabel ekstra untuk renderTemplateFlow dari konteks tahap awal. */
export const variabelTahapAwal = (k: KonteksTahapAwal | undefined) => ({
  '{nominal_tahap_awal}': k?.nominalTeks || '',
  '{batas_bayar}': k?.batasBayar || '',
  '{cara_bayar}': k?.caraBayar || '',
  '{tanggal_bayar}': k?.tanggalBayar || ''
})

export interface HasilKirimTahapAwal {
  diantrikan: number
  sudahAntre: number
  tanpaNomor: number
  gagal: number
  dilewati: number
  alasanLewat?: string
}

/**
 * Antrikan WA tagihan/pengingat tahap awal ke daftar calon.
 * Tagihan anti-dobel permanen per calon; pengingat anti-dobel per hari.
 * Setingan belum lengkap = tidak ada yang dikirim (alasan dikembalikan).
 */
export async function kirimWaTahapAwal(
  admin: any,
  regs: Array<BarisRegFlow & { student_id?: string | null, ditempatkan_at?: string | null }>,
  jenis: 'tagihan' | 'pengingat',
  opsi: { sumber: string, dikirimOleh?: string | null, setingan?: SetinganTahapAwal }
): Promise<HasilKirimTahapAwal> {
  const hasil: HasilKirimTahapAwal = { diantrikan: 0, sudahAntre: 0, tanpaNomor: 0, gagal: 0, dilewati: 0 }
  const setingan = opsi.setingan || await ambilSetinganTahapAwal(admin)
  const lengkap = setinganTahapAwalLengkap(setingan)
  if (!lengkap.lengkap) {
    hasil.dilewati = regs.length
    hasil.alasanLewat = `Setingan Pembayaran Tahap Awal belum lengkap (${lengkap.kurang.join(', ')}). Lengkapi di Notifikasi WA → Setingan Tahap Awal.`
    return hasil
  }
  const kunci = jenis === 'tagihan' ? KUNCI_TPL_TAGIHAN : KUNCI_TPL_PENGINGAT
  const label = jenis === 'tagihan' ? LABEL_WA_TAGIHAN : LABEL_WA_PENGINGAT_TAHAP_AWAL
  const isiTemplate = await isiTemplateTahapAwal(admin, kunci)
  const konteks = await konteksTahapAwal(admin, regs, setingan)
  const batchId = `tahap-awal-${jenis}-${Date.now().toString(36)}`
  for (const r of regs) {
    const isi = renderTemplateFlow(isiTemplate, r, null, { variabel: variabelTahapAwal(konteks[r.id]) })
    const dedupe = jenis === 'tagihan' ? dedupeTagihanTahapAwal(r.id) : dedupePengingatTahapAwal(r.id)
    const keadaan = await antrikanWaFlow(admin, r, label, isi, dedupe, null, {
      fungsi: 'pembayaran', templateKunci: kunci, sumber: opsi.sumber,
      batchId, dikirimOleh: opsi.dikirimOleh || null
    })
    if (keadaan === 'antre') hasil.diantrikan++
    else if (keadaan === 'sudah_antre') hasil.sudahAntre++
    else if (keadaan === 'tanpa_nomor') hasil.tanpaNomor++
    else hasil.gagal++
  }
  return hasil
}

/**
 * Pemicu otomatis tagihan saat calon dinyatakan diterima/ditempatkan.
 * Diam-diam dilewati bila saklar mati atau setingan belum lengkap;
 * anti-dobel dedupe membuat pemanggilan ganda (keputusan + penempatan) aman.
 */
export async function kirimTagihanTahapAwalOtomatis(
  admin: any,
  regIds: string[],
  dikirimOleh?: string | null
): Promise<HasilKirimTahapAwal | null> {
  try {
    const setingan = await ambilSetinganTahapAwal(admin)
    if (!setingan.kirimTagihanOtomatis) return null
    if (!regIds.length) return null
    const { data: regs } = await admin.from('spmb_registrations')
      .select('id, jenjang, jurusan, s_nama, o_nama, o_hp, status, gelombang, keputusan_tes, student_id, ditempatkan_at')
      .in('id', regIds)
    const lulus = (regs || []).filter((r: any) => r.keputusan_tes === 'Lulus' || r.student_id)
    if (!lulus.length) return null
    return await kirimWaTahapAwal(admin, lulus, 'tagihan', { sumber: 'otomatis', dikirimOleh, setingan })
  } catch {
    // Pemicu WA tidak boleh menggagalkan keputusan/penempatan itu sendiri.
    return null
  }
}
