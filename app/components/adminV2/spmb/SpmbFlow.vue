<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  SPMB_DOKUMEN_LABEL, jenjangKeyDari, useSpmbAdmin,
  type SpmbAdminRecord, type SpmbJenjangKey
} from '~/composables/useSpmbAdmin'

// Alur SPMB lengkap (migrasi 0110) di dalam Manajemen SPMB:
// Langkah 2 Kirim Notifikasi WA (template dikelola admin) ->
// Langkah 3 Tes & Wawancara (Bank Soal SPMB terpisah dari LMS) ->
// Langkah 4 Hasil Tes & Keputusan (+ tayangkan ke halaman hasil orang tua) ->
// Langkah 5 Siswa Diterima masuk Data Siswa (Kelas Khusus SPMB 2027/2028).
// Langkah 1 (Data Pendaftar lengkap + dokumen) tetap di tab "Pendaftar";
// kartu pertama di sini ringkasannya. Semua data alur lewat endpoint
// server /api/admin/spmb/flow/* (service role), bukan tebakan klien.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ toast: [pesan: string], detail: [id: string] }>()

const admin = useSpmbAdmin()

interface Gelombang { gelombang: number, label: string, tes_at: string | null, durasi_menit: number, kkm: number, wawancara_tgl: string | null, set_smp_id: string | null, set_smk_id: string | null, publikasi: boolean }
interface Tpl { id: string, kunci: string | null, nama: string, jenis: string, isi: string }
interface Soal { id: string, pertanyaan: string, opsi: string[], kunci: number }
interface SetSoal { id: string, nama: string, jenjang: string, soal: Soal[] }
interface TesRow { skor: number, benar: number, total: number, submitted_at: string }
interface WawRow { status: string, skor: number | null, catatan: string | null }
interface RiwRow { total: number, terakhirLabel: string, terakhirWaktu: string | null, pengingat: number, hasilTerkirim: boolean }

const siap = ref<boolean | null>(null)
const pesanSiap = ref('')
const memuat = ref(false)
const gelombangList = ref<Gelombang[]>([])
const templates = ref<Tpl[]>([])
const sets = ref<SetSoal[]>([])
const tesMap = ref<Record<string, TesRow>>({})
const wawMap = ref<Record<string, WawRow>>({})
const alurMap = ref<Record<string, { gelombang: number, keputusan_tes: string, student_id: string | null, kelas: string | null, nis: string | null }>>({})
const riwMap = ref<Record<string, RiwRow>>({})
const antrean = ref<Array<{ reg_id: string, status: string, keadaan: string, tujuan: string, galat: string | null, terkirim_at: string | null, dibuat_at: string }>>([])
const antreanJenjang = computed(() => {
  const ids = new Set(records.value.map(r => r.id))
  return antrean.value.filter(a => ids.has(a.reg_id))
})
const namaDariReg = (regId: string) => records.value.find(r => r.id === regId)?.s_nama || regId

const records = computed(() => admin.records.value.filter(r => !r.deleted && jenjangKeyDari(r) === props.jenjang))
interface Baris {
  r: SpmbAdminRecord
  gel: number
  keputusan: string
  tes?: TesRow
  waw?: WawRow
  riw?: RiwRow
  studentId: string | null
  kelas: string
  nis: string
}
const baris = computed<Baris[]>(() => records.value.map(r => {
  const a = alurMap.value[r.id]
  return {
    r,
    gel: a?.gelombang || 1,
    keputusan: a?.keputusan_tes || 'Belum Diputuskan',
    tes: tesMap.value[r.id],
    waw: wawMap.value[r.id],
    riw: riwMap.value[r.id],
    studentId: a?.student_id || null,
    kelas: a?.kelas || r.kelas || '',
    nis: a?.nis || r.nis || ''
  }
}))
const gelDari = (n: number) => gelombangList.value.find(g => g.gelombang === n)

function berkasAda(r: SpmbAdminRecord): number {
  const d = r.dokumen || {}
  let n = 0
  if (d.kk) n++
  if (d.akta) n++
  if (d.ktp_ayah || d.ktp_ibu || d.ktp || d.ktp_wali) n++
  if (d.ijazah) n++
  if (d.foto) n++
  return n
}
function rekomendasi(b: Baris): 'Lulus' | 'Tidak Lulus' | 'Belum Lengkap' {
  const kkm = gelDari(b.gel)?.kkm ?? 70
  if (!b.tes || !b.waw || b.waw.status !== 'Selesai' || b.waw.skor === null || b.waw.skor === undefined) return 'Belum Lengkap'
  return b.tes.skor >= kkm && b.waw.skor >= 60 ? 'Lulus' : 'Tidak Lulus'
}
const fmtWaktu = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

async function muatFlow() {
  memuat.value = true
  try {
    const d = await $fetch<any>('/api/admin/spmb/flow/data')
    siap.value = !!d.siap
    pesanSiap.value = d.pesan || ''
    if (d.siap) {
      gelombangList.value = d.gelombang
      templates.value = d.templates
      sets.value = d.sets
      tesMap.value = d.tes
      wawMap.value = d.wawancara
      alurMap.value = d.alur
      riwMap.value = d.riwayat
      antrean.value = d.antrean || []
      isiFormGelombang()
      isiFormWawancara()
      isiFormKeputusan()
      if (!tplPilihId.value && templates.value.length) pilihTpl(templates.value[0]!)
    }
  } catch (e: any) {
    siap.value = false
    pesanSiap.value = e?.data?.statusMessage || 'Data alur gagal dimuat.'
  } finally {
    memuat.value = false
  }
}
onMounted(() => { admin.muat(); void muatFlow() })

/* ---------- Langkah 2: template WA + penerima ---------- */
const tplPilihId = ref<string | null>(null)
const tplForm = ref({ nama: '', jenis: 'Pengingat', isi: '' })
const tplIsiEl = ref<HTMLTextAreaElement | null>(null)
const TAGS = ['{nama_wali}', '{nama_anak}', '{no_pendaftaran}', '{link_tes}', '{link_hasil}', '{jadwal_tes}']
function pilihTpl(t: Tpl) {
  tplPilihId.value = t.id
  tplForm.value = { nama: t.nama, jenis: t.jenis, isi: t.isi }
}
function tplBaru() {
  tplPilihId.value = null
  tplForm.value = { nama: '', jenis: 'Pengingat', isi: 'Assalamu\u2019alaikum Bapak/Ibu {nama_wali}.\n\n[Tulis isi pesannya di sini untuk ananda {nama_anak} ({no_pendaftaran})]\n\nTerima kasih.' }
}
function sisipTag(tag: string) {
  const el = tplIsiEl.value
  if (!el) { tplForm.value.isi += tag; return }
  const s = el.selectionStart || tplForm.value.isi.length
  const e = el.selectionEnd || s
  tplForm.value.isi = tplForm.value.isi.slice(0, s) + tag + tplForm.value.isi.slice(e)
  void nextTick(() => { el.focus(); el.selectionStart = el.selectionEnd = s + tag.length })
}
async function simpanTpl() {
  try {
    const r = await $fetch<any>('/api/admin/spmb/flow/template', {
      method: 'POST',
      body: { id: tplPilihId.value || undefined, nama: tplForm.value.nama, jenis: tplForm.value.jenis, isi: tplForm.value.isi }
    })
    emit('toast', `Template "${r.template.nama}" tersimpan.`)
    await muatFlow()
    pilihTpl(templates.value.find(t => t.id === r.template.id) || r.template)
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Template gagal disimpan.') }
}
async function hapusTpl() {
  const t = templates.value.find(x => x.id === tplPilihId.value)
  if (!t) return
  if (!window.confirm(`Hapus template "${t.nama}"?`)) return
  try {
    await $fetch('/api/admin/spmb/flow/template', { method: 'DELETE', body: { id: t.id } })
    tplPilihId.value = null
    emit('toast', 'Template dihapus.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Template gagal dihapus.') }
}

const pilihWa = ref<Set<string>>(new Set())
function toggleWa(id: string, on: boolean) {
  const s = new Set(pilihWa.value)
  if (on) s.add(id); else s.delete(id)
  pilihWa.value = s
}
function pilihCepat(mode: string) {
  const s = new Set<string>()
  for (const b of baris.value) {
    if (mode === 'semua') s.add(b.r.id)
    else if (mode === 'belumtes' && !b.tes) s.add(b.r.id)
    else if (mode === 'diingatkanbelumtes' && !b.tes && (b.riw?.pengingat || 0) >= 1) s.add(b.r.id)
    else if (mode === 'belumwawancara' && b.waw?.status !== 'Selesai') s.add(b.r.id)
  }
  pilihWa.value = s
}
const mengirimWa = ref(false)
async function kirimWa() {
  if (!tplPilihId.value) return emit('toast', 'Pilih/simpan template dulu sebelum mengirim.')
  if (!pilihWa.value.size) return emit('toast', 'Centang dulu siapa penerimanya.')
  mengirimWa.value = true
  try {
    const r = await $fetch<any>('/api/admin/spmb/flow/wa-broadcast', {
      method: 'POST',
      body: { templateId: tplPilihId.value, regIds: [...pilihWa.value] }
    })
    emit('toast', `WA masuk antrean: ${r.diantrikan} pesan (dikirim satu per satu, jeda acak 15–30 detik). Tanpa nomor valid: ${r.tanpaNomor}.`)
    pilihWa.value = new Set()
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Pengiriman gagal.') } finally { mengirimWa.value = false }
}
async function kirimLinkTes(id: string) {
  try {
    const r = await $fetch<any>('/api/admin/spmb/flow/wa-broadcast', { method: 'POST', body: { kunci: 'linktes', regIds: [id] } })
    emit('toast', r.diantrikan ? 'Link tes masuk antrean WA.' : 'Link tes belum terkirim — periksa nomor WA wali.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Link tes gagal dikirim.') }
}

/* ---------- Langkah 3: jadwal, bank soal, wawancara ---------- */
const tahunAjaran = '2027/2028'
const langkah = ref(1)
const langkahList = [
  { n: 1, judul: 'Data Pendaftar', desk: 'Semua anak yang sudah mendaftar, lengkap dengan berkasnya' },
  { n: 2, judul: 'Kirim Notifikasi WA', desk: 'Kirim pengingat / info / peringatan ke wali — satu orang atau banyak' },
  { n: 3, judul: 'Tes & Wawancara', desk: 'Atur jadwal tes, lihat nilai siswa, catat hasil wawancara orang tua' },
  { n: 4, judul: 'Hasil Tes & Keputusan', desk: 'Putuskan lulus / tidak, lalu kabari orang tuanya lewat WA' },
  { n: 5, judul: 'Siswa Diterima', desk: 'Anak yang lulus dimasukkan ke Data Siswa sekolah' }
]
const tab3 = ref<'jadwal' | 'banksoal' | 'hasiltes' | 'wawancara'>('jadwal')
const formGel = ref<Record<number, { label: string, tes_local: string, durasi: number, kkm: number, wawancara_tgl: string, set_smp_id: string, set_smk_id: string }>>({})
function keLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
function isiFormGelombang() {
  const f: typeof formGel.value = {}
  for (const g of gelombangList.value) {
    f[g.gelombang] = {
      label: g.label, tes_local: keLocalInput(g.tes_at), durasi: g.durasi_menit, kkm: g.kkm,
      wawancara_tgl: g.wawancara_tgl || '', set_smp_id: g.set_smp_id || '', set_smk_id: g.set_smk_id || ''
    }
  }
  formGel.value = f
}
async function simpanGelombang(g: Gelombang, publikasi?: boolean) {
  const f = formGel.value[g.gelombang]
  if (!f) return
  try {
    await $fetch('/api/admin/spmb/flow/gelombang', {
      method: 'PUT',
      body: {
        gelombang: g.gelombang, label: f.label,
        tes_at: f.tes_local ? new Date(f.tes_local).toISOString() : null,
        durasi_menit: f.durasi, kkm: f.kkm,
        wawancara_tgl: f.wawancara_tgl || null,
        set_smp_id: f.set_smp_id || null, set_smk_id: f.set_smk_id || null,
        publikasi: publikasi !== undefined ? publikasi : g.publikasi
      }
    })
    emit('toast', `Pengaturan ${f.label} tersimpan.`)
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Pengaturan gelombang gagal disimpan.') }
}

const setBaruNama = ref('')
async function buatSet() {
  if (!setBaruNama.value.trim()) return emit('toast', 'Isi dulu nama set soalnya.')
  try {
    await $fetch('/api/admin/spmb/flow/set-soal', { method: 'POST', body: { nama: setBaruNama.value.trim(), jenjang: props.jenjang } })
    setBaruNama.value = ''
    emit('toast', 'Set soal baru dibuat.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Set soal gagal dibuat.') }
}
async function hapusSet(s: SetSoal) {
  if (!window.confirm(`Hapus set "${s.nama}" beserta ${s.soal.length} soalnya?`)) return
  try {
    await $fetch('/api/admin/spmb/flow/set-soal', { method: 'DELETE', body: { id: s.id } })
    emit('toast', 'Set soal dihapus.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Set soal gagal dihapus.') }
}
const formSoal = ref({ set_id: '', pertanyaan: '', a: '', b: '', c: '', d: '', kunci: 0 })
async function tambahSoal() {
  if (!formSoal.value.set_id) return emit('toast', 'Pilih dulu set tujuannya.')
  try {
    await $fetch('/api/admin/spmb/flow/soal', {
      method: 'POST',
      body: {
        set_id: formSoal.value.set_id, pertanyaan: formSoal.value.pertanyaan,
        opsi: [formSoal.value.a, formSoal.value.b, formSoal.value.c, formSoal.value.d],
        kunci: formSoal.value.kunci
      }
    })
    formSoal.value = { ...formSoal.value, pertanyaan: '', a: '', b: '', c: '', d: '', kunci: 0 }
    emit('toast', 'Soal tersimpan ke Bank Soal SPMB.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Soal gagal disimpan.') }
}
async function hapusSoal(q: Soal) {
  if (!window.confirm('Hapus soal ini dari bank soal?')) return
  try {
    await $fetch('/api/admin/spmb/flow/soal', { method: 'DELETE', body: { id: q.id } })
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Soal gagal dihapus.') }
}

const filterW = ref<'semua' | 'akan' | 'sudah'>('semua')
const wawForm = ref<Record<string, { status: string, skor: string, catatan: string }>>({})
function isiFormWawancara() {
  const f: typeof wawForm.value = {}
  for (const b of baris.value) {
    f[b.r.id] = {
      status: b.waw?.status || 'Terjadwal',
      skor: b.waw?.skor !== null && b.waw?.skor !== undefined ? String(b.waw.skor) : '',
      catatan: b.waw?.catatan || ''
    }
  }
  wawForm.value = f
}
const barisWawancara = computed(() => baris.value.filter(b =>
  filterW.value === 'semua' ? true : filterW.value === 'sudah' ? b.waw?.status === 'Selesai' : b.waw?.status !== 'Selesai'
))
async function simpanWawancara(id: string) {
  const f = wawForm.value[id]
  if (!f) return
  try {
    await $fetch('/api/admin/spmb/flow/wawancara', {
      method: 'POST',
      body: { reg_id: id, status: f.status, skor: f.skor === '' ? null : Number(f.skor), catatan: f.catatan }
    })
    emit('toast', 'Hasil wawancara tersimpan.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Wawancara gagal disimpan.') }
}

/* ---------- Langkah 4: keputusan + WA hasil + publikasi ---------- */
const kepForm = ref<Record<string, { gel: number, keputusan: string }>>({})
function isiFormKeputusan() {
  const f: typeof kepForm.value = {}
  for (const b of baris.value) f[b.r.id] = { gel: b.gel, keputusan: b.keputusan }
  kepForm.value = f
}
async function simpanKeputusan(id: string) {
  const f = kepForm.value[id]
  if (!f) return
  try {
    await $fetch('/api/admin/spmb/flow/alur', { method: 'POST', body: { id, gelombang: f.gel, keputusan_tes: f.keputusan } })
    emit('toast', 'Keputusan tersimpan.')
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Keputusan gagal disimpan.') }
}
async function kirimWaHasil(ids: string[]) {
  if (!ids.length) return emit('toast', 'Belum ada siswa yang diputuskan.')
  try {
    const r = await $fetch<any>('/api/admin/spmb/flow/wa-hasil', { method: 'POST', body: { regIds: ids } })
    emit('toast', `WA hasil masuk antrean: ${r.diantrikan}. Sudah pernah dikirim: ${r.sudahAntre}. Belum diputuskan: ${r.belumDiputuskan}.`)
    await muatFlow()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'WA hasil gagal dikirim.') }
}
const yangDiputuskan = computed(() => baris.value.filter(b => b.keputusan === 'Lulus' || b.keputusan === 'Tidak Lulus').map(b => b.r.id))

/* ---------- Langkah 5: penempatan ke Data Siswa ---------- */
const pilihTempat = ref<Set<string>>(new Set())
const lulusList = computed(() => baris.value.filter(b => b.keputusan === 'Lulus'))
function toggleTempat(id: string, on: boolean) {
  const s = new Set(pilihTempat.value)
  if (on) s.add(id); else s.delete(id)
  pilihTempat.value = s
}
const menempatkan = ref(false)
async function prosesPenempatan() {
  if (!pilihTempat.value.size) return emit('toast', 'Centang dulu siswa yang akan dimasukkan ke Data Siswa.')
  menempatkan.value = true
  try {
    const r = await $fetch<any>('/api/admin/spmb/flow/penempatan', { method: 'POST', body: { regIds: [...pilihTempat.value] } })
    const ok = (r.hasil as any[]).filter(h => h.keadaan === 'ditempatkan' || h.keadaan === 'tertaut_siswa_lama')
    const gagal = (r.hasil as any[]).filter(h => !['ditempatkan', 'tertaut_siswa_lama', 'sudah_ditempatkan'].includes(h.keadaan))
    emit('toast', ok.length
      ? `${ok.length} siswa masuk Data Siswa (Kelas SPMB 2027/2028).${gagal.length ? ` ${gagal.length} belum berhasil — periksa NISN/keputusannya.` : ''}`
      : 'Tidak ada siswa yang berhasil ditempatkan. Periksa NISN dan keputusan Lulus-nya.')
    pilihTempat.value = new Set()
    await muatFlow()
    admin.muat()
  } catch (e: any) { emit('toast', e?.data?.statusMessage || 'Penempatan gagal.') } finally { menempatkan.value = false }
}

/* ---------- Ringkasan Langkah 1 ---------- */
const ringkas = computed(() => ({
  total: baris.value.length,
  terbayar: baris.value.filter(b => b.r.status === 'Pembayaran Terverifikasi' || b.r.status === 'Diterima').length,
  berkasLengkap: baris.value.filter(b => berkasAda(b.r) >= 5).length,
  sudahTes: baris.value.filter(b => b.tes).length,
  sudahWawancara: baris.value.filter(b => b.waw?.status === 'Selesai').length,
  lulus: lulusList.value.length,
  ditempatkan: lulusList.value.filter(b => b.studentId).length
}))
const labelDokumen = SPMB_DOKUMEN_LABEL
</script>

<template>
  <div class="mt-4 space-y-4">
    <!-- HERO — mengikuti preview yang disetujui -->
    <section class="rounded-3xl bg-gradient-to-br from-[#0B2A5B] to-[#14467F] p-6 text-white">
      <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-200">Alur SPMB {{ tahunAjaran }} · {{ jenjang === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam' }}</p>
      <h2 class="mt-2 text-2xl font-bold">Dari Anak Mendaftar, Sampai Resmi Jadi Siswa</h2>
      <p class="mt-2 max-w-3xl text-sm leading-relaxed text-blue-100">Lima langkah berurutan di dalam menu SPMB. Tinggal ikuti nomornya: lihat data pendaftar → kirim pesan WA → jalankan tes &amp; wawancara → putuskan lulus / tidak → yang lulus dimasukkan ke Data Siswa. Soal tes berasal dari <b>Bank Soal SPMB</b> (punya SPMB sendiri, terpisah dari Bank Soal LMS), dan orang tua melihat hasil tes anaknya lewat halaman hasil resmi.</p>
      <div class="mt-4 flex flex-wrap gap-2">
        <span v-for="c in ['5 langkah berurutan', 'Template WA bebas dibuat admin', 'Jeda WA acak 15–30 detik (anti-banned)', 'Bank Soal SPMB tersendiri', 'Hasil tes tampil untuk orang tua', 'Yang lulus → Kelas SPMB 2027/2028']" :key="c" class="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs">{{ c }}</span>
      </div>
    </section>

    <!-- NAVIGASI 5 LANGKAH -->
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <button v-for="s in langkahList" :key="s.n" type="button" class="rounded-2xl border p-4 text-left transition" :class="langkah === s.n ? 'border-[#1B5FD9] bg-blue-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'" @click="langkah = s.n">
        <span class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold" :class="langkah === s.n ? 'bg-[#1B5FD9] text-white' : 'bg-slate-100 text-slate-500'">{{ s.n }}</span>
        <span class="mt-2 block font-semibold" :class="langkah === s.n ? 'text-[#1B5FD9]' : 'text-slate-800'">{{ s.judul }}</span>
        <span class="mt-1 block text-xs leading-relaxed text-slate-500">{{ s.desk }}</span>
      </button>
    </div>

    <div v-if="siap === null || memuat && siap === null" class="rounded-3xl border border-slate-200/70 bg-white p-8 text-center text-sm text-slate-500">
      Memuat alur SPMB…
    </div>

    <div v-else-if="siap === false" class="rounded-3xl border border-amber-200 bg-amber-50 p-6">
      <h3 class="font-semibold text-amber-800">Alur SPMB belum aktif</h3>
      <p class="mt-1 text-sm text-amber-700">{{ pesanSiap }}</p>
      <button type="button" class="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white" @click="muatFlow">Periksa Lagi</button>
    </div>

    <template v-else>
      <!-- LANGKAH 1 — ringkasan data pendaftar -->
      <section v-if="langkah === 1" class="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1B5FD9] font-bold text-white">1</span>
          <div>
            <h3 class="text-lg font-semibold">Data Pendaftar</h3>
            <p class="text-sm text-slate-500">Semua pendaftar {{ jenjang }} beserta status berkasnya. Klik <b>Lihat Detail &amp; Dokumen</b> untuk membuka data lengkap dan semua file dokumennya.</p>
          </div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          <div v-for="(item, i) in [
            { l: 'Pendaftar', v: ringkas.total }, { l: 'Sudah Bayar', v: ringkas.terbayar },
            { l: 'Berkas Lengkap', v: ringkas.berkasLengkap }, { l: 'Sudah Tes', v: ringkas.sudahTes },
            { l: 'Sudah Wawancara', v: ringkas.sudahWawancara }, { l: 'Diputuskan Lulus', v: ringkas.lulus },
            { l: 'Masuk Data Siswa', v: ringkas.ditempatkan }
          ]" :key="i" class="rounded-2xl bg-slate-50 px-4 py-3">
            <p class="text-xl font-semibold">{{ item.v }}</p>
            <p class="text-xs text-slate-500">{{ item.l }}</p>
          </div>
        </div>
        <div class="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr class="border-b border-slate-100 text-xs text-slate-500">
                <th class="px-4 py-2.5 font-medium">Calon Siswa</th><th class="px-2 py-2.5 font-medium">Orang Tua / Wali</th>
                <th class="px-2 py-2.5 font-medium">Berkas</th><th class="px-2 py-2.5 font-medium">Status</th>
                <th class="px-2 py-2.5 font-medium">Waktu Daftar</th><th class="px-4 py-2.5 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in baris" :key="b.r.id" class="border-b border-slate-50">
                <td class="px-4 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">{{ b.r.id }} · NISN {{ b.r.s_nisn || '—' }}{{ b.r.jurusan ? ` · ${b.r.jurusan}` : '' }}</span></td>
                <td class="px-2 py-3">{{ b.r.o_nama }}<br><span class="text-xs text-slate-400">{{ b.r.o_hp }}</span></td>
                <td class="px-2 py-3">
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="berkasAda(b.r) >= 5 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ berkasAda(b.r) }}/5 berkas</span>
                </td>
                <td class="px-2 py-3">
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="b.r.status === 'Diterima' ? 'bg-emerald-50 text-emerald-700' : b.r.status === 'Ditolak' ? 'bg-rose-50 text-rose-600' : b.r.status === 'Pembayaran Terverifikasi' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'">{{ b.r.status }}</span>
                </td>
                <td class="px-2 py-3 text-slate-500">{{ fmtWaktu(b.r.waktu) }}</td>
                <td class="px-4 py-3">
                  <button type="button" class="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100" @click="emit('detail', b.r.id)">Lihat Detail & Dokumen</button>
                </td>
              </tr>
              <tr v-if="!baris.length"><td colspan="6" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
            </tbody>
          </table>
        </div>
        <p class="mt-2 text-xs text-slate-400">Tombol detail membuka halaman detail resmi (data lengkap + semua file dokumen + kirim WA status) yang sama dengan tab Pendaftar.</p>
      </section>

      <!-- LANGKAH 2 — notifikasi WA -->
      <section v-if="langkah === 2" class="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1B5FD9] font-bold text-white">2</span>
          <div>
            <h3 class="text-lg font-semibold">Kirim Notifikasi WhatsApp</h3>
            <p class="text-sm text-slate-500">Template ditulis & disimpan oleh admin sendiri — tidak ada yang dikunci di kode. Pesan dikirim satu per satu dengan jeda acak 15–30 detik agar nomor sekolah aman dari banned.</p>
          </div>
        </div>

        <div class="mt-4 grid items-start gap-4 xl:grid-cols-2">
          <div>
            <p class="text-sm font-medium">Template Tersimpan <span class="text-slate-400">({{ templates.length }})</span></p>
            <div class="mt-2 space-y-2">
              <button
                v-for="t in templates" :key="t.id" type="button"
                class="flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition"
                :class="tplPilihId === t.id ? 'border-[#1B5FD9] bg-blue-50' : 'border-slate-200 hover:border-slate-300'"
                @click="pilihTpl(t)"
              >
                <span class="h-2.5 w-2.5 flex-none rounded-full" :style="{ background: t.jenis === 'Pengingat' ? '#f59e0b' : t.jenis.startsWith('Alert') ? '#dc2626' : t.jenis.startsWith('Sistem') ? '#64748b' : '#2563eb' }" />
                <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ t.nama }}</span><span class="block text-xs text-slate-500">{{ t.jenis }}{{ t.kunci ? ' · sistem' : '' }}</span></span>
                <span v-if="tplPilihId === t.id" class="rounded-full bg-[#1B5FD9] px-2 py-0.5 text-xs font-medium text-white">Dipakai</span>
              </button>
            </div>
            <button type="button" class="mt-2 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600" @click="tplBaru">+ Buat Template Baru</button>

            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label class="text-sm font-medium">Nama Template</label>
                <input v-model="tplForm.nama" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Contoh: Pengingat Jadwal Tes">
              </div>
              <div>
                <label class="text-sm font-medium">Jenis</label>
                <select v-model="tplForm.jenis" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option>Pengingat</option><option>Notifikasi (Info)</option><option>Alert (Penting)</option><option>Sistem (otomatis)</option>
                </select>
              </div>
            </div>
            <label class="mt-3 block text-sm font-medium">Isi Pesan</label>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <button v-for="tag in TAGS" :key="tag" type="button" class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600" @click="sisipTag(tag)">{{ tag }}</button>
            </div>
            <textarea ref="tplIsiEl" v-model="tplForm.isi" rows="9" class="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <div class="mt-2 flex flex-wrap gap-2">
              <button type="button" class="rounded-lg bg-[#1B5FD9] px-4 py-2 text-sm font-medium text-white" @click="simpanTpl">Simpan Template</button>
              <button v-if="tplPilihId && !templates.find(t => t.id === tplPilihId)?.kunci" type="button" class="rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-600" @click="hapusTpl">Hapus Template</button>
            </div>
            <p class="mt-2 text-xs text-slate-400">Kode seperti {{ '{nama_wali}' }} otomatis terisi dari data anak saat pesan dikirim. Template berlabel "sistem" dipakai tombol otomatis (Kirim Link Tes & WA Hasil) — isinya tetap boleh diubah.</p>
          </div>

          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-medium">Siapa Penerimanya? <span class="text-slate-400">({{ pilihWa.size }} dipilih)</span></p>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" class="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium" @click="pilihCepat('semua')">Semua</button>
                <button type="button" class="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium" @click="pilihWa = new Set()">Kosongkan</button>
                <button type="button" class="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium" @click="pilihCepat('belumtes')">Yang Belum Tes</button>
                <button type="button" class="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-700" @click="pilihCepat('diingatkanbelumtes')">Sudah Diingatkan, Belum Tes Juga</button>
                <button type="button" class="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium" @click="pilihCepat('belumwawancara')">Yang Belum Wawancara</button>
              </div>
            </div>
            <div class="mt-2 overflow-x-auto rounded-2xl border border-slate-200">
              <table class="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr class="border-b border-slate-100 text-xs text-slate-500">
                    <th class="px-3 py-2.5 font-medium" /><th class="px-2 py-2.5 font-medium">Anak</th>
                    <th class="px-2 py-2.5 font-medium">Wali & WA</th><th class="px-2 py-2.5 font-medium">Bayar & Berkas</th>
                    <th class="px-2 py-2.5 font-medium">Tes & Wawancara</th><th class="px-3 py-2.5 font-medium">Riwayat WA</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="b in baris" :key="b.r.id" class="border-b border-slate-50 align-top">
                    <td class="px-3 py-3"><input type="checkbox" class="h-4 w-4 accent-[#1B5FD9]" :checked="pilihWa.has(b.r.id)" @change="toggleWa(b.r.id, ($event.target as HTMLInputElement).checked)"></td>
                    <td class="px-2 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">{{ b.r.id }} · Gel. {{ b.gel }}</span></td>
                    <td class="px-2 py-3">{{ b.r.o_nama }}<br><span class="text-xs text-slate-400">{{ b.r.o_hp }}</span></td>
                    <td class="px-2 py-3">
                      <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="b.r.status === 'Pembayaran Terverifikasi' || b.r.status === 'Diterima' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ b.r.status === 'Pembayaran Terverifikasi' || b.r.status === 'Diterima' ? 'Terbayar' : 'Menunggu Verifikasi' }}</span>
                      <br><span class="text-xs text-slate-500">{{ berkasAda(b.r) }}/5 berkas</span>
                    </td>
                    <td class="px-2 py-3">
                      <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="b.tes ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'">{{ b.tes ? `Sudah Tes · Skor ${b.tes.skor}` : 'Belum Tes' }}</span><br>
                      <span class="mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium" :class="b.waw?.status === 'Selesai' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'">{{ b.waw?.status === 'Selesai' ? `Sudah Wawancara · ${b.waw.skor}` : b.waw?.status === 'Terjadwal' ? 'Wawancara Terjadwal' : 'Belum Wawancara' }}</span>
                    </td>
                    <td class="px-3 py-3 text-[13px]">
                      <template v-if="b.riw && b.riw.total">{{ b.riw.terakhirLabel }}<br><span class="text-xs text-slate-400">{{ fmtWaktu(b.riw.terakhirWaktu) }} · total {{ b.riw.total }} pesan</span></template>
                      <span v-else class="text-slate-400">Belum pernah dikirimi WA</span>
                      <br v-if="!b.tes && (b.riw?.pengingat || 0) >= 1">
                      <span v-if="!b.tes && (b.riw?.pengingat || 0) >= 1" class="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Sudah diingatkan {{ b.riw?.pengingat }}× — belum tes juga</span>
                    </td>
                  </tr>
                  <tr v-if="!baris.length"><td colspan="6" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
                </tbody>
              </table>
            </div>
            <button type="button" :disabled="mengirimWa" class="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" @click="kirimWa">
              {{ mengirimWa ? 'Memasukkan ke Antrean…' : `Kirim WA ke ${pilihWa.size} Wali Terpilih` }}
            </button>
            <p class="mt-1.5 text-xs text-slate-400">Pesan masuk antrean dan terkirim satu per satu (jeda acak 15–30 detik, hanya pukul 06.00–21.00 WIB).</p>

            <div class="mt-4 rounded-2xl border border-slate-200">
              <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h4 class="text-sm font-semibold">Antrean Pengiriman WA</h4>
                <button type="button" class="text-xs font-medium text-[#1B5FD9]" @click="muatFlow">Segarkan</button>
              </div>
              <div v-if="antreanJenjang.length" class="divide-y divide-slate-50">
                <div v-for="(a, i) in antreanJenjang" :key="i" class="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="a.keadaan === 'terkirim' ? 'bg-emerald-50 text-emerald-700' : a.keadaan === 'gagal' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700'">{{ a.keadaan === 'terkirim' ? 'Terkirim' : a.keadaan === 'gagal' ? 'Gagal' : 'Dalam Antrean' }}</span>
                  <span class="font-medium">{{ namaDariReg(a.reg_id) }}</span>
                  <span class="text-slate-500">{{ a.status }}</span>
                  <span class="text-xs text-slate-400">{{ a.tujuan }} · {{ fmtWaktu(a.terkirim_at || a.dibuat_at) }}</span>
                  <span v-if="a.keadaan === 'gagal' && a.galat" class="w-full text-xs text-rose-500">{{ a.galat }}</span>
                </div>
              </div>
              <p v-else class="px-4 py-6 text-center text-sm text-slate-400">Antrean kosong — belum ada pesan WA untuk {{ jenjang }}.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- LANGKAH 3 — tes & wawancara -->
      <section v-if="langkah === 3" class="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1B5FD9] font-bold text-white">3</span>
          <div>
            <h3 class="text-lg font-semibold">Tes Siswa & Wawancara Orang Tua</h3>
            <p class="text-sm text-slate-500">Soal tes diambil dari <b>Bank Soal SPMB</b> — bank soal khusus tes masuk di menu ini, terpisah dari Bank Soal LMS.</p>
          </div>
        </div>
        <div class="mt-4 flex flex-wrap gap-1.5">
          <button v-for="t in [{ k: 'jadwal', l: 'A. Jadwal Tes' }, { k: 'banksoal', l: 'B. Bank Soal SPMB' }, { k: 'hasiltes', l: 'C. Hasil Tes Siswa' }, { k: 'wawancara', l: 'D. Wawancara Orang Tua' }]" :key="t.k" type="button"
            class="rounded-full px-4 py-2 text-sm font-medium transition" :class="tab3 === t.k ? 'bg-[#1B5FD9] text-white' : 'bg-slate-100 text-slate-600'" @click="tab3 = t.k as typeof tab3">
            {{ t.l }}
          </button>
        </div>

        <!-- Jadwal -->
        <div v-if="tab3 === 'jadwal'" class="mt-4 grid items-start gap-4 xl:grid-cols-2">
          <div v-for="g in gelombangList" :key="g.gelombang" class="rounded-2xl border border-slate-200 p-4">
            <h4 class="font-semibold">{{ formGel[g.gelombang]?.label || g.label }}</h4>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label class="text-sm font-medium">Nama Gelombang</label><input v-model="formGel[g.gelombang].label" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"></div>
              <div><label class="text-sm font-medium">Tanggal & Jam Tes</label><input v-model="formGel[g.gelombang].tes_local" type="datetime-local" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"></div>
              <div><label class="text-sm font-medium">Durasi Tes (menit)</label><input v-model.number="formGel[g.gelombang].durasi" type="number" min="5" max="600" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"></div>
              <div><label class="text-sm font-medium">Nilai Minimal Lulus (KKM)</label><input v-model.number="formGel[g.gelombang].kkm" type="number" min="0" max="100" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"></div>
              <div><label class="text-sm font-medium">Tanggal Wawancara Orang Tua</label><input v-model="formGel[g.gelombang].wawancara_tgl" type="date" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"></div>
            </div>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label class="text-sm font-medium">Set Soal untuk SMP</label>
                <select v-model="formGel[g.gelombang].set_smp_id" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">— belum dipilih —</option>
                  <option v-for="s in sets.filter(x => x.jenjang === 'SMP')" :key="s.id" :value="s.id">{{ s.nama }} ({{ s.soal.length }} soal)</option>
                </select>
              </div>
              <div>
                <label class="text-sm font-medium">Set Soal untuk SMK</label>
                <select v-model="formGel[g.gelombang].set_smk_id" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">— belum dipilih —</option>
                  <option v-for="s in sets.filter(x => x.jenjang === 'SMK')" :key="s.id" :value="s.id">{{ s.nama }} ({{ s.soal.length }} soal)</option>
                </select>
              </div>
            </div>
            <p class="mt-2 text-xs text-slate-400">Link unik tiap anak terbuka 10 menit sebelum jam tes dan tertutup saat durasi habis. Anak mengerjakan soal dari set yang dipilih di sini.</p>
            <button type="button" class="mt-3 rounded-lg bg-[#1B5FD9] px-4 py-2 text-sm font-medium text-white" @click="simpanGelombang(g)">Simpan Pengaturan {{ g.label }}</button>
          </div>
        </div>

        <!-- Bank soal -->
        <div v-else-if="tab3 === 'banksoal'" class="mt-4">
          <div class="rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Bank soal ini <b>khusus Tes Masuk SPMB</b> dan tersimpan di menu SPMB. Soal di Bank Soal LMS (untuk ujian anak yang sudah sekolah) tidak dipakai di sini.
          </div>
          <div class="mt-4 grid items-start gap-4 xl:grid-cols-2">
            <div v-for="s in sets" :key="s.id" class="rounded-2xl border border-slate-200 p-4">
              <div class="flex items-center justify-between gap-2">
                <h4 class="font-semibold">{{ s.nama }} <span class="ml-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">{{ s.soal.length }} soal</span></h4>
                <button type="button" class="text-xs font-medium text-rose-500" @click="hapusSet(s)">Hapus Set</button>
              </div>
              <div v-for="(q, qi) in s.soal" :key="q.id" class="mt-2 border-t border-slate-50 pt-2 text-sm">
                <p><b>{{ qi + 1 }}.</b> {{ q.pertanyaan }}
                  <button type="button" class="ml-2 text-xs text-rose-400" @click="hapusSoal(q)">hapus</button>
                </p>
                <p class="text-xs text-slate-400">{{ q.opsi.map((o, oi) => `${'ABCD'[oi]}. ${o}`).join(' · ') }} — <b class="text-emerald-600">Kunci: {{ 'ABCD'[q.kunci] }}</b></p>
              </div>
              <p v-if="!s.soal.length" class="mt-2 text-sm text-slate-400">Belum ada soal. Tambahkan lewat formulir di samping.</p>
            </div>
          </div>
          <div class="mt-4 grid items-start gap-4 xl:grid-cols-2">
            <div class="rounded-2xl border border-slate-200 p-4">
              <h4 class="font-semibold">+ Tambah Soal</h4>
              <label class="mt-3 block text-sm font-medium">Masukkan ke Set</label>
              <select v-model="formSoal.set_id" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">— pilih set —</option>
                <option v-for="s in sets" :key="s.id" :value="s.id">{{ s.nama }}</option>
              </select>
              <label class="mt-3 block text-sm font-medium">Pertanyaan</label>
              <input v-model="formSoal.pertanyaan" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                <input v-for="k in ['a', 'b', 'c', 'd']" :key="k" v-model="formSoal[k as 'a']" :placeholder="`Pilihan ${k.toUpperCase()}`" class="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              </div>
              <label class="mt-3 block text-sm font-medium">Jawaban yang Benar</label>
              <select v-model.number="formSoal.kunci" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option :value="0">A</option><option :value="1">B</option><option :value="2">C</option><option :value="3">D</option>
              </select>
              <button type="button" class="mt-3 rounded-lg bg-[#1B5FD9] px-4 py-2 text-sm font-medium text-white" @click="tambahSoal">Simpan Soal</button>
            </div>
            <div class="rounded-2xl border border-slate-200 p-4">
              <h4 class="font-semibold">+ Buat Set Soal Baru</h4>
              <label class="mt-3 block text-sm font-medium">Nama Set (untuk {{ jenjang }})</label>
              <input v-model="setBaruNama" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Contoh: Set Soal SMP — Gelombang 3">
              <button type="button" class="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium" @click="buatSet">Buat Set</button>
              <p class="mt-2 text-xs text-slate-400">Setelah dibuat, isi soalnya lewat formulir Tambah Soal, lalu pilih set-nya di tab Jadwal Tes.</p>
            </div>
          </div>
        </div>

        <!-- Hasil tes -->
        <div v-else-if="tab3 === 'hasiltes'" class="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead><tr class="border-b border-slate-100 text-xs text-slate-500"><th class="px-4 py-2.5 font-medium">Anak</th><th class="px-2 py-2.5 font-medium">Gelombang</th><th class="px-2 py-2.5 font-medium">Hasil Tes</th><th class="px-4 py-2.5 font-medium">Link Tes</th></tr></thead>
            <tbody>
              <tr v-for="b in baris" :key="b.r.id" class="border-b border-slate-50">
                <td class="px-4 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">{{ b.r.id }}</span></td>
                <td class="px-2 py-3">{{ gelDari(b.gel)?.label || `Gelombang ${b.gel}` }}</td>
                <td class="px-2 py-3">
                  <template v-if="b.tes"><b>Skor {{ b.tes.skor }}</b> <span class="text-slate-400">({{ b.tes.benar }}/{{ b.tes.total }} benar · {{ fmtWaktu(b.tes.submitted_at) }})</span></template>
                  <span v-else class="text-slate-400">Belum tes</span>
                </td>
                <td class="px-4 py-3">
                  <button v-if="!b.tes" type="button" class="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white" @click="kirimLinkTes(b.r.id)">Kirim Link Tes via WA</button>
                  <span v-else class="text-xs text-slate-400">Sudah dikerjakan</span>
                </td>
              </tr>
              <tr v-if="!baris.length"><td colspan="4" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
            </tbody>
          </table>
        </div>

        <!-- Wawancara -->
        <div v-else class="mt-4">
          <p class="text-sm text-slate-500">Satu daftar untuk semua: yang <b>akan</b> wawancara (jadwalnya mengikuti tanggal gelombang) dan yang <b>sudah</b> (hasilnya tercatat di sini).</p>
          <div class="mt-2 flex gap-1.5">
            <button v-for="f in [{ k: 'semua', l: 'Semua' }, { k: 'akan', l: 'Akan Wawancara' }, { k: 'sudah', l: 'Sudah Wawancara' }]" :key="f.k" type="button"
              class="rounded-full px-3 py-1.5 text-xs font-medium" :class="filterW === f.k ? 'bg-[#1B5FD9] text-white' : 'bg-slate-100 text-slate-600'" @click="filterW = f.k as typeof filterW">
              {{ f.l }}
            </button>
          </div>
          <div class="mt-3 overflow-x-auto rounded-2xl border border-slate-200">
            <table class="w-full min-w-[760px] text-left text-sm">
              <thead><tr class="border-b border-slate-100 text-xs text-slate-500"><th class="px-4 py-2.5 font-medium">Anak & Wali</th><th class="px-2 py-2.5 font-medium">Jadwal</th><th class="px-2 py-2.5 font-medium">Status</th><th class="px-2 py-2.5 font-medium">Skor</th><th class="px-2 py-2.5 font-medium">Catatan</th><th class="px-4 py-2.5 font-medium" /></tr></thead>
              <tbody>
                <tr v-for="b in barisWawancara" :key="b.r.id" class="border-b border-slate-50 align-top">
                  <td class="px-4 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">Wali: {{ b.r.o_nama }}</span></td>
                  <td class="px-2 py-3">{{ gelDari(b.gel)?.wawancara_tgl || '—' }}</td>
                  <td class="px-2 py-3">
                    <select v-model="wawForm[b.r.id].status" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                      <option>Belum Dijadwalkan</option><option>Terjadwal</option><option>Selesai</option>
                    </select>
                  </td>
                  <td class="px-2 py-3"><input v-model="wawForm[b.r.id].skor" type="number" min="0" max="100" placeholder="0–100" class="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"></td>
                  <td class="px-2 py-3"><input v-model="wawForm[b.r.id].catatan" placeholder="Catatan pewawancara" class="w-44 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"></td>
                  <td class="px-4 py-3"><button type="button" class="rounded-lg bg-[#1B5FD9] px-3 py-1.5 text-xs font-medium text-white" @click="simpanWawancara(b.r.id)">Simpan</button></td>
                </tr>
                <tr v-if="!barisWawancara.length"><td colspan="6" class="px-4 py-8 text-center text-slate-400">Tidak ada data pada saringan ini.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- LANGKAH 4 — hasil & keputusan -->
      <section v-if="langkah === 4" class="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1B5FD9] font-bold text-white">4</span>
          <div>
            <h3 class="text-lg font-semibold">Hasil Tes & Keputusan</h3>
            <p class="text-sm text-slate-500">Sistem memberi saran (Lulus bila skor tes ≥ KKM dan wawancara ≥ 60), keputusan akhir tetap di tangan Bapak/Ibu. Kabari orang tua lewat WA, lalu tayangkan hasil agar bisa dilihat di halaman hasil.</p>
          </div>
        </div>
        <div class="mt-4 rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <b>Orang tua melihat hasil di mana?</b> Di halaman hasil khusus sekolah ini — alamatnya
          <span class="font-mono text-[13px]">spmb.{{ jenjang === 'SMP' ? 'smpitbca' : 'smkitattaqwa9' }}.sch.id/hasil/&lt;no-pendaftaran&gt;</span> —
          orang tua cukup memasukkan NISN anak. Skor & keputusan <b>baru tampil setelah ditayangkan</b> di bawah ini. Anak yang sudah jadi siswa juga dapat melihatnya lewat Portal Orang Tua setelah penempatan (Langkah 5).
          <div v-for="g in gelombangList" :key="g.gelombang" class="mt-2 flex flex-wrap items-center gap-2">
            <span><b>{{ g.label }}</b> — hasil di halaman orang tua:</span>
            <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="g.publikasi ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'">{{ g.publikasi ? 'Sudah Ditayangkan' : 'Belum Ditayangkan' }}</span>
            <button type="button" class="rounded-lg px-3 py-1.5 text-xs font-medium" :class="g.publikasi ? 'border border-slate-300 bg-white' : 'bg-[#1B5FD9] text-white'" @click="simpanGelombang(g, !g.publikasi)">{{ g.publikasi ? 'Tarik Lagi' : `Tayangkan Hasil ${g.label}` }}</button>
          </div>
        </div>
        <div class="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full min-w-[820px] text-left text-sm">
            <thead><tr class="border-b border-slate-100 text-xs text-slate-500"><th class="px-4 py-2.5 font-medium">Anak</th><th class="px-2 py-2.5 font-medium">Gel.</th><th class="px-2 py-2.5 font-medium">Skor Tes</th><th class="px-2 py-2.5 font-medium">Wawancara</th><th class="px-2 py-2.5 font-medium">Saran Sistem</th><th class="px-2 py-2.5 font-medium">Keputusan</th><th class="px-4 py-2.5 font-medium">Kabar ke Wali</th></tr></thead>
            <tbody>
              <tr v-for="b in baris" :key="b.r.id" class="border-b border-slate-50 align-top">
                <td class="px-4 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">{{ b.r.id }}</span></td>
                <td class="px-2 py-3">
                  <select v-model.number="kepForm[b.r.id].gel" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    <option v-for="g in gelombangList" :key="g.gelombang" :value="g.gelombang">{{ g.gelombang }}</option>
                  </select>
                </td>
                <td class="px-2 py-3">{{ b.tes ? b.tes.skor : '—' }}</td>
                <td class="px-2 py-3">{{ b.waw?.status === 'Selesai' ? b.waw.skor : '—' }}</td>
                <td class="px-2 py-3">
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="rekomendasi(b) === 'Lulus' ? 'bg-emerald-50 text-emerald-700' : rekomendasi(b) === 'Tidak Lulus' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'">Saran: {{ rekomendasi(b) }}</span>
                </td>
                <td class="px-2 py-3">
                  <div class="flex gap-1.5">
                    <select v-model="kepForm[b.r.id].keputusan" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                      <option>Belum Diputuskan</option><option>Lulus</option><option>Tidak Lulus</option><option>Cadangan</option>
                    </select>
                    <button type="button" class="rounded-lg bg-[#1B5FD9] px-3 py-1.5 text-xs font-medium text-white" @click="simpanKeputusan(b.r.id)">Simpan</button>
                  </div>
                </td>
                <td class="px-4 py-3">
                  <button v-if="b.keputusan === 'Lulus' || b.keputusan === 'Tidak Lulus'" type="button" class="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white" @click="kirimWaHasil([b.r.id])">Kirim WA Hasil</button>
                  <span v-else class="text-xs text-slate-400">Putuskan dulu</span>
                  <span v-if="b.riw?.hasilTerkirim" class="mt-1 block text-xs text-emerald-600">✓ WA hasil sudah terkirim</span>
                </td>
              </tr>
              <tr v-if="!baris.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
            </tbody>
          </table>
        </div>
        <button type="button" class="mt-3 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white" @click="kirimWaHasil(yangDiputuskan)">
          Kirim WA Hasil ke Semua yang Sudah Diputuskan ({{ yangDiputuskan.length }})
        </button>
      </section>

      <!-- LANGKAH 5 — siswa diterima -->
      <section v-if="langkah === 5" class="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1B5FD9] font-bold text-white">5</span>
          <div>
            <h3 class="text-lg font-semibold">Siswa Diterima → Masuk Data Siswa</h3>
            <p class="text-sm text-slate-500">Satu klik: anak yang Lulus dibuatkan data siswa resmi di kelas khusus <b>SPMB 2027/2028</b> (kelas penampung tahun ajaran 2027/2028). NIS dibuat urut per jenjang. Nanti pindah ke rombel aslinya lewat tab Penempatan Kelas / Manajemen Kelas. Akses Portal Orang Tua dibuat dari menu Data Siswa untuk kelas ini.</p>
          </div>
        </div>
        <div class="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead><tr class="border-b border-slate-100 text-xs text-slate-500"><th class="px-4 py-2.5 font-medium" /><th class="px-2 py-2.5 font-medium">Anak</th><th class="px-2 py-2.5 font-medium">Skor Tes</th><th class="px-4 py-2.5 font-medium">Status Penempatan</th></tr></thead>
            <tbody>
              <tr v-for="b in lulusList" :key="b.r.id" class="border-b border-slate-50">
                <td class="px-4 py-3"><input v-if="!b.studentId" type="checkbox" class="h-4 w-4 accent-[#1B5FD9]" :checked="pilihTempat.has(b.r.id)" @change="toggleTempat(b.r.id, ($event.target as HTMLInputElement).checked)"></td>
                <td class="px-2 py-3"><span class="font-medium">{{ b.r.s_nama }}</span><br><span class="text-xs text-slate-400">{{ b.r.id }}</span></td>
                <td class="px-2 py-3">{{ b.tes?.skor ?? '—' }}</td>
                <td class="px-4 py-3">
                  <span v-if="b.studentId" class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Sudah Masuk Data Siswa · Kelas SPMB 2027/2028 · NIS {{ b.nis || '—' }}</span>
                  <span v-else class="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Belum — centang lalu klik tombol di bawah</span>
                </td>
              </tr>
              <tr v-if="!lulusList.length"><td colspan="4" class="px-4 py-8 text-center text-slate-400">Belum ada anak yang diputuskan Lulus di {{ jenjang }}.</td></tr>
            </tbody>
          </table>
        </div>
        <button type="button" :disabled="menempatkan" class="mt-3 rounded-xl bg-[#1B5FD9] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" @click="prosesPenempatan">
          {{ menempatkan ? 'Memproses…' : `Masukkan ${pilihTempat.size} Siswa Terpilih ke Data Siswa` }}
        </button>
      </section>
    </template>
  </div>
</template>
