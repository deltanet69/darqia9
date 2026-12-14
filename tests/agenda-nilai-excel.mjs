// Uji template & parser impor nilai Agenda Mengajar — jalankan: node --experimental-strip-types tests/agenda-nilai-excel.mjs
import assert from 'node:assert/strict'
import { aoaTemplateNilai, namaFileTemplateNilai, parseNilaiExcel } from '../app/utils/agendaNilaiExcel.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

const buku = {
  kelas_nama: 'X AK', mapel_nama: 'Bahasa Indonesia', semester: 1,
  tahun_ajaran: '2026/2027', guru_nama: 'Contoh Guru, S.Pd.'
}
const siswa = [
  { id: 's1', nis: '2627010001', nisn: '0012345678', name: 'Siswa Contoh A' },
  { id: 's2', nis: '2627010002', nisn: '0012345679', name: 'Siswa Contoh B' },
  { id: 's3', nis: '2627010003', nisn: '', name: 'Siswa Contoh C' }
]
const nilaiAda = [
  { siswa_id: 's1', jenis: 'pas', nomor: null, nilai: '51', nilai_awal: '51' },
  { siswa_id: 's1', jenis: 'tugas', nomor: 1, nilai: '80' },
  { siswa_id: 's2', jenis: 'tugas', nomor: 6, nilai: '77' }
]

cek('template: metadata, roster, nilai existing, kolom tugas mengikuti yang terbesar', () => {
  const aoa = aoaTemplateNilai(buku, siswa, nilaiAda)
  assert.deepEqual(aoa[1], ['Kelas', 'X AK'])
  assert.deepEqual(aoa[2], ['Mata Pelajaran', 'Bahasa Indonesia'])
  assert.equal(aoa[7].filter(c => String(c).startsWith('Tugas')).length, 6)
  assert.equal(aoa[8][3], 'Siswa Contoh A')
  assert.equal(aoa[8][4], 80) // Tugas 1 existing
  assert.equal(aoa[8].at(-1), 51) // PAS existing dari CBT
  assert.equal(namaFileTemplateNilai(buku), 'Nilai-Bahasa-Indonesia-X-AK-Semester-1.xlsx')
})

cek('round-trip: template tanpa diubah tidak menghasilkan perubahan', () => {
  const hasil = parseNilaiExcel(aoaTemplateNilai(buku, siswa, nilaiAda), buku, siswa, nilaiAda)
  assert.equal(hasil.perubahan.length, 0)
  assert.equal(hasil.sama, 3)
  assert.equal(hasil.siswaTerbaca, 3)
  assert.equal(hasil.galat.length, 0)
})

cek('kosong dilewati, sama dilewati, berubah tercatat dengan nilai lama', () => {
  const aoa = aoaTemplateNilai(buku, siswa, nilaiAda)
  aoa[8][4] = 85 // Tugas 1 s1: 80 -> 85
  aoa[8][5] = '' // Tugas 2 kosong: tidak diubah
  aoa[8].splice(-2, 1, 78) // PTS s1 baru
  aoa[9].splice(-1, 1, 62) // PAS s2 baru
  const hasil = parseNilaiExcel(aoa, buku, siswa, nilaiAda)
  assert.deepEqual(hasil.perubahan.map(p => [p.nama, p.label, p.lama, p.baru]), [
    ['Siswa Contoh A', 'Tugas 1', '80', '85'],
    ['Siswa Contoh A', 'PTS', '', '78'],
    ['Siswa Contoh B', 'PAS', '', '62']
  ])
  assert.ok(hasil.kosong > 0)
})

cek('kolom Tugas 6 dst yang ditambah guru terbaca', () => {
  const aoa = aoaTemplateNilai(buku, siswa, [])
  aoa[7].splice(-2, 0, 'Tugas 6', 'Tugas 7')
  aoa[8].splice(-2, 0, 90, 91)
  const hasil = parseNilaiExcel(aoa, buku, siswa, [])
  assert.deepEqual(hasil.perubahan.map(p => [p.label, p.baru]), [['Tugas 6', '90'], ['Tugas 7', '91']])
  assert.equal(hasil.tugasTerbesar, 7)
})

cek('nilai invalid ditolak per sel, sel benar tetap masuk', () => {
  const aoa = aoaTemplateNilai(buku, siswa, [])
  aoa[8][4] = 101
  aoa[8][5] = 85.5
  aoa[8][6] = 'delapan'
  aoa[8][7] = -1
  aoa[8][8] = 88
  const hasil = parseNilaiExcel(aoa, buku, siswa, [])
  assert.equal(hasil.galat.length, 4)
  assert.deepEqual(hasil.perubahan.map(p => p.baru), ['88'])
})

cek('metadata kelas/mapel/semester beda ditolak total', () => {
  const aoa = aoaTemplateNilai({ ...buku, kelas_nama: 'XI AK' }, siswa, [])
  assert.throws(() => parseNilaiExcel(aoa, buku, siswa, []), /XI AK.*buku yang dibuka X AK/)
  const aoa2 = aoaTemplateNilai({ ...buku, semester: 2 }, siswa, [])
  assert.throws(() => parseNilaiExcel(aoa2, buku, siswa, []), /Semester 2/)
})

cek('siswa tak dikenal dan baris ganda dilaporkan, baris lain tetap jalan', () => {
  const aoa = aoaTemplateNilai(buku, siswa, [])
  aoa.push([4, '9999999999', '999', 'Siswa Asing', 90])
  aoa.push([5, siswa[0].nisn, siswa[0].nis, siswa[0].name, 95])
  aoa[8][4] = 84
  const hasil = parseNilaiExcel(aoa, buku, siswa, [])
  assert.equal(hasil.galat.length, 2)
  assert.deepEqual(hasil.perubahan.map(p => p.baru), ['84'])
})

cek('cocok lewat No. Induk bila NISN kosong, NISN angka kehilangan nol depan tetap ketemu', () => {
  const aoa = aoaTemplateNilai(buku, siswa, [])
  aoa[8][1] = 12345678 // NISN s1 sebagai angka Excel
  aoa[8][4] = 86
  aoa[10][1] = '' // s3 tanpa NISN, cocok via No. Induk
  aoa[10][4] = 87
  const hasil = parseNilaiExcel(aoa, buku, siswa, [])
  assert.deepEqual(hasil.perubahan.map(p => [p.nama, p.baru]), [
    ['Siswa Contoh A', '86'],
    ['Siswa Contoh C', '87']
  ])
})

cek('PAS berubah membawa nilai awal CBT untuk label pratinjau', () => {
  const aoa = aoaTemplateNilai(buku, siswa, nilaiAda)
  aoa[8].splice(-1, 1, 70)
  const hasil = parseNilaiExcel(aoa, buku, siswa, nilaiAda)
  assert.equal(hasil.perubahan.length, 1)
  assert.equal(hasil.perubahan[0].lama, '51')
  assert.equal(hasil.perubahan[0].nilai_awal, '51')
})

console.log(`\n${lulus} tes lulus`)
