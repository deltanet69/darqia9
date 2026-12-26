import assert from 'node:assert/strict'
import { dokumenCetakLeger } from '../app/composables/cetakLeger.ts'

// Fixture selebar leger SMK: 17 mapel, KKM rombel 85.
const NAMA = ['Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila', 'Bahasa Indonesia',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'Sejarah Indonesia', 'Seni dan Prakarya', 'Matematika',
  'Bahasa Inggris', 'Projek IPAS (Ilmu Pengetahuan Alam dan Sosial)', 'Ujian Praktik', 'Sistem Komputer',
  'Komputer dan Jaringan Dasar', 'Dasar - dasar Kejuruan', "Tahsin Qur'an", "Tahfidz Qur'an", 'Unggul Bahasa', 'Praktik Ibadah']
const KATEGORI = i => i < 6 ? 'Muatan Nasional' : i < 10 ? 'Muatan Kewilayahan' : i < 13 ? 'Muatan Peminatan Kejuruan' : 'Kelompok Muatan Lokal'
const mapel = NAMA.map((nama, i) => ({
  bukuId: `b${i}`, mapel: nama, kategori: KATEGORI(i), guru: '', kkm: 85, nilai: i % 3 ? 88 : 80,
  nilaiOtomatis: 88, manual: false
}))
const siswa = n => Array.from({ length: n }, (_, i) => ({
  id: `s${i}`, nis: `2627${i}`, nisn: `3106${i}`, name: `Siswa Contoh ${i + 1}`,
  gender: 'L', classId: 'k1', className: 'X TKJ 1', waliKelas: 'Wali Contoh', waliNomor: 'NUPTK. 123',
  orangTua: '', hariEfektif: 120, mapel, jumlah: 1400, rataRata: 82.5, peringkat: i + 1,
  jumlahDiperingkat: n, ketuntasan: 'Tuntas', status: 'Siap Cetak', kehadiranKbm: 100,
  absen: { sakit: 0, izin: 0, alpa: 0 },
  ekskul: [{ nama: 'Muhadoroh', nilai: 'A' }, { nama: 'Futsal', nilai: 'B' }],
  keputusan: ''
}))

for (const n of [30, 36, 44]) {
  const html = dokumenCetakLeger(siswa(n), { grade: 'SMK', className: 'X TKJ 1', semester: 1, academicYear: '2026/2027' })
  assert.match(html, /@page \{ size: 330mm 216mm; margin: 0;/, `${n} siswa: F4 landscape`)
  assert.match(html, /\.ttd \{[^}]*margin-top: 2mm;/, 'jarak tabel ke blok TTD lega')
  assert.match(html, /\.ttd \.nama \{ margin-top: 17mm;/, 'ruang tanda tangan jabatan ke nama luas')
  assert.match(html, /body \{ margin: 0; padding: 5mm 6mm 4mm;/, 'tepi kertas dari padding body, margin halaman 0 tanpa header/footer Chrome')
  assert.ok(html.includes('<div><p>&nbsp;</p><p>Kepala'), 'jabatan dan nama TTD kiri-kanan segaris')
  assert.match(html, /LEGER MATA PELAJARAN ASESMEN SUMATIF AKHIR SEMESTER \(ASAS\) GANJIL/)
  assert.match(html, /<h2>Tahun Ajaran 2026\/2027<\/h2>/)
  assert.match(html, /SMK IT ATTAQWA 9/)
  assert.match(html, /Kelas : X TKJ 1/)
  assert.match(html, /Ekskul Pilihan 3/, 'ekskul pilihan 1-3 seperti contoh')
  assert.match(html, /Ket\. Naik\/Lulus/)
  assert.match(html, /\.ttd \{[^}]*font-size: 10\.5pt;/, 'font TTD kepala dan wali sama besar terbaca')
  assert.match(html, /<td class="c mono">26270<\/td><td class="c mono">31060<\/td>/, 'NIS dan NISN rata tengah')
  assert.match(html, /Kepala SMK IT ATTAQWA 9/)
  assert.match(html, /H\. Abd\. Muiz, M\.Pd/)
  assert.match(html, /Wali Contoh/)
  assert.match(html, /class="c merah">80</, 'nilai di bawah KKM merah')
  assert.match(html, /class="c hijau">88</, 'nilai mencapai KKM hijau')
  assert.equal((html.match(/<tr><td class="c">\d+<\/td>/g) || []).length, n, `${n} baris siswa`)
  // Nama mapel satu baris lurus tanpa wrap; font mengecil per panjang nama.
  assert.match(html, /\.tegak \{[^}]*white-space: nowrap;/, 'label tegak tidak boleh wrap 2 baris')
  assert.doesNotMatch(html, /\.tegak \{[^}]*white-space: normal;/)
  // Label mapel rata bawah seperti contoh Excel.
  assert.match(html, /\.sel-tegak \{[^}]*vertical-align: bottom;/, 'label tegak rata bawah')
  assert.ok((html.match(/<th[^>]*class="sel-tegak">/g) || []).length >= 17, 'semua th mapel rata bawah')
  const label = Object.fromEntries([...html.matchAll(/class="tegak" style="font-size:([\d.]+)pt">([^<]+)</g)].map(m => [m[2], Number(m[1])]))
  const terpanjang = label['Projek IPAS (Ilmu Pengetahuan Alam dan Sosial)']
  const pendek = label['Matematika']
  // Baris lega seperti preview admin, teks ringan, warna lembut (user 17 Des).
  assert.match(html, /padding: 0\.(45|35|22)mm/, 'padding vertikal baris lega')
  assert.doesNotMatch(html, /\.merah \{[^}]*font-weight: bold;/, 'merah tidak bold pekat')
  assert.match(html, /\.hijau \{ background: #F2FBF5;/, 'hijau lembut')
  assert.match(html, /\.merah \{ background: #FFF6F5;/, 'merah lembut')
  assert.ok(terpanjang > 0 && pendek > terpanjang, `font mapel panjang (${terpanjang}) harus lebih kecil dari pendek (${pendek})`)
}
// Leger SMP 20 kolom mapel: I-II 11 mapel + Ujian Praktik (Bahasa Indonesia)
// di akhir II, III Muatan Unggulan (Unggul Bahasa/ICT/Unggul Tahfidz, nilai
// Agenda), IV Kelompok Muatan Lokal (Ubudiyah/Tahsin Al-Qur'an/Tahfidz
// Al-Qur'an/Unggul Office/Unggul Bahasa, manual Leger). Master terpisah
// 26 Des 2026: Unggul Bahasa III/IV nilai berbeda dari sumber berbeda.
const DASAR_SMP = ['Pendidikan Agama Islam', 'Pendidikan Pancasila dan Kewarganegaraan', 'Bahasa Indonesia',
  'Bahasa Inggris', 'Matematika', 'Seni Budaya', 'Prakarya', 'Ilmu Pengetahuan Alam',
  'Ilmu Pengetahuan Sosial', 'Pendidikan Jasmani, Olahraga dan Kesehatan', 'Teknologi Informasi dan Komunikasi']
const mapelSmp = [
  ...DASAR_SMP.map((nama, i) => ({
    bukuId: `d${i}`, mapel: nama, kkm: 75, nilai: 80, nilaiOtomatis: 80, manual: false,
    kategori: i < 5 ? 'Muatan Nasional' : 'Muatan Kewilayahan'
  })),
  { bukuId: 'ujian-praktik', mapel: 'Ujian Praktik (Bahasa Indonesia)', kategori: 'Muatan Kewilayahan', ujianPraktik: true, kkm: 75, nilai: 86, nilaiOtomatis: null, manual: true },
  { bukuId: 'ubh', mapel: 'Unggul Bahasa', kategori: 'Muatan Keunggulan', kelompokSmp: 'unggulan', kkm: 75, nilai: 81, nilaiOtomatis: 81, manual: false },
  { bukuId: 'ict', mapel: 'ICT', kategori: 'Muatan Keunggulan', kelompokSmp: 'unggulan', kkm: 75, nilai: 82, nilaiOtomatis: 82, manual: false },
  { bukuId: 'tf', mapel: 'Unggul Tahfidz', kategori: 'Muatan Keunggulan', kelompokSmp: 'unggulan', kkm: 75, nilai: 83, nilaiOtomatis: 83, manual: false },
  { bukuId: 'mulok-smp:Ubudiyah', mapel: 'Ubudiyah', kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: 'Ubudiyah', kkm: 75, nilai: 90, nilaiOtomatis: null, manual: true, manualMulok: true },
  { bukuId: 'mulok-smp:Tahsin Al-Qur\'an', mapel: "Tahsin Al-Qur'an", kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: "Tahsin Al-Qur'an", kkm: 75, nilai: 84, nilaiOtomatis: null, manual: true, manualMulok: true },
  { bukuId: 'mulok-smp:Unggul Tahfidz Qur\'an', mapel: "Unggul Tahfidz Qur'an", kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: "Unggul Tahfidz Qur'an", kkm: 75, nilai: 93, nilaiOtomatis: null, manual: true, manualMulok: true },
  { bukuId: 'mulok-smp:Unggul Office', mapel: 'Unggul Office', kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: 'Unggul Office', kkm: 75, nilai: null, nilaiOtomatis: null, manual: false },
  { bukuId: 'mulok-smp:Unggul Bahasa', mapel: 'Unggul Bahasa', kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: 'Unggul Bahasa', kkm: 75, nilai: 91, nilaiOtomatis: null, manual: true, manualMulok: true }
]
for (const n of [30, 44]) {
  const siswaSmp = siswa(n).map(s => ({ ...s, className: '7.1', mapel: mapelSmp, jumlah: 1520, rataRata: 80,
    ekskul: [{ nama: 'Pramuka', nilai: 'A' }] }))
  const htmlSmp = dokumenCetakLeger(siswaSmp, { grade: 'SMP', className: '7.1', semester: 1, academicYear: '2026/2027' })
  assert.match(htmlSmp, /SMP IT BINA CENDEKIA ASSALAM \(BCA\)/)
  assert.match(htmlSmp, /@page \{ size: 330mm 216mm; margin: 0;/, `${n} siswa SMP F4 landscape`)
  // Sub-header kelompok: II 7 kolom (termasuk Ujian Praktik), III 3, IV 5.
  assert.ok(htmlSmp.includes('<th colspan="7">II. MUATAN KEWILAYAHAN</th>'), 'sub-header II + Ujian Praktik')
  assert.ok(htmlSmp.includes('>Ujian Praktik (Bahasa Indonesia)</span>'), 'label praktik terpilih di cetak SMP')
  assert.ok(htmlSmp.includes('<th colspan="3">III. MUATAN UNGGULAN</th>'), 'sub-header III')
  assert.ok(htmlSmp.includes('<th colspan="5">IV. KELOMPOK MUATAN LOKAL</th>'), 'sub-header IV')
  const LABEL_SMP = ['Unggul Bahasa', 'ICT', 'Unggul Tahfidz', 'Ubudiyah', 'Tahsin Al-Qur&#39;an', 'Unggul Tahfidz Qur&#39;an', 'Unggul Office', 'Unggul Bahasa']
  const posisi = []
  let dari = 0
  for (const nama of LABEL_SMP) { const i = htmlSmp.indexOf(`>${nama}</span>`, dari); assert.ok(i > dari, `kolom ${nama}`); posisi.push(i); dari = i + 1 }
  assert.doesNotMatch(htmlSmp, /Yanbu/)
  assert.doesNotMatch(htmlSmp, /Kokurikuler|Deskripsi kualitatif/)
  // Nilai III dan IV beda tampil di kolom masing-masing (81 vs 91, 83 vs 93).
  for (const v of [81, 82, 83, 90, 84, 93, 91]) assert.ok(htmlSmp.includes(`class="c hijau">${v}</td>`), `nilai ${v}`)
  assert.equal((htmlSmp.match(/<tr><td class="c">\d+<\/td>/g) || []).length, n, `${n} baris siswa SMP`)
  // 20 kolom mapel: lebar tiap kolom nilai >=1,8% dan total lebar kolom 100%.
  const lebar = [...htmlSmp.matchAll(/<col style="width:([\d.]+)%">/g)].map(m => Number(m[1]))
  assert.equal(lebar.length, 4 + 20 + 4 + 6 + 3 + 1, 'jumlah kolom cetak SMP')
  assert.ok(Math.abs(lebar.reduce((a, b) => a + b, 0) - 100) < 0.5, `total lebar ${lebar.reduce((a, b) => a + b, 0)}`)
  assert.ok(Math.min(...lebar.slice(4, 24)) >= 1.8, `kolom mapel tersempit ${Math.min(...lebar.slice(4, 24))}%`)
}
// SMK tidak berubah: tidak ada kolom kokurikuler, Mulok tetap kolom mapel.
const htmlSmk = dokumenCetakLeger(siswa(30), { grade: 'SMK', className: 'X TKJ 1', semester: 1, academicYear: '2026/2027' })
assert.doesNotMatch(htmlSmk, /Kokurikuler/)
assert.ok(htmlSmk.includes('>Mata Pelajaran</th>'), 'header SMK tetap Mata Pelajaran')
assert.doesNotMatch(htmlSmk, /MUATAN UNGGULAN/)
assert.ok(htmlSmk.includes('Praktik Ibadah'))
assert.ok(htmlSmk.includes('Tahsin Qur&#39;an') && htmlSmk.includes('Tahfidz Qur&#39;an'), 'Mulok SMK tidak berubah')
assert.ok(!htmlSmk.includes('Tahsin Al-Qur'), 'label Excel SMP tidak bocor ke SMK')
// Tanggal terbit leger (0176): terisi -> "Bekasi, 19 Desember 2026";
// kosong/belum diset -> "Bekasi," persis seperti sebelum fitur ini.
const htmlTanggal = dokumenCetakLeger(siswa(30), { grade: 'SMK', className: 'X TKJ 1', semester: 1, academicYear: '2026/2027', tanggalTerbit: '2026-12-19' })
assert.ok(htmlTanggal.includes('<p>Bekasi, 19 Desember 2026</p>'), 'tanggal terbit leger tampil')
assert.ok(htmlSmk.includes('<p>Bekasi,</p>'), 'tanpa tanggal tetap Bekasi, saja')
// Master terpisah 26 Des 2026: English Club (nama lama Unggul Bahasa III)
// terjadwal tampil kolom III berlabel Unggul Bahasa; IV 5 kolom manual
// tetap tampil. Ekskul SMP + absensi persen hari unik tidak berubah.
const mapelEc = [
  { bukuId: 'mtk', mapel: 'Matematika', kategori: 'Muatan Nasional', kkm: 75, nilai: 80, nilaiOtomatis: 80, manual: false },
  { bukuId: 'ujian-praktik', mapel: 'Ujian Praktik', kategori: 'Muatan Kewilayahan', ujianPraktik: true, kkm: 75, nilai: null, nilaiOtomatis: null, manual: false },
  { bukuId: 'ec', mapel: 'English Club', kategori: 'Muatan Keunggulan', kelompokSmp: 'unggulan', kkm: 75, nilai: 82, nilaiOtomatis: 82, manual: false },
  ...['Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'].map(item => ({
    bukuId: `mulok-smp:${item}`, mapel: item, kategori: 'Kelompok Muatan Lokal', kelompokSmp: 'mulok', mulokSmp: item,
    kkm: 75, nilai: item === 'Unggul Bahasa' ? 91 : null, nilaiOtomatis: null,
    manual: item === 'Unggul Bahasa', manualMulok: item === 'Unggul Bahasa' }))
]
const htmlEc = dokumenCetakLeger(siswa(2).map(s => ({ ...s, className: '7.4', mapel: mapelEc,
  absen: { sakit: 6, izin: 0, alpa: 0 },
  ekskul: [{ nama: 'Pramuka', nilai: 'A' }, { nama: 'Futsal', nilai: 'B' }] })),
  { grade: 'SMP', className: '7.4', semester: 1, academicYear: '2026/2027' })
assert.equal((htmlEc.match(/>Unggul Bahasa<\/span>/g) || []).length, 2, 'kolom III + IV Unggul Bahasa di cetak leger')
assert.ok(htmlEc.includes('<th colspan="1">III. MUATAN UNGGULAN</th>'), 'III satu kolom terjadwal')
assert.ok(htmlEc.includes('<th colspan="5">IV. KELOMPOK MUATAN LOKAL</th>'), 'IV selalu lima kolom')
assert.ok(!htmlEc.includes('English Club'), 'nama master lama tidak tercetak; label Unggul Bahasa')
assert.ok(htmlEc.includes('class="c hijau">91</td>'), 'nilai mulok Unggul Bahasa tercetak')
assert.ok(htmlEc.includes('>Futsal</td>'), 'ekskul pilihan SMP tercetak di leger')
assert.ok(htmlEc.includes('<td class="c">5%</td>'), 'absensi sakit 6 hari unik / 120 = 5%')
console.log('cetak-leger OK')
