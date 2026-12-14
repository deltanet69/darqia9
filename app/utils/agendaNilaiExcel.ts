// Template & impor nilai Agenda Mengajar (Tugas, PTS, PAS) lewat Excel.
// Parser murni (tanpa XLSX) agar bisa diuji; baca/tulis file ada di fungsi bawah
// dengan dynamic import xlsx, jadi library hanya dimuat saat tombol diklik.
// Aturan aman: sel kosong = tidak diubah (tidak pernah menghapus nilai),
// nilai wajib bilangan bulat 0-100, file kelas/mapel/semester lain ditolak.

export interface BukuNilaiExcel {
  kelas_nama: string
  mapel_nama: string
  semester: number
  tahun_ajaran: string
  guru_nama: string
}
export interface SiswaNilaiExcel {
  id: string
  nis: string | null
  nisn: string
  name: string
}
export interface NilaiAdaExcel {
  siswa_id: string
  jenis: string
  nomor: number | null
  nilai: string
  nilai_awal?: string | null
}
export type JenisNilaiExcel = 'tugas' | 'pts' | 'pas'
export interface PerubahanNilai {
  siswa_id: string
  nama: string
  jenis: JenisNilaiExcel
  nomor: number | null
  label: string
  lama: string
  baru: string
  nilai_awal: string | null
}
export interface GalatImporNilai {
  baris: number
  pesan: string
}
export interface HasilImporNilai {
  perubahan: PerubahanNilai[]
  sama: number
  kosong: number
  galat: GalatImporNilai[]
  siswaTerbaca: number
  tugasTerbesar: number
}

export const SHEET_NILAI = 'Nilai'
export const TUGAS_MAKS = 20

type Sel = string | number

const bersih = (v: unknown) => String(v ?? '').trim()
const normal = (v: unknown) => bersih(v).toLowerCase().replace(/\s+/g, ' ')
// Kunci identitas: NISN/No. Induk yang diketik Excel sebagai angka bisa kehilangan nol di depan.
const kunciId = (v: unknown) => {
  const teks = typeof v === 'number' && Number.isInteger(v) ? String(v) : bersih(v)
  return teks.replace(/[^0-9a-z]/gi, '').toUpperCase().replace(/^0+(?=\d)/, '')
}
const sanitasiNamaFile = (v: string) => v.replace(/[^0-9a-z]+/gi, '-').replace(/^-+|-+$/g, '') || 'Nilai'

export const namaFileTemplateNilai = (buku: BukuNilaiExcel) =>
  `Nilai-${sanitasiNamaFile(buku.mapel_nama)}-${sanitasiNamaFile(buku.kelas_nama)}-Semester-${buku.semester}.xlsx`

export const jumlahKolomTugas = (nilai: NilaiAdaExcel[], diminta = 5) =>
  Math.min(TUGAS_MAKS, Math.max(5, diminta, ...nilai.filter(n => n.jenis === 'tugas').map(n => n.nomor ?? 0)))

const kunciNilai = (siswaId: string, jenis: string, nomor: number | null) => `${siswaId}:${jenis}:${nomor ?? ''}`

export const aoaTemplateNilai = (
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilai: NilaiAdaExcel[],
  jumlahTugas = 5
): Sel[][] => {
  const kolomTugas = jumlahKolomTugas(nilai, jumlahTugas)
  const ada = new Map(nilai.map(n => [kunciNilai(n.siswa_id, n.jenis, n.nomor), n.nilai]))
  const selNilai = (siswaId: string, jenis: JenisNilaiExcel, nomor: number | null): Sel => {
    const v = ada.get(kunciNilai(siswaId, jenis, nomor))
    const angka = v === undefined || v === '' ? NaN : Number(v)
    return Number.isFinite(angka) ? angka : ''
  }
  return [
    ['DARQIA ATTAQWA'],
    ['Template Nilai Agenda Mengajar'],
    ['Isi nilai pada kolom berwarna kuning. Sel kosong berarti tidak diubah.'],
    [],
    ['Kelas', '', buku.kelas_nama],
    ['Mata Pelajaran', '', buku.mapel_nama],
    ['Semester', '', `${buku.semester} (${buku.semester === 1 ? 'Ganjil' : 'Genap'})`],
    ['Tahun Ajaran', '', buku.tahun_ajaran],
    ['Guru', '', buku.guru_nama],
    [],
    ['No', 'NISN', 'No. Induk', 'Nama Siswa',
      ...Array.from({ length: kolomTugas }, (_, i) => `Tugas ${i + 1}`), 'PTS', 'PAS'],
    ...siswa.map((s, i) => [
      i + 1,
      s.nisn || '',
      s.nis || '',
      s.name,
      ...Array.from({ length: kolomTugas }, (_, t) => selNilai(s.id, 'tugas', t + 1)),
      selNilai(s.id, 'pts', null),
      selNilai(s.id, 'pas', null)
    ])
  ]
}

export const aoaPetunjukNilai = (buku: BukuNilaiExcel): Sel[][] => [
  ['Petunjuk Template Nilai Agenda Mengajar'],
  [`Kelas ${buku.kelas_nama} · ${buku.mapel_nama} · Semester ${buku.semester} · Tahun Ajaran ${buku.tahun_ajaran}`],
  [],
  [1, 'Isi nilai pada kolom berwarna kuning (Tugas), biru muda (PTS), dan hijau muda (PAS). Nilai yang sudah ada di aplikasi sudah terisi, tinggal dilengkapi atau dikoreksi.'],
  [2, 'Nilai wajib bilangan bulat 0 sampai 100. Excel akan menolak nilai di luar rentang itu.'],
  [3, 'Sel kosong berarti tidak diubah. Mengosongkan sel tidak menghapus nilai yang sudah ada di aplikasi.'],
  [4, 'Jangan mengubah NISN dan No. Induk, keduanya dipakai mencocokkan siswa. Urutan baris boleh berubah.'],
  [5, 'Boleh menambah kolom Tugas 6, Tugas 7, dan seterusnya sampai Tugas 20, sesudah kolom tugas terakhir dan sebelum PTS.'],
  [6, 'Jangan mengubah keterangan Kelas, Mata Pelajaran, Semester, dan Tahun Ajaran di bagian atas sheet Nilai. File untuk kelas atau mata pelajaran lain akan ditolak saat diimpor.'],
  [7, 'Sesudah diisi, simpan file ini lalu unggah lewat tombol Impor Nilai Excel di Agenda Mengajar. Periksa pratinjau perubahannya, baru tekan Simpan.']
]

// Nilai sel Excel: kosong/- = tidak diubah, bilangan bulat 0-100 = nilai, selain itu galat.
const bacaNilaiSel = (v: unknown): { kosong: true } | { kosong: false, nilai: number } | { galat: string } => {
  if (v === null || v === undefined) return { kosong: true }
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) return { galat: `nilai ${v} bukan bilangan bulat` }
    if (v < 0 || v > 100) return { galat: `nilai ${v} di luar rentang 0-100` }
    return { kosong: false, nilai: v }
  }
  const teks = bersih(v)
  if (!teks || teks === '-') return { kosong: true }
  if (!/^\d+$/.test(teks)) return { galat: `nilai "${teks}" bukan bilangan bulat 0-100` }
  const angka = Number(teks)
  if (angka > 100) return { galat: `nilai ${angka} di luar rentang 0-100` }
  return { kosong: false, nilai: angka }
}

export const parseNilaiExcel = (
  aoa: unknown[][],
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilaiAda: NilaiAdaExcel[]
): HasilImporNilai => {
  const barisHeader = aoa.findIndex(row => {
    const sel = row.map(normal)
    return sel.includes('nisn') && sel.some(c => c.startsWith('nama'))
  })
  if (barisHeader === -1) {
    throw new Error('Baris judul tabel (NISN, Nama Siswa, Tugas, PTS, PAS) tidak ditemukan. Gunakan template resmi dari tombol Unduh Template Nilai.')
  }

  // Metadata di atas tabel wajib cocok dengan buku yang sedang dibuka.
  const meta = new Map<string, string>()
  for (const row of aoa.slice(0, barisHeader)) {
    const label = normal(row[0])
    // Nilai metadata ada di kolom B pada template lama, kolom C (gabungan sel) pada template baru.
    const nilaiMeta = row.slice(1).map(bersih).find(Boolean) || ''
    if (label && nilaiMeta) meta.set(label, nilaiMeta)
  }
  const metaKelas = meta.get('kelas') || ''
  const metaMapel = meta.get('mata pelajaran') || meta.get('mapel') || ''
  const metaSemester = Number.parseInt(meta.get('semester') || '', 10)
  const metaTahun = meta.get('tahun ajaran') || ''
  if (normal(metaKelas) !== normal(buku.kelas_nama)
    || normal(metaMapel) !== normal(buku.mapel_nama)
    || metaSemester !== buku.semester
    || (metaTahun && normal(metaTahun) !== normal(buku.tahun_ajaran))) {
    throw new Error(
      `File ini untuk ${metaKelas || '?'} · ${metaMapel || '?'} · Semester ${Number.isNaN(metaSemester) ? '?' : metaSemester}`
      + `${metaTahun ? ` · ${metaTahun}` : ''}, sedangkan buku yang dibuka ${buku.kelas_nama} · ${buku.mapel_nama}`
      + ` · Semester ${buku.semester} · ${buku.tahun_ajaran}. Impor dibatalkan, tidak ada nilai yang diubah.`
    )
  }

  const header = (aoa[barisHeader] || []).map(normal)
  const kolom = (nama: string[]) => header.findIndex(c => nama.includes(c))
  const kolNisn = kolom(['nisn'])
  const kolInduk = kolom(['no. induk', 'no induk', 'nis', 'no. induk siswa'])
  const kolNama = header.findIndex(c => c.startsWith('nama'))
  const kolNilai: Array<{ index: number, jenis: JenisNilaiExcel, nomor: number | null, label: string }> = []
  const galat: GalatImporNilai[] = []
  const tugasTerlihat = new Set<number>()
  header.forEach((c, index) => {
    const tugas = c.match(/^tugas\s*(\d+)$/)
    if (tugas) {
      const nomor = Number(tugas[1])
      if (nomor < 1 || nomor > TUGAS_MAKS) {
        galat.push({ baris: barisHeader + 1, pesan: `Kolom Tugas ${nomor} di luar batas Tugas 1-${TUGAS_MAKS}, kolom diabaikan.` })
      } else if (tugasTerlihat.has(nomor)) {
        galat.push({ baris: barisHeader + 1, pesan: `Kolom Tugas ${nomor} ganda, kolom kedua diabaikan.` })
      } else {
        tugasTerlihat.add(nomor)
        kolNilai.push({ index, jenis: 'tugas', nomor, label: `Tugas ${nomor}` })
      }
    } else if (c === 'pts' || c === 'pas') {
      kolNilai.push({ index, jenis: c, nomor: null, label: c.toUpperCase() })
    }
  })
  if (!kolNilai.length) throw new Error('Kolom Tugas, PTS, atau PAS tidak ditemukan di file ini. Gunakan template resmi.')

  const perNisn = new Map(siswa.filter(s => kunciId(s.nisn)).map(s => [kunciId(s.nisn), s]))
  const perInduk = new Map(siswa.filter(s => kunciId(s.nis)).map(s => [kunciId(s.nis), s]))
  const ada = new Map(nilaiAda.map(n => [kunciNilai(n.siswa_id, n.jenis, n.nomor), n]))

  const perubahan: PerubahanNilai[] = []
  const siswaTerlihat = new Set<string>()
  let sama = 0
  let kosong = 0
  let siswaTerbaca = 0

  aoa.slice(barisHeader + 1).forEach((row, i) => {
    const baris = barisHeader + i + 2
    const nisn = kolNisn >= 0 ? kunciId(row[kolNisn]) : ''
    const induk = kolInduk >= 0 ? kunciId(row[kolInduk]) : ''
    const namaSel = kolNama >= 0 ? bersih(row[kolNama]) : ''
    const adaIsiNilai = kolNilai.some(k => bersih(row[k.index]) !== '')
    if (!nisn && !induk && !namaSel && !adaIsiNilai) return

    const murid = (nisn && perNisn.get(nisn)) || (induk && perInduk.get(induk)) || null
    if (!murid) {
      galat.push({ baris, pesan: `Siswa ${namaSel || nisn || induk || '(tanpa identitas)'} tidak ditemukan di kelas ${buku.kelas_nama}, baris dilewati.` })
      return
    }
    if (siswaTerlihat.has(murid.id)) {
      galat.push({ baris, pesan: `Siswa ${murid.name} muncul lebih dari sekali, baris ganda dilewati.` })
      return
    }
    siswaTerlihat.add(murid.id)
    siswaTerbaca++

    for (const k of kolNilai) {
      const hasil = bacaNilaiSel(row[k.index])
      if ('galat' in hasil) {
        galat.push({ baris, pesan: `${murid.name} · ${k.label}: ${hasil.galat}, sel dilewati.` })
        continue
      }
      if (hasil.kosong) { kosong++; continue }
      const lamaRow = ada.get(kunciNilai(murid.id, k.jenis, k.nomor))
      const lama = lamaRow?.nilai ?? ''
      if (lama !== '' && Number(lama) === hasil.nilai) { sama++; continue }
      perubahan.push({
        siswa_id: murid.id,
        nama: murid.name,
        jenis: k.jenis,
        nomor: k.nomor,
        label: k.label,
        lama,
        baru: String(hasil.nilai),
        nilai_awal: lamaRow?.nilai_awal ?? null
      })
    }
  })

  return {
    perubahan,
    sama,
    kosong,
    galat,
    siswaTerbaca,
    tugasTerbesar: Math.max(0, ...tugasTerlihat)
  }
}

export async function bacaExcelNilai(
  file: File,
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilaiAda: NilaiAdaExcel[]
): Promise<HasilImporNilai> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Gunakan file Excel berformat .xlsx dari template.')
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const sheet = wb.Sheets[SHEET_NILAI] || wb.Sheets[wb.SheetNames[0] || '']
  if (!sheet) throw new Error('File Excel ini kosong. Gunakan template resmi dari tombol Unduh Template Nilai.')
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
  return parseNilaiExcel(aoa, buku, siswa, nilaiAda)
}

// ===== Tampilan template (styling OOXML) =====
// SheetJS edisi komunitas tidak menulis style sel, jadi paket .xlsx hasil
// generate dirapikan ulang di sini: styles.xml + XML kedua sheet diganti
// versi bergaya (header navy, kolom isian kuning, border, freeze panes,
// validasi 0-100, print setup), sisanya tetap paket bawaan SheetJS.
const escXml = (v: unknown) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
const hurufKolom = (index: number) => {
  let s = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
const BARIS_HEADER_NILAI = 11

const stylesTemplateXml = () => {
  const font = (sz: number, warna: string, bold = false, italic = false) =>
    `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}<sz val="${sz}"/><color rgb="FF${warna}"/><name val="Calibri"/><family val="2"/></font>`
  const fonts = [
    font(11, '101828'), font(16, '123A6D', true), font(12, '1B5FD9', true),
    font(11, '344054', true), font(11, '101828', true), font(10, '667085', false, true),
    font(11, 'FFFFFF', true), font(11, '344054'), font(11, '101828'),
    font(14, '123A6D', true), font(11, '1B5FD9', true)
  ]
  const fill = (warna: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${warna}"/><bgColor rgb="FF${warna}"/></patternFill></fill>`
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    fill('FFFFFF'), fill('123A6D'), fill('1B5FD9'), fill('F2F4F7'),
    fill('F8FAFC'), fill('EEF2F7'), fill('FFF9DB'), fill('FFF3C4'),
    fill('EAF0FE'), fill('DCE8FD'), fill('E7F6EF'), fill('D3EEDF'),
    fill('EAF0FE'), fill('FFF9DB'), fill('027A48')
  ]
  const sisi = (warna: string) => `<left style="thin"><color rgb="FF${warna}"/></left><right style="thin"><color rgb="FF${warna}"/></right><top style="thin"><color rgb="FF${warna}"/></top><bottom style="thin"><color rgb="FF${warna}"/></bottom>`
  const borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    `<border>${sisi('D0D5DD')}<diagonal/></border>`,
    `<border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E7EC"/></bottom><diagonal/></border>`
  ]
  const tengah = '<alignment horizontal="center" vertical="center" wrapText="1"/>'
  const kiri = '<alignment horizontal="left" vertical="center" wrapText="1"/>'
  const kiriAtas = '<alignment horizontal="left" vertical="top" wrapText="1"/>'
  const xf = (fontId: number, fillId: number, borderId: number, numFmtId: number, alignment: string) =>
    `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${alignment}</xf>`
  // Indeks gaya dipakai sheetNilaiXml/sheetPetunjukXml di bawah.
  const cellXfs = [
    xf(0, 0, 0, 0, kiri), // 0 bawaan
    xf(1, 2, 0, 0, kiri), // 1 merek DARQIA ATTAQWA
    xf(2, 2, 0, 0, kiri), // 2 subjudul template
    xf(5, 15, 0, 0, kiri), // 3 baris petunjuk singkat
    xf(3, 14, 2, 0, kiri), // 4 label metadata
    xf(4, 2, 2, 0, kiri), // 5 nilai metadata
    xf(6, 3, 1, 0, tengah), // 6 header tabel (navy)
    xf(6, 4, 1, 0, tengah), // 7 header PTS (biru)
    xf(6, 16, 1, 0, tengah), // 8 header PAS (hijau)
    xf(7, 6, 1, 0, tengah), // 9 No / identitas tengah
    xf(7, 7, 1, 0, tengah), // 10 No zebra
    xf(7, 6, 1, 164, tengah), // 11 NISN/No Induk teks
    xf(7, 7, 1, 164, tengah), // 12 NISN/No Induk zebra
    xf(8, 6, 1, 0, kiri), // 13 nama siswa
    xf(8, 7, 1, 0, kiri), // 14 nama zebra
    xf(8, 8, 1, 165, tengah), // 15 isian Tugas (kuning)
    xf(8, 9, 1, 165, tengah), // 16 isian Tugas zebra
    xf(8, 10, 1, 165, tengah), // 17 isian PTS (biru muda)
    xf(8, 11, 1, 165, tengah), // 18 isian PTS zebra
    xf(8, 12, 1, 165, tengah), // 19 isian PAS (hijau muda)
    xf(8, 13, 1, 165, tengah), // 20 isian PAS zebra
    xf(9, 2, 0, 0, kiri), // 21 judul Petunjuk
    xf(5, 2, 0, 0, kiri), // 22 subjudul Petunjuk
    xf(10, 2, 0, 0, '<alignment horizontal="center" vertical="top"/>'), // 23 nomor poin
    xf(7, 2, 0, 0, kiriAtas) // 24 isi poin
  ]
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
    + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="2"><numFmt numFmtId="164" formatCode="@"/><numFmt numFmtId="165" formatCode="0"/></numFmts>'
    + `<fonts count="${fonts.length}">${fonts.join('')}</fonts>`
    + `<fills count="${fills.length}">${fills.join('')}</fills>`
    + `<borders count="${borders.length}">${borders.join('')}</borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${cellXfs.length}">${cellXfs.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleMedium4"/>'
    + '</styleSheet>'
}

const selXml = (baris: number, kolom: number, nilai: Sel | undefined, gaya: number) => {
  const ref = `${hurufKolom(kolom)}${baris}`
  if (nilai === undefined || nilai === '') return `<c r="${ref}" s="${gaya}"/>`
  if (typeof nilai === 'number') return `<c r="${ref}" s="${gaya}"><v>${nilai}</v></c>`
  return `<c r="${ref}" s="${gaya}" t="str"><v>${escXml(nilai)}</v></c>`
}

const sheetNilaiXml = (aoa: Sel[][], kolomTugas: number, jumlahSiswa: number) => {
  const kolomTerakhir = 4 + kolomTugas + 2
  const hurufTerakhir = hurufKolom(kolomTerakhir - 1)
  const barisTerakhir = BARIS_HEADER_NILAI + jumlahSiswa
  const tinggi = [26, 24, 20, 7, 18, 18, 18, 18, 18, 7, 34]
  const gayaSel = (baris: number, kolom: number) => {
    if (baris === 1) return 1
    if (baris === 2) return 2
    if (baris === 3) return 3
    if (baris >= 5 && baris <= 9) return kolom < 2 ? 4 : 5
    if (baris === BARIS_HEADER_NILAI) {
      if (kolom === kolomTerakhir - 2) return 7
      if (kolom === kolomTerakhir - 1) return 8
      return 6
    }
    if (baris > BARIS_HEADER_NILAI) {
      const zebra = (baris - BARIS_HEADER_NILAI) % 2 === 0
      if (kolom === 0) return zebra ? 10 : 9
      if (kolom === 1 || kolom === 2) return zebra ? 12 : 11
      if (kolom === 3) return zebra ? 14 : 13
      if (kolom === kolomTerakhir - 2) return zebra ? 18 : 17
      if (kolom === kolomTerakhir - 1) return zebra ? 20 : 19
      return zebra ? 16 : 15
    }
    return 0
  }
  const barisXml: string[] = []
  for (let baris = 1; baris <= Math.max(barisTerakhir, BARIS_HEADER_NILAI); baris++) {
    const ht = tinggi[baris - 1] ?? 19
    const sel: string[] = []
    for (let kolom = 0; kolom < kolomTerakhir; kolom++) {
      sel.push(selXml(baris, kolom, aoa[baris - 1]?.[kolom], gayaSel(baris, kolom)))
    }
    barisXml.push(`<row r="${baris}" ht="${ht}" customHeight="1">${sel.join('')}</row>`)
  }
  const gabung = [
    `A1:${hurufTerakhir}1`, `A2:${hurufTerakhir}2`, `A3:${hurufTerakhir}3`,
    ...[5, 6, 7, 8, 9].flatMap(r => [`A${r}:B${r}`, `C${r}:F${r}`])
  ]
  const lebar = [6.5, 16, 16, 36, ...Array.from({ length: kolomTugas }, () => 10.5), 10.5, 10.5]
  const cols = lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
  const barisValidasiTerakhir = Math.max(BARIS_HEADER_NILAI + 1, barisTerakhir)
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + `<dimension ref="A1:${hurufTerakhir}${Math.max(barisTerakhir, BARIS_HEADER_NILAI)}"/>`
    + `<sheetViews><sheetView workbookViewId="0" showGridLines="0">`
    + `<pane xSplit="4" ySplit="${BARIS_HEADER_NILAI}" topLeftCell="E${BARIS_HEADER_NILAI + 1}" activePane="bottomRight" state="frozen"/>`
    + `<selection pane="topRight" activeCell="E1" sqref="E1"/><selection pane="bottomLeft" activeCell="A${BARIS_HEADER_NILAI + 1}" sqref="A${BARIS_HEADER_NILAI + 1}"/>`
    + `<selection pane="bottomRight" activeCell="E${BARIS_HEADER_NILAI + 1}" sqref="E${BARIS_HEADER_NILAI + 1}"/></sheetView></sheetViews>`
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + `<cols>${cols}</cols>`
    + `<sheetData>${barisXml.join('')}</sheetData>`
    + `<mergeCells count="${gabung.length}">${gabung.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    + '<dataValidations count="1">'
    + `<dataValidation type="whole" operator="between" allowBlank="1" showInputMessage="1" showErrorMessage="1" `
    + 'errorTitle="Nilai tidak valid" error="Isi bilangan bulat 0 sampai 100, atau kosongkan bila tidak diubah." '
    + 'promptTitle="Nilai 0-100" prompt="Isi bilangan bulat 0 sampai 100. Sel kosong berarti tidak diubah." '
    + `sqref="E${BARIS_HEADER_NILAI + 1}:${hurufTerakhir}${barisValidasiTerakhir}"><formula1>0</formula1><formula2>100</formula2></dataValidation>`
    + '</dataValidations>'
    + '<printOptions horizontalCentered="1"/>'
    + '<pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
    + '<headerFooter><oddFooter><center>Halaman &amp;P dari &amp;N</center></oddFooter></headerFooter>'
    + `<ignoredErrors><ignoredError numberStoredAsText="1" sqref="B${BARIS_HEADER_NILAI + 1}:C${barisValidasiTerakhir}"/></ignoredErrors>`
    + '</worksheet>'
}

const sheetPetunjukXml = (aoa: Sel[][]) => {
  const barisXml = aoa.map((row, i) => {
    const baris = i + 1
    const teks = String(row[1] ?? row[0] ?? '')
    const ht = baris === 1 ? 28 : baris === 2 ? 18 : baris === 3 ? 8 : Math.max(24, Math.ceil(teks.length / 92) * 15 + 9)
    const gayaA = baris === 1 ? 21 : baris === 2 ? 22 : 23
    const gayaB = baris === 1 ? 21 : baris === 2 ? 22 : 24
    return `<row r="${baris}" ht="${ht}" customHeight="1">${selXml(baris, 0, row[0], gayaA)}${selXml(baris, 1, row[1], gayaB)}</row>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + `<dimension ref="A1:B${aoa.length}"/>`
    + '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + '<cols><col min="1" max="1" width="8" customWidth="1"/><col min="2" max="2" width="108" customWidth="1"/></cols>'
    + `<sheetData>${barisXml}</sheetData>`
    + '<mergeCells count="2"><mergeCell ref="A1:B1"/><mergeCell ref="A2:B2"/></mergeCells>'
    + '<printOptions horizontalCentered="1"/>'
    + '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>'
    + '</worksheet>'
}

export async function buatByteTemplateNilai(
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilai: NilaiAdaExcel[],
  jumlahTugas = 5
): Promise<Uint8Array> {
  const XLSX: any = await import('xlsx')
  const kolomTugas = jumlahKolomTugas(nilai, jumlahTugas)
  const aoa = aoaTemplateNilai(buku, siswa, nilai, jumlahTugas)
  const petunjuk = aoaPetunjukNilai(buku)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), SHEET_NILAI)
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(petunjuk), 'Petunjuk')
  const mentah = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  // CFB ada sebagai named export di bundler, di default saat dynamic import Node.
  const CFB = XLSX.CFB ?? XLSX.default?.CFB
  const paket = CFB.read(Array.from(new Uint8Array(mentah)), { type: 'array' })
  const hurufTerakhir = hurufKolom(4 + kolomTugas + 2 - 1)
  const barisTerakhir = Math.max(BARIS_HEADER_NILAI, BARIS_HEADER_NILAI + siswa.length)
  const ganti = new Map<string, string>([
    ['xl/styles.xml', stylesTemplateXml()],
    ['xl/worksheets/sheet1.xml', sheetNilaiXml(aoa, kolomTugas, siswa.length)],
    ['xl/worksheets/sheet2.xml', sheetPetunjukXml(petunjuk)]
  ])
  const zip = CFB.utils.cfb_new()
  const enc = new TextEncoder()
  paket.FileIndex.forEach((berkas: any, i: number) => {
    const jalur = String(paket.FullPaths[i]).replace(/^Root Entry\//, '')
    if (!berkas.content || jalur === 'Root Entry' || berkas.name.includes('Sh33tJ5')) return
    let isi = berkas.content
    if (ganti.has(jalur)) isi = enc.encode(ganti.get(jalur))
    if (jalur === 'xl/workbook.xml') {
      const xml = new TextDecoder().decode(new Uint8Array(isi))
      const namaTerdefinisi = '<definedNames>'
        + `<definedName name="_xlnm.Print_Titles" localSheetId="0">${SHEET_NILAI}!$${BARIS_HEADER_NILAI}:$${BARIS_HEADER_NILAI}</definedName>`
        + `<definedName name="_xlnm.Print_Area" localSheetId="0">${SHEET_NILAI}!$A$1:$${hurufTerakhir}$${barisTerakhir}</definedName>`
        + '<definedName name="_xlnm.Print_Titles" localSheetId="1">Petunjuk!$1:$2</definedName>'
        + `<definedName name="_xlnm.Print_Area" localSheetId="1">Petunjuk!$A$1:$B$${petunjuk.length}</definedName>`
        + '</definedNames>'
      isi = enc.encode(xml.replace('</workbook>', `${namaTerdefinisi}</workbook>`))
    }
    CFB.utils.cfb_add(zip, jalur, isi)
  })
  return new Uint8Array(CFB.write(zip, { type: 'array', fileType: 'zip', compression: true }))
}

export async function unduhTemplateNilai(
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilai: NilaiAdaExcel[],
  jumlahTugas = 5
) {
  const byte = await buatByteTemplateNilai(buku, siswa, nilai, jumlahTugas)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([byte as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }))
  a.download = namaFileTemplateNilai(buku)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
