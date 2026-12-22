import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createSSRApp, createRenderer, h, ref, nextTick, reactive } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { parse, compileScript } from '@vue/compiler-sfc'

const root = fileURLToPath(new URL('../', import.meta.url))
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('~/')) specifier = pathToFileURL(path.join(root, 'app', specifier.slice(2))).href
    if ((specifier.startsWith('.') || specifier.startsWith('file:')) && !path.extname(specifier)) specifier += '.ts'
    const result = next(specifier, context)
    if (context.parentURL?.endsWith('?ssr') && result.url.endsWith('.vue')) result.url += '?ssr'
    if (context.parentURL?.endsWith('?client') && result.url.endsWith('.vue')) result.url += '?client'
    return result
  },
  load(url, context, next) {
    const filename = fileURLToPath(url)
    if (filename.endsWith('.vue')) {
      const { descriptor } = parse(fs.readFileSync(filename, 'utf8'), { filename })
      const ssr = url.endsWith('?ssr')
      const inline = ssr || url.endsWith('?client')
      const compiled = compileScript(descriptor, { id: 'cbt-timetable-test', inlineTemplate: inline, templateOptions: { ssr } })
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
assert.ok(multiHtml.includes('aria-expanded="false"'), 'Daftar kelas ter-collapse secara bawaan agar ringkas')
assert.ok(multiHtml.includes('Buka semua'), 'Tombol Buka semua tampil saat daftar kelas ter-collapse')
assert.ok(!multiHtml.includes('X TKJ 2'), 'Kartu kelas tidak memenuhi layar sebelum mapel dibuka')
assert.ok(multiHtml.includes('2 mapel'), 'Ringkasan hari menghitung mapel unik secara jujur')
assert.ok(multiHtml.includes('4 rombel') || multiHtml.includes('4 sesi'), 'Ringkasan total sesi/rombel tampil')

// 6c. Mode rombel tunggal (rombelMode: true) tetap menampilkan kartu sesi langsung tanpa collapse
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
assert.ok(!singleRombelHtml.includes('Buka semua'), 'Mode 1 rombel tidak menampilkan tombol Buka semua')

// 6d. Interaksi buka/tutup satu mapel & Buka semua / Tutup semua (DOM renderer) + mode LMS
const { default: ExamTimetableClient } = await import('../app/components/adminV2/cbt/CbtV2ExamTimetable.vue?client')
const domRenderer = createRenderer({
  createElement: tag => ({ tag, attrs: {}, children: [], text: '', parent: null }),
  createText: text => ({ text, parent: null }),
  createComment: text => ({ comment: text, parent: null }),
  setText: (node, text) => { node.text = text },
  setElementText: (node, text) => { node.text = text },
  insert: (child, parent, anchor) => {
    child.parent = parent
    const idx = anchor ? parent.children.indexOf(anchor) : -1
    if (idx >= 0) parent.children.splice(idx, 0, child)
    else parent.children.push(child)
  },
  insertStaticContent: (content, parent, anchor) => {
    const node = { tag: 'static', attrs: {}, children: [], text: content, parent }
    const idx = anchor ? parent.children.indexOf(anchor) : -1
    if (idx >= 0) parent.children.splice(idx, 0, node)
    else parent.children.push(node)
    return [node, node]
  },
  remove: child => {
    if (child?.parent) {
      const idx = child.parent.children.indexOf(child)
      if (idx >= 0) child.parent.children.splice(idx, 1)
    }
  },
  parentNode: node => node?.parent ?? null,
  nextSibling: node => {
    if (!node?.parent) return null
    const siblings = node.parent.children
    const idx = siblings.indexOf(node)
    return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null
  },
  patchProp: (el, key, _prev, next) => {
    if (key.startsWith('on')) el[key] = next
    else el.attrs[key] = next
  }
})
const collectText = (node) => {
  if (!node) return ''
  if (typeof node.text === 'string' && !node.tag) return node.text
  return (node.text ?? '') + (node.children ?? []).map(collectText).join(' ')
}
const findButtons = (node, list = []) => {
  if (!node) return list
  if (node.tag === 'button') list.push(node)
  for (const c of node.children ?? []) findButtons(c, list)
  return list
}

const interactiveRoot = { tag: 'div', attrs: {}, children: [] }
const interactiveApp = domRenderer.createApp({
  render: () => h(ExamTimetableClient, {
    exams: ssrExams,
    lms: false,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
})
interactiveApp.mount(interactiveRoot)
assert.ok(!collectText(interactiveRoot).includes('X TKJ 2'), 'Awal mount semua grup kelas ter-collapse')

const buttonsInitial = findButtons(interactiveRoot)
const inggrisBtn = buttonsInitial.find(b => collectText(b).includes('Bahasa Inggris'))
assert.ok(inggrisBtn, 'Header Bahasa Inggris menjadi tombol collapse')
assert.equal(inggrisBtn.attrs['aria-expanded'], false)
inggrisBtn.onClick()
await nextTick()
const textAfterOne = collectText(interactiveRoot)
assert.ok(textAfterOne.includes('X TKJ 2') && textAfterOne.includes('X TKJ 3') && textAfterOne.includes('X TSM 2'), 'Klik header mapel menampilkan seluruh rombel mapel itu')
assert.ok(!textAfterOne.includes('Matematika') || !findButtons(interactiveRoot).find(b => collectText(b).includes('Matematika')).attrs['aria-expanded'], 'Mapel lain tetap tertutup')

const bukaSemuaBtn = findButtons(interactiveRoot).find(b => collectText(b).includes('Buka semua'))
assert.ok(bukaSemuaBtn, 'Tombol Buka semua tersedia')
bukaSemuaBtn.onClick()
await nextTick()
assert.ok(findButtons(interactiveRoot).some(b => collectText(b).includes('Tutup semua')), 'Setelah Buka semua, label berubah jadi Tutup semua')
assert.ok(findButtons(interactiveRoot).find(b => collectText(b).includes('Matematika')).attrs['aria-expanded'] === true, 'Semua mapel terbuka')

const tutupSemuaBtn = findButtons(interactiveRoot).find(b => collectText(b).includes('Tutup semua'))
tutupSemuaBtn.onClick()
await nextTick()
assert.ok(!collectText(interactiveRoot).includes('X TKJ 2'), 'Tutup semua menutup kembali seluruh grup kelas')
interactiveApp.unmount()

// 6e. Mode LMS (lms: true) setelah dibuka menampilkan pengawas + Nilai Tugas ke-N
const lmsRoot = { tag: 'div', attrs: {}, children: [] }
const lmsApp = domRenderer.createApp({
  render: () => h(ExamTimetableClient, {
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
})
lmsApp.mount(lmsRoot)
findButtons(lmsRoot).find(b => collectText(b).includes('Bahasa Inggris')).onClick()
await nextTick()
const lmsText = collectText(lmsRoot)
assert.ok(lmsText.includes('Bpk. Budi Santoso') && lmsText.includes('Belum ditentukan'))
assert.ok(lmsText.includes('Nilai Tugas ke-1') && lmsText.includes('Seluruh bank soal'))
lmsApp.unmount()

// 7. Uji integrasi SSR CbtV2Exams.vue (tab Jadwal Ujian & filter kategori + penjaga regresi Token Peserta/empty state)
const states = new Map()
globalThis.useRoute = () => ({ query: { ujianTab: 'jadwal' }, path: '/adminV2/cbt' })
globalThis.useRouter = () => ({ push() {}, replace() {} })
globalThis.useState = (key, initial) => {
  if (!states.has(key)) states.set(key, ref(initial()))
  return states.get(key)
}
// useQueryRef auto-import Nuxt: stub meniru app/composables/useQueryRef.ts
// (nilai sah dari query, selain itu bawaan) agar SSR CbtV2Exams bisa jalan.
globalThis.useQueryRef = (key, awal, sah) => {
  const route = globalThis.useRoute()
  const v = route.query[key]
  return ref(typeof v === 'string' && sah.includes(v) ? v : awal)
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
assert.ok(examsEmptyHtml.includes('Arsip Ujian'), 'tab Arsip Ujian tampil di Daftar Ujian CBT')

const examsPopulatedHtml = await renderToString(createSSRApp({
  render: () => h(CbtV2Exams, { grade: 'SMK', source: 'cbt', exams: ssrExams })
}))
assert.doesNotMatch(examsPopulatedHtml, /Jeda 0 menit/)
assert.ok(examsPopulatedHtml.includes('3 rombel') && examsPopulatedHtml.includes('Bahasa Inggris'))

const examsSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2Exams.vue'), 'utf8')
assert.ok(examsSource.includes('Token Peserta') && examsSource.includes("tab: 'cards'") && !examsSource.includes('CbtV2ExamTokens'))

// 8. TDD fixes untuk temuan code review:
// 8a. Important #4: startsAt kosong/invalid tidak crash RangeError, dan slot tak terjadwal tidak memicu "Berlangsung paralel"
const invalidDates = buildTimetableDays([
  mkExam({ id: 'inv-1', startsAt: '', classroom: 'X TKJ 1' }),
  mkExam({ id: 'inv-2', startsAt: 'tidak-valid', classroom: 'X TKJ 2' }),
  mkExam({ id: 'ok-1', startsAt: '2026-12-08T07:35:00+07:00', classroom: 'X TKJ 3' })
])
assert.equal(invalidDates.length, 2, 'Ujian bertanggal valid dan belum terjadwal terpisah rapi tanpa RangeError')
assert.equal(invalidDates[0].slots[0].mulai, '07.35')
assert.equal(invalidDates[1].key, 'belum-terjadwal')

const unscheduledAndScheduledHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: [
      mkExam({ id: 'u1', startsAt: undefined }),
      mkExam({ id: 's1', startsAt: '2026-12-08T07:35:00+07:00' })
    ],
    lms: false,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
}))
assert.doesNotMatch(unscheduledAndScheduledHtml, /Berlangsung paralel/, 'Ujian tanpa jam tidak dianggap paralel')

// 8b. Important #4: Mixed timezone (Z vs +07:00) urut kronologis + slot 3+ tumpang tindih dengan slot 0
const mixedTz = buildTimetableDays([
  mkExam({ id: 'tz-2', startsAt: '2026-12-08T02:00:00Z', duration: 60, subject: 'Matematika', subjectId: 's2' }), // 09.00 WIB
  mkExam({ id: 'tz-1', startsAt: '2026-12-08T07:35:00+07:00', duration: 60, subject: 'Bahasa Inggris', subjectId: 's1' }) // 07.35 WIB
])
assert.equal(mixedTz[0].slots[0].mulai, '07.35', '07.35 WIB lebih dulu dari 02:00Z (09.00 WIB)')

const threeSlotOverlapHtml = await renderToString(createSSRApp({
  render: () => h(ExamTimetable, {
    exams: [
      mkExam({ id: 'ov-0', startsAt: '2026-12-08T07:30:00+07:00', duration: 120, subject: 'Mapel A', subjectId: 'sa', classroom: 'X A' }), // 07.30-09.30
      mkExam({ id: 'ov-1', startsAt: '2026-12-08T08:00:00+07:00', duration: 60, subject: 'Mapel B', subjectId: 'sb', classroom: 'X B' }),  // 08.00-09.00
      mkExam({ id: 'ov-2', startsAt: '2026-12-08T09:15:00+07:00', duration: 60, subject: 'Mapel C', subjectId: 'sc', classroom: 'X C' })   // 09.15-10.15 (masih paralel dg ov-0!)
    ],
    lms: false,
    rombelMode: false,
    bolehKelola: true,
    bolehHapus: true,
    bolehUjianIni: () => true
  })
}))
assert.doesNotMatch(threeSlotOverlapHtml, /Jeda 15 menit/, 'Slot 09.15 masih paralel dengan 07.30-09.30, bukan jeda 15 menit')

// 8c. Important #2 + Active Day Chip fill: tidak ada hover tak terpetakan & chip aktif tidak ditimpa bg-white
const timetableSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2ExamTimetable.vue'), 'utf8')
assert.ok(!timetableSource.includes('hover:bg-[#F5F9FF]'), 'Gunakan hover bg yang terpetakan di admin-dark.css')
assert.ok(!timetableSource.includes('hover:border-[#C9DCFB]'), 'Gunakan hover border yang terpetakan di admin-dark.css')
assert.ok(!timetableSource.includes('hover:text-rose-800'), 'Gunakan hover text/bg rose yang terpetakan di admin-dark.css')
assert.match(multiHtml, /class="border-\[#1B5FD9\] bg-\[#F5F9FF\][^"]*" aria-pressed="true"/, 'Chip hari aktif harus memakai bg-[#F5F9FF] tanpa bg-white')

// 8d. Important #3: selectedMajor di-reset ke 'Semua' bila kategori hilang saat pindah jenjang/filter
const { default: CbtV2ExamsSetup } = await import('../app/components/adminV2/cbt/CbtV2Exams.vue')
states.get('cbt-master-classes').value = [
  { id: 'c-smk-1', name: 'X TKJ 1', grade: 'SMK', studentCount: 30 },
  { id: 'c-smk-2', name: 'X TKJ 2', grade: 'SMK', studentCount: 30 },
  { id: 'c-smk-3', name: 'X TSM 1', grade: 'SMK', studentCount: 30 },
  { id: 'c-smp-1', name: 'VII A', grade: 'SMP', studentCount: 30 }
]
const examProps = reactive({
  grade: 'SMK',
  source: 'cbt',
  exams: [
    mkExam({ id: 'm1', classId: 'c-smk-1', classroom: 'X TKJ 1', grade: 'SMK' }),
    mkExam({ id: 'm2', classId: 'c-smk-2', classroom: 'X TKJ 2', grade: 'SMK' }),
    mkExam({ id: 'm3', classId: 'c-smk-3', classroom: 'X TSM 1', grade: 'SMK' }),
    mkExam({ id: 'm4', classId: 'c-smp-1', classroom: 'VII A', grade: 'SMP' })
  ]
})
const setupVm = CbtV2ExamsSetup.setup(examProps, { expose() {}, emit() {} })
setupVm.selectedMajor.value = 'TKJ'
assert.equal(setupVm.timetableExams.value.length, 2)
examProps.grade = 'SMP'
await nextTick()
assert.equal(setupVm.selectedMajor.value, 'Semua', 'selectedMajor otomatis reset saat kategori tidak lagi tersedia di jenjang baru')
assert.equal(setupVm.timetableExams.value.length, 1, 'Ujian SMP tetap tampil setelah reset selectedMajor')

console.log('ok cbt timetable unit tests')
