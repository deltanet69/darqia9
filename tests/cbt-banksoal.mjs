import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse, compileScript, compileStyle } from '@vue/compiler-sfc'
import { createSSRApp, createRenderer, h, reactive, ref, nextTick, computed } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { routerKey } from 'vue-router'

const root = fileURLToPath(new URL('../', import.meta.url))
registerHooks({
  resolve(specifier, context, next) {
    // Alias Nuxt "#supabase/server" tidak ada di Node biasa: diganti pengganti tes (perilaku lewat globalThis.__authUji).
    if (specifier === '#supabase/server') return { url: pathToFileURL(path.join(root, 'tests/stub-supabase-server.mjs')).href, shortCircuit: true }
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
      const compiled = compileScript(descriptor, { id: 'cbt-test', inlineTemplate: ssr, templateOptions: { ssr } })
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(compiled.content, { mode: 'strip' }) }
    }
    return next(url, context)
  }
})

const { renderKaTeXHtml, validateLatexExpressions, LATEX_MORE_GROUPS } = await import('../app/utils/cbtFormula.ts')
const { parseOcrExtraction, ocrTextsAgree, ocrTextsAgreeLoose } = await import('../server/utils/cbtOcr.ts')
assert.equal(ocrTextsAgree('بِسْمِ', 'بِسمِ'), false)
assert.equal(ocrTextsAgree('قَالُوا', 'قَالُوا ۖ'), false)
assert.equal(ocrTextsAgree('$$v^{2}$$', '$$v^2$$'), true)
assert.equal(ocrTextsAgree('$$\\sqrt{(b^2-4ac)}$$', '$$\\sqrt{b^{2}-4ac}$$'), true)
assert.equal(ocrTextsAgree('$$\\sqrt{b^2-4ac}$$', '$$\\sqrt{b^2-5ac}$$'), false)
assert.equal(ocrTextsAgreeLoose('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ', 'بسم الله الرحمن'), true)
assert.equal(ocrTextsAgreeLoose('خَلِيفَةً', 'خليفه'), true)
assert.equal(ocrTextsAgree('بسم الله الرحمن', 'بسم الله الرحيم'), false)
assert.equal(ocrTextsAgreeLoose('العدد ٥', 'العدد 5'), true)
assert.equal(ocrTextsAgreeLoose('$$\\dfrac{1}{2}$$', '$$\\frac{1}{2}$$'), true)
assert.equal(ocrTextsAgreeLoose('Ayat 2–3', 'Ayat 2-3'), true, 'jenis strip tidak membedakan isi')
assert.equal(ocrTextsAgree('Ayat 2–3', 'Ayat 2-3'), true)
assert.equal(ocrTextsAgree('Ayat 2-3', 'Ayat 2-4'), false)
const { rapikanRumusTerpisah } = await import('../server/utils/cbtOcr.ts')
assert.equal(rapikanRumusTerpisah('x =\n$$\\frac{a}{b}$$'), '$$x = \\frac{a}{b}$$', 'sisi kiri menggantung digabung ke blok rumus')
assert.equal(rapikanRumusTerpisah('E_k =\n  $$\\frac{1}{2}mv^2$$'), '$$E_k = \\frac{1}{2}mv^2$$')
assert.equal(rapikanRumusTerpisah('cahaya\n\n$$6\\text{CO}_2$$'), 'cahaya\n\n$$6\\text{CO}_2$$', 'tanpa tanda = tidak diubah')
assert.equal(rapikanRumusTerpisah('Hasil dari perhitungan berikut adalah sama dengan =\n$$x$$'), 'Hasil dari perhitungan berikut adalah sama dengan =\n$$x$$', 'kalimat panjang bukan sisi kiri rumus')
assert.equal(rapikanRumusTerpisah('x = 1/2'), 'x = 1/2', 'rumus polos tetap ditangkap gerbang rumus')
const { readWordBankTemplate } = await import('../app/utils/cbtWordBank.ts')
globalThis.window = { DecompressionStream, scrollTo() {} }
for (const grade of ['SMP', 'SMK']) {
  const name = `Template_Import_Bank_Soal_${grade}.docx`
  const imported = await readWordBankTemplate(new File([fs.readFileSync(path.join(root, 'public/templates', name))], name), grade,
    [grade === 'SMK' ? 'XI AKL' : 'VIII A'], ['Matematika'])
  assert.deepEqual(imported.issues, [])
  assert.deepEqual(imported.package.questions.map(q => q.type), ['PG', 'PG', 'PG', 'PG', 'Esai', 'Esai', 'Interaktif'])
  assert.equal(imported.package.name, 'Latihan Bab 1')
  const ceritaTemplate = imported.package.questions.filter(q => q.storyGroup)
  assert.equal(ceritaTemplate.length, 2, 'template memuat contoh soal cerita 2 pertanyaan')
  assert.equal(ceritaTemplate[0].storyGroup, ceritaTemplate[1].storyGroup)
  assert.ok(ceritaTemplate.every(q => q.storyText?.startsWith('Rina menabung')))
  assert.equal(imported.package.questions[4].jawabanPasti, undefined, 'esai uraian memakai rubrik')
  assert.equal(imported.package.questions[4].minKata, 30, 'minimal kata per soal dari baris Minimal Kata')
  assert.equal(imported.package.questions[5].jawabanPasti, 'goes', 'contoh esai titik-titik Bahasa Inggris')
  assert.equal(imported.package.questions[1].isMultiSelect, true)
  assert.deepEqual(imported.package.questions[1].key, ['A', 'C'])
  assert.equal(imported.package.questions[6].interactiveAnswerType, 'PG')
  assert.equal(imported.package.questions[6].options.length, grade === 'SMP' ? 4 : 5)
}
const formula = '$$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$'
const payload = { text: formula, isRtl: false, containsFormula: true, reviewNote: '' }
const json = JSON.stringify(payload)
for (const content of [json, '```json\n' + json + '\n```', JSON.stringify(json), JSON.stringify(json).slice(1, -1)]) {
  assert.deepEqual(parseOcrExtraction(content), payload)
}
assert.throws(() => parseOcrExtraction('{"text":""}'))
assert.equal(validateLatexExpressions(formula), null)
for (const group of LATEX_MORE_GROUPS) for (const symbol of group.symbols) assert.equal(validateLatexExpressions('$' + symbol.syntax + '$'), null, 'Rumus lengkap harus valid di KaTeX: ' + symbol.syntax)
assert.ok(validateLatexExpressions('$$\\frac{1}{2}'))
assert.ok(validateLatexExpressions('$$\\perintahSalah{x}$$'))
assert.ok(!renderKaTeXHtml('<img src=x onerror=alert(1)>').includes('<img'))
assert.match(renderKaTeXHtml(formula), /mfrac/)
assert.match(renderKaTeXHtml(formula), /dir="ltr"/)

globalThis.__authUji = 'staf'
globalThis.defineEventHandler = handler => handler
globalThis.getRequestIP = () => 'uji-lokal'
globalThis.useRuntimeConfig = () => ({ ocrUtamaKey: 'kunci-uji-tanpa-koneksi' })
globalThis.readBody = async event => event.body
globalThis.createError = value => Object.assign(new Error(value.statusMessage), value)
const { default: ocr } = await import('../server/api/cbt/ocr.post.ts')
const ocrRequest = { body: { imageDataUrl: 'data:image/png;base64,YQ==' } }
let providerCalls = 0
let providerOutputs = []
globalThis.$fetch = async () => {
  providerCalls++
  return { choices: [{ message: { content: JSON.stringify(providerOutputs.shift()) } }] }
}
providerOutputs = [{ ...payload, text: 'x = 1/2' }, payload, payload]
assert.equal((await ocr(ocrRequest)).text, formula)
assert.equal(providerCalls, 3, 'Rumus polos dicoba ulang dan diperiksa dengan pembacaan independen')
// Urutan jawaban: pembaca utama, pemeriksa (berjalan bersamaan), lalu ulangan pembaca utama.
providerOutputs = [{ ...payload, text: formula + '\nx = 1/2' }, payload, { ...payload, text: '$$\\salah{x}$$' }]
await assert.rejects(ocr(ocrRequest), error => error.statusCode === 422)
providerOutputs = [{ ...payload, text: formula + '\n$$rumus belum ditutup' }, payload, payload]
assert.equal((await ocr(ocrRequest)).text, formula)
providerOutputs = [payload, { ...payload, text: '$$x = 999$$' }, { ...payload, text: '$$x = 123$$' }]
await assert.rejects(ocr(ocrRequest), error => error.statusCode === 422 && error.message.includes('belum cocok'))
providerOutputs = [
  { text: 'بِسْمِ ٱللَّهِ', isRtl: true, containsFormula: false, reviewNote: '' },
  { text: 'بسم الله', isRtl: true, containsFormula: false, reviewNote: '' },
  { text: 'بِسْمِ ٱللَّهِ', isRtl: true, containsFormula: false, reviewNote: '' }
]
assert.equal((await ocr(ocrRequest)).text, 'بِسْمِ ٱللَّهِ')
providerOutputs = [{ ...payload, text: '[tidak terbaca]', containsFormula: false }, payload]
await assert.rejects(ocr(ocrRequest), error => error.statusCode === 422 && error.message.includes('tidak terbaca'))

// Penyedia OCR dapat diganti lewat konfigurasi: URL, kunci, dan model pembaca utama serta pemeriksa dipakai sesuai isinya.
{
  const fetchLama = globalThis.$fetch
  const getIpLama = globalThis.getRequestIP
  const configLama = globalThis.useRuntimeConfig
  const panggilan = []
  globalThis.getRequestIP = () => 'uji-penyedia'
  globalThis.$fetch = async (url, opsi) => {
    panggilan.push({ url, model: opsi.body.model, auth: opsi.headers.authorization, json: 'response_format' in opsi.body, detail: opsi.body.messages[0].content[1].image_url.detail })
    return { choices: [{ message: { content: JSON.stringify(payload) } }] }
  }
  globalThis.useRuntimeConfig = () => ({
    ocrUtamaUrl: 'https://api.z.ai/api/paas/v4/', ocrUtamaKey: 'kunci-glm', ocrUtamaModel: 'glm-4.6v',
    ocrKeduaUrl: 'https://api.deepseek.com', ocrKeduaKey: 'kunci-deepseek', ocrKeduaModel: 'deepseek-v4-flash-vision-exp', ocrKeduaJson: false
  })
  assert.equal((await ocr(ocrRequest)).text, formula)
  assert.deepEqual(panggilan, [
    { url: 'https://api.z.ai/api/paas/v4/chat/completions', model: 'glm-4.6v', auth: 'Bearer kunci-glm', json: true, detail: undefined },
    { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-v4-flash-vision-exp', auth: 'Bearer kunci-deepseek', json: false, detail: undefined }
  ])
  // Pembaca kedua mewarisi URL dan kunci pembaca utama bila tidak diisi sendiri (satu akun, dua model).
  panggilan.length = 0
  globalThis.useRuntimeConfig = () => ({ ocrUtamaUrl: 'https://api.z.ai/api/paas/v4', ocrUtamaKey: 'kunci-glm', ocrUtamaModel: 'glm-4.6v', ocrKeduaModel: 'glm-4.6v-flash' })
  await ocr(ocrRequest)
  assert.deepEqual(panggilan.map(p => [p.url, p.model, p.auth]), [
    ['https://api.z.ai/api/paas/v4/chat/completions', 'glm-4.6v', 'Bearer kunci-glm'],
    ['https://api.z.ai/api/paas/v4/chat/completions', 'glm-4.6v-flash', 'Bearer kunci-glm']
  ])
  globalThis.useRuntimeConfig = () => ({})
  await assert.rejects(ocr(ocrRequest), error => error.statusCode === 503 && error.message.includes('OCR_UTAMA_KEY'))
  // Stream (SSE): keep-alive dan reasoning_content diabaikan, potongan content yang terbelah di tengah baris dirakit utuh,
  // dan permintaan ke penyedia memakai stream agar tidak terkena batas 30 detik gateway.
  {
    const sse = (...bagian) => new ReadableStream({ start(c) { const e = new TextEncoder(); bagian.forEach(b => c.enqueue(e.encode(b))); c.close() } })
    const json = JSON.stringify(payload)
    const tengah = Math.floor(json.length / 2)
    const baris = teks => 'data: ' + JSON.stringify({ choices: [{ delta: { content: teks } }] }) + '\n\n'
    const terbelah = baris(json.slice(0, tengah))
    let opsiStream
    globalThis.useRuntimeConfig = () => ({ ocrUtamaKey: 'k' })
    globalThis.$fetch = async (url, opsi) => {
      opsiStream ||= opsi
      return sse(': keep-alive\n\n', 'data: {"choices":[{"delta":{"reasoning_content":"berpikir"}}]}\n\n', terbelah.slice(0, 23), terbelah.slice(23), baris(json.slice(tengah)), 'data: [DONE]\n\n')
    }
    assert.equal((await ocr(ocrRequest)).text, formula)
    assert.equal(opsiStream.responseType, 'stream')
    assert.equal(opsiStream.body.stream, true)
    globalThis.$fetch = async () => sse('data: {"error":{"message":"gateway"}}\n\n')
    await assert.rejects(ocr(ocrRequest), error => error.statusCode === 502 && error.message.includes('galat'))
    globalThis.$fetch = async () => sse(': keep-alive\n\n', 'data: [DONE]\n\n')
    await assert.rejects(ocr(ocrRequest), error => error.statusCode === 502)
  }
  // Wajib login staf: tanpa sesi 401, akun non-staf (mis. siswa) 403, dan penyedia OCR tidak pernah dipanggil.
  globalThis.useRuntimeConfig = () => ({ ocrUtamaKey: 'kunci-glm' })
  const sebelumLogin = panggilan.length
  globalThis.__authUji = 'anonim'
  await assert.rejects(ocr(ocrRequest), error => error.statusCode === 401)
  globalThis.__authUji = 'siswa'
  await assert.rejects(ocr(ocrRequest), error => error.statusCode === 403)
  globalThis.__authUji = 'staf'
  assert.equal(panggilan.length, sebelumLogin, 'penyedia OCR tidak dipanggil tanpa login staf')
  globalThis.$fetch = fetchLama
  globalThis.getRequestIP = getIpLama
  globalThis.useRuntimeConfig = configLama
}

// Data ini hanya berada dalam proses uji, tidak ditulis ke Supabase.
const ids = ['1', '2', '3'].map(n => `00000000-0000-4000-8000-${n.padStart(12, '0')}`)
const bankId = '00000000-0000-4000-8000-000000000010'
const classId = '00000000-0000-4000-8000-000000000011'
const subjectId = '00000000-0000-4000-8000-000000000012'
const rows = ids.map((id, index) => ({ id, bank_id: bankId, number: index + 1, type: index === 1 ? 'Isian' : 'PG', difficulty: 'Sedang', text: `Soal uji ${index + 1}`, answer_key: 'A' }))
const bank = { id: bankId, classId, subjectId, classroom: 'Kelas uji', subject: 'Mapel uji', grade: 'SMK', questions: rows.map(r => ({ id: r.id, number: r.number, type: r.type, text: r.text, difficulty: 'Sedang', key: 'A' })) }
const states = new Map()
const calls = []
const tablesRead = []
globalThis.useRoute = () => ({ query: {}, path: '/adminV2/cbt' })
globalThis.useRouter = () => ({ push() {}, replace() {} })
globalThis.useState = (key, initial) => {
  if (!states.has(key)) states.set(key, ref(initial()))
  return states.get(key)
}
globalThis.computed = computed
globalThis.useCookie = (key, opts) => globalThis.useState(`cookie:${key}`, () => opts?.default ? opts.default() : null)
globalThis.useSupabaseClient = () => ({
  from(table) {
    tablesRead.push(table)
    const result = { data: table.endsWith('questions') ? rows : table === 'teachers' ? [{ id: 'teacher', name: 'Guru uji', grade: 'SMK' }] : [], error: null }
    const chain = { select: () => chain, eq: () => chain, order: () => chain, range: () => chain, update: () => chain, in: () => chain, is: () => chain, single: () => chain, maybeSingle: () => chain, then: (resolve) => Promise.resolve(result).then(resolve) }
    return chain
  },
  async rpc(name, args) { calls.push({ name, args }); return { data: bankId, error: null } }
})

// Stub auto-import Nuxt untuk hak akses (dipakai useAdminCbtData): pengujian berjalan sebagai Superadmin.
globalThis.useSupabaseUser = () => ref(null)
globalThis.useRbac = () => ({ adalahSuperadmin: ref(true), state: ref({ subjekSaya: null, namaSaya: 'Guru uji' }), namaAkun: ref('Guru uji'),
  bolehAksi: () => true, cakupanSaya: () => 'semua', tertautGuru: ref(false), peranSaya: ref(null), penugasanSaya: ref(null) })
const { default: Exams } = await import('../app/components/adminV2/cbt/CbtV2Exams.vue')
const vm = Exams.setup(reactive({ grade: 'SMK', source: 'cbt', exams: [] }), { expose() {}, emit() {} })
states.get('cbt-master-classes').value = [{ id: classId, name: 'Kelas uji', grade: 'SMK' }]
states.get('cbt-master-subjects').value = [{ id: subjectId, name: 'Mapel uji', grade: 'SMK' }]
states.get('cbt-bank-packages').value = [bank]
vm.openCreateSchedule()
await new Promise(setImmediate)
assert.deepEqual([...vm.selectedQuestionIds.value], ids)
vm.toggleQuestion(ids[1])
assert.equal(vm.selectedQuestionIds.value.length, 2)
vm.moveQuestion(1, -1)
assert.deepEqual([...vm.selectedQuestionIds.value], [ids[2], ids[0]])
vm.newExam.value.name = 'Ujian uji'
await vm.saveSchedule()
const saveIdx = calls.findLastIndex(call => call.name === 'save_assessment_exam')
const tokenIdx = calls.findLastIndex(call => call.name === 'issue_exam_tokens')
const saveCall = calls[saveIdx]
assert.deepEqual([...saveCall.args.question_ids], [ids[2], ids[0]])
assert.equal(saveCall.args.source, 'cbt')
assert.ok(tokenIdx > saveIdx, 'Token peserta diterbitkan tepat setelah ujian disimpan')
assert.equal(calls[tokenIdx].args.source, 'cbt')
states.get('cbt-bank-packages').value = [bank]
vm.newExam.value.questionBankId = bankId
await vm.loadSelection(null)
assert.deepEqual([...vm.selectedQuestionIds.value], ids, 'Ujian lama memuat semua soal')
await vm.loadSelection([ids[2], ids[0]])
assert.deepEqual([...vm.selectedQuestionIds.value], [ids[2], ids[0]], 'Urutan subset pulih saat mengedit')
assert.equal(bank.questions[1].type, 'Isian', 'Tipe soal lama tetap dipertahankan')
// Regresi: daftar mapel Langkah 1 berasal dari Master Mapel, bukan dari bank soal —
// rombel tanpa bank soal sama sekali tetap menampilkan seluruh mapel jenjangnya.
states.get('cbt-master-subjects').value = [{ id: subjectId, name: 'Mapel uji', grade: 'SMK' }]
states.get('cbt-bank-packages').value = []
assert.ok(vm.availableSubjects.value.some(subject => subject.id === subjectId), 'Mapel Master tetap muncul walau rombel belum memiliki bank soal')
vm.newExam.value.subjectId = ''
assert.equal(vm.subjectHasBank.value, true, 'Tanpa mapel terpilih belum ada peringatan bank')
vm.newExam.value.subjectId = subjectId
assert.equal(vm.subjectHasBank.value, false, 'Mapel tanpa bank di rombel memicu peringatan')
states.get('cbt-bank-packages').value = [bank]
vm.syncPackage()
assert.equal(vm.subjectHasBank.value, true, 'Peringatan hilang begitu bank soal tersedia')

const { default: BankForm } = await import('../app/components/adminV2/cbt/CbtV2BankForm.vue')
const form = BankForm.setup({ pkg: { ...bank, teacherName: 'Guru uji' }, grade: 'SMK', editing: true, initialStep: 'Isian' }, { expose() {}, emit() {} })
assert.equal(form.currentStep.value, 'Isian')
assert.ok(form.questionSteps.value.some(step => step.id === 'Isian'), 'Langkah Isian tampil bila paket lama masih memuat soal Isian')
assert.equal(form.blankQuestion('Isian').key, '')
assert.equal(form.blankQuestion('Isian').options, undefined)
assert.equal(form.draft.value.questions[1].type, 'Isian')
form.nextStep()
assert.equal(form.currentStep.value, 'Esai')
const smpBaru = BankForm.setup({ pkg: { ...bank, questions: [bank.questions[0]], teacherName: 'Guru uji' }, grade: 'SMK', editing: true }, { expose() {}, emit() {} })
assert.deepEqual(smpBaru.questionSteps.value.map(step => step.id), ['PG', 'Esai', 'Interaktif'], 'Jenis soal baru hanya PG, Esai, Interaktif')
assert.equal(form.blankQuestion('Interaktif').interactiveAnswerType, 'PG')
assert.equal(form.blankQuestion('PG').options.length, 5)
const smpForm = BankForm.setup({ pkg: { ...bank, grade: 'SMP', teacherName: 'Guru uji' }, grade: 'SMP', editing: false, classOptions: ['Kelas uji'], subjectOptions: ['Mapel uji'] }, { expose() {}, emit() {} })
assert.deepEqual(smpForm.blankQuestion('PG').options.map(option => option.key), ['A', 'B', 'C', 'D'])
assert.equal(smpForm.draft.value.questions[0].options.length, 4)
const oldMulti = { ...bank.questions[0], key: ['A', 'E'], isMultiSelect: true, options: ['A','B','C','D','E'].map(key => ({ key, text: key })) }
const repairedSmp = BankForm.setup({ pkg: { ...bank, grade: 'SMP', questions: [oldMulti] }, grade: 'SMP', editing: true, classOptions: ['Kelas uji'], subjectOptions: ['Mapel uji'] }, { expose() {}, emit() {} })
assert.deepEqual([...repairedSmp.draft.value.questions[0].key], ['A'])
assert.deepEqual(oldMulti.key, ['A', 'E'], 'Normalisasi editor tidak mengubah data asli sebelum disimpan')

const { useAdminCbtData } = await import('../app/composables/useAdminCbtData.ts')
const daily = useAdminCbtData('ujian_harian')
daily.classes.value = [{ id: classId, name: 'Kelas uji', grade: 'SMK' }]
daily.subjects.value = [{ id: subjectId, name: 'Mapel uji', grade: 'SMK' }]
daily.teachers.value = [{ id: 'teacher', name: 'Guru uji', grade: 'SMK' }]
daily.bankPackages.value = []
await assert.rejects(daily.saveBankPackage({ ...bank, id: 'baru', name: '  ', teacherName: 'Guru uji', questions: [] }, 'SMK'), /Nama bank soal wajib diisi/)
await daily.saveBankPackage({ ...bank, id: 'baru', name: 'Bab 1', description: 'Bab 1 - Frasa', teacherName: 'Guru uji', questions: [{ ...bank.questions[0], options: ['A','B','C','D','E'].map(key => ({ key, text: key })) }, { id: 'esai-1', number: 2, type: 'Esai', text: 'Esai', difficulty: 'Sedang', key: '', rubric: 'r', minKata: 40 }] }, 'SMK')
const simpanBank = calls.filter(call => call.name === 'save_assessment_bank').at(-1).args
assert.equal(simpanBank.bank_data.name, 'Bab 1')
assert.equal(simpanBank.bank_data.description, 'Bab 1 - Frasa')
assert.equal(simpanBank.bank_data.owner_teacher_id, 'teacher', 'Superadmin menyusun atas nama guru: pemilik = guru penyusun')
assert.equal(simpanBank.question_data[1].min_kata, 40)
assert.equal(simpanBank.question_data[0].min_kata, 0)
// Superadmin bebas: mapel di luar jadwal kelas dan nama penyusun bebas ditulis (migrasi 0067).
daily.classSubjects.value = [{ class_id: classId, subject_id: '00000000-0000-4000-8000-0000000000ff', teacher_id: null }]
await daily.saveBankPackage({ ...bank, id: 'bebas', name: 'Bab bebas', teacherName: 'Pak Penyusun Luar', questions: [{ ...bank.questions[0], options: ['A', 'B', 'C', 'D', 'E'].map(key => ({ key, text: key })) }] }, 'SMK')
const simpanBebas = calls.filter(call => call.name === 'save_assessment_bank').at(-1).args
assert.equal(simpanBebas.bank_data.subject_id, subjectId)
assert.equal(simpanBebas.bank_data.teacher_name, 'Pak Penyusun Luar')
assert.equal(simpanBebas.bank_data.owner_teacher_id, null, 'nama di luar data guru = tanpa pemilik')
// Ujian LMS: jam bebas (tidak harus di jam pelajaran, migrasi 0084); mapel tetap harus ada di Jadwal Pelajaran kelas itu.
daily.classSubjects.value = [
  { class_id: classId, subject_id: subjectId, teacher_id: 'teacher', day_of_week: 1, starts_at: '07:00:00', ends_at: '07:40:00' },
  { class_id: classId, subject_id: subjectId, teacher_id: 'teacher', day_of_week: 1, starts_at: '07:40:00', ends_at: '08:20:00' }
]
daily.classes.value = [{ id: classId, grade: 'SMK' }]
daily.subjects.value = [{ id: subjectId, grade: 'SMK' }]
daily.bankPackages.value = [bank]
const ujianHarian = { name: 'Ujian harian uji', classId, subjectId, questionBankId: bankId, questionIds: [ids[0]], startsAt: '2026-12-03T09:15', duration: 45 }
tablesRead.length = 0
await daily.saveExam(ujianHarian)
const dailySaveIdx = calls.findLastIndex(call => call.name === 'save_assessment_exam')
const dailyTokenIdx = calls.findLastIndex(call => call.name === 'issue_exam_tokens')
assert.equal(calls[dailySaveIdx].args.source, 'ujian_harian')
assert.ok(dailyTokenIdx > dailySaveIdx, 'Token peserta ujian harian diterbitkan setelah ujian disimpan')
assert.equal(calls[dailyTokenIdx].args.source, 'ujian_harian', 'Token peserta ujian harian diterbitkan dari sumber yang sama')
assert.ok(tablesRead.includes('ujian_harian_banks'))
assert.ok(tablesRead.includes('ujian_harian'))
assert.ok(!tablesRead.includes('question_banks'))
assert.ok(!tablesRead.includes('exams'))

// Buat ujian CBT: satu mapel + satu jadwal untuk banyak kelas, bank soal per kelas. Bentrok jam di kelas ditolak sebelum ada yang disimpan.
{
  const { default: Bulk } = await import('../app/components/adminV2/cbt/CbtV2ExamBulk.vue')
  const classB = '00000000-0000-4000-8000-000000000030'
  const bankB = { ...bank, id: '00000000-0000-4000-8000-000000000020', classId: classB }
  const bankLain = { ...bank, id: '00000000-0000-4000-8000-000000000022', subjectId: '00000000-0000-4000-8000-000000000021' }
  states.get('cbt-bank-packages').value = [bank, bankB, bankLain]
  states.get('cbt-exams').value = []
  states.get('cbt-master-classes').value = [{ id: classId, name: 'Kelas uji', grade: 'SMK' }, { id: classB, name: 'Kelas B', grade: 'SMK' }]
  states.get('cbt-master-subjects').value = [{ id: subjectId, name: 'Mapel uji', grade: 'SMK' }, { id: bankLain.subjectId, name: 'Mapel B', grade: 'SMK' }]
  const toasts = []
  const b = Bulk.setup(reactive({ grade: 'SMK', source: 'cbt', classId }), { expose() {}, emit: (e, v) => e === 'toast' && toasts.push(v) })
  b.form.value.name = 'PAS'
  b.form.value.tanggal = '2026-12-01'
  b.form.value.subjectId = subjectId
  await nextTick()
  assert.deepEqual({ ...b.pilih.value }, { [classId]: bankId }, 'kelas asal tombol langsung dipilih dengan bank mapelnya')
  b.pilihSemua()
  assert.deepEqual({ ...b.pilih.value }, { [classId]: bankId, [classB]: bankB.id }, 'pilih semua: hanya bank mapel terpilih')
  states.get('cbt-exams').value = [{ id: 'lama', classId: classB, startsAt: '2026-12-01T08:00', duration: 60 }]
  const sebelum = calls.length
  await b.simpan()
  assert.equal(calls.length, sebelum, 'jadwal bentrok: tidak ada ujian yang disimpan')
  assert.ok(b.gagal.value.length === 1 && b.gagal.value[0].startsWith('Kelas B') && b.gagal.value[0].includes('beririsan'))
  states.get('cbt-exams').value = []
  assert.equal(b.periodeRuang.value, 'PAS Ganjil 2026/2027', 'ruang tujuan dari jenis + tanggal, tanpa Kartu Ujian')
  await b.simpan()
  assert.deepEqual(b.gagal.value, [])
  const tersimpan = calls.slice(sebelum).filter(c => c.name === 'save_assessment_exam').map(c => c.args)
  assert.equal(tersimpan.length, 2)
  assert.ok(tersimpan.every(a => a.source === 'cbt' && a.exam_data.duration_minutes === 90 && a.exam_data.subject_id === subjectId))
  assert.deepEqual(tersimpan.map(a => a.exam_data.question_bank_id).sort(), [bankId, bankB.id].sort())
  assert.equal(new Date(tersimpan[0].exam_data.starts_at).getTime(), new Date('2026-12-01T07:30').getTime())
}

// Buat ujian LMS: jam mulai-selesai, durasi = selisihnya.
{
  const { default: Bulk } = await import('../app/components/adminV2/cbt/CbtV2ExamBulk.vue')
  daily.exams.value = []
  daily.bankPackages.value = [bank]
  daily.classes.value = [{ id: classId, name: 'Kelas uji', grade: 'SMK' }]
  daily.subjects.value = [{ id: subjectId, name: 'Mapel uji', grade: 'SMK' }]
  const b = Bulk.setup(reactive({ grade: 'SMK', source: 'ujian_harian' }), { expose() {}, emit() {} })
  b.form.value.name = 'UH'
  b.form.value.subjectId = subjectId
  await nextTick()
  b.pilihSemua()
  b.form.value.selesai = '07:00'
  const sebelum = calls.length
  await b.simpan()
  assert.equal(calls.length, sebelum, 'jam selesai sebelum jam mulai: tidak disimpan')
  Object.assign(b.form.value, { tanggal: '2026-12-03', jam: '10:00', selesai: '10:45' })
  await b.simpan()
  const a = calls.slice(sebelum).find(c => c.name === 'save_assessment_exam').args
  assert.equal(a.source, 'ujian_harian')
  assert.equal(a.exam_data.duration_minutes, 45, '10:00-10:45 = 45 menit')
  assert.equal(b.tambahMenit('10:00', 45), '10:45', 'isian menit manual mengisi jam selesai')
  assert.equal(b.tambahMenit('23:30', 90), '23:59', 'jam selesai tidak melewati tengah malam')
}

let studentSession
const { useCbtExam } = await import('../app/composables/useCbtExam.ts')
const studentApp = createSSRApp({ setup() { studentSession = useCbtExam(); return () => h('div') } })
await renderToString(studentApp)
// Login ringan: hanya profil + jadwal, tanpa soal.
const jam = Date.now()
const ujianSiswa = { source: 'cbt', id: 'exam-uji', jenis: 'akhir', mulai: new Date(jam - 60000).toISOString(), durasi: 30, terkunci: false, nama: 'Ujian uji', mapel: 'Mapel uji', statusUjian: 'terjadwal', statusSiswa: 'belum_mulai', dikumpulkan: null }
let panggilan = []
globalThis.$fetch = async (url, opsi) => {
  panggilan.push(url)
  if (url === '/api/cbt/login') return { serverNow: new Date(jam).toISOString(), siswa: { nama: 'Peserta Uji', nis: 'nis-uji', nisn: '1', jenjang: 'SMK', gender: 'L', kelas: 'Kelas uji', token: 'TOKENUJI', ruang: null }, ujian: [ujianSiswa] }
  if (url === '/api/cbt/siapkan') return { id: 'exam-uji', source: 'cbt', name: 'Ujian uji', duration: 30, sisaDetik: 1800, studentName: 'Peserta Uji', classroom: 'Kelas uji', subject: 'Mapel uji', pelanggaran: 0, terkunci: false, jawaban: {}, questions: [rows[2], rows[0]] }
  throw new Error('panggilan tak terduga ' + url)
}
studentSession.loginForm.nis = 'nis-uji'
studentSession.loginForm.kode = 'token-uji'
await studentSession.doLogin()
assert.equal(studentSession.screen.value, 'app')
assert.deepEqual(panggilan, ['/api/cbt/login'], 'Login tidak memuat soal')
assert.equal(studentSession.questions.value.length, 0)
await studentSession.bukaUjian(ujianSiswa)
assert.equal(studentSession.screen.value, 'confirm')
assert.deepEqual(studentSession.questions.value.map(q => q.id).sort(), [ids[2], ids[0]].sort(), 'Siswa hanya menerima subset soal yang dipilih (urutannya diacak per siswa)')
// Ujian yang jamnya belum tiba tidak dapat dibuka dan tidak memanggil server
panggilan = []
await studentSession.bukaUjian({ ...ujianSiswa, mulai: new Date(jam + 3600000).toISOString() })
assert.deepEqual(panggilan, [], 'Ujian yang belum waktunya tidak diminta ke server')
assert.equal(studentSession.toastMsg.value, 'Waktu ujian tersebut belum tiba.')
globalThis.$fetch = async url => url === '/api/cbt/siapkan' ? { id: 'exam-lama-uji', source: 'cbt', duration: 90, sisaDetik: 5400, jawaban: {}, questions: rows } : {}
await studentSession.bukaUjian(ujianSiswa)
assert.equal(studentSession.questions.value.length, 3)
assert.ok(studentSession.questions.value.some(q => q.type === 'short'), 'Soal lama Isian masih dimuat siswa')
// Esai titik-titik (jawaban pasti) = kotak satu baris tanpa minimal kata; esai uraian tidak berubah.
globalThis.$fetch = async url => url === '/api/cbt/siapkan' ? { id: 'exam-pasti-uji', source: 'cbt', duration: 90, sisaDetik: 5400, jawaban: {}, questions: [
  { id: ids[0], bank_id: bankId, number: 1, type: 'Esai', text: 'She usually ... (go) to school.', difficulty: 'Sedang', min_kata: 50, isian_pasti: true },
  { id: ids[1], bank_id: bankId, number: 2, type: 'Esai', text: 'Jelaskan pengertian frasa.', difficulty: 'Sedang', min_kata: 50, isian_pasti: false }
] } : {}
await studentSession.bukaUjian(ujianSiswa)
const soalPasti = studentSession.questions.value.find(q => q.id === ids[0])
const soalUraian = studentSession.questions.value.find(q => q.id === ids[1])
assert.deepEqual([soalPasti.type, soalPasti.sec, soalPasti.minWords, soalPasti.jawabanPasti], ['short', 'essay', undefined, true])
assert.deepEqual([soalUraian.type, soalUraian.sec, soalUraian.minWords, soalUraian.jawabanPasti], ['essay', 'essay', 50, false])

const monitoringDb = {
  classes: [{ id: classId, name: 'Kelas uji', grade: 'SMK', active: true }],
  subjects: [{ id: subjectId, name: 'Mapel uji', grade: 'SMK', active: true }],
  teachers: [],
  students: ['A', 'B', 'C'].map(id => ({ id, name: `Peserta uji ${id}`, nisn: id, class_id: classId, grade: 'SMK', active: true })),
  question_banks: [{ id: bankId, code: 'BANK-UJI', grade: 'SMK', class_id: classId, subject_id: subjectId, updated_at: new Date().toISOString() }],
  questions: rows,
  exams: [{ id: 'ujian-monitor', name: 'Ujian tersimpan', code: 'TOKEN-UJI', grade: 'SMK', class_id: classId, subject_id: subjectId, question_bank_id: bankId, starts_at: new Date(Date.now() + 3600000).toISOString(), duration_minutes: 30, status: 'terjadwal' }],
  exam_assignments: [{ id: 'sesi-A', exam_id: 'ujian-monitor', student_id: 'A', status: 'berlangsung' }, { id: 'sesi-B', exam_id: 'ujian-monitor', student_id: 'B', status: 'selesai' }],
  exam_questions: [],
  exam_answers: [{ assignment_id: 'sesi-A', question_id: ids[0], answer: 'A', saved_at: new Date().toISOString() }, { assignment_id: 'sesi-A', question_id: ids[2], answer: '' }, { assignment_id: 'sesi-A', question_id: ids[1], answer: 'Di luar pilihan' }],
  exam_violations: [{ assignment_id: 'sesi-A', occurred_at: new Date().toISOString(), dipulihkan: false }, { assignment_id: 'sesi-A', occurred_at: new Date().toISOString(), dipulihkan: false }]
}
let failingTable = ''
globalThis.useSupabaseClient = () => ({ from(table) {
  const filters = []
  const query = {
    select: () => query, order: () => query, range: () => query, not: () => query,
    eq: (key, value) => { filters.push(row => row[key] === value); return query },
    in: (key, values) => { filters.push(row => values.includes(row[key])); return query },
    then: resolve => Promise.resolve({ data: (monitoringDb[table] || []).filter(row => filters.every(filter => filter(row))), error: table === failingTable ? { message: 'Koneksi uji gagal' } : null }).then(resolve)
  }
  return query
}, async rpc(name, args) {
  rpcMonitor.push(name)
  if (name === 'cbt_admin_ringkasan') {
    return {
      data: monitoringDb.exams.map((ex) => {
        const asg = monitoringDb.exam_assignments.filter(a => a.exam_id === ex.id)
        const aidSet = new Set(asg.map(a => a.id))
        const vio = monitoringDb.exam_violations.filter(v => aidSet.has(v.assignment_id) && !v.dipulihkan)
        return {
          exam_id: ex.id,
          participants: asg.length,
          doing: asg.filter(a => a.status === 'berlangsung' || a.status === 'terkunci').length,
          collected: asg.filter(a => a.status === 'selesai').length,
          question_count: monitoringDb.exam_questions.filter(q => q.exam_id === ex.id).length,
          violations: vio.length,
          violator_ids: [],
          room_supervisors: []
        }
      }),
      error: null
    }
  }
  if (name === 'cbt_admin_bank_soal') {
    return {
      data: monitoringDb.question_banks.map(b => ({
        bank_id: b.id,
        question_count: monitoringDb.questions.filter(q => q.bank_id === b.id).length,
        pg_count: monitoringDb.questions.filter(q => q.bank_id === b.id && q.type === 'PG').length,
        isian_count: monitoringDb.questions.filter(q => q.bank_id === b.id && q.type === 'Isian').length,
        esai_count: monitoringDb.questions.filter(q => q.bank_id === b.id && q.type === 'Esai').length,
        interaktif_count: monitoringDb.questions.filter(q => q.bank_id === b.id && q.type === 'Interaktif').length
      })),
      error: null
    }
  }
  // cbt_soal_id_ujian (0066): id soal ujian dibaca lewat RPC, bukan langsung dari tabel soal.
  const ujian = monitoringDb.exams.find(row => row.id === args.p_exam_id)
  return { data: monitoringDb.questions.filter(row => row.bank_id === ujian?.question_bank_id).map(row => row.id), error: null }
} })
const rpcMonitor = []
const monitorData = useAdminCbtData('cbt')
await monitorData.load(true)
assert.equal(monitorData.error.value, null)
assert.equal(monitorData.teachers.value.length, 0, 'Data guru kosong tidak diisi seed contoh')
assert.equal(monitorData.classes.value[0].studentCount, 3)
assert.equal(monitorData.exams.value[0].participants, 2)
assert.equal(monitorData.exams.value[0].violations, 2)
assert.equal(monitorData.exams.value[0].status, 'Terjadwal')
await monitorData.loadQuestions(true)
const monitorExam = { ...monitorData.exams.value[0], questionIds: [ids[0], ids[2]] }
const roster = await monitorData.loadMonitoring(monitorExam)
assert.equal(roster.length, 2)
assert.equal(roster[0].progress, 1, 'Jawaban kosong dan soal di luar pilihan tidak dihitung')
assert.equal(roster[0].total, 2)
assert.equal(roster[0].violations, 2)
assert.equal(roster[1].status, 'Selesai')
failingTable = 'exam_answers'
await assert.rejects(monitorData.loadMonitoring(monitorExam), /Koneksi uji gagal/)
failingTable = ''
monitoringDb.exam_assignments = []
const unstarted = await monitorData.loadMonitoring({ ...monitorExam, questionIds: null })
assert.equal(unstarted.length, 3)
assert.ok(unstarted.every(student => student.status === 'Belum mulai' && student.total === 3 && student.lastActive === '-'))
assert.ok(rpcMonitor.includes('cbt_soal_id_ujian'), 'Monitoring membaca id soal lewat RPC (pengawas bukan pemilik bank)')
monitoringDb.exam_assignments = [{ id: 'sesi-A', exam_id: 'ujian-monitor', student_id: 'A', status: 'berlangsung' }, { id: 'sesi-B', exam_id: 'ujian-monitor', student_id: 'B', status: 'selesai' }]
const { default: MonitoringSetup } = await import('../app/components/adminV2/cbt/CbtV2Monitoring.vue')
let monitoringVm
const monitoringProps = reactive({ grade: 'SMK', source: 'cbt', exams: [monitorExam], isFrozen: false })
const viewModelRenderer = createRenderer({
  createElement: tag => ({ tag, children: [] }), createText: text => ({ text }), createComment: text => ({ text }),
  insert: (node, parent) => { parent.children.push(node) }, remove() {},
  setElementText: (node, text) => { node.text = text }, setText: (node, text) => { node.text = text },
  patchProp() {}, parentNode: () => null, nextSibling: () => null
})
const monitoringApp = viewModelRenderer.createApp({ setup() {
  monitoringVm = MonitoringSetup.setup(monitoringProps, { expose() {}, emit() {} })
  return () => h('div')
} })
monitoringApp.mount({ children: [] })
await monitoringVm.refreshRoster()
assert.equal(monitoringVm.students.value.length, 2)
assert.equal(monitoringVm.students.value[0].progress, 1)
assert.equal(monitoringVm.displayCount(monitoringVm.doing.value), 1)
monitoringProps.grade = 'SMP'
await nextTick()
assert.equal(monitoringVm.activeExam.value, null)
assert.equal(monitoringVm.students.value.length, 0)
assert.equal(monitoringVm.displayCount(0), '-')
monitoringApp.unmount()
const { default: Monitoring } = await import('../app/components/adminV2/cbt/CbtV2Monitoring.vue?ssr')
const emptyMonitoringHtml = await renderToString(createSSRApp({ render: () => h(Monitoring, { grade: 'SMK', source: 'cbt', exams: [] }) }))
for (const label of ['Sesi ujian', 'Total peserta', 'Mengerjakan', 'Selesai submit', 'Belum mulai', 'Aktivitas peserta']) assert.ok(emptyMonitoringHtml.includes(label))
assert.doesNotMatch(emptyMonitoringHtml, /data contoh|Ahmad Fauzan|Snapshot|>Berlangsung</)
const { default: ExamsSsr } = await import('../app/components/adminV2/cbt/CbtV2Exams.vue?ssr')
const emptyExamsHtml = await renderToString(createSSRApp({ render: () => h(ExamsSsr, { grade: 'SMK', source: 'cbt', exams: [] }) }))
assert.doesNotMatch(emptyExamsHtml, />\s*Selesai\s*</)
const scheduledVm = Exams.setup({ grade: 'SMK', source: 'cbt', exams: monitorData.exams.value }, { expose() {}, emit() {} })
assert.equal(scheduledVm.rombelGroups.value[0].subjects, 1)
assert.ok(scheduledVm.rombelGroups.value[0].exams.length >= 1)
const { default: Bank } = await import('../app/components/adminV2/cbt/CbtV2Bank.vue')
let bankVm
await renderToString(createSSRApp({ setup() {
  bankVm = Bank.setup({ grade: 'SMK', source: 'cbt' }, { expose() {}, emit() {} })
  return () => h('div')
} }))
assert.equal(bankVm.storedFormatCount.value, 2)
monitorData.classSubjects.value = [{ class_id: classId, subject_id: '00000000-0000-4000-8000-0000000000ff', teacher_id: null }]
assert.ok(bankVm.subjectsForClass('Kelas uji').includes('Mapel uji'), 'Superadmin boleh memilih mapel di luar jadwal kelas')
monitorData.classSubjects.value = []
monitorData.bankPackages.value = []

const draftStore = new Map([['darqia:cbt-bank-draft:SMK:anon', JSON.stringify({ draft: bank, editing: false })]])
globalThis.window.sessionStorage = { getItem: key => draftStore.get(key) || null, setItem: (key, value) => draftStore.set(key, value), removeItem: key => draftStore.delete(key) }
let storedDraftVm
const draftApp = viewModelRenderer.createApp({ setup() {
  storedDraftVm = Bank.setup({ grade: 'SMK', source: 'cbt' }, { expose() {}, emit() {} })
  return () => h('div')
} })
draftApp.mount({ children: [] })
assert.equal(storedDraftVm.hasSavedDraft.value, true)
assert.equal(storedDraftVm.bankMode.value, 'form', 'Muat ulang halaman membuka kembali draf yang belum disimpan')
assert.equal(storedDraftVm.formDraft.value.id, bank.id)
// Penyimpanan peramban penuh karena gambar besar: teks tetap tersimpan, hanya gambar yang dilepas.
const penyimpananAsli = globalThis.window.sessionStorage.setItem
globalThis.window.sessionStorage.setItem = (key, value) => {
  if (value.includes('data:image')) throw new Error('QuotaExceededError')
  return penyimpananAsli(key, value)
}
storedDraftVm.updateFormDraft({ ...bank, questions: [{ ...bank.questions[0], text: 'Teks soal yang harus selamat', imageUrl: 'data:image/webp;base64,AAAA' }] })
const tersimpan = JSON.parse(draftStore.get('darqia:cbt-bank-draft:SMK:anon'))
assert.equal(tersimpan.draft.questions[0].text, 'Teks soal yang harus selamat')
assert.equal(tersimpan.draft.questions[0].imageUrl, undefined)
globalThis.window.sessionStorage.setItem = penyimpananAsli
let smpDraftVm
const smpDraftApp = viewModelRenderer.createApp({ setup() {
  smpDraftVm = Bank.setup({ grade: 'SMP', source: 'cbt' }, { expose() {}, emit() {} })
  return () => h('div')
} })
smpDraftApp.mount({ children: [] })
assert.equal(smpDraftVm.hasSavedDraft.value, false, 'Draf SMK tidak dimuat pada SMP')
assert.equal(smpDraftVm.formDraft.value, null)
draftApp.unmount()
smpDraftApp.unmount()
assert.equal(bankVm.storedFormatCount.value, 0)
const { default: BankSsr } = await import('../app/components/adminV2/cbt/CbtV2Bank.vue?ssr')
const emptyBankHtml = await renderToString(createSSRApp({ render: () => h(BankSsr, { grade: 'SMK', source: 'cbt' }) }))
assert.doesNotMatch(emptyBankHtml, /4 Format/)
assert.match(emptyBankHtml, /0 bank soal/)
assert.ok(emptyBankHtml.includes('Buat Bank Soal'))
assert.ok(!emptyBankHtml.includes('Konfigurasi paket ujian'))
const smpClassId = '00000000-0000-4000-8000-000000000013'
const smpSubjectId = '00000000-0000-4000-8000-000000000014'
monitorData.classes.value.push({ id: smpClassId, name: 'Kelas SMP', grade: 'SMP' })
monitorData.subjects.value.push({ id: smpSubjectId, name: 'Mapel SMP', grade: 'SMP' })
monitorData.classSubjects.value = [{ class_id: classId, subject_id: subjectId }, { class_id: smpClassId, subject_id: smpSubjectId }]
assert.deepEqual(bankVm.subjectsForClass('Kelas uji'), ['Mapel uji'])
assert.deepEqual(bankVm.subjectsForClass('Kelas SMP'), [])
assert.equal(bankVm.bankMode.value, 'subjects')
bankVm.startCreatePackage()
assert.equal(bankVm.formDraft.value.grade, 'SMK')
assert.equal(bankVm.formDraft.value.questions[0].options.length, 5)
const smpBank = { ...bank, id: 'bank-smp-uji', grade: 'SMP', classId: smpClassId, subjectId: smpSubjectId, classroom: 'Kelas SMP', subject: 'Mapel SMP' }
monitorData.bankPackages.value = [bank, smpBank]
assert.equal(bankVm.currentGradePackages.value.length, 1)
bankVm.selectedPkgId.value = smpBank.id
assert.equal(bankVm.selectedPackage.value, null)
await assert.rejects(monitorData.saveBankPackage(smpBank, 'SMK'), /Jenjang/)
await assert.rejects(monitorData.deleteBankPackage(smpBank.id, 'SMK'), /jenjang/)
await assert.rejects(monitorData.saveBankPackage({ ...bank, questions: [{ ...bank.questions[0], options: ['A','B','C','D'].map(key => ({key,text:key})) }] }, 'SMK'), /5 opsi/)
await assert.rejects(monitorData.saveBankPackage({ ...smpBank, questions: [{ ...bank.questions[0], options: ['A','B','C','D','E'].map(key => ({key,text:key})) }] }, 'SMP'), /4 opsi/)
bankVm.searchQuery.value = 'Mapel SMP'
assert.equal(bankVm.subjectPackages.value.length, 0)
monitorData.bankPackages.value = []

const { default: Editor } = await import('../app/components/adminV2/cbt/CbtRichQuestionEditor.vue?ssr')
const { default: EditorSetup } = await import('../app/components/adminV2/cbt/CbtRichQuestionEditor.vue')
const editorEvents = []
const editorProps = reactive({ modelValue: '', imageUrl: 'data:image/png;base64,YQ==', rtl: false })
const editorVm = EditorSetup.setup(editorProps, { expose() {}, emit: (event, value) => editorEvents.push([event, value]) })
// Gambar OCR dan gambar soal terpisah: OCR hanya mengisi teks (tidak pernah melampirkan gambar), gambar soal tidak memanggil OCR.
globalThis.FileReader = class {
  readAsDataURL(file) {
    file.arrayBuffer().then((buffer) => {
      this.result = `data:${file.type};base64,${Buffer.from(buffer).toString('base64')}`
      this.onload?.()
    })
  }
}
const berkasGambar = () => new File([Uint8Array.of(1, 2, 3)], 'soal.png', { type: 'image/png' })
const eventBerkas = () => ({ target: { files: [berkasGambar()], value: '' } })
let finishExtraction
let permintaanOcr = []
globalThis.$fetch = (url, opsi) => { permintaanOcr.push({ url, body: opsi.body }); return new Promise(resolve => { finishExtraction = resolve }) }
const staleExtraction = editorVm.handleOcrFile(eventBerkas())
await new Promise(setImmediate)
assert.equal(editorVm.extracting.value, true)
assert.equal(permintaanOcr[0].url, '/api/cbt/ocr')
assert.match(permintaanOcr[0].body.imageDataUrl, /^data:image\/png;base64,/)
editorProps.modelValue = 'Teks yang diketik guru saat OCR berjalan'
finishExtraction({ text: 'Hasil gambar sebelumnya', isRtl: false, reviewNote: '' })
await staleExtraction
assert.ok(!editorEvents.some(([event]) => event === 'update:modelValue'))
assert.match(editorVm.extractionNote.value, /berubah/)
assert.equal(editorVm.extracting.value, false)
globalThis.$fetch = async () => { throw { data: { statusMessage: 'Dua pembacaan belum cocok.' } } }
await editorVm.handleOcrFile(eventBerkas())
assert.ok(!editorEvents.some(([event]) => event === 'update:modelValue'))
assert.equal(editorVm.extractionNote.value, 'Dua pembacaan belum cocok.')
editorProps.modelValue = ''
globalThis.$fetch = async () => ({ text: 'Isi dari gambar', isRtl: true, containsFormula: false, reviewNote: 'Periksa harakat.' })
await editorVm.handleOcrFile(eventBerkas())
assert.deepEqual(editorEvents.filter(([event]) => event === 'update:modelValue').at(-1), ['update:modelValue', 'Isi dari gambar'])
assert.ok(editorEvents.some(([event, value]) => event === 'update:rtl' && value === true))
assert.ok(!editorEvents.some(([event]) => event === 'update:imageUrl'), 'OCR tidak melampirkan gambar ke soal')
assert.equal(editorVm.extractionNote.value, 'Periksa harakat.')
permintaanOcr = []
globalThis.$fetch = () => { throw new Error('OCR tidak boleh dipanggil untuk gambar soal') }
await editorVm.handleImage(eventBerkas())
assert.match(editorEvents.filter(([event]) => event === 'update:imageUrl').at(-1)[1], /^data:image\/png;base64,/)
assert.equal(permintaanOcr.length, 0)
const { default: Student } = await import('../app/components/cbt/CbtExamScreen.vue?ssr')
const componentStyles = ['CbtRichQuestionEditor.vue', '../../cbt/CbtExamScreen.vue'].map(filename => {
  const file = path.join(root, 'app/components/adminV2/cbt', filename)
  return parse(fs.readFileSync(file, 'utf8')).descriptor.styles.map(style => compileStyle({ source: style.content, filename: file, id: 'data-v-cbt-test', scoped: true }).code).join('\n')
}).join('\n')
const folder = path.join(root, 'docs/bukti-cbt-banksoal')
const latestOcr = JSON.parse(fs.readFileSync(path.join(folder, 'ocr-verifikasi-ganda-terakhir.json'), 'utf8'))
const longArabic = latestOcr.find(item => item.name === 'arab-panjang')
const expectedLongArabic = 'وَإِذْ قَالَ رَبُّكَ لِلْمَلَائِكَةِ إِنِّي جَاعِلٌ فِي الْأَرْضِ خَلِيفَةً قَالُوا أَتَجْعَلُ فِيهَا مَنْ يُفْسِدُ فِيهَا وَيَسْفِكُ الدِّمَاءَ وَنَحْنُ نُسَبِّحُ بِحَمْدِكَ وَنُقَدِّسُ لَكَ قَالَ إِنِّي أَعْلَمُ مَا لَا تَعْلَمُونَ'
assert.equal(longArabic.status, 200)
assert.equal(longArabic.text.normalize('NFC').replace(/\s+/g, ''), expectedLongArabic.normalize('NFC').replace(/\s+/g, ''))
const longArabicEditor = await renderToString(createSSRApp({ render: () => h(Editor, { modelValue: longArabic.text }) }))
assert.match(longArabicEditor, /dir="rtl"/)
assert.match(longArabicEditor, /lang="ar"/)
fs.writeFileSync(path.join(folder, 'arab-panjang-render.html'), '<!doctype html><html lang="id"><meta charset="utf-8"><title>Render Arab panjang hasil OCR terverifikasi</title><style>'+componentStyles+'</style><body>'+longArabicEditor+'</body></html>')
fs.writeFileSync(path.join(folder, 'monitoring-kosong-render.html'), '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bukti struktur monitoring kosong</title><body>'+emptyMonitoringHtml+'</body></html>')
const evidence = []
for (const name of ['matematika', 'fisika', 'biologi', 'arab']) {
  const file = path.join(folder, `${name}-ocr.json`)
  if (!fs.existsSync(file)) { evidence.push({ name, status: 'BELUM ADA HASIL OCR' }); continue }
  const result = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  assert.equal(typeof result.text, 'string')
  const editor = await renderToString(createSSRApp({ render: () => h(Editor, { modelValue: result.text, rtl: result.isRtl }) }))
  const q = { sec: 'pg', type: 'single', text: result.text, isRtl: result.isRtl, options: ['A', 'B'] }
  const noop = () => false
  const student = await renderToString(createSSRApp({ render: () => h(Student, {
    screen: 'exam', grade: 'SMK', remainingTime: 5400, isSaving: false, isTimerFrozen: false,
    sections: [], questions: [q], curQuestion: q, totalQuestions: 1, qIdx: 0, answeredCount: 0, answers: {}, letters: ['A','B'],
    audioPlaying: false, showMobilePalette: false, fmtTime: () => '90:00', isSectionDone: noop, sectionDoneCount: () => 0,
    secRange: () => [0], typeLabel: () => 'PG', isFlagged: noop, isAnswered: noop, isOptionSelected: noop, countWords: () => 0
  }) }))
  for (const html of [editor, student]) {
    if (name === 'arab') {
      assert.ok(result.isRtl)
      assert.match(html, /dir="rtl"/)
      assert.ok(html.includes(result.text))
      assert.match(result.text, /[\u064B-\u065F]/u)
      assert.equal(result.text.normalize('NFC'), 'قُلْ هُوَ اللَّهُ أَحَدٌ'.normalize('NFC'))
    } else {
      assert.equal(validateLatexExpressions(result.text), null)
      assert.match(html, /class="katex"/)
      assert.doesNotMatch(html, /katex-error/)
      if (name !== 'biologi') assert.match(html, /mfrac/)
      else assert.match(html, /msupsub/)
    }
  }
  const cssFolder = path.join(root, '.output/public/_nuxt')
  const cssLinks = fs.existsSync(cssFolder) ? fs.readdirSync(cssFolder).filter(file => file.endsWith('.css')).map(file => `<link rel="stylesheet" href="../../.output/public/_nuxt/${file}">`).join('') : ''
  fs.writeFileSync(path.join(folder, `${name}-render.html`), '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bukti render '+name+'</title>'+cssLinks+'<link rel="stylesheet" href="../../node_modules/katex/dist/katex.min.css"><style>'+componentStyles+'</style><body><h1>Editor</h1>'+editor+'<h1>Aplikasi siswa</h1>'+student+'</body></html>')
  evidence.push({ name, status: 'LULUS SSR', formula: result.containsFormula, rtl: result.isRtl })
}
// Token per siswa: migrasi 0017 mengikat token ke assignment siswa (bukan kode
// bersama ujian), gerbang eligible di students, dan login mencocokkan token pribadi.
const migration17 = fs.readFileSync(path.join(root, 'supabase/migrations/0017_token_peserta.sql'), 'utf8')
for (const needle of ['access_token', 'exam_eligible', 'issue_exam_tokens', 'issue_student_token', 'regenerate_exam_token', 'generate_student_token'])
  assert.ok(migration17.includes(needle), `Migrasi 0017 memuat ${needle}`)
assert.ok(migration17.includes('a.access_token = upper($2)'), 'Login siswa mencocokkan token pribadi pada assignment')
assert.ok(!migration17.includes('where code ='), 'Kode bersama ujian tidak lagi menjadi kredensial masuk')
const examsSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2Exams.vue'), 'utf8')
// Token Peserta tidak lagi lewat popup: membuka tab Kartu Ujian tersaring ke rombel (pilih & cetak per siswa).
assert.ok(examsSource.includes('Token Peserta') && examsSource.includes("tab: 'cards'") && !examsSource.includes('CbtV2ExamTokens'), 'Token Peserta membuka tab Kartu Ujian, bukan popup')
const kartuSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2Cards.vue'), 'utf8')
for (const needle of ['route.query.kelas', 'Export Excel', 'dipilih'])
  assert.ok(kartuSource.includes(needle), `Kartu Ujian memuat ${needle}`)

// Guru/wali kelas (bukan Superadmin): CBT PTS/PAS menolak kelola ujian dan token; ujian harian (LMS) tidak dibatasi.
globalThis.useRbac = () => ({ adalahSuperadmin: ref(false), state: ref({ subjekSaya: 'guru-1', namaSaya: 'Guru uji' }), namaAkun: ref('Guru uji'),
  bolehAksi: (_modul, _sub, _aksi, lama) => lama, cakupanSaya: () => 'semua', tertautGuru: ref(true), peranSaya: ref(null), penugasanSaya: ref(null) })
const guru = useAdminCbtData('cbt')
assert.equal(guru.bolehKelolaUjian(), false)
for (const aksi of [() => guru.saveExam({}), () => guru.deleteExam('x')])
  await assert.rejects(aksi, /tidak memiliki izin/)
assert.equal(useAdminCbtData('ujian_harian').bolehKelolaUjian(), true)

// Guru: bank hanya miliknya sendiri, di kelas+mapel yang ia ampu menurut jadwal (anti-fraud); wali kelas hanya bisa mengelola bank di kelasnya.
const gk = useAdminCbtData('ujian_harian')
gk.classes.value = [{ id: 'k1', name: 'X A', grade: 'SMK', homeroomTeacherId: null }, { id: 'k2', name: 'X B', grade: 'SMK', homeroomTeacherId: 'guru-1' }]
gk.subjects.value = [{ id: 's1', name: 'Mapel 1', grade: 'SMK' }, { id: 's2', name: 'Mapel 2', grade: 'SMK' }]
gk.classSubjects.value = [{ class_id: 'k1', subject_id: 's1', teacher_id: 'guru-1' }, { class_id: 'k1', subject_id: 's2', teacher_id: 'guru-2' }, { class_id: 'k2', subject_id: 's2', teacher_id: 'guru-2' }]
gk.bankPackages.value = []
assert.equal(gk.bolehKelolaBank('k1', 's1'), true, 'kelas+mapel yang diampu')
assert.equal(gk.bolehKelolaBank('k1', 's2'), false, 'mapel guru lain di kelas yang sama')
assert.equal(gk.bolehKelolaBank('k3', 's1'), false, 'kelas yang tidak diampu')
assert.equal(gk.bolehKelolaBank('k2', 's2'), false, 'wali kelas tidak otomatis boleh membuat bank di mapel guru lain')
assert.equal(gk.bolehKelolaBank('k1', 's1', { ownerTeacherId: 'guru-1', classId: 'k1', grade: 'SMK' }), true, 'bank milik sendiri')
assert.equal(gk.bolehKelolaBank('k1', 's2', { ownerTeacherId: 'guru-2', classId: 'k1', grade: 'SMK' }), false, 'bank guru lain')
assert.equal(gk.bolehKelolaBank('k2', 's2', { ownerTeacherId: 'guru-2', classId: 'k2', grade: 'SMK' }), true, 'wali kelas boleh mengelola bank di kelasnya')
const soalGk = { id: 'qq', number: 1, type: 'PG', text: 'Soal', difficulty: 'Sedang', key: 'A', options: ['A', 'B', 'C', 'D', 'E'].map(key => ({ key, text: key })) }
await assert.rejects(gk.saveBankPackage({ id: 'bk', classId: 'k1', subjectId: 's2', classroom: 'X A', subject: 'Mapel 2', grade: 'SMK', name: 'Curang', code: 'X', teacherName: 'Guru lain', difficulty: 'Sedang', updatedAt: 'x', hasInteractive: false, questions: [soalGk] }, 'SMK'), /milik Anda sendiri/)

// Regresi: muat bank soal per paket saja (bukan seluruh tabel soal saat buka tab/form/ujian massal) & ekstrak gambar siswa.
const pageContentSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2PageContent.vue'), 'utf8')
assert.ok(!pageContentSource.includes('loadQuestions'), 'Tab Bank Soal tidak menarik seluruh isi tabel soal saat dibuka')
const bulkSource = fs.readFileSync(path.join(root, 'app/components/adminV2/cbt/CbtV2ExamBulk.vue'), 'utf8')
assert.ok(!bulkSource.includes('muatIndeksSoal') && bulkSource.includes('muatIndeksBank'), 'Buat Ujian Massal hanya memuat indeks bank yang dipilih')
assert.ok(!examsSource.includes('loadQuestions(') && examsSource.includes('loadBankQuestions'), 'Pemilih soal ujian hanya memuat satu bank terpilih')

const eqFilters = []
globalThis.useSupabaseClient = () => ({
  from(table) {
    const chain = {
      select: () => chain,
      eq: (col, val) => { eqFilters.push([table, col, val]); return chain },
      in: (col, val) => { eqFilters.push([table, col, val]); return chain },
      order: () => chain,
      range: () => chain,
      maybeSingle: () => chain,
      then: resolve => Promise.resolve({
        data: table === 'questions' ? rows : table === 'question_banks' ? { id: bankId, description: 'Ket', kisi_kisi: 'Kisi' } : null,
        error: null
      }).then(resolve)
    }
    return chain
  },
  async rpc() { return { data: null, error: null } }
})
const lazyData = useAdminCbtData('cbt')
lazyData.bankPackages.value = [{ ...bank, questionCount: 3, questions: [] }]
await lazyData.loadBankQuestions(bankId)
assert.ok(eqFilters.some(([t, c, v]) => t === 'questions' && c === 'bank_id' && v === bankId), 'loadBankQuestions menyaring tepat satu bank_id')
assert.equal(lazyData.bankPackages.value[0].questions.length, 3)

const sampleImg = 'data:image/png;base64,iVBORw0KGgo='
let rpcSoalCalls = 0
globalThis.__cbtServiceStub = {
  rpc: async () => { rpcSoalCalls += 1; return { data: [{ id: ids[0], type: 'PG', text: 'Bergambar', image_url: sampleImg, rubric_image_url: 'data:image/png;base64,AAAA' }], error: null } },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { image_url: sampleImg }, error: null }) }) }) })
}
const { soalUjian, ambilGambarSoal } = await import('../server/utils/cbtSiswa.ts')
const soalTersaring = await soalUjian({}, 'cbt', '00000000-0000-4000-8000-000000000099')
assert.equal(rpcSoalCalls, 1)
assert.equal('rubric_image_url' in soalTersaring[0], false, 'rubric_image_url tidak boleh dikirim ke siswa')
assert.match(soalTersaring[0].image_url, /^\/api\/cbt\/gambar\?s=cbt&id=00000000-0000-4000-8000-000000000001&v=[0-9a-f]{12}$/)
const hashImg = new URLSearchParams(soalTersaring[0].image_url.split('?')[1]).get('v')
const imgOk = await ambilGambarSoal({}, 'cbt', ids[0], hashImg)
assert.equal(imgOk.mime, 'image/png')
assert.equal(imgOk.buf.toString('base64'), 'iVBORw0KGgo=')
assert.equal(await ambilGambarSoal({}, 'cbt', ids[0], '000000000000'), null, 'hash gambar salah harus ditolak')

await nextTick()
const summary = { parser: 'LULUS', retryDanPenolakanRumusInvalid: 'LULUS (penyedia tiruan)', ocrIndependenDanHasilKedaluwarsa: 'LULUS (penyedia tiruan)', daftarBankDanPemisahanJenjang: 'LULUS (Supabase tiruan + SSR)', opsiPilihanGanda: 'LULUS SMP 4 / SMK 5', templateDanImpor: 'LULUS SMP/SMK', pemilihanUrutanDanRpc: 'LULUS (Supabase tiruan)', pemuatanSiswa: 'LULUS (respons server tiruan)', pemisahanSumber: 'LULUS (Supabase tiruan)', monitoringDanDataKosong: 'LULUS (Supabase tiruan + SSR)', kompatibilitasLama: 'LULUS', formulir: 'LULUS', tokenPerSiswa: 'LULUS (migrasi 0017 + Supabase tiruan)', mapelUjianDariMaster: 'LULUS (Supabase tiruan)', evidence }
fs.writeFileSync(path.join(folder, 'hasil-uji.json'), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
