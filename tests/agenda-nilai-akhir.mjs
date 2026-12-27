// Tes aturan Nilai Akhir Kosong Bila Data Belum Lengkap (keputusan manajemen
// 27 Des 2026) — jalankan: node tests/agenda-nilai-akhir.mjs
import assert from 'node:assert/strict'
import { calculateAgendaScore } from '../app/composables/useAgendaMengajar.ts'

// Kasus Rasya persis: Pertemuan 100, Tugas 66,7, PTS 90, PAS kosong, fase akhir.
const rasya = calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [75, 60, 65], pts: 90, pas: null, mode: 'akhir' })
assert.equal(rasya.taskNormalized, 66.7)
assert.equal(rasya.finalScore, null, 'PAS kosong -> Nilai Akhir strip, bukan 87,2')
assert.equal(rasya.missing, 'PAS')

// Kewirausahaan Rasya: PTS + PAS kosong, semua disebut.
const kwu = calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [72, 88, 84], pts: null, pas: null, mode: 'akhir' })
assert.equal(kwu.finalScore, null)
assert.equal(kwu.missing, 'PTS, PAS')

// Tugas kosong / PTS kosong / semua kosong.
assert.equal(calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [], pts: 80, pas: 80, mode: 'akhir' }).missing, 'Tugas')
assert.equal(calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [80], pts: null, pas: 80, mode: 'akhir' }).finalScore, null)
assert.equal(calculateAgendaScore({ present: 0, meetingCount: 0, tasks: [], pts: null, pas: null, mode: 'akhir' }).missing, 'Tugas, PTS, PAS')

// Fase sementara: patokan Tugas + PTS, PAS belum wajib.
const sementara = calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [75, 60, 65], pts: 90, pas: null, mode: 'sementara' })
assert.equal(sementara.missing, '')
assert.equal(sementara.finalScore, 88.3) // 30 + 66,7x0,2 + 90x0,5
assert.equal(calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [80], pts: null, pas: null, mode: 'sementara' }).missing, 'PTS')

// Lengkap fase akhir: rumus bobot semula.
const lengkap = calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [75, 60, 65], pts: 90, pas: 80, mode: 'akhir' })
assert.equal(lengkap.missing, '')
assert.equal(lengkap.finalScore, 84.3) // 30 + 13,3 + 9 + 32

// Pertemuan/Kehadiran kosong TIDAK mengosongkan bila nilai lengkap.
const tanpaPertemuan = calculateAgendaScore({ present: 0, meetingCount: 0, tasks: [80], pts: 80, pas: 80, mode: 'akhir' })
assert.equal(tanpaPertemuan.missing, '')
assert.equal(tanpaPertemuan.finalScore, 80)

// Satu tugas saja cukup (bukan wajib 5).
assert.equal(calculateAgendaScore({ present: 20, meetingCount: 20, tasks: [70], pts: 70, pas: 70, mode: 'akhir' }).finalScore, 79)

console.log('agenda-nilai-akhir: kosong strip, fase sementara, lengkap, pertemuan tidak mengosongkan lulus')
