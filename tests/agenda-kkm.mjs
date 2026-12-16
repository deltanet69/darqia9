// Tes resolver kelas_id simpan KKM + normalisasi buku agenda — node tests/agenda-kkm.mjs
// Kasus live 16 Des 2026: buku tanpa guru (Superadmin) guru_nama kosong dan
// Simpan KKM tidak pernah jadi request. KKM per kelas, bukan per mapel.
import assert from 'node:assert/strict'
import { kelasIdUntukKkm, normalisasiBukuAgenda } from '../app/composables/useAgendaMengajar.ts'
import { deskripsiKemajuan, kolomLeger, nilaiKkmDariInput, susunRaport } from '../app/composables/raportCore.ts'

// Bentuk buku kehilangan kelas_id + guru_nama (null dari RPC).
const bukuTanpaKelas = normalisasiBukuAgenda({
  buku_id: 'b1', guru_id: null, guru_nama: null, mapel_id: 'm1',
  mapel_nama: 'Administrasi Infrastruktur Jaringan',
  kelas_id: null, kelas_nama: 'X TKJ 2', kkm: 75
})
assert.equal(bukuTanpaKelas.guru_nama, '')
assert.equal(bukuTanpaKelas.kelas_id, '')
assert.equal(bukuTanpaKelas.kelas_nama, 'X TKJ 2')

// Buku utuh menang.
assert.equal(kelasIdUntukKkm({ buku: { kelas_id: 'k-buku', kelas_nama: 'X TKJ 2' }, selectedClassId: 'k-pilihan' }), 'k-buku')
// Buku tanpa kelas_id: pilihan kelas dipakai.
assert.equal(kelasIdUntukKkm({ buku: bukuTanpaKelas, selectedClassId: 'k-pilihan' }), 'k-pilihan')
// Pilihan kosong: opsi kelas senama dipakai (opsi id kosong dilewati).
assert.equal(kelasIdUntukKkm({
  buku: bukuTanpaKelas, selectedClassId: '',
  classOptions: [{ id: '', name: 'X TKJ 2' }, { id: 'k-opsi', name: 'X TKJ 2' }, { id: 'k-lain', name: 'X TKJ 1' }]
}), 'k-opsi')
// Opsi tidak ada: buku lain sekelas yang kelas_id-nya utuh dipakai.
assert.equal(kelasIdUntukKkm({
  buku: bukuTanpaKelas, selectedClassId: '', classOptions: [],
  books: [{ kelas_id: '', kelas_nama: 'X TKJ 2' }, { kelas_id: 'k-sekelas', kelas_nama: 'X TKJ 2' }]
}), 'k-sekelas')
// Semua sumber kosong: '' (halaman lanjut cari classes by nama, gagal = pesan terlihat).
assert.equal(kelasIdUntukKkm({ buku: bukuTanpaKelas, selectedClassId: '', classOptions: [], books: [] }), '')
assert.equal(kelasIdUntukKkm({ buku: null, selectedClassId: null }), '')
// Nama kelas beda tidak boleh tertukar (KKM kelas lain tidak ikut berubah).
assert.equal(kelasIdUntukKkm({
  buku: bukuTanpaKelas, selectedClassId: '',
  classOptions: [{ id: 'k-lain', name: 'X TKJ 1' }],
  books: [{ kelas_id: 'k-lain', kelas_nama: 'X TKJ 1' }]
}), '')

// Akar klik mati 17 Des 2026: v-model input type=number memberi number 82,
// handler lama memanggil .trim() -> TypeError, emit tidak pernah terjadi.
assert.equal(nilaiKkmDariInput(82), 82)
assert.equal(nilaiKkmDariInput('82'), 82)
assert.equal(nilaiKkmDariInput(' 82 '), 82)
assert.equal(nilaiKkmDariInput(''), null)
assert.equal(nilaiKkmDariInput(null), null)
assert.equal(nilaiKkmDariInput(82.5), null)
assert.equal(nilaiKkmDariInput(101), null)
assert.equal(nilaiKkmDariInput(-1), null)

// Integrasi: override KKM kelas 82 tampil sama di semua mapel raport
// (kolom KKM pratinjau + deskripsi ketuntasan), kolom leger, praktik & mulok.
const raport = susunRaport({
  grade: 'SMK', semester: 1,
  kelas: [{ id: 'k1', name: 'X TKJ 1', wali: 'W', kkmOverride: 82 }],
  siswa: [{ id: 's1', nisn: 'N1', nis: null, name: 'Siswa Tes', gender: 'L', class_id: 'k1' }],
  buku: [
    { id: 'b1', kelas_id: 'k1', mapel: 'Matematika', guru: 'G', kkm: 75 },
    { id: 'b2', kelas_id: 'k1', mapel: 'Bahasa Indonesia', guru: 'G', kkm: 70 }
  ],
  pertemuan: [], kehadiran: [], nilai: [], absenHarian: []
})
assert.ok(raport[0].mapel.length >= 2)
assert.ok(raport[0].mapel.every(m => m.kkm === 82), 'semua mapel raport KKM 82: ' + raport[0].mapel.map(m => m.mapel + '=' + m.kkm).join(','))
assert.ok(kolomLeger(raport, 'SMK').every(k => k.kkm === 82), 'kolom leger KKM 82')
assert.equal(deskripsiKemajuan(82, raport[0].mapel[0].kkm), 'Tuntas')
assert.equal(deskripsiKemajuan(80, raport[0].mapel[0].kkm), 'Belum Tuntas')

console.log('agenda-kkm: resolver kelas_id + input number + integrasi raport/leger lulus')
