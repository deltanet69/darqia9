// Tes peringanan load portal: pisah master kelas dari data ujian + state loading jujur.
// Jalankan: node tests/kelas-load-ringan.mjs
import assert from 'node:assert/strict'
import { perluMuatMaster, perluMuatPenuh, statusMuatKelas, labelAngkaMuat, muatTabCbt, ujianNilaiDimuat } from '../app/utils/adminCbtLoad.ts'

// Master belum dimuat -> halaman kelas memuat master saja.
assert.equal(perluMuatMaster(false, false, false), true)
// Master sudah dimuat -> kunjungan ulang kelas tidak query lagi.
assert.equal(perluMuatMaster(true, false, false), false)
// Data penuh (CBT) sudah dimuat -> master ikut ada, kelas tidak query lagi.
assert.equal(perluMuatMaster(false, true, false), false)
// Paksa (mutasi siswa/rombel, coba lagi) selalu memuat ulang master.
assert.equal(perluMuatMaster(true, true, true), true)

// Kunci jebakan: master saja TIDAK boleh membuat halaman CBT melewatkan data ujian.
assert.equal(perluMuatPenuh(false, false), true)
assert.equal(perluMuatPenuh(true, false), false)
assert.equal(perluMuatPenuh(true, true), true)

// State halaman kelas: memuat != kosong, galat != kosong, kosong asli hanya sesudah sukses.
assert.equal(statusMuatKelas({ loading: true, loaded: false, error: null, jumlah: 0 }), 'memuat')
assert.equal(statusMuatKelas({ loading: false, loaded: false, error: 'gagal', jumlah: 0 }), 'galat')
assert.equal(statusMuatKelas({ loading: false, loaded: true, error: null, jumlah: 0 }), 'kosong')
assert.equal(statusMuatKelas({ loading: false, loaded: true, error: null, jumlah: 18 }), 'siap')
// Data lama tetap tampil saat segarkan/galau pendukung: bukan kosong palsu.
assert.equal(statusMuatKelas({ loading: true, loaded: true, error: null, jumlah: 18 }), 'siap')
assert.equal(statusMuatKelas({ loading: false, loaded: true, error: 'jadwal gagal', jumlah: 18 }), 'siap')

// Angka chip selama muat pertama tampil …, bukan 0.
assert.equal(labelAngkaMuat(true, false, 0), '…')
assert.equal(labelAngkaMuat(false, true, 0), '0')
assert.equal(labelAngkaMuat(false, true, 18), '18')
assert.equal(labelAngkaMuat(true, true, 18), '18')
assert.equal(muatTabCbt('bank'), 'bank')
assert.equal(muatTabCbt('monitoring'), 'monitoring')
assert.equal(muatTabCbt('exams'), 'penuh')
assert.equal(muatTabCbt('results'), 'penuh')
// Nilai Siswa tidak mengunduh semua ujian saat tab dibuka.
const ujianContoh = [{ id: 'a', classId: 'x1' }, { id: 'b', classId: 'x1' }, { id: 'c', classId: 'x2' }]
assert.deepEqual(ujianNilaiDimuat('', ujianContoh), [])
assert.deepEqual(ujianNilaiDimuat('x1', ujianContoh), ['a', 'b'])
assert.deepEqual(ujianNilaiDimuat('x2', ujianContoh), ['c'])
console.log('kelas-load-ringan: flag master/penuh + state loading/kosong/galat lulus')
