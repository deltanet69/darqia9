<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import CbtV2BankForm from './CbtV2BankForm.vue'
import CbtV2BankKisi from './CbtV2BankKisi.vue'
import CbtV2UjiBank from './CbtV2UjiBank.vue'
import CbtV2BankRekap from './CbtV2BankRekap.vue'
import CbtV2BankAlertGuru from './CbtV2BankAlertGuru.vue'
import type { GradeType, BankPackage, BankQuestionItem } from './cbtV2Data'
import { useAdminCbtData, type AssessmentSource } from '~/composables/useAdminCbtData'
import { isArabicText, renderKaTeXHtml } from '~/utils/cbtFormula'
import { readWordBankTemplate, type WordBankPreview } from '~/utils/cbtWordBank'
import type { ButirKisi } from '~/utils/kisiBloom'
import { cocokKelas } from '~/utils/cbtKelas'
import { readExcelBankTemplate, buildBankExcel } from '~/utils/cbtExcelBank'
import { buildBankCsv } from '~/utils/cbtCsvBank'

interface Props {
  grade: GradeType
  source?: AssessmentSource
}

const props = defineProps<Props>()
const bankLabel = computed(() => props.source === 'ujian_harian' ? 'Bank Soal LMS (ujian harian)' : 'Bank Soal CBT (PTS/PAS)')
const cbtData = useAdminCbtData(props.source ?? 'cbt')

const emit = defineEmits<{
  (e: 'open-drawer', type: string, payload?: any): void
  (e: 'toast', msg: string): void
  (e: 'detail-change', value: boolean): void
}>()

// Navigation & Filters: 'subjects' | 'detail' | 'form' — detail disimpan
// di URL (?paket=) agar Back kembali ke daftar persis; form tetap state draf.
const routeBank = useRoute()
const riwayatBank = useRiwayatTampilan()
const formTerbuka = ref(false)
const selectedPkgId = computed<string | null>({
  get: () => typeof routeBank.query.paket === 'string' ? routeBank.query.paket : null,
  set: (v) => riwayatBank.ganti({ paket: v || undefined })
})
const bankMode = computed<'subjects' | 'detail' | 'form'>({
  get: () => formTerbuka.value ? 'form' : selectedPkgId.value ? 'detail' : 'subjects',
  set: (mode) => {
    if (mode === 'form') { formTerbuka.value = true; return }
    const dariForm = formTerbuka.value
    formTerbuka.value = false
    if (mode === 'subjects' && selectedPkgId.value) {
      if (dariForm) riwayatBank.ganti({ paket: undefined, bankTab: undefined })
      else riwayatBank.kembali({ paket: undefined, bankTab: undefined })
    }
  }
})
const bukaDetailBank = (pkgId: string) => {
  formTerbuka.value = false
  riwayatBank.dorong({ paket: pkgId, bankTab: undefined })
}
watch(bankMode, mode => emit('detail-change', mode !== 'subjects'))
// Tombol kembali di halaman induk: dari form/detail kembali ke daftar paket.
const kembali = () => {
  if (bankMode.value === 'form') handleCancelForm()
  else bankMode.value = 'subjects'
}
defineExpose({ kembali })
const hasSavedDraft = ref(false)
const isSaving = ref(false)
const loadingBank = ref(false)
const detailError = ref('')
const selectedClass = ref('')
const searchQuery = ref('')
const activeFormat = ref<'all' | 'PG' | 'Isian' | 'Esai' | 'Interaktif'>('all')

const packages = computed(() => cbtData.bankPackages.value)

// Form State for CbtV2BankForm
const formDraft = ref<BankPackage | null>(null)
const isEditingForm = ref(false)
type QuestionStep = 'PG' | 'Isian' | 'Esai' | 'Interaktif'
const formStep = ref<QuestionStep>('PG')
const draftStorageFailed = ref(false)

// Kunci draf memuat id akun: akun lain di peramban yang sama tidak melihat/mewarisi draf ini.
const penggunaLogin = useSupabaseUser()
const draftStorageKey = () => `darqia:${props.source || 'cbt'}-bank-draft:${props.grade}:${(penggunaLogin.value as any)?.id || (penggunaLogin.value as any)?.sub || 'anon'}`

const persistFormDraft = () => {
  if (typeof window === 'undefined' || !formDraft.value) return
  const bungkus = (draft: BankPackage) => JSON.stringify({
    draft,
    editing: isEditingForm.value,
    selectedClass: selectedClass.value,
    selectedPkgId: selectedPkgId.value,
    step: formStep.value
  })
  try {
    window.sessionStorage.setItem(draftStorageKey(), bungkus(formDraft.value))
    draftStorageFailed.value = false
  } catch {
    // Penyimpanan peramban terbatas (~5 MB) dan gambar soal berukuran besar. Teks lebih penting daripada gambar:
    // coba lagi tanpa gambar agar soal yang sudah diketik tetap selamat saat halaman dimuat ulang.
    try {
      const tanpaGambar: BankPackage = { ...formDraft.value, questions: formDraft.value.questions.map(q => ({ ...q, imageUrl: undefined })) }
      window.sessionStorage.setItem(draftStorageKey(), bungkus(tanpaGambar))
      if (!draftStorageFailed.value) {
        draftStorageFailed.value = true
        emit('toast', 'Gambar soal terlalu besar untuk draf otomatis. Teks soal tetap aman; unggah ulang gambar bila halaman dimuat ulang.')
      }
    } catch {
      if (!draftStorageFailed.value) {
        draftStorageFailed.value = true
        emit('toast', 'Draf tidak dapat disimpan otomatis. Simpan paket sebelum menutup halaman.')
      }
    }
  }
}

const clearFormDraft = () => {
  if (typeof window !== 'undefined') window.sessionStorage.removeItem(draftStorageKey())
  hasSavedDraft.value = false
}

const updateFormDraft = (draft: BankPackage) => {
  formDraft.value = draft
  persistFormDraft()
}

const updateFormStep = (step: QuestionStep) => {
  formStep.value = step
  persistFormDraft()
}

const restoreFormDraft = () => {
  if (typeof window === 'undefined') return
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(draftStorageKey()) || 'null') as {
      draft?: BankPackage
      editing?: boolean
      selectedClass?: string
      selectedPkgId?: string | null
      step?: QuestionStep
    } | null
    if (!saved?.draft || saved.draft.grade !== props.grade || !Array.isArray(saved.draft.questions)) return

    formDraft.value = saved.draft
    isEditingForm.value = Boolean(saved.editing)
    selectedClass.value = saved.selectedClass || saved.draft.classroom
    selectedPkgId.value = saved.selectedPkgId || null
    formStep.value = ['PG', 'Isian', 'Esai', 'Interaktif'].includes(saved.step || '')
      ? saved.step as QuestionStep
      : 'PG'
    bankMode.value = 'form'
    emit('toast', 'Draf Bank Soal dipulihkan.')
  } catch {
    clearFormDraft()
  }
}

// Import modal state
const isImportModalOpen = ref(false)
const ujiBank = ref<{ id: string, judul: string } | null>(null)
// Status uji per bank (diuji X dari Y penguji). Galat/migrasi belum ada = label tidak tampil.
const statusUji = ref<Record<string, { penguji: number, sudah: number }> | null>(null)
const muatStatusUji = async () => {
  try { statusUji.value = await $fetch('/api/cbt-uji/status', { query: { source: props.source ?? 'cbt' } }) } catch { /* label disembunyikan */ }
}
onMounted(muatStatusUji)
watch(ujiBank, (v) => { if (!v) void muatStatusUji() })
const teksStatusUji = (id: string) => {
  if (!statusUji.value) return ''
  const s = statusUji.value[id]
  return s ? `Diuji ${s.sudah} dari ${s.penguji} penguji` : 'Belum ada penguji'
}
const kelasStatusUji = (id: string) => {
  const s = statusUji.value?.[id]
  if (!s) return 'bg-[#EFF2F7] text-[#475467]'
  return s.sudah >= s.penguji ? 'bg-[#ECFDF3] text-[#027A48]' : 'bg-[#FFFAEB] text-[#B54708]'
}
const importPreview = ref<WordBankPreview | null>(null)
const importError = ref('')
const isImporting = ref(false)
const importFileName = ref('')
// Paket tujuan otomatis: bank soal dengan kelas + mata pelajaran + nama bank yang sama (soal ditambahkan, bukan ditolak).
const importTargetFor = (classroom: string) => importPreview.value
  ? currentGradePackages.value.find(pkg => pkg.classroom === classroom && pkg.subject === importPreview.value!.subject
    && pkg.name.trim().toLowerCase() === (importPreview.value!.package.name || importPreview.value!.subject).trim().toLowerCase()) ?? null
  : null
const normalizeQuestionText = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
// Soal impor yang teksnya sama dengan soal yang sudah ada di paket tujuan (per kelas). Pilihan: lewati (bawaan) atau perbarui soal lama.
// Kunci pilihan = "kelas|id soal impor" karena soal yang sama bisa duplikat di beberapa kelas.
const importDuplicates = computed(() => {
  if (!importPreview.value) return []
  return importPreview.value.classrooms.flatMap(classroom => {
    const target = importTargetFor(classroom)
    if (!target) return []
    const existing = new Map(target.questions.map(q => [normalizeQuestionText(q.text), q]))
    return importPreview.value!.package.questions.flatMap(imported => {
      const old = existing.get(normalizeQuestionText(imported.text))
      return old ? [{ classroom, imported, old, key: `${classroom}|${imported.id}` }] : []
    })
  })
})
const duplicateUpdate = ref<Record<string, boolean>>({})
const expandedQuestions = ref<Record<string, boolean>>({})
const formatColorHex = (type: string) => (({ PG: '#1B5FD9', Isian: '#0E9384', Esai: '#6941C6', Interaktif: '#B54708' } as Record<string, string>)[type] || '#667085')
const toggleQuestion = (id: string) => { expandedQuestions.value = { ...expandedQuestions.value, [id]: !expandedQuestions.value[id] } }
const isQuestionOpen = (q: BankQuestionItem, idx: number) => expandedQuestions.value[q.id] ?? idx === 0
const plainQuestionText = (value = '') => value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const questionMeta = (q: BankQuestionItem) => q.type === 'Esai' ? (q.jawabanPasti ? 'Jawaban pasti' : 'Rubrik terisi') : `Kunci ${Array.isArray(q.key) ? q.key.join(', ') : q.key || '-'}`

const currentGradePackages = computed(() => {
  return packages.value.filter(p => p.grade === props.grade && cbtData.bolehKelolaBank(p.classId, p.subjectId, p))
})
const totalSoalBank = (pkg: BankPackage) => pkg.questions.length || pkg.questionCount || 0
const jumlahFormatBank = (pkg: BankPackage, fmt: string) => pkg.questions.length ? pkg.questions.filter(q => q.type === fmt).length : pkg.formatCounts?.[fmt] ?? 0
const storedFormatCount = computed(() => new Set(currentGradePackages.value.flatMap(pkg => pkg.questions.length ? pkg.questions.map(q => q.type) : Object.keys(pkg.formatCounts ?? {}).filter(fmt => (pkg.formatCounts?.[fmt] ?? 0) > 0))).size)

// Pilihan guru penyusun untuk Superadmin: seluruh master guru aktif; guru jenjang ini dan Yayasan di urutan atas.
const guruPenyusunOpsi = computed(() => [...cbtData.teachers.value]
  .sort((a, b) => Number(b.grade === props.grade || b.grade === 'Yayasan') - Number(a.grade === props.grade || a.grade === 'Yayasan') || a.name.localeCompare(b.name, 'id'))
  .map(item => item.name))

// Bank Produktif 1/2 (SMK): pilihan label sub mapel untuk soal di form.
const subMapelForm = (classroom: string, subject: string, bankTujuan?: BankPackage) => {
  const kelas = cbtData.classes.value.find(item => item.grade === props.grade && item.name === classroom)
  const mapel = cbtData.subjects.value.find(item => item.grade === props.grade && item.name === subject)
  const bank = bankTujuan ?? (formDraft.value?.id ? packages.value.find(item => item.id === formDraft.value!.id) : undefined)
  return cbtData.subMapelBank(kelas?.id, mapel?.id, bank)
}

const allClasses = computed(() => {
  return cbtData.classes.value.filter(item => item.grade === props.grade && cbtData.bolehKelolaBank(item.id)).map(item => item.name)
})

const allSubjects = computed(() => {
  const kelasBoleh = cbtData.classes.value.filter(item => item.grade === props.grade && cbtData.bolehKelolaBank(item.id))
  return cbtData.subjects.value
    .filter(item => item.grade === props.grade && kelasBoleh.some(kelas => cbtData.bolehKelolaBank(kelas.id, item.id)))
    .map(item => item.name)
})
const scheduledSubjectIds = (classId: string) => {
  const ids = new Set(cbtData.classSubjects.value.filter(item => item.class_id === classId).map(item => item.subject_id))
  for (const bank of currentGradePackages.value.filter(item => item.classId === classId)) {
    if (bank.subjectId) ids.add(bank.subjectId)
  }
  return ids
}
const isSubjectFallback = (classroom: string) => {
  const target = cbtData.classes.value.find(item => item.grade === props.grade && item.name === classroom)
  // Semua mapel hanya jadi cadangan untuk Superadmin; guru tidak boleh melihat mapel yang tidak ia ampu.
  return cbtData.adalahSuperadmin.value && !!target && scheduledSubjectIds(target.id).size === 0
}
const subjectsForClass = (classroom: string) => {
  const target = cbtData.classes.value.find(item => item.grade === props.grade && item.name === classroom)
  if (!target) return []
  // Superadmin bebas memilih mapel apa pun di kelas mana pun pada jenjang ini (trigger database 0067 membiarkannya).
  if (cbtData.adalahSuperadmin.value) return allSubjects.value
  const ids = scheduledSubjectIds(target.id)
  if (!ids.size) return allSubjects.value // kelas belum berjadwal: semua mapel jenjang (selama bank soal terbuka untuk semua guru)
  return cbtData.subjects.value.filter(item => item.grade === props.grade && ids.has(item.id) && cbtData.bolehKelolaBank(target.id, item.id)).map(item => item.name)
}


// Current subject packages in selected class
const subjectPackages = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  return currentGradePackages.value.filter(p => {
    const inCls = !selectedClass.value || p.classroom === selectedClass.value
    const matchQ = !q || [p.name, p.description, p.subject, p.classroom, p.code, p.teacherName].some(value => (value || '').toLowerCase().includes(q))
    return inCls && matchQ
  })
})

// Current selected package
const selectedPackage = computed(() => {
  return currentGradePackages.value.find(p => p.id === selectedPkgId.value) || null
})

// Filtered questions in package detail
const displayedQuestions = computed(() => {
  if (!selectedPackage.value) return []
  if (activeFormat.value === 'all') return selectedPackage.value.questions
  return selectedPackage.value.questions.filter(q => q.type === activeFormat.value)
})

// Actions

let bankLoadToken = 0
const muatIsiBank = async (pkgId: string): Promise<BankPackage | null> => {
  const token = ++bankLoadToken
  loadingBank.value = true
  detailError.value = ''
  try {
    const hasil = await cbtData.loadBankQuestions(pkgId)
    return token === bankLoadToken ? hasil : null
  } catch (err) {
    if (token === bankLoadToken) detailError.value = err instanceof Error ? err.message : 'Isi bank soal gagal dimuat.'
    throw err
  } finally {
    if (token === bankLoadToken) loadingBank.value = false
  }
}

const openPackageDetail = async (pkgId: string) => {
  if (!currentGradePackages.value.some(pkg => pkg.id === pkgId)) return
  bukaDetailBank(pkgId)
  activeFormat.value = 'all'
  try { await muatIsiBank(pkgId) } catch (err) { emit('toast', err instanceof Error ? err.message : 'Isi bank soal gagal dimuat.') }
}

const startCreatePackage = (preselectedClass?: string) => {
  // Draf yang belum disimpan tidak boleh tertimpa diam-diam oleh bank soal baru.
  if (hasSavedDraft.value && !confirm('Ada draf bank soal yang belum disimpan. Membuat bank soal baru akan menghapus draf itu. Lanjutkan?')) return
  const targetClass = preselectedClass || selectedClass.value || ''
  const targetSubject = ''
  formDraft.value = {
    id: `PKG-${Date.now()}`,
    code: `${targetSubject.slice(0, 3).toUpperCase()}-${targetClass.replace(/\s+/g, '')}`,
    name: '',
    description: '',
    minKata: 0,
    classroom: targetClass,
    subject: targetSubject,
    grade: props.grade,
    difficulty: 'Sedang',
    teacherName: cbtData.namaPenyusunSaya.value,
    updatedAt: 'Baru saja',
    hasInteractive: false,
    questions: [
      {
        id: `Q-${Date.now()}-1`,
        number: 1,
        type: 'PG',
        difficulty: 'Sedang',
        text: '',
        key: 'A',
        options: (props.grade === 'SMP' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E']).map(key => ({ key, text: '' }))
      }
    ]
  }
  isEditingForm.value = false
  formStep.value = 'PG'
  bankMode.value = 'form'
  persistFormDraft()
}

const startEditPackage = async (pkg: BankPackage) => {
  if (pkg.grade !== props.grade || loadingBank.value) return
  try {
    const penuh = (await muatIsiBank(pkg.id)) ?? pkg
    if (penuh.grade !== props.grade) return
    formDraft.value = JSON.parse(JSON.stringify(penuh))
    isEditingForm.value = true
    formStep.value = 'PG'
    bankMode.value = 'form'
    persistFormDraft()
  } catch (err) {
    emit('toast', err instanceof Error ? err.message : 'Isi bank soal gagal dimuat.')
  }
}

// Kisi-kisi AI: dibuat otomatis setelah bank disimpan (hanya bila masih kosong), atau dibuat ulang lewat tombol.
const detailTab = useQueryRef('bankTab', 'soal', ['soal', 'kisi'] as const)
const kisiStatus = ref<Record<string, 'memuat' | string>>({})
const muatKisiKisi = async (bankId: string, mode: 'otomatis' | 'ulang') => {
  if (kisiStatus.value[bankId] === 'memuat') return
  kisiStatus.value = { ...kisiStatus.value, [bankId]: 'memuat' }
  try {
    const hasil = await $fetch<{ kisiKisi: string, butir: ButirKisi[] }>('/api/cbt/kisi-kisi', { method: 'POST', body: { source: props.source ?? 'cbt', bankId, mode } })
    cbtData.bankPackages.value = cbtData.bankPackages.value.map(item => item.id === bankId ? { ...item, kisiKisi: hasil.kisiKisi, kisiButir: hasil.butir } : item)
    const { [bankId]: _, ...sisa } = kisiStatus.value
    kisiStatus.value = sisa
  } catch (error: any) {
    kisiStatus.value = { ...kisiStatus.value, [bankId]: error?.data?.statusMessage || error?.statusMessage || 'Kisi-kisi gagal dibuat.' }
  }
}
// Teks cerita ditampilkan sekali, di atas pertanyaan pertama dari cerita itu.
const awalCerita = (q: BankQuestionItem, idx: number) => !!q.storyGroup && displayedQuestions.value.findIndex(item => item.storyGroup === q.storyGroup) === idx

const handleSavePackage = async (updatedPkg: BankPackage) => {
  if (isSaving.value) return
  isSaving.value = true
  try {
    if (!subjectsForClass(updatedPkg.classroom).includes(updatedPkg.subject)) throw new Error('Mata pelajaran tidak tersedia pada kelas yang dipilih.')
    const updated = { ...updatedPkg, code: isEditingForm.value ? updatedPkg.code : `BANK-${props.grade}-${crypto.randomUUID().slice(0, 8).toUpperCase()}` }
    const savedId = await cbtData.saveBankPackage(updated, props.grade)
    selectedClass.value = updatedPkg.classroom
    bukaDetailBank(savedId)
    formDraft.value = null
    clearFormDraft()
    emit('toast', `Bank soal ${updatedPkg.name} berhasil disimpan.`)
    // Tidak ditunggu: detail langsung tampil dengan status "Kisi-kisi sedang dibuat…".
    if (!cbtData.bankPackages.value.find(item => item.id === savedId)?.kisiKisi) void muatKisiKisi(savedId, 'otomatis')
  } catch (saveError) {
    emit('toast', saveError instanceof Error ? saveError.message : 'Paket bank soal gagal disimpan.')
  } finally { isSaving.value = false }
}

const handleCancelForm = () => {
  clearFormDraft()
  formDraft.value = null
  bankMode.value = 'subjects'
}

const exportCsv = (pkg: BankPackage) => {
  // Blob (bukan data URI): tanda # dan karakter khusus di soal tidak memotong isi berkas.
  const { csv, fileName, gambarDilewati } = buildBankCsv(pkg)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(link.href)
  emit('toast', `File CSV paket ${pkg.subject} berhasil diunduh.${gambarDilewati ? ` ${gambarDilewati} gambar tertanam tidak ikut diekspor.` : ''}`)
}

const exportExcel = async (pkg: BankPackage) => {
  try {
    const namaSub = new Map(cbtData.subjects.value.map(item => [item.id, item.name]))
    const { blob, fileName, gambarDilewati } = await buildBankExcel(pkg, id => (id && namaSub.get(id)) || '')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(link.href)
    emit('toast', `File Excel paket ${pkg.subject} berhasil diunduh.${gambarDilewati ? ` ${gambarDilewati} gambar tertanam tidak ikut diekspor (hanya tautan gambar yang bisa masuk Excel).` : ''}`)
  } catch {
    emit('toast', 'File Excel gagal dibuat.')
  }
}

const deleteQuestion = async (qId: string) => {
  if (!selectedPackage.value) return
  if (confirm('Hapus butir soal ini dari paket?')) {
    const updated = structuredClone(selectedPackage.value)
    updated.questions = updated.questions.filter(q => q.id !== qId)
    updated.questions.forEach((q, i) => { q.number = i + 1 })
    await handleSavePackage(updated)
  }
}

// RBAC sub-modul Bank Soal (akun belum ditugaskan: aturan lama — terbuka, dibatasi kelas/mapel oleh bolehKelolaBank).
const bolehBuatBank = computed(() => cbtData.bolehAksi('bank', 'buat', true))
const bolehHapusBank = computed(() => cbtData.bolehAksi('bank', 'hapus', true))
const deletePackage = async (pkgId: string) => {
  if (confirm('Hapus seluruh paket bank soal ini?')) {
    try {
      await cbtData.deleteBankPackage(pkgId, props.grade)
      clearFormDraft()
      bankMode.value = 'subjects'
      emit('toast', 'Paket bank soal berhasil dihapus.')
    } catch (deleteError) {
      emit('toast', deleteError instanceof Error ? deleteError.message : 'Paket bank soal gagal dihapus.')
    }
  }
}

// Daftar bank jenjang aktif dimuat hanya saat tab ini dibuka (bukan saat portal dibuka).
const muatDaftarBank = () => { void cbtData.loadBanks(props.grade).catch((e: any) => emit('toast', e instanceof Error ? e.message : 'Daftar bank soal gagal dimuat.')) }
watch(() => props.grade, muatDaftarBank)

onMounted(() => {
  muatDaftarBank()
  try { hasSavedDraft.value = !!window.sessionStorage.getItem(draftStorageKey()) }
  catch { hasSavedDraft.value = false }
  // Muat ulang halaman tidak boleh menghilangkan soal yang sedang disusun: draf langsung dibuka kembali.
  if (hasSavedDraft.value) restoreFormDraft()
})

const downloadWordTemplate = (grade: GradeType) => {
  const link = document.createElement('a')
  link.href = `/templates/Template_Import_Bank_Soal_${grade}.docx`
  link.download = `Template_Import_Bank_Soal_${grade}.docx`
  link.click()
}

const downloadExcelTemplate = (grade: GradeType) => {
  const link = document.createElement('a')
  link.href = `/templates/Template_Import_Bank_Soal_${grade}.xlsx`
  link.download = `Template_Import_Bank_Soal_${grade}.xlsx`
  link.click()
}

// Produktif CBT hanya lewat Excel: bank per paket Produktif 1/2 dan tiap soal wajib berlabel sub mapel
// agar nilainya masuk ke penilaian sub mapel itu. Template Word tidak membawa label, jadi ditolak.
const isProduktifCbt = (subject: string) => props.grade === 'SMK' && (props.source ?? 'cbt') === 'cbt' && /^produktif\b/i.test(subject.trim())
const isPaketProduktif = (subject: string) => /^produktif\s*[12]$/i.test(subject.trim())

// Kolom "Sub Mapel" Excel dicocokkan persis ke pembagian sub mapel kelas tujuan. Soal impor tanpa isian hanya
// lolos bila pengimpor mengampu tepat satu sub mapel (otomatis berlabel itu); selain itu impor ditolak utuh
// sebelum ada yang tersimpan, supaya tidak ada soal Produktif tanpa label yang nilainya tidak terpecah.
const labelSubMapelImpor = (classroom: string, subject: string, questions: BankQuestionItem[], target?: BankPackage) => {
  const opsi = subMapelForm(classroom, subject, target)
  if (isPaketProduktif(subject) && !opsi.length) {
    throw new Error(`Pembagian sub mapel ${subject} kelas ${classroom} belum diatur. Atur dulu di Master Mapel, lalu impor ulang.`)
  }
  const milik = opsi.filter(item => item.milik)
  const tanpaLabel = questions.filter(q => !q.subMapelNama?.trim() && !q.subMapelId).length
  if (isPaketProduktif(subject) && tanpaLabel && milik.length !== 1) {
    throw new Error(`${tanpaLabel} soal ${subject} kelas ${classroom} belum berlabel sub mapel. Isi kolom "Sub Mapel" di template Excel persis seperti nama sub mapel pada pembagian kelas itu, lalu impor ulang.`)
  }
  return questions.map(({ subMapelNama, ...question }) => {
    if (!opsi.length) return question
    const nama = subMapelNama?.trim().toLowerCase()
    const cocok = nama ? opsi.find(item => item.name.trim().toLowerCase() === nama) : undefined
    if (nama && !cocok) throw new Error(`Sub mapel "${subMapelNama}" tidak ada di pembagian Produktif kelas ${classroom}. Tulis persis seperti nama sub mapel pada pembagian kelas itu.`)
    if (cocok && !cocok.milik) throw new Error(`Soal berlabel sub mapel "${cocok.name}" bukan sub mapel yang Anda ampu di kelas ${classroom}, jadi tidak dapat diimpor oleh akun ini.`)
    return { ...question, subMapelId: cocok?.id ?? question.subMapelId ?? (milik.length === 1 ? milik[0]!.id : undefined) }
  })
}

// Validasi impor Produktif sebelum pratinjau ditampilkan / sebelum kelas pertama disimpan.
const validasiImporProduktif = (preview: WordBankPreview, dariExcel: boolean) => {
  if (!isProduktifCbt(preview.subject)) return
  if (!dariExcel) throw new Error(`Bank soal ${preview.subject} wajib diimpor memakai template Excel agar tiap soal berlabel sub mapel. Template Word tidak membawa label sub mapel, jadi soal tidak akan masuk penilaian sub mapel.`)
  if (!isPaketProduktif(preview.subject)) throw new Error(`MATA_PELAJARAN "${preview.subject}" adalah mapel induk. Untuk bank soal Produktif isi MATA_PELAJARAN dengan "Produktif 1" atau "Produktif 2" dan isi kolom "Sub Mapel" tiap soal, agar nilainya masuk ke penilaian sub mapel.`)
  for (const classroom of preview.classrooms) {
    const target = importTargetFor(classroom) ?? undefined
    labelSubMapelImpor(classroom, preview.subject, preview.package.questions, target)
    const lamaTanpaLabel = target?.questions.filter(q => !q.subMapelId).length ?? 0
    if (lamaTanpaLabel) throw new Error(`Bank ${preview.subject} kelas ${classroom} masih punya ${lamaTanpaLabel} soal lama tanpa label sub mapel. Beri label dulu lewat Edit bank soal, baru impor soal baru.`)
  }
}

const readImportFile = async (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  importPreview.value = null
  importError.value = ''
  importFileName.value = file?.name || ''
  if (!file) return
  try {
    const dariExcel = file.name.toLowerCase().endsWith('.xlsx')
    const preview = dariExcel
      ? await readExcelBankTemplate(file, props.grade, allClasses.value, allSubjects.value)
      : await readWordBankTemplate(file, props.grade, allClasses.value, allSubjects.value)
    const targetIds = preview.classrooms.map(c => importTargetFor(c)?.id).filter((id): id is string => !!id)
    if (targetIds.length) await Promise.all(targetIds.map(id => cbtData.loadBankQuestions(id)))
    validasiImporProduktif(preview, dariExcel)
    importPreview.value = preview
  } catch (error) {
    importError.value = pesanKelasDiluarPenugasan(error) ?? (error instanceof Error ? error.message : 'Dokumen Word tidak dapat dibaca.')
  }
}

// Guru hanya melihat kelas yang ia ampu. Bila kelas di template ada di Manajemen Kelas tetapi bukan penugasannya,
// pesannya harus jelas (bukan "tidak ditemukan", yang menyesatkan).
const pesanKelasDiluarPenugasan = (error: unknown): string | null => {
  const isian = error instanceof Error ? /^KELAS "(.*)" pada template tidak ditemukan/.exec(error.message)?.[1] : undefined
  if (isian === undefined) return null
  const semua = cbtData.classes.value.filter(item => item.grade === props.grade).map(item => item.name)
  const ada = cocokKelas(isian, semua)
  if (!ada) return null
  const saya = useRbac().state.value.subjekSaya
  const punyaJadwal = !!saya && cbtData.classSubjects.value.some(item => item.teacher_id && String(item.teacher_id) === saya)
  return punyaJadwal
    ? `Kelas "${ada}" ada di Manajemen Kelas, tetapi bukan kelas yang kamu ampu (tidak ada di jadwal pelajaranmu). Hubungi admin untuk penugasan jadwal.`
    : `Kelas "${ada}" ada di Manajemen Kelas, tetapi akunmu belum memiliki jadwal mengajar atau belum tertaut ke data guru. Hubungi admin.`
}

const closeImport = () => {
  isImportModalOpen.value = false
  importPreview.value = null
  importError.value = ''
  importFileName.value = ''
  duplicateUpdate.value = {}
}

const confirmImport = async () => {
  if (!importPreview.value || isImporting.value) return
  isImporting.value = true
  try {
    const preview = importPreview.value
    for (const classroom of preview.classrooms) {
      if (!subjectsForClass(classroom).includes(preview.subject)) throw new Error(`Anda tidak mengampu ${preview.subject} di kelas ${classroom}, jadi soal tidak dapat diunggah ke sana. Hubungi admin bila jadwal mengajar Anda belum benar.`)
    }
    validasiImporProduktif(preview, true)
    // Satu paket per kelas. Soal diklon per kelas karena saveBankPackage mengisi id baru pada objek soalnya.
    const gagal: string[] = []
    const ringkas: string[] = []
    let savedFirst = ''
    for (const [index, classroom] of preview.classrooms.entries()) {
      try {
        let target = importTargetFor(classroom)
        let updated: BankPackage
        if (target) {
          target = (await cbtData.loadBankQuestions(target.id)) ?? target
          const duplicateByImported = new Map(importDuplicates.value.filter(item => item.classroom === classroom).map(item => [item.imported.id, item]))
          const replaced = new Map<string, BankQuestionItem>()
          const added: BankQuestionItem[] = []
          for (const question of labelSubMapelImpor(classroom, preview.subject, preview.package.questions, target)) {
            const duplicate = duplicateByImported.get(question.id)
            if (!duplicate) added.push({ ...question })
            else if (duplicateUpdate.value[duplicate.key]) replaced.set(duplicate.old.id, { ...question, id: duplicate.old.id })
          }
          const merged = [...target.questions.map(q => replaced.get(q.id) ?? q), ...added]
          if (merged.length > 100) throw new Error(`paket sudah berisi ${target.questions.length} soal; tambahan ${added.length} soal melebihi batas 100 soal per paket.`)
          updated = { ...target, hasInteractive: merged.some(q => q.type === 'Interaktif'), questions: merged.map((q, i) => ({ ...q, number: i + 1 })) }
          ringkas.push(`${classroom}: ${added.length} ditambahkan, ${replaced.size} diperbarui`)
        } else {
          // Penyusun dari berkas hanya dipakai Superadmin; guru selalu atas nama akunnya (dipaksa juga di saveBankPackage).
          updated = { ...preview.package, id: `${preview.package.id}-${index}`, code: `${preview.package.code}-${index + 1}`, classroom, questions: labelSubMapelImpor(classroom, preview.subject, preview.package.questions) }
          ringkas.push(`${classroom}: paket baru`)
        }
        const savedId = await cbtData.saveBankPackage(updated, props.grade)
        savedFirst ||= savedId
      } catch (error) {
        gagal.push(`${classroom}: ${error instanceof Error ? error.message : 'gagal disimpan.'}`)
        ringkas.pop()
      }
    }
    if (savedFirst) {
      selectedClass.value = preview.classrooms.find(classroom => !gagal.some(item => item.startsWith(`${classroom}:`))) ?? preview.classroom
      activeFormat.value = 'all'
      if (preview.classrooms.length === 1) bukaDetailBank(savedFirst)
      else bankMode.value = 'subjects'
      emit('toast', `${preview.questionCount} butir soal masuk ke Bank Soal (${ringkas.join('; ')}).`)
    }
    if (gagal.length) {
      importError.value = `Gagal disimpan - ${gagal.join(' | ')}`
      return
    }
    closeImport()
  } catch (error) {
    importError.value = error instanceof Error ? error.message : 'Bank soal gagal disimpan.'
  } finally {
    isImporting.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- VIEW 4: FULL-PAGE PACKAGE BUILDER (vbt-v4) -->
    <div v-if="bankMode === 'form' && formDraft">
      <CbtV2BankForm
        :pkg="formDraft"
        :saving="isSaving"
        :editing="isEditingForm"
        :grade="grade"
        :source="source ?? 'cbt'"
        :class-options="allClasses"
        :subject-options="subjectsForClass(formDraft.classroom)"
        :subject-fallback="isSubjectFallback(formDraft.classroom)"
        :lock-teacher="!cbtData.adalahSuperadmin.value"
        :teacher-options="guruPenyusunOpsi"
        :self-name="cbtData.namaPenyusunSaya.value"
        :initial-step="formStep"
        :sub-mapel-of="subMapelForm"
        @save="handleSavePackage"
        @cancel="handleCancelForm"
        @update-draft="updateFormDraft"
        @update-step="updateFormStep"
        @toast="(m) => emit('toast', m)"
      />
    </div>


    <!-- VIEW 2: SUBJECTS LIST -->
    <div v-else-if="bankMode === 'subjects'" class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-1">
        <div>
          <h2 class="text-lg font-semibold text-[#101828]">
            {{ bankLabel }}
          </h2>
          <p class="text-xs text-[#667085] mt-0.5">
            {{ currentGradePackages.length }} bank soal · {{ currentGradePackages.reduce((total, pkg) => total + totalSoalBank(pkg), 0) }} soal tersimpan · {{ storedFormatCount || '-' }} format · {{ grade }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
        <CbtV2BankRekap
          v-if="cbtData.adalahSuperadmin.value"
          :grade="grade"
          :source="source ?? 'cbt'"
          :packages="currentGradePackages"
          :classes="cbtData.classes.value"
          :subjects="cbtData.subjects.value"
          :teachers="cbtData.teachers.value"
          :class-subjects="cbtData.classSubjects.value"
          @toast="(m) => emit('toast', m)"
        />
        <button v-if="hasSavedDraft" type="button" class="min-h-11 rounded-xl border px-3 text-xs font-bold text-[#344054]" @click="restoreFormDraft">Lanjutkan draf</button>
        <button v-if="bolehBuatBank" type="button" class="min-h-11 rounded-xl border border-[#E7EBF2] bg-white px-3 text-xs font-bold text-[#344054]" @click="isImportModalOpen = true">Impor Word / Excel</button>
        <button v-if="bolehBuatBank"
          type="button"
          class="px-4 py-2.5 rounded-full bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-semibold transition shadow-sm inline-flex items-center gap-1.5"
          @click="startCreatePackage(selectedClass)"
        >
          <AdminV2Icon name="plus" :size="14" />
          <span>Buat Bank Soal</span>
        </button>
        </div>
      </div>

      <CbtV2BankAlertGuru v-if="!cbtData.adalahSuperadmin.value" />
      <!-- Search Toolstrip -->
      <div class="flex flex-col gap-3 sm:flex-row">
      <div class="relative w-full">
        <AdminV2Icon name="search" :size="15" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#98A2B3]" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari nama bank, bab, mata pelajaran, kelas, atau penyusun"
          class="w-full bg-white border border-[#E7EBF2] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#101828] outline-none shadow-xs"
        >
      </div>
      <select v-model="selectedClass" aria-label="Filter kelas bank soal" class="min-h-11 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 text-sm sm:w-56"><option value="">Semua kelas {{ grade }}</option><option v-for="cls in allClasses" :key="cls" :value="cls">{{ cls }}</option></select>
      </div>

      <!-- Table of Packages -->
      <div v-if="subjectPackages.length" class="space-y-3 md:hidden">
        <article
          v-for="p in subjectPackages"
          :key="p.id"
          class="rounded-2xl border border-[#E7EBF2] bg-white p-4 space-y-3"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-[#101828] break-words">{{ p.name }}</h3>
              <p class="mt-0.5 text-xs text-[#667085]">{{ p.subject }} · {{ p.classroom }} · {{ p.updatedAt }}</p>
              <p v-if="p.description" class="mt-0.5 text-xs text-[#344054] break-words">{{ p.description }}</p>
              <span v-if="teksStatusUji(p.id)" class="mt-1.5 inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold" :class="kelasStatusUji(p.id)">{{ teksStatusUji(p.id) }}</span>
            </div>
            <span class="shrink-0 rounded-lg bg-[#EFF2F7] px-2 py-1 text-[11px] font-bold text-[#344054]">{{ totalSoalBank(p) }} soal</span>
          </div>

          <p class="text-xs text-[#667085]">Guru penyusun: <strong class="text-[#344054]">{{ p.teacherName }}</strong></p>

          <div class="flex flex-wrap gap-x-3 gap-y-1.5">
            <span
              v-for="t in ['PG', 'Isian', 'Esai', 'Interaktif'].filter(fmt => jumlahFormatBank(p, fmt) > 0)"
              :key="t"
              class="inline-flex items-center gap-1.5 text-[11px] text-[#344054]"
            >
              <span class="h-1.5 w-1.5 rounded-full" :style="{ background: formatColorHex(t) }" />
              {{ jumlahFormatBank(p, t) }} {{ t }}
            </span>
          </div>

          <div class="grid grid-cols-3 gap-2 border-t border-[#E7EBF2] pt-3">
            <button
              type="button"
              class="min-h-11 rounded-xl border border-[#E7EBF2] px-3 text-xs font-bold text-[#344054] active:bg-[#F3F5F9]"
              @click="startEditPackage(p)"
            >
              Ubah
            </button>
            <button
              type="button"
              class="min-h-11 rounded-xl bg-[#E8F0FE] px-3 text-xs font-bold text-[#0A2A5C] active:bg-[#D6E6FF]"
              @click="openPackageDetail(p.id)"
            >
              Lihat
            </button>
            <button v-if="bolehHapusBank && cbtData.aksesPenuhBank(p)" type="button" class="min-h-11 rounded-xl border border-[#F8D3CE] px-3 text-xs font-bold text-[#B42318]" @click="deletePackage(p.id)">Hapus</button>
            <button type="button" class="col-span-3 min-h-11 rounded-xl border border-[#E7EBF2] px-3 text-xs font-bold text-[#344054] active:bg-[#F3F5F9]" @click="ujiBank = { id: p.id, judul: `${p.name} - ${p.subject} (${p.classroom})` }">Uji Bank Soal</button>
          </div>
        </article>
      </div>
      <div v-else class="md:hidden rounded-2xl border border-[#E7EBF2] bg-white p-6 text-center text-sm text-[#667085]">
        {{ cbtData.bankLoading.value ? 'Memuat bank soal…' : currentGradePackages.length ? 'Tidak ada bank soal sesuai pencarian.' : `Belum ada bank soal ${grade}. Klik Buat Bank Soal untuk mulai menyusun.` }}
      </div>

      <section class="hidden md:block bg-white border border-[#E7EBF2] rounded-2xl overflow-hidden shadow-xs">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs min-w-[700px]">
            <thead class="bg-[#FAFBFC] border-b border-[#E7EBF2] text-[10px] uppercase font-semibold text-[#667085] tracking-wider">
              <tr>
                <th class="py-3 px-4">Bank Soal</th>
                <th class="py-3 px-4">Guru Penyusun</th>
                <th class="py-3 px-4">Komposisi Format</th>
                <th class="py-3 px-4">Kesulitan</th>
                <th class="py-3 px-4">Total Soal</th>
                <th class="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#EFF2F7]">
              <tr v-for="p in subjectPackages" :key="p.id" class="hover:bg-[#FAFCFF] transition">
                <td class="py-3 px-4">
                  <strong class="block text-xs font-bold text-[#101828]">{{ p.name }}</strong>
                  <span class="block text-[11px] text-[#667085]">{{ p.subject }} · {{ p.classroom }} · {{ p.updatedAt }}</span>
                  <span v-if="p.description" class="block text-[11px] text-[#344054]">{{ p.description }}</span>
                  <span v-if="teksStatusUji(p.id)" class="mt-1 inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold" :class="kelasStatusUji(p.id)">{{ teksStatusUji(p.id) }}</span>
                </td>
                <td class="py-3 px-4 font-semibold text-[#344054]">{{ p.teacherName }}</td>
                <td class="py-3 px-4">
                  <div class="flex items-center gap-x-3 gap-y-1 flex-wrap">
                    <span
                      v-for="t in ['PG', 'Isian', 'Esai', 'Interaktif'].filter(fmt => jumlahFormatBank(p, fmt) > 0)"
                      :key="t"
                      class="inline-flex items-center gap-1.5 text-[11px] text-[#344054]"
                    >
                      <span class="h-1.5 w-1.5 rounded-full" :style="{ background: formatColorHex(t) }" />
                      {{ jumlahFormatBank(p, t) }} {{ t }}
                    </span>
                  </div>
                </td>
                <td class="py-3 px-4">
                  <span class="text-xs text-[#667085]">{{ p.difficulty }}</span>
                </td>
                <td class="py-3 px-4 font-mono font-semibold">{{ totalSoalBank(p) }}</td>
                <td class="py-3 px-4 text-right whitespace-nowrap">
                  <div class="inline-flex gap-1.5">
                    <button
                      type="button"
                      class="px-3 py-1.5 rounded-xl border border-[#E7EBF2] text-xs font-bold hover:bg-[#F3F5F9] transition"
                      @click="startEditPackage(p)"
                    >
                      Ubah
                    </button>
                    <button v-if="bolehHapusBank && cbtData.aksesPenuhBank(p)" type="button" class="min-h-11 px-3 text-xs font-bold text-[#B42318]" @click="deletePackage(p.id)">Hapus</button>
                    <button type="button" class="min-h-11 px-3 text-xs font-bold text-[#344054] hover:underline" @click="ujiBank = { id: p.id, judul: `${p.name} - ${p.subject} (${p.classroom})` }">Uji Bank Soal</button>
                    <button
                      type="button"
                      class="px-3 py-1.5 text-xs font-bold text-[#1B5FD9] hover:underline inline-flex items-center gap-1"
                      @click="openPackageDetail(p.id)"
                    >
                      <span>Lihat Soal</span>
                      <AdminV2Icon name="arrow-right" :size="12" />
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!subjectPackages.length">
                <td colspan="6" class="py-8 text-center text-xs text-[#667085]">
                  {{ cbtData.bankLoading.value ? 'Memuat bank soal…' : currentGradePackages.length ? 'Tidak ada bank soal sesuai pencarian.' : `Belum ada bank soal ${grade}. Klik Buat Bank Soal untuk mulai menyusun.` }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="p-3 border-t border-[#E7EBF2] bg-[#FAFBFC] text-xs text-[#667085]">
          Menampilkan {{ subjectPackages.length }} bank soal {{ grade }}{{ selectedClass ? ` · ${selectedClass}` : '' }}.
        </div>
      </section>
    </div>

    <!-- VIEW 3: PACKAGE DETAIL -->
    <div v-else-if="bankMode === 'detail' && selectedPackage" class="space-y-4">
      <button
        type="button"
        class="text-xs font-bold text-[#667085] hover:text-[#101828] inline-flex items-center gap-1.5 transition"
        @click="bankMode = 'subjects'"
      >
        <AdminV2Icon name="back" :size="12" />
        <span>Kembali ke daftar bank soal</span>
      </button>

      <!-- Head & Actions -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-1">
        <div>
          <h2 class="text-lg font-semibold text-[#101828] break-words">
            {{ selectedPackage.name }}
          </h2>
          <p class="text-xs text-[#667085] mt-0.5">
            {{ selectedPackage.subject }} · {{ selectedPackage.classroom }}{{ selectedPackage.description ? ` · ${selectedPackage.description}` : '' }}
          </p>
          <p class="text-xs text-[#667085] mt-0.5">
            Penyusun: {{ selectedPackage.teacherName }} · {{ totalSoalBank(selectedPackage) }} butir soal · {{ selectedPackage.code }}
          </p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            :disabled="loadingBank"
            class="px-3.5 py-2 rounded-full border border-[#E7EBF2] text-xs font-semibold hover:bg-[#F3F5F9] disabled:opacity-50 inline-flex items-center gap-1.5 transition"
            @click="exportCsv(selectedPackage)"
          >
            <AdminV2Icon name="download" :size="14" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            :disabled="loadingBank"
            class="px-3.5 py-2 rounded-full border border-[#E7EBF2] text-xs font-semibold hover:bg-[#F3F5F9] disabled:opacity-50 inline-flex items-center gap-1.5 transition"
            @click="exportExcel(selectedPackage)"
          >
            <AdminV2Icon name="download" :size="14" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            :disabled="loadingBank"
            class="px-4 py-2 rounded-full bg-[#101828] hover:bg-[#1E293B] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            @click="startEditPackage(selectedPackage)"
          >
            <span>Edit Paket Lengkap</span>
          </button>
          <button v-if="bolehHapusBank && cbtData.aksesPenuhBank(selectedPackage)"
            type="button"
            class="px-3.5 py-2 rounded-full border border-[#F8D3CE] text-[#C43232] hover:bg-[#FDECEA] text-xs font-semibold transition"
            @click="deletePackage(selectedPackage.id)"
          >
            Hapus Paket
          </button>
        </div>
      </div>

      <!-- Tab separasi: CRUD bank & soal | Kisi-Kisi Bloom -->
      <div class="flex gap-1 rounded-xl bg-[#EDF1F7] p-1" role="tablist" aria-label="Bagian bank soal">
        <button type="button" role="tab" :aria-selected="detailTab === 'soal'" class="flex-1 min-h-11 px-3 rounded-[10px] text-xs font-bold transition" :class="detailTab === 'soal' ? 'bg-white text-[#0A2A5C] shadow-sm' : 'text-[#667085]'" @click="detailTab = 'soal'">Bank Soal &amp; Soal <span class="font-semibold" :class="detailTab === 'soal' ? 'text-[#1B5FD9]' : 'text-[#98A2B3]'">{{ totalSoalBank(selectedPackage) }} soal</span></button>
        <button type="button" role="tab" :aria-selected="detailTab === 'kisi'" class="flex-1 min-h-11 px-3 rounded-[10px] text-xs font-bold transition" :class="detailTab === 'kisi' ? 'bg-white text-[#0A2A5C] shadow-sm' : 'text-[#667085]'" @click="detailTab = 'kisi'">Kisi-Kisi Bloom <span class="font-semibold" :class="detailTab === 'kisi' ? 'text-[#1B5FD9]' : 'text-[#98A2B3]'">{{ (selectedPackage.kisiButir ?? []).length }} butir</span></button>
      </div>

      <CbtV2BankKisi v-if="detailTab === 'kisi'" :key="selectedPackage.id" :pkg="selectedPackage" :source="props.source ?? 'cbt'" :status="kisiStatus[selectedPackage.id]" @generate="muatKisiKisi(selectedPackage.id, $event)" @toast="emit('toast', $event)" />

      <!-- Format Filter Bar -->
      <div v-show="detailTab === 'soal'" class="bg-white border border-[#E7EBF2] rounded-xl p-2.5 shadow-xs overflow-x-auto">
        <div class="flex items-center gap-1 text-xs font-bold min-w-max">
          <button
            v-for="fmt in (['all', 'PG', 'Isian', 'Esai', 'Interaktif'] as const).filter(f => f !== 'Isian' || selectedPackage.questions.some(q => q.type === 'Isian'))"
            :key="fmt"
            type="button"
            class="px-3 py-1.5 rounded-lg transition"
            :class="activeFormat === fmt ? 'bg-[#1B5FD9] text-white' : 'text-[#667085] hover:bg-[#EFF2F7]'"
            @click="activeFormat = fmt"
          >
            {{ fmt === 'all' ? `Semua Format (${selectedPackage.questions.length})` : `${fmt} (${selectedPackage.questions.filter(q => q.type === fmt).length})` }}
          </button>
        </div>
      </div>

      <!-- Questions List -->
      <div v-if="detailTab === 'soal' && loadingBank" class="bg-white border border-[#E7EBF2] rounded-2xl p-8 text-center text-xs font-semibold text-[#667085]">
        Memuat butir soal bank ini…
      </div>
      <div v-else-if="detailTab === 'soal' && detailError" class="bg-[#FFF8F7] border border-[#F5C6C0] rounded-2xl p-6 text-center text-xs font-semibold text-[#B42318] space-y-2">
        <p>{{ detailError }}</p>
        <button type="button" class="min-h-10 px-4 rounded-xl bg-white border border-[#F5C6C0] text-xs font-bold" @click="openPackageDetail(selectedPackage.id)">Coba Lagi</button>
      </div>
      <div v-else-if="detailTab === 'soal' && displayedQuestions.length" class="space-y-2">
        <article
          v-for="(q, qIdx) in displayedQuestions"
          :key="q.id"
          class="bg-white border rounded-xl overflow-hidden transition-colors"
          :class="isQuestionOpen(q, qIdx) ? 'border-[#B9C4D6]' : 'border-[#E7EBF2] hover:border-[#CBD5E3]'"
        >
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-3 text-left"
            @click="toggleQuestion(q.id)"
          >
            <span class="text-[11px] text-[#98A2B3] tabular-nums">#{{ qIdx + 1 }}</span>
            <span class="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" :style="{ color: formatColorHex(q.type) }">
              <span class="h-1.5 w-1.5 rounded-full" :style="{ background: formatColorHex(q.type) }" />
              {{ q.type === 'PG' && q.isMultiSelect ? 'PG Kompleks' : q.type }}
            </span>
            <span v-if="q.storyGroup" class="shrink-0 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-bold text-[#1B5FD9]">Cerita</span>
            <span class="min-w-0 flex-1 truncate text-[13px] text-[#101828]">{{ plainQuestionText(q.text) }}</span>
            <span class="hidden shrink-0 text-[11px] text-[#98A2B3] md:block">{{ q.difficulty }} - {{ questionMeta(q) }}</span>
            <span class="shrink-0 text-[11px] text-[#98A2B3] transition-transform" :class="isQuestionOpen(q, qIdx) ? 'rotate-180' : ''">&#9662;</span>
          </button>

          <div v-if="isQuestionOpen(q, qIdx)" class="space-y-3 px-4 pb-4 md:pl-[52px]">
            <div
              v-if="awalCerita(q, qIdx) && q.storyText"
              class="overflow-x-auto rounded-lg border border-[#B9D1F9] bg-[#F6F9FF] p-3 text-xs leading-relaxed text-[#101828]"
              :dir="isArabicText(q.storyText) ? 'rtl' : 'ltr'"
            >
              <b class="mb-1 block text-[11px] uppercase tracking-wide text-[#1B5FD9]">Teks cerita</b>
              <span v-html="renderKaTeXHtml(q.storyText)" />
            </div>
            <!-- Question Text -->
            <div
              class="block overflow-x-auto text-xs sm:text-sm font-medium text-[#101828] leading-relaxed"
              :dir="q.isRtl || isArabicText(q.text) ? 'rtl' : 'ltr'"
              v-html="renderKaTeXHtml(q.text)"
            />
            <img
              v-if="q.imageUrl"
              :src="q.imageUrl"
              alt="Gambar pendukung soal"
              class="max-h-64 rounded-xl border border-[#E7EBF2] object-contain"
            >

            <!-- Options preview with correct highlight -->
            <div v-if="(q.type === 'PG' || q.type === 'Interaktif') && q.options" class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <span
                v-for="opt in q.options"
                :key="opt.key"
                class="p-2.5 rounded-lg border"
                :class="Array.isArray(q.key) ? q.key.includes(opt.key) ? 'bg-[#E7F8F0] border-[#BDE7D0] text-[#087C52] font-semibold' : 'bg-[#FAFBFC] border-[#E7EBF2] text-[#344054]' : q.key === opt.key ? 'bg-[#E7F8F0] border-[#BDE7D0] text-[#087C52] font-semibold' : 'bg-[#FAFBFC] border-[#E7EBF2] text-[#344054]'"
              >
                <b>{{ opt.key }}.</b>
                <span class="overflow-x-auto" :dir="isArabicText(opt.text) ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(opt.text)" />
              </span>
            </div>

            <div v-if="q.type === 'Esai' && q.jawabanPasti" class="p-2.5 rounded-lg bg-[#E7F8F0] border border-[#BDE7D0] text-xs text-[#087C52]">
              <b>Jawaban pasti (dinilai otomatis): </b><span class="font-semibold">{{ q.jawabanPasti }}</span>
            </div>

            <!-- Answer / Rubric Box -->
            <div class="p-2.5 rounded-lg bg-[#EFF2F7] text-xs text-[#344054]">
              <b class="text-[#101828]">{{ q.type === 'Esai' ? 'Rubrik: ' : q.type === 'Interaktif' ? 'Media & Kunci: ' : 'Kunci: ' }}</b>
              <span v-if="q.type === 'Esai'" class="overflow-x-auto" v-html="renderKaTeXHtml(q.rubric || '-')" />
              <span v-else>{{ q.type === 'Interaktif' && q.mediaUrl ? `${q.mediaType === 'audio' ? 'Audio' : 'Video'} - ${q.mediaUrl} - ` : '' }}{{ q.rubric || (Array.isArray(q.key) ? q.key.join(', ') : q.key) || '-' }}</span>
              <img v-if="q.type === 'Esai' && q.rubricImageUrl" :src="q.rubricImageUrl" alt="Gambar rubrik penilaian" class="mt-2 max-h-64 rounded-lg border border-[#E7EBF2] object-contain">
            </div>

            <div class="flex gap-1.5">
              <button
                type="button"
                class="px-2.5 py-1 rounded-lg text-xs font-medium text-[#667085] hover:bg-[#EFF2F7] hover:text-[#101828]"
                @click="startEditPackage(selectedPackage)"
              >
                Edit Soal
              </button>
              <button
                type="button"
                class="px-2.5 py-1 rounded-lg text-xs font-medium text-[#C43232] hover:bg-[#FDECEA]"
                @click="deleteQuestion(q.id)"
              >
                Hapus
              </button>
            </div>
          </div>
        </article>
      </div>
      <div v-else-if="detailTab === 'soal'" class="bg-white border border-[#E7EBF2] rounded-2xl p-8 text-center text-xs text-[#667085]">
        Belum ada butir soal pada format ini.
      </div>
    </div>

    <CbtV2UjiBank v-if="ujiBank" :source="source ?? 'cbt'" :bank-id="ujiBank.id" :judul="ujiBank.judul" @close="ujiBank = null" @toast="(m) => emit('toast', m)" />

    <!-- IMPORT BANK SOAL MODAL (vbt-v4) -->
    <Teleport to="body">
      <div
        v-if="isImportModalOpen"
        class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <!-- Kartu dibatasi tinggi layar: kepala & kaki tetap terlihat, hanya isi (body) yang di-scroll -->
        <div class="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E7EBF2] bg-white shadow-2xl">
          <!-- Head -->
          <div class="shrink-0 p-5 border-b border-[#E7EBF2] flex items-center justify-between">
            <div>
              <h3 class="text-base font-semibold text-[#101828]">Impor {{ bankLabel }}</h3>
              <p class="text-xs text-[#667085] mt-0.5">Unggah template Word .docx atau Excel .xlsx lalu konfirmasi metadata yang terdeteksi.</p>
            </div>
            <button
              type="button"
              aria-label="Tutup dialog import"
              class="w-8 h-8 rounded-lg hover:bg-[#EFF2F7] flex items-center justify-center text-[#667085]"
              @click="closeImport"
            >
              <AdminV2Icon name="x" :size="16" />
            </button>
          </div>

          <!-- Body -->
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 space-y-4 text-xs">
            <div class="p-3.5 rounded-xl bg-[#E8F0FE] text-[#0A2A5C] flex items-start gap-2.5 font-semibold">
              <AdminV2Icon name="book" :size="16" class="mt-0.5 shrink-0" />
              <span>Gunakan template resmi agar metadata kelas dan mata pelajaran dapat terdeteksi otomatis sebelum disimpan.</span>
            </div>

            <div class="rounded-xl border border-[#E7EBF2] bg-[#FAFBFC] p-3">
              <p class="font-semibold text-[#344054]">Template sesuai jenjang aktif: {{ props.grade }}</p>
              <p class="mt-1 text-[11px] leading-relaxed text-[#667085]">PG SMP berisi 4 pilihan A-D. PG SMK berisi 5 pilihan A-E. Template juga memuat Esai serta soal Interaktif (Video YouTube dan Audio). Rumus ditulis di antara tanda $ ... $ atau $$ ... $$. Kolom KELAS boleh diisi lebih dari satu kelas, dipisah koma (contoh: 7.2, 8.1, 7.3); satu bank soal dibuat untuk tiap kelas. Bila bank soal untuk kelas dan mata pelajaran yang sama sudah ada, soal ditambahkan ke bank soal tersebut. <span v-if="props.grade === 'SMK'">Khusus Produktif wajib template Excel: MATA_PELAJARAN di Metadata diisi Produktif 1 atau Produktif 2, dan kolom Sub Mapel di sheet Data Soal (per baris soal, bukan di Metadata) wajib diisi persis nama sub mapel pada pembagian kelas; impor Word untuk Produktif ditolak.</span></p>
              <button type="button" class="mt-2 min-h-10 rounded-lg bg-white px-3 font-semibold text-[#1B5FD9] ring-1 ring-[#B9D1F9] hover:bg-[#E8F0FE]" @click="downloadWordTemplate(props.grade)">
                Unduh Template Word {{ props.grade }}
              </button>
              <button type="button" class="mt-2 ml-2 min-h-10 rounded-lg bg-white px-3 font-semibold text-[#1B5FD9] ring-1 ring-[#B9D1F9] hover:bg-[#E8F0FE]" @click="downloadExcelTemplate(props.grade)">
                Unduh Template Excel {{ props.grade }}
              </button>
            </div>

            <div>
              <label class="block font-semibold text-[#344054] mb-1.5">Unggah Template Bank Soal</label>
              <input
                type="file"
                accept=".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-[#F9FAFC] outline-none focus:border-[#1B5FD9]"
                @change="readImportFile"
              >
              <p v-if="importFileName" class="mt-1.5 text-[11px] text-[#667085]">Dokumen: {{ importFileName }}</p>
            </div>

            <div v-if="importPreview" class="rounded-xl border border-[#B9D1F9] bg-[#F6F9FF] p-3 text-[#0A2A5C]">
              <p class="font-semibold">Data terdeteksi. Periksa sebelum disimpan.</p>
              <dl class="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                <div><dt class="text-[#667085]">Jenjang</dt><dd class="font-semibold">{{ importPreview.package.grade }}</dd></div>
                <div><dt class="text-[#667085]">Kelas</dt><dd class="font-semibold">{{ importPreview.classrooms.join(', ') }}</dd></div>
                <div><dt class="text-[#667085]">Mata pelajaran</dt><dd class="font-semibold">{{ importPreview.subject }}</dd></div>
                <div class="col-span-2"><dt class="text-[#667085]">Nama bank soal</dt><dd class="font-semibold break-words">{{ importPreview.package.name }}</dd></div>
                <div><dt class="text-[#667085]">Butir soal</dt><dd class="font-semibold">{{ importPreview.questionCount }} butir</dd></div>
              </dl>
              <p class="mt-3 border-t border-[#D6E4FA] pt-2.5 text-[11px] font-semibold">
                <template v-for="classroom in importPreview.classrooms" :key="classroom">
                  <span class="block">{{ importTargetFor(classroom) ? `${classroom}: bank soal "${importPreview.package.name}" sudah ada (${totalSoalBank(importTargetFor(classroom)!)} soal), soal dari file ditambahkan. Maksimum 100 soal per paket.` : `${classroom}: bank soal belum ada, paket baru akan dibuat.` }}</span>
                </template>
              </p>
              <div v-if="importDuplicates.length" class="mt-3 rounded-lg border border-[#F5D08A] bg-[#FFF8E6] p-2.5" role="alert">
                <p class="font-semibold text-[#7A4A03]">{{ importDuplicates.length }} soal terindikasi duplikat dengan soal yang sudah ada. Soal duplikat dilewati kecuali Anda memilih memperbaruinya.</p>
                <ul class="mt-1.5 space-y-1.5">
                  <li v-for="item in importDuplicates" :key="item.key" class="rounded-md bg-white p-2 text-[11px] text-[#344054]">
                    <span class="block truncate font-semibold">{{ item.imported.text }}</span>
                    <span v-if="importPreview.classrooms.length > 1" class="block text-[#667085]">Kelas {{ item.classroom }}</span>
                    <label class="mt-1 flex min-h-8 cursor-pointer items-center gap-2 font-bold text-[#7A4A03]">
                      <input v-model="duplicateUpdate[item.key]" type="checkbox" class="h-4 w-4 accent-[#1B5FD9]">
                      Perbarui soal lama dengan versi baru dari file
                    </label>
                  </li>
                </ul>
              </div>
              <div v-if="importPreview.issues.length" class="mt-3 border-t border-[#D6E4FA] pt-2.5">
                <p class="font-semibold text-[#7A4A03]">{{ importPreview.questionCount }} soal siap disimpan - {{ importPreview.issues.length }} soal gagal dan tidak ikut disimpan:</p>
                <ul class="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[#7A4A03]">
                  <li v-for="(issue, issueIdx) in importPreview.issues" :key="issueIdx">{{ issue.message }}</li>
                </ul>
              </div>
            </div>

            <p v-if="importError" class="rounded-xl bg-[#FDECEA] p-3 text-[11px] font-semibold text-[#C43232]">{{ importError }}</p>
          </div>

          <!-- Foot -->
          <div class="shrink-0 p-4 border-t border-[#E7EBF2] bg-[#FAFBFC] flex items-center justify-end gap-2">
            <button type="button" class="min-h-10 px-4 rounded-xl border border-[#E7EBF2] text-xs font-bold text-[#344054] hover:bg-white" @click="closeImport">
              Batal
            </button>
            <button
              type="button"
              class="min-h-10 px-4 rounded-xl bg-[#1B5FD9] hover:bg-[#12459B] disabled:bg-[#98A2B3] text-white text-xs font-bold shadow-sm"
              :disabled="!importPreview || importPreview.questionCount === 0 || isImporting"
              @click="confirmImport"
            >
              {{ isImporting ? 'Menyimpan...' : 'Konfirmasi dan Simpan' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
