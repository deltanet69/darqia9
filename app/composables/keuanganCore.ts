// Logika murni Keuangan Sekolah Darqia 9 — tanpa dependensi UI/Supabase.
// Prinsip data (satu-satunya aturan, dipakai semua tampilan):
//   Total Tagihan = Nominal Master (Kode Keuangan) + Biaya Tambahan per siswa
//   Total Dibayar = selalu dihitung dari Riwayat Pembayaran (view keuangan_rekap)
//   Status diturunkan dari angka — tidak pernah diketik manual.
// Konsep FLAT: nominal per tingkat ditetapkan manajemen lewat Kode Keuangan
// berdasarkan tahun masuk; NIS adalah ID pembayaran resmi siswa sampai lulus.
// WATERFALL (meeting manajemen 4 Nov 2026): pembayaran menempel ke SISWA,
// bukan ke tingkat/paket — uang yang masuk dialokasikan berurutan menutup
// tagihan Tingkat 1, lalu 2, lalu 3, lalu Akhir. Kelebihan di atas seluruh
// tagihan menjadi SALDO yang siap menutup tagihan tahun berikutnya begitu
// tagihan itu dirilis (Release Tagihan). Kolom tingkat pada pembayaran lama
// hanya anotasi historis; alokasi selalu dihitung ulang dari total.

export type Grade = 'SMK' | 'SMP'

export interface PaketKeuangan {
  kode: string
  nama: string
  grade: Grade
  nominal: [number, number, number, number] // indeks 0..3 = Tingkat 1..Akhir
  aktif: boolean
}

export interface SiswaInduk {
  nis: string
  nisn: string
  nama: string
  grade: Grade
  kelas: string
  angkatan: number
  status: string // Aktif / Lulus / Pindah / Nonaktif
  hpWali: string
}

export interface PenetapanSiswa {
  nis: string
  grade: Grade
  kode: string
  tambahan: [number, number, number, number]
}

// Rekap agregat per siswa. terarah = uang yang kasir arahkan ke satu tingkat
// (item bertingkat); selain itu (data lama) dialirkan waterfall ke sisa tagihan.
export interface RekapBayar { nis: string, tingkat?: number | null, dibayar: number, terarah?: boolean }

// Satu baris rincian keterangan dalam satu pembayaran (model LIST —
// meeting 4 Nov 2026: satu pembayaran boleh berisi banyak keterangan,
// masing-masing dengan nominalnya sendiri).
export interface ItemBayar { keterangan: string, nominal: number, tingkat?: number | null }

export interface Pembayaran {
  id?: string
  no: string // nomor kwitansi otomatis (KEU-...)
  noInvoice?: string | null // nomor pembukuan manual admin/TU, cth 01/01/12/2026
  nis: string
  grade: Grade
  tingkat: number | null // null = pembayaran waterfall (mengalir); angka = anotasi historis data lama
  nominal: number
  keterangan: string // ringkasan keterangan (gabungan item)
  items?: ItemBayar[]
  metode: 'Tunai' | 'Transfer' | 'QRIS'
  petugas: string
  tanggal: string // display dd MMM yyyy
  tanggalISO: string // yyyy-mm-dd
  cutoff: string | null // kode cut-off bila sudah terkunci
}

export interface Cutoff {
  id?: string
  kode: string
  grade: Grade
  dari: string
  sampai: string
  dariISO: string
  sampaiISO: string
  hari: number
  trx: number
  total: number
  oleh: string
  bukti: boolean // centang lama; status tampil ditentukan buktiPath (berkas asli)
  buktiPath?: string // path berkas bukti serah terima di bucket privat keuangan-bukti
  buktiNama?: string
  buktiPada?: string // ISO waktu unggah
  jumlahSetor?: number | null // uang tunai fisik yang benar-benar diserahkan (Release cut-off)
}

// Status bukti serah terima cut-off: berkas asli > centang lama tanpa berkas > belum.
export const statusBuktiSerah = (c: Pick<Cutoff, 'bukti' | 'buktiPath'>): 'berkas' | 'tercatat' | 'belum' =>
  c.buktiPath ? 'berkas' : c.bukti ? 'tercatat' : 'belum'

// Berkas bukti yang diterima: foto tanda terima/slip setor atau PDF, maks 10 MB.
export const MAKS_BUKTI_SERAH = 10 * 1024 * 1024
export const berkasBuktiSerahValid = (f: { type: string, size: number }): string =>
  !/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(f.type)
    ? 'Berkas bukti harus foto (JPG/PNG/WebP) atau PDF.'
    : f.size > MAKS_BUKTI_SERAH ? 'Berkas bukti maksimal 10 MB.' : ''

// Path storage bukti: <id cut-off>/<waktu>-<nama aman>. Nama asli disimpan terpisah.
export const pathBuktiSerah = (cutoffId: string, namaBerkas: string, waktu: number): string => {
  const aman = namaBerkas.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'bukti'
  return `${cutoffId}/${waktu}-${aman}`
}

export interface RincianTingkat {
  master: number
  tambahan: number
  total: number
  bayar: number
  sisa: number
  persen: number
}

export interface HitunganSiswa {
  per: RincianTingkat[]
  total: number
  bayar: number // teralokasi ke tagihan (<= total tagihan)
  totalBayar: number // seluruh uang masuk dari riwayat (mentah)
  saldo: number // kelebihan di atas total tagihan — mengalir ke tahun berikutnya
  sisa: number
  persen: number
}

export const LABEL_TINGKAT: Record<Grade, string[]> = {
  SMK: ['Kelas X', 'Kelas XI', 'Kelas XII', 'Tingkat Akhir'],
  SMP: ['Kelas VII', 'Kelas VIII', 'Kelas IX', 'Tingkat Akhir']
}
export const TINGKAT_SINGKAT = ['Tk. 1', 'Tk. 2', 'Tk. 3', 'Tk. Akhir']
export const METODE_BAYAR = ['Tunai', 'Transfer', 'QRIS'] as const

// Keterangan pembayaran resmi — TANPA Tabungan (perintah pemilik: Keuangan
// hanya satu menu, tidak ada tabungan dan lainnya).
export const KETERANGAN_AWAL = [
  'SPP', 'Buku 1 Tahun', 'Kegiatan 1 Tahun', 'Kegiatan Akhir Tahun',
  'OSIS 1 Tahun', 'Praktik 1 Tahun', 'Siswa Baru Tahap 1', 'Siswa Baru Tahap 2'
]

export const rp = (n: number): string => 'Rp ' + Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
export const persenTeks = (p: number): string => p.toFixed(2).replace('.', ',') + '%'
export const inisialNama = (nama: string): string => nama.split(' ').filter(Boolean).slice(0, 2).map(k => k[0]).join('').toUpperCase()

// Label kelas untuk kartu identitas & form pembayaran (anti salah input):
// calon SPMB belum punya rombel, jadi jangan tampil "Kelas Siswa SPMB".
// ringkas = untuk chip/strip; tanpa ringkas calon diberi keterangan rombel.
export const labelKelasSiswa = (s: Pick<SiswaInduk, 'kelas' | 'status'>, ringkas = false): string => {
  const kelas = (s.kelas || '').trim()
  if (s.status === 'Calon Siswa' || kelas === 'Siswa SPMB') return ringkas ? 'Calon Siswa SPMB' : 'Calon Siswa SPMB (belum ada rombel)'
  if (!kelas || kelas === 'Tanpa Kelas') return 'Belum ada rombel'
  if (/^alumni/i.test(kelas)) return kelas
  return `Kelas ${kelas}`
}

// URL foto siswa untuk staf (folder foto per NIS; calon SPMB jatuh ke pas
// foto dokumen pendaftaran di server). Gagal muat -> pemanggil tampil inisial.
export const urlFotoSiswa = (nis: string): string => `/api/kartu/foto/${encodeURIComponent(nis)}`

export const totalPaket = (p: PaketKeuangan): number => p.nominal.reduce((a, b) => a + b, 0)

// Alokasi waterfall: total uang masuk dituang berurutan ke daftar tagihan
// (indeks 0 dulu). Mengembalikan jatah per tingkat + saldo sisa tuangan.
export function alokasiWaterfall(tagihanPer: readonly number[], totalBayar: number): { per: number[], saldo: number } {
  let sisaTuangan = Math.max(0, totalBayar)
  const per = tagihanPer.map(t => {
    const jatah = Math.min(Math.max(0, t), sisaTuangan)
    sisaTuangan -= jatah
    return jatah
  })
  return { per, saldo: sisaTuangan }
}

export function hitungSiswa(paket: PaketKeuangan | undefined, tambahan: readonly number[], rekap: RekapBayar[]): HitunganSiswa {
  const totals = [0, 1, 2, 3].map(t => (paket ? paket.nominal[t] : 0) + (tambahan[t] || 0))
  const totalBayar = rekap.reduce((a, r) => a + (r.dibayar || 0), 0)
  // Uang yang diarahkan kasir ke tingkat tertentu menutup tingkat itu lebih dulu (maks. sebesar tagihannya);
  // sisanya (data lama tanpa tingkat + kelebihan) dialirkan waterfall ke sisa tagihan.
  const terarah = [0, 0, 0, 0]
  let lepas = 0
  for (const r of rekap) {
    if (r.terarah && r.tingkat !== null && r.tingkat !== undefined) terarah[r.tingkat] += r.dibayar || 0
    else lepas += r.dibayar || 0
  }
  const bayarTerarah = totals.map((t, i) => Math.min(terarah[i], Math.max(0, t)))
  const kelebihan = terarah.reduce((a, v, i) => a + v - bayarTerarah[i], 0)
  const alokasi = alokasiWaterfall(totals.map((t, i) => Math.max(0, t) - bayarTerarah[i]), lepas + kelebihan)
  const per: RincianTingkat[] = [0, 1, 2, 3].map(t => {
    const total = totals[t]
    const bayar = bayarTerarah[t] + alokasi.per[t]
    const sisa = Math.max(0, total - bayar)
    return { master: paket ? paket.nominal[t] : 0, tambahan: tambahan[t] || 0, total, bayar, sisa, persen: total > 0 ? Math.min(100, bayar / total * 100) : 0 }
  })
  const total = per.reduce((a, v) => a + v.total, 0)
  const bayar = per.reduce((a, v) => a + v.bayar, 0)
  return { per, total, bayar, totalBayar, saldo: alokasi.saldo, sisa: Math.max(0, total - bayar), persen: total > 0 ? Math.min(100, bayar / total * 100) : 0 }
}

// Ringkasan keterangan header dari daftar item (disimpan di kolom keterangan
// pembayaran agar daftar & kwitansi tetap terbaca tanpa memuat item).
export const ringkasKeterangan = (items: ItemBayar[], grade?: Grade): string => {
  const nama = items.map(i => namaItem(i, grade)).filter(Boolean)
  if (!nama.length) return ''
  return nama.length === 1 ? nama[0] : `${nama[0]} +${nama.length - 1} keterangan lain`
}

// Jejak audit ubah pembayaran untuk Log Aktivitas (detail maks 300 karakter):
// hanya field yang berubah, format lama→baru, ditutup alasan perubahan.
// Siapa & kapan dicatat Log Aktivitas (aktor + waktu) — sejajar soft delete.
// No. Kwitansi yang tampil = nomor manual staff (tersimpan di kolom warisan
// no_invoice); kosong -> nomor otomatis sistem. Satu nomor di semua permukaan.
export const noKwitansiTampil = (b: Pick<Pembayaran, 'no' | 'noInvoice'>): string => b.noInvoice?.trim() || b.no

export const jejakUbahBayar = (
  lama: Pembayaran,
  baru: { items: ItemBayar[], metode: Pembayaran['metode'], tanggalISO: string, noKwitansi: string },
  alasan: string
): string => {
  const teksItem = (items: ItemBayar[]) => items
    .map(i => `${i.keterangan.trim()}${i.tingkat !== null && i.tingkat !== undefined ? ' ' + TINGKAT_SINGKAT[i.tingkat] : ''} ${rp(i.nominal)}`)
    .join(', ')
  const itemLama = lama.items?.length ? lama.items : [{ keterangan: lama.keterangan, nominal: lama.nominal, tingkat: lama.tingkat }]
  const nominalBaru = baru.items.reduce((a, i) => a + i.nominal, 0)
  const ubah: string[] = []
  if (nominalBaru !== lama.nominal) ubah.push(`nominal ${rp(lama.nominal)}→${rp(nominalBaru)}`)
  if (teksItem(itemLama) !== teksItem(baru.items)) ubah.push(`item [${teksItem(itemLama)}]→[${teksItem(baru.items)}]`)
  if (baru.metode !== lama.metode) ubah.push(`metode ${lama.metode}→${baru.metode}`)
  if (baru.tanggalISO !== lama.tanggalISO) ubah.push(`tanggal ${lama.tanggalISO}→${baru.tanggalISO}`)
  if ((baru.noKwitansi.trim() || '-') !== (lama.noInvoice || '-')) ubah.push(`kwitansi ${lama.noInvoice || '-'}→${baru.noKwitansi.trim() || '-'}`)
  const kepala = `${lama.no} NIS ${lama.nis} | ${ubah.length ? ubah.join('; ') : 'tanpa perubahan nilai'} | alasan: `
  // Diff didahulukan; alasan dipotong bila perlu agar muat 300 karakter.
  return (kepala + alasan.trim()).slice(0, 300)
}

// Nama pembayaran lengkap: jenis + tingkat yang dipilih kasir (cth: "SPP - Kelas X").
export const namaItem = (it: ItemBayar, grade?: Grade): string => {
  const jenis = it.keterangan.trim()
  const tingkat = grade && it.tingkat !== null && it.tingkat !== undefined ? LABEL_TINGKAT[grade][it.tingkat] : ''
  return tingkat && jenis ? `${jenis} - ${tingkat}` : jenis
}

// Tingkat tujuan satu transaksi: dari item bertingkat; data lama tanpa tingkat tampil "Waterfall".
export const aliranBayar = (b: Pick<Pembayaran, 'grade' | 'tingkat' | 'items'>): string => {
  const tujuan = [...new Set((b.items || []).map(i => i.tingkat).filter((t): t is number => t !== null && t !== undefined))].sort()
  return tujuan.length ? tujuan.map(t => LABEL_TINGKAT[b.grade][t]).join(', ') : labelAliran(b.tingkat)
}

// Label aliran pembayaran: waterfall untuk pembayaran baru, tingkat historis
// untuk data lama.
export const labelAliran = (tingkat: number | null | undefined): string =>
  tingkat === null || tingkat === undefined ? 'Waterfall' : TINGKAT_SINGKAT[tingkat]

export type StatusBayar = 'Lunas' | 'Kurang' | 'Belum Bayar'
export const statusDari = (h: HitunganSiswa): StatusBayar => h.total > 0 && h.sisa <= 0 ? 'Lunas' : h.bayar > 0 ? 'Kurang' : 'Belum Bayar'

// Administrasi Tahap 1 Siswa SPMB = tagihan Tingkat 1 (nominal_1 + tambahan_1). Lunas membuka penuh Portal Orang Tua.
export const statusTahap1 = (t: Pick<RincianTingkat, 'total' | 'bayar' | 'sisa'> | undefined): StatusBayar =>
  t && t.total > 0 && t.sisa <= 0 ? 'Lunas' : t && t.bayar > 0 ? 'Kurang' : 'Belum Bayar'

export const SATUAN_TERBILANG = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']
export function terbilang(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n < 12) return SATUAN_TERBILANG[n]
  if (n < 20) return terbilang(n - 10) + ' belas'
  if (n < 100) return terbilang(Math.floor(n / 10)) + ' puluh ' + terbilang(n % 10)
  if (n < 200) return 'seratus ' + terbilang(n - 100)
  if (n < 1000) return terbilang(Math.floor(n / 100)) + ' ratus ' + terbilang(n % 100)
  if (n < 2000) return 'seribu ' + terbilang(n - 1000)
  if (n < 1000000) return terbilang(Math.floor(n / 1000)) + ' ribu ' + terbilang(n % 1000)
  if (n < 1000000000) return terbilang(Math.floor(n / 1000000)) + ' juta ' + terbilang(n % 1000000)
  if (n < 1000000000000) return terbilang(Math.floor(n / 1000000000)) + ' miliar ' + terbilang(n % 1000000000)
  return terbilang(Math.floor(n / 1000000000000)) + ' triliun ' + terbilang(n % 1000000000000)
}
export const terbilangRupiah = (n: number): string => {
  const t = terbilang(n).replace(/\s+/g, ' ').trim()
  return (t ? t[0].toUpperCase() + t.slice(1) : 'Nol') + ' Rupiah'
}

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export const formatTanggal = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${String(d).padStart(2, '0')} ${BULAN_ID[(m || 1) - 1]} ${y}`
}
export const formatTanggalPanjang = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number)
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
  return `${d} ${bulan[(m || 1) - 1]} ${y}`
}
export const selisihHari = (dariISO: string, sampaiISO: string): number =>
  Math.round((new Date(sampaiISO + 'T00:00:00').getTime() - new Date(dariISO + 'T00:00:00').getTime()) / 86400000) + 1

// --- Overview kepsek: pemasukan hari ini & minggu ini (Senin–Minggu) ---
const isoDariDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const NAMA_HARI_ID = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
export function rentangMingguIni(hariIniISO: string): { seninISO: string, mingguISO: string, hariISO: string[] } {
  const d = new Date(hariIniISO + 'T00:00:00')
  const senin = new Date(d)
  senin.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  const hariISO = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(senin)
    t.setDate(senin.getDate() + i)
    return isoDariDate(t)
  })
  return { seninISO: hariISO[0], mingguISO: hariISO[6], hariISO }
}

export interface RingkasMasuk { total: number, trx: number, tunai: number, transfer: number, qris: number }
const kosongMasuk = (): RingkasMasuk => ({ total: 0, trx: 0, tunai: 0, transfer: 0, qris: 0 })
export function ringkasPemasukan(
  rows: Array<{ tanggalISO: string, metode: string, nominal: number }>,
  hariIniISO: string
): { hariIni: RingkasMasuk, mingguIni: RingkasMasuk, perHari: Array<RingkasMasuk & { iso: string, namaHari: string }> } {
  const { hariISO } = rentangMingguIni(hariIniISO)
  const perHari = hariISO.map((iso, i) => ({ ...kosongMasuk(), iso, namaHari: NAMA_HARI_ID[i] }))
  const mingguIni = kosongMasuk()
  for (const b of rows) {
    const idx = hariISO.indexOf(b.tanggalISO)
    if (idx < 0) continue
    for (const r of [perHari[idx], mingguIni]) {
      r.total += b.nominal; r.trx++
      if (b.metode === 'Tunai') r.tunai += b.nominal
      else if (b.metode === 'Transfer') r.transfer += b.nominal
      else if (b.metode === 'QRIS') r.qris += b.nominal
    }
  }
  const h = perHari[hariISO.indexOf(hariIniISO)]
  const hariIni: RingkasMasuk = h ? { total: h.total, trx: h.trx, tunai: h.tunai, transfer: h.transfer, qris: h.qris } : kosongMasuk()
  return { hariIni, mingguIni, perHari }
}

// Saring + urut daftar siswa keuangan (murni, dipakai daftar & uji).
export interface BarisSiswa extends SiswaInduk {
  kode: string
  tambahan: [number, number, number, number]
  hitung: HitunganSiswa
  statusBayar: StatusBayar
}
export function saringSiswa(baris: BarisSiswa[], f: { cari?: string, kelas?: string, status?: string, urut?: string }): BarisSiswa[] {
  let list = baris.slice()
  if (f.cari) {
    const q = f.cari.toLowerCase()
    list = list.filter(s => s.nis.toLowerCase().includes(q) || s.nama.toLowerCase().includes(q))
  }
  if (f.kelas) list = list.filter(s => s.kelas === f.kelas)
  if (f.status) list = list.filter(s => s.statusBayar === f.status)
  const urut = f.urut || 'sisa'
  list.sort((a, b) => urut === 'nama' ? a.nama.localeCompare(b.nama)
    : urut === 'nis' ? a.nis.localeCompare(b.nis)
    : urut === 'progress' ? a.hitung.persen - b.hitung.persen
    : b.hitung.sisa - a.hitung.sisa)
  return list
}

// Potong daftar menjadi satu halaman (murni — pagination Data Keuangan).
export interface Halaman<T> { rows: T[], halaman: number, totalHalaman: number, total: number, dari: number, sampai: number }
export function potongHalaman<T>(items: T[], halaman: number, perHalaman: number): Halaman<T> {
  const total = items.length
  const totalHalaman = Math.max(1, Math.ceil(total / Math.max(1, perHalaman)))
  const h = Math.min(Math.max(1, Math.floor(halaman) || 1), totalHalaman)
  const mulai = (h - 1) * perHalaman
  const rows = items.slice(mulai, mulai + perHalaman)
  return { rows, halaman: h, totalHalaman, total, dari: total ? mulai + 1 : 0, sampai: mulai + rows.length }
}

// Nomor halaman ringkas untuk pager: jendela maks 5 di sekitar halaman aktif,
// selalu menempel ke tepi daftar (1..totalHalaman).
export function nomorHalaman(halaman: number, totalHalaman: number): number[] {
  const total = Math.max(1, totalHalaman)
  const aktif = Math.min(Math.max(1, halaman), total)
  let awal = Math.max(1, Math.min(aktif - 2, total - 4))
  const hasil: number[] = []
  for (let i = awal; i <= Math.min(total, awal + 4); i++) hasil.push(i)
  return hasil
}

export function rekapPerKelas(baris: BarisSiswa[]): Array<{ kelas: string, siswa: number, tagihan: number, dibayar: number, sisa: number }> {
  const peta = new Map<string, { kelas: string, siswa: number, tagihan: number, dibayar: number, sisa: number }>()
  for (const s of baris) {
    const r = peta.get(s.kelas) || { kelas: s.kelas, siswa: 0, tagihan: 0, dibayar: 0, sisa: 0 }
    r.siswa++; r.tagihan += s.hitung.total; r.dibayar += s.hitung.bayar; r.sisa += s.hitung.sisa
    peta.set(s.kelas, r)
  }
  return [...peta.values()].sort((a, b) => a.kelas.localeCompare(b.kelas))
}

// ===== Data contoh lokal =====
// Dipakai HANYA saat migrasi 0026 belum dijalankan (mode contoh lokal, ada
// banner penanda di halaman). Angka contoh SMK berasal dari aplikasi lama
// milik sekolah (screenshot pemilik); SMP diberi paket contoh berlabel jelas.
// Begitu migrasi jalan, data asli dari tabel students yang dipakai.
export const PAKET_CONTOH: PaketKeuangan[] = [
  { kode: 'khllBv', nama: 'Keuangan Alumni 2526-1', grade: 'SMK', nominal: [7680000, 6400000, 9500000, 0], aktif: true },
  { kode: 'R-2627', nama: 'Siswa Reguler', grade: 'SMK', nominal: [7625000, 5300000, 5300000, 0], aktif: true },
  { kode: 'SSK-2627', nama: 'Siswa SSK', grade: 'SMK', nominal: [2500000, 5300000, 5300000, 0], aktif: true },
  { kode: 'BB-2627', nama: 'Siswa Beasiswa Berprestasi', grade: 'SMK', nominal: [5975000, 4100000, 4100000, 0], aktif: true },
  { kode: 'BP-2627', nama: 'Siswa Beasiswa Penuh', grade: 'SMK', nominal: [2987500, 4100000, 4100000, 0], aktif: false },
  { kode: '0b5Eef', nama: 'Reguler - XII - Angkatan 10', grade: 'SMK', nominal: [8180000, 6400000, 6400000, 2500000], aktif: true },
  { kode: 'TK-2627-1', nama: 'Siswa Tinggal Kelas', grade: 'SMK', nominal: [14650000, 0, 0, 0], aktif: true },
  { kode: 'SMP-R27', nama: 'Siswa Reguler (contoh SMP)', grade: 'SMP', nominal: [4200000, 3600000, 3600000, 0], aktif: true },
  { kode: 'SMP-B27', nama: 'Siswa Beasiswa (contoh SMP)', grade: 'SMP', nominal: [2100000, 2600000, 2600000, 0], aktif: true }
]

export const SISWA_CONTOH: SiswaInduk[] = [
  { nis: '2324090134', nisn: '0081788947', nama: 'Anisa Febryanti', grade: 'SMK', kelas: 'Alumni - AKL', angkatan: 2023, status: 'Lulus', hpWali: '0812-3456-7890' },
  { nis: '2324090138', nisn: '0081788951', nama: 'Bulan Kaiza Haris', grade: 'SMK', kelas: 'Alumni - AKL', angkatan: 2023, status: 'Lulus', hpWali: '0813-2211-4455' },
  { nis: '2324090145', nisn: '0081788960', nama: 'Cindy', grade: 'SMK', kelas: 'Alumni - AKL', angkatan: 2023, status: 'Lulus', hpWali: '0813-9988-7766' },
  { nis: '242510115', nisn: '0099887766', nama: 'Syaddad Fuadi', grade: 'SMK', kelas: 'XII TSM', angkatan: 2024, status: 'Aktif', hpWali: '0857-1122-3344' },
  { nis: '2526011067', nisn: '0102030405', nama: 'Khumaira', grade: 'SMK', kelas: 'XI TKJ 1', angkatan: 2025, status: 'Aktif', hpWali: '0821-6677-8899' },
  { nis: '26270120040', nisn: '0111222333', nama: "Afra Na'ilah", grade: 'SMK', kelas: 'X AK', angkatan: 2026, status: 'Aktif', hpWali: '0812-9090-8080' },
  { nis: '26270120100', nisn: '0111222444', nama: 'Aidina Nur Albania', grade: 'SMK', kelas: 'X AK', angkatan: 2026, status: 'Aktif', hpWali: '0813-7070-6060' },
  { nis: '26270120097', nisn: '0111222555', nama: 'Annisa Ayumi', grade: 'SMK', kelas: 'X AK', angkatan: 2026, status: 'Aktif', hpWali: '0852-5050-4040' },
  { nis: '26270120123', nisn: '0111222666', nama: 'Annisa Zefanya Subarkah', grade: 'SMK', kelas: 'X AK', angkatan: 2026, status: 'Aktif', hpWali: '0819-3030-2020' },
  { nis: '26270120031', nisn: '0111222777', nama: 'Aliyatul Sadiyah', grade: 'SMK', kelas: 'X AK', angkatan: 2026, status: 'Aktif', hpWali: '0822-1010-9090' },
  { nis: '2627011001', nisn: '0203040506', nama: 'Contoh: Nadia Putri', grade: 'SMP', kelas: 'VII. A', angkatan: 2026, status: 'Aktif', hpWali: '0812-1111-2222' },
  { nis: '2627011002', nisn: '0203040507', nama: 'Contoh: Rafif Ahmad', grade: 'SMP', kelas: 'VII. A', angkatan: 2026, status: 'Aktif', hpWali: '0813-3333-4444' },
  { nis: '2526011003', nisn: '0203040508', nama: 'Contoh: Salsa Nabila', grade: 'SMP', kelas: 'VIII. B', angkatan: 2025, status: 'Aktif', hpWali: '0857-5555-6666' },
  { nis: '2425101004', nisn: '0203040509', nama: 'Contoh: Dimas Prasetyo', grade: 'SMP', kelas: 'IX. A', angkatan: 2024, status: 'Aktif', hpWali: '0821-7777-8888' }
]

export const PENETAPAN_CONTOH: PenetapanSiswa[] = [
  { nis: '2324090134', grade: 'SMK', kode: 'khllBv', tambahan: [0, 0, 0, 0] },
  { nis: '2324090138', grade: 'SMK', kode: 'khllBv', tambahan: [0, 0, 0, 0] },
  { nis: '2324090145', grade: 'SMK', kode: 'khllBv', tambahan: [0, 0, 0, 0] },
  { nis: '242510115', grade: 'SMK', kode: '0b5Eef', tambahan: [0, 0, 0, 0] },
  { nis: '2526011067', grade: 'SMK', kode: 'R-2627', tambahan: [0, 0, 0, 0] },
  { nis: '26270120040', grade: 'SMK', kode: 'R-2627', tambahan: [0, 0, 0, 0] },
  { nis: '26270120100', grade: 'SMK', kode: 'R-2627', tambahan: [0, 0, 0, 0] },
  { nis: '26270120097', grade: 'SMK', kode: 'SSK-2627', tambahan: [0, 0, 0, 0] },
  { nis: '26270120123', grade: 'SMK', kode: 'SSK-2627', tambahan: [150000, 0, 0, 0] },
  { nis: '26270120031', grade: 'SMK', kode: 'R-2627', tambahan: [0, 0, 0, 0] },
  { nis: '2627011001', grade: 'SMP', kode: 'SMP-R27', tambahan: [0, 0, 0, 0] },
  { nis: '2627011002', grade: 'SMP', kode: 'SMP-R27', tambahan: [0, 0, 0, 0] },
  { nis: '2526011003', grade: 'SMP', kode: 'SMP-B27', tambahan: [0, 0, 0, 0] },
  { nis: '2425101004', grade: 'SMP', kode: 'SMP-R27', tambahan: [0, 0, 0, 0] }
]

export const BAYAR_CONTOH: Pembayaran[] = [
  { no: 'MIG-2324090134-K1', nis: '2324090134', grade: 'SMK', tingkat: 0, nominal: 2325000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'MIG-2324090134-K2', nis: '2324090134', grade: 'SMK', tingkat: 1, nominal: 925000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'MIG-2324090134-K3', nis: '2324090134', grade: 'SMK', tingkat: 2, nominal: 4325000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'MIG-2324090138-K1', nis: '2324090138', grade: 'SMK', tingkat: 0, nominal: 7680000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'MIG-2324090138-K2', nis: '2324090138', grade: 'SMK', tingkat: 1, nominal: 6400000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'MIG-2324090138-K3', nis: '2324090138', grade: 'SMK', tingkat: 2, nominal: 9500000, keterangan: 'Migrasi Data Lama', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '29 Jul 2026', tanggalISO: '2026-07-29', cutoff: '15–18 Sep 2026' },
  { no: 'KEU-2026-0091', nis: '2526011067', grade: 'SMK', tingkat: 0, nominal: 500000, keterangan: 'SPP', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '28 Okt 2026', tanggalISO: '2026-10-28', cutoff: null },
  { no: 'KEU-2026-0092', nis: '242510115', grade: 'SMK', tingkat: 2, nominal: 750000, keterangan: 'SPP', metode: 'Transfer', petugas: 'Anis Azyzy, S.T', tanggal: '03 Nov 2026', tanggalISO: '2026-11-03', cutoff: null },
  { no: 'KEU-2026-0093', nis: '26270120040', grade: 'SMK', tingkat: 0, nominal: 500000, keterangan: 'SPP', metode: 'QRIS', petugas: 'Anis Azyzy, S.T', tanggal: '03 Nov 2026', tanggalISO: '2026-11-03', cutoff: null },
  { no: 'KEU-2026-0094', nis: '2627011001', grade: 'SMP', tingkat: 0, nominal: 1000000, keterangan: 'SPP', metode: 'Tunai', petugas: 'Anis Azyzy, S.T', tanggal: '02 Nov 2026', tanggalISO: '2026-11-02', cutoff: null }
]

export const CUTOFF_CONTOH: Cutoff[] = [
  { kode: 'CUT-2026-003', grade: 'SMK', dari: '15 Sep 2026', sampai: '18 Sep 2026', dariISO: '2026-09-15', sampaiISO: '2026-09-18', hari: 4, trx: 40, total: 32400000, oleh: 'Mia Akmalia', bukti: false },
  { kode: 'CUT-2026-002', grade: 'SMK', dari: '07 Sep 2026', sampai: '14 Sep 2026', dariISO: '2026-09-07', sampaiISO: '2026-09-14', hari: 8, trx: 107, total: 118575000, oleh: 'Mia Akmalia', bukti: false },
  { kode: 'CUT-2026-001', grade: 'SMK', dari: '04 Sep 2026', sampai: '05 Sep 2026', dariISO: '2026-09-04', sampaiISO: '2026-09-05', hari: 2, trx: 22, total: 24130000, oleh: 'Administrator', bukti: true }
]
