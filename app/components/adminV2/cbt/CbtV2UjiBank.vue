<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { jumlahSoal, tanggalUji, teksLaporan, type SesiLaporan } from '~/utils/cbtUji'

// Penunjukan penguji + laporan hasil uji untuk satu bank soal (CBT atau LMS).
const props = defineProps<{ source: 'cbt' | 'ujian_harian', bankId: string, judul: string }>()
const emit = defineEmits<{ close: [], toast: [pesan: string] }>()

interface Akun { id: string, nama: string, email: string }
interface Sesi extends SesiLaporan { id: string }

const akun = ref<Akun[]>([])
const awal = ref<string[]>([])
const dipilih = ref<string[]>([])
const cari = ref('')
const memuat = ref(true)
const galat = ref('')
const menyimpan = ref(false)
const laporan = ref<Sesi[]>([])
const terbuka = ref('')
const dialog = ref<HTMLElement | null>(null)
let pemicu: HTMLElement | null = null

const pesanGalat = (e: any, bawaan: string) => e?.data?.statusMessage || e?.statusMessage || bawaan
const kueri = () => ({ source: props.source, bankId: props.bankId })

// Pemuatan ulang setelah simpan tidak menyentuh `memuat`, supaya fokus, pencarian, dan kartu terbuka tetap.
const muat = async () => {
  galat.value = ''
  try {
    const [p, l] = await Promise.all([
      $fetch<{ penguji: { userId: string }[], akun: Akun[] }>('/api/cbt-uji/penguji', { query: kueri() }),
      $fetch<Sesi[]>('/api/cbt-uji/laporan', { query: kueri() })
    ])
    akun.value = p.akun
    awal.value = p.penguji.map(x => x.userId)
    dipilih.value = [...awal.value]
    laporan.value = l
  } catch (e) {
    galat.value = pesanGalat(e, 'Data uji bank soal gagal dimuat.')
  } finally { memuat.value = false }
}

const tampil = computed(() => {
  const k = cari.value.trim().toLowerCase()
  return k ? akun.value.filter(a => `${a.nama} ${a.email}`.toLowerCase().includes(k)) : akun.value
})

const simpan = async () => {
  // Hapus penguji = hapus laporannya (cascade di server), jadi minta konfirmasi dulu.
  const dihapus = awal.value.some(id => !dipilih.value.includes(id))
  if (dihapus && !confirm('Menghapus penguji juga menghapus laporan hasil ujinya. Lanjutkan?')) return
  menyimpan.value = true
  try {
    await $fetch('/api/cbt-uji/penguji', { method: 'POST', body: { ...kueri(), userIds: dipilih.value } })
    emit('toast', 'Penguji disimpan.')
    await muat()
  } catch (e) {
    emit('toast', pesanGalat(e, 'Penguji gagal disimpan.'))
  } finally { menyimpan.value = false }
}

const salin = async () => {
  try {
    await navigator.clipboard.writeText(teksLaporan(props.judul, laporan.value))
    emit('toast', 'Laporan disalin.')
  } catch { emit('toast', 'Laporan gagal disalin.') }
}

const salah = (s: { skor: number | null }) => s.skor !== null && s.skor <= 0
const tampilJawaban = (j: unknown) => (j == null || j === '' || (Array.isArray(j) && !j.length) ? '(kosong)' : Array.isArray(j) ? j.join(', ') : typeof j === 'object' ? JSON.stringify(j) : String(j))

// Escape menutup; Tab dikurung dalam dialog; fokus kembali ke tombol pemicu.
const tombol = (e: KeyboardEvent) => {
  if (e.key === 'Escape') { emit('close'); return }
  if (e.key !== 'Tab' || !dialog.value) return
  const f = [...dialog.value.querySelectorAll<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')].filter(x => !(x as HTMLButtonElement).disabled)
  if (!f.length) return
  const a = f[0]!
  const z = f[f.length - 1]!
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
  else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
}
onMounted(() => {
  pemicu = document.activeElement as HTMLElement | null
  document.addEventListener('keydown', tombol)
  void nextTick(() => dialog.value?.focus())
  void muat()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', tombol)
  pemicu?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" @click.self="emit('close')">
      <div ref="dialog" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="judul-uji-bank" class="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#E7EBF2] bg-white shadow-2xl outline-none">
        <div class="shrink-0 flex items-start justify-between gap-3 border-b border-[#E7EBF2] p-4">
          <div class="min-w-0">
            <h3 id="judul-uji-bank" class="text-base font-semibold text-[#101828]">Uji Bank Soal</h3>
            <p class="mt-0.5 truncate text-xs text-[#667085]">{{ judul }}</p>
          </div>
          <button type="button" class="min-h-11 shrink-0 rounded-xl border border-[#E7EBF2] px-3 text-xs font-bold text-[#344054] hover:bg-[#F3F5F9]" @click="emit('close')">Tutup</button>
        </div>

        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
          <p v-if="galat" role="alert" class="rounded-xl bg-[#FDECEA] p-3 text-xs font-semibold text-[#B42318]">{{ galat }}</p>
          <p v-else-if="memuat" role="status" class="text-xs text-[#667085]">Memuat…</p>

          <template v-else>
            <section aria-labelledby="judul-penguji" class="space-y-2">
              <h4 id="judul-penguji" class="text-sm font-semibold text-[#101828]">Penguji</h4>
              <p class="text-xs text-[#667085]">Penguji dapat mengerjakan bank soal ini di cbt.darqiaattaqwa.sch.id kapan saja, tanpa terikat jadwal ujian.</p>
              <label class="block text-xs font-semibold text-[#344054]" for="cari-penguji">Cari akun</label>
              <input id="cari-penguji" v-model="cari" type="search" placeholder="Nama atau email" class="min-h-11 w-full rounded-xl border border-[#D5DCE8] px-3 text-sm outline-none focus:border-[#1B5FD9]">
              <ul class="max-h-56 divide-y divide-[#EFF2F7] overflow-y-auto rounded-xl border border-[#E7EBF2]">
                <li v-for="a in tampil" :key="a.id">
                  <label class="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2">
                    <input v-model="dipilih" type="checkbox" :value="a.id" class="h-4 w-4 shrink-0 accent-[#1B5FD9]">
                    <span class="min-w-0">
                      <span class="block truncate text-[13px] font-semibold text-[#101828]">{{ a.nama }}</span>
                      <span class="block truncate text-[11px] text-[#667085]">{{ a.email }}</span>
                    </span>
                  </label>
                </li>
                <li v-if="!tampil.length" class="px-3 py-4 text-center text-xs text-[#667085]">Akun tidak ditemukan.</li>
              </ul>
              <button type="button" class="min-h-11 rounded-xl bg-[#1B5FD9] px-4 text-xs font-bold text-white hover:bg-[#12459B] disabled:bg-[#98A2B3]" :disabled="menyimpan" @click="simpan">{{ menyimpan ? 'Menyimpan…' : 'Simpan Penguji' }}</button>
            </section>

            <section aria-labelledby="judul-laporan" class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 id="judul-laporan" class="text-sm font-semibold text-[#101828]">Laporan Hasil Uji</h4>
                <button v-if="laporan.length" type="button" class="min-h-11 rounded-xl border border-[#E7EBF2] px-3 text-xs font-bold text-[#344054] hover:bg-[#F3F5F9]" @click="salin">Salin Laporan</button>
              </div>
              <p v-if="!laporan.length" class="rounded-xl border border-[#E7EBF2] p-4 text-center text-xs text-[#667085]">Belum ada hasil uji.</p>
              <article v-for="s in laporan" :key="s.id" class="rounded-xl border border-[#E7EBF2]">
                <button type="button" class="w-full min-h-11 p-3 text-left" :aria-expanded="terbuka === s.id" @click="terbuka = terbuka === s.id ? '' : s.id">
                  <span class="flex flex-wrap items-baseline justify-between gap-x-3">
                    <b class="text-[13px] text-[#101828]">{{ s.penguji || '-' }}</b>
                    <span class="text-[11px] text-[#667085]">{{ tanggalUji(s.dikumpulkan) }}</span>
                  </span>
                  <span class="mt-1 block text-xs text-[#344054]">
                    Nilai <b>{{ s.hasil?.ringkasan?.nilai ?? 0 }}</b> · benar {{ s.hasil?.ringkasan?.benar ?? 0 }}, salah {{ s.hasil?.ringkasan?.salah ?? 0 }}, kosong {{ s.hasil?.ringkasan?.kosong ?? 0 }} · pelanggaran {{ s.pelanggaran }} · {{ s.acak ? 'acak' : 'urut' }} {{ jumlahSoal(s) }} soal
                  </span>
                  <span v-if="s.catatan" class="mt-1 block text-xs text-[#667085]">Catatan: {{ s.catatan }}</span>
                </button>
                <ul v-if="terbuka === s.id" class="divide-y divide-[#EFF2F7] border-t border-[#E7EBF2]">
                  <li v-for="x in s.soal" :key="x.nomor + x.tipe" class="space-y-0.5 p-3 text-xs" :class="salah(x) ? 'bg-[#FFF5F4]' : ''">
                    <p class="font-semibold" :class="salah(x) ? 'text-[#B42318]' : 'text-[#101828]'">{{ x.nomor }}. {{ x.tipe }} · skor {{ x.skor ?? 'menunggu' }}</p>
                    <p class="text-[#344054]">{{ x.teks }}</p>
                    <p class="text-[#667085]">Jawaban: {{ tampilJawaban(x.jawaban) }}</p>
                    <p class="text-[#667085]">Kunci: {{ tampilJawaban(x.kunci) }}</p>
                  </li>
                </ul>
              </article>
            </section>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
