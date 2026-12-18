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
  assert.match(html, /@page \{ size: A4 landscape;/, `${n} siswa: landscape`)
  assert.match(html, /LEGER MATA PELAJARAN ASESMEN SUMATIF TENGAH SEMESTER \(ASTS\) GANJIL/)
  assert.match(html, /SMK IT ATTAQWA 9/)
  assert.match(html, /Kelas : X TKJ 1/)
  assert.match(html, /Ekskul Pilihan 3/, 'ekskul pilihan 1-3 seperti contoh')
  assert.match(html, /Ket\. Naik\/Lulus/)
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
  assert.match(html, /padding: 0\.(55|42|28)mm/, 'padding vertikal baris lega')
  assert.doesNotMatch(html, /\.merah \{[^}]*font-weight: bold;/, 'merah tidak bold pekat')
  assert.match(html, /\.hijau \{ background: #F2FBF5;/, 'hijau lembut')
  assert.match(html, /\.merah \{ background: #FFF6F5;/, 'merah lembut')
  assert.ok(terpanjang > 0 && pendek > terpanjang, `font mapel panjang (${terpanjang}) harus lebih kecil dari pendek (${pendek})`)
}
// Leger SMP: kokurikuler/mulok masuk kolom Mata Pelajaran (Muatan Unggulan),
// tidak ada lagi kolom Kokurikuler/Deskripsi kualitatif terpisah.
const NAMA_SMP = ['Pendidikan Agama Islam', 'Matematika', 'Ubudiyah', "Yanbu'a Tahsin Al-Qur'an",
  "Tahfidz Al-Qur'an", 'Unggul Office', 'Unggul Bahasa']
const mapelSmp = NAMA_SMP.map((nama, i) => ({
  bukuId: `s${i}`, mapel: nama, kkm: 75, nilai: 80, nilaiOtomatis: 80, manual: false,
  kategori: i < 2 ? 'Muatan Nasional' : 'Muatan Keunggulan'
}))
const siswaSmp = siswa(30).map(s => ({ ...s, className: '7.1', mapel: mapelSmp, jumlah: 560, rataRata: 80,
  ekskul: [{ nama: 'Pramuka', nilai: 'A' }] }))
const htmlSmp = dokumenCetakLeger(siswaSmp, { grade: 'SMP', className: '7.1', semester: 1, academicYear: '2026/2027' })
assert.match(htmlSmp, /SMP IT BCA/)
// Header cetak leger SMP kelimanya persis Excel urutan 12-16 (apostrof ter-escape &#39;),
// nama master "Yanbu'a ..." tidak tampil; label tegak penuh tanpa singkatan.
const LABEL_EXCEL_SMP = ['Ubudiyah', 'Tahsin Al-Qur&#39;an', 'Tahfidz Al-Qur&#39;an', 'Unggul Office', 'Unggul Bahasa']
for (const nama of LABEL_EXCEL_SMP) assert.ok(htmlSmp.includes(nama), `kolom mapel ${nama}`)
assert.equal(LABEL_EXCEL_SMP.map(n => htmlSmp.indexOf(n)).every((v, i, a) => i === 0 || v > a[i - 1]), true, 'urutan kolom unggulan SMP 12-16')
assert.doesNotMatch(htmlSmp, /Yanbu/)
assert.doesNotMatch(htmlSmp, /Kokurikuler|Deskripsi kualitatif/)
assert.equal((htmlSmp.match(/<tr><td class="c">\d+<\/td>/g) || []).length, 30, '30 baris siswa SMP')
// SMK tidak berubah: tidak ada kolom kokurikuler, Mulok tetap kolom mapel.
const htmlSmk = dokumenCetakLeger(siswa(30), { grade: 'SMK', className: 'X TKJ 1', semester: 1, academicYear: '2026/2027' })
assert.doesNotMatch(htmlSmk, /Kokurikuler/)
assert.ok(htmlSmk.includes('Praktik Ibadah'))
assert.ok(htmlSmk.includes('Tahsin Qur&#39;an') && htmlSmk.includes('Tahfidz Qur&#39;an'), 'Mulok SMK tidak berubah')
assert.ok(!htmlSmk.includes('Tahsin Al-Qur'), 'label Excel SMP tidak bocor ke SMK')
// Tanggal terbit leger (0176): terisi -> "Bekasi, 19 Desember 2026";
// kosong/belum diset -> "Bekasi," persis seperti sebelum fitur ini.
const htmlTanggal = dokumenCetakLeger(siswa(30), { grade: 'SMK', className: 'X TKJ 1', semester: 1, academicYear: '2026/2027', tanggalTerbit: '2026-12-19' })
assert.ok(htmlTanggal.includes('<p>Bekasi, 19 Desember 2026</p>'), 'tanggal terbit leger tampil')
assert.ok(htmlSmk.includes('<p>Bekasi,</p>'), 'tanpa tanggal tetap Bekasi, saja')
console.log('cetak-leger OK')
