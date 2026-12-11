// Tes cache sesi data nilai — jalankan: node tests/cache-sesi.mjs
// Sekali berhasil dimuat, pindah tab/modul lalu kembali tidak mengunduh ulang.
import assert from 'node:assert/strict'
import { buatCacheSesi, cacheSiswaRaport, invalidasiCacheRaport, kunciSiswaRaport } from '../app/composables/raportCache.ts'

const cache = buatCacheSesi()
let unduh = 0
const muat = async () => { unduh++; return [`data-${unduh}`] }

assert.deepEqual(await cache.ambil('SMK:2026/2027:1:kelas-a', muat), ['data-1'])
assert.equal(cache.punya('SMK:2026/2027:1:kelas-a'), true)
// Balik ke tab yang sama: dari cache, loader tidak jalan lagi.
assert.deepEqual(await cache.ambil('SMK:2026/2027:1:kelas-a', muat), ['data-1'])
assert.equal(unduh, 1, 'cakupan yang sudah dimuat tidak diunduh ulang')
// Cakupan baru (rombel/semester lain) tetap diunduh.
assert.deepEqual(await cache.ambil('SMK:2026/2027:1:kelas-b', muat), ['data-2'])
assert.equal(unduh, 2)

// Permintaan sama yang sedang berjalan dipakai bersama, bukan unduh dobel.
let lepas
const lambat = () => new Promise(r => { lepas = () => r(['lambat']) })
const p1 = cache.ambil('kunci-lambat', lambat)
const p2 = cache.ambil('kunci-lambat', lambat)
lepas()
assert.deepEqual(await p1, ['lambat'])
assert.deepEqual(await p2, ['lambat'])

// Gagal tidak masuk cache: kunjungan berikutnya mencoba lagi.
let percobaan = 0
const gagalSekali = async () => { percobaan++; if (percobaan === 1) throw new Error('jaringan'); return ['pulih'] }
await assert.rejects(cache.ambil('kunci-gagal', gagalSekali))
assert.equal(cache.punya('kunci-gagal'), false, 'muatan gagal tidak dianggap berhasil')
assert.deepEqual(await cache.ambil('kunci-gagal', gagalSekali), ['pulih'])

// Invalidasi mutasi: cakupan lain dibuang, rombel yang sedang diedit dipertahankan.
cache.invalidasi('SMK:2026/2027:1:kelas-a')
assert.equal(cache.punya('SMK:2026/2027:1:kelas-a'), true)
assert.equal(cache.punya('SMK:2026/2027:1:kelas-b'), false)
cache.invalidasi()
assert.equal(cache.punya('SMK:2026/2027:1:kelas-a'), false)

// Kunci cakupan raport + invalidasi global yang dipakai Agenda/Leger.
assert.equal(kunciSiswaRaport('SMP', '2026/2027', 2, null), 'SMP:2026/2027:2:all')
await cacheSiswaRaport.ambil(kunciSiswaRaport('SMP', '2026/2027', 2, 'kelas-x'), async () => ['x'])
invalidasiCacheRaport()
assert.equal(cacheSiswaRaport.punya(kunciSiswaRaport('SMP', '2026/2027', 2, 'kelas-x')), false)

console.log('ok cache sesi nilai')
