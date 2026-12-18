// Tes progres pertemuan/tugas Agenda Mengajar — jalankan: node tests/agenda-pertemuan.mjs
// Penyebut pertemuan mengikuti total riil buku (22 pertemuan -> xx/22, tidak mentok 20);
// tugas tetap cap 5/5. Penyebut nilai kehadiran tidak diuji di sini (sudah jumlah riil).
import assert from 'node:assert/strict'
import { capTampilan, progresPertemuan } from '../app/composables/useAgendaMengajar.ts'

const tampil = (terisi, total) => {
  const p = progresPertemuan(terisi, total)
  return `${p.terisi}/${p.target}`
}

assert.equal(tampil(20, 22), '20/22')
assert.equal(tampil(22, 22), '22/22')
assert.equal(tampil(35, 35), '35/35')
assert.equal(tampil(12, 20), '12/20')
assert.equal(tampil(0, 20), '0/20')
// Total belum naik tapi terisi sudah lewat 20: penyebut ikut terisi, tidak mundur.
assert.equal(tampil(35, 20), '35/35')
assert.equal(tampil(-1, 20), '0/20')

assert.equal(capTampilan(7, 5), 5)
assert.equal(capTampilan(3, 5), 3)
console.log('agenda-pertemuan: progres xx/total riil & cap tugas 5/5 lulus')
