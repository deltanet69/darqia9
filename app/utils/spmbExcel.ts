import {
  SPMB_DOKUMEN_LABEL, SPMB_JURUSAN_SMK, SPMB_MINAT_SMP, SPMB_STATUS, gabungTtl, genSpmbId, jenjangKeyDari, namaJenjangPenuh, normalizeRecord, aoaSpmbLengkap,
  type SpmbAdminRecord, type SpmbJenjangKey
} from '../composables/useSpmbAdmin.ts'
import type { BarisImpor } from './keuanganExcel.ts'

// Template, ekspor, dan impor Excel data pendaftar SPMB (satu jenjang per file).
// ID SPMB kosong = pendaftar baru (ID dibuat otomatis); ID terisi = perbarui data pendaftar itu.
// Sel kosong pada baris lama tidak menghapus data yang sudah ada. Kolom "(info)" hanya untuk dibaca.
// Parser murni (tanpa XLSX) agar bisa diuji; pembacaan file ada di bacaExcelSpmb.

export const SHEET_SPMB = 'Data SPMB'
const SHEET_PETUNJUK = 'Petunjuk'

type Kunci = 'id' | 's_nama' | 's_nisn' | 's_jk' | 's_tempat' | 's_tgl' | 'jurusan' | 's_hp' | 's_email' | 's_sekolah' | 's_alsekolah'
  | 'o_nama' | 'o_hub' | 'o_nik' | 'o_hp' | 'o_email' | 'o_tempat' | 'o_tgl' | 'o_alamat' | 'metode' | 'status'
const KOLOM: Array<[string, Kunci]> = [
  ['ID SPMB', 'id'], ['Nama Siswa', 's_nama'], ['NISN', 's_nisn'], ['Jenis Kelamin (L/P)', 's_jk'],
  ['Tempat Lahir Siswa', 's_tempat'], ['Tanggal Lahir Siswa (HH/BB/TTTT)', 's_tgl'], ['Jurusan / Minat', 'jurusan'],
  ['No. HP Siswa', 's_hp'], ['Email Siswa', 's_email'], ['Asal Sekolah', 's_sekolah'], ['Alamat Sekolah Asal', 's_alsekolah'],
  ['Nama Wali', 'o_nama'], ['Hubungan Wali', 'o_hub'], ['NIK Wali', 'o_nik'], ['No. HP/WA Wali', 'o_hp'], ['Email Wali', 'o_email'],
  ['Tempat Lahir Wali', 'o_tempat'], ['Tanggal Lahir Wali (HH/BB/TTTT)', 'o_tgl'], ['Alamat Wali', 'o_alamat'],
  ['Metode Bayar', 'metode'], ['Status', 'status']
]
const INFO = ['Kelas (info)', 'NIS (info)', 'Waktu Daftar (info)']
export const HEADER_SPMB = [...KOLOM.map(k => k[0]), ...INFO]
// Kolom angka panjang yang wajib teks di Excel agar nol di depan & digit ke-16 tidak hilang.
export const KOLOM_TEKS = ['ID SPMB', 'NISN', 'No. HP Siswa', 'NIK Wali', 'No. HP/WA Wali'].map(h => HEADER_SPMB.indexOf(h))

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
const emailOk = (v: string) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)
const cariDaftar = (daftar: readonly string[], v: string) => daftar.find(x => x.toLowerCase() === v.toLowerCase()) || null

export const aoaSpmb = (records: SpmbAdminRecord[]): string[][] => [
  HEADER_SPMB,
  ...records.map(r => [
    ...KOLOM.map(([, k]) => (k === 's_tgl' || k === 'o_tgl' ? isoKeHbt(r[k]) : String(r[k] ?? ''))),
    r.kelas || '', r.nis || '', r.waktu || ''
  ])
]

export interface KonteksImporSpmb {
  key: SpmbJenjangKey
  records: SpmbAdminRecord[] // semua pendaftar (termasuk Sampah) untuk cek ID & NISN ganda
}

export function parseSpmb(aoa: unknown[][], ctx: KonteksImporSpmb): BarisImpor<SpmbAdminRecord>[] {
  const head = (aoa[0] || []).map(bersih)
  const posisi = new Map(KOLOM.map(([h, k]) => [k, head.indexOf(h)]))
  if ((posisi.get('s_nama') ?? -1) < 0 || (posisi.get('s_nisn') ?? -1) < 0) {
    throw new Error('Kolom "Nama Siswa" dan "NISN" tidak ditemukan. Gunakan template resmi.')
  }
  const perId = new Map(ctx.records.map(r => [r.id, r]))
  const idTerpakai = new Set(perId.keys())
  const nisnDipakai = new Map(ctx.records.filter(r => !r.deleted && jenjangKeyDari(r) === ctx.key).map(r => [r.s_nisn, r.id]))
  const hasil: BarisImpor<SpmbAdminRecord>[] = []

  aoa.slice(1).forEach((sel, i) => {
    const baris = i + 2
    const ambil = (k: Kunci) => { const p = posisi.get(k) ?? -1; return p < 0 ? '' : sel[p] }
    if (KOLOM.every(([, k]) => !bersih(ambil(k)))) return
    const label = bersih(ambil('s_nama')) || bersih(ambil('id')) || '(tanpa nama)'
    const gagal = (alasan: string, status: 'gagal' | 'dilewati' = 'gagal') => hasil.push({ baris, label, status, alasan, data: null })

    const id = bersih(ambil('id')).toUpperCase()
    const lama = id ? perId.get(id) : undefined
    if (id && !lama) return gagal('ID SPMB tidak ditemukan. Kosongkan kolom ID untuk pendaftar baru.')
    if (lama && jenjangKeyDari(lama) !== ctx.key) return gagal(`ID ini milik jenjang ${jenjangKeyDari(lama)}.`)
    if (lama?.deleted) return gagal('Pendaftar ini ada di Sampah. Pulihkan dulu sebelum diperbarui.')

    const r: SpmbAdminRecord = lama
      ? { ...lama }
      : normalizeRecord({ jenjang: namaJenjangPenuh(ctx.key), via: 'Manual', oleh: 'Impor Excel', status: 'Menunggu verifikasi' })
    // Sel kosong = nilai lama dipertahankan.
    const isi = (k: Exclude<Kunci, 'id'>, v: string) => { if (v) (r as unknown as Record<string, string>)[k] = v }

    for (const k of ['s_nama', 's_tempat', 's_sekolah', 's_alsekolah', 'o_nama', 'o_hub', 'o_tempat', 'o_alamat', 'metode'] as const) isi(k, bersih(ambil(k)))
    isi('s_email', bersih(ambil('s_email')).toLowerCase())
    isi('o_email', bersih(ambil('o_email')).toLowerCase())
    isi('s_nisn', digitSel(ambil('s_nisn'), 10))
    isi('o_nik', digitSel(ambil('o_nik')))
    isi('s_hp', hpSel(ambil('s_hp')))
    isi('o_hp', hpSel(ambil('o_hp')))

    const jk = bersih(ambil('s_jk'))
    if (jk) {
      if (/^l/i.test(jk)) r.s_jk = 'Laki-laki'
      else if (/^p/i.test(jk)) r.s_jk = 'Perempuan'
      else return gagal('Jenis kelamin harus L atau P.')
    }
    for (const k of ['s_tgl', 'o_tgl'] as const) {
      const t = tanggalSel(ambil(k))
      if (t === null) return gagal(`${k === 's_tgl' ? 'Tanggal lahir siswa' : 'Tanggal lahir wali'} tidak valid. Gunakan format HH/BB/TTTT.`)
      if (t) r[k] = t
    }
    const jur = bersih(ambil('jurusan'))
    if (jur) {
      const cocok = cariDaftar(ctx.key === 'SMK' ? SPMB_JURUSAN_SMK : SPMB_MINAT_SMP, jur)
      if (!cocok) return gagal(`${ctx.key === 'SMK' ? 'Jurusan' : 'Minat'} "${jur}" tidak dikenal. Tulis sesuai daftar di sheet Petunjuk.`)
      r.jurusan = cocok
    }
    const st = bersih(ambil('status'))
    if (st) {
      const cocok = cariDaftar(SPMB_STATUS, st)
      if (!cocok) return gagal(`Status "${st}" tidak dikenal.`)
      r.status = cocok as SpmbAdminRecord['status']
    }

    if (!r.s_nama) return gagal('Nama siswa wajib diisi.')
    if (!/^\d{10}$/.test(r.s_nisn)) return gagal('NISN harus tepat 10 digit angka.')
    const pemilikNisn = nisnDipakai.get(r.s_nisn)
    if (pemilikNisn !== undefined && pemilikNisn !== r.id) return gagal(`NISN ${r.s_nisn} sudah dipakai pendaftar ${pemilikNisn}.`)
    if (!r.s_jk) return gagal('Jenis kelamin wajib diisi (L/P).')
    if (ctx.key === 'SMK' && !r.jurusan) return gagal('Jurusan wajib diisi untuk SMK.')
    if (r.o_nik && !/^\d{16}$/.test(r.o_nik)) return gagal('NIK wali harus tepat 16 digit angka. Pastikan kolomnya berformat Teks.')
    if (r.s_hp && !/^08\d{7,12}$/.test(r.s_hp)) return gagal('No. HP siswa tidak valid (awali 08).')
    if (r.o_hp && !/^08\d{7,12}$/.test(r.o_hp)) return gagal('No. HP/WA wali tidak valid (awali 08).')
    if (!emailOk(r.s_email) || !emailOk(r.o_email)) return gagal('Format email tidak valid.')

    r.s_ttl = gabungTtl(r.s_tempat, r.s_tgl)
    r.o_ttl = gabungTtl(r.o_tempat, r.o_tgl)
    if (lama && KOLOM.every(([, k]) => r[k] === lama[k])) return gagal('Tidak ada perubahan.', 'dilewati')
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

/** records kosong = template kosong; terisi = ekspor data yang sekaligus bisa diedit lalu diimpor ulang. */
export async function unduhExcelSpmb(key: SpmbJenjangKey, records: SpmbAdminRecord[]) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(aoaSpmb(records))
  // Format Teks (@) untuk kolom angka panjang; template kosong disiapkan 500 baris.
  const akhir = Math.max(records.length, 500)
  for (const c of KOLOM_TEKS) {
    for (let r = 1; r <= akhir; r++) {
      const ref = XLSX.utils.encode_cell({ r, c })
      ws[ref] = { ...(ws[ref] || { t: 's', v: '' }), z: '@' }
    }
  }
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: akhir, c: HEADER_SPMB.length - 1 } })
  ws['!cols'] = HEADER_SPMB.map(h => ({ wch: Math.max(14, h.length + 2) }))
  XLSX.utils.book_append_sheet(wb, ws, SHEET_SPMB)

  const pilihan = key === 'SMK' ? SPMB_JURUSAN_SMK : SPMB_MINAT_SMP
  const petunjuk = XLSX.utils.aoa_to_sheet([
    [`Petunjuk impor data SPMB ${namaJenjangPenuh(key)}`],
    [],
    ['1. Pendaftar baru: kosongkan kolom ID SPMB. ID dibuat otomatis saat impor.'],
    ['2. Memperbarui pendaftar: biarkan ID SPMB terisi, ubah kolom yang perlu. Sel kosong tidak menghapus data lama.'],
    ['3. Wajib diisi: Nama Siswa, NISN (10 digit), Jenis Kelamin (L/P)' + (key === 'SMK' ? ', dan Jurusan.' : '.')],
    ['4. Kolom NISN, NIK, dan No. HP harus berformat Teks agar angka 0 di depan tidak hilang.'],
    ['5. Tanggal ditulis HH/BB/TTTT, misalnya 14/03/2011.'],
    ['6. Kolom bertanda (info) hanya untuk dibaca dan tidak ikut diimpor.'],
    ['7. Impor tidak mengirim notifikasi WhatsApp ke wali.'],
    [],
    [key === 'SMK' ? 'Pilihan Jurusan' : 'Pilihan Minat'],
    ...pilihan.map(p => [p]),
    [],
    ['Pilihan Status'],
    ...SPMB_STATUS.map(s => [s])
  ])
  petunjuk['!cols'] = [{ wch: 100 }]
  XLSX.utils.book_append_sheet(wb, petunjuk, SHEET_PETUNJUK)
  XLSX.writeFile(wb, `${records.length ? 'data' : 'template'}-spmb-${key.toLowerCase()}.xlsx`)
}

export interface BerkasSpmb { path: string, url: string }
const amanNama = (s: string) => {
  const t = s.replace(/[^\w .()-]+/g, '_').replace(/\s+/g, ' ').trim()
  const ext = t.match(/\.[a-z0-9]{2,5}$/i)?.[0] || ''
  return t.slice(0, t.length - ext.length).slice(0, 80).trim() + ext // potong nama saja, ekstensi tetap
}

/** Nama berkas di dalam ZIP: "dokumen/kk-foto.jpg" -> "Kartu Keluarga (KK) - foto.jpg". */
export function namaBerkasZip(pathDalamId: string): string {
  const nama = pathDalamId.split('/').pop() || pathDalamId
  const m = pathDalamId.startsWith('dokumen/') ? nama.match(/^([a-z_]+)-(.+)$/) : null
  return amanNama(m && SPMB_DOKUMEN_LABEL[m[1]] ? `${SPMB_DOKUMEN_LABEL[m[1]]} - ${m[2]}` : nama)
}

/** Ekspor lengkap: satu ZIP berisi Excel semua kolom + folder dokumen per pendaftar. Mengembalikan jumlah berkas gagal. */
export async function unduhZipSpmb(key: SpmbJenjangKey, records: SpmbAdminRecord[], berkas: BerkasSpmb[], kemajuan: (selesai: number) => void): Promise<number> {
  const mod = await import('xlsx')
  const XLSX = ('CFB' in mod && mod.CFB ? mod : (mod as unknown as { default: typeof mod }).default) // CFB hanya ada di ekspor ESM; di Node lewat default
  const zip = XLSX.CFB.utils.cfb_new()
  const ws = XLSX.utils.aoa_to_sheet(aoaSpmbLengkap(records))
  ws['!cols'] = (aoaSpmbLengkap([])[0] || []).map(h => ({ wch: Math.max(14, String(h).length + 2) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data Lengkap')
  const nama = `spmb-${key.toLowerCase()}-lengkap`
  XLSX.CFB.utils.cfb_add(zip, `${nama}.xlsx`, new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })))

  const folder = new Map(records.map(r => [r.id, amanNama(`${r.id} - ${r.s_nama}`)]))
  let selesai = 0
  let gagal = 0
  const antre = berkas.filter(b => folder.has(b.path.split('/')[0]))
  // 6 unduhan paralel: cukup cepat tanpa membanjiri koneksi sekolah.
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let b = antre.shift(); b; b = antre.shift()) {
      try {
        const res = await fetch(b.url)
        if (!res.ok) throw new Error(String(res.status))
        const [id, ...sisa] = b.path.split('/')
        XLSX.CFB.utils.cfb_add(zip, `dokumen/${folder.get(id)}/${namaBerkasZip(sisa.join('/'))}`, new Uint8Array(await res.arrayBuffer()))
      } catch { gagal++ }
      kemajuan(++selesai)
    }
  }))
  const isi = XLSX.CFB.write(zip, { fileType: 'zip', type: 'array' }) as unknown as ArrayLike<number>
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([new Uint8Array(isi)], { type: 'application/zip' }))
  a.download = `${nama}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return gagal
}
