<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAdminGrade } from '~/composables/useAdminGrade'
import { useKeuangan } from '~/composables/useKeuangan'
import {
  formatTanggal, formatTanggalPanjang, inisialNama, labelKelasSiswa, noKwitansiTampil, potongHalaman,
  rentangMingguIni, ringkasPemasukan, rp, type Pembayaran
} from '~/composables/keuanganCore'
import KeuanganPager from './KeuanganPager.vue'

// Overview kepsek (30 Des 2026): HANYA uang masuk hari ini & minggu ini.
// Total tagihan/sisa/rekap kelas tetap di tab Data Keuangan.
const emit = defineEmits<{ buka: [nis: string] }>()
const grade = useAdminGrade()
const K = useKeuangan()
const hariIniISO = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
const rows = ref<Pembayaran[]>([])
const memuat = ref(false)
const halaman = ref(1)
const perHalaman = ref(10)

const muat = async () => {
  memuat.value = true
  try {
    await K.muatSemua(grade.value)
    rows.value = await K.muatPemasukanMingguIni(grade.value, hariIniISO)
    halaman.value = 1
  } finally { memuat.value = false }
}
onMounted(muat)
watch(grade, muat)

const ringkas = computed(() => ringkasPemasukan(rows.value, hariIniISO))
const rentang = computed(() => rentangMingguIni(hariIniISO))
const namaHariIni = computed(() => ringkas.value.perHari.find(h => h.iso === hariIniISO)?.namaHari || '')
const rowsHariIni = computed(() => rows.value.filter(b => b.tanggalISO === hariIniISO))
const hal = computed(() => potongHalaman(rowsHariIni.value, halaman.value, perHalaman.value))
const siswaDari = (nis: string) => K.state.value.siswaInduk.find(s => s.nis === nis)
</script>

<template>
  <div class="space-y-5">
    <!-- Dua kartu utama: hari ini & minggu ini -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section
        class="rounded-[20px] p-5 text-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(27,95,217,0.3)]"
        :class="grade === 'SMP' ? 'bg-gradient-to-br from-[#16A34A] via-[#15803D] to-[#14532D]' : 'bg-gradient-to-br from-[#1B5FD9] via-[#1651bd] to-[#0A2A5C]'"
      >
        <span class="text-[11px] font-bold uppercase tracking-wider text-white/80">Pemasukan Hari Ini · {{ namaHariIni }}, {{ formatTanggalPanjang(hariIniISO) }}</span>
        <div class="mt-1.5 text-[30px] font-black tracking-tight tabular-nums">{{ rp(ringkas.hariIni.total) }}</div>
        <div class="text-[12.5px] text-white/85">{{ ringkas.hariIni.trx }} transaksi masuk</div>
        <div class="mt-3.5 flex flex-wrap gap-2 text-[12px] font-bold">
          <span class="rounded-[10px] bg-white/15 px-2.5 py-1.5">Tunai {{ rp(ringkas.hariIni.tunai) }}</span>
          <span class="rounded-[10px] bg-white/15 px-2.5 py-1.5">Transfer {{ rp(ringkas.hariIni.transfer) }}</span>
          <span class="rounded-[10px] bg-white/15 px-2.5 py-1.5">QRIS {{ rp(ringkas.hariIni.qris) }}</span>
        </div>
      </section>

      <section class="rounded-[20px] border border-[#E7EBF2] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pemasukan Minggu Ini · {{ formatTanggal(rentang.seninISO) }} – {{ formatTanggal(rentang.mingguISO) }}</span>
        <div class="mt-1.5 text-[30px] font-black tracking-tight text-emerald-700 tabular-nums">{{ rp(ringkas.mingguIni.total) }}</div>
        <div class="text-[12.5px] text-slate-500">{{ ringkas.mingguIni.trx }} transaksi masuk</div>
        <div class="mt-3.5 flex flex-wrap gap-2 text-[12px] font-bold text-slate-700">
          <span class="rounded-[10px] bg-slate-100 px-2.5 py-1.5">Tunai {{ rp(ringkas.mingguIni.tunai) }}</span>
          <span class="rounded-[10px] bg-slate-100 px-2.5 py-1.5">Transfer {{ rp(ringkas.mingguIni.transfer) }}</span>
          <span class="rounded-[10px] bg-slate-100 px-2.5 py-1.5">QRIS {{ rp(ringkas.mingguIni.qris) }}</span>
        </div>
      </section>
    </div>

    <!-- Minggu ini per hari -->
    <div class="overflow-hidden rounded-[20px] border border-[#E7EBF2] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div class="px-5 pt-4 pb-2">
        <h3 class="text-[15px] font-bold text-slate-900">Minggu Ini per Hari</h3>
        <p class="mt-0.5 text-[12px] text-slate-500">Senin–Minggu, satu baris per hari. Hari ini ditandai.</p>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[560px] text-left text-[13px] border-collapse">
          <thead>
            <tr class="bg-slate-50/90 border-y border-slate-200 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <th class="py-2.5 px-4">Hari</th>
              <th class="py-2.5 px-4">Transaksi</th>
              <th class="py-2.5 px-4 text-right">Tunai</th>
              <th class="py-2.5 px-4 text-right">Transfer/QRIS</th>
              <th class="py-2.5 px-4 text-right">Total Masuk</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="h in ringkas.perHari" :key="h.iso" :class="h.iso === hariIniISO ? 'bg-[#F5F9FF]' : ''">
              <td class="py-3 px-4 whitespace-nowrap" :class="h.iso === hariIniISO ? 'font-bold text-slate-900' : 'text-slate-700'">
                {{ h.namaHari }}, {{ formatTanggal(h.iso) }}<span v-if="h.iso === hariIniISO" class="text-[#175CD3]"> · hari ini</span>
              </td>
              <td class="py-3 px-4 text-slate-700">{{ h.iso > hariIniISO ? '—' : h.trx }}</td>
              <td class="py-3 px-4 text-right tabular-nums text-slate-700">{{ h.iso > hariIniISO ? '—' : rp(h.tunai) }}</td>
              <td class="py-3 px-4 text-right tabular-nums text-slate-700">{{ h.iso > hariIniISO ? '—' : rp(h.transfer + h.qris) }}</td>
              <td class="py-3 px-4 text-right tabular-nums font-bold text-slate-900">{{ h.iso > hariIniISO ? 'belum berjalan' : rp(h.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Pembayaran masuk hari ini -->
    <div class="overflow-hidden rounded-[20px] border border-[#E7EBF2] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div class="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
        <div>
          <h3 class="text-[15px] font-bold text-slate-900">Pembayaran Masuk Hari Ini</h3>
          <p class="mt-0.5 text-[12px] text-slate-500">Terbaru di atas.</p>
        </div>
        <button type="button" class="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 hover:bg-slate-50" @click="muat">Muat Ulang</button>
      </div>
      <div v-if="memuat" class="px-5 py-10 text-center text-[13px] text-slate-500">Memuat pemasukan…</div>
      <div v-else-if="!rowsHariIni.length" class="px-5 py-10 text-center">
        <b class="text-[14px] text-slate-700">Belum ada pembayaran masuk hari ini</b>
        <p class="mt-1 text-[12.5px] text-slate-500">Pembayaran yang diinput TU hari ini akan langsung tampil di sini.</p>
      </div>
      <template v-else>
        <div class="divide-y divide-slate-100">
          <div v-for="b in hal.rows" :key="b.no" class="flex items-center gap-3 px-5 py-3">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold" :class="grade === 'SMP' ? 'bg-[#E7F6ED] text-[#14532D]' : 'bg-[#E8F0FE] text-[#0A2A5C]'">
              {{ inisialNama(siswaDari(b.nis)?.nama || b.nis) }}
            </span>
            <div class="min-w-0 flex-1">
              <button type="button" class="block max-w-full truncate text-left text-[13px] font-bold text-slate-900 hover:text-[#1B5FD9]" @click="emit('buka', b.nis)">
                {{ siswaDari(b.nis)?.nama || '(Siswa tidak ditemukan)' }}
              </button>
              <span class="block truncate text-[11.5px] text-slate-500">
                NIS {{ b.nis }}<template v-if="siswaDari(b.nis)"> · {{ labelKelasSiswa(siswaDari(b.nis)!, true) }}</template> · {{ b.keterangan }} · No. Kwitansi {{ noKwitansiTampil(b) }}
              </span>
            </div>
            <div class="shrink-0 text-right">
              <span class="block tabular-nums text-[13.5px] font-black text-emerald-700">{{ rp(b.nominal) }}</span>
              <span class="block text-[11px] font-semibold text-slate-400">{{ b.metode }}</span>
            </div>
          </div>
        </div>
        <KeuanganPager
          :halaman="hal.halaman" :total-halaman="hal.totalHalaman" :total="hal.total"
          :dari="hal.dari" :sampai="hal.sampai" :per-halaman="perHalaman" :opsi="[10, 25, 50]"
          @ubah-halaman="halaman = $event" @ubah-per-halaman="perHalaman = $event; halaman = 1"
        />
      </template>
    </div>
  </div>
</template>
