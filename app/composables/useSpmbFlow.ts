import { computed, nextTick, reactive, ref, watch, type Ref } from 'vue'
import { jenjangKeyDari, useSpmbAdmin, type SpmbAdminRecord, type SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import {
  batasLulusTes, estimasiKirimWa, isiYangKurang, jumlahBerkas, nomorGelombangBaru, pilihCepat as pilihCepatCore,
  jadwalKartu, kelompokMapel, LABEL_WA_AKSES, pesanAntrean, rekomendasiKelulusan, ringkasanAlur, sudahBayar, sudahDikabariHasil,
  FUNGSI_WA, type InfoLanjutan
} from '~/utils/spmbFlowCore'
import { buatKartuSpmbPng, cetakKartuSpmb, unduhKartuSpmbPng, type KartuSpmb } from '~/utils/spmbKartuCetak'
import { LABEL_WA_LUNAS, normalisasiSetinganTahapAwal, type SetinganTahapAwal } from '~/utils/spmbTahapAwalCore'
import { bacaSoalSpmb, barisDocxSoal, buatDocx, CONTOH_SOAL } from '~/utils/spmbWordBank'

// State + aksi alur SPMB ("Tes & Kelulusan"): satu GET /api/admin/spmb/flow/data
// per muat, tanpa polling. Dipakai komponen Langkah 1-5 di
// app/components/adminV2/spmb/flow/. Semua aksi: $fetch -> toast pesan awam -> muat ulang.

export interface Gelombang { gelombang: number, label: string, tes_at: string | null, durasi_menit: number, kkm: number, wawancara_tgl: string | null, set_smp_id: string | null, set_smk_id: string | null, ruang_tes?: string | null, acak_soal?: boolean, jumlah_soal?: number, publikasi: boolean }
export interface Tpl { id: string, kunci: string | null, nama: string, jenis: string, isi: string }
export interface Soal { id: string, pertanyaan: string, opsi: string[], kunci: number, mapel?: string | null }
export interface SetSoal { id: string, nama: string, jenjang: string, soal: Soal[] }
export interface TesRow { skor: number, benar: number, total: number, submitted_at: string }
export interface WawRow { status: string, skor: number | null, skor_quran: number | null, skor_siswa: number | null, catatan: string | null }
export interface RiwRow { total: number, terakhirLabel: string, terakhirWaktu: string | null, pengingat: number, hasilTerkirim: boolean, perJenis?: Record<string, number> }
export interface AlurRow { gelombang: number, keputusan_tes: string, student_id: string | null, kelas: string | null, nis: string | null }
export interface WaLogRow {
  id: number, reg_id: string, nama: string, label: string, fungsi: string, templateKunci: string,
  keadaan: string, tujuan: string, isi: string, galat: string | null, percobaan: number,
  sumber: string | null, batchId: string | null, dikirimOleh: string | null, ulangDari: number | null,
  lampiranAda: boolean, dibuat_at: string, terkirim_at: string | null
}
export interface WaLogHitung { antre: number, terkirim: number, gagal: number, total: number }
export interface WaLogRingkas extends WaLogHitung {
  perFungsi: Record<string, WaLogHitung>
  perTemplate: Record<string, WaLogHitung & { kunci: string, label: string, fungsi: string }>
}
export interface PaketRow { kode: string, nama: string, grade: string, aktif: boolean }
// tahap1: status lunas pembayaran tahap awal (spmb1/setingan): Lunas / Kurang / Belum Bayar.
export interface KeuRow { status: string, nis: string, kode: string, tahap1: string, total1?: number, sisa1?: number }
export interface Baris {
  r: SpmbAdminRecord
  id: string
  gel: number
  keputusan: string
  tes?: TesRow
  waw?: WawRow
  riw?: RiwRow
  studentId: string | null
  kelas: string
  nis: string
  berkas: number
  bayar: boolean
  ditolak: boolean
  // Sudah ada WA hasil yang cocok dengan keputusan SAAT INI (bukan sekadar pernah dikirimi hasil).
  dikabari: boolean
  // Lanjutan internal antar jenjang (0193): kandidat/tautan siswa jenjang asal.
  lanjutan?: InfoLanjutan
}
export type ModePilihCepat = 'semua' | 'kosong' | 'belumtes' | 'diingatkan' | 'belumwawancara'

export const TAG_TEMPLATE = [
  '{nama_wali}', '{nama_anak}', '{no_pendaftaran}', '{link_tes}', '{link_hasil}',
  '{jadwal_tes}', '{jenjang}', '{jurusan}', '{skor_tes}', '{link_kartu}',
  '{nominal_tahap_awal}', '{batas_bayar}', '{cara_bayar}', '{tanggal_bayar}'
]
// Khusus template Akses Portal Orang Tua (diisi saat kirim akses di Langkah 5).
export const TAG_AKSES = ['{nisn}', '{kata_sandi}', '{link_portal}']
export const JENIS_TEMPLATE = ['Pengingat', 'Notifikasi (Info)', 'Alert (Penting)', 'Sistem (otomatis)']
const ISI_TEMPLATE_BARU = 'Assalamu’alaikum Bapak/Ibu {nama_wali}.\n\n[Tulis isi pesannya di sini untuk ananda {nama_anak} ({no_pendaftaran})]\n\nTerima kasih.'

export const fmtWaktuFlow = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function keLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

const galat = (e: any, cadangan: string): string => e?.data?.statusMessage || cadangan

export type TipeToast = 'success' | 'failed'

export function useSpmbFlow(jenjang: Ref<SpmbJenjangKey>, notif: (pesan: string, tipe: TipeToast) => void) {
  const admin = useSpmbAdmin()
  const ok = (m: string) => notif(m, 'success')
  const gagal = (m: string) => notif(m, 'failed')
  const toast = (m: string, berhasil: boolean) => notif(m, berhasil ? 'success' : 'failed')

  /* ---------- data dari server ---------- */
  const siap = ref<boolean | null>(null)
  const pesanSiap = ref('')
  const memuat = ref(false)
  const gelombangList = ref<Gelombang[]>([])
  const templates = ref<Tpl[]>([])
  const sets = ref<SetSoal[]>([])
  const tesMap = ref<Record<string, TesRow>>({})
  const wawMap = ref<Record<string, WawRow>>({})
  const alurMap = ref<Record<string, AlurRow>>({})
  const riwMap = ref<Record<string, RiwRow>>({})
  const paket = ref<PaketRow[]>([])
  const keuMap = ref<Record<string, KeuRow>>({})
  const lanjutanMap = ref<Record<string, InfoLanjutan>>({})
  const tahapAwal = ref<SetinganTahapAwal>(normalisasiSetinganTahapAwal(null))
  const tahapAwalForm = ref<SetinganTahapAwal>(normalisasiSetinganTahapAwal(null))

  const records = computed(() => admin.records.value.filter(r => !r.deleted && jenjangKeyDari(r) === jenjang.value))
  const baris = computed<Baris[]>(() => records.value.map((r) => {
    const a = alurMap.value[r.id]
    return {
      r,
      id: r.id,
      gel: a?.gelombang || 1,
      keputusan: a?.keputusan_tes || 'Belum Diputuskan',
      tes: tesMap.value[r.id],
      waw: wawMap.value[r.id],
      riw: riwMap.value[r.id],
      studentId: a?.student_id || null,
      kelas: a?.kelas || r.kelas || '',
      nis: a?.nis || r.nis || '',
      berkas: jumlahBerkas(r.dokumen),
      bayar: sudahBayar(r.status),
      ditolak: String(r.status || '').trim().toLowerCase() === 'ditolak',
      lanjutan: lanjutanMap.value[r.id],
      dikabari: sudahDikabariHasil(a?.keputusan_tes || 'Belum Diputuskan', riwMap.value[r.id]?.perJenis)
    }
  }))
  const gelDari = (n: number) => gelombangList.value.find(g => g.gelombang === n)
  const namaDariReg = (regId: string) => admin.records.value.find(r => r.id === regId)?.s_nama || regId
  const barisRingkas = computed(() => baris.value.map(b => ({
    id: b.id,
    berkas: b.berkas,
    sudahTes: !!b.tes,
    wawancaraSelesai: b.waw?.status === 'Selesai',
    keputusan: b.keputusan,
    ditempatkan: !!b.studentId,
    pengingat: b.riw?.pengingat || 0,
    ditolak: b.ditolak
  })))
  const ringkas = computed(() => ringkasanAlur(barisRingkas.value))

  function rekomendasi(b: Baris) {
    return rekomendasiKelulusan(b.tes, b.waw, batasTes(b.gel))
  }
  // Skor tes minimal lulus untuk gelombang ini = KKM gelombang (skor pas KKM ikut lulus).
  const batasTes = (gel: number) => batasLulusTes(gelDari(gel)?.kkm)
  // Pendaftar yang lulus tes masuk (skor >= batas) — daftar di Langkah 4.
  const lulusTes = computed(() => baris.value.filter(b => b.tes && b.tes.skor >= batasTes(b.gel)))

  /* ---------- muat ---------- */
  let formDiisi = false
  async function muat() {
    memuat.value = true
    try {
      const d = await $fetch<any>('/api/admin/spmb/flow/data')
      siap.value = !!d.siap
      pesanSiap.value = d.pesan || ''
      if (d.siap) {
        gelombangList.value = d.gelombang || []
        templates.value = d.templates || []
        sets.value = d.sets || []
        tesMap.value = d.tes || {}
        wawMap.value = d.wawancara || {}
        alurMap.value = d.alur || {}
        riwMap.value = d.riwayat || {}
        paket.value = d.paket || []
        keuMap.value = d.keuangan || {}
        lanjutanMap.value = d.lanjutan || {}
        tahapAwal.value = normalisasiSetinganTahapAwal(d.tahapAwal)
        tahapAwalForm.value = normalisasiSetinganTahapAwal(d.tahapAwal)
        // Isian form hanya dibangun penuh sekali (muat pertama). Sesudahnya hanya
        // baris yang belum punya entri yang diisi, supaya ketikan di baris lain tidak hilang.
        if (!formDiisi) {
          isiFormGelombang()
          isiFormWawancara()
          isiFormKeputusan()
          formDiisi = true
        } else {
          isiGelombangKurang()
        }
        if (!tplPilihId.value && !tplMenyusun.value && templates.value.length) pilihTpl(templates.value[0]!)
      }
    } catch (e: any) {
      siap.value = false
      pesanSiap.value = galat(e, 'Data alur gagal dimuat.')
    } finally {
      memuat.value = false
    }
  }
  // Dipanggil sekali saat panel dibuka: daftar pendaftar + data alur.
  function mulai() {
    admin.muat()
    return muat()
  }

  /* ---------- Langkah 2: template WA ---------- */
  const tplPilihId = ref<string | null>(null)
  const tplForm = ref({ nama: '', jenis: 'Pengingat', isi: '' })
  const tplTerpilih = computed(() => templates.value.find(t => t.id === tplPilihId.value) || null)
  // true selama admin sedang menulis template baru (belum disimpan): muat() tidak boleh menimpanya.
  const tplMenyusun = ref(false)
  // Isian form beda dari template tersimpan (atau template baru belum disimpan): yang terkirim
  // adalah versi DB, jadi kirim harus menunggu disimpan dulu.
  const tplBerubah = computed(() => {
    const t = tplTerpilih.value
    if (!t) return tplMenyusun.value
    const f = tplForm.value
    return f.nama !== t.nama || f.jenis !== t.jenis || f.isi !== t.isi
  })
  function pilihTpl(t: Tpl) {
    tplMenyusun.value = false
    tplPilihId.value = t.id
    tplForm.value = { nama: t.nama, jenis: t.jenis, isi: t.isi }
  }
  function tplBaru() {
    tplMenyusun.value = true
    tplPilihId.value = null
    tplForm.value = { nama: '', jenis: 'Pengingat', isi: ISI_TEMPLATE_BARU }
  }
  // `el` = textarea isi pesan (opsional) supaya tag masuk di posisi kursor.
  function sisipTag(tag: string, el?: HTMLTextAreaElement | null) {
    if (!el) { tplForm.value.isi += tag; return }
    const s = el.selectionStart ?? tplForm.value.isi.length
    const e = el.selectionEnd ?? s
    tplForm.value.isi = tplForm.value.isi.slice(0, s) + tag + tplForm.value.isi.slice(e)
    void nextTick(() => { el.focus(); el.selectionStart = el.selectionEnd = s + tag.length })
  }
  async function simpanTpl() {
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/template', {
        method: 'POST',
        body: { id: tplPilihId.value || undefined, nama: tplForm.value.nama, jenis: tplForm.value.jenis, isi: tplForm.value.isi }
      })
      ok(`Template "${r.template.nama}" tersimpan.`)
      await muat()
      pilihTpl(templates.value.find(t => t.id === r.template.id) || r.template)
    } catch (e: any) { gagal(galat(e, 'Template gagal disimpan.')) }
  }
  async function hapusTpl() {
    const t = tplTerpilih.value
    if (!t || t.kunci) return
    if (typeof window !== 'undefined' && !window.confirm(`Hapus template "${t.nama}"?`)) return
    try {
      await $fetch('/api/admin/spmb/flow/template', { method: 'DELETE', body: { id: t.id } })
      tplPilihId.value = null
      ok('Template dihapus.')
      await muat()
    } catch (e: any) { gagal(galat(e, 'Template gagal dihapus.')) }
  }

  /* ---------- Langkah 2: penerima & kirim ---------- */
  const pilihWa = ref<Set<string>>(new Set())
  function toggleWa(id: string, on: boolean) {
    const s = new Set(pilihWa.value)
    if (on) s.add(id); else s.delete(id)
    pilihWa.value = s
  }
  function pilihCepat(mode: ModePilihCepat) {
    pilihWa.value = new Set(pilihCepatCore(barisRingkas.value, mode))
  }
  const estimasiWa = computed(() => estimasiKirimWa(pilihWa.value.size))
  const mengirimWa = ref(false)
  async function kirimWa() {
    if (!tplPilihId.value) return gagal('Pilih/simpan template dulu sebelum mengirim.')
    if (tplBerubah.value) return gagal('Simpan dulu perubahan template sebelum mengirim.')
    if (!pilihWa.value.size) return gagal('Centang dulu siapa penerimanya.')
    mengirimWa.value = true
    try {
      // Template Kirim Link Tes: kartu tes ikut dilampirkan sebagai gambar.
      if (tplTerpilih.value?.kunci === 'linktes') await siapkanKartuWa([...pilihWa.value])
      const r = await $fetch<any>('/api/admin/spmb/flow/wa-broadcast', {
        method: 'POST',
        body: { templateId: tplPilihId.value, regIds: [...pilihWa.value] }
      })
      toast(pesanAntrean(r), !!r.diantrikan)
      pilihWa.value = new Set()
      await muat()
      if (logPernahDimuat) await muatLog()
    } catch (e: any) { gagal(galat(e, 'Pengiriman gagal.')) } finally { mengirimWa.value = false }
  }
  /* ---------- Langkah 2: Log & Antrean WA terstruktur ---------- */
  // Daftar per fungsi -> template -> batch dari endpoint wa-log (50 baris per
  // muatan, filter di server). Hanya dimuat saat panel dibuka / filter berubah.
  const logTab = ref<'antre' | 'semua' | 'terkirim' | 'gagal'>('semua')
  const logFungsi = ref('semua')
  const logCari = ref('')
  const logTemplate = ref('')
  const logRentang = ref('semua')
  const logBaris = ref<WaLogRow[]>([])
  const logTotal = ref(0)
  const logRingkas = ref<WaLogRingkas | null>(null)
  const logMemuat = ref(false)
  const logGrupTutup = ref<Set<string>>(new Set())
  const logIsiBuka = ref<Set<number>>(new Set())
  const logUlangId = ref<number | null>(null)
  let logPernahDimuat = false

  async function muatLog(tambah = false) {
    logMemuat.value = true
    try {
      const labelTpl = logRingkas.value?.perTemplate[logTemplate.value]?.label
        || templates.value.find(t => (t.kunci || t.id) === logTemplate.value)?.nama || ''
      const d = await $fetch<any>('/api/admin/spmb/flow/wa-log', {
        query: {
          jenjang: jenjang.value, tab: logTab.value, fungsi: logFungsi.value,
          template: logTemplate.value, templateLabel: labelTpl, q: logCari.value.trim(),
          rentang: logRentang.value, offset: tambah ? logBaris.value.length : 0, limit: 50
        }
      })
      logBaris.value = tambah ? [...logBaris.value, ...(d.baris || [])] : (d.baris || [])
      logTotal.value = d.total || 0
      logRingkas.value = d.ringkasan || null
      logPernahDimuat = true
    } catch (e: any) { gagal(galat(e, 'Log WA gagal dimuat.')) } finally { logMemuat.value = false }
  }
  const setLogTab = (t: typeof logTab.value) => { logTab.value = t; void muatLog() }
  const setLogFungsi = (f: string) => { logFungsi.value = f; void muatLog() }
  const setLogTemplate = (t: string) => { logTemplate.value = t; void muatLog() }
  const setLogRentang = (r: string) => { logRentang.value = r; void muatLog() }
  const cariLog = (q: string) => { logCari.value = q; void muatLog() }
  watch(jenjang, () => { if (logPernahDimuat) void muatLog() })

  const logTemplateOpsi = computed(() => {
    const urut = new Map(FUNGSI_WA.map((f, i) => [f.id as string, i]))
    return Object.values(logRingkas.value?.perTemplate || {})
      .sort((a, b) => (urut.get(a.fungsi) ?? 9) - (urut.get(b.fungsi) ?? 9) || a.label.localeCompare(b.label))
  })

  // Kelompokkan baris termuat: fungsi (urut FUNGSI_WA) -> template -> segmen
  // batch (baris tanpa batch berdiri sendiri). Hitungan header dari ringkasan
  // server (seluruh log jenjang), bukan hanya baris yang sudah termuat.
  const logGrup = computed(() => FUNGSI_WA.map((f) => {
    const rowsF = logBaris.value.filter(r => r.fungsi === f.id)
    const kunciList = [...new Set(rowsF.map(r => r.templateKunci))]
    const templatesGrup = kunciList.map((kunci) => {
      const rows = rowsF.filter(r => r.templateKunci === kunci)
      const segmen: Array<{ batchId: string | null, rows: WaLogRow[] }> = []
      for (const r of rows) {
        const terakhir = segmen[segmen.length - 1]
        if (r.batchId && terakhir?.batchId === r.batchId) terakhir.rows.push(r)
        else segmen.push({ batchId: r.batchId, rows: [r] })
      }
      return {
        kunci,
        label: logRingkas.value?.perTemplate[kunci]?.label || rows[0]?.label || kunci,
        hitung: logRingkas.value?.perTemplate[kunci] || null,
        segmen
      }
    })
    return { ...f, hitung: logRingkas.value?.perFungsi[f.id] || null, templates: templatesGrup }
  }).filter(g => g.templates.length))

  function toggleGrupLog(kunci: string) {
    const s = new Set(logGrupTutup.value)
    if (s.has(kunci)) s.delete(kunci); else s.add(kunci)
    logGrupTutup.value = s
  }
  function toggleIsiLog(id: number) {
    const s = new Set(logIsiBuka.value)
    if (s.has(id)) s.delete(id); else s.add(id)
    logIsiBuka.value = s
  }
  async function kirimUlangLog(r: WaLogRow) {
    if (logUlangId.value) return
    if (typeof window !== 'undefined' && !window.confirm(`Kirim ulang pesan "${r.label}" ke wali ${r.nama} (${r.tujuan})? Pesan masuk antrean dan terkirim bergiliran.`)) return
    logUlangId.value = r.id
    try {
      const hasil = await $fetch<any>('/api/admin/spmb/flow/wa-log-ulang', { method: 'POST', body: { id: r.id } })
      ok(hasil.pesan || 'Pesan masuk antrean kirim ulang.')
      await muatLog()
    } catch (e: any) { gagal(galat(e, 'Kirim ulang gagal.')) } finally { logUlangId.value = null }
  }

  // Id yang sedang dikirimi link tes: cegah klik ganda yang mengantrekan dua WA.
  const linkSedangKirim = ref<Set<string>>(new Set())
  const setLinkKirim = (id: string, on: boolean) => {
    const s = new Set(linkSedangKirim.value)
    if (on) s.add(id); else s.delete(id)
    linkSedangKirim.value = s
  }
  async function kirimLinkTes(id: string) {
    if (linkSedangKirim.value.has(id)) return
    setLinkKirim(id, true)
    try {
      await siapkanKartuWa([id])
      const r = await $fetch<any>('/api/admin/spmb/flow/wa-broadcast', { method: 'POST', body: { kunci: 'linktes', regIds: [id] } })
      toast(r.diantrikan ? pesanAntrean(r) : 'Link tes belum masuk antrean — periksa nomor WA wali.', !!r.diantrikan)
      await muat()
      if (logPernahDimuat) await muatLog()
    } catch (e: any) { gagal(galat(e, 'Link tes gagal dikirim.')) } finally { setLinkKirim(id, false) }
  }

  function kartuDariBaris(b: Baris): KartuSpmb | null {
    const g = gelDari(b.gel)
    const jadwal = jadwalKartu(g?.tes_at, g?.durasi_menit ?? 60)
    if (!g || !jadwal) return null
    const foto = b.r.dokumen?.foto
    return {
      id: b.id, nama: b.r.s_nama, nisn: b.r.s_nisn || '', jenjang: jenjang.value, jurusan: b.r.jurusan || '',
      gelombang: b.gel, jadwal, ruang: g.ruang_tes || '', token: b.r.token_tes || '',
      foto: foto ? `${window.location.origin}/api/admin/spmb/bukti?path=${encodeURIComponent(foto)}` : ''
    }
  }

  // Render kartu PNG di browser admin lalu simpan ke storage untuk dilampirkan
  // pada WA Kirim Link Tes. Gagal per anak tidak menggagalkan pengiriman:
  // WA tetap terkirim sebagai teks + link seperti sebelumnya.
  async function siapkanKartuWa(ids: string[]) {
    for (const b of baris.value.filter(x => ids.includes(x.id))) {
      const kartu = kartuDariBaris(b)
      if (!kartu) continue
      try {
        const blob = await buatKartuSpmbPng(kartu)
        const png = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader()
          fr.onload = () => resolve(String(fr.result).split(',')[1] || '')
          fr.onerror = () => reject(fr.error)
          fr.readAsDataURL(blob)
        })
        await $fetch('/api/admin/spmb/flow/kartu-wa', { method: 'POST', body: { regId: b.id, png } })
      } catch { /* kartu gagal dibuat: WA tetap jalan tanpa lampiran */ }
    }
  }

  // Cetak Kartu Tes Masuk (dialog cetak A4), atau png = unduh satu kartu sebagai gambar. Jadwal harus sudah diatur di Langkah 3.
  async function cetakKartu(ids: string[], png = false) {
    const kartu: KartuSpmb[] = []
    const tanpaJadwal = new Set<number>()
    for (const b of baris.value.filter(x => ids.includes(x.id))) {
      const k = kartuDariBaris(b)
      if (!k) { tanpaJadwal.add(b.gel); continue }
      kartu.push(k)
    }
    if (tanpaJadwal.size) gagal(`Atur dulu tanggal & jam tes Gelombang ${[...tanpaJadwal].join(', ')} di Langkah 3 — kartu belum bisa dibuat.`)
    if (!kartu.length) return
    const pesan = png ? await unduhKartuSpmbPng(kartu[0]!) : await cetakKartuSpmb(kartu)
    if (pesan) gagal(pesan)
  }

  /* ---------- Langkah 3: jadwal (gelombang) ---------- */
  const formGel = ref<Record<number, { label: string, tes_local: string, durasi: number, kkm: number, wawancara_tgl: string, set_smp_id: string, set_smk_id: string, ruang: string, acak_soal: boolean, jumlah_soal: number }>>({})
  const barisFormGel = (g: Gelombang) => ({
    label: g.label, tes_local: keLocalInput(g.tes_at), durasi: g.durasi_menit, kkm: g.kkm,
    wawancara_tgl: g.wawancara_tgl || '', set_smp_id: g.set_smp_id || '', set_smk_id: g.set_smk_id || '', ruang: g.ruang_tes || '',
    acak_soal: g.acak_soal !== false, jumlah_soal: g.jumlah_soal || 40
  })
  function isiFormGelombang() {
    formGel.value = Object.fromEntries(gelombangList.value.map(g => [g.gelombang, barisFormGel(g)]))
  }
  // Gelombang baru dapat entri form; isian gelombang lain (mungkin belum disimpan) tidak disentuh.
  function isiGelombangKurang() {
    formGel.value = isiYangKurang(
      formGel.value as Record<string, ReturnType<typeof barisFormGel>>,
      gelombangList.value.map(g => String(g.gelombang)),
      id => barisFormGel(gelDari(Number(id))!)
    ) as typeof formGel.value
  }
  // Setelah simpan: isian gelombang itu saja yang disegarkan dari server.
  function segarkanFormGelombang(n: number) {
    const g = gelDari(n)
    if (g) formGel.value = { ...formGel.value, [n]: barisFormGel(g) }
  }
  async function putGelombang(body: Record<string, unknown>, pesanOk: string, pesanGagal: string): Promise<boolean> {
    try {
      await $fetch('/api/admin/spmb/flow/gelombang', { method: 'PUT', body })
      ok(pesanOk)
      await muat()
      return true
    } catch (e: any) { gagal(galat(e, pesanGagal)); return false }
  }
  // Simpan isian form gelombang; status tayang tidak berubah.
  async function simpanGelombang(g: Gelombang) {
    const f = formGel.value[g.gelombang]
    if (!f) return
    const ok = await putGelombang({
      gelombang: g.gelombang, label: f.label,
      tes_at: f.tes_local ? new Date(f.tes_local).toISOString() : null,
      durasi_menit: f.durasi, kkm: f.kkm,
      wawancara_tgl: f.wawancara_tgl || null,
      set_smp_id: f.set_smp_id || null, set_smk_id: f.set_smk_id || null, ruang_tes: f.ruang || null,
      acak_soal: f.acak_soal, jumlah_soal: f.jumlah_soal,
      publikasi: g.publikasi
    }, `Pengaturan ${f.label} tersimpan.`, 'Pengaturan gelombang gagal disimpan.')
    if (ok) segarkanFormGelombang(g.gelombang)
  }
  // Tayangkan / tarik hasil memakai nilai TERSIMPAN (bukan isian form yang belum disimpan).
  async function tayangkanGelombang(g: Gelombang) {
    const tayang = !g.publikasi
    // Status tayang tersimpan di spmb_gelombang yang dipakai bersama SMP & SMK.
    const tanya = tayang
      ? `Tayangkan hasil ${g.label}? Orang tua SMP dan SMK akan langsung bisa melihat skor dan keputusan.`
      : `Tarik hasil ${g.label}? Orang tua SMP dan SMK tidak akan bisa lagi melihat skor dan keputusan.`
    if (typeof window !== 'undefined' && !window.confirm(tanya)) return
    await putGelombang({
      gelombang: g.gelombang, label: g.label, tes_at: g.tes_at,
      durasi_menit: g.durasi_menit, kkm: g.kkm, wawancara_tgl: g.wawancara_tgl,
      set_smp_id: g.set_smp_id, set_smk_id: g.set_smk_id, ruang_tes: g.ruang_tes,
      publikasi: tayang
    }, tayang ? `Hasil ${g.label} sudah ditayangkan ke halaman orang tua.` : `Hasil ${g.label} ditarik dari halaman orang tua.`, 'Status tayang gagal diubah.')
  }
  async function tambahGelombang() {
    const n = nomorGelombangBaru(gelombangList.value)
    if (n === null) return gagal('Gelombang sudah mencapai batas 20.')
    await putGelombang({
      gelombang: n, label: `Gelombang ${n}`, tes_at: null, durasi_menit: 60, kkm: 70,
      wawancara_tgl: null, set_smp_id: null, set_smk_id: null, publikasi: false
    }, `Gelombang ${n} ditambahkan.`, 'Gelombang gagal ditambahkan.')
  }

  /* ---------- Langkah 3: bank soal ---------- */
  // Satu bank per jenjang, dipakai semua gelombang (set di database hanya wadah internal).
  const soalBank = computed(() => sets.value.filter(x => x.jenjang === jenjang.value).flatMap(x => x.soal))
  const soalPerMapel = computed(() => kelompokMapel(soalBank.value))
  const formSoal = ref({ mapel: '', pertanyaan: '', a: '', b: '', c: '', d: '', kunci: 0 })
  const imporMapel = ref('')
  async function tambahSoal() {
    try {
      await $fetch('/api/admin/spmb/flow/soal', {
        method: 'POST',
        body: {
          jenjang: jenjang.value, mapel: formSoal.value.mapel, pertanyaan: formSoal.value.pertanyaan,
          opsi: [formSoal.value.a, formSoal.value.b, formSoal.value.c, formSoal.value.d],
          kunci: formSoal.value.kunci
        }
      })
      formSoal.value = { ...formSoal.value, pertanyaan: '', a: '', b: '', c: '', d: '', kunci: 0 }
      ok('Soal tersimpan ke Bank Soal SPMB.')
      await muat()
    } catch (e: any) { gagal(galat(e, 'Soal gagal disimpan.')) }
  }
  async function hapusSoal(q: Soal) {
    if (typeof window !== 'undefined' && !window.confirm('Hapus soal ini dari bank soal?')) return
    try {
      await $fetch('/api/admin/spmb/flow/soal', { method: 'DELETE', body: { id: q.id } })
      ok('Soal dihapus.')
      await muat()
    } catch (e: any) { gagal(galat(e, 'Soal gagal dihapus.')) }
  }
  // Hapus massal: semua soal bank jenjang ini, atau satu mapel saja.
  async function hapusSemuaSoal(mapel?: string) {
    const jml = mapel ? soalPerMapel.value.find(([m]) => m === mapel)?.[1].length || 0 : soalBank.value.length
    const sasaran = mapel ? `${jml} soal ${mapel}` : `seluruh ${jml} soal Bank Soal ${jenjang.value}`
    if (typeof window !== 'undefined' && !window.confirm(`Hapus ${sasaran}? Soal yang dihapus tidak bisa dikembalikan. Hasil tes yang sudah masuk tidak berubah.`)) return
    try {
      const r = await $fetch<{ jumlah: number }>('/api/admin/spmb/flow/soal', { method: 'DELETE', body: { jenjang: jenjang.value, mapel } })
      ok(`${r.jumlah} soal dihapus.`)
      await muat()
    } catch (e: any) { gagal(galat(e, 'Soal gagal dihapus.')) }
  }

  // Impor/ekspor .docx (maks. 300 soal): satu klik pilih berkas langsung diimpor.
  const unduhDocx = (nama: string, soal: Array<{ pertanyaan: string, opsi: string[], kunci: number, mapel?: string | null }>) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(buatDocx(barisDocxSoal(soal)))
    a.download = nama
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const eksporSoal = () => soalBank.value.length ? unduhDocx(`Bank_Soal_SPMB_${jenjang.value}.docx`, soalPerMapel.value.flatMap(([, s]) => s)) : gagal('Bank soal masih kosong.')
  const unduhTemplateSoal = () => unduhDocx('Template_Bank_Soal_SPMB.docx', CONTOH_SOAL)
  async function imporSoal(file: File | undefined) {
    if (!file) return
    try {
      const { soal, galat: masalah } = await bacaSoalSpmb(file)
      if (masalah.length) return gagal(`${masalah.length} soal bermasalah, tidak ada yang diimpor. ${masalah[0]}`)
      if (!imporMapel.value && soal.some(q => !q.mapel)) return gagal('Pilih mata pelajaran untuk soal yang diimpor (atau isi MATA_PELAJARAN di tiap soal pada berkas Word).')
      await $fetch('/api/admin/spmb/flow/soal-impor', { method: 'POST', body: { jenjang: jenjang.value, mapel: imporMapel.value, soal } })
      ok(`${soal.length} soal diimpor ke Bank Soal SPMB.`)
      await muat()
    } catch (e: any) { gagal(galat(e, 'Berkas Word gagal diimpor.')) }
  }

  /* ---------- Langkah 3: rincian jawaban calon siswa ---------- */
  interface RincianTes { skor: number, benar: number, total: number, butir: Array<{ no: number, pertanyaan: string, opsi: string[], kunci: number, jawab: number | null }> }
  const rincian = ref<{ id: string, nama: string, data: RincianTes | null } | null>(null)
  async function bukaRincian(id: string, nama: string) {
    rincian.value = { id, nama, data: null }
    try {
      const data = await $fetch<RincianTes>('/api/admin/spmb/flow/tes-detail', { query: { id } })
      if (rincian.value?.id === id) rincian.value.data = data
    } catch (e: any) { rincian.value = null; gagal(galat(e, 'Rincian jawaban gagal dimuat.')) }
  }

  /* ---------- Langkah 3: wawancara ---------- */
  const wawForm = ref<Record<string, { status: string, skor: string, skorQuran: string, skorSiswa: string, catatan: string }>>({})
  const strSkor = (n: number | null | undefined) => n !== null && n !== undefined ? String(n) : ''
  const angkaSkor = (s: string) => s === '' ? null : Number(s)
  const barisWawForm = (b: Baris) => ({
    // Tanggal wawancara gelombang sudah diatur = Terjadwal, walau belum pernah disimpan.
    status: b.waw?.status === 'Selesai' ? 'Selesai'
      : b.waw?.status === 'Terjadwal' || gelDari(b.gel)?.wawancara_tgl ? 'Terjadwal' : 'Belum Dijadwalkan',
    skor: strSkor(b.waw?.skor),
    skorQuran: strSkor(b.waw?.skor_quran),
    skorSiswa: strSkor(b.waw?.skor_siswa),
    catatan: b.waw?.catatan || ''
  })
  function isiFormWawancara() {
    wawForm.value = Object.fromEntries(baris.value.map(b => [b.id, barisWawForm(b)]))
  }
  // Status efektif wawancara satu baris: Selesai dari data tersimpan; selain itu
  // Terjadwal bila tanggal wawancara gelombang sudah diatur, Perencanaan bila belum.
  function statusWawancara(b: Baris): 'Perencanaan' | 'Terjadwal' | 'Selesai' {
    if (b.waw?.status === 'Selesai') return 'Selesai'
    if (b.waw?.status === 'Terjadwal' || gelDari(b.gel)?.wawancara_tgl) return 'Terjadwal'
    return 'Perencanaan'
  }
  const wawSimpan = ref<Record<string, 'menyimpan' | 'tersimpan' | 'galat'>>({})
  const wawJalan = new Set<string>()
  const wawAntre = new Set<string>()
  // Simpan otomatis tiap perubahan (status/skor/catatan), tanpa tombol Simpan dan
  // tanpa muat ulang penuh agar isian baris lain tidak terganggu. Satu baris hanya
  // satu request berjalan: perubahan saat request sebelumnya belum selesai diantrekan
  // dan disimpan sekali lagi sesudahnya, bukan request tumpang tindih.
  async function simpanWawancara(id: string) {
    if (wawJalan.has(id)) { wawAntre.add(id); return }
    wawJalan.add(id)
    try { await simpanWawancaraSekali(id) } finally {
      wawJalan.delete(id)
      if (wawAntre.delete(id)) void simpanWawancara(id)
    }
  }
  async function simpanWawancaraSekali(id: string) {
    const f = wawForm.value[id]
    if (!f) return
    const b = baris.value.find(x => x.id === id)
    const skorLengkap = [f.skor, f.skorQuran, f.skorSiswa].every(s => s !== '' && Number.isFinite(Number(s)))
    // Tiga skor lengkap = wawancara selesai, status naik sendiri. Skor dikosongkan
    // lagi = turun ke Terjadwal/Perencanaan mengikuti tanggal gelombang.
    if (skorLengkap) f.status = 'Selesai'
    else if (f.status === 'Selesai') f.status = b && gelDari(b.gel)?.wawancara_tgl ? 'Terjadwal' : 'Belum Dijadwalkan'
    else if (f.status === 'Belum Dijadwalkan' && b && gelDari(b.gel)?.wawancara_tgl) f.status = 'Terjadwal'
    wawSimpan.value = { ...wawSimpan.value, [id]: 'menyimpan' }
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/wawancara', {
        method: 'POST',
        body: { reg_id: id, status: f.status, skor: angkaSkor(f.skor), skor_quran: angkaSkor(f.skorQuran), skor_siswa: angkaSkor(f.skorSiswa), catatan: f.catatan }
      })
      if (r?.wawancara) wawMap.value = { ...wawMap.value, [id]: r.wawancara }
      wawSimpan.value = { ...wawSimpan.value, [id]: 'tersimpan' }
    } catch (e: any) {
      wawSimpan.value = { ...wawSimpan.value, [id]: 'galat' }
      gagal(galat(e, 'Wawancara gagal disimpan.'))
    }
  }

  /* ---------- Langkah 4: keputusan + WA hasil ---------- */
  const kepForm = ref<Record<string, { gel: number, keputusan: string }>>({})
  const barisKepForm = (b: Baris) => ({ gel: b.gel, keputusan: b.keputusan })
  function isiFormKeputusan() {
    kepForm.value = Object.fromEntries(baris.value.map(b => [b.id, barisKepForm(b)]))
  }
  // Daftar pendaftar bisa datang belakangan dari DB / berubah: setiap baris harus
  // selalu punya entri (template memakai flow.wawForm[b.id] langsung), tanpa
  // menimpa isian yang sedang diketik.
  watch(baris, (list) => {
    const ids = list.map(b => b.id)
    const per = new Map(list.map(b => [b.id, b]))
    wawForm.value = isiYangKurang(wawForm.value, ids, id => barisWawForm(per.get(id)!))
    kepForm.value = isiYangKurang(kepForm.value, ids, id => barisKepForm(per.get(id)!))
  }, { immediate: true })
  async function simpanKeputusan(id: string) {
    const f = kepForm.value[id]
    if (!f) return
    try {
      await $fetch('/api/admin/spmb/flow/alur', { method: 'POST', body: { id, gelombang: f.gel, keputusan_tes: f.keputusan } })
      ok('Keputusan tersimpan.')
      await muat()
      segarkanBarisForm(id)
    } catch (e: any) { gagal(galat(e, 'Keputusan gagal disimpan.')) }
  }
  // Setelah simpan: hanya isian baris itu yang disegarkan dari server (baris lain tidak disentuh).
  function segarkanBarisForm(id: string) {
    const b = baris.value.find(x => x.id === id)
    if (!b) return
    wawForm.value = { ...wawForm.value, [id]: barisWawForm(b) }
    kepForm.value = { ...kepForm.value, [id]: barisKepForm(b) }
  }
  // Semua anak yang sudah tes tampil di Langkah 4 (rekap lengkap), yang di bawah batas pun bisa dikabari.
  const selesaiTes = computed(() => baris.value.filter(b => b.tes))
  const bawahBatas = computed(() => selesaiTes.value.filter(b => b.tes!.skor < batasTes(b.gel)))
  const yangDiputuskan = computed(() => selesaiTes.value.filter(b => b.keputusan === 'Lulus' || b.keputusan === 'Tidak Lulus'))
  // Massal hanya untuk yang belum dikabari sesuai keputusan terkini (tombol per anak tetap bisa kirim ulang).
  const belumDikabari = computed(() => yangDiputuskan.value.filter(b => !b.dikabari))
  async function kirimWaHasil(ids: string[]) {
    if (!ids.length) return gagal('Belum ada siswa yang perlu dikabari.')
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/wa-hasil', { method: 'POST', body: { regIds: ids } })
      toast(`WA hasil masuk antrean: ${r.diantrikan}. Sudah pernah dikirim: ${r.sudahAntre}. Belum diputuskan: ${r.belumDiputuskan}.`, !!r.diantrikan)
      await muat()
    } catch (e: any) { gagal(galat(e, 'WA hasil gagal dikirim.')) }
  }
  // Skor di bawah batas: keputusan jadi Tidak Lulus lalu orang tuanya dikabari lewat antrean WA.
  // Tombol Tidak Diterima hanya mencatat keputusan — WA hasil selalu tombol
  // terpisah (Kirim WA Hasil), tidak pernah ikut terkirim dari tombol ini.
  async function putuskanTidakDiterima(ids: string[]) {
    const target = baris.value.filter(b => ids.includes(b.id) && b.tes && !b.studentId && b.keputusan !== 'Tidak Lulus')
    if (!target.length) return gagal('Tidak ada siswa yang perlu ditandai tidak diterima.')
    const daftar = target.map(b => `${b.r.s_nama} (skor ${b.tes!.skor}, KKM ${batasTes(b.gel)})`).join(', ')
    if (typeof window !== 'undefined' && !window.confirm(`Tandai ${daftar} sebagai Tidak Diterima? WA hasil belum dikirim — kirim terpisah lewat tombol Kirim WA Hasil.`)) return
    try {
      for (const b of target) {
        await $fetch('/api/admin/spmb/flow/alur', { method: 'POST', body: { id: b.id, gelombang: b.gel, keputusan_tes: 'Tidak Lulus' } })
      }
      ok('Keputusan Tidak Diterima tersimpan. WA hasil bisa dikirim lewat tombol Kirim WA Hasil.')
      await muat()
      target.forEach(b => segarkanBarisForm(b.id))
    } catch (e: any) { gagal(galat(e, 'Keputusan Tidak Diterima gagal disimpan.')) }
  }
  const kirimWaHasilSemua = () => kirimWaHasil(belumDikabari.value.map(b => b.id))
  /* ---------- Langkah 4 & 5: Kode Keuangan saat Terima ---------- */
  // Satu pilihan dipakai tombol Terima (Langkah 4) dan Catat (Langkah 5). Kosong = kode dipasang belakangan di menu Keuangan.
  const kodeTerima = ref('')
  const paketJenjang = computed(() => paket.value.filter(p => p.aktif && p.grade === jenjang.value))
  watch(jenjang, () => { kodeTerima.value = '' })
  const catatanKode = (hasil: Array<{ kode?: string }>) => {
    const pasang = hasil.filter(h => h.kode === 'terpasang').length
    const gagalKode = hasil.filter(h => h.kode === 'gagal' || h.kode === 'beda_jenjang').length
    return (pasang ? ` Kode keuangan terpasang dan tagihan Tahap 1 dirilis: ${pasang}.` : '')
      + (gagalKode ? ` ${gagalKode} kode keuangan belum terpasang — pasang lewat menu Keuangan.` : '')
  }

  // Keadaan penempatan terkait lanjutan internal yang perlu disebut ke admin.
  const catatanLanjutan = (hasil: Array<{ keadaan: string }>) => {
    const n = (k: string) => hasil.filter(h => h.keadaan === k).length
    return [
      n('ditempatkan_lanjutan') ? `${n('ditempatkan_lanjutan')} anak lanjutan tercatat dengan record jenjang tujuan terpisah.` : '',
      n('diperbaiki_lanjutan') ? `${n('diperbaiki_lanjutan')} tautan lama diperbaiki jadi record jenjang tujuan terpisah.` : '',
      n('menunggu_konfirmasi_lanjutan') ? `${n('menunggu_konfirmasi_lanjutan')} menunggu konfirmasi lanjutan internal dulu (tombol Tautkan / Bukan Orang yang Sama).` : '',
      n('perlu_perbaikan_manual') ? `${n('perlu_perbaikan_manual')} perlu perbaikan manual (sudah ada kode/pembayaran jenjang tujuan).` : ''
    ].filter(Boolean).join(' ')
  }
  const sedangLanjutan = ref(false)
  async function konfirmasiLanjutan(b: Baris, keputusan: 'tertaut' | 'bukan') {
    if (!b.lanjutan) return
    const asal = `${b.lanjutan.asalNama} (${b.lanjutan.asalGrade}, NIS ${b.lanjutan.asalNis})`
    if (typeof window !== 'undefined' && !window.confirm(keputusan === 'tertaut'
      ? `Tautkan ${b.r.s_nama} sebagai lanjutan dari ${asal}? Record ${b.lanjutan.asalGrade} tidak diubah; saat diterima dibuatkan record Calon Siswa ${jenjang.value} baru yang tertaut.`
      : `Tandai ${b.r.s_nama} BUKAN orang yang sama dengan ${asal}? Record baru dibuat tanpa tautan dan NISN dobel antar jenjang ditandai untuk TU.`)) return
    sedangLanjutan.value = true
    try {
      await $fetch('/api/admin/spmb/flow/lanjutan', { method: 'POST', body: { regId: b.id, keputusan } })
      ok(keputusan === 'tertaut'
        ? `${b.r.s_nama} ditandai lanjutan dari ${asal}.`
        : `${b.r.s_nama} ditandai bukan orang yang sama dengan ${asal}.`)
      await muat()
    } catch (e: any) { gagal(galat(e, 'Konfirmasi lanjutan gagal disimpan.')) } finally { sedangLanjutan.value = false }
  }

  /* ---------- Langkah 5: penempatan ---------- */
  const pilihTempat = ref<Set<string>>(new Set())
  const lulusList = computed(() => baris.value.filter(b => b.keputusan === 'Lulus'))
  function toggleTempat(id: string, on: boolean) {
    const s = new Set(pilihTempat.value)
    if (on) s.add(id); else s.delete(id)
    pilihTempat.value = s
  }
  const menempatkan = ref(false)
  async function prosesPenempatan() {
    if (!pilihTempat.value.size) return gagal('Centang dulu siswa yang akan dimasukkan ke Data Siswa.')
    menempatkan.value = true
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/penempatan', { method: 'POST', body: { regIds: [...pilihTempat.value], kode: kodeTerima.value } })
      const hasil = (r.hasil || []) as Array<{ keadaan: string, kode?: string }>
      const berhasil = hasil.filter(h => ['ditempatkan', 'ditempatkan_lanjutan', 'diperbaiki_lanjutan', 'tertaut_siswa_lama'].includes(h.keadaan))
      const tidak = hasil.filter(h => !['ditempatkan', 'ditempatkan_lanjutan', 'diperbaiki_lanjutan', 'tertaut_siswa_lama', 'sudah_ditempatkan'].includes(h.keadaan))
      toast(berhasil.length
        ? `${berhasil.length} siswa tercatat sebagai Siswa SPMB (NIS sementara).${catatanKode(hasil)} ${catatanLanjutan(hasil)}${tidak.length && !catatanLanjutan(hasil) ? ` ${tidak.length} belum berhasil — periksa NISN/keputusannya.` : ''}`.trim()
        : catatanLanjutan(hasil) || catatanKode(hasil).trim() || 'Tidak ada siswa yang berhasil dicatat. Periksa NISN dan keputusan Lulus-nya.', berhasil.length > 0 || hasil.some(h => h.kode === 'terpasang'))
      pilihTempat.value = new Set()
      await muat()
    } catch (e: any) { gagal(galat(e, 'Penempatan gagal.')) } finally { menempatkan.value = false }
  }

  // Terima siswa: keputusan jadi Lulus lalu langsung masuk Data Siswa — satu klik, tanpa pindah menu.
  // Di bawah KKM pun boleh (keputusan manual petugas sesudah digabung nilai wawancara),
  // tapi wajib konfirmasi supaya tidak ada anak diterima karena salah klik.
  const sedangTerima = ref(false)
  async function terimaSiswa(ids: string[]) {
    const target = baris.value.filter(b => ids.includes(b.id) && !b.studentId)
    if (!target.length) return gagal('Tidak ada siswa baru yang perlu diterima.')
    const bawahKkm = target.filter(b => b.tes && b.tes.skor < batasTes(b.gel))
    if (bawahKkm.length && typeof window !== 'undefined') {
      const daftar = bawahKkm.map(b => `${b.r.s_nama} (skor ${b.tes!.skor}, KKM ${batasTes(b.gel)})`).join(', ')
      if (!window.confirm(`Terima ${daftar} sebagai siswa? Skornya di bawah KKM, jadi ini keputusan manual petugas (digabung nilai wawancara). Anak langsung tercatat sebagai Siswa SPMB.`)) return
    }
    sedangTerima.value = true
    try {
      for (const b of target.filter(x => x.keputusan !== 'Lulus')) {
        await $fetch('/api/admin/spmb/flow/alur', { method: 'POST', body: { id: b.id, gelombang: b.gel, keputusan_tes: 'Lulus' } })
      }
      const r = await $fetch<any>('/api/admin/spmb/flow/penempatan', { method: 'POST', body: { regIds: target.map(b => b.id), kode: kodeTerima.value } })
      const hasil = (r.hasil || []) as Array<{ keadaan: string, kode?: string }>
      const berhasil = hasil.filter(h => ['ditempatkan', 'ditempatkan_lanjutan', 'diperbaiki_lanjutan', 'tertaut_siswa_lama'].includes(h.keadaan)).length
      toast(berhasil
        ? `${berhasil} siswa diterima dan tercatat sebagai Siswa SPMB (NIS sementara).${catatanKode(hasil)} ${catatanLanjutan(hasil)}${hasil.length - berhasil && !catatanLanjutan(hasil) ? ` ${hasil.length - berhasil} belum berhasil — periksa NISN-nya.` : ''}`.trim()
        : catatanLanjutan(hasil) || 'Siswa belum berhasil diterima. Periksa NISN anak (wajib terisi).', berhasil > 0)
      await muat()
      target.forEach(b => segarkanBarisForm(b.id))
      admin.termuat.value = false
      admin.muat()
    } catch (e: any) { gagal(galat(e, 'Siswa gagal diterima.')) } finally { sedangTerima.value = false }
  }
  const terimaSemua = () => terimaSiswa(lulusTes.value.filter(b => !b.studentId && b.lanjutan?.keadaan !== 'menunggu_konfirmasi').map(b => b.id))

  /* ---------- Pembayaran Tahap Awal: setingan + kirim manual ---------- */
  const sedangSimpanTahapAwal = ref(false)
  async function simpanTahapAwal() {
    sedangSimpanTahapAwal.value = true
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/tahap-awal', { method: 'PUT', body: tahapAwalForm.value })
      tahapAwal.value = normalisasiSetinganTahapAwal(r.setingan)
      tahapAwalForm.value = normalisasiSetinganTahapAwal(r.setingan)
      ok(r.lengkap?.lengkap
        ? 'Setingan Pembayaran Tahap Awal tersimpan.'
        : `Setingan tersimpan, tapi belum lengkap (${(r.lengkap?.kurang || []).join(', ')}) — kirim otomatis tagihan masih ditahan.`)
    } catch (e: any) { gagal(galat(e, 'Setingan Pembayaran Tahap Awal gagal disimpan.')) } finally { sedangSimpanTahapAwal.value = false }
  }
  const sedangKirimTahapAwal = ref(false)
  async function kirimTahapAwal(ids: string[], jenis: 'tagihan' | 'pengingat') {
    if (!ids.length) return gagal('Centang dulu siapa penerimanya.')
    sedangKirimTahapAwal.value = true
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/tahap-awal-kirim', { method: 'POST', body: { regIds: ids, jenis } })
      const label = jenis === 'tagihan' ? 'Tagihan tahap awal' : 'Pengingat tahap awal'
      const catatan = [
        r.sudahAntre ? `${r.sudahAntre} sudah pernah dikirim (anti-dobel)` : '',
        r.tanpaNomor ? `${r.tanpaNomor} nomor WA tidak valid` : '',
        r.alasanLewat || ''
      ].filter(Boolean).join(' ')
      toast(`${label} masuk antrean WA: ${r.diantrikan}.${catatan ? ' ' + catatan : ''}`, !!r.diantrikan)
      if (r.diantrikan) pilihWa.value = new Set()
      await muat()
      if (logPernahDimuat) await muatLog()
    } catch (e: any) { gagal(galat(e, 'WA tahap awal gagal dikirim.')) } finally { sedangKirimTahapAwal.value = false }
  }

  // Akses Portal Orang Tua untuk Siswa SPMB: kata sandi dibuat dan dikirim lewat antrean WA dalam satu aksi.
  // Gerbang tahap awal: hanya yang pembayaran tahap awalnya lunas (spmb1/setingan) yang masuk daftar kirim akses.
  const sedangAkses = ref(false)
  const aksesTerkirim = (b: Baris) => (b.riw?.perJenis?.[LABEL_WA_AKSES] || 0) + (b.riw?.perJenis?.[LABEL_WA_LUNAS] || 0) > 0
  const belumDikirimAkses = computed(() => baris.value.filter(b => b.studentId && keuMap.value[b.id]?.tahap1 === 'Lunas' && !aksesTerkirim(b)))
  async function kirimAkses(ids: string[]) {
    if (!ids.length) return gagal('Belum ada siswa yang perlu dikirimi akses.')
    sedangAkses.value = true
    try {
      const r = await $fetch<any>('/api/admin/spmb/flow/akses-ortu', { method: 'POST', body: { regIds: ids } })
      const catatan = [
        r.sudahAktif ? `${r.sudahAktif} sudah aktif (kata sandi sudah diganti orang tua)` : '',
        r.belumLunas ? `${r.belumLunas} belum lunas Tahap 1 (akses portal ditahan)` : '',
        r.saklarMati ? 'saklar kirim akses setelah lunas sedang mati di Setingan Tahap Awal' : '',
        r.belumDicatat ? `${r.belumDicatat} belum dicatat sebagai Siswa SPMB` : '',
        r.infoLanjutan ? `${r.infoLanjutan} anak lanjutan dikirimi info NIS & tagihan (akun ortu yang sama, tanpa kata sandi baru)` : ''
      ].filter(Boolean).join(', ')
      toast(pesanAntrean(r).replace('pesan masuk antrean', 'akses masuk antrean WA') + (catatan ? ` ${catatan}.` : ''), !!r.diantrikan)
      await muat()
    } catch (e: any) { gagal(galat(e, 'Akses portal gagal dikirim.')) } finally { sedangAkses.value = false }
  }

  // NIS resmi menggantikan NIS sementara di data siswa, pendaftaran, dan keuangan (migrasi 0118); status jadi Aktif.
  const sedangResmikan = ref(false)
  async function resmikanNis(b: Baris, nis: string): Promise<boolean> {
    if (!b.studentId || !nis.trim()) { gagal('Isi NIS resmi dulu.'); return false }
    if (typeof window !== 'undefined' && !window.confirm(`Tetapkan NIS resmi ${nis.trim()} untuk ${b.r.s_nama}? NIS sementara ${b.nis} diganti di data siswa dan seluruh catatan keuangannya.`)) return false
    sedangResmikan.value = true
    try {
      await $fetch('/api/admin/spmb/flow/resmikan', { method: 'POST', body: { studentId: b.studentId, nis: nis.trim() } })
      ok(`NIS resmi ${nis.trim()} ditetapkan untuk ${b.r.s_nama}. Rombel diatur lewat Manajemen Kelas.`)
      await muat()
      admin.termuat.value = false
      admin.muat()
      return true
    } catch (e: any) { gagal(galat(e, 'NIS resmi gagal ditetapkan.')); return false } finally { sedangResmikan.value = false }
  }

  // reactive(): komponen cukup menulis flow.baris / flow.pilihWa (tanpa .value).
  return reactive({
    admin,
    // data
    siap, pesanSiap, memuat, gelombangList, templates, sets, tesMap, wawMap, alurMap, riwMap, paket, keuMap, lanjutanMap,
    records, baris, ringkas, gelDari, namaDariReg, rekomendasi, fmtWaktu: fmtWaktuFlow,
    muat, mulai, toast,
    // template WA
    tplPilihId, tplForm, tplTerpilih, pilihTpl, tplBaru, sisipTag, simpanTpl, hapusTpl,
    // penerima & kirim
    pilihWa, toggleWa, pilihCepat, estimasiWa, mengirimWa, kirimWa, tplBerubah, kirimLinkTes, linkSedangKirim, cetakKartu,
    // log & antrean WA
    logTab, logFungsi, logCari, logTemplate, logRentang, logBaris, logTotal, logRingkas, logMemuat,
    logGrup, logTemplateOpsi, logGrupTutup, logIsiBuka, logUlangId,
    muatLog, setLogTab, setLogFungsi, setLogTemplate, setLogRentang, cariLog, toggleGrupLog, toggleIsiLog, kirimUlangLog,
    // gelombang
    formGel, simpanGelombang, tayangkanGelombang, tambahGelombang,
    // bank soal
    soalBank, soalPerMapel, formSoal, imporMapel, tambahSoal, hapusSoal, hapusSemuaSoal, eksporSoal, unduhTemplateSoal, imporSoal, rincian, bukaRincian,
    // wawancara
    wawForm, wawSimpan, statusWawancara, simpanWawancara,
    // keputusan
    kepForm, lulusTes, selesaiTes, bawahBatas, putuskanTidakDiterima, batasTes, terimaSiswa, terimaSemua, sedangTerima, simpanKeputusan, yangDiputuskan, belumDikabari, kirimWaHasil, kirimWaHasilSemua,
    // penempatan + lanjutan internal
    pilihTempat, lulusList, toggleTempat, menempatkan, prosesPenempatan, sedangLanjutan, konfirmasiLanjutan,
    // pembayaran tahap awal
    tahapAwal, tahapAwalForm, sedangSimpanTahapAwal, simpanTahapAwal, sedangKirimTahapAwal, kirimTahapAwal,
    // akses portal orang tua
    sedangAkses, aksesTerkirim, belumDikirimAkses, kirimAkses,
    // keuangan & NIS resmi
    kodeTerima, paketJenjang, sedangResmikan, resmikanNis
  })
}

export type SpmbFlow = ReturnType<typeof useSpmbFlow>
