// Tes cache sesi Agenda Mengajar + label dropdown kelas — jalankan: node tests/agenda-cache.mjs
import assert from 'node:assert/strict'
import {
  buatCacheAgenda, TTL_TAB_AGENDA_MS,
  kunciContextAgenda, kunciTabAgenda, kunciRekapAgenda, kunciKkmAgenda
} from '../app/composables/agendaCache.ts'
import { labelPilihKelas, pesanKelasKosong } from '../app/composables/useAgendaMengajar.ts'

// Kunci membedakan cakupan: TA/semester/grade/identitas, buku+tab, TA+jenjang, kelas+TA+semester.
assert.notEqual(kunciContextAgenda('2026/2027', 1, null, 'g1'), kunciContextAgenda('2026/2027', 1, 'SMK', 'g1'))
assert.notEqual(kunciContextAgenda('2026/2027', 1, null, 'g1'), kunciContextAgenda('2026/2027', 2, null, 'g1'))
assert.notEqual(kunciContextAgenda('2026/2027', 1, null, 'g1'), kunciContextAgenda('2026/2027', 1, null, 'g2'))
assert.notEqual(kunciTabAgenda('b1', 'tugas'), kunciTabAgenda('b1', 'ujian'))
assert.notEqual(kunciTabAgenda('b1', 'tugas'), kunciTabAgenda('b2', 'tugas'))
assert.notEqual(kunciRekapAgenda('2026/2027', 'smp'), kunciRekapAgenda('2026/2027', 'smk'))
assert.notEqual(kunciKkmAgenda('k1', '2026/2027', 1), kunciKkmAgenda('k1', '2026/2027', 2))
assert.equal(TTL_TAB_AGENDA_MS, 60_000)

// Sekali muat, kunjungan berikut dari cache (0 unduh ulang).
let waktu = 1_000
const cache = buatCacheAgenda(() => waktu)
let unduh = 0
const muat = async () => { unduh++; return { baris: [unduh] } }
assert.deepEqual(await cache.ambil('a', muat), { baris: [1] })
assert.deepEqual(await cache.ambil('a', muat), { baris: [1] })
assert.equal(unduh, 1)
assert.equal(cache.punya('a'), true)

// TTL tab: masih segar sebelum 60 detik, dimuat ulang sesudahnya.
waktu += TTL_TAB_AGENDA_MS - 1
await cache.ambil('a', muat, TTL_TAB_AGENDA_MS)
assert.equal(unduh, 1)
waktu += 2
assert.deepEqual(await cache.ambil('a', muat, TTL_TAB_AGENDA_MS), { baris: [2] })
assert.equal(unduh, 2)

// Tanpa TTL (context/rekap/KKM) tidak kedaluwarsa selama sesi.
waktu += 10 * TTL_TAB_AGENDA_MS
await cache.ambil('a', muat)
assert.equal(unduh, 2)

// Invalidasi (mutasi sesi ini) memaksa muat ulang.
cache.invalidasi()
assert.equal(cache.punya('a'), false)
await cache.ambil('a', muat)
assert.equal(unduh, 3)

// Mutasi lokal hasil tidak mengubah isi cache (salinan terpisah).
const hasil = await cache.ambil('a', muat)
hasil.baris.push(99)
assert.deepEqual(await cache.ambil('a', muat), { baris: [3] })

// Permintaan bersamaan kunci sama = satu unduhan.
let unduhLambat = 0
const lambat = () => new Promise(resolve => setTimeout(() => resolve(++unduhLambat), 10))
const [satu, dua] = await Promise.all([cache.ambil('b', lambat), cache.ambil('b', lambat)])
assert.equal(unduhLambat, 1)
assert.equal(satu, dua)

// Gagal tidak masuk cache: percobaan berikut mencoba lagi.
let gagal = 0
await assert.rejects(cache.ambil('c', async () => { gagal++; throw new Error('jaringan') }))
assert.equal(cache.punya('c'), false)
assert.equal(await cache.ambil('c', async () => { gagal++; return 'ok' }), 'ok')
assert.equal(gagal, 2)

// Dropdown kelas: memuat != kosong asli.
assert.equal(labelPilihKelas(true, null), 'Memuat kelas…')
assert.equal(labelPilihKelas(true, 'X AKL 1'), 'X AKL 1')
assert.equal(labelPilihKelas(false, null), 'Pilih kelas')
assert.equal(pesanKelasKosong(true, 0), 'Memuat kelas…')
assert.equal(pesanKelasKosong(false, 0), 'Tidak ada kelas dalam lingkup akun.')
assert.equal(pesanKelasKosong(false, 3), '')

console.log('agenda-cache: kunci/TTL/invalidasi/dedupe/label dropdown lulus')
