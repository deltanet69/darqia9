// Tes progres pertemuan/tugas Agenda Mengajar — jalankan: node tests/agenda-pertemuan.mjs
// Penyebut pertemuan mengikuti total riil buku (22 pertemuan -> xx/22, tidak mentok 20);
// tugas tetap cap 5/5. Penyebut nilai kehadiran tidak diuji di sini (sudah jumlah riil).
import assert from 'node:assert/strict'
import { capTampilan, kelompokBukuAgenda, labelBukuAgenda, normalisasiBukuAgenda, progresPertemuan } from '../app/composables/useAgendaMengajar.ts'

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

// Satu baris per kelas+mapel: buku utama di depan, buku dobel guru lama
// dikelompokkan (badge "+N buku lama") dan tetap bisa dibuka.
const bukuAgenda = (id, mapel, guru, peran) => normalisasiBukuAgenda({
  buku_id: id, kelas_id: 'k1', mapel_id: mapel, mapel_nama: mapel, guru_id: guru, guru_nama: guru, peran_buku: peran })
const opsiAgenda = kelompokBukuAgenda([
  bukuAgenda('lama1', 'Matematika', 'Guru Lama', 'lama'),
  bukuAgenda('utama1', 'Matematika', 'Guru Jadwal', 'utama'),
  bukuAgenda('lama2', 'Matematika', 'Guru Terdahulu', 'lama'),
  bukuAgenda('ict1', 'ICT', 'Guru ICT', undefined) // sebelum SQL 0189: tanpa peran = utama
])
assert.deepEqual(opsiAgenda.map(o => `${o.buku.mapel_nama}:${o.buku.buku_id}:+${o.bukuLama.length}`),
  ['ICT:ict1:+0', 'Matematika:utama1:+2'])
assert.deepEqual(opsiAgenda[1].bukuLama.map(b => b.buku_id), ['lama1', 'lama2'])
assert.equal(labelBukuAgenda(opsiAgenda[1].buku), 'Matematika')
assert.equal(labelBukuAgenda(opsiAgenda[1].bukuLama[0]), 'Matematika (buku lama)')
assert.equal(normalisasiBukuAgenda({}).peran_buku, 'utama')
console.log('agenda: kelompok buku utama + buku lama lulus')
