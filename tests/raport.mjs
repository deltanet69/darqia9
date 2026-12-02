// Tes Raport Siswa — jalankan: node tests/raport.mjs
import assert from 'node:assert/strict'
import { susunRaport, rentangSemester } from '../app/composables/raportCore.ts'

const siswa = (id, class_id) => ({ id, nisn: `N${id}`, nis: null, name: `Siswa ${id}`, gender: 'L', class_id })
const n = (buku_id, siswa_id, jenis, nilai) => ({ buku_id, siswa_id, jenis, nilai })

const hasil = susunRaport({
  kelas: [{ id: 'k1', name: 'X RPL 1', wali: 'Ust. A' }],
  siswa: [siswa('a', 'k1'), siswa('b', 'k1'), siswa('c', 'k1'), siswa('d', 'k1')],
  buku: [{ id: 'mtk', kelas_id: 'k1', mapel: 'Matematika', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'mtk', pertemuan_ke: 1 }, { buku_id: 'mtk', pertemuan_ke: 2 }],
  kehadiran: [{ buku_id: 'mtk', pertemuan_ke: 2, siswa_id: 'b' }],
  nilai: [
    // a: hadir 100, tugas 80, PTS 90, PAS 70 -> 30 + 16 + 9 + 28 = 83 (akhir, karena buku ini sudah punya PAS)
    n('mtk', 'a', 'tugas', '80'), n('mtk', 'a', 'pts', '90'), n('mtk', 'a', 'pas', '70'), n('mtk', 'a', 'predikat', 'B'),
    // b: hadir 50, tugas 60, PTS 60, PAS 60 -> 15 + 12 + 6 + 24 = 57 (remedial)
    n('mtk', 'b', 'tugas', '60'), n('mtk', 'b', 'pts', '60'), n('mtk', 'b', 'pas', '60'),
    // c: sama dengan a -> peringkat bersama
    n('mtk', 'c', 'tugas', '80'), n('mtk', 'c', 'pts', '90'), n('mtk', 'c', 'pas', '70')
    // d: belum ada nilai
  ],
  absenHarian: [{ student_id: 'b', status: 'sakit' }, { student_id: 'b', status: 'alpa' }, { student_id: 'b', status: 'terlambat' }]
})

const per = Object.fromEntries(hasil.map(s => [s.id, s]))
assert.equal(per.a.rataRata, 83)
assert.equal(per.a.mapel[0].predikat, 'B')
assert.equal(per.a.ketuntasan, 'Tuntas')
assert.equal(per.a.status, 'Siap Cetak')
assert.equal(per.b.rataRata, 57)
assert.equal(per.b.ketuntasan, 'Remedial')
assert.equal(per.b.kehadiranKbm, 50)
assert.deepEqual(per.b.absen, { sakit: 1, izin: 0, alpa: 1 })
assert.equal(per.a.peringkat, 1)
assert.equal(per.c.peringkat, 1)
assert.equal(per.b.peringkat, 3)
assert.equal(per.b.jumlahDiperingkat, 3)
assert.equal(per.d.rataRata, null)
assert.equal(per.d.peringkat, null)
assert.equal(per.d.ketuntasan, 'Belum Dinilai')
assert.equal(per.d.status, 'Belum Ada Nilai')
assert.equal(per.d.mapel[0].kurang, 'Tugas')
assert.deepEqual(hasil.map(s => s.id), ['a', 'c', 'b', 'd'])

// Tanpa PAS: nilai sementara, belum siap cetak.
const sementara = susunRaport({
  kelas: [{ id: 'k1', name: 'VII-A', wali: '' }],
  siswa: [siswa('a', 'k1')],
  buku: [{ id: 'ipa', kelas_id: 'k1', mapel: 'IPA', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'ipa', pertemuan_ke: 1 }],
  kehadiran: [],
  nilai: [n('ipa', 'a', 'tugas', '80'), n('ipa', 'a', 'pts', '80')],
  absenHarian: []
})[0]
assert.equal(sementara.mapel[0].mode, 'sementara')
assert.equal(sementara.rataRata, 86) // 30 + 16 + 40
assert.equal(sementara.status, 'Belum Lengkap')

assert.deepEqual(rentangSemester('2026/2027', 1), { dari: '2026-07-01', sampai: '2026-12-31' })
assert.deepEqual(rentangSemester('2026/2027', 2), { dari: '2027-01-01', sampai: '2027-06-30' })

console.log('raport: semua tes lulus')

// ---- Dokumen raport cetak ----
import { terbilang, deskripsiKemajuan, persenHari, kelompokRapor } from '../app/composables/raportCore.ts'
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
assert.deepEqual(k.map(g => g.judul), ['I MUATAN NASIONAL', 'II MUATAN KEWILAYAHAN', 'III MUATAN PEMINATAN KEJURUAN'])
assert.deepEqual(k[2].baris.map(b => `${b.no}|${b.nama}`), ['3|Sistem Komputer', '4|Mulok***)', '|a. Tahsin', '|b. Tahfidz'])
// Kelompok kosong dilewati sehingga nomor romawi tetap berurutan
assert.deepEqual(kelompokRapor([mp('Matematika', 'Muatan Kewilayahan')], 'SMP').map(g => g.judul), ['I MUATAN KEWILAYAHAN'])

// hari efektif = tanggal berbeda pertemuan se-rombel; persentase ketidakhadiran memakai hasilnya
const he = susunRaport({
  kelas: [{ id: 'k1', name: 'X', wali: 'W', waliNomor: 'NUPTK. 1' }],
  siswa: [siswa('a', 'k1')],
  buku: [{ id: 'b1', kelas_id: 'k1', mapel: 'A', kategori: 'Muatan Nasional', guru: 'G', kkm: 75 }, { id: 'b2', kelas_id: 'k1', mapel: 'B', guru: 'G', kkm: 75 }],
  pertemuan: [{ buku_id: 'b1', pertemuan_ke: 1, tanggal: '2026-01-05' }, { buku_id: 'b2', pertemuan_ke: 1, tanggal: '2026-01-05' }, { buku_id: 'b2', pertemuan_ke: 2, tanggal: '2026-01-06' }],
  kehadiran: [], nilai: [], absenHarian: []
})[0]
assert.equal(he.hariEfektif, 2)
assert.equal(he.waliNomor, 'NUPTK. 1')
assert.equal(he.mapel.find(m => m.mapel === 'A').kategori, 'Muatan Nasional')
console.log('Raport dokumen cetak OK')
