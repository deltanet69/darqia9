// Tes logika murni Jadwal Pelajaran (composable useJadwalPelajaran).
// Jalankan: node --experimental-strip-types tests/jadwal-pelajaran.mjs
import assert from 'node:assert/strict'
import {
  setelanBawaan, bangunSlotJam, waktuDariJamKe, jamKeDariWaktu,
  rentangTumpangTindih, cariBentrok, tingkatDariNamaKelas,
  jamBerlangsung, hitungKejadian, warnaMapel, rincianBentrok,
  durasiMenitEntri, jpDariDurasi
} from '../app/composables/useJadwalPelajaran.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }

const slots = bangunSlotJam(setelanBawaan())

cek('bangunSlotJam: pola bawaan 8 jam + 2 istirahat tersusun benar', () => {
  assert.equal(slots.length, 10)
  assert.deepEqual(slots[0], { jenis: 'jam', ke: 1, mulai: '07:00', selesai: '07:45' })
  assert.deepEqual(slots[4], { jenis: 'istirahat', label: 'Istirahat', mulai: '10:00', selesai: '10:20' })
  assert.deepEqual(slots[7], { jenis: 'istirahat', label: 'Istirahat & Shalat', mulai: '11:50', selesai: '12:30' })
  assert.deepEqual(slots[9], { jenis: 'jam', ke: 8, mulai: '13:15', selesai: '14:00' })
})

cek('bangunSlotJam: setelan khusus (mulai 06:30, 40 menit, tanpa istirahat kedua)', () => {
  const kustom = bangunSlotJam({ mulai: '06:30', durasiJP: 40, jumlahJam: 6, istirahat: [{ setelah: 3, durasi: 15, label: 'Istirahat' }] })
  assert.equal(kustom.length, 7)
  assert.equal(kustom[0].mulai, '06:30')
  assert.equal(kustom[3].jenis, 'istirahat')
  assert.equal(kustom[3].mulai, '08:30')
  assert.equal(kustom[6].selesai, '10:45')
})

cek('waktuDariJamKe <-> jamKeDariWaktu konsisten (round-trip)', () => {
  assert.deepEqual(waktuDariJamKe(slots, 1, 2), { startsAt: '07:00', endsAt: '08:30' })
  assert.deepEqual(waktuDariJamKe(slots, 3, 4), { startsAt: '08:30', endsAt: '10:00' })
  assert.deepEqual(jamKeDariWaktu(slots, '07:00', '08:30'), { mulaiKe: 1, selesaiKe: 2 })
  assert.deepEqual(jamKeDariWaktu(slots, '08:30:00', '10:00:00'), { mulaiKe: 3, selesaiKe: 4 })
  // Jam manual bebas pola: dipetakan ke slot yang tumpang tindih / terdekat
  assert.deepEqual(jamKeDariWaktu(slots, '07:10', '08:30'), { mulaiKe: 1, selesaiKe: 2 })
  assert.deepEqual(jamKeDariWaktu(slots, '06:30', '07:00'), { mulaiKe: 1, selesaiKe: 1 }) // sebelum pola
  assert.deepEqual(jamKeDariWaktu(slots, '14:00', '15:00'), { mulaiKe: 8, selesaiKe: 8 }) // sesudah pola
  assert.deepEqual(jamKeDariWaktu(slots, '10:00', '10:20'), { mulaiKe: 5, selesaiKe: 5 }) // hanya di jeda istirahat
  assert.equal(waktuDariJamKe(slots, 1, 99), null)
})

cek('durasiMenitEntri & jpDariDurasi: JP dari menit asli, jeda istirahat tidak dihitung', () => {
  assert.equal(durasiMenitEntri({ startsAt: '06:30', endsAt: '07:00' }), 30)
  assert.equal(jpDariDurasi({ startsAt: '07:00', endsAt: '08:30' }, 45, slots), 2)
  assert.equal(jpDariDurasi({ startsAt: '08:30', endsAt: '11:50' }, 45, slots), 4) // melewati istirahat 20 mnt
  assert.equal(jpDariDurasi({ startsAt: '07:00', endsAt: '14:00' }, 45, slots), 8) // sehari penuh pola
  assert.equal(jpDariDurasi({ startsAt: '06:30', endsAt: '07:00' }, 45, slots), 1) // manual 30 mnt, minimal 1
  assert.equal(jpDariDurasi({ startsAt: '07:00', endsAt: '10:00' }, 45, slots), 4) // blok praktik 180 mnt
})

cek('rentangTumpangTindih: bersebelahan tidak dianggap bentrok', () => {
  assert.equal(rentangTumpangTindih('07:00', '08:30', '08:30', '10:00'), false)
  assert.equal(rentangTumpangTindih('07:00', '08:30', '08:00', '09:00'), true)
  assert.equal(rentangTumpangTindih('07:00', '08:30', '10:00', '11:00'), false)
})

const daftarContoh = [
  { id: 'a', classId: 'k1', subjectId: 'm1', teacherId: 'g1', day: 1, startsAt: '07:00', endsAt: '08:30', room: 'Lab TKJ 1', notes: '', mulaiKe: 1, selesaiKe: 2 },
  { id: 'b', classId: 'k2', subjectId: 'm2', teacherId: 'g2', day: 1, startsAt: '08:30', endsAt: '10:00', room: 'R. 2.4', notes: '', mulaiKe: 3, selesaiKe: 4 }
]

cek('cariBentrok: guru sama + jam tumpang tindih terdeteksi lintas kelas', () => {
  const hasil = cariBentrok(daftarContoh, { classId: 'k3', teacherId: 'g1', day: 1, startsAt: '08:00', endsAt: '09:00', room: '' })
  assert.equal(hasil.guru?.id, 'a')
  assert.equal(hasil.kelas, null)
})

cek('cariBentrok: kelas sama terdeteksi; hari berbeda aman', () => {
  const kelas = cariBentrok(daftarContoh, { classId: 'k1', teacherId: 'g9', day: 1, startsAt: '07:30', endsAt: '08:00', room: '' })
  assert.equal(kelas.kelas?.id, 'a')
  const aman = cariBentrok(daftarContoh, { classId: 'k1', teacherId: 'g1', day: 2, startsAt: '07:00', endsAt: '08:30', room: 'Lab TKJ 1' })
  assert.deepEqual(aman, { guru: null, kelas: null, ruangan: null })
})

cek('cariBentrok: ruangan sama lintas kelas terdeteksi; abaikanId mengecualikan diri sendiri', () => {
  const ruang = cariBentrok(daftarContoh, { classId: 'k3', teacherId: 'g9', day: 1, startsAt: '07:15', endsAt: '08:00', room: 'lab tkj 1' })
  assert.equal(ruang.ruangan?.id, 'a')
  const sendiri = cariBentrok(daftarContoh, { classId: 'k1', teacherId: 'g1', day: 1, startsAt: '07:00', endsAt: '08:30', room: 'Lab TKJ 1' }, 'a')
  assert.deepEqual(sendiri, { guru: null, kelas: null, ruangan: null })
})

cek('tingkatDariNamaKelas: awalan romawi dibaca tepat (XII sebelum XI sebelum X)', () => {
  assert.equal(tingkatDariNamaKelas('X TKJ 1'), 'X')
  assert.equal(tingkatDariNamaKelas('XI AKL 1'), 'XI')
  assert.equal(tingkatDariNamaKelas('XII TKR 2'), 'XII')
  assert.equal(tingkatDariNamaKelas('VII A'), 'VII')
  assert.equal(tingkatDariNamaKelas('VIII B'), 'VIII')
  assert.equal(tingkatDariNamaKelas('IX A'), 'IX')
  assert.equal(tingkatDariNamaKelas('Kelas Khusus'), '')
})

cek('jamBerlangsung: pukul di dalam jam pelajaran, istirahat, dan di luar jam', () => {
  assert.equal(jamBerlangsung(slots, '09:12')?.ke, 3)
  assert.equal(jamBerlangsung(slots, '07:00')?.ke, 1)
  assert.equal(jamBerlangsung(slots, '10:05')?.jenis, 'istirahat')
  assert.equal(jamBerlangsung(slots, '14:00'), null)
  assert.equal(jamBerlangsung(slots, '06:30'), null)
})

cek('hitungKejadian: jumlah Senin dalam rentang (Okt 2026: 5, 12, 19, 26)', () => {
  assert.equal(hitungKejadian(1, '2026-10-01', '2026-10-31'), 4)
  assert.equal(hitungKejadian(1, '2026-10-05', '2026-10-05'), 1) // 5 Okt 2026 = Senin
  assert.equal(hitungKejadian(2, '2026-10-05', '2026-10-05'), 0)
  assert.equal(hitungKejadian(5, '2026-10-30', '2026-10-30'), 1) // 30 Okt 2026 = Jumat
  assert.equal(hitungKejadian(1, '2026-10-31', '2026-10-01'), 0) // rentang terbalik
})

cek('cariBentrok: jadwal tanpa guru tidak pernah bentrok guru, bentrok kelas tetap terdeteksi', () => {
  const tanpaGuru = [{ ...daftarContoh[0], teacherId: '' }]
  const baru = { day: tanpaGuru[0].day, startsAt: tanpaGuru[0].startsAt, endsAt: tanpaGuru[0].endsAt, room: '' }
  assert.equal(cariBentrok(tanpaGuru, { ...baru, classId: 'k9', teacherId: '' }).guru, null)
  assert.ok(cariBentrok(tanpaGuru, { ...baru, classId: tanpaGuru[0].classId, teacherId: '' }).kelas)
})

cek('cariBentrok: kelas gabungan (guru, mapel, jam sama) bukan bentrok; mapel beda atau jam sebagian tetap bentrok', () => {
  const dasar = { id: 'a', classId: 'k1', subjectId: 'm1', teacherId: 'g1', day: 1, startsAt: '07:30', endsAt: '08:15', room: '', notes: '', mulaiKe: 1, selesaiKe: 1 }
  const baru = { classId: 'k2', teacherId: 'g1', day: 1, startsAt: '07:30', endsAt: '08:15', room: '' }
  assert.equal(cariBentrok([dasar], { ...baru, subjectId: 'm1' }).guru, null)
  assert.ok(cariBentrok([dasar], { ...baru, subjectId: 'm2' }).guru)
  assert.ok(cariBentrok([dasar], { ...baru, subjectId: 'm1', endsAt: '09:00' }).guru)
  assert.ok(cariBentrok([dasar], baru).guru)
})

cek('rincianBentrok: pasangan dicatat sekali per jenis, lintas kelas ikut terdeteksi', () => {
  const e = (id, classId, teacherId, subjectId, startsAt, endsAt, room = '') => ({ id, classId, subjectId, teacherId, day: 2, startsAt, endsAt, room, notes: '', mulaiKe: null, selesaiKe: null })
  const semua = [
    e('a', 'k1', 'g1', 'm1', '07:30', '08:15'),
    e('b', 'k1', 'g2', 'm2', '08:00', '08:45'), // kelas k1 ganda dengan a
    e('c', 'k2', 'g1', 'm3', '07:30', '08:15'), // guru g1 bentrok dengan a (mapel beda)
    e('d', 'k3', 'g3', 'm1', '10:00', '10:45', 'R1'),
    e('f', 'k4', 'g4', 'm1', '10:00', '10:45', 'R1') // ruangan sama dengan d
  ]
  const hasil = rincianBentrok(semua, semua.filter(x => x.classId === 'k1'))
  assert.deepEqual(hasil.map(h => h.jenis).sort(), ['guru', 'kelas'])
  const kelas = hasil.find(h => h.jenis === 'kelas')
  assert.deepEqual([kelas.a.id, kelas.b.id].sort(), ['a', 'b'])
  // dihitung dari dua sisi tetap satu baris
  assert.equal(rincianBentrok(semua, semua.filter(x => ['a', 'b'].includes(x.id))).filter(h => h.jenis === 'kelas').length, 1)
  assert.equal(rincianBentrok(semua, [semua[3]]).filter(h => h.jenis === 'ruangan').length, 1)
  assert.deepEqual(rincianBentrok([semua[0]], [semua[0]]), [])
})

cek('aturan jadwal: guru sama, mapel sama, jam sama di beberapa kelas (termasuk ruangan sama) = aman', () => {
  const e = (id, classId, teacherId, subjectId, startsAt = '07:30', endsAt = '08:15', room = 'Aula') => ({ id, classId, subjectId, teacherId, day: 1, startsAt, endsAt, room, notes: '', mulaiKe: 1, selesaiKe: 1 })
  const semua = [e('a', 'vii', 'muiz', 'yanbua'), e('b', 'viii', 'muiz', 'yanbua')]
  const kelasIx = { classId: 'ix', teacherId: 'muiz', subjectId: 'yanbua', day: 1, startsAt: '07:30', endsAt: '08:15', room: 'Aula' }
  const hasil = cariBentrok(semua, kelasIx)
  assert.deepEqual([hasil.guru, hasil.kelas, hasil.ruangan], [null, null, null])
  assert.deepEqual(rincianBentrok(semua, semua), [])
})

cek('aturan jadwal: guru sama di jam sama tapi mapel berbeda = ditolak', () => {
  const dasar = { id: 'a', classId: 'vii', subjectId: 'yanbua', teacherId: 'muiz', day: 1, startsAt: '07:30', endsAt: '08:15', room: '', notes: '', mulaiKe: 1, selesaiKe: 1 }
  const hasil = cariBentrok([dasar], { classId: 'viii', teacherId: 'muiz', subjectId: 'fikih', day: 1, startsAt: '07:30', endsAt: '08:15', room: '' })
  assert.equal(hasil.guru?.id, 'a')
})

cek('aturan jadwal: satu kelas, satu jam = tidak boleh dua guru, walau mapel sama', () => {
  const dasar = { id: 'a', classId: 'vii', subjectId: 'yanbua', teacherId: 'muiz', day: 1, startsAt: '07:30', endsAt: '08:15', room: '', notes: '', mulaiKe: 1, selesaiKe: 1 }
  const guruLain = cariBentrok([dasar], { classId: 'vii', teacherId: 'ali', subjectId: 'yanbua', day: 1, startsAt: '07:30', endsAt: '08:15', room: '' })
  assert.equal(guruLain.kelas?.id, 'a')
  const guruSama = cariBentrok([dasar], { classId: 'vii', teacherId: 'muiz', subjectId: 'yanbua', day: 1, startsAt: '07:30', endsAt: '08:15', room: '' })
  assert.equal(guruSama.kelas?.id, 'a')
})

cek('aturan jadwal: ruangan sama dipakai guru/mapel berbeda tetap bentrok', () => {
  const dasar = { id: 'a', classId: 'vii', subjectId: 'yanbua', teacherId: 'muiz', day: 1, startsAt: '07:30', endsAt: '08:15', room: 'Aula', notes: '', mulaiKe: 1, selesaiKe: 1 }
  const hasil = cariBentrok([dasar], { classId: 'viii', teacherId: 'ali', subjectId: 'fikih', day: 1, startsAt: '07:30', endsAt: '08:15', room: 'aula' })
  assert.equal(hasil.ruangan?.id, 'a')
})

cek('Tahfidz paralel: TAQA vs TAQ4 guru dan jam persis sama bukan bentrok (dua arah, termasuk ruangan)', () => {
  const e = (id, classId, subjectId, subjectCode, startsAt = '14:20', endsAt = '15:00', room = 'Aula') =>
    ({ id, classId, subjectId, subjectCode, teacherId: 'muaz', day: 5, startsAt, endsAt, room, notes: '', mulaiKe: null, selesaiKe: null })
  const taqA = e('a', '7.1', 'm-taqa', 'TAQA')
  const kandidat = (subjectId, subjectCode, extra = {}) =>
    ({ classId: '7.3', teacherId: 'muaz', subjectId, subjectCode, day: 5, startsAt: '14:20', endsAt: '15:00', room: 'Aula', ...extra })
  // TAQA terpasang, slot paralel diganti TAQ4
  assert.deepEqual(cariBentrok([taqA], kandidat('m-taq4', 'TAQ4')), { guru: null, kelas: null, ruangan: null })
  // arah sebaliknya: TAQ4 terpasang, kandidat TAQA
  assert.deepEqual(cariBentrok([e('b', '7.3', 'm-taq4', 'TAQ4')], kandidat('m-taqa', 'TAQA', { classId: '7.1' })), { guru: null, kelas: null, ruangan: null })
  // TAQ4 vs TAQ4 tetap gabungan
  assert.equal(cariBentrok([e('b', '7.3', 'm-taq4', 'TAQ4')], kandidat('m-taq4', 'TAQ4', { classId: '7.1' })).guru, null)
  // guru sama, jam persis, mapel lain tetap bentrok guru dan ruangan
  const lain = cariBentrok([taqA], kandidat('m-fikih', 'FIK'))
  assert.equal(lain.guru?.id, 'a')
  assert.equal(lain.ruangan?.id, 'a')
  // pasangan tahfidz tapi jam hanya sebagian tumpang tindih tetap bentrok
  assert.equal(cariBentrok([taqA], kandidat('m-taq4', 'TAQ4', { endsAt: '15:40' })).guru?.id, 'a')
  assert.equal(cariBentrok([taqA], kandidat('m-taq4', 'TAQ4', { startsAt: '14:00' })).guru?.id, 'a')
  // KPI/popup bentrok tidak mencatat pasangan tahfidz paralel
  const pasangan = [taqA, e('b', '7.3', 'm-taq4', 'TAQ4')]
  assert.deepEqual(rincianBentrok(pasangan, pasangan), [])
})

cek('warnaMapel: stabil untuk nama yang sama', () => {
  assert.equal(warnaMapel('Matematika'), warnaMapel('Matematika'))
  assert.notEqual(warnaMapel('Matematika'), '')
})

console.log(`\n${lolos} kelompok tes lolos`)
