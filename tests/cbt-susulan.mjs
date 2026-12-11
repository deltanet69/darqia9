// Uji kategorisasi susulan per siswa + keadaan jadwal susulan siswa.
// Jalankan: node --experimental-strip-types tests/cbt-susulan.mjs
import assert from 'node:assert/strict'
import { barisMapelSusulan, grupRuangSusulan, hitungBerlangsungTimetable, kategoriSusulan, kelompokJadwalSusulan, opsiMapelSusulan, payloadPengawasPerRuangSusulan, pengawasWarisanSusulan, rencanaPengawasRuangSusulan, ringkasRuangPengawasSusulan, statusJadwalSusulan, validasiSlotSusulanTambahan, keadaanSlotTambahan, bisaKlaimSlotTambahan } from '../app/utils/cbtSusulan.ts'
import { bisaDibuka, keadaanUjian } from '../app/utils/cbtSiswaJadwal.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

cek('belum ujian sama sekali eligible', () => {
  const h = kategoriSusulan({ status: 'Belum mulai', progress: 0, total: 40, pelanggaran: [] })
  assert.equal(h.kategori, 'belum-ujian')
  assert.equal(h.label, 'Belum ujian sama sekali')
  assert.equal(h.eligible, true)
})
cek('jawaban belum lengkap menampilkan x/y', () => {
  const h = kategoriSusulan({ status: 'Mengerjakan', progress: 17, total: 40, pelanggaran: [] })
  assert.equal(h.kategori, 'belum-lengkap')
  assert.equal(h.label, 'Jawaban belum lengkap · 17/40 terjawab')
  assert.equal(h.eligible, true)
})
cek('terkunci pelanggaran ke-1/ke-2 tetap eligible, label menyebut ke berapa', () => {
  const h1 = kategoriSusulan({ status: 'Mengerjakan', progress: 5, total: 40, pelanggaran: [{ ke: 1, terkunci: true }] })
  assert.equal(h1.kategori, 'terkunci')
  assert.equal(h1.label, 'Terkunci pelanggaran ke-1 · 5/40 terjawab')
  assert.equal(h1.eligible, true)
  const h2 = kategoriSusulan({ status: 'Mengerjakan', progress: 9, total: 40, pelanggaran: [{ ke: 1, terkunci: false }, { ke: 2, terkunci: true }] })
  assert.equal(h2.label, 'Terkunci pelanggaran ke-2 · 9/40 terjawab')
  assert.equal(h2.eligible, true)
})
cek('terkumpul paksa pelanggaran ke-3 eligible dicentang susulan', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 20, total: 40, pelanggaran: [{ ke: 1, terkunci: false }, { ke: 2, terkunci: false }, { ke: 3, terkunci: true }] })
  assert.equal(h.kategori, 'terkumpul-paksa')
  assert.equal(h.label, 'Terkumpul paksa pelanggaran ke-3 · 20/40 terjawab')
  assert.equal(h.eligible, true)
  const h2 = kategoriSusulan({ status: 'terkunci', progress: 20, total: 55, pelanggaranTerbesar: 3, terkunciKe: 3 })
  assert.equal(h2.kategori, 'terkumpul-paksa')
  assert.equal(h2.eligible, true)
})
cek('sudah selesai tidak eligible', () => {
  const h = kategoriSusulan({ status: 'Selesai', progress: 40, total: 40, pelanggaran: [] })
  assert.equal(h.kategori, 'selesai')
  assert.equal(h.eligible, false)
})

cek('remedial nilai di bawah KKM eligible, label nilai/KKM/x-y', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 38, total: 40, nilai: 62.5, kkm: 77, menunggu: 0, pelanggaranTerbesar: 0, terkunciKe: 0 })
  assert.equal(h.kategori, 'remedial')
  assert.equal(h.label, 'Remedial · nilai 62,5 (KKM 77) · 38/40 terjawab')
  assert.equal(h.eligible, true)
})
cek('selesai tuntas nilai >= KKM tidak eligible', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 40, total: 40, nilai: 77, kkm: 77, menunggu: 0 })
  assert.equal(h.kategori, 'selesai')
  assert.equal(h.eligible, false)
})
cek('esai menunggu koreksi tampil perlu-koreksi, belum eligible walau nilai sementara rendah', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 40, total: 40, nilai: 50, kkm: 77, menunggu: 2 })
  assert.equal(h.kategori, 'perlu-koreksi')
  assert.equal(h.label, 'Perlu koreksi · 2 esai menunggu dinilai · 40/40 terjawab')
  assert.equal(h.eligible, false)
})
cek('status mentah RPC: belum_mulai, berlangsung sebagian, terkunci ke-2', () => {
  assert.equal(kategoriSusulan({ status: 'belum_mulai', progress: 0, total: 55 }).kategori, 'belum-ujian')
  assert.equal(kategoriSusulan({ status: 'berlangsung', progress: 20, total: 55 }).label, 'Jawaban belum lengkap · 20/55 terjawab')
  const h = kategoriSusulan({ status: 'terkunci', progress: 20, total: 55, pelanggaranTerbesar: 2, terkunciKe: 2 })
  assert.equal(h.kategori, 'terkunci')
  assert.equal(h.label, 'Terkunci pelanggaran ke-2 · 20/55 terjawab')
  assert.equal(h.eligible, true)
})
cek('remedial pelanggaran ke-3 tetap eligible (terkumpul paksa)', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 40, total: 40, nilai: 40, kkm: 77, menunggu: 0, pelanggaranTerbesar: 3 })
  assert.equal(h.kategori, 'terkumpul-paksa')
  assert.equal(h.eligible, true)
})
cek('selesai 47/55 nilai tuntas pelanggaran ke-2 eligible (kasus Callysta)', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 47, total: 55, nilai: 80, kkm: 75, menunggu: 0, pelanggaranTerbesar: 2, terkunciKe: 0 })
  assert.equal(h.kategori, 'belum-lengkap')
  assert.equal(h.label, 'Sudah terkumpul · jawaban belum lengkap · 47/55 terjawab')
  assert.equal(h.eligible, true)
})
cek('selesai lengkap tuntas tidak eligible', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 55, total: 55, nilai: 90, kkm: 75, menunggu: 0 })
  assert.equal(h.kategori, 'selesai')
  assert.equal(h.eligible, false)
})
cek('selesai belum lengkap ada esai menunggu koreksi tetap eligible', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 47, total: 55, nilai: 80, kkm: 75, menunggu: 2 })
  assert.equal(h.kategori, 'belum-lengkap')
  assert.equal(h.label, 'Sudah terkumpul · jawaban belum lengkap · 47/55 terjawab · 2 esai menunggu koreksi')
  assert.equal(h.eligible, true)
})
cek('selesai lengkap esai menunggu koreksi tidak eligible', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 55, total: 55, nilai: 80, kkm: 75, menunggu: 2 })
  assert.equal(h.kategori, 'perlu-koreksi')
  assert.equal(h.eligible, false)
})

// Jadwal susulan di aplikasi siswa: ujian asli 10 Des 07.35 WIB (00:35 UTC), susulan 20.00-21.15 WIB.
const ujian = (o = {}) => ({
  source: 'cbt', id: 'u1', jenis: 'akhir', mulai: '2026-12-10T00:35:00.000Z', durasi: 60,
  terkunci: false, nama: 'PAS', mapel: 'Produktif 1', statusUjian: 'selesai', statusSiswa: 'belum_mulai',
  dikumpulkan: null, susulanMulai: '2026-12-10T13:00:00.000Z', susulanSelesai: '2026-12-10T14:15:00.000Z', ...o
})
const ms = iso => new Date(iso).getTime()

cek('sebelum jendela susulan: belum (bukan lewat), tombol belum aktif', () => {
  assert.equal(keadaanUjian(ujian(), ms('2026-12-10T10:00:00Z')), 'belum')
  assert.equal(bisaDibuka(keadaanUjian(ujian(), ms('2026-12-10T10:00:00Z'))), false)
})
cek('di dalam jendela susulan: dapat dimulai walau ujian asli selesai', () => {
  assert.equal(keadaanUjian(ujian(), ms('2026-12-10T13:05:00Z')), 'dibuka')
  assert.equal(keadaanUjian(ujian({ statusSiswa: 'berlangsung' }), ms('2026-12-10T13:05:00Z')), 'berjalan')
})
cek('sesudah jendela susulan lewat: tidak diikuti / berjalan tidak lagi aktif', () => {
  assert.equal(keadaanUjian(ujian(), ms('2026-12-10T15:00:00Z')), 'lewat')
  assert.equal(keadaanUjian(ujian({ statusSiswa: 'berlangsung' }), ms('2026-12-10T15:00:00Z')), 'lewat')
})
cek('selesai dan akun terkunci tidak berubah oleh jadwal susulan', () => {
  assert.equal(keadaanUjian(ujian({ statusSiswa: 'selesai' }), ms('2026-12-10T13:05:00Z')), 'selesai')
  assert.equal(keadaanUjian(ujian({ statusSiswa: 'terkunci' }), ms('2026-12-10T13:05:00Z')), 'akun-terkunci')
})
cek('terkumpul paksa ke-3 yang dibuka server (0156) bisa masuk susulan', () => {
  // Kontrak 0156: assign/repair mengubah selesai/terkunci ke-3 menjadi
  // berlangsung + submitted_at kosong + pelanggaran lama dipulihkan, sehingga
  // di mata siswa keadaannya berjalan/dibuka, bukan selesai/akun-terkunci.
  const dibuka = ujian({ statusSiswa: 'berlangsung', dikumpulkan: null })
  assert.equal(keadaanUjian(dibuka, ms('2026-12-10T13:05:00Z')), 'berjalan')
  assert.equal(bisaDibuka(keadaanUjian(dibuka, ms('2026-12-10T13:05:00Z'))), true)
  assert.equal(bisaDibuka(keadaanUjian(ujian({ statusSiswa: 'selesai' }), ms('2026-12-10T13:05:00Z'))), false)
  assert.equal(bisaDibuka(keadaanUjian(ujian({ statusSiswa: 'terkunci' }), ms('2026-12-10T13:05:00Z'))), false)
})
cek('tanpa jadwal susulan perilaku lama tetap', () => {
  assert.equal(keadaanUjian(ujian({ susulanMulai: null, susulanSelesai: null }), ms('2026-12-10T10:00:00Z')), 'lewat')
  assert.equal(keadaanUjian(ujian({ susulanMulai: null, susulanSelesai: null, statusSiswa: 'berlangsung' }), ms('2026-12-10T10:00:00Z')), 'berjalan')
})

cek('opsi mapel dari baris kelas: satu opsi per ujian + jumlah siswa, filter hanya mapel terpilih', () => {
  const baris = [
    { examId: 'e1', mapel: 'Bahasa Inggris', namaUjian: 'PAS BI', mulaiUjian: '2026-12-08T00:35:00Z', nama: 'A' },
    { examId: 'e1', mapel: 'Bahasa Inggris', namaUjian: 'PAS BI', mulaiUjian: '2026-12-08T00:35:00Z', nama: 'B' },
    { examId: 'e2', mapel: 'PAI', namaUjian: 'PAS PAI', mulaiUjian: '2026-12-08T01:35:00Z', nama: 'C' }
  ]
  assert.deepEqual(opsiMapelSusulan(baris).map(o => [o.mapel, o.jumlah]), [['Bahasa Inggris', 2], ['PAI', 1]])
  assert.deepEqual(barisMapelSusulan(baris, 'e2').map(b => b.nama), ['C'])
  assert.deepEqual(barisMapelSusulan(baris, ''), [])
})

cek('entri jadwal susulan: satu entri per ujian+jendela, jumlah + nama + assignmentIds/classId, urut waktu', () => {
  const baris = [
    { assignmentId: 'a2', examId: 'e1', classId: 'k1', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Budi' },
    { assignmentId: 'a1', examId: 'e1', classId: 'k1', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Ani' },
    { assignmentId: 'a3', examId: 'e2', classId: 'k1', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Citra' },
    { assignmentId: 'a4', examId: 'e1', classId: 'k1', susulanMulai: '2026-12-12T13:00:00.000Z', susulanSelesai: '2026-12-12T14:15:00.000Z', namaSiswa: 'Dedi' },
    { assignmentId: 'a9', examId: '', classId: 'k1', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Rusak' }
  ]
  const entri = kelompokJadwalSusulan(baris)
  assert.equal(entri.length, 3)
  assert.deepEqual(entri.map(e => [e.examId, e.classId, e.jumlah, e.namaSiswa, [...e.assignmentIds].sort()]), [
    ['e1', 'k1', 2, ['Ani', 'Budi'], ['a1', 'a2']],
    ['e2', 'k1', 1, ['Citra'], ['a3']],
    ['e1', 'k1', 1, ['Dedi'], ['a4']]
  ])
})

cek('status entri susulan: terjadwal sebelum mulai, berlangsung di jendela, selesai sesudahnya', () => {
  const mulai = '2026-12-11T13:00:00.000Z'
  const selesai = '2026-12-11T14:15:00.000Z'
  assert.equal(statusJadwalSusulan(mulai, selesai, ms('2026-12-11T12:00:00Z')), 'Terjadwal')
  assert.equal(statusJadwalSusulan(mulai, selesai, ms('2026-12-11T13:30:00Z')), 'Berlangsung')
  assert.equal(statusJadwalSusulan(mulai, selesai, ms('2026-12-11T15:00:00Z')), 'Selesai')
})

cek('entri jadwal susulan: banyak ruang satu kelas satu jendela = 1 kartu rombel, ruang diringkas', () => {
  const dasar = { examId: 'e1', classId: 'k1', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z' }
  const entri = kelompokJadwalSusulan([
    { ...dasar, assignmentId: 'a1', namaSiswa: 'Ani', susulanRoomId: 'r1', namaRuang: 'Ruang 01', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' },
    { ...dasar, assignmentId: 'a2', namaSiswa: 'Budi', susulanRoomId: 'r1', namaRuang: 'Ruang 01', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' },
    { ...dasar, assignmentId: 'a3', namaSiswa: 'Citra', susulanRoomId: 'r2', namaRuang: 'Ruang 02', susulanSupervisorId: 'g2', namaPengawas: 'Guru Dua' },
    { ...dasar, assignmentId: 'a4', namaSiswa: 'Dedi' }
  ])
  assert.equal(entri.length, 1)
  assert.equal(entri[0].jumlah, 4)
  assert.deepEqual([...entri[0].assignmentIds].sort(), ['a1', 'a2', 'a3', 'a4'])
  assert.deepEqual(entri[0].ruangan.map(r => [r.namaRuang, r.namaPengawas, r.jumlah]), [
    ['Ruang 01', 'Guru Satu', 2],
    ['Ruang 02', 'Guru Dua', 1]
  ])
  assert.equal(ringkasRuangPengawasSusulan(entri[0].ruangan), '2 ruang \\u00b7 Ruang 01, Ruang 02 \\u00b7 2 pengawas')
  assert.equal(ringkasRuangPengawasSusulan(entri[0].ruangan.slice(0, 1)), 'Ruang 01 \\u00b7 Pengawas Guru Satu')
})

cek('entri jadwal susulan: dua kelas jendela sama = 2 rombel, hitungan berlangsung 1 sesi', () => {
  const dasar = { susulanMulai: '2026-12-11T02:50:00.000Z', susulanSelesai: '2026-12-11T03:50:00.000Z' }
  const baris = []
  // Pola screenshot: satu kelas tersebar belasan ruang, kelas lain menyusul.
  for (let i = 1; i <= 17; i++) {
    baris.push({ ...dasar, assignmentId: `x${i}`, examId: 'bi-xak', classId: 'x-ak', namaSiswa: `Siswa ${i}`, susulanRoomId: `r${i}`, namaRuang: `Ruang ${String(i).padStart(2, '0')}`, susulanSupervisorId: `g${i}`, namaPengawas: `Guru ${i}` })
  }
  baris.push({ ...dasar, assignmentId: 't1', examId: 'bi-xtkj1', classId: 'x-tkj1', namaSiswa: 'Tania', susulanRoomId: 'r1', namaRuang: 'Ruang 01', susulanSupervisorId: 'g1', namaPengawas: 'Guru 1' })
  const entri = kelompokJadwalSusulan(baris)
  assert.equal(entri.length, 2)
  assert.deepEqual(entri.map(e => [e.classId, e.jumlah, e.ruangan.length]), [['x-ak', 17, 17], ['x-tkj1', 1, 1]])
  const kartu = entri.map(e => ({ status: 'Berlangsung', susulan: { mulai: e.mulai, selesai: e.selesai } }))
  assert.equal(hitungBerlangsungTimetable(kartu), 1)
  assert.equal(hitungBerlangsungTimetable([...kartu, { status: 'Berlangsung' }]), 2)
})

cek('pewarisan pengawas: ruang+jendela beririsan mewarisi, ruang/jendela lain tidak', () => {
  const baris = [
    { assignmentId: 'a1', examId: 'e1', classId: 'x-ak', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Ani', susulanRoomId: 'r1', namaRuang: 'Ruang 01', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' },
    { assignmentId: 'a2', examId: 'e2', classId: 'xi-tsm', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Budi', susulanRoomId: 'r2', namaRuang: 'Ruang 02', susulanSupervisorId: 'g2', namaPengawas: 'Guru Dua' }
  ]
  // XI TSM menyusul di ruang yang sama, jendela sama persis: warisi Guru Satu.
  assert.deepEqual(
    pengawasWarisanSusulan(baris, 'r1', '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z'),
    { supervisorId: 'g1', namaPengawas: 'Guru Satu' })
  // Beririsan sebagian tetap warisi.
  assert.equal(pengawasWarisanSusulan(baris, 'r1', '2026-12-11T14:00:00.000Z', '2026-12-11T15:00:00.000Z')?.supervisorId, 'g1')
  // Jendela sesudahnya (tidak beririsan) dan ruang tanpa pengawas: tidak warisi.
  assert.equal(pengawasWarisanSusulan(baris, 'r1', '2026-12-11T14:15:00.000Z', '2026-12-11T15:30:00.000Z'), null)
  assert.equal(pengawasWarisanSusulan(baris, 'r9', '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z'), null)
  assert.equal(pengawasWarisanSusulan(baris, '', '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z'), null)
})

cek('pewarisan pengawas mode ubah: entri sendiri dikecualikan, entri kelas lain tetap mewarisi', () => {
  const baris = [
    { assignmentId: 'a1', examId: 'e1', classId: 'x-ak', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Ani', susulanRoomId: 'r1', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' },
    { assignmentId: 'a2', examId: 'e2', classId: 'xi-tsm', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Budi', susulanRoomId: 'r1', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' }
  ]
  // Ubah entri X AK saja (a1 dikecualikan): tetap warisi dari XI TSM di ruang sama.
  assert.equal(pengawasWarisanSusulan(baris, 'r1', '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z', ['a1'])?.supervisorId, 'g1')
  // Semua baris ruang itu milik entri sendiri: tidak ada pewarisan dari diri sendiri.
  assert.equal(pengawasWarisanSusulan(baris, 'r1', '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z', ['a1', 'a2']), null)
})

cek('grup ruang otomatis: siswa dikelompokkan per ruang ujiannya, tanpa ruang terakhir', () => {
  const grup = grupRuangSusulan([
    { assignmentId: 'a1', nama: 'Ahmad', roomId: 'r3', roomName: 'Ruang 03' },
    { assignmentId: 'a2', nama: 'Budi', roomId: 'r1', roomName: 'Ruang 01' },
    { assignmentId: 'a3', nama: 'Citra', roomId: 'r3', roomName: 'Ruang 03' },
    { assignmentId: 'a4', nama: 'Dedi', roomId: null, roomName: null }
  ])
  assert.deepEqual(grup.map(g => [g.roomId, g.namaRuang, g.jumlah, g.namaSiswa]), [
    ['r1', 'Ruang 01', 1, ['Budi']],
    ['r3', 'Ruang 03', 2, ['Ahmad', 'Citra']],
    ['', 'Belum ada ruang', 1, ['Dedi']]
  ])
  assert.deepEqual(grup[1].assignmentIds, ['a1', 'a3'])
  assert.deepEqual(grupRuangSusulan([]), [])
})

cek('rencana pengawas per ruang: warisan hanya ruang+jam beririsan, ruang lain tetap diset', () => {
  const terpilih = [
    { assignmentId: 'a1', nama: 'Ahmad', roomId: 'r3', roomName: 'Ruang 03' },
    { assignmentId: 'a2', nama: 'Budi', roomId: 'r1', roomName: 'Ruang 01' },
    { assignmentId: 'a3', nama: 'Dedi', roomId: null, roomName: null }
  ]
  const jadwal = [
    { assignmentId: 'x1', examId: 'e9', classId: 'xi-tsm', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Eka', susulanRoomId: 'r3', namaRuang: 'Ruang 03', susulanSupervisorId: 'g3', namaPengawas: 'Guru Tiga' },
    { assignmentId: 'x2', examId: 'e9', classId: 'xi-tsm', susulanMulai: '2026-12-11T15:00:00.000Z', susulanSelesai: '2026-12-11T16:15:00.000Z', namaSiswa: 'Fajar', susulanRoomId: 'r1', namaRuang: 'Ruang 01', susulanSupervisorId: 'g1', namaPengawas: 'Guru Satu' }
  ]
  const rencana = rencanaPengawasRuangSusulan(terpilih, jadwal, '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z')
  assert.deepEqual(rencana.map(g => [g.namaRuang, g.warisan?.supervisorId ?? null]), [
    ['Ruang 01', null],
    ['Ruang 03', 'g3'],
    ['Belum ada ruang', null]
  ])
  // Payload: satu entri per ruang, warisan supervisorId null, tanpa ruang tidak dikirim.
  assert.deepEqual(payloadPengawasPerRuangSusulan(rencana, { r1: 'g9', r3: 'g8' }), [
    { roomId: 'r1', supervisorId: 'g9' },
    { roomId: 'r3', supervisorId: null }
  ])
  // Belum dipilih: supervisorId null (validasi klien menolak sebelum RPC).
  assert.deepEqual(payloadPengawasPerRuangSusulan(rencana, {}), [
    { roomId: 'r1', supervisorId: null },
    { roomId: 'r3', supervisorId: null }
  ])
})

cek('rencana pengawas mode ubah: entri sendiri tidak mewarisi dari dirinya', () => {
  const terpilih = [{ assignmentId: 'a1', nama: 'Ahmad', roomId: 'r3', roomName: 'Ruang 03' }]
  const jadwal = [
    { assignmentId: 'a1', examId: 'e1', classId: 'x-ak', susulanMulai: '2026-12-11T13:00:00.000Z', susulanSelesai: '2026-12-11T14:15:00.000Z', namaSiswa: 'Ahmad', susulanRoomId: 'r3', susulanSupervisorId: 'g3', namaPengawas: 'Guru Tiga' }
  ]
  const rencana = rencanaPengawasRuangSusulan(terpilih, jadwal, '2026-12-11T13:00:00.000Z', '2026-12-11T14:15:00.000Z', ['a1'])
  assert.equal(rencana[0].warisan, null)
  assert.deepEqual(payloadPengawasPerRuangSusulan(rencana, { r3: 'g3' }), [{ roomId: 'r3', supervisorId: 'g3' }])
})


cek('susulan tambahan: validasi slot panitia (mapel wajib, pengawas wajib, tidak beririsan)', () => {
  const dasar = { jam: 1, mulai: '2026-12-14T00:30:00.000Z', selesai: '2026-12-14T02:00:00.000Z', supervisorId: 'g1', subjectIds: ['s1'] }
  assert.equal(validasiSlotSusulanTambahan([dasar]), null)
  assert.match(validasiSlotSusulanTambahan([{ ...dasar, subjectIds: [] }]), /Mapel Jam 1 wajib/)
  assert.match(validasiSlotSusulanTambahan([{ ...dasar, supervisorId: '' }]), /Pengawas standby Jam 1 wajib/)
  assert.match(validasiSlotSusulanTambahan([{ ...dasar, selesai: dasar.mulai }]), /setelah jam mulainya/)
  assert.match(validasiSlotSusulanTambahan([dasar, { ...dasar, jam: 2, mulai: '2026-12-14T01:00:00.000Z', selesai: '2026-12-14T03:00:00.000Z' }]), /tidak boleh beririsan/)
  assert.equal(validasiSlotSusulanTambahan([dasar, { ...dasar, jam: 2, mulai: '2026-12-14T02:15:00.000Z', selesai: '2026-12-14T03:45:00.000Z' }]), null)
})

cek('susulan tambahan: klaim hanya slot berlangsung, mapel belum tuntas, satu ujian per slot', () => {
  const t = Date.parse('2026-12-14T01:00:00.000Z')
  assert.equal(keadaanSlotTambahan('2026-12-14T00:30:00.000Z', '2026-12-14T02:00:00.000Z', t), 'berlangsung')
  assert.equal(keadaanSlotTambahan('2026-12-14T02:15:00.000Z', '2026-12-14T03:45:00.000Z', t), 'belum')
  assert.equal(bisaKlaimSlotTambahan({ keadaan: 'berlangsung', eligible: true, sudahKlaimIni: false, sudahKlaimLain: false }), true)
  // Sudah tuntas di mapel panitia jam itu: tidak bisa masuk.
  assert.equal(bisaKlaimSlotTambahan({ keadaan: 'berlangsung', eligible: false, sudahKlaimIni: false, sudahKlaimLain: false }), false)
  // Sudah ambil ujian lain di slot yang sama: tertutup.
  assert.equal(bisaKlaimSlotTambahan({ keadaan: 'berlangsung', eligible: true, sudahKlaimIni: false, sudahKlaimLain: true }), false)
  // Terkumpul paksa ke-3 eligible (kategoriSusulan) dan bisa klaim saat slot jalan.
  const paksa = kategoriSusulan({ status: 'selesai', progress: 30, total: 55, pelanggaranTerbesar: 3 })
  assert.equal(paksa.eligible, true)
  assert.equal(bisaKlaimSlotTambahan({ keadaan: 'berlangsung', eligible: paksa.eligible, sudahKlaimIni: false, sudahKlaimLain: false }), true)
  assert.equal(bisaKlaimSlotTambahan({ keadaan: 'belum', eligible: true, sudahKlaimIni: false, sudahKlaimLain: false }), false)
})

console.log(`\n${lulus} tes lulus`)
