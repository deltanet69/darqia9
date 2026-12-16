// Tes resolver kelas_id simpan KKM + normalisasi buku agenda — node tests/agenda-kkm.mjs
// Kasus live 16 Des 2026: buku tanpa guru (Superadmin) guru_nama kosong dan
// Simpan KKM tidak pernah jadi request. KKM per kelas, bukan per mapel.
import assert from 'node:assert/strict'
import { kelasIdUntukKkm, normalisasiBukuAgenda } from '../app/composables/useAgendaMengajar.ts'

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

console.log('agenda-kkm: resolver kelas_id buku tanpa guru/kelas_id lulus')
