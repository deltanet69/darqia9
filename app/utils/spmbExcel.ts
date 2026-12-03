import {
  SPMB_DOKUMEN_LABEL, SPMB_DOKUMEN_URUTAN, SPMB_JURUSAN_SMK, SPMB_MINAT_SMP, SPMB_STATUS, alamatOrtu, fmtWaktuSpmb, gabungTtl,
  genSpmbId, jenjangKeyDari, namaJenjangPenuh, normalizeRecord, pekerjaanOrtu, recordKeRow,
  type SpmbAdminRecord, type SpmbJenjangKey
} from '../composables/useSpmbAdmin.ts'
import type { BarisImpor } from './keuanganExcel.ts'

// Satu file Excel untuk template, ekspor, dan impor pendaftar SPMB (satu jenjang per file).
// Baris 1 = judul bagian (Pendaftaran, Data Siswa, Sekolah Asal, Data Ayah/Ibu/Wali, Dokumen, Info Sistem),
// baris 2 = nama kolom, data mulai baris 3. ID SPMB kosong = pendaftar baru; ID terisi = perbarui pendaftar itu.
// Hanya sel yang berubah dari data lama yang diterapkan; sel kosong tidak menghapus apa pun.
// Dokumen berupa tautan ke server (tidak diimpor). Parser murni agar bisa diuji; baca/tulis file di bacaExcelSpmb/unduhExcelSpmb.

export const SHEET_SPMB = 'Data SPMB'
const SHEET_PETUNJUK = 'Petunjuk'
const BARIS_DATA = 2 // indeks baris pertama data (0 = bagian, 1 = nama kolom)

type Jenis = 'id' | 'teks' | 'nisn' | 'nik' | 'digit' | 'hp' | 'tgl' | 'email' | 'jk' | 'angka' | 'jurusan' | 'status' | 'peran' | 'walisumber' | 'tautan' | 'info'
interface Kolom { bagian: string, judul: string, kunci: string, jenis: Jenis }
type Peran = 'ayah' | 'ibu' | 'wali'
type Ortu = Record<string, unknown>
type Rec = SpmbAdminRecord & Record<string, unknown>

const PERAN: Peran[] = ['ayah', 'ibu', 'wali']
const LABEL_PERAN: Record<Peran, string> = { ayah: 'Ayah', ibu: 'Ibu', wali: 'Wali' }
const LABEL_WALI: Record<string, string> = { ayah: 'Sama dengan Ayah', ibu: 'Sama dengan Ibu', lain: 'Orang lain' }
const WILAYAH = ['provinsi', 'kabupaten_kota', 'kecamatan', 'desa_kelurahan', 'kode_pos']
const KOLOM_ORTU: Array<[string, string, Jenis]> = [
  ['nama', 'Nama Lengkap', 'teks'], ['nik', 'NIK', 'nik'], ['no_kk', 'No. KK', 'nik'], ['tempat_lahir', 'Tempat Lahir', 'teks'],
  ['tgl_lahir', 'Tanggal Lahir (HH/BB/TTTT)', 'tgl'], ['wa', 'No. HP/WA', 'hp'], ['email', 'Email', 'email'],
  ['pendidikan', 'Pendidikan Terakhir', 'teks'], ['pekerjaan', 'Pekerjaan', 'teks'], ['penghasilan', 'Penghasilan per Bulan', 'teks'],
  ['alamat', 'Alamat Lengkap', 'teks']
]
const k = (bagian: string, judul: string, kunci: string, jenis: Jenis): Kolom => ({ bagian, judul, kunci, jenis })

export const KOLOM: Kolom[] = [
  k('PENDAFTARAN', 'ID SPMB', 'id', 'id'),
  k('PENDAFTARAN', 'Jurusan / Minat', 'jurusan', 'jurusan'),
  k('PENDAFTARAN', 'Status', 'status', 'status'),
  k('PENDAFTARAN', 'Metode Bayar', 'metode', 'teks'),
  k('PENDAFTARAN', 'Notifikasi WA ke (Ayah/Ibu/Wali)', 'notif_ke', 'peran'),
  k('DATA SISWA', 'Nama Lengkap', 's_nama', 'teks'),
  k('DATA SISWA', 'NISN', 's_nisn', 'nisn'),
  k('DATA SISWA', 'NIK', 's_nik', 'nik'),
  k('DATA SISWA', 'Jenis Kelamin (L/P)', 's_jk', 'jk'),
  k('DATA SISWA', 'Tempat Lahir', 's_tempat', 'teks'),
  k('DATA SISWA', 'Tanggal Lahir (HH/BB/TTTT)', 's_tgl', 'tgl'),
  k('DATA SISWA', 'Agama', 's_agama', 'teks'),
  k('DATA SISWA', 'Status Anak', 's_status_anak', 'teks'),
  k('DATA SISWA', 'Anak Ke', 's_anak_ke', 'angka'),
  k('DATA SISWA', 'Jumlah Saudara', 's_jml_saudara', 'angka'),
  k('DATA SISWA', 'Ukuran Baju', 's_ukuran_baju', 'teks'),
  k('DATA SISWA', 'No. HP', 's_hp', 'hp'),
  k('DATA SISWA', 'Email', 's_email', 'email'),
  k('SEKOLAH ASAL', 'Nama Sekolah', 'sek.nama', 'teks'),
  k('SEKOLAH ASAL', 'NPSN', 'sek.npsn', 'digit'),
  k('SEKOLAH ASAL', 'NSM', 'sek.nsm', 'digit'),
  k('SEKOLAH ASAL', 'Alamat Sekolah', 'sek.alamat', 'teks'),
  ...KOLOM_ORTU.map(([f, j, t]) => k('DATA AYAH', j, `ayah.${f}`, t)),
  ...KOLOM_ORTU.map(([f, j, t]) => k('DATA IBU', j, `ibu.${f}`, t)),
  k('DATA WALI', 'Wali Siswa (Ayah/Ibu/Orang lain)', 'wali_sumber', 'walisumber'),
  ...KOLOM_ORTU.map(([f, j, t]) => k('DATA WALI', j, `wali.${f}`, t)),
  k('DOKUMEN (TAUTAN)', 'Bukti Pembayaran', 'dok.bukti', 'tautan'),
  ...SPMB_DOKUMEN_URUTAN.map(d => k('DOKUMEN (TAUTAN)', SPMB_DOKUMEN_LABEL[d] || d, `dok.${d}`, 'tautan')),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Sumber', 'via', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Diinput Oleh', 'oleh', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Waktu Daftar', 'waktu', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Gelombang', 'gelombang', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Keputusan Tes', 'keputusan_tes', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'Kelas', 'kelas', 'info'),
  k('INFO SISTEM (TIDAK DIIMPOR)', 'NIS', 'nis', 'info')
]
const DIIMPOR = (c: Kolom) => c.jenis !== 'tautan' && c.jenis !== 'info'
// Kolom angka panjang yang wajib berformat Teks di Excel agar nol depan & digit ke-16 tidak hilang.
const JENIS_TEKS: Jenis[] = ['id', 'nisn', 'nik', 'digit', 'hp']

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
const bersih = (v: unknown) => String(v ?? '').trim()
const pad2 = (n: number) => String(n).padStart(2, '0')
const isoKeHbt = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso)

/** Sel tanggal: serial Excel, HH/BB/TTTT, TTTT-BB-HH, atau "14 Maret 2011". Kosong = ''; tidak valid = null. */
export function tanggalSel(v: unknown): string | null {
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 1) return null
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
  }
  const t = bersih(v).toLowerCase()
  if (!t) return ''
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  let [th, bl, hr] = m ? [+m[1], +m[2], +m[3]] : [0, 0, 0]
  if (!m && (m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [hr, bl, th] = [+m[1], +m[2], +m[3]]
  if (!m && (m = t.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/))) [hr, bl, th] = [+m[1], BULAN.indexOf(m[2]) + 1, +m[3]]
  if (!m || bl < 1 || bl > 12 || hr < 1 || hr > 31) return null
  const d = new Date(Date.UTC(th, bl - 1, hr))
  return d.getUTCDate() === hr ? `${th}-${pad2(bl)}-${pad2(hr)}` : null
}

// Angka yang diketik tanpa format teks: NISN kehilangan nol depan, HP kehilangan 0 di awal.
const digitSel = (v: unknown, panjang = 0) => {
  if (typeof v !== 'number') return bersih(v).replace(/[\s.-]/g, '')
  const d = String(Math.round(v))
  // Hanya sel angka yang dipulihkan; maksimal 2 nol depan yang hilang (NISN umumnya diawali 00).
  return panjang && d.length >= panjang - 2 && d.length < panjang ? d.padStart(panjang, '0') : d
}
const hpSel = (v: unknown) => {
  const d = digitSel(v).replace(/^\+?62/, '0')
  return /^8\d/.test(d) ? `0${d}` : d
}
const cariDaftar = (daftar: readonly string[], v: string) => daftar.find(x => x.toLowerCase() === v.toLowerCase()) || null
const peranDariHub = (hub: unknown): Peran => (/ayah/i.test(String(hub)) ? 'ayah' : /ibu/i.test(String(hub)) ? 'ibu' : 'wali')
const adaIsi = (o: unknown): o is Ortu => !!o && typeof o === 'object' && Object.values(o).some(v => v !== null && v !== '')

/** Data ayah/ibu/wali; pendaftaran lama tanpa kolom ini memakai penerima notifikasi (o_*) / orang tua kandung (ot_*). */
function ortuDari(r: Rec, p: Peran): Ortu | null {
  if (adaIsi(r[p])) return r[p] as Ortu
  if (p === 'wali' && (r.wali_sumber === 'ayah' || r.wali_sumber === 'ibu')) return null
  for (const x of ['o', 'ot']) {
    const hub = r[`${x}_hub`]
    if (!r[`${x}_nama`] || peranDariHub(hub) !== p) continue
    return {
      nama: r[`${x}_nama`], hubungan: hub, nik: r[`${x}_nik`], tempat_lahir: r[`${x}_tempat`], tgl_lahir: r[`${x}_tgl`],
      email: r[`${x}_email`] === '-' ? '' : r[`${x}_email`], wa: r[`${x}_hp`], alamat: r[`${x}_alamat`]
    }
  }
  return null
}

/** Nilai kanonis satu kolom dari record (untuk ekspor & deteksi perubahan saat impor). */
function nilai(r: Rec, c: Kolom): string {
  const [awal, f] = c.kunci.split('.')
  if (awal === 'sek') {
    const s = (r.sekolah_asal || {}) as Ortu
    if (f === 'nama') return bersih(s.nama || r.s_sekolah)
    if (f === 'alamat') return bersih(r.s_alsekolah || alamatOrtu(s))
    return bersih(s[f])
  }
  if (awal === 'ayah' || awal === 'ibu' || awal === 'wali') {
    const o = ortuDari(r, awal)
    if (!o) return ''
    if (f === 'alamat') return bersih(alamatOrtu(o))
    if (f === 'pekerjaan') return bersih(pekerjaanOrtu(o))
    return bersih(o[f])
  }
  if (awal === 'dok') return f === 'bukti' ? bersih(r.bukti_path) : bersih(r.dokumen?.[f])
  if (c.kunci === 'notif_ke') return r.notif_ke || (r.o_nama ? peranDariHub(r.o_hub) : '')
  if (c.kunci === 'wali_sumber') return r.wali_sumber || ''
  if (c.kunci === 'waktu') return fmtWaktuSpmb(r.waktu)
  return bersih(r[c.kunci])
}

/** Sel Excel -> nilai kanonis, atau { galat }. */
function bacaSel(v: unknown, c: Kolom, key: SpmbJenjangKey): { nilai: string } | { galat: string } {
  const t = bersih(v)
  switch (c.jenis) {
    case 'id': return { nilai: t.toUpperCase() }
    case 'nisn': { const d = digitSel(v, 10); return /^\d{10}$/.test(d) ? { nilai: d } : { galat: 'harus tepat 10 digit angka' } }
    case 'nik': { const d = digitSel(v); return /^\d{16}$/.test(d) ? { nilai: d } : { galat: 'harus tepat 16 digit angka (format kolom Teks)' } }
    case 'digit': { const d = digitSel(v); return /^\d+$/.test(d) ? { nilai: d } : { galat: 'hanya boleh angka' } }
    case 'hp': { const d = hpSel(v); return /^08\d{7,12}$/.test(d) ? { nilai: d } : { galat: 'tidak valid (awali 08)' } }
    case 'tgl': { const d = tanggalSel(v); return d ? { nilai: d } : { galat: 'tidak valid, gunakan HH/BB/TTTT' } }
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) ? { nilai: t.toLowerCase() } : { galat: 'format email tidak valid' }
    case 'jk': return /^l/i.test(t) ? { nilai: 'Laki-laki' } : /^p/i.test(t) ? { nilai: 'Perempuan' } : { galat: 'isi L atau P' }
    case 'angka': return /^\d{1,2}$/.test(t) ? { nilai: String(+t) } : { galat: 'harus angka' }
    case 'jurusan': {
      const x = cariDaftar(key === 'SMK' ? SPMB_JURUSAN_SMK : SPMB_MINAT_SMP, t)
      return x ? { nilai: x } : { galat: `"${t}" tidak dikenal, tulis sesuai sheet Petunjuk` }
    }
    case 'status': { const x = cariDaftar(SPMB_STATUS, t); return x ? { nilai: x } : { galat: `"${t}" tidak dikenal` } }
    case 'peran': { const x = /^a/i.test(t) ? 'ayah' : /^i/i.test(t) ? 'ibu' : /^w/i.test(t) ? 'wali' : ''; return x ? { nilai: x } : { galat: 'isi Ayah, Ibu, atau Wali' } }
    case 'walisumber': {
      const x = /ayah/i.test(t) ? 'ayah' : /ibu/i.test(t) ? 'ibu' : /lain|orang|wali/i.test(t) ? 'lain' : ''
      return x ? { nilai: x } : { galat: 'isi Sama dengan Ayah, Sama dengan Ibu, atau Orang lain' }
    }
    default: return { nilai: t }
  }
}

/** Terapkan satu nilai kolom ke record (record & objek di dalamnya sudah salinan). */
function terapkan(r: Rec, c: Kolom, v: string) {
  const [awal, f] = c.kunci.split('.')
  if (awal === 'sek') {
    const s = { ...((r.sekolah_asal || {}) as Ortu) }
    if (f === 'alamat') {
      r.s_alsekolah = v
      s.alamat_jalan = v
      for (const w of WILAYAH) s[w] = null // alamat satu baris menggantikan rincian wilayah
    } else {
      s[f] = v
      if (f === 'nama') r.s_sekolah = v
    }
    r.sekolah_asal = s
  } else if (awal === 'ayah' || awal === 'ibu' || awal === 'wali') {
    const o: Ortu = { hubungan: LABEL_PERAN[awal], ...(ortuDari(r, awal) || {}) }
    if (f === 'alamat') for (const w of WILAYAH) o[w] = ''
    if (f === 'pekerjaan') {
      const lain = v.match(/^lainnya:\s*(.+)$/i)
      o.pekerjaan = lain ? 'Pekerja Lainnya' : v
      o.pekerjaan_lain = lain ? lain[1] : null
    } else o[f] = v
    r[awal] = o
    if (awal === 'wali' && r.wali_sumber !== 'ayah' && r.wali_sumber !== 'ibu') r.wali_sumber = 'lain'
  } else if (c.jenis === 'angka') r[c.kunci] = Number(v)
  else r[c.kunci] = v
}

// Penerima notifikasi WA (o_*) mengikuti orang tua yang dipilih, sama dengan formulir publik.
function aturPenerima(r: Rec) {
  const ada = (p: Peran) => !!ortuDari(r, p)?.wa
  const p = (r.notif_ke as Peran) || PERAN.find(ada) || ''
  if (!p) return
  const sumber = p === 'wali' && (r.wali_sumber === 'ayah' || r.wali_sumber === 'ibu') ? r.wali_sumber as Peran : p
  const o = ortuDari(r, sumber)
  if (!o) return
  Object.assign(r, {
    notif_ke: p, o_nama: bersih(o.nama), o_hub: bersih(o.hubungan) || LABEL_PERAN[p], o_nik: bersih(o.nik), o_hp: bersih(o.wa),
    o_email: bersih(o.email) || '-', o_tempat: bersih(o.tempat_lahir), o_tgl: bersih(o.tgl_lahir), o_alamat: alamatOrtu(o)
  })
  r.o_ttl = gabungTtl(r.o_tempat, r.o_tgl)
}

/** Baris database untuk upsert impor: kolom inti + formulir lengkap (siswa, sekolah asal, ayah/ibu/wali). */
export const rowImporSpmb = (r: SpmbAdminRecord) => ({
  ...recordKeRow(r),
  s_nik: r.s_nik || null, s_status_anak: r.s_status_anak || null, s_anak_ke: r.s_anak_ke ?? null, s_jml_saudara: r.s_jml_saudara ?? null,
  s_agama: r.s_agama || null, s_ukuran_baju: r.s_ukuran_baju || null, sekolah_asal: r.sekolah_asal ?? null,
  ayah: r.ayah ?? null, ibu: r.ibu ?? null, wali: r.wali ?? null, wali_sumber: r.wali_sumber || null, notif_ke: r.notif_ke || null
})

/** Baris tampilan Excel per record (tanggal HH/BB/TTTT, pilihan berlabel); kolom tautan berisi path berkas. */
const tampil = (r: Rec, c: Kolom): string => {
  const v = nilai(r, c)
  if (c.jenis === 'tgl') return isoKeHbt(v)
  if (c.jenis === 'peran') return LABEL_PERAN[v as Peran] || v
  if (c.jenis === 'walisumber') return LABEL_WALI[v] || v
  return v
}
export const aoaSpmb = (records: SpmbAdminRecord[]): string[][] => [
  KOLOM.map(c => c.bagian),
  KOLOM.map(c => c.judul),
  ...records.map(r => KOLOM.map(c => tampil(r as Rec, c)))
]

export interface KonteksImporSpmb {
  key: SpmbJenjangKey
  records: SpmbAdminRecord[] // semua pendaftar (termasuk Sampah) untuk cek ID & NISN ganda
}

export function parseSpmb(aoa: unknown[][], ctx: KonteksImporSpmb): BarisImpor<SpmbAdminRecord>[] {
  // Judul bagian hanya ada di sel pertama tiap gabungan sel: isi ke kanan.
  let bagian = ''
  const bag = (aoa[0] || []).map(v => (bagian = bersih(v) || bagian))
  const judul = (aoa[1] || []).map(bersih)
  const posisi = new Map(KOLOM.map(c => [c.kunci, judul.findIndex((j, i) => j === c.judul && bag[i] === c.bagian)]))
  if ((posisi.get('s_nama') ?? -1) < 0 || (posisi.get('s_nisn') ?? -1) < 0) {
    throw new Error('Kolom DATA SISWA (Nama Lengkap, NISN) tidak ditemukan. Gunakan template resmi terbaru.')
  }
  const perId = new Map(ctx.records.map(r => [r.id, r]))
  const idTerpakai = new Set(perId.keys())
  const nisnDipakai = new Map(ctx.records.filter(r => !r.deleted && jenjangKeyDari(r) === ctx.key).map(r => [r.s_nisn, r.id]))
  const hasil: BarisImpor<SpmbAdminRecord>[] = []

  aoa.slice(BARIS_DATA).forEach((sel, i) => {
    const baris = i + BARIS_DATA + 1
    const ambil = (c: Kolom) => { const p = posisi.get(c.kunci) ?? -1; return p < 0 ? '' : sel[p] }
    const isi = KOLOM.filter(DIIMPOR).filter(c => bersih(ambil(c)))
    if (!isi.length) return
    const id = bersih(ambil(KOLOM[0]!)).toUpperCase()
    const label = bersih(ambil(KOLOM.find(c => c.kunci === 's_nama')!)) || id || '(tanpa nama)'
    const gagal = (alasan: string, status: 'gagal' | 'dilewati' = 'gagal') => hasil.push({ baris, label, status, alasan, data: null })

    const lama = id ? perId.get(id) as Rec | undefined : undefined
    if (id && !lama) return gagal('ID SPMB tidak ditemukan. Kosongkan kolom ID untuk pendaftar baru.')
    if (lama && jenjangKeyDari(lama) !== ctx.key) return gagal(`ID ini milik jenjang ${jenjangKeyDari(lama)}.`)
    if (lama?.deleted) return gagal('Pendaftar ini ada di Sampah. Pulihkan dulu sebelum diperbarui.')

    const r = (lama ? { ...lama } : normalizeRecord({ jenjang: namaJenjangPenuh(ctx.key), via: 'Manual', oleh: 'Impor Excel', status: 'Menunggu verifikasi' })) as Rec
    let berubah = false
    let ortuBerubah = !lama
    for (const c of isi) {
      if (c.kunci === 'id') continue
      const b = bacaSel(ambil(c), c, ctx.key)
      if ('galat' in b) return gagal(`${c.bagian} · ${c.judul}: ${b.galat}.`)
      if (b.nilai === nilai(r, c)) continue
      terapkan(r, c, b.nilai)
      berubah = true
      if (/^(ayah|ibu|wali)/.test(c.kunci) || c.kunci === 'notif_ke') ortuBerubah = true
    }
    if (lama && !berubah) return gagal('Tidak ada perubahan.', 'dilewati')

    if (!r.s_nama) return gagal('Nama lengkap siswa wajib diisi.')
    if (!/^\d{10}$/.test(r.s_nisn)) return gagal('NISN wajib diisi, tepat 10 digit angka.')
    const pemilik = nisnDipakai.get(r.s_nisn)
    if (pemilik !== undefined && pemilik !== r.id) return gagal(`NISN ${r.s_nisn} sudah dipakai pendaftar ${pemilik}.`)
    if (!r.s_jk) return gagal('Jenis kelamin wajib diisi (L/P).')
    if (ctx.key === 'SMK' && !r.jurusan) return gagal('Jurusan wajib diisi untuk SMK.')

    if (ortuBerubah) aturPenerima(r)
    r.s_ttl = gabungTtl(r.s_tempat, r.s_tgl)
    if (!lama) {
      r.id = genSpmbId(ctx.key, idTerpakai)
      idTerpakai.add(r.id)
    }
    nisnDipakai.set(r.s_nisn, r.id)
    hasil.push({ baris, label: `${r.s_nama} (${lama ? r.id : 'baru'})`, status: 'siap', alasan: '', data: r, baru: !lama })
  })
  return hasil
}

export async function bacaExcelSpmb(file: File, ctx: KonteksImporSpmb): Promise<BarisImpor<SpmbAdminRecord>[]> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Gunakan file Excel berformat .xlsx dari template.')
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[SHEET_SPMB]
  if (!ws) throw new Error(`Sheet "${SHEET_SPMB}" tidak ditemukan. Gunakan template resmi.`)
  return parseSpmb(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' }), ctx)
}

/**
 * records kosong = template kosong; terisi = ekspor lengkap yang sekaligus bisa diedit lalu diimpor ulang.
 * asal = origin portal admin; tautan dokumen membuka /api/admin/spmb/bukti (wajib login staf di browser).
 */
export async function unduhExcelSpmb(key: SpmbJenjangKey, records: SpmbAdminRecord[], asal: string) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const aoa = aoaSpmb(records)
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  const akhir = Math.max(records.length + BARIS_DATA - 1, 500)
  KOLOM.forEach((c, col) => {
    for (let r = BARIS_DATA; r <= akhir; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: col })
      const sel = ws[ref]
      if (c.jenis === 'tautan') {
        if (sel?.v) ws[ref] = { t: 's', v: 'Lihat / Unduh', l: { Target: `${asal}/api/admin/spmb/bukti?path=${encodeURIComponent(String(sel.v))}`, Tooltip: String(sel.v).split('/').pop() } }
      } else if (JENIS_TEKS.includes(c.jenis)) ws[ref] = { ...(sel || { t: 's', v: '' }), z: '@' }
    }
  })
  // Gabungkan sel judul bagian di baris 1.
  ws['!merges'] = []
  KOLOM.forEach((c, i) => {
    if (i > 0 && KOLOM[i - 1]!.bagian === c.bagian) return
    let j = i
    while (KOLOM[j + 1]?.bagian === c.bagian) j++
    if (j > i) ws['!merges']!.push({ s: { r: 0, c: i }, e: { r: 0, c: j } })
  })
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: akhir, c: KOLOM.length - 1 } })
  ws['!cols'] = KOLOM.map(c => ({ wch: c.jenis === 'tautan' ? 15 : Math.max(14, c.judul.length + 2) }))
  XLSX.utils.book_append_sheet(wb, ws, SHEET_SPMB)

  const pilihan = key === 'SMK' ? SPMB_JURUSAN_SMK : SPMB_MINAT_SMP
  const petunjuk = XLSX.utils.aoa_to_sheet([
    [`Petunjuk impor data SPMB ${namaJenjangPenuh(key)}`],
    [],
    ['1. Data diisi mulai baris 3. Baris 1 adalah judul bagian, baris 2 nama kolom. Jangan ubah kedua baris ini.'],
    ['2. Pendaftar baru: kosongkan kolom ID SPMB. ID dibuat otomatis saat impor.'],
    ['3. Memperbarui pendaftar: biarkan ID SPMB terisi, ubah kolom yang perlu. Sel kosong tidak menghapus data lama.'],
    ['4. Wajib diisi: Nama Lengkap, NISN (10 digit), Jenis Kelamin (L/P)' + (key === 'SMK' ? ', dan Jurusan.' : '.')],
    ['5. Kolom NISN, NIK, No. KK, NPSN, dan No. HP harus berformat Teks agar angka 0 di depan tidak hilang.'],
    ['6. Tanggal ditulis HH/BB/TTTT, misalnya 14/03/2011.'],
    ['7. Notifikasi WA dikirim ke nomor orang tua yang dipilih di kolom "Notifikasi WA ke". Impor sendiri tidak mengirim WhatsApp.'],
    ['8. Kolom DOKUMEN berisi tautan berkas di server. Tautan hanya terbuka bila Anda sedang masuk ke Portal Admin di browser yang sama.'],
    ['9. Kolom DOKUMEN dan INFO SISTEM tidak ikut diimpor.'],
    [],
    [key === 'SMK' ? 'Pilihan Jurusan' : 'Pilihan Minat'],
    ...pilihan.map(p => [p]),
    [],
    ['Pilihan Status'],
    ...SPMB_STATUS.map(s => [s]),
    [],
    ['Pilihan Wali Siswa'],
    ...Object.values(LABEL_WALI).map(s => [s])
  ])
  petunjuk['!cols'] = [{ wch: 110 }]
  XLSX.utils.book_append_sheet(wb, petunjuk, SHEET_PETUNJUK)
  XLSX.writeFile(wb, `${records.length ? 'data' : 'template'}-spmb-${key.toLowerCase()}.xlsx`)
}
