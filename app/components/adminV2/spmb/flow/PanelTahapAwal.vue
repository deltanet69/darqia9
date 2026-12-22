<script setup lang="ts">
import { computed } from 'vue'
import type { SpmbFlow } from '~/composables/useSpmbFlow'
import { formatRupiahTahapAwal, setinganTahapAwalLengkap } from '~/utils/spmbTahapAwalCore'

// Panel setingan Pembayaran Tahap Awal: nominal, batas bayar, cara bayar,
// bukti, lewat batas, saklar kirim otomatis. Simpan hanya superadmin /
// pengelola SPMB (server menolak peran lain); staf lain tetap bisa melihat.
const props = defineProps<{ flow: SpmbFlow }>()
const flow = props.flow
const f = computed(() => flow.tahapAwalForm)
const lengkap = computed(() => setinganTahapAwalLengkap(f.value))
const kelasInput = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm'
const kelasLabel = 'block text-sm font-medium text-slate-700'
</script>

<template>
  <div class="mt-5 min-w-0">
    <div class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p class="font-semibold">Gerbang Parent Portal</p>
      <p class="mt-1">
        Orang tua baru mendapat akses Parent Portal setelah Pembayaran Tahap Awal lunas dan terverifikasi —
        tanda keseriusan calon siswa masuk SMP/SMK Darqia. Info tagihan dikirim lewat WA karena portal belum aktif sebelum lunas.
        Nominal tahap awal mengikuti paket Kode Keuangan spmb1 (SPMB Gelombang 1) calon bila terpasang; selain itu nominal setingan di bawah. Ini bukan tagihan Tingkat 1 penuh — gerbang portal terbuka setelah nominal tahap awal ini lunas.
      </p>
      <p v-if="!lengkap.lengkap" class="mt-2 font-semibold text-rose-700">
        Setingan belum lengkap ({{ lengkap.kurang.join(', ') }}) — kirim otomatis tagihan ditahan sampai dilengkapi.
      </p>
    </div>

    <div class="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
      <div class="min-w-0 rounded-xl border border-slate-200 p-4">
        <h3 class="text-sm font-semibold">Nominal Tahap Awal</h3>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div class="min-w-0">
            <label :class="kelasLabel" for="ta-nominal-smk">SMK (Rp)</label>
            <input id="ta-nominal-smk" v-model.number="f.nominalSmk" type="number" min="0" step="1000" :class="kelasInput">
            <p class="mt-1 text-xs text-slate-500">{{ formatRupiahTahapAwal(f.nominalSmk) }} · bawaan dari paket spmb1 SPMB Gelombang 1 (potongan 70%)</p>
          </div>
          <div class="min-w-0">
            <label :class="kelasLabel" for="ta-nominal-smp">SMP (Rp)</label>
            <input id="ta-nominal-smp" v-model.number="f.nominalSmp" type="number" min="0" step="1000" :class="kelasInput">
            <p class="mt-1 text-xs" :class="f.nominalSmpSementara ? 'font-semibold text-amber-700' : 'text-slate-500'">
              {{ formatRupiahTahapAwal(f.nominalSmp) }}{{ f.nominalSmpSementara ? ' · SEMENTARA, sesuaikan dengan ketetapan sekolah' : '' }}
            </p>
          </div>
        </div>
        <label class="mt-3 flex items-center gap-2 text-sm text-slate-700">
          <input v-model="f.nominalSmpSementara" type="checkbox" class="h-4 w-4 accent-[#123A7D]">
          Nominal SMP masih sementara
        </label>
        <p class="mt-4 text-sm font-medium text-slate-700">Nominal khusus jurusan SMK <span class="font-normal text-slate-500">(0 = ikut nominal SMK umum)</span></p>
        <div class="mt-2 grid gap-3 sm:grid-cols-3">
          <div v-for="j in (['AKL', 'TBSM', 'TKJ'] as const)" :key="j" class="min-w-0">
            <label :class="kelasLabel" :for="`ta-jurusan-${j}`">{{ j }} (Rp)</label>
            <input :id="`ta-jurusan-${j}`" v-model.number="f.nominalJurusanSmk[j]" type="number" min="0" step="1000" :class="kelasInput">
          </div>
        </div>
      </div>

      <div class="min-w-0 rounded-xl border border-slate-200 p-4">
        <h3 class="text-sm font-semibold">Batas Bayar &amp; Cara Bayar</h3>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div class="min-w-0">
            <label :class="kelasLabel" for="ta-batas-mode">Mode batas bayar</label>
            <select id="ta-batas-mode" v-model="f.batasMode" :class="kelasInput">
              <option value="hari">Sekian hari setelah dinyatakan diterima</option>
              <option value="tanggal">Tanggal tetap</option>
            </select>
          </div>
          <div v-if="f.batasMode === 'hari'" class="min-w-0">
            <label :class="kelasLabel" for="ta-batas-hari">Jumlah hari</label>
            <input id="ta-batas-hari" v-model.number="f.batasHari" type="number" min="1" max="90" :class="kelasInput">
          </div>
          <div v-else class="min-w-0">
            <label :class="kelasLabel" for="ta-batas-tanggal">Tanggal batas</label>
            <input id="ta-batas-tanggal" v-model="f.batasTanggal" type="date" :class="kelasInput">
          </div>
        </div>
        <div class="mt-3 min-w-0">
          <label :class="kelasLabel" for="ta-cara-bayar">Cara pembayaran <span class="font-normal text-slate-500">(masuk variabel {cara_bayar})</span></label>
          <textarea id="ta-cara-bayar" v-model="f.caraBayar" rows="3" :class="kelasInput" placeholder="Contoh: Transfer Bank BRI … a.n. …, atau bayar langsung ke Staf TU sekolah pada jam kerja." />
        </div>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div class="min-w-0">
            <label :class="kelasLabel" for="ta-bukti">Bukti pembayaran</label>
            <select id="ta-bukti" v-model="f.bukti" :class="kelasInput">
              <option value="wa">Kirim ke WA admin</option>
              <option value="upload">Upload lewat tautan</option>
            </select>
          </div>
          <div class="min-w-0">
            <label :class="kelasLabel" for="ta-lewat-batas">Lewat batas belum bayar</label>
            <select id="ta-lewat-batas" v-model="f.lewatBatas" :class="kelasInput">
              <option value="tunggu">Tunggu konfirmasi admin</option>
              <option value="tandai">Tandai kursi dapat dilepas ke cadangan</option>
            </select>
          </div>
        </div>
        <p class="mt-2 text-xs text-slate-500">Lewat batas tidak pernah membatalkan pendaftaran otomatis — keputusan akhir tetap admin.</p>
      </div>
    </div>

    <div class="mt-4 rounded-xl border border-slate-200 p-4">
      <h3 class="text-sm font-semibold">Kirim Otomatis</h3>
      <label class="mt-3 flex items-start gap-2 text-sm text-slate-700">
        <input v-model="f.kirimTagihanOtomatis" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#123A7D]">
        <span><b>Tagihan otomatis</b> — WA Tagihan Pembayaran Tahap Awal masuk antrean saat calon dinyatakan Lulus / tercatat sebagai Siswa SPMB (satu kali per calon).</span>
      </label>
      <label class="mt-2 flex items-start gap-2 text-sm text-slate-700">
        <input v-model="f.kirimLunasOtomatis" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#123A7D]">
        <span><b>Akses portal setelah lunas</b> — tombol Kirim Akses di Langkah 5 hanya bekerja untuk yang pembayaran tahap awalnya lunas, memakai template Lunas Tahap Awal. Matikan saklar ini untuk menahan pengiriman akses.</span>
      </label>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" :disabled="flow.sedangSimpanTahapAwal" class="min-h-[44px] rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4FD0] disabled:opacity-50" @click="flow.simpanTahapAwal()">
          {{ flow.sedangSimpanTahapAwal ? 'Menyimpan…' : 'Simpan Setingan Tahap Awal' }}
        </button>
        <span class="text-xs text-slate-500">Hanya superadmin / pengelola SPMB yang bisa menyimpan. Template-nya diubah di tab Template.</span>
      </div>
    </div>
  </div>
</template>
