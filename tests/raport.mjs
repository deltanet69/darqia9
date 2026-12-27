// Tes Raport Siswa — jalankan: node tests/raport.mjs
import assert from 'node:assert/strict'
import { susunRaport, rentangSemester, rekapKehadiran, saringRekapKehadiran, hariTanggalIndonesia } from '../app/composables/raportCore.ts'

const siswa = (id, class_id) => ({ id, nisn: `N${id}`, nis: null, name: `Siswa ${id}`, gender: 'L', class_id })
const n = (buku_id, siswa_id, jenis, nilai) => ({ buku_id, siswa_id, jenis, nilai })

const hasil = susunRaport({
  kelas: [{ id: 'k1', name: 'X RPL 1', wali: 'Ust. A' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1'), siswa('d', 'k1')],
  buku: [{ id: 'mtk', kelas_id: 'k1', mapel: 'Matematika', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'mtk', pertemuan_ke: 1 }, { buku_id: 'mtk', pertemuan_ke: 2 }],
  kehadiran: [{ buku_id: 'mtk', pertemuan_ke: 2, siswa_id: 'b', status: 'S' }],
  nilai: [
    // a: hadir 100, tugas 80, PTS 90, PAS 70 -> 30 + 16 + 9 + 28 = 83 (akhir, karena buku ini sudah punya PAS)
    n('mtk', 'a', 'tugas', '80'), n('mtk', 'a', 'pts', '90'), n('mtk', 'a', 'pas', '70'), n('mtk', 'a', 'predikat', 'B'),
    // b: hadir 50, tugas 60, PTS 60, PAS 60 -> 15 + 12 + 6 + 24 = 57 (remedial)
    n('mtk', 'b', 'tugas', '60'), n('mtk', 'b', 'pts', '60'), n('mtk', 'b', 'pas', '60'),
    // c: seri persis dengan a -> peringkat tetap unik, penentu terakhir nama A-Z
    n('mtk', 'c', 'tugas', '80'), n('mtk', 'c', 'pts', '90'), n('mtk', 'c', 'pas', '70')
    // d: belum ada nilai
  ]
})

const per = Object.fromEntries(hasil.map(s => [s.id, s]))
assert.equal(per.a.rataRata, 83)
assert.equal(per.a.mapel[0].predikat, 'B')
assert.equal(per.a.ketuntasan, 'Tuntas')
assert.equal(per.a.status, 'Siap Cetak')
assert.equal(per.b.rataRata, 57)
assert.equal(per.b.ketuntasan, 'Remedial')
assert.equal(per.b.kehadiranKbm, 50)
assert.deepEqual(per.b.absen, { sakit: 1, izin: 0, alpa: 0 }) // hari unik S/I/A Agenda Guru (tanpa tanggal: per tanda)
assert.deepEqual(susunRaport({ kelas: [{ id: 'k1', name: 'X', wali: '' }], siswa: [siswa('a', 'k1')], buku: [], pertemuan: [], nilai: [],
  kehadiran: ['S', 'I', 'A', 'I'].map((status, i) => ({ buku_id: 'b1', pertemuan_ke: i + 1, siswa_id: 'a', status })) })[0].absen,
  { sakit: 1, izin: 2, alpa: 1 })
assert.equal(per.a.peringkat, 1)
assert.equal(per.c.peringkat, 2)
assert.equal(per.b.peringkat, 3)
assert.equal(per.b.jumlahDiperingkat, 4)
assert.equal(per.d.rataRata, null)
assert.equal(per.d.peringkat, 4)
assert.equal(per.d.ketuntasan, 'Belum Dinilai')
assert.equal(per.d.status, 'Belum Ada Nilai')
assert.equal(per.d.mapel[0].kurang, 'Tugas, PTS, PAS') // semua komponen kurang disebut
assert.deepEqual(hasil.map(s => s.id), ['a', 'c', 'b', 'd'])

// Tanpa PAS: nilai sementara, belum siap cetak.
const sementara = susunRaport({
  kelas: [{ id: 'k1', name: 'VII-A', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [{ id: 'ipa', kelas_id: 'k1', mapel: 'IPA', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'ipa', pertemuan_ke: 1 }],
  kehadiran: [],
  nilai: [n('ipa', 'a', 'tugas', '80'), n('ipa', 'a', 'pts', '80')]
})[0]
assert.equal(sementara.mapel[0].mode, 'sementara')
assert.equal(sementara.rataRata, 86) // 30 + 16 + 40
assert.equal(sementara.status, 'Belum Lengkap')

// Keputusan manajemen 27 Des 2026: salah satu nilai kosong -> nilai akhir
// otomatis kosong (strip), bukan renormalisasi, bukan 0. Baru PAS yang masuk
// belum menghasilkan nilai sampai Tugas + PTS ikut terisi. Pertemuan kosong
// TIDAK mengosongkan.
const pasSaja = susunRaport({
  kelas: [{ id: 'k1', name: 'X TKJ 1', wali: '' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1')],
  buku: [{ id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', guru: 'G', kkm: 75 }],
  pertemuan: [], kehadiran: [],
  nilai: [n('bi', 'a', 'pas', '90'), n('bi', 'b', 'tugas', '80'), n('bi', 'b', 'pas', '70'),
    n('bi', 'c', 'tugas', '80'), n('bi', 'c', 'pts', '80'), n('bi', 'c', 'pas', '80')]
})
const pasPer = Object.fromEntries(pasSaja.map(x => [x.id, x]))
assert.equal(pasPer.a.mapel[0].nilai, null)
assert.equal(pasPer.a.mapel[0].kurang, 'Tugas, PTS')
assert.equal(pasPer.b.mapel[0].nilai, null)
assert.equal(pasPer.b.mapel[0].kurang, 'PTS')
assert.equal(pasPer.c.mapel[0].nilai, 80) // lengkap walau tanpa catatan pertemuan
assert.equal(pasPer.c.mapel[0].kurang, '')

// Kasus Rasya XII TKJ 2 persis: Matematika PAS kosong, Kewirausahaan PTS+PAS
// kosong -> dua-duanya strip di leger, tidak masuk jumlah/rata-rata, tidak
// menggeser katrol teman yang lengkap, popup menyebut semua komponen kurang.
const bukuRasya = [
  { id: 'mtk', kelas_id: 'k1', mapel: 'Matematika', guru: 'G', kkm: 85 },
  { id: 'kwu', kelas_id: 'k1', mapel: 'Kewirausahaan', guru: 'G', kkm: 85 },
  { id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', guru: 'G', kkm: 85 }
]
const nilaiRasya = [
  n('mtk', 'rasya', 'tugas', '75'), n('mtk', 'rasya', 'tugas', '60'), n('mtk', 'rasya', 'tugas', '65'), n('mtk', 'rasya', 'pts', '90'),
  n('kwu', 'rasya', 'tugas', '72'),
  n('bi', 'rasya', 'tugas', '80'), n('bi', 'rasya', 'pts', '80'), n('bi', 'rasya', 'pas', '80'),
  ...['mtk', 'kwu', 'bi'].flatMap(b => [n(b, 'teman', 'tugas', '80'), n(b, 'teman', 'pts', '80'), n(b, 'teman', 'pas', '80')])
]
const rasyaHasil = susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'XII TKJ 2', wali: '' }],
  siswa: [siswa('rasya', 'k1'), siswa('teman', 'k1')],
  buku: bukuRasya,
  pertemuan: bukuRasya.map(b => ({ buku_id: b.id, pertemuan_ke: 1 })),
  kehadiran: [], nilai: nilaiRasya
})
const rasya = rasyaHasil.find(x => x.id === 'rasya')
const teman = rasyaHasil.find(x => x.id === 'teman')
const mapelRasya = Object.fromEntries(rasya.mapel.map(m => [m.mapel, m]))
assert.equal(mapelRasya.Matematika.nilai, null, 'Matematika PAS kosong -> strip, bukan 86')
assert.equal(mapelRasya.Matematika.kurang, 'PAS')
assert.equal(mapelRasya.Kewirausahaan.nilai, null, 'Kewirausahaan PTS+PAS kosong -> strip, bukan 87')
assert.equal(mapelRasya.Kewirausahaan.kurang, 'PTS, PAS')
assert.equal(rasya.status, 'Belum Lengkap')
assert.equal(rasya.jumlah, mapelRasya['Bahasa Indonesia'].nilai, 'jumlah hanya mapel lengkap')
assert.equal(rasya.rataRata, mapelRasya['Bahasa Indonesia'].nilai, 'rata-rata hanya mapel lengkap')
assert.equal(teman.mapel.find(m => m.mapel === 'Matematika').nilai, 95, 'katrol hanya dari siswa lengkap (min=maks -> tertinggi XII)')
// Manual Leger eksplisit tetap menimpa (keputusan manusia), mapel lain tetap strip.
const rasyaManual = susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'XII TKJ 2', wali: '' }],
  siswa: [siswa('rasya', 'k1'), siswa('teman', 'k1')],
  buku: bukuRasya,
  pertemuan: bukuRasya.map(b => ({ buku_id: b.id, pertemuan_ke: 1 })),
  kehadiran: [], nilai: nilaiRasya,
  nilaiManual: [{ student_id: 'rasya', buku_id: 'mtk', nilai: 88 }]
}).find(x => x.id === 'rasya')
assert.equal(rasyaManual.mapel.find(m => m.mapel === 'Matematika').nilai, 88, 'manual Leger tetap berlaku')
assert.equal(rasyaManual.mapel.find(m => m.mapel === 'Kewirausahaan').nilai, null)
assert.equal(rasyaManual.status, 'Belum Lengkap')

assert.deepEqual(rentangSemester('2026/2027', 1), { dari: '2026-07-01', sampai: '2026-12-31' })
assert.deepEqual(rentangSemester('2026/2027', 2), { dari: '2027-01-01', sampai: '2027-06-30' })

console.log('raport: semua tes lulus')

// ---- Dokumen raport cetak ----
import { terbilangNilai as terbilang, deskripsiKemajuan, persenHari, kelompokRapor } from '../app/composables/raportCore.ts'
assert.equal(terbilang(82), 'Delapan Puluh Dua')
assert.equal(terbilang(80), 'Delapan Puluh')
assert.equal(terbilang(74), 'Tujuh Puluh Empat')
assert.equal(terbilang(100), 'Seratus')
assert.equal(terbilang(11), 'Sebelas')
assert.equal(terbilang(15), 'Lima Belas')
// Contoh PDF sekolah, KKM 77
assert.deepEqual([74, 76, 77, 79, 80, 81, 82, 85].map(v => deskripsiKemajuan(v, 77)),
  ['Belum Tuntas', 'Belum Tuntas', 'Tuntas', 'Tuntas dan Tercapai', 'Tuntas dan Tercapai', 'Terlampaui', 'Terlampaui Baik Sekali', 'Terlampaui Baik Sekali'])
assert.equal(persenHari(3, 100), 3)
assert.equal(persenHari(3, 0), null)
assert.equal(persenHari(200, 100), 100)

const mp = (mapel, kategori) => ({ mapel, kategori })
const k = kelompokRapor([
  mp('Matematika', 'Muatan Kewilayahan'), mp('Bahasa Indonesia', 'Muatan Nasional'),
  mp('Sistem Komputer', 'Muatan Peminatan Kejuruan'), mp('Tahsin', 'Kelompok Muatan Lokal'), mp('Tahfidz', 'Kelompok Muatan Lokal')
], 'SMK')
assert.deepEqual(k.map(g => g.judul), ['I MUATAN NASIONAL', 'II MUATAN KEWILAYAHAN', 'III MUATAN PEMINATAN KEJURUAN', 'IV MUATAN LOKAL'])
assert.deepEqual(k[2].baris.map(b => `${b.no}|${b.nama}`), ['3|Sistem Komputer'])
assert.deepEqual(k[3].baris.map(b => `${b.no}|${b.nama}`), ['4|Tahsin', '5|Tahfidz'])
// Kelompok kosong dilewati sehingga nomor romawi tetap berurutan; SMP: III
// Muatan Unggulan hanya tampil untuk mapel terjadwal rombel itu (tidak ada
// yang terjadwal = kelompok hilang, IV naik romawi), IV Kelompok Muatan
// Lokal selalu tampil lengkap (baris kosong bila subjeknya tidak ada).
const hanyaMtk = kelompokRapor([mp('Matematika', 'Muatan Kewilayahan')], 'SMP')
assert.deepEqual(hanyaMtk.map(g => g.judul), ['I. MUATAN KEWILAYAHAN', 'II. KELOMPOK MUATAN LOKAL'])
assert.deepEqual(hanyaMtk[1].baris.map(b => b.nama), ['Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'])

// ---- Katrol & ketentuan SMK (angka dari file nilai Bahasa Indonesia X. AK: min asli 49,5, maks 91,5) ----
import { katrol, ketentuanNilai, HARI_EFEKTIF } from '../app/composables/raportCore.ts'
const kx = ketentuanNilai('X. AK', 1)
assert.deepEqual(kx, { kkm: 75, tertinggi: 85, terendah: 72 })
assert.deepEqual(ketentuanNilai('XI TKJ 2', 2), { kkm: 82, tertinggi: 91, terendah: 79 })
assert.deepEqual(ketentuanNilai('XII AK', 1), { kkm: 85, tertinggi: 95, terendah: 82 })
assert.equal(ketentuanNilai('Kelas SPMB 2027', 1), null)
assert.equal(Math.round(katrol(85.33333, 49.5, 91.5, kx) * 1000) / 1000, 83.091)
assert.equal(Math.round(katrol(89, 49.5, 91.5, kx) * 1000) / 1000, 84.226)
assert.equal(Math.round(katrol(71, 49.5, 91.5, kx)), 79)
assert.equal(katrol(80, 80, 80, kx), 85)

const nk = (id, pts) => [n('bi', id, 'tugas', '100'), n('bi', id, 'pts', String(pts))]
const smk = susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'X AK', wali: 'W' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1')],
  buku: [{ id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', kategori: 'Muatan Nasional', guru: 'G', kkm: 60 }],
  pertemuan: [{ buku_id: 'bi', pertemuan_ke: 1 }],
  kehadiran: [],
  // asli sementara = 30 + 20 + PTS x 0,5 -> 100, 75, 50
  nilai: [...nk('a', 100), ...nk('b', 50), ...nk('c', 0)]
})
const ps = Object.fromEntries(smk.map(s => [s.id, s]))
assert.deepEqual(['a', 'b', 'c'].map(id => ps[id].mapel[0].nilaiAsli), [100, 75, 50])
assert.deepEqual(['a', 'b', 'c'].map(id => ps[id].mapel[0].nilai), [85, 79, 72]) // 78,5 dibulatkan 79
assert.equal(ps.a.mapel[0].kkm, 75)
assert.equal(ps.c.ketuntasan, 'Remedial')
assert.equal(ps.a.jumlah, 85)
assert.equal(ps.a.peringkat, 1)
assert.equal(ps.a.hariEfektif, HARI_EFEKTIF)
assert.equal(persenHari(7, HARI_EFEKTIF), 6) // 7/120 = 5,8%
// ---- Nilai ekstrakurikuler ----
import { barisEkskulRapor, rapikanEkskul, keteranganEkskul } from '../app/composables/raportCore.ts'
// SMK tanpa Muhadoroh tersimpan: tetap muncul di baris pertama, minimal 4 baris
assert.deepEqual(barisEkskulRapor([{ nama: 'Futsal', nilai: 'A' }], 'SMK'), [{ nama: 'Muhadoroh', nilai: null }, { nama: 'Futsal', nilai: 'A' }, null, null])
assert.deepEqual(barisEkskulRapor([{ nama: 'Futsal', nilai: 'A' }], 'SMP').map(e => e?.nama ?? null), ['Pramuka', 'Futsal', null, null])
// lebih dari 4 ekskul tetap tampil semua, Muhadoroh dipindah ke atas
const banyak = ['Futsal', 'Basket', 'Voli', 'Hadroh', 'Muhadoroh'].map(nama => ({ nama, nilai: 'B' }))
assert.deepEqual(barisEkskulRapor(banyak, 'SMK').map(e => e.nama), ['Muhadoroh', 'Futsal', 'Basket', 'Voli', 'Hadroh'])
assert.equal(keteranganEkskul('B'), 'Baik')
assert.equal(keteranganEkskul(null), '-')
// rapikan: baris kosong & Muhadoroh tanpa nilai dibuang, nama ganda ditolak
assert.deepEqual(rapikanEkskul([{ nama: 'Muhadoroh', nilai: null }, { nama: '  Seni   Musik ', nilai: 'A' }, { nama: '', nilai: 'B' }], 'SMK'),
  { baris: [{ nama: 'Seni Musik', nilai: 'A' }], galat: '' })
assert.match(rapikanEkskul([{ nama: 'Futsal', nilai: 'A' }, { nama: 'futsal', nilai: 'B' }], 'SMK').galat, /dua kali/)
assert.deepEqual(susunRaport({ grade: 'SMK', kelas: [{ id: 'k1', name: 'X', wali: '' }], siswa: [siswa('a', 'k1')], buku: [], pertemuan: [], kehadiran: [], nilai: [],
  ekskul: [{ student_id: 'a', nama: 'Futsal', nilai: 'A', urutan: 1 }, { student_id: 'a', nama: 'Muhadoroh', nilai: 'B', urutan: 0 }] })[0].ekskul.map(e => e.nama), ['Muhadoroh', 'Futsal'])
// ---- Leger & keputusan ----
import { opsiKeputusan, kalimatKeputusan, kolomLeger } from '../app/composables/raportCore.ts'
assert.deepEqual(opsiKeputusan('X TKJ 1'), ['Naik Kelas', 'Naik Bersyarat', 'Tidak Naik Kelas'])
assert.deepEqual(opsiKeputusan('XII AK'), ['Lulus', 'Tidak Lulus'])
assert.deepEqual(opsiKeputusan('IX A'), ['Lulus', 'Tidak Lulus'])
assert.equal(kalimatKeputusan('Naik Kelas', 'XI. AK'), 'Berdasarkan hasil rapat kenaikan kelas, dan pencapaian nilai KKM, peserta didik dinyatakan naik ke kelas XII (Dua Belas)')
assert.equal(kalimatKeputusan('Tidak Naik Kelas', 'X TKJ 3'), 'Berdasarkan hasil rapat kenaikan kelas, dan pencapaian nilai KKM, peserta didik dinyatakan tidak naik kelas')
assert.equal(kalimatKeputusan('', 'X TKJ 3'), '')
assert.equal(susunRaport({ kelas: [{ id: 'k1', name: 'X', wali: '' }], siswa: [siswa('a', 'k1')], buku: [], pertemuan: [], kehadiran: [], nilai: [],
  keputusan: [{ student_id: 'a', keputusan: 'Naik Kelas' }] })[0].keputusan, 'Naik Kelas')
assert.deepEqual(kolomLeger(smk, 'SMK').map(k => `${k.nama}|${k.kkm}`), ['Bahasa Indonesia|75', 'Ujian Praktik|75', "Tahsin Qur'an|75", "Tahfidz Qur'an|75", 'Unggul Bahasa|75', 'Praktik Ibadah|75'])
assert.deepEqual(kolomLeger([], 'SMK'), [])
// ---- Nilai manual Leger (0127) ----
import { ringkasNilai, peringkatRombel } from '../app/composables/raportCore.ts'
const man = susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'X AK', wali: 'W' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1')],
  buku: [{ id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', kategori: 'Muatan Nasional', guru: 'G', kkm: 60 }],
  pertemuan: [{ buku_id: 'bi', pertemuan_ke: 1 }],
  kehadiran: [],
  nilai: [...nk('a', 100), ...nk('b', 50), ...nk('c', 0)],
  // c diubah manual jadi 90: katrol a & b tetap memakai nilai asli c (50) sebagai minimum
  nilaiManual: [{ student_id: 'c', buku_id: 'bi', nilai: 90 }, { student_id: 'c', buku_id: 'buku-semester-lain', nilai: 10 }]
})
const pm = Object.fromEntries(man.map(s => [s.id, s]))
assert.deepEqual(['a', 'b', 'c'].map(id => pm[id].mapel[0].nilai), [85, 79, 90])
assert.equal(pm.c.mapel[0].manual, true)
assert.equal(pm.c.mapel[0].nilaiOtomatis, 72)
assert.equal(pm.c.peringkat, 1)
assert.equal(pm.c.ketuntasan, 'Tuntas')
// ubah di Leger: kembali otomatis -> ringkasan & peringkat dihitung ulang
pm.c.mapel[0].nilai = pm.c.mapel[0].nilaiOtomatis; pm.c.mapel[0].manual = false
ringkasNilai(pm.c); peringkatRombel(man)
assert.equal(pm.c.jumlah, 72)
assert.equal(pm.c.peringkat, 3)
assert.equal(pm.a.peringkat, 1)
console.log('Raport dokumen cetak OK')

// ---- Urutan mapel SMK & ekskul leger (Master Data SMK, tab Mata Pelajaran / Legger) ----
import { pisahEkskul, jumlahEkskulPilihan } from '../app/composables/raportCore.ts'
const acak = kelompokRapor([
  mp('Bahasa Indonesia', 'Muatan Nasional'), mp('Kewirausahaan', 'Muatan Nasional'), mp('Pendidikan Agama Islam dan Budi Pekerti', 'Muatan Nasional'),
  mp('Pendidikan Pancasila', 'Muatan Nasional'), mp('Bahasa Inggris', 'Muatan Kewilayahan'), mp('Matematika', 'Muatan Kewilayahan'),
  mp('Praktik Ibadah', 'Kelompok Muatan Lokal'), mp('Unggul Bahasa', 'Kelompok Muatan Lokal'), mp("Tahfidz Qur'an", 'Kelompok Muatan Lokal'), mp("Tahsin Qur'an", 'Kelompok Muatan Lokal')
], 'SMK').flatMap(g => g.baris.map(b => b.nama))
assert.deepEqual(acak, ['Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Kewirausahaan',
  'Matematika', 'Bahasa Inggris', "Tahsin Qur'an", "Tahfidz Qur'an", 'Unggul Bahasa', 'Praktik Ibadah'])
assert.deepEqual(pisahEkskul([{ nama: 'Muhadoroh', nilai: 'B' }, { nama: 'Futsal', nilai: 'A' }], 'SMK'), { wajib: 'B', pilihan: [{ nama: 'Futsal', nilai: 'A' }] })
assert.equal(pisahEkskul([{ nama: 'Muhadoroh', nilai: 'B' }], 'SMP').pilihan.length, 1)
assert.equal(jumlahEkskulPilihan([{ ekskul: [] }], 'SMK'), 1)
assert.equal(jumlahEkskulPilihan([{ ekskul: [{ nama: 'Muhadoroh', nilai: 'A' }, { nama: 'A', nilai: 'A' }, { nama: 'B', nilai: 'A' }] }, { ekskul: [] }], 'SMK'), 2)
console.log('raport: urutan mapel & ekskul leger lulus')
// SMK: mapel Muhadoroh tidak masuk daftar mapel (dinilai di kolom Ekskul); SMP tetap
const bukuMuh = [{ id: 'm1', kelas_id: 'k1', mapel: 'Muhadoroh', kategori: 'Kelompok Muatan Lokal', guru: 'G', kkm: 75 }, { id: 'm2', kelas_id: 'k1', mapel: 'Matematika', kategori: 'Muatan Kewilayahan', guru: 'G', kkm: 75 }]
const dasarMuh = { kelas: [{ id: 'k1', name: 'XII AK', wali: '' }], siswa: [siswa('a', 'k1')], buku: bukuMuh, pertemuan: [], kehadiran: [], nilai: [] }
const MULOK4 = ["Tahsin Qur'an", "Tahfidz Qur'an", 'Unggul Bahasa', 'Praktik Ibadah']
assert.deepEqual(susunRaport({ ...dasarMuh, grade: 'SMK', semester: 1 })[0].mapel.map(m => m.mapel), ['Matematika', 'Ujian Praktik', ...MULOK4])
assert.deepEqual(susunRaport({ ...dasarMuh, grade: 'SMP', semester: 1 })[0].mapel.map(m => m.mapel),
  ['Matematika', 'Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa', 'Ujian Praktik'],
  'SMP: buku Mulok tidak jadi baris mapel; IV selalu 5 baris manual')
console.log('raport: Muhadoroh SMK di ekskul lulus')
// Mapel jadwal tanpa buku Agenda tetap jadi kolom leger (kosong, ditandai tanpaBuku)
const jd = susunRaport({ grade: 'SMK', semester: 1, kelas: [{ id: 'k1', name: 'XII AK', wali: '' }], siswa: [siswa('a', 'k1')],
  buku: [{ id: 'b1', kelas_id: 'k1', mapel: 'Matematika', kategori: 'Muatan Kewilayahan', guru: 'G', kkm: 75 },
    { id: 'jadwal:k1:m9', kelas_id: 'k1', mapel: 'Akuntansi Keuangan', kategori: 'Muatan Peminatan Kejuruan', guru: '', kkm: 75, tanpaBuku: true }],
  pertemuan: [], kehadiran: [], nilai: [] })
assert.deepEqual(kolomLeger(jd, 'SMK').map(k => `${k.nama}|${k.kkm}|${k.tanpaBuku}`), ['Matematika|85|false', 'Ujian Praktik|85|false', 'Akuntansi Keuangan|85|true',
  "Tahsin Qur'an|85|false", "Tahfidz Qur'an|85|false", 'Unggul Bahasa|85|false', 'Praktik Ibadah|85|false'])
assert.equal(jd[0].mapel.find(m => m.tanpaBuku).nilai, null)
console.log('raport: mapel jadwal tanpa buku lulus')
// Ujian Praktik SMK (0128): baris di II Muatan Kewilayahan, nilai manual, kosong tidak menahan Siap Cetak
const up = (grade, praktik, mulok = []) => susunRaport({ grade, semester: 1, kelas: [{ id: 'k1', name: 'XII AK', wali: '' }], siswa: [siswa('a', 'k1')],
  buku: [{ id: 'b1', kelas_id: 'k1', mapel: 'Matematika', kategori: 'Muatan Kewilayahan', guru: 'G', kkm: 75 }],
  pertemuan: [], kehadiran: [], nilai: [], nilaiManual: [{ student_id: 'a', buku_id: 'b1', nilai: 90 }], ujianPraktik: praktik, mulok })[0]
const up1 = up('SMK', [{ student_id: 'a', nilai: 80 }])
assert.deepEqual(kelompokRapor(up1.mapel, 'SMK').map(g => `${g.judul}:${g.baris.map(b => b.nama).join('/')}`), ['I MUATAN KEWILAYAHAN:Matematika/Ujian Praktik', "II MUATAN LOKAL:Tahsin Qur'an/Tahfidz Qur'an/Unggul Bahasa/Praktik Ibadah"])
assert.equal(up1.jumlah, 170)
assert.equal(up1.mapel.find(m => m.ujianPraktik).kkm, 85)
const mulokPenuh = MULOK4.map(mulok => ({ student_id: 'a', mulok, nilai: 95 }))
const up0 = up('SMK', [], mulokPenuh)
assert.equal(up0.jumlah, 90 + 4 * 95)
assert.equal(up0.status, 'Siap Cetak')
// Mulok kosong menahan Siap Cetak (wajib semua tingkat)
assert.equal(up('SMK', [], mulokPenuh.slice(1)).status, 'Belum Lengkap')
// SMP juga ada Ujian Praktik, sama persis: II Muatan Kewilayahan, kosong
// tidak menahan status; mapel terpilih (0178) masuk label, posisi tidak geser.
const upSmp = up('SMP', [{ student_id: 'a', nilai: 80 }])
assert.equal(upSmp.mapel.find(m => m.ujianPraktik).nilai, 80)
assert.equal(upSmp.mapel.find(m => m.ujianPraktik).mapel, 'Ujian Praktik') // belum dipilih = polos
const upLabel = (grade, mapel) => susunRaport({ grade, semester: 1, kelas: [{ id: 'k1', name: grade === 'SMP' ? '7.1' : 'XII AK', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [{ id: 'b1', kelas_id: 'k1', mapel: 'Bahasa Indonesia', kategori: 'Muatan Nasional', guru: 'G', kkm: 75 },
    { id: 'b2', kelas_id: 'k1', mapel: 'Matematika', kategori: 'Muatan Kewilayahan', guru: 'G', kkm: 75 },
    { id: 'b3', kelas_id: 'k1', mapel: grade === 'SMP' ? 'Teknologi Informasi dan Komunikasi' : 'Projek IPAS', kategori: 'Muatan Kewilayahan', guru: 'G', kkm: 75 }],
  pertemuan: [], kehadiran: [], nilai: [], ujianPraktik: [{ student_id: 'a', nilai: 88 }],
  ujianPraktikMapel: [{ kelas_id: 'k1', mapel }] })[0]
for (const grade of ['SMP', 'SMK']) {
  const r = upLabel(grade, 'Bahasa Indonesia')
  const barisPraktik = r.mapel.find(m => m.ujianPraktik)
  assert.equal(barisPraktik.mapel, 'Ujian Praktik (Bahasa Indonesia)', `${grade} label terpilih`)
  assert.equal(barisPraktik.nilai, 88)
  const grup = kelompokRapor(r.mapel, grade)
  const kewilayahan = grup.find(g => g.judul.includes('MUATAN KEWILAYAHAN'))
  assert.equal(kewilayahan.baris[kewilayahan.baris.length - 1].nama, 'Ujian Praktik (Bahasa Indonesia)', `${grade} akhir II, tidak ikut posisi Bahasa Indonesia`)
  assert.ok(kolomLeger([r], grade).some(k => k.nama === 'Ujian Praktik (Bahasa Indonesia)' && k.ujianPraktik), `${grade} kolom leger berlabel`)
  // Ganti mapel: label berubah, nilai + posisi tetap.
  const ganti = upLabel(grade, 'Matematika')
  assert.equal(ganti.mapel.find(m => m.ujianPraktik).mapel, 'Ujian Praktik (Matematika)')
  assert.equal(ganti.mapel.find(m => m.ujianPraktik).nilai, 88)
  assert.equal(ganti.jumlah, r.jumlah)
}
console.log('raport: Ujian Praktik SMP+SMK pilih mapel lulus')
// Mulok SMK (0131): mapel jadwal berkategori Mulok (mis. Monitoring) diganti 4 Mulok isian manual
const mj = susunRaport({ grade: 'SMK', semester: 1, kelas: [{ id: 'k1', name: 'X AK', wali: '' }], siswa: [siswa('a', 'k1')],
  buku: [{ id: 'b1', kelas_id: 'k1', mapel: 'Monitoring', kategori: 'Kelompok Muatan Lokal', guru: 'G', kkm: 75 },
    { id: 'b2', kelas_id: 'k1', mapel: 'Tahsin dan Tahfidz', kategori: 'Kelompok Muatan Lokal', guru: 'G', kkm: 75 }],
  pertemuan: [], kehadiran: [], nilai: [], mulok: [{ student_id: 'a', mulok: 'Unggul Bahasa', nilai: 88 }] })[0]
assert.deepEqual(mj.mapel.filter(m => m.mulok).map(m => `${m.mapel}:${m.nilai}`), ["Tahsin Qur'an:null", "Tahfidz Qur'an:null", 'Unggul Bahasa:88', 'Praktik Ibadah:null'])
assert.equal(mj.mapel.some(m => m.mapel === 'Monitoring' || m.mapel === 'Tahsin dan Tahfidz'), false)
assert.equal(mj.mapel.find(m => m.mulok).kkm, 75)
console.log('raport: Mulok SMK lulus')

// ---- SMP (raport Excel SMP IT BCA 9.2 & Format Nilai IPA ASTS) ----
// Ketentuan per tingkat-semester & katrol: 7.1 IPA, nilai asli min 60,678 / maks 83,964 -> 80,75 jadi 83,2
assert.deepEqual(ketentuanNilai('7.1', 1), { kkm: 75, tertinggi: 85, terendah: 72 })
assert.deepEqual(ketentuanNilai('8.3', 1), { kkm: 77, tertinggi: 88, terendah: 74 })
assert.deepEqual(ketentuanNilai('9.2', 2), { kkm: 80, tertinggi: 95, terendah: 77 })
assert.deepEqual(ketentuanNilai('VIII-1', 2), { kkm: 78, tertinggi: 91, terendah: 75 })
assert.equal(Math.round(katrol(80.75, 60.67857143, 83.96428571, ketentuanNilai('7.1', 1)) * 1000) / 1000, 83.206)
// Keputusan: 7 & 8 naik ke kelas angka, 9 lulus
assert.deepEqual(opsiKeputusan('9.2'), ['Lulus', 'Tidak Lulus'])
assert.deepEqual(opsiKeputusan('8.1'), ['Naik Kelas', 'Naik Bersyarat', 'Tidak Naik Kelas'])
assert.match(kalimatKeputusan('Naik Kelas', '7.4'), /naik ke kelas 8 \(Delapan\)$/)
assert.match(kalimatKeputusan('Naik Kelas', '8.2'), /naik ke kelas 9 \(Sembilan\)$/)
// Pramuka & Ekskul bukan mapel; Seni dan Prakarya jadi dua baris; Unggul
// Tahfidz (Keunggulan) masuk III; buku Yanbu'a (Mulok) tidak jadi baris.
const bs = (id, mapel, kategori, kategoriTambahan) => ({ id, kelas_id: 'k1', mapel, kategori, kategoriTambahan, guru: 'G', kkm: 75 })
const ns = (b, id, pts) => [n(b, id, 'tugas', '100'), n(b, id, 'pts', String(pts))]
const smp = susunRaport({
  grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '9.2', wali: 'W' }], siswa: [siswa('a', 'k1'), siswa('b', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'), bs('sp', 'Seni dan Prakarya', 'Muatan Kewilayahan'),
    bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan'), bs('ts', "Yanbu'a Tahsin Al-Qur'an", 'Kelompok Muatan Lokal'),
    bs('pr', 'Pramuka', 'Kelompok Muatan Lokal'), bs('ek', 'Ekskul', 'Kelompok Muatan Lokal'), bs('pai', 'Pendidikan Agama Islam', 'Muatan Nasional')],
  pertemuan: ['mtk', 'sp', 'tf', 'ts', 'pai'].map(b => ({ buku_id: b, pertemuan_ke: 1 })), kehadiran: [],
  // asli = 50 + PTS/2 -> a 100, b 75 -> katrol kelas 9 ganjil: a 95, b 76
  nilai: ['mtk', 'sp', 'tf', 'ts', 'pai'].flatMap(b => [...ns(b, 'a', 100), ...ns(b, 'b', 50)])
})
const sa = smp.find(s => s.id === 'a')
// Master terpisah (26 Des 2026): Unggul Tahfidz III dari Agenda; IV tepat
// 5 baris manual (kosong tanpa isian Leger, buku Yanbu'a tidak fallback).
assert.deepEqual(sa.mapel.map(m => m.mapel).sort(), ['Matematika', 'Pendidikan Agama Islam', 'Prakarya', 'Seni Budaya', "Tahsin Al-Qur'an", 'Ubudiyah', 'Ujian Praktik', 'Unggul Bahasa', 'Unggul Office', 'Unggul Tahfidz', "Unggul Tahfidz Qur'an"])
assert.deepEqual(sa.mapel.map(m => `${m.nilai}|${m.kkm}`)[0], '95|79')
assert.equal(smp.find(s => s.id === 'b').mapel[0].nilai, 76)
assert.equal(sa.jumlah, 95 * 5) // PAI, Matematika, Seni, Prakarya, Unggul Tahfidz; IV kosong tidak terhitung
assert.deepEqual(kelompokRapor(sa.mapel, 'SMP').map(g => `${g.judul}:${g.baris.map(b => `${b.no}|${b.nama}`).join('/')}`), [
  'I. MUATAN NASIONAL:1|Pendidikan Agama Islam/2|Matematika',
  'II. MUATAN KEWILAYAHAN:3|Seni Budaya/4|Prakarya/5|Ujian Praktik',
  'III. MUATAN UNGGULAN:6|Unggul Tahfidz',
  "IV. KELOMPOK MUATAN LOKAL:7|Ubudiyah/8|Tahsin Al-Qur'an/9|Unggul Tahfidz Qur'an/10|Unggul Office/11|Unggul Bahasa"
])
// Kunci kolom per kelompok + nama master + bukuId: kolom dobel tidak tabrakan.
assert.deepEqual(kolomLeger(smp, 'SMP').map(k => k.kunci), ['pai:Pendidikan Agama Islam', 'mtk:Matematika', 'sp:Seni Budaya', 'sp:Prakarya', 'ujian-praktik:Ujian Praktik', 'unggulan:tf:Unggul Tahfidz',
  'mulok:mulok-smp:Ubudiyah:Ubudiyah', "mulok:mulok-smp:Tahsin Al-Qur'an:Tahsin Al-Qur'an", "mulok:mulok-smp:Unggul Tahfidz Qur'an:Unggul Tahfidz Qur'an", 'mulok:mulok-smp:Unggul Office:Unggul Office', 'mulok:mulok-smp:Unggul Bahasa:Unggul Bahasa'])
assert.deepEqual(kolomLeger(smp, 'SMP').map(k => k.nama), ['Pendidikan Agama Islam', 'Matematika', 'Seni Budaya', 'Prakarya', 'Ujian Praktik', 'Unggul Tahfidz',
  'Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'])
assert.deepEqual(kolomLeger(smp, 'SMP').map(k => k.kelompok), ['I. MUATAN NASIONAL', 'I. MUATAN NASIONAL', 'II. MUATAN KEWILAYAHAN', 'II. MUATAN KEWILAYAHAN', 'II. MUATAN KEWILAYAHAN', 'III. MUATAN UNGGULAN',
  'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL'])
// ICT (Keunggulan murni) mengisi III; Pramuka jadi kolom ekskul wajib leger
const ict = kelompokRapor([{ mapel: 'ICT', kategori: 'Muatan Keunggulan' }, { mapel: 'Matematika', kategori: 'Muatan Nasional' }], 'SMP')
assert.deepEqual(ict.map(g => g.judul), ['I. MUATAN NASIONAL', 'II. MUATAN UNGGULAN', 'III. KELOMPOK MUATAN LOKAL'])
assert.deepEqual(ict[1].baris.map(b => b.nama), ['ICT'])
assert.deepEqual(pisahEkskul([{ nama: 'Futsal', nilai: 'A' }, { nama: 'Pramuka', nilai: 'B' }], 'SMP'), { wajib: 'B', pilihan: [{ nama: 'Futsal', nilai: 'A' }] })
assert.deepEqual(rapikanEkskul([{ nama: 'Pramuka', nilai: null }], 'SMP').baris, [])
console.log('raport: penyesuaian SMP lulus')
// Struktur SMP keputusan user 26 Des 2026: III Muatan Unggulan mapel aktif
// Agenda + IV Kelompok Muatan Lokal master terpisah isian manual Leger +
// Ujian Praktik di akhir II Muatan Kewilayahan, total 20 baris.
import { MAPEL_UNGGULAN_SMP, MAPEL_MULOK_SMP, adalahMapelUnggulanSmp, adalahMapelMulokSmp, adalahMapelKhususSmp, namaTampilUnggulanSmp, namaTampilMulokSmp } from '../app/composables/raportSmp.ts'
assert.deepEqual([...MAPEL_UNGGULAN_SMP], ['Unggul Bahasa', 'ICT', 'Unggul Tahfidz'])
assert.deepEqual([...MAPEL_MULOK_SMP], ['Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'])
assert.equal(namaTampilUnggulanSmp('Unggul Tahfidz'), 'Unggul Tahfidz')
assert.equal(namaTampilUnggulanSmp('English Club'), 'Unggul Bahasa') // nama lama sebelum rename 0189
assert.equal(namaTampilMulokSmp("Yanbu'a Tahsin Al-Qur'an"), "Tahsin Al-Qur'an")
assert.equal(namaTampilMulokSmp("Unggul Tahfidz Qur'an"), "Unggul Tahfidz Qur'an")
assert.equal(adalahMapelUnggulanSmp('ICT', 'Muatan Keunggulan'), true)
assert.equal(adalahMapelUnggulanSmp('Unggul Bahasa', 'Muatan Keunggulan'), true)
assert.equal(adalahMapelUnggulanSmp('Unggul Bahasa', 'Kelompok Muatan Lokal'), false, 'nama sama beda kategori = subjek beda')
assert.equal(adalahMapelMulokSmp('Unggul Bahasa', 'Kelompok Muatan Lokal'), true)
assert.equal(adalahMapelMulokSmp("Unggul Tahfidz Qur'an", 'Kelompok Muatan Lokal'), true)
assert.equal(adalahMapelUnggulanSmp("Tahfidzul Qur'an", 'Muatan Keunggulan'), true, 'nama lama TAQA sebelum rename 0189 = Unggul Tahfidz III')
assert.equal(adalahMapelUnggulanSmp("Unggul Tahfidz Qur'an", 'Kelompok Muatan Lokal'), false, 'Unggul Tahfidz Qur\'an IV berkategori Mulok bukan III')
assert.equal(adalahMapelMulokSmp("Yanbu'a Tahsin Al-Qur'an", 'Kelompok Muatan Lokal'), true)
assert.equal(adalahMapelKhususSmp('ICT', 'Muatan Keunggulan'), true)
assert.equal(adalahMapelKhususSmp('Matematika', 'Muatan Nasional'), false)
// 14 buku aktif (11 I-II + 3 III terjadwal) + Ujian Praktik + 5 IV manual
// -> 20 baris bernomor. IV tidak butuh buku/subjek Agenda sama sekali.
const buku19 = [
  bs('pai', 'Pendidikan Agama Islam', 'Muatan Nasional'), bs('ppkn', 'Pendidikan Pancasila dan Kewarganegaraan', 'Muatan Nasional'),
  bs('bi', 'Bahasa Indonesia', 'Muatan Nasional'), bs('bing', 'Bahasa Inggris', 'Muatan Nasional'), bs('mtk', 'Matematika', 'Muatan Nasional'),
  bs('sb', 'Seni Budaya', 'Muatan Kewilayahan'), bs('prk', 'Prakarya', 'Muatan Kewilayahan'),
  bs('ipa', 'Ilmu Pengetahuan Alam', 'Muatan Kewilayahan'), bs('ips', 'Ilmu Pengetahuan Sosial', 'Muatan Kewilayahan'),
  bs('pjok', 'Pendidikan Jasmani, Olahraga dan Kesehatan', 'Muatan Kewilayahan'),
  bs('tik', 'Teknologi Informasi dan Komunikasi', 'Muatan Kewilayahan'),
  bs('ubh', 'Unggul Bahasa', 'Muatan Keunggulan'), bs('ict', 'ICT', 'Muatan Keunggulan'),
  bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan')
]
const rapor19 = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1')], buku: buku19, pertemuan: [], kehadiran: [], nilai: [] })[0]
assert.equal(rapor19.mapel.length, 20)
assert.deepEqual(kelompokRapor(rapor19.mapel, 'SMP').map(g => `${g.judul}:${g.baris.map(b => `${b.no}|${b.nama}`).join('/')}`), [
  'I. MUATAN NASIONAL:1|Pendidikan Agama Islam/2|Pendidikan Pancasila dan Kewarganegaraan/3|Bahasa Indonesia/4|Bahasa Inggris/5|Matematika',
  'II. MUATAN KEWILAYAHAN:6|Seni Budaya/7|Prakarya/8|Ilmu Pengetahuan Alam/9|Ilmu Pengetahuan Sosial/10|Pendidikan Jasmani, Olahraga dan Kesehatan/11|Teknologi Informasi dan Komunikasi/12|Ujian Praktik',
  'III. MUATAN UNGGULAN:13|Unggul Bahasa/14|ICT/15|Unggul Tahfidz',
  "IV. KELOMPOK MUATAN LOKAL:16|Ubudiyah/17|Tahsin Al-Qur'an/18|Unggul Tahfidz Qur'an/19|Unggul Office/20|Unggul Bahasa"
])
assert.equal(kolomLeger([rapor19], 'SMP').length, 20)
assert.equal(new Set(kolomLeger([rapor19], 'SMP').map(k => k.kunci)).size, 20)
// IV hanya manual Leger: buku Agenda IV lama (Ubudiyah/Yanbu'a/Unggul
// Office berisi PAS) TIDAK fallback; III tetap Agenda. Terhitung terpisah.
const lisan = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    bs('ubh', 'Unggul Bahasa', 'Muatan Keunggulan'), bs('ict', 'ICT', 'Muatan Keunggulan'),
    bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan'),
    bs('ubu', 'Ubudiyah', 'Kelompok Muatan Lokal'), bs('ts', "Yanbu'a Tahsin Al-Qur'an", 'Kelompok Muatan Lokal'),
    bs('uo', 'Unggul Office', 'Kelompok Muatan Lokal')],
  pertemuan: [{ buku_id: 'mtk', pertemuan_ke: 1 }, { buku_id: 'tf', pertemuan_ke: 1 }],
  kehadiran: [{ buku_id: 'tf', pertemuan_ke: 1, siswa_id: 'b', status: 'S' }],
  nilai: ['mtk', 'tf', 'ubu', 'ts'].flatMap(b => ['tugas', 'pts', 'pas'].flatMap(j => [n(b, 'a', j, '80'), n(b, 'b', j, '60')])),
  mulokSmp: [{ student_id: 'a', mulok: 'Ubudiyah', nilai: 90 }, { student_id: 'a', mulok: 'Unggul Bahasa', nilai: 88 }]
})
const la = lisan.find(s => s.id === 'a'), lb = lisan.find(s => s.id === 'b')
const baris = (s, kelompok, nama) => s.mapel.find(m => m.kelompokSmp === kelompok && (m.mulokSmp === nama || m.mapel === nama))
// katrol 7 ganjil: PAS 80 tertinggi -> 85, 60 terendah -> 72
assert.equal(baris(la, 'unggulan', 'Unggul Tahfidz').nilai, 85)
assert.equal(baris(la, 'unggulan', 'Unggul Bahasa').nilai, null) // Agenda kosong, manual IV tidak bocor ke III
assert.equal(baris(la, 'mulok', 'Ubudiyah').nilai, 90) // manual Leger
assert.equal(baris(la, 'mulok', 'Ubudiyah').manualMulok, true)
assert.equal(baris(la, 'mulok', 'Ubudiyah').nilaiOtomatis, null) // tanpa fallback Agenda
assert.equal(baris(la, 'mulok', "Tahsin Al-Qur'an").nilai, null, 'PAS buku Yanbu\'a lama tidak fallback ke IV')
assert.equal(baris(la, 'mulok', "Tahsin Al-Qur'an").manualMulok, false)
assert.equal(baris(la, 'mulok', 'Unggul Bahasa').nilai, 88)
assert.equal(baris(la, 'mulok', 'Unggul Office').nilai, null)
assert.equal(la.jumlah, 85 + 85 + 90 + 88) // mtk + III Unggul Tahfidz + IV terisi
assert.equal(la.rataRata, 87) // filled-only
assert.equal(la.status, 'Belum Lengkap') // ICT/III Unggul Bahasa/IV lain kosong
assert.equal(lb.jumlah, 72 * 2) // tanpa manual: hanya mtk + III Unggul Tahfidz
assert.equal(lb.kehadiranKbm, 50) // pertemuan mtk + Unggul Tahfidz; buku IV tidak dihitung
assert.equal(lb.absen.sakit, 1)
// Manual buku III tidak bocor ke IV (master terpisah).
const lisanManualBuku = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1')], buku: [bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan')],
  pertemuan: [], kehadiran: [], nilai: [n('tf', 'a', 'pas', '80')],
  nilaiManual: [{ student_id: 'a', buku_id: 'tf', nilai: 91 }] })[0]
assert.equal(baris(lisanManualBuku, 'unggulan', 'Unggul Tahfidz').nilai, 91)
assert.equal(baris(lisanManualBuku, 'mulok', "Unggul Tahfidz Qur'an").nilai, null, 'manual buku III tidak jadi nilai IV')
assert.equal(baris(lisanManualBuku, 'mulok', "Unggul Tahfidz Qur'an").manualMulok, false)
// III Muatan Unggulan hanya mapel terjadwal aktif rombel itu (keputusan
// user 26 Des 2026): tidak terjadwal = baris III hilang total, tidak
// terhitung jumlah/rata-rata; IV manual tetap selalu 5 baris.
const belumTerjadwal = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    { ...bs('ubh', 'Unggul Bahasa', 'Muatan Keunggulan'), unggulanTerjadwal: false },
    { ...bs('ict', 'ICT', 'Muatan Keunggulan'), unggulanTerjadwal: false },
    { ...bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan'), unggulanTerjadwal: false }],
  pertemuan: [], kehadiran: [], nilai: ['tugas', 'pts', 'pas'].flatMap(j => [n('mtk', 'a', j, '80'), n('ict', 'a', j, '90'), n('tf', 'a', j, '80')]) })[0]
assert.equal(belumTerjadwal.mapel.some(m => m.kelompokSmp === 'unggulan'), false)
assert.deepEqual(kelompokRapor(belumTerjadwal.mapel, 'SMP').map(g => g.judul),
  ['I. MUATAN NASIONAL', 'II. MUATAN KEWILAYAHAN', 'III. KELOMPOK MUATAN LOKAL'])
assert.equal(baris(belumTerjadwal, 'mulok', "Unggul Tahfidz Qur'an").nilai, null) // IV tanpa manual = kosong
assert.equal(belumTerjadwal.jumlah, 85) // hanya Matematika; III tak terjadwal tidak terhitung
assert.deepEqual(kolomLeger([belumTerjadwal], 'SMP').map(k => `${k.kelompok}|${k.nama}`),
  ['I. MUATAN NASIONAL|Matematika', 'II. MUATAN KEWILAYAHAN|Ujian Praktik',
   'III. KELOMPOK MUATAN LOKAL|Ubudiyah', "III. KELOMPOK MUATAN LOKAL|Tahsin Al-Qur'an",
   "III. KELOMPOK MUATAN LOKAL|Unggul Tahfidz Qur'an", 'III. KELOMPOK MUATAN LOKAL|Unggul Office',
   'III. KELOMPOK MUATAN LOKAL|Unggul Bahasa'], 'kolom IV selalu 5 walau tanpa buku/subjek IV')
const sebagianTerjadwal = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    { ...bs('ubh', 'Unggul Bahasa', 'Muatan Keunggulan'), unggulanTerjadwal: false },
    { ...bs('ict', 'ICT', 'Muatan Keunggulan'), unggulanTerjadwal: true }],
  pertemuan: [], kehadiran: [], nilai: [] })[0]
assert.deepEqual(kelompokRapor(sebagianTerjadwal.mapel, 'SMP').map(g => `${g.judul}:${g.baris.map(b => b.nama).join('/')}`),
  ['I. MUATAN NASIONAL:Matematika', 'II. MUATAN KEWILAYAHAN:Ujian Praktik', 'III. MUATAN UNGGULAN:ICT',
   "IV. KELOMPOK MUATAN LOKAL:Ubudiyah/Tahsin Al-Qur'an/Unggul Tahfidz Qur'an/Unggul Office/Unggul Bahasa"])
// Buku Agenda IV lama berisi PAS tidak lagi jadi nilai IV; IV kosong
// tidak menjatuhkan rata-rata, tetapi menahan Siap Cetak.
const unggulan = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'), bs('ub', 'Ubudiyah', 'Kelompok Muatan Lokal'),
    { ...bs('uo', 'Unggul Office', 'Kelompok Muatan Lokal'), tanpaBuku: true }],
  pertemuan: [{ buku_id: 'mtk', pertemuan_ke: 1 }], kehadiran: [],
  nilai: [...ns('mtk', 'a', 100), ...ns('mtk', 'b', 50), n('ub', 'a', 'pas', '80'), n('ub', 'b', 'pas', '60')] })
const ua = unggulan.find(s => s.id === 'a')
assert.equal(ua.mapel.find(m => m.mapel === 'Ubudiyah').kategori, 'Kelompok Muatan Lokal')
assert.equal(ua.mapel.find(m => m.mapel === 'Ubudiyah').kelompokSmp, 'mulok')
assert.equal(ua.mapel.find(m => m.mapel === 'Ubudiyah').nilai, null, 'PAS buku Ubudiyah lama tidak fallback')
assert.equal(ua.mapel.find(m => m.mapel === 'Unggul Office').nilai, null)
assert.equal(ua.jumlah, 85) // hanya Matematika
assert.equal(ua.rataRata, 85) // kosong tidak dihitung
assert.equal(ua.status, 'Belum Lengkap')
assert.deepEqual(kolomLeger(unggulan, 'SMP').map(k => k.nama),
  ['Matematika', 'Ujian Praktik', 'Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'])
// Header leger layar SMP: III 3 kolom + IV 5 kolom, kunci dobel tidak tabrakan.
const legerSmp = kolomLeger([rapor19], 'SMP')
assert.equal(legerSmp[11].nama, 'Ujian Praktik')
assert.equal(legerSmp[11].kelompok, 'II. MUATAN KEWILAYAHAN')
assert.deepEqual(legerSmp.slice(12).map(k => k.nama), [...MAPEL_UNGGULAN_SMP, ...MAPEL_MULOK_SMP])
assert.deepEqual(legerSmp.slice(12).map(k => k.kelompok), [
  'III. MUATAN UNGGULAN', 'III. MUATAN UNGGULAN', 'III. MUATAN UNGGULAN',
  'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL', 'IV. KELOMPOK MUATAN LOKAL'])
assert.deepEqual(legerSmp.filter(k => k.nama === 'Unggul Bahasa').map(k => k.kunci),
  ['unggulan:ubh:Unggul Bahasa', 'mulok:mulok-smp:Unggul Bahasa:Unggul Bahasa'], 'dua kolom Unggul Bahasa III/IV tidak tabrakan')
// SMK tidak berubah: Mulok SMK tetap Tahsin Qur'an/Tahfidz Qur'an (bukan label SMP).
assert.deepEqual(kelompokRapor([mp("Tahsin Qur'an", 'Kelompok Muatan Lokal'), mp("Tahfidz Qur'an", 'Kelompok Muatan Lokal'), mp('Unggul Bahasa', 'Kelompok Muatan Lokal')], 'SMK')
  .flatMap(g => g.baris.map(b => b.nama)), ["Tahsin Qur'an", "Tahfidz Qur'an", 'Unggul Bahasa'])
console.log('raport: III unggulan terjadwal + IV mulok manual SMP lulus')
// Ekskul wajib SMP hanya Pramuka: Muhadoroh tidak disarankan, tidak dianggap wajib, tidak dinaikkan ke urutan pertama
import { daftarEkskul, urutkanEkskul } from '../app/composables/raportCore.ts'
assert.equal(daftarEkskul('SMP')[0], 'Pramuka')
assert.equal(daftarEkskul('SMP').includes('Muhadoroh'), false)
assert.equal(daftarEkskul('SMK')[0], 'Muhadoroh')
assert.equal(daftarEkskul('SMK').includes('Pramuka'), false)
assert.deepEqual(urutkanEkskul([{ nama: 'Futsal' }, { nama: 'Muhadoroh' }, { nama: 'Pramuka' }], 'SMP').map(e => e.nama), ['Pramuka', 'Futsal', 'Muhadoroh'])
assert.match(rapikanEkskul([{ nama: 'Muhadoroh', nilai: 'A' }], 'SMP').galat, /hanya untuk SMK/)
assert.equal(rapikanEkskul([{ nama: 'Muhadoroh', nilai: 'A' }], 'SMK').galat, '')
assert.deepEqual(barisEkskulRapor([{ nama: 'Muhadoroh', nilai: 'A' }], 'SMP').map(e => e?.nama ?? null), ['Pramuka', 'Muhadoroh', null, null])
console.log('raport: ekskul wajib SMP Pramuka lulus')

// Peringkat ordinal unik: seri total & rata-rata tidak boleh double (temuan Leger: dua siswa 465/93 sama-sama #1)
const seriSiswa = (id, name, nis, jumlah, rataRata, nilaiMapel) => ({ id, name, nis, classId: 'k1', jumlah, rataRata, kehadiranKbm: 100, peringkat: null, jumlahDiperingkat: 0, mapel: nilaiMapel.map(nilai => ({ nilai, kkm: 85 })) })
const seri = [
  seriSiswa('x', 'Bima', '2', 465, 93, [93, 93, 93, 93, 93]),
  seriSiswa('y', 'Andi', '1', 465, 93, [93, 93, 93, 93, 93]),
  seriSiswa('z', 'Citra', '3', 465, 93, [95, 95, 95, 90, 90]),
  seriSiswa('w', 'Dedi', '4', null, null, [])
]
peringkatRombel(seri)
const psr = Object.fromEntries(seri.map(s => [s.id, s.peringkat]))
// z menang penentu nilai mapel tertinggi; x/y identik -> nama A-Z; w tanpa nilai paling bawah
assert.deepEqual(psr, { z: 1, y: 2, x: 3, w: 4 })
assert.equal(new Set(Object.values(psr)).size, 4)
// stabil antar reload: urutan input dibalik, peringkat sama
const seri2 = [...seri].reverse().map(s => ({ ...s, peringkat: null }))
peringkatRombel(seri2)
assert.deepEqual(Object.fromEntries(seri2.map(s => [s.id, s.peringkat])), psr)
console.log('raport: peringkat unik seri lulus')

// ---- KKM override per rombel (0170): mengganti KKM ketentuan, katrol tidak berubah ----
import { kkmEfektif, mencapaiKkm, pesanGalatSimpanKkm } from '../app/composables/raportCore.ts'
assert.equal(kkmEfektif(70, 'XI TKJ 1', 1, 75), 70) // override menang
assert.equal(kkmEfektif(null, 'XI TKJ 1', 1, 75), 80) // bawaan ketentuan tingkat-semester, bukan subjects.kkm
assert.equal(kkmEfektif(undefined, 'XI TKJ 1', 2, 75), 82)
assert.equal(kkmEfektif(null, 'Kelas SPMB 2027', 1, 75), 75) // tingkat tak dikenal -> fallback mapel
assert.equal(kkmEfektif(0, 'XI TKJ 1', 1, 75), 0) // override 0 sah, bukan dianggap kosong
// Pesan gagal simpan KKM: RLS tidak boleh dituduh migrasi; tabel belum ada diarahkan ke 0170.
assert.match(pesanGalatSimpanKkm({ code: '42501', message: 'new row violates row-level security policy for table "kkm_kelas"' }), /gagal disimpan: new row violates/)
assert.match(pesanGalatSimpanKkm({ code: '42P01', message: 'relation "public.kkm_kelas" does not exist' }), /migrasi 0170/)
assert.match(pesanGalatSimpanKkm({ code: 'PGRST205', message: "Could not find the table 'public.kkm_kelas' in the schema cache" }), /migrasi 0170/)
assert.match(pesanGalatSimpanKkm(new Error('Failed to fetch')), /gagal disimpan: Failed to fetch/)
const buatKkm = (kkmOverride) => susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'XI TKJ 1', wali: 'W', kkmOverride }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1')],
  buku: [{ id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', kategori: 'Muatan Nasional', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'bi', pertemuan_ke: 1 }],
  kehadiran: [],
  nilai: [...nk('a', 100), ...nk('b', 50), ...nk('c', 0)],
  ujianPraktik: [{ student_id: 'a', nilai: 72 }],
  mulok: [{ student_id: 'a', mulok: "Tahsin Qur'an", nilai: 72 }]
})
const tanpaOverride = Object.fromEntries(buatKkm(null).map(s => [s.id, s]))
const denganOverride = Object.fromEntries(buatKkm(70).map(s => [s.id, s]))
// Tanpa override = perilaku lama persis (KKM ketentuan XI sem1 = 80, katrol 88/83/77).
assert.equal(tanpaOverride.a.mapel[0].kkm, 80)
assert.deepEqual(['a', 'b', 'c'].map(id => tanpaOverride[id].mapel[0].nilai), [88, 83, 77])
assert.equal(tanpaOverride.c.ketuntasan, 'Remedial')
// Override 70: KKM mapel + praktik + mulok ikut, nilai katrol identik, ketuntasan c berbalik.
assert.equal(denganOverride.a.mapel[0].kkm, 70)
assert.deepEqual(['a', 'b', 'c'].map(id => denganOverride[id].mapel[0].nilai), [88, 83, 77])
assert.equal(denganOverride.c.ketuntasan, 'Tuntas')
assert.equal(denganOverride.a.mapel.find(m => m.ujianPraktik).kkm, 70)
assert.ok(denganOverride.a.mapel.filter(m => m.mulok).every(m => m.kkm === 70))
assert.equal(tanpaOverride.a.mapel.find(m => m.ujianPraktik).kkm, 80)
console.log('raport: KKM override per rombel lulus')

// Warna leger ambang KKM efektif (override 85): 84 merah, 85 hijau; bukan terendah 72.
assert.equal(mencapaiKkm(73, 85), false)
assert.equal(mencapaiKkm(84, 85), false)
assert.equal(mencapaiKkm(85, 85), true)
assert.equal(mencapaiKkm(91, 85), true)
assert.equal(mencapaiKkm(null, 85), false)
console.log('raport: warna leger ambang KKM lulus')

// ---- Pengaturan Rapor & Leger (0176): override nilai min/maks rombel ----
// Rentang khusus rombel mengganti rentang katrol bawaan tingkat; KKM tetap
// resolver lama. XI sem1 bawaan: KKM 80, rentang 77-88 -> katrol 88/83/77.
import { rentangKatrol, tanggalIndonesia, validasiKetentuanRombel, pesanGalatSimpanPengaturanRapor } from '../app/composables/raportCore.ts'
const buatRentang = (nilaiMinOverride, nilaiMaksOverride) => susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'XI TKJ 1', wali: 'W', nilaiMinOverride, nilaiMaksOverride }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1')],
  buku: [{ id: 'bi', kelas_id: 'k1', mapel: 'Bahasa Indonesia', kategori: 'Muatan Nasional', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'bi', pertemuan_ke: 1 }],
  kehadiran: [],
  nilai: [...nk('a', 100), ...nk('b', 50), ...nk('c', 0)]
})
const rentangKhusus = Object.fromEntries(buatRentang(70, 90).map(s => [s.id, s]))
assert.deepEqual(['a', 'b', 'c'].map(id => rentangKhusus[id].mapel[0].nilai), [90, 80, 70]) // katrol ke 70-90
assert.equal(rentangKhusus.a.mapel[0].kkm, 80) // KKM bawaan tingkat tidak ikut berubah
assert.equal(rentangKhusus.c.ketuntasan, 'Remedial') // 70 < KKM 80
// Override tidak lengkap / tidak sah = bawaan tingkat persis seperti sebelum 0176.
for (const [min, maks] of [[null, null], [70, null], [null, 90], [90, 70], [80, 80], [-1, 90], [70, 101]]) {
  const hasil = Object.fromEntries(buatRentang(min, maks).map(s => [s.id, s]))
  assert.deepEqual(['a', 'b', 'c'].map(id => hasil[id].mapel[0].nilai), [88, 83, 77], `override ${min}/${maks} harus jatuh ke bawaan`)
}
assert.deepEqual(rentangKatrol('7.1', 1, null, null), { terendah: 72, tertinggi: 85 })
assert.deepEqual(rentangKatrol('XII AK', 2, 80, 95), { terendah: 80, tertinggi: 95 })
assert.equal(rentangKatrol('Kelas SPMB 2027', 1, null, null), null)
assert.deepEqual(rentangKatrol('Kelas SPMB 2027', 1, 70, 90), { terendah: 70, tertinggi: 90 })
// Validasi isian pengaturan: min >= maks diblokir; KKM di luar rentang = peringatan saja.
assert.match(validasiKetentuanRombel(75, 85, 72).galat, /lebih kecil/)
assert.match(validasiKetentuanRombel(75, 80, 80).galat, /lebih kecil/)
assert.match(validasiKetentuanRombel('', 72, 85).galat, /bilangan bulat/)
assert.match(validasiKetentuanRombel(75.5, 72, 85).galat, /bilangan bulat/)
assert.equal(validasiKetentuanRombel(75, 72, 85).galat, '')
assert.equal(validasiKetentuanRombel(75, 72, 85).peringatan, '')
assert.match(validasiKetentuanRombel(90, 72, 85).peringatan, /di luar rentang/)
assert.match(validasiKetentuanRombel(70, 72, 85).peringatan, /di luar rentang/)
assert.equal(validasiKetentuanRombel(85, 72, 85).peringatan, '') // KKM = maksimum sah tanpa peringatan
// Tanggal terbit format Indonesia panjang; kosong/tidak sah = '' (tampil "-").
assert.equal(tanggalIndonesia('2026-12-19'), '19 Desember 2026')
assert.equal(tanggalIndonesia('2027-06-20'), '20 Juni 2027')
assert.equal(tanggalIndonesia('2026-12-19T00:00:00.000Z'), '19 Desember 2026')
assert.equal(tanggalIndonesia(null), '')
assert.equal(tanggalIndonesia(''), '')
assert.equal(tanggalIndonesia('19-12-2026'), '')
assert.equal(tanggalIndonesia('2026-02-30'), '')
// Pesan gagal simpan pengaturan: belum migrasi diarahkan ke 0176, RLS apa adanya.
assert.match(pesanGalatSimpanPengaturanRapor({ code: 'PGRST205', message: "Could not find the table 'public.raport_pengaturan' in the schema cache" }), /migrasi 0176/)
assert.match(pesanGalatSimpanPengaturanRapor({ code: '42703', message: 'column kkm_kelas.nilai_min does not exist' }), /migrasi 0176/)
assert.match(pesanGalatSimpanPengaturanRapor({ code: '42501', message: 'new row violates row-level security policy for table "raport_pengaturan"' }), /gagal disimpan: new row violates/)
console.log('raport: pengaturan KKM/min/maks + tanggal terbit (0176) lulus')

// Daftar Raport urut abjad nama A-Z per rombel, bukan peringkat; angka
// peringkat per siswa tetap benar dan urutan sumber (leger) tidak berubah.
import { urutAbjadDaftarRaport } from '../app/composables/raportCore.ts'
const daftar = [
  { id: '1', name: 'TALITHA AMELIA', nis: '01', className: 'X TKJ 1', peringkat: 1 },
  { id: '2', name: 'AISYAH KHALILA', nis: '02', className: 'X TKJ 1', peringkat: 3 },
  { id: '3', name: 'NIDA LUTHFIYA KHULAIDAH', nis: '03', className: 'X TKJ 1', peringkat: 2 },
  { id: '4', name: 'BUDI', nis: '04', className: 'X AKL 1', peringkat: 1 },
  { id: '5', name: 'ANI', nis: '05', className: 'X AKL 1', peringkat: 2 }
]
const abjad = urutAbjadDaftarRaport(daftar)
assert.deepEqual(abjad.map(s => s.name), ['ANI', 'BUDI', 'AISYAH KHALILA', 'NIDA LUTHFIYA KHULAIDAH', 'TALITHA AMELIA'])
assert.deepEqual(abjad.map(s => s.peringkat), [2, 1, 3, 2, 1])
assert.deepEqual(daftar.map(s => s.id), ['1', '2', '3', '4', '5'])
console.log('raport: daftar rapor urut abjad, peringkat tetap lulus')

// Opsi Ujian Praktik SMK: induk Produktif jurusan rombel selalu ada di
// pemilih (di jadwal tampil induk disembunyikan demi sub mapel Produktif).
import { namaProduktifJurusan, tambahOpsiProduktifPraktik } from '../app/composables/raportSmk.ts'
assert.equal(namaProduktifJurusan('AKL', 'X AKL 1'), 'Produktif AK')
assert.equal(namaProduktifJurusan('AK', 'XI AK'), 'Produktif AK')
assert.equal(namaProduktifJurusan('TKJ 2', 'X TKJ 2'), 'Produktif TKJ')
assert.equal(namaProduktifJurusan('TBSM', 'XI TBSM 1'), 'Produktif TSM')
assert.equal(namaProduktifJurusan('', 'XII TSM'), 'Produktif TSM') // major kosong -> nama rombel
assert.equal(namaProduktifJurusan('', 'IX A'), null) // SMP/tanpa jurusan: tidak berubah
const subjekProduktif = [
  { id: 'p-ak', name: 'Produktif AK', grade: 'SMK' },
  { id: 'p-tkj', name: 'Produktif TKJ', grade: 'SMK' },
  { id: 'p-tsm', name: 'Produktif TSM', grade: 'SMK' }
]
const opsiAwal = {
  kAkl: [{ id: 'm1', nama: 'Matematika' }],
  kTkj: [{ id: 'p-tkj', nama: 'Produktif TKJ' }, { id: 'm1', nama: 'Matematika' }],
  kTbsm: [{ id: 'm1', nama: 'Matematika' }],
  kSmp: [{ id: 'm1', nama: 'Matematika' }]
}
const opsiProduktif = tambahOpsiProduktifPraktik(opsiAwal, [
  { id: 'kAkl', name: 'X AKL 1', major: 'AKL' },
  { id: 'kTkj', name: 'X TKJ 1', major: 'TKJ' },
  { id: 'kTbsm', name: 'XI TBSM 1', major: 'TBSM' },
  { id: 'kSmp', name: 'IX A', major: '' }
], subjekProduktif)
assert.deepEqual(opsiProduktif.kAkl.map(o => o.nama), ['Matematika', 'Produktif AK'], 'AKL dapat Produktif AK saja')
assert.deepEqual(opsiProduktif.kTkj.map(o => o.nama), ['Matematika', 'Produktif TKJ'], 'TKJ tidak duplikat')
assert.deepEqual(opsiProduktif.kTbsm.map(o => o.nama), ['Matematika', 'Produktif TSM'], 'TBSM dapat Produktif TSM saja')
assert.deepEqual(opsiProduktif.kSmp.map(o => o.nama), ['Matematika'], 'tanpa jurusan tidak ditambah')
assert.deepEqual(opsiAwal.kAkl.map(o => o.nama), ['Matematika'], 'opsi awal tidak diubah')
console.log('raport: opsi Produktif Ujian Praktik per jurusan lulus')

// TTD Orang Tua (0180): nama tercetak mengikuti pilihan admin; default
// Ayah; nama pilihan kosong jatuh ayah -> ibu -> wali.
const ttdHasil = susunRaport({
  kelas: [{ id: 'k1', name: 'VIII-A', wali: 'Ust. A' }],
  siswa: [
    { id: 't1', nisn: 'T1', nis: null, name: 'Ttd Satu', gender: 'L', class_id: 'k1',
      ttdPilihan: 'ibu', ttdNamaAyah: '(Alm) Budi', ttdNamaIbu: 'Siti', ttdNamaWali: 'Paman' },
    { id: 't2', nisn: 'T2', nis: null, name: 'Ttd Dua', gender: 'P', class_id: 'k1',
      ttdNamaAyah: 'Dedi', ttdNamaIbu: 'Lina', ttdNamaWali: '' },
    { id: 't3', nisn: 'T3', nis: null, name: 'Ttd Tiga', gender: 'P', class_id: 'k1',
      ttdPilihan: 'ayah', ttdNamaAyah: '', ttdNamaIbu: 'Maya', ttdNamaWali: 'Nenek', ttdHubunganWali: 'Nenek' }
  ],
  buku: [], pertemuan: [], kehadiran: [], nilai: []
})
const ttdPer = Object.fromEntries(ttdHasil.map(s => [s.id, s]))
assert.equal(ttdPer.t1.orangTua, 'Siti', 'pilihan ibu tercetak nama ibu')
assert.equal(ttdPer.t1.ttdPilihan, 'ibu')
assert.equal(ttdPer.t2.orangTua, 'Dedi', 'tanpa pilihan default ayah')
assert.equal(ttdPer.t2.ttdPilihan, 'ayah')
assert.equal(ttdPer.t3.orangTua, 'Maya', 'nama ayah kosong jatuh ke ibu')
console.log('raport: pilihan TTD Orang Tua (0180) lulus')

// ---- Master III/IV terpisah (keputusan user 26 Des 2026) ----
// English Club adalah Unggul Bahasa III (Muatan Keunggulan, mapel aktif
// Agenda); Unggul Bahasa IV master sendiri isian manual Leger. Sebelum SQL
// rename 0189 jalan nama master masih "English Club" dan tetap dikenali
// III; sesudah rename "Unggul Bahasa" hasil sama. Dua kolom tidak tabrakan.
assert.equal(adalahMapelKhususSmp('English Club', 'Muatan Keunggulan'), true)
assert.equal(adalahMapelUnggulanSmp('English Club', 'Muatan Keunggulan'), true)
assert.equal(adalahMapelMulokSmp('English Club', 'Muatan Keunggulan'), false)
assert.equal(namaTampilUnggulanSmp('English Club'), 'Unggul Bahasa')
const englishClub = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.2', wali: '' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    { ...bs('ec', 'English Club', 'Muatan Keunggulan'), unggulanTerjadwal: true }],
  pertemuan: [], kehadiran: [], nilai: ['tugas', 'pts', 'pas'].flatMap(j => [n('ec', 'a', j, '80'), n('ec', 'b', j, '60')]),
  mulokSmp: [{ student_id: 'a', mulok: 'Unggul Bahasa', nilai: 88 }],
  ekskul: [{ student_id: 'a', nama: 'Pramuka', nilai: 'A', urutan: 0 }, { student_id: 'a', nama: 'Futsal', nilai: 'B', urutan: 1 }] })
const ea = englishClub.find(s => s.id === 'a')
const barisIiiEc = ea.mapel.find(m => m.kelompokSmp === 'unggulan')
assert.equal(barisIiiEc.mapel, 'English Club') // nama master lama; label tampil Unggul Bahasa
assert.equal(barisIiiEc.nilai, 85) // katrol 7 ganjil dari Agenda
const barisEc = ea.mapel.find(m => m.mulokSmp === 'Unggul Bahasa')
assert.equal(barisEc.kelompokSmp, 'mulok')
assert.equal(barisEc.nilai, 88) // manual IV terpisah dari nilai Agenda III
assert.equal(barisEc.manualMulok, true)
const grupEc = kelompokRapor(ea.mapel, 'SMP')
assert.deepEqual(grupEc.map(g => `${g.judul}:${g.baris.map(b => b.nama).join('/')}`), [
  'I. MUATAN NASIONAL:Matematika', 'II. MUATAN KEWILAYAHAN:Ujian Praktik',
  'III. MUATAN UNGGULAN:Unggul Bahasa',
  "IV. KELOMPOK MUATAN LOKAL:Ubudiyah/Tahsin Al-Qur'an/Unggul Tahfidz Qur'an/Unggul Office/Unggul Bahasa"])
const kolomEc = kolomLeger(englishClub, 'SMP').filter(k => k.nama === 'Unggul Bahasa')
assert.equal(kolomEc.length, 2, 'dua kolom Unggul Bahasa: III Agenda + IV manual')
assert.deepEqual(kolomEc.map(k => k.kelompok), ['III. MUATAN UNGGULAN', 'IV. KELOMPOK MUATAN LOKAL'])
assert.equal(kolomEc[1].mulokSmp, 'Unggul Bahasa', 'edit leger IV tersimpan ke raport_mulok item yang sama')
// Rombel tanpa English Club terjadwal: III hilang, IV manual tetap tampil.
const ecTakTerjadwal = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.4', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    { ...bs('ec', 'English Club', 'Muatan Keunggulan'), unggulanTerjadwal: false }],
  pertemuan: [], kehadiran: [], nilai: [n('ec', 'a', 'pas', '80')],
  mulokSmp: [{ student_id: 'a', mulok: 'Unggul Bahasa', nilai: 88 }] })[0]
assert.equal(ecTakTerjadwal.mapel.some(m => m.kelompokSmp === 'unggulan'), false)
assert.equal(ecTakTerjadwal.mapel.find(m => m.mulokSmp === 'Unggul Bahasa').nilai, 88)
// category_tambahan lama yang belum dicabut SQL tidak melahirkan baris IV
// dari buku III (pemisahan terkunci di kode, bukan hanya di data).
const sisaTambahan = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '7.1', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [{ ...bs('tf', 'Unggul Tahfidz', 'Muatan Keunggulan', 'Kelompok Muatan Lokal'), unggulanTerjadwal: true }],
  pertemuan: [], kehadiran: [], nilai: [n('tf', 'a', 'pas', '80')] })[0]
assert.equal(sisaTambahan.mapel.filter(m => m.kelompokSmp === 'unggulan').length, 1)
assert.equal(sisaTambahan.mapel.find(m => m.mulokSmp === "Unggul Tahfidz Qur'an").nilai, null)
// Ekskul SMP terbaca leger dari data yang sama dengan rapor.
assert.deepEqual(pisahEkskul(ea.ekskul, 'SMP'), { wajib: 'A', pilihan: [{ nama: 'Futsal', nilai: 'B' }] })
assert.deepEqual(barisEkskulRapor(ea.ekskul, 'SMP').slice(0, 2).map(e => `${e.nama}:${e.nilai}`), ['Pramuka:A', 'Futsal:B'])
// S/I/A SMP: tanda di buku IV (Yanbu'a) dan buku III tidak terjadwal tidak
// menghitung hari ketidakhadiran; tanda Pramuka terjadwal tetap seperti
// semula, tanda mapel aktif tetap terhitung.
const absenSmp = susunRaport({ grade: 'SMP', semester: 1, kelas: [{ id: 'k1', name: '8.1', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [bs('mtk', 'Matematika', 'Muatan Nasional'),
    bs('ts', "Yanbu'a Tahsin Al-Qur'an", 'Kelompok Muatan Lokal'),
    { ...bs('ict', 'ICT', 'Muatan Keunggulan'), unggulanTerjadwal: false },
    bs('pr', 'Pramuka', 'Kelompok Muatan Lokal')],
  pertemuan: [
    { buku_id: 'mtk', pertemuan_ke: 1, tanggal: '2026-08-03' },
    { buku_id: 'ts', pertemuan_ke: 1, tanggal: '2026-08-04' },
    { buku_id: 'ict', pertemuan_ke: 1, tanggal: '2026-08-05' },
    { buku_id: 'pr', pertemuan_ke: 1, tanggal: '2026-08-06' }],
  kehadiran: [
    { buku_id: 'mtk', pertemuan_ke: 1, siswa_id: 'a', status: 'S' },
    { buku_id: 'ts', pertemuan_ke: 1, siswa_id: 'a', status: 'A' },
    { buku_id: 'ict', pertemuan_ke: 1, siswa_id: 'a', status: 'A' },
    { buku_id: 'pr', pertemuan_ke: 1, siswa_id: 'a', status: 'I' }],
  nilai: [] })[0]
assert.deepEqual(absenSmp.absen, { sakit: 1, izin: 1, alpa: 0 },
  'tanda buku IV + III tak terjadwal tidak jadi hari Alpa; Pramuka tetap')

// 4) Persentase kehadiran dari HARI UNIK tanggal pertemuan Agenda: satu
// tanggal ditandai di beberapa mapel dihitung sekali; status bentrok di
// tanggal sama diambil paling berat Alpa > Sakit > Izin.
const hariUnik = susunRaport({ grade: 'SMK', semester: 1, kelas: [{ id: 'k1', name: 'XI TSM 1', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [bs('b1', 'Matematika', 'Muatan Nasional'), bs('b2', 'Bahasa Inggris', 'Muatan Nasional')],
  pertemuan: [
    { buku_id: 'b1', pertemuan_ke: 1, tanggal: '2026-08-03' }, { buku_id: 'b2', pertemuan_ke: 1, tanggal: '2026-08-03' },
    { buku_id: 'b1', pertemuan_ke: 2, tanggal: '2026-08-04' }, { buku_id: 'b2', pertemuan_ke: 2, tanggal: '2026-08-04' },
    { buku_id: 'b1', pertemuan_ke: 3, tanggal: '2026-08-05' }, { buku_id: 'b2', pertemuan_ke: 3, tanggal: '2026-08-05' },
    { buku_id: 'b1', pertemuan_ke: 4, tanggal: '2026-08-06' }
  ],
  kehadiran: [
    // 3 Agu: S di dua mapel = 1 hari sakit
    { buku_id: 'b1', pertemuan_ke: 1, siswa_id: 'a', status: 'S' }, { buku_id: 'b2', pertemuan_ke: 1, siswa_id: 'a', status: 'S' },
    // 4 Agu: S + I bentrok = sakit (lebih berat dari izin)
    { buku_id: 'b1', pertemuan_ke: 2, siswa_id: 'a', status: 'S' }, { buku_id: 'b2', pertemuan_ke: 2, siswa_id: 'a', status: 'I' },
    // 5 Agu: A + S bentrok = alpa (paling berat)
    { buku_id: 'b1', pertemuan_ke: 3, siswa_id: 'a', status: 'A' }, { buku_id: 'b2', pertemuan_ke: 3, siswa_id: 'a', status: 'S' },
    // 6 Agu: izin satu mapel
    { buku_id: 'b1', pertemuan_ke: 4, siswa_id: 'a', status: 'I' }
  ],
  nilai: [] })[0]
assert.deepEqual(hariUnik.absen, { sakit: 2, izin: 1, alpa: 1 }, '7 tanda lintas mapel = 4 hari unik')
assert.equal(persenHari(hariUnik.absen.sakit, hariUnik.hariEfektif), 2, 'persen tetap hari unik / 120 dibulatkan')
console.log('raport: master III/IV terpisah, ekskul, hari unik lulus')

// 5) Ringkasan status PER SISWA: detail kekurangan tiap anak untuk wali/guru.
import { ringkasanStatusSiswa } from '../app/composables/raportCore.ts'
const mapelTes = (mapel, extra = {}) => ({ bukuId: mapel, mapel, kategori: '', guru: `Guru ${mapel}`, kkm: 79,
  mode: 'akhir', hadir: 20, pertemuan: 20, kehadiran: 100, tugas: 80, jumlahTugas: 5, pts: 80, pas: 80,
  nilaiAsli: 85, nilaiOtomatis: 85, manual: false, nilai: 85, kurang: '', predikat: 'B', ...extra })
const siswaTes = (mapel, extra = {}) => ({ id: 'x', nisn: '', nis: '', name: 'Tes', gender: 'L', classId: 'k1',
  className: '7.1', waliKelas: '', waliNomor: '', orangTua: '', ttdPilihan: 'ibu', ttdNamaAyah: '',
  ttdNamaIbu: 'Ibu Tes', ttdNamaWali: '', ttdHubunganWali: '', hariEfektif: 120, mapel, jumlah: null,
  rataRata: null, peringkat: 1, jumlahDiperingkat: 1, ketuntasan: 'Tuntas', status: 'Siap Cetak',
  kehadiranKbm: 98.2, absen: { sakit: 0, izin: 0, alpa: 0 },
  ekskul: [{ nama: 'Pramuka', nilai: 'Baik' }], keputusan: '', ...extra })

const lengkap = ringkasanStatusSiswa(siswaTes([mapelTes('Matematika'),
  mapelTes('Unggul Office', { kelompokSmp: 'mulok', mulokSmp: 'Unggul Office', manual: true }),
  mapelTes('Ujian Praktik', { ujianPraktik: true, nilai: null })]), 'SMP')
assert.equal(lengkap.lengkap, true, 'siswa lengkap + ujian praktik kosong dikecualikan')
assert.match(lengkap.baris[0], /Semua lengkap/)

const kurang = ringkasanStatusSiswa(siswaTes([
  mapelTes('ICT', { nilai: null, nilaiAsli: null, nilaiOtomatis: null, kurang: 'Tugas, PTS' }),
  mapelTes('Matematika', { nilai: null, nilaiAsli: null, nilaiOtomatis: null, kurang: 'PAS' }),
  mapelTes('Kewirausahaan', { nilai: null, nilaiAsli: null, nilaiOtomatis: null, kurang: 'PTS, PAS' }),
  mapelTes('Bahasa Inggris', { nilai: 74 }),
  mapelTes('IPA', { nilai: 70, manual: true, kurang: 'PAS' }),
  mapelTes('Unggul Office', { kelompokSmp: 'mulok', mulokSmp: 'Unggul Office', nilai: null, manual: true })
]), 'SMP')
assert.deepEqual(kurang.belumAdaNilai, [])
assert.deepEqual(kurang.komponenKurang, [
  { mapel: 'ICT', komponen: 'Tugas, PTS' },
  { mapel: 'Matematika', komponen: 'PAS' },
  { mapel: 'Kewirausahaan', komponen: 'PTS, PAS' }
], 'semua komponen kurang disebut; manual Leger dianggap lengkap walau kurang PAS')
assert.deepEqual(kurang.mulokKosong, ['Unggul Office'])
assert.equal(kurang.kurangItem, 4)
assert.equal(kurang.mapelLengkap, 2)
assert.deepEqual(kurang.remedial.map(r => r.mapel), ['Bahasa Inggris', 'IPA'], 'remedial hanya nilai terisi di bawah KKM')
assert.ok(kurang.dikejar.some(d => d.includes('guru ICT')) && kurang.dikejar.some(d => d.includes('Leger Rombel')))
assert.match(kurang.baris.join('\n'), /Matematika \(PAS\)/)
assert.match(kurang.baris.join('\n'), /Bahasa Inggris 74 \(KKM 79\)/)
assert.equal(kurang.ekskulWajibTerisi, true); assert.equal(kurang.ttdTerisi, true)

const smkRingkas = ringkasanStatusSiswa(siswaTes([
  mapelTes('Mulok SMK', { mulok: true, nilai: null, manual: true })
], { ekskul: [], ttdNamaIbu: '' }), 'SMK')
assert.deepEqual(smkRingkas.mulokKosong, ['Mulok SMK'], 'Mulok SMK kosong disebut')
assert.equal(smkRingkas.ekskulWajib, 'Muhadoroh'); assert.equal(smkRingkas.ekskulWajibTerisi, false)
assert.equal(smkRingkas.ttdTerisi, false, 'TTD kosong hanya verifikasi')
console.log('raport: ringkasan status per siswa lulus')

// --- Rekap Kehadiran per siswa: angka harus sama persis absen rapor ---
{
  const bukuRekap = [
    { id: 'mtk', kelas_id: 'k1', mapel: 'Matematika', guru: 'Bu M', kkm: 75 },
    { id: 'ict', kelas_id: 'k1', mapel: 'ICT', guru: 'Pak I', kkm: 75 },
    { id: 'ipa', kelas_id: 'k1', mapel: 'IPA', guru: 'Bu P', kkm: 75 },
    { id: 'bing', kelas_id: 'k1', mapel: 'Bahasa Inggris', guru: 'Bu E', kkm: 75 },
    { id: 'mulok', kelas_id: 'k1', mapel: 'Unggul Office', guru: 'Bu O', kkm: 75, kategori: 'Kelompok Muatan Lokal' },
    { id: 'pramuka', kelas_id: 'k1', mapel: 'Pramuka', guru: 'Pak R', kkm: 75, kategori: 'Kelompok Muatan Lokal' },
    { id: 'ub', kelas_id: 'k1', mapel: 'Unggul Bahasa', guru: 'Bu U', kkm: 75, kategori: 'Muatan Keunggulan', unggulanTerjadwal: false }
  ]
  const pertemuanRekap = [
    { buku_id: 'mtk', pertemuan_ke: 14, tanggal: '2026-12-08' },
    { buku_id: 'ict', pertemuan_ke: 11, tanggal: '2026-12-10' },
    { buku_id: 'ipa', pertemuan_ke: 12, tanggal: '2026-12-10' },
    { buku_id: 'bing', pertemuan_ke: 9, tanggal: '2026-11-18' },
    { buku_id: 'ipa', pertemuan_ke: 8, tanggal: '2026-11-18' },
    { buku_id: 'mulok', pertemuan_ke: 3, tanggal: '2026-12-01' },
    { buku_id: 'pramuka', pertemuan_ke: 5, tanggal: '2026-12-05' },
    { buku_id: 'ub', pertemuan_ke: 2, tanggal: '2026-12-02' },
    { buku_id: 'mtk', pertemuan_ke: 15 } // tanpa tanggal
  ]
  const kehadiranRekap = [
    { buku_id: 'mtk', pertemuan_ke: 14, siswa_id: 'a', status: 'A' },
    { buku_id: 'ict', pertemuan_ke: 11, siswa_id: 'a', status: 'A' },
    { buku_id: 'ipa', pertemuan_ke: 12, siswa_id: 'a', status: 'S' }, // bentrok hari sama, Alpa menang
    { buku_id: 'bing', pertemuan_ke: 9, siswa_id: 'a', status: 'S' },
    { buku_id: 'ipa', pertemuan_ke: 8, siswa_id: 'a', status: 'S' }, // hari sama = 1 hari sakit
    { buku_id: 'mulok', pertemuan_ke: 3, siswa_id: 'a', status: 'A' }, // Mulok dibuang
    { buku_id: 'ub', pertemuan_ke: 2, siswa_id: 'a', status: 'A' }, // III tak terjadwal dibuang
    { buku_id: 'pramuka', pertemuan_ke: 5, siswa_id: 'a', status: 'I' }, // Pramuka dipertahankan
    { buku_id: 'mtk', pertemuan_ke: 15, siswa_id: 'a', status: 'I' } // tanpa tanggal: per tanda
  ]
  const rekap = rekapKehadiran({ buku: bukuRekap, pertemuan: pertemuanRekap, kehadiran: kehadiranRekap }, ['a', 'b'])
  assert.deepEqual(rekap.a.hari, { sakit: 1, izin: 2, alpa: 2 }, 'hari unik + bentrok A>S + Mulok/III dibuang + Pramuka dipertahankan')
  assert.deepEqual(rekap.a.persen, { sakit: 1, izin: 2, alpa: 2 }, 'persen dari 120 hari efektif, 1 hari = 1%')
  assert.equal(rekap.b.bersih, true)
  assert.deepEqual(rekap.b.hari, { sakit: 0, izin: 0, alpa: 0 })
  // Angka sama dengan absen rapor dari input yang sama.
  const raporA = susunRaport({ kelas: [{ id: 'k1', name: '7.1', wali: '' }], siswa: [siswa('a', 'k1')],
    buku: bukuRekap, pertemuan: pertemuanRekap, kehadiran: kehadiranRekap, nilai: [] })[0]
  assert.deepEqual(rekap.a.hari, raporA.absen, 'rekap = absen rapor/leger')
  // Rincian: terbaru dulu, bentrok terlihat, tanpa tanggal di akhir.
  assert.equal(rekap.a.rincian[0].tanggal, '2026-12-10')
  assert.equal(rekap.a.rincian[0].status, 'A')
  assert.equal(rekap.a.rincian[0].bentrok, true)
  assert.deepEqual(rekap.a.rincian[0].tanda.map(t => `${t.mapel}:${t.status}`), ['ICT:A', 'IPA:S'], 'semua tanda mentah terlihat')
  const hariSakit = rekap.a.rincian.find(h => h.tanggal === '2026-11-18')
  assert.equal(hariSakit.tanda.length, 2, 'multi-mapel hari sama satu kartu tanggal')
  assert.equal(rekap.a.rincian.at(-1).tanggal, null, 'tanpa tanggal di akhir')
  assert.deepEqual(rekap.a.perMapel.find(m => m.mapel === 'IPA'), { mapel: 'IPA', sakit: 2, izin: 0, alpa: 0 }, 'per-mapel dari tanda mentah')
  assert.equal(rekap.a.perMapel.some(m => m.mapel === 'Unggul Office'), false)
  assert.equal(hariTanggalIndonesia('2026-12-08'), 'Selasa, 8 Desember 2026')
  // Filter + urut.
  const daftar = [
    { name: 'Budi', rekap: rekap.a },
    { name: 'Ani', rekap: rekap.b },
    { name: 'Citra', rekap: { ...rekap.b, hari: { sakit: 5, izin: 0, alpa: 1 } } }
  ]
  assert.deepEqual(saringRekapKehadiran(daftar, 'alpa', '', 'nama').map(x => x.name), ['Budi', 'Citra'])
  assert.deepEqual(saringRekapKehadiran(daftar, 'semua', 'cit', 'nama').map(x => x.name), ['Citra'])
  assert.deepEqual(saringRekapKehadiran(daftar, 'semua', '', 'sakit').map(x => x.name), ['Citra', 'Budi', 'Ani'])
  console.log('raport: rekap kehadiran per siswa lulus')
}
