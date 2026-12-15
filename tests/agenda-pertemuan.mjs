// Tes cap tampilan pertemuan/tugas Agenda Mengajar — jalankan: node tests/agenda-pertemuan.mjs
// Pertemuan >20 sah (mapel 2x/minggu): tampilan mentok 20/20, penyebut nilai tetap riil (tidak diuji di sini).
import assert from 'node:assert/strict'
import { capTampilan } from '../app/composables/useAgendaMengajar.ts'

assert.equal(capTampilan(35, 20), 20)
assert.equal(capTampilan(20, 20), 20)
assert.equal(capTampilan(12, 20), 12)
assert.equal(capTampilan(0, 20), 0)
assert.equal(capTampilan(7, 5), 5)
assert.equal(capTampilan(3, 5), 3)
console.log('agenda-pertemuan: cap tampilan 20/20 & 5/5 lulus')
