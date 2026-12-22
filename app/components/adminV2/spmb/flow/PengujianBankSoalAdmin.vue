<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

// Pengujian Bank Soal SPMB oleh Guru — panel Superadmin (Langkah 3).
// Assign guru penguji per jenjang, pantau status/skor/catatan, reset/cabut/ingatkan.
const props = defineProps<{ jenjang: 'SMP' | 'SMK' }>()
const emit = defineEmits<{ toast: [pesan: string, tipe?: 'success' | 'failed'] }>()

const pill = {
  ok: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600', mut: 'bg-slate-100 text-slate-500', blue: 'bg-blue-50 text-blue-700'
}
const input = 'mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50'

const memuat = ref(true)
const siap = ref<boolean | null>(null)
const pesanSiap = ref('')
const bank = ref<any[]>([])
const guruList = ref<any[]>([])
const assignment = ref<any[]>([])
const konfig = ref<any>(null)
const modal = ref(false)
const cariGuru = ref('')
const pilihGuru = ref<Set<string>>(new Set())
const form = ref({ batas: '2026-12-26T23:59', mode: 'persis', catatan: '' })
const mengirim = ref(false)

const bankJenjang = computed(() => bank.value.find(b => b.jenjang === props.jenjang))
const tugasJenjang = computed(() => assignment.value.filter(t => t.jenjang === props.jenjang))
const guruTampil = computed(() => {
  const q = cariGuru.value.toLowerCase()
  return guruList.value.filter(g => !q || g.nama.toLowerCase().includes(q))
})
const statusPill = (s: string) => s === 'selesai' ? pill.ok : s === 'sedang' ? pill.warn : s === 'kedaluwarsa' ? pill.bad : pill.mut
const labelStatus = (s: string) => ({ belum: 'Belum Mulai', sedang: 'Sedang Mengerjakan', selesai: 'Selesai', kedaluwarsa: 'Kedaluwarsa' } as any)[s] || s
const fmtTgl = (iso: string) => iso ? new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(':', '.') : '-'

async function muat() {
  memuat.value = true
  try {
    const d = await $fetch<any>('/api/admin/spmb/pengujian')
    siap.value = d.siap
    pesanSiap.value = d.pesan || ''
    bank.value = d.bank || []
    guruList.value = d.guru || []
    assignment.value = d.assignment || []
    konfig.value = d.konfigurasi || null
  } catch (e: any) {
    siap.value = false
    pesanSiap.value = e?.data?.statusMessage || 'Panel pengujian tidak dapat dimuat.'
  } finally { memuat.value = false }
}
onMounted(muat)

function bukaModal() { pilihGuru.value = new Set(); cariGuru.value = ''; modal.value = true }
function toggleGuru(id: string) {
  const s = new Set(pilihGuru.value)
  s.has(id) ? s.delete(id) : s.add(id)
  pilihGuru.value = s
}
async function tugaskan() {
  if (!pilihGuru.value.size || mengirim.value) return
  mengirim.value = true
  try {
    const r = await $fetch<any>('/api/admin/spmb/pengujian', {
      method: 'POST',
      body: {
        jenjang: props.jenjang, guruIds: [...pilihGuru.value], mode: form.value.mode,
        batas_at: new Date(form.value.batas).toISOString(), catatan: form.value.catatan
      }
    })
    modal.value = false
    emit('toast', `${r.ditugaskan} guru ditugaskan menguji Bank Soal ${props.jenjang}.${r.dilewati?.length ? ' Dilewati: ' + r.dilewati.join('; ') : ''}`)
    await muat()
  } catch (e: any) {
    emit('toast', e?.data?.statusMessage || 'Assignment gagal disimpan.', 'failed')
  } finally { mengirim.value = false }
}
async function aksi(t: any, nama: 'reset' | 'cabut' | 'ingatkan') {
  if (nama === 'cabut' && !window.confirm(`Cabut assignment ${t.guru_nama}? Hasil pengujian attempt ini ikut terhapus.`)) return
  if (nama === 'reset' && !window.confirm(`Reset assignment ${t.guru_nama}? Jawaban dan skor attempt ini dibersihkan, guru mengerjakan ulang.`)) return
  try {
    const r = await $fetch<any>('/api/admin/spmb/pengujian/aksi', { method: 'POST', body: { id: t.id, aksi: nama } })
    emit('toast', r.pesan)
    await muat()
  } catch (e: any) {
    emit('toast', e?.data?.statusMessage || 'Aksi gagal.', 'failed')
  }
}
</script>

<template>
  <div class="mt-4">
    <div v-if="memuat" class="rounded-xl border border-slate-200 px-4 py-8 text-center text-sm text-slate-400">Memuat pengujian bank soal…</div>
    <div v-else-if="siap === false" class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-5">
      <h3 class="text-sm font-semibold text-amber-800">Pengujian Bank Soal belum aktif</h3>
      <p class="mt-1 text-sm text-amber-700">{{ pesanSiap }}</p>
      <button type="button" class="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white" @click="muat">Periksa Lagi</button>
    </div>
    <template v-else>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-semibold">Pengujian Bank Soal {{ jenjang }} oleh Guru
            <span class="ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.blue">{{ bankJenjang?.jumlah_soal_bank ?? 0 }} soal di bank</span>
          </h3>
          <p class="mt-1 max-w-2xl text-xs text-slate-500">
            Pra-testing sebelum ujian calon siswa: guru mengerjakan persis seperti calon siswa
            <template v-if="konfig">({{ konfig.jumlah_soal }} soal · {{ konfig.durasi_menit }} menit{{ konfig.acak_soal ? ' · acak' : '' }})</template>,
            menandai soal bermasalah, dan memberi catatan. Hasil tidak masuk data calon siswa.
          </p>
          <p v-if="bankJenjang" class="mt-2 text-xs text-slate-500">
            Progres: <b>{{ bankJenjang.selesai }} dari {{ bankJenjang.ditugaskan }} guru selesai</b>
            <template v-if="bankJenjang.rata_skor != null"> · rata-rata skor {{ bankJenjang.rata_skor }}</template>
          </p>
        </div>
        <button type="button" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="bukaModal">+ Tugaskan Guru Penguji</button>
      </div>

      <div v-if="!tugasJenjang.length" class="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400">
        Belum ada guru ditugaskan menguji Bank Soal {{ jenjang }}.
      </div>
      <div v-else class="mt-4 min-w-0 overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full min-w-[820px] text-left text-[13px]">
          <thead class="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400">
            <tr><th class="px-3 py-2.5">Guru Penguji</th><th class="px-3 py-2.5">Mode</th><th class="px-3 py-2.5">Ditugaskan</th><th class="px-3 py-2.5">Batas</th><th class="px-3 py-2.5">Status</th><th class="px-3 py-2.5">Skor</th><th class="px-3 py-2.5">Catatan Guru</th><th class="px-3 py-2.5">Aksi</th></tr>
          </thead>
          <tbody>
            <tr v-for="t in tugasJenjang" :key="t.id" class="border-t border-slate-100 align-top">
              <td class="px-3 py-2.5 font-medium">{{ t.guru_nama }}<span v-if="t.attempt > 1" class="ml-1 text-xs text-slate-400">percobaan {{ t.attempt }}</span></td>
              <td class="px-3 py-2.5 text-slate-500">{{ t.mode === 'semua' ? 'Semua soal' : `Persis calon · ${t.jumlah_soal} soal` }}</td>
              <td class="px-3 py-2.5 text-slate-500">{{ fmtTgl(t.created_at) }}<span v-if="t.ditugaskan_oleh" class="block text-xs text-slate-400">oleh {{ t.ditugaskan_oleh }}</span></td>
              <td class="px-3 py-2.5 text-slate-500">{{ fmtTgl(t.batas_at) }}</td>
              <td class="px-3 py-2.5"><span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusPill(t.status_tampil)">{{ labelStatus(t.status_tampil) }}</span></td>
              <td class="px-3 py-2.5 font-semibold">{{ t.skor ?? '—' }}</td>
              <td class="max-w-[260px] px-3 py-2.5 text-slate-500">
                <span v-if="t.jumlah_tanda" class="mr-1 rounded-full px-2 py-0.5 text-xs font-medium" :class="pill.bad">{{ t.jumlah_tanda }} soal ditandai</span>
                {{ t.catatan_guru || '—' }}
              </td>
              <td class="whitespace-nowrap px-3 py-2.5">
                <button v-if="t.status_tampil === 'belum'" type="button" class="mr-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50" @click="aksi(t, 'ingatkan')">Ingatkan WA</button>
                <button type="button" class="mr-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50" @click="aksi(t, 'reset')">Reset</button>
                <button type="button" class="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50" @click="aksi(t, 'cabut')">Cabut</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <div v-if="modal" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4" @click.self="modal = false">
      <div class="w-full max-w-[560px] rounded-2xl bg-white p-5 shadow-xl">
        <h3 class="text-base font-semibold">Tugaskan Guru Penguji — Bank Soal {{ jenjang }}</h3>
        <p class="mt-1 text-xs text-slate-500">Tugas langsung muncul di portal guru terpilih (menu Tugas Pengujian SPMB).</p>
        <label class="mt-4 block text-sm" for="uji-cari-guru">Pilih guru (boleh lebih dari satu)</label>
        <input id="uji-cari-guru" v-model="cariGuru" placeholder="Cari nama guru…" :class="input">
        <div class="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200">
          <label v-for="g in guruTampil" :key="g.id" class="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0 hover:bg-slate-50">
            <input type="checkbox" class="h-4 w-4" :checked="pilihGuru.has(g.id)" @change="toggleGuru(g.id)">
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium">{{ g.nama }}</span>
              <span class="block text-xs text-slate-400">{{ g.grade || 'Yayasan' }}{{ g.punya_akun ? '' : ' · belum punya akun portal' }}{{ g.punya_wa ? '' : ' · nomor WA kosong' }}</span>
            </span>
          </label>
          <p v-if="!guruTampil.length" class="px-3 py-4 text-center text-sm text-slate-400">Tidak ada guru cocok.</p>
        </div>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-sm" for="uji-batas">Batas selesai pengujian</label>
            <input id="uji-batas" v-model="form.batas" type="datetime-local" :class="input">
          </div>
          <div>
            <label class="block text-sm" for="uji-mode">Mode pengujian</label>
            <select id="uji-mode" v-model="form.mode" :class="input">
              <option value="persis">Persis ujian calon siswa{{ konfig ? ` (${konfig.jumlah_soal} soal · ${konfig.durasi_menit} menit)` : '' }}</option>
              <option value="semua">Semua soal di bank (tanpa batas durasi)</option>
            </select>
          </div>
        </div>
        <label class="mt-3 block text-sm" for="uji-catatan">Catatan untuk guru (opsional)</label>
        <textarea id="uji-catatan" v-model="form.catatan" rows="2" placeholder="Contoh: Mohon cek terutama soal Matematika dan Bahasa Inggris." :class="input" />
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600" @click="modal = false">Batal</button>
          <button type="button" :disabled="!pilihGuru.size || mengirim" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" @click="tugaskan">
            {{ mengirim ? 'Menugaskan…' : `Tugaskan${pilihGuru.size ? ` (${pilihGuru.size} guru)` : ''}` }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
