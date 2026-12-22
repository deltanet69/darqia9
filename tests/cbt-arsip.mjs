// Uji Arsip Ujian & Riwayat Susulan: pengelompokan minggu, filter, urut, CSV.
// Jalankan: node --experimental-strip-types tests/cbt-arsip.mjs
import assert from 'node:assert/strict'
import {
  barisArsipReguler, barisArsipSusulan, barisArsipTambahan, csvArsip,
  kelompokMingguArsip, kunciTanggalWib, labelRentangJamWib, ringkasArsip, saringArsip
} from '../app/utils/cbtArsip.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

// 22 Des 2026 06:45 WIB
const SEKARANG = Date.parse('2026-12-21T23:45:00Z')

const ujian = [
  { id: 'e1', name: 'PAS Ganjil', subject: 'Matematika', classroom: 'X TKJ 1', startsAt: '2026-12-08T00:35:00Z', duration: 90, participants: 30, collected: 30, average: 70, status: 'Selesai' },
  { id: 'e2', name: 'PAS Ganjil', subject: 'Matematika', classroom: 'X TKJ 2', startsAt: '2026-12-08T00:35:00Z', duration: 90, participants: 28, collected: 27, average: 80, status: 'Selesai' },
  { id: 'e3', name: 'PAS Ganjil', subject: 'Bahasa Inggris', classroom: 'X TKJ 1', startsAt: '2026-12-14T00:30:00Z', duration: 120, participants: 30, collected: 30, average: 0, status: 'Selesai' }
]
const sesi = [{
  id: 's1', nama: 'Susulan Tambahan — Senin & Selasa', grade: 'SMK',
  slots: [
    { id: 'slot-lewat', jam: 1, mulai: '2026-12-17T12:35:00Z', selesai: '2026-12-17T15:00:00Z', supervisorId: 'g1', supervisorName: 'Guru Standby', subjects: [{ id: 'm1', name: 'Matematika' }], jumlahKlaim: 358, jumlahSelesai: 357, jumlahBelumMulai: 1, jumlahMenungguEsai: 28, jumlahTanpaJawaban: 2, rataRata: 47.2 },
    { id: 'slot-kosong', jam: 2, mulai: '2026-12-17T15:00:00Z', selesai: '2026-12-17T15:15:00Z', supervisorId: null, supervisorName: null, subjects: [], jumlahKlaim: 0, jumlahSelesai: 0, jumlahBelumMulai: 0, jumlahMenungguEsai: 0, jumlahTanpaJawaban: 0, rataRata: null },
    { id: 'slot-nanti', jam: 1, mulai: '2026-12-22T00:30:00Z', selesai: '2026-12-22T05:10:00Z', supervisorId: null, supervisorName: null, subjects: [{ id: 'm2', name: 'Fisika' }], jumlahKlaim: 0, jumlahSelesai: 0, jumlahBelumMulai: 0, jumlahMenungguEsai: 0, jumlahTanpaJawaban: 0, rataRata: null }
  ]
}]
const jendela = [{
  examId: 'e1', namaUjian: 'PAS Ganjil', mapel: 'Matematika', rombel: 'X TKJ 1',
  mulai: '2026-12-11T13:00:00Z', selesai: '2026-12-11T14:30:00Z',
  jumlah: 1, namaSiswa: ['Siswa Contoh'], ruanganLabel: 'Ruang 01 · Pengawas Guru A'
}]

const semua = [
  ...barisArsipReguler(ujian, SEKARANG),
  ...barisArsipTambahan(sesi, SEKARANG),
  ...barisArsipSusulan(jendela, SEKARANG)
]

cek('tanggal WIB tidak geser hari', () => {
  assert.equal(kunciTanggalWib('2026-12-08T00:35:00Z'), '2026-12-08') // 07.35 WIB
  assert.equal(kunciTanggalWib('2026-12-17T12:35:00Z'), '2026-12-17') // 19.35 WIB
  assert.equal(labelRentangJamWib('2026-12-17T12:35:00Z', '2026-12-17T15:00:00Z'), '19.35–22.00')
})

cek('reguler diringkas per tanggal', () => {
  const reguler = barisArsipReguler(ujian, SEKARANG)
  assert.equal(reguler.length, 2)
  const hari8 = reguler.find(b => b.id === 'reguler-2026-12-08')
  assert.equal(hari8.sesi, 2)
  assert.equal(hari8.peserta, 2) // 2 rombel
  assert.equal(hari8.selesaiCount, 2)
  assert.equal(hari8.rataRata, 75)
  assert.equal(hari8.status, 'arsip')
  assert.equal(hari8.examId, undefined) // banyak ujian: tidak menunjuk satu detail
  const hari14 = reguler.find(b => b.id === 'reguler-2026-12-14')
  assert.equal(hari14.examId, 'e3')
  assert.equal(hari14.rataRata, null) // average 0 = belum ada nilai
})

cek('slot susulan tambahan lewat + kosong tetap tercatat', () => {
  const tambahan = barisArsipTambahan(sesi, SEKARANG)
  assert.equal(tambahan.length, 3)
  const lewat = tambahan.find(b => b.id === 'tambahan-slot-lewat')
  assert.equal(lewat.status, 'arsip')
  assert.equal(lewat.peserta, 358)
  assert.equal(lewat.selesaiCount, 357)
  assert.equal(lewat.rataRata, 47.2)
  assert.equal(lewat.menungguEsai, 28)
  const kosong = tambahan.find(b => b.id === 'tambahan-slot-kosong')
  assert.equal(kosong.peserta, 0)
  assert.equal(kosong.rataRata, null)
  const nanti = tambahan.find(b => b.id === 'tambahan-slot-nanti')
  assert.equal(nanti.status, 'terjadwal')
})

cek('susulan per siswa jadi baris sendiri menunjuk ujian asli', () => {
  const susulan = barisArsipSusulan(jendela, SEKARANG)
  assert.equal(susulan.length, 1)
  assert.equal(susulan[0].examId, 'e1')
  assert.equal(susulan[0].peserta, 1)
  assert.equal(susulan[0].status, 'arsip')
})

cek('pengelompokan minggu dari minggu ujian terawal', () => {
  const grup = kelompokMingguArsip(semua, 'baru')
  // Terawal 8 Des (Selasa) -> minggu ke-1; 11 Des susulan masih minggu ke-1;
  // 14 & 17 Des minggu ke-2; 22 Des minggu ke-3. Terbaru dulu.
  assert.deepEqual(grup.map(g => g.label), ['Minggu ke-3', 'Minggu ke-2', 'Minggu ke-1'])
  assert.equal(grup[2].baris.length, 2) // reguler 8 Des + susulan 11 Des
  assert.equal(grup[1].baris.length, 3) // reguler 14 Des + 2 slot 17 Des
  assert.ok(grup[1].meta.includes('14 Des 2026'))
  assert.ok(grup[1].meta.includes('17 Des 2026'))
  // baris di dalam grup terbaru dulu
  assert.equal(grup[1].baris[0].id, 'tambahan-slot-kosong')
})

cek('urut terlama membalik grup dan baris', () => {
  const grup = kelompokMingguArsip(semua, 'lama')
  assert.deepEqual(grup.map(g => g.label), ['Minggu ke-1', 'Minggu ke-2', 'Minggu ke-3'])
  assert.equal(grup[0].baris[0].id, 'reguler-2026-12-08')
})

cek('filter jenis dan pencarian', () => {
  assert.equal(saringArsip(semua, 'tambahan', '').length, 3)
  assert.equal(saringArsip(semua, 'reguler', '').length, 2)
  assert.equal(saringArsip(semua, 'semua', 'matematika').length, 3) // reguler 8, susulan, slot lewat
  assert.equal(saringArsip(semua, 'tambahan', 'fisika').length, 1)
  assert.equal(saringArsip(semua, 'semua', 'tidak-ada').length, 0)
})

cek('statistik ringkas arsip', () => {
  const r = ringkasArsip(semua)
  assert.equal(r.sesiReguler, 3)
  assert.equal(r.klaimTambahan, 358)
  assert.equal(r.selesaiTambahan, 357)
  assert.equal(r.menungguEsai, 28)
})

cek('ekspor CSV berisi semua baris terfilter', () => {
  const csv = csvArsip(saringArsip(semua, 'tambahan', ''))
  const baris = csv.split('\r\n')
  assert.equal(baris.length, 4) // kepala + 3 slot
  assert.ok(baris[0].includes('Tanggal'))
  assert.ok(csv.includes('Ujian Susulan Tambahan'))
  assert.ok(csv.includes('47,2'))
  assert.ok(csv.includes('Arsip · Selesai'))
})

console.log(`\n${lulus} tes arsip lulus`)
