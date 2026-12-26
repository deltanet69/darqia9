import { EKSKUL_WAJIB, jumlahEkskulPilihan, kolomLeger, mencapaiKkm, persenHari, pisahEkskul, tanggalIndonesia, type RaportSiswa } from './raportCore.ts'

// Dokumen cetak leger mandiri (F4 216x330mm landscape, 1 halaman per rombel).
// Named page di halaman portal tidak diterapkan Chrome user (leger tercetak
// portrait ter-stretch), jadi Cetak Leger mencetak dokumen ini lewat iframe,
// bukan halaman portal. Susunan mengikuti contoh leger Excel sekolah: judul,
// sekolah, tahun pelajaran, kelas, tabel berbatas tegas, tanda tangan.

const KEPALA: Record<'SMP' | 'SMK', { sekolah: string, kepala: string, nomor: string }> = {
  SMK: { sekolah: 'SMK IT ATTAQWA 9', kepala: 'H. Abd. Muiz, M.Pd', nomor: 'NUKS. 19023L0550222241178547' },
  SMP: { sekolah: 'SMP IT BINA CENDEKIA ASSALAM (BCA)', kepala: 'Yulianti, S.Pd', nomor: 'NUPTK. 4059758659230200' }
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

export interface MetaCetakLeger {
  grade: 'SMP' | 'SMK'
  className: string
  semester: 1 | 2
  academicYear: string
  /** Tanggal terbit leger ISO (raport_pengaturan 0176); kosong = "Bekasi," saja. */
  tanggalTerbit?: string | null
}

export function dokumenCetakLeger(students: RaportSiswa[], meta: MetaCetakLeger): string {
  const { grade, className, semester, academicYear } = meta
  const kolom = kolomLeger(students, grade)
  // Contoh leger sekolah selalu Ekskul Pilihan 1-3; rombel dengan lebih banyak mengikuti datanya.
  const nPilihan = Math.max(3, jumlahEkskulPilihan(students, grade))
  const urut = [...students].sort((a, b) => a.name.localeCompare(b.name))
  const kkmRombel = kolom[0]?.kkm ?? 0
  const wali = urut[0]?.waliKelas || ''
  const waliNomor = urut[0]?.waliNomor || ''
  const kepala = KEPALA[grade]
  const judul = semester === 1
    ? 'LEGER MATA PELAJARAN ASESMEN SUMATIF AKHIR SEMESTER (ASAS) GANJIL'
    : 'LEGER MATA PELAJARAN ASESMEN SUMATIF AKHIR TAHUN (ASAT) GENAP'
  // Kepadatan menurut jumlah siswa supaya tetap 1 halaman landscape.
  const n = urut.length
  // Baris lega seperti preview admin (user 17 Des): padding vertikal mengisi
  // halaman, kelas kecil tidak menyisakan ruang kosong besar di bawah.
  const font = n > 44 ? 4.7 : n > 36 ? 5.1 : n > 30 ? 5.5 : 5.9
  const pad = n > 44 ? '0.16mm 1px' : n > 36 ? '0.22mm 1px' : n > 30 ? '0.35mm 1.2px' : '0.45mm 1.2px'
  // Tinggi header label tegak (mm). Nama mapel WAJIB satu baris lurus tanpa
  // wrap (permintaan user 17 Des): font label mengecil per panjang nama agar
  // muat; label rata bawah seperti contoh Excel (ujung bawah sejajar di atas
  // baris KKM, nama pendek mulai lebih bawah) lewat .sel-tegak.
  // muat tinggi ini, seperti teks raport yang mengecil bila terlalu panjang.
  const tegak = n > 44 ? 24 : n > 36 ? 26 : n > 30 ? 28 : 30
  const fontTegakDasar = n > 44 ? 6.0 : n > 36 ? 6.2 : n > 30 ? 6.5 : 6.8
  const labelTegak = (nama: string) => {
    // Lebar rata-rata huruf Arial tebal ±0,54em; 1mm = 2,8346pt.
    const pas = (tegak * 2.8346) / (Math.max(1, nama.length) * 0.54)
    const ukuran = Math.min(fontTegakDasar, pas)
    return `<span class="tegak" style="font-size:${ukuran.toFixed(2)}pt">${esc(nama)}</span>`
  }

  const persen = (hari: number, s: RaportSiswa) => { const p = persenHari(hari, s.hariEfektif); return p === null ? '-' : `${p}%` }
  // Kolom dibedakan kelompok+buku+mapel: Unggul Bahasa/Tahfidz SMP tampil
  // di III dan IV dengan nilai berbeda dari buku yang sama.
  const nilai = (s: RaportSiswa, k: (typeof kolom)[number]) =>
    s.mapel.find(m => m.bukuId === k.bukuId && m.mapel === k.mapel && m.kelompokSmp === k.kelompokSmp)?.nilai ?? null
  // Sub-header kelompok III/IV cetak SMP; SMK tetap satu header Mata Pelajaran.
  const spanKelompok: { kelompok: string; jumlah: number }[] = []
  if (grade === 'SMP') for (const k of kolom) {
    const akhir = spanKelompok[spanKelompok.length - 1]
    if (akhir && akhir.kelompok === k.kelompok) akhir.jumlah++
    else spanKelompok.push({ kelompok: k.kelompok, jumlah: 1 })
  }
  const selNilai = (v: number | null, kkm: number) => v === null
    ? '<td class="c">-</td>'
    : `<td class="c ${mencapaiKkm(v, kkm) ? 'hijau' : 'merah'}">${v}</td>`

  const baris = urut.map((s, i) => {
    const ekskul = pisahEkskul(s.ekskul, grade)
    const pilihan = Array.from({ length: nPilihan }, (_, j) =>
      `<td class="kiri">${esc(ekskul.pilihan[j]?.nama || '-')}</td><td class="c b">${esc(ekskul.pilihan[j]?.nilai || '-')}</td>`).join('')
    return `<tr><td class="c">${i + 1}</td><td class="c mono">${esc(s.nis || '-')}</td><td class="c mono">${esc(s.nisn || '-')}</td>`
      + `<td class="kiri b">${esc(s.name)}</td>`
      + kolom.map(k => selNilai(nilai(s, k), k.kkm)).join('')
      + `<td class="c b">${s.jumlah ?? '-'}</td>`
      + `<td class="c b ${s.rataRata === null ? '' : s.rataRata >= kkmRombel ? 'teks-hijau' : 'teks-merah'}">${s.rataRata ?? '-'}</td>`
      + `<td class="c">${s.peringkat ?? '-'}</td><td class="c b">${esc(ekskul.wajib || '-')}</td>${pilihan}`
      + `<td class="c">${persen(s.absen.sakit, s)}</td><td class="c">${persen(s.absen.izin, s)}</td><td class="c">${persen(s.absen.alpa, s)}</td>`
      + `<td class="c">${esc(s.keputusan || '-')}</td></tr>`
  }).join('')

  // SMP 20 kolom mapel (I-IV + Ujian Praktik di II): kolom identitas/ekskul
  // dipangkas agar kolom nilai tetap >=1,8% (~5,7mm di F4 landscape, angka
  // 2 digit muat), total lebar 100%, tabel tetap 1 halaman. SMK lebar lama.
  const padat = grade === 'SMP' && kolom.length >= 19
  const L = padat
    ? { no: 1.7, nis: 4.8, nisn: 5.4, nama: 12.4, jumlah: 2.9, rata: 2.9, rangking: 2.4, wajib: 2.5, ekskulNama: 4, ekskulNilai: 2, absensi: 2, keputusan: 4.4 }
    : { no: 2, nis: 5.4, nisn: 6.4, nama: 16.2, jumlah: 3.2, rata: 3.2, rangking: 2.7, wajib: 2.8, ekskulNama: 4.8, ekskulNilai: 2.6, absensi: 2.3, keputusan: 5.5 }
  const tetap = L.no + L.nis + L.nisn + L.nama + L.jumlah + L.rata + L.rangking + L.wajib
    + nPilihan * (L.ekskulNama + L.ekskulNilai) + 3 * L.absensi + L.keputusan
  const lebarMapel = Math.max(padat ? 1.8 : 2.2, (100 - tetap) / Math.max(1, kolom.length))
  const cols = `<col style="width:${L.no}%"><col style="width:${L.nis}%"><col style="width:${L.nisn}%"><col style="width:${L.nama}%">`
    + kolom.map(() => `<col style="width:${lebarMapel.toFixed(2)}%">`).join('')
    + `<col style="width:${L.jumlah}%"><col style="width:${L.rata}%"><col style="width:${L.rangking}%"><col style="width:${L.wajib}%">`
    + Array.from({ length: nPilihan }, () => `<col style="width:${L.ekskulNama}%"><col style="width:${L.ekskulNilai}%">`).join('')
    + `<col style="width:${L.absensi}%"><col style="width:${L.absensi}%"><col style="width:${L.absensi}%"><col style="width:${L.keputusan}%">`

  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<title>Leger ${esc(className)} ${esc(academicYear)}</title>
<style>
@page { size: 330mm 216mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; padding: 5mm 6mm 4mm; font-family: Arial, Helvetica, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 10.5pt; text-align: center; margin: 0; letter-spacing: .02em; }
h2 { font-size: 9pt; text-align: center; margin: .5mm 0 0; }
.kelas { font-size: 7.8pt; font-weight: bold; margin: .6mm 0 .4mm; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: ${font}pt; line-height: 1.12; }
th, td { border: .4pt solid #B6C0CE; padding: ${pad}; overflow: hidden; overflow-wrap: anywhere; vertical-align: middle; }
thead th { background: #fff; font-weight: 600; text-align: center; }
.c { text-align: center; } .kiri { text-align: left; } .b { font-weight: 600; }
.mono { font-family: "Courier New", monospace; font-size: .78em; white-space: nowrap; letter-spacing: -.02em; }
.kecil { font-size: .9em; }
.hijau { background: #F2FBF5; text-align: center; }
.merah { background: #FFF6F5; color: #C4453C; text-align: center; }
.teks-hijau { color: #2E7D52; } .teks-merah { color: #C4453C; }
.sel-tegak { vertical-align: bottom; padding-bottom: 1.1mm; }
.tegak { display: inline-block; writing-mode: vertical-rl; transform: rotate(180deg); text-align: left; line-height: 1.1; white-space: nowrap; }
.ttd { display: flex; justify-content: space-between; margin-top: 2mm; font-size: 10.5pt; line-height: 1.25; } .ttd p { margin: 0; }
.ttd .nama { margin-top: 17mm; font-weight: bold; text-decoration: underline; }
</style></head><body>
<h1>${judul}</h1>
<h2>${kepala.sekolah}</h2>
<h2>Tahun Ajaran ${esc(academicYear)}</h2>
<p class="kelas">Kelas : ${esc(className)} &nbsp;&bull;&nbsp; Semester : ${semester === 1 ? 'Ganjil (I)' : 'Genap (II)'} &nbsp;&bull;&nbsp; Hijau: nilai mencapai KKM (${kkmRombel}) &bull; Merah: di bawah KKM</p>
<table><colgroup>${cols}</colgroup>
<thead>
<tr><th rowspan="2">No</th><th rowspan="2">NIS</th><th rowspan="2">NISN</th><th rowspan="2">Nama Siswa</th>
${spanKelompok.length ? spanKelompok.map(g => `<th colspan="${g.jumlah}">${esc(g.kelompok)}</th>`).join('') : `<th colspan="${kolom.length || 1}">Mata Pelajaran</th>`}
<th rowspan="2" class="sel-tegak">${labelTegak('Jumlah')}</th><th rowspan="2" class="sel-tegak">${labelTegak('Rata-rata')}</th><th rowspan="2" class="sel-tegak">${labelTegak('Rangking')}</th>
<th colspan="${1 + nPilihan * 2}">Ekskul</th>
<th colspan="3">Absensi</th><th rowspan="2">Ket. Naik/Lulus</th></tr>
<tr>${kolom.map(k => `<th class="sel-tegak">${labelTegak(k.nama)}</th>`).join('') || '<th>-</th>'}
<th class="sel-tegak">${labelTegak(EKSKUL_WAJIB[grade])}</th>
${Array.from({ length: nPilihan }, (_, j) => `<th colspan="2">Ekskul Pilihan ${j + 1}</th>`).join('')}
<th>Sakit</th><th>Izin</th><th>Alpa</th></tr>
<tr><td colspan="4" class="c b">KKM</td>${kolom.map(k => `<td class="c b">${k.kkm}</td>`).join('') || '<td></td>'}
<td colspan="3"></td><td></td>
${Array.from({ length: nPilihan }, () => '<td class="c">Nama Ekskul</td><td class="c">Nilai</td>').join('')}
<td colspan="3"></td><td></td></tr>
</thead>
<tbody>${baris || '<tr><td colspan="99" class="c">Belum ada siswa di rombel ini.</td></tr>'}</tbody>
</table>
<div class="ttd">
<div><p>&nbsp;</p><p>Kepala ${kepala.sekolah}</p><p class="nama">${esc(kepala.kepala)}</p><p>${esc(kepala.nomor)}</p></div>
<div><p>Bekasi,${tanggalIndonesia(meta.tanggalTerbit) ? ` ${tanggalIndonesia(meta.tanggalTerbit)}` : ''}</p><p>Wali Kelas</p><p class="nama">${esc(wali || '…………………………')}</p><p>${esc(waliNomor)}</p></div>
</div>
</body></html>`
}

// Cetak dokumen leger lewat iframe tersembunyi: orientasi @page dokumen ini
// yang berlaku, bukan halaman portal.
export function cetakLeger(students: RaportSiswa[], meta: MetaCetakLeger): void {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  iframe.srcdoc = dokumenCetakLeger(students, meta)
  iframe.onload = () => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => iframe.remove(), 60_000)
  }
  document.body.appendChild(iframe)
}
