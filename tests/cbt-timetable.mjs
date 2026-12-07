import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createSSRApp, h, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { parse, compileScript } from '@vue/compiler-sfc'

const root = fileURLToPath(new URL('../', import.meta.url))
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('~/')) specifier = pathToFileURL(path.join(root, 'app', specifier.slice(2))).href
    if ((specifier.startsWith('.') || specifier.startsWith('file:')) && !path.extname(specifier)) specifier += '.ts'
    const result = next(specifier, context)
    if (context.parentURL?.endsWith('?ssr') && result.url.endsWith('.vue')) result.url += '?ssr'
    return result
  },
  load(url, context, next) {
    const filename = fileURLToPath(url)
    if (filename.endsWith('.vue')) {
      const { descriptor } = parse(fs.readFileSync(filename, 'utf8'), { filename })
      const ssr = url.endsWith('?ssr')
      const compiled = compileScript(descriptor, { id: 'cbt-timetable-test', inlineTemplate: ssr, templateOptions: { ssr } })
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(compiled.content, { mode: 'strip' }) }
    }
    return next(url, context)
  }
})

const { buildTimetableDays, slotGapMinutes, classNaturalCompare } = await import('../app/utils/cbtTimeTable.ts')

const mkExam = (overrides = {}) => ({
  id: 'e-' + Math.random().toString(36).slice(2, 7),
  classId: 'c1',
  subjectId: 's1',
  questionBankId: 'b1',
  questionIds: Array.from({ length: 55 }, (_, i) => `q-${i + 1}`),
  startsAt: '2026-12-08T07:35:00+07:00',
  name: 'HARI KEDUA - ASA GANJIL - BAHASA INGGRIS - TA. 2026/2027',
  subject: 'Bahasa Inggris',
  classroom: 'X TKJ 2',
  grade: 'SMK',
  date: '8 Des 2026',
  time: '07.35 - 08.35',
  duration: 60,
  participants: 30,
  status: 'Terjadwal',
  average: 0,
  kkm: 75,
  token: 'ABC123',
  collected: 0,
  doing: 0,
  violations: 0,
  supervisor: '',
  roomSupervisors: [],
  ...overrides
})

// 1. Array kosong -> []
assert.deepEqual(buildTimetableDays([]), [], 'Daftar ujian kosong menghasilkan []')

// 2. Pengurutan nama kelas natural (X TKJ 1 < X TKJ 2 < X TKJ 10)
const sortedClasses = ['X TKJ 10', 'X TKJ 2', 'X TKJ 1', 'XI AKL 1'].sort(classNaturalCompare)
assert.deepEqual(sortedClasses, ['X TKJ 1', 'X TKJ 2', 'X TKJ 10', 'XI AKL 1'])

// 3. Banyak kelas di slot jam dan mapel yang sama bergabung ke 1 slot & 1 grup mapel
const twelveClasses = ['X TSM 2', 'X TKJ 3', 'X TKJ 2', 'X TKJ 10', 'X TKJ 1'].map((classroom, idx) =>
  mkExam({ id: `ing-${idx}`, classId: `c-${idx}`, classroom, participants: 20 + idx })
)
const daysSameSlot = buildTimetableDays(twelveClasses)
assert.equal(daysSameSlot.length, 1)
assert.equal(daysSameSlot[0].uniqueSubjects, 1)
assert.equal(daysSameSlot[0].totalSesi, 5)
assert.equal(daysSameSlot[0].slots.length, 1, 'Jam yang sama digabung jadi 1 slot waktu')
assert.equal(daysSameSlot[0].slots[0].mapels.length, 1)
assert.equal(daysSameSlot[0].slots[0].mapels[0].subject, 'Bahasa Inggris')
assert.equal(daysSameSlot[0].slots[0].mapels[0].sameExamName, 'HARI KEDUA - ASA GANJIL - BAHASA INGGRIS - TA. 2026/2027')
assert.equal(daysSameSlot[0].slots[0].mapels[0].sameSoalLabel, '55 soal terpasang')
assert.deepEqual(
  daysSameSlot[0].slots[0].mapels[0].exams.map(e => e.classroom),
  ['X TKJ 1', 'X TKJ 2', 'X TKJ 3', 'X TKJ 10', 'X TSM 2'],
  'Kelas di dalam grup mapel terurut natural'
)

// 4. Dua mapel berbeda di slot jam sama + slot kedua dengan jeda 25 menit + slot paralel/overlap
const mixedExams = [
  mkExam({ id: 'a1', subject: 'Matematika', subjectId: 's2', classroom: 'XI RPL 1', name: 'ASA GANJIL MTK', startsAt: '2026-12-08T07:35:00+07:00', duration: 60 }),
  mkExam({ id: 'a2', subject: 'Bahasa Inggris', subjectId: 's1', classroom: 'X TKJ 2', startsAt: '2026-12-08T07:35:00+07:00', duration: 60 }),
  mkExam({ id: 'a3', subject: 'Bahasa Inggris', subjectId: 's1', classroom: 'X TKJ 1', startsAt: '2026-12-08T07:35:00+07:00', duration: 60, questionIds: null, name: 'Paket Khusus' }),
  mkExam({ id: 'b1', subject: 'Informatika', subjectId: 's3', classroom: 'X TKJ 1', name: 'ASA GANJIL INF', startsAt: '2026-12-08T09:00:00+07:00', duration: 60 }),
  mkExam({ id: 'c1', subject: 'Produktif TKJ', subjectId: 's4', classroom: 'XI TKJ 1', name: 'ASA PARALEL', startsAt: '2026-12-08T09:30:00+07:00', duration: 60 })
]
const mixedDays = buildTimetableDays(mixedExams)
assert.equal(mixedDays.length, 1)
assert.equal(mixedDays[0].uniqueSubjects, 4)
assert.equal(mixedDays[0].totalSesi, 5)
assert.equal(mixedDays[0].slots.length, 3, 'Ada 3 slot waktu unik: 07.35-08.35, 09.00-10.00, 09.30-10.30')
assert.deepEqual(mixedDays[0].slots[0].mapels.map(m => m.subject), ['Bahasa Inggris', 'Matematika'])
assert.equal(mixedDays[0].slots[0].mapels[0].sameExamName, null, 'Nama ujian berbeda antar rombel -> null agar kartu tampilkan masing-masing')
assert.equal(mixedDays[0].slots[0].mapels[0].sameSoalLabel, null, 'Jumlah soal berbeda antar rombel -> null')
assert.equal(slotGapMinutes(mixedDays[0].slots[0], mixedDays[0].slots[1]), 25, '08.35 -> 09.00 = jeda 25 menit')
assert.equal(slotGapMinutes(mixedDays[0].slots[1], mixedDays[0].slots[2]), null, '09.00-10.00 dan 09.30-10.30 tumpang tindih -> null')

// 5. Slot berurutan tanpa jeda (08.35 -> 08.35) -> 0
const backToBack = buildTimetableDays([
  mkExam({ id: 's1', startsAt: '2026-12-09T07:35:00+07:00', duration: 60 }),
  mkExam({ id: 's2', subject: 'Matematika', subjectId: 's2', startsAt: '2026-12-09T08:35:00+07:00', duration: 60 })
])
assert.equal(slotGapMinutes(backToBack[0].slots[0], backToBack[0].slots[1]), 0)

// 6. Uji SSR komponen CbtV2ExamTimetable.vue
const { default: ExamTimetable } = await import('../app/components/adminV2/cbt/CbtV2ExamTimetable.vue?ssr')

// 6a. Keadaan kosong
const emptyHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: [],
    lms: false,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
}))
assert.ok(emptyHtml.includes('Tidak ada jadwal yang cocok'), 'Empty state tampil saat tidak ada jadwal')
assert.doesNotMatch(emptyHtml, />\s*Selesai\s*</)

// 6b. Multi-rombel di slot jam sama (07.35-08.35) + slot kedua (09.00-10.00)
const ssrExams = [
  mkExam({ id: 't1', classroom: 'X TKJ 2', participants: 30 }),
  mkExam({ id: 't2', classroom: 'X TKJ 3', participants: 29 }),
  mkExam({ id: 't3', classroom: 'X TSM 2', participants: 22 }),
  mkExam({
    id: 't4',
    subject: 'Matematika',
    subjectId: 's2',
    classroom: 'X TKJ 2',
    name: 'HARI KEDUA - ASA GANJIL - MATEMATIKA',
    startsAt: '2026-12-08T09:00:00+07:00',
    duration: 60
  })
]
const multiHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: ssrExams,
    lms: false,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
}))
assert.doesNotMatch(multiHtml, /Jeda 0 menit/, 'Tidak ada Jeda 0 menit palsu antar kelas di jam yang sama')
assert.ok(multiHtml.includes('Jeda 25 menit'), 'Jeda 25 menit tampil di antara 07.35-08.35 dan 09.00-10.00')
assert.ok(multiHtml.includes('3 rombel'), 'Badge jumlah rombel per mapel tampil')
assert.ok(multiHtml.includes('X TKJ 2') && multiHtml.includes('X TKJ 3') && multiHtml.includes('X TSM 2'), 'Semua kelas tampil jelas')
assert.ok(multiHtml.includes('2 mapel'), 'Ringkasan hari menghitung mapel unik secara jujur')
assert.ok(multiHtml.includes('4 rombel') || multiHtml.includes('4 sesi'), 'Ringkasan total sesi/rombel tampil')

// 6c. Mode rombel tunggal (rombelMode: true) tidak merender badge "1 rombel"
const singleRombelHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: [ssrExams[0], ssrExams[3]],
    lms: false,
    rombelMode: true,
    bolehKelola: false,
    bolehHapus: false,
    bolehUjianIni: () => false
  })
}))
assert.ok(singleRombelHtml.includes('Bahasa Inggris') && singleRombelHtml.includes('Matematika'))
assert.ok(!singleRombelHtml.includes('1 rombel'), 'Mode 1 rombel tidak membungkus ulang dengan badge 1 rombel')

// 6d. Mode LMS (lms: true) menampilkan pengawas + Nilai Tugas ke-N saat ada perbedaan
const lmsHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: [
      mkExam({ id: 'l1', classroom: 'X TKJ 1', name: 'UH 1', supervisor: 'Bpk. Budi Santoso', tugasKe: 1 }),
      mkExam({ id: 'l2', classroom: 'X TKJ 2', name: 'UH 2', supervisor: '', questionIds: null, tugasKe: 2 })
    ],
    lms: true,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
}))
assert.ok(lmsHtml.includes('Bpk. Budi Santoso') && lmsHtml.includes('Belum ditentukan'))
assert.ok(lmsHtml.includes('Nilai Tugas ke-1') && lmsHtml.includes('Seluruh bank soal'))

// 7. Uji integrasi SSR CbtV2Exams.vue (tab Jadwal Ujian & filter kategori + penjaga regresi Token Peserta/empty state)
const states = new Map()
globalThis.useRoute = () => ({ query: { ujianTab: 'jadwal' }, path: '/adminV2/cbt' })
globalThis.useRouter = () => ({ push() {}, replace() {} })
globalThis.useState = (key, initial) => {
  if (!states.has(key)) states.set(key, ref(initial()))
  return states.get(key)
}
globalThis.useSupabaseUser = () => ref(null)
globalThis.useSupabaseClient = () => ({
  from() {
    const res = { data: [], error: null }
    const chain = { select: () => chain, eq: () => chain, order: () => chain, range: () => chain, update: () => chain, in: () => chain, is: () => chain, single: () => chain, maybeSingle: () => chain, then: r => Promise.resolve(res).then(r) }
    return chain
  },
  async rpc() { return { data: null, error: null } }
})
globalThis.useRbac = () => ({
  adalahSuperadmin: ref(true),
  state: ref({ subjekSaya: null, namaSaya: 'Admin' }),
  namaAkun: ref('Admin'),
  bolehAksi: () => true,
  cakupanSaya: () => 'semua',
  tertautGuru: ref(false),
  peranSaya: ref(null),
  penugasanSaya: ref(null)
})

const { default: CbtV2Exams } = await import('../app/components/adminV2/cbt/CbtV2Exams.vue?ssr')
const examsEmptyHtml = await renderToString(createSSRApp({
  render: () => h(CbtV2Exams, { grade: 'SMK', source: 'cbt', exams: [] })
}))
assert.doesNotMatch(examsEmptyHtml, />\s*Selesai\s*</, 'Daftar kosong tidak menampilkan status Selesai palsu')
assert.ok(examsEmptyHtml.includes('Jadwal Ujian (Time Table)'))

const examsPopulatedHtml = await renderToString(createSSRApp({
  render: () => h(CbtV2Exams, { grade: 'SMK', source: 'cbt', exams: ssrExams })
}))
assert.doesNotMatch(examsPopulatedHtml, /Jeda 0 menit/)
assert.ok(examsPopulatedHtml.includes('3 rombel') && examsPopulatedHtml.includes('X TKJ 2'))

const examsSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2Exams.vue'), 'utf8')
assert.ok(examsSource.includes('Token Peserta') && examsSource.includes("tab: 'cards'") && !examsSource.includes('CbtV2ExamTokens'))

console.log('ok cbt timetable unit tests')
