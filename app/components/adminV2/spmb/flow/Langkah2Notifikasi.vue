<script setup lang="ts">
import { ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { JENIS_TEMPLATE, TAG_AKSES, TAG_TEMPLATE, type SpmbFlow, type Tpl } from '~/composables/useSpmbFlow'

// Langkah 2 — Kirim Notifikasi WhatsApp: template, pilih penerima, antrean kirim.
defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

const isiEl = ref<HTMLTextAreaElement | null>(null)

const warnaTpl = (t: Tpl) =>
  t.jenis === 'Pengingat' ? '#f59e0b'
    : t.jenis.startsWith('Alert') ? '#dc2626'
      : t.jenis.startsWith('Sistem') ? '#64748b'
        : '#2563eb'

const PILIH_CEPAT = [
  { mode: 'semua', l: 'Semua' },
  { mode: 'kosong', l: 'Kosongkan' },
  { mode: 'belumtes', l: 'Belum Tes' },
  { mode: 'diingatkan', l: 'Diingatkan tapi Belum Tes' },
  { mode: 'belumwawancara', l: 'Belum Wawancara' }
] as const

const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500'
}
const pillAntrean = (k: string) => k === 'terkirim' ? pill.ok : k === 'gagal' ? pill.bad : k === 'batal' ? pill.mut : pill.warn
const labelAntrean = (k: string) => k === 'terkirim' ? 'Terkirim' : k === 'gagal' ? 'Gagal' : k === 'batal' ? 'Dibatalkan' : 'Dalam Antrean'
const ringkasJenis = (perJenis?: Record<string, number>) =>
  Object.entries(perJenis || {}).map(([label, n]) => `${label} ${n}×`).join(' · ')
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Langkah 2 — Kirim Notifikasi WhatsApp</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Pilih template pesan, tulis isinya, lalu centang wali yang mau dikirimi — bisa satu orang atau banyak sekaligus. Pesan dikirim satu per satu dengan jeda acak 15–30 detik supaya nomor sekolah aman dari banned WhatsApp. Antrean hanya berjalan pukul 06.00–21.00 WIB.</p>

    <!-- (a) template -->
    <p class="mt-5 text-sm font-semibold">1) Pilih Template Pesan <span class="font-normal text-slate-500">— dibuat &amp; disimpan oleh admin sendiri</span></p>
    <div class="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      <button
        v-for="t in flow.templates" :key="t.id" type="button"
        class="tplrow flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition"
        :class="flow.tplPilihId === t.id ? 'border-[#123A7D] bg-blue-50' : 'border-slate-200 hover:border-slate-300'"
        @click="flow.pilihTpl(t)"
      >
        <span class="h-2.5 w-2.5 flex-none rounded-full" :style="{ background: warnaTpl(t) }" />
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ t.nama }}</span>
          <span class="block text-xs text-slate-500">{{ t.jenis }}</span>
        </span>
        <span v-if="flow.tplPilihId === t.id" class="rounded-full bg-[#123A7D] px-2 py-0.5 text-xs font-medium text-white">Dipakai</span>
      </button>
      <button type="button" class="rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50" @click="flow.tplBaru()">+ Buat Template Baru</button>
    </div>
    <p class="mt-2 text-xs text-slate-400">Template bertanda Sistem dipakai otomatis oleh tombol-tombol di Langkah 3 &amp; 4 (kirim link tes, kabar hasil) — isinya tetap boleh diubah di sini.</p>

    <!-- (a) isi pesan -->
    <p class="mt-5 text-sm font-semibold">2) Isi Pesan <span class="font-normal text-slate-500">— klik tombol kode untuk menyisipkan data otomatis</span></p>
    <div class="mt-2 grid gap-3 sm:grid-cols-2">
      <div>
        <label class="text-sm" for="spmb-tpl-nama">Nama Template</label>
        <input id="spmb-tpl-nama" v-model="flow.tplForm.nama" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Contoh: Pengingat Jadwal Tes">
      </div>
      <div>
        <label class="text-sm" for="spmb-tpl-jenis">Jenis</label>
        <select id="spmb-tpl-jenis" v-model="flow.tplForm.jenis" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option v-for="j in JENIS_TEMPLATE" :key="j">{{ j }}</option>
        </select>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap gap-1.5">
      <button
        v-for="tag in (flow.tplTerpilih?.kunci === 'akses_portal' ? [...TAG_TEMPLATE, ...TAG_AKSES] : TAG_TEMPLATE)" :key="tag" type="button"
        class="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs text-[#123A7D] transition hover:bg-blue-100"
        @click="flow.sisipTag(tag, isiEl)"
      >{{ tag }}</button>
    </div>
    <textarea ref="isiEl" v-model="flow.tplForm.isi" rows="8" aria-label="Isi pesan" class="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
    <div class="mt-2 flex flex-wrap gap-2">
      <button type="button" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.simpanTpl()">Simpan Template</button>
      <button v-if="flow.tplTerpilih && !flow.tplTerpilih.kunci" type="button" class="rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50" @click="flow.hapusTpl()">Hapus Template</button>
    </div>

    <!-- (b)(c) penerima -->
    <p class="mt-6 text-sm font-semibold">3) Siapa yang Dikirim? <span class="font-normal text-slate-500">— daftar ini menampilkan status lengkap tiap anak supaya tidak salah kirim</span></p>
    <div class="mt-2 flex flex-wrap items-center gap-1.5">
      <span class="mr-1 text-xs text-slate-500">Pilihan cepat:</span>
      <button
        v-for="p in PILIH_CEPAT" :key="p.mode" type="button"
        class="rounded-full px-3 py-1.5 text-xs font-medium transition"
        :class="p.mode === 'diingatkan' ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
        @click="flow.pilihCepat(p.mode)"
      >{{ p.l }}</button>
    </div>
    <div class="mt-2 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[940px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="w-10 px-3 py-2.5" />
            <th class="px-2 py-2.5 font-medium">Anak</th>
            <th class="px-2 py-2.5 font-medium">Wali &amp; WA</th>
            <th class="px-2 py-2.5 font-medium">Pendaftaran &amp; Berkas</th>
            <th class="px-2 py-2.5 font-medium">Tes &amp; Wawancara</th>
            <th class="px-3 py-2.5 font-medium">Riwayat WA</th>
            <th class="px-3 py-2.5 font-medium">Kartu Tes</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in flow.baris" :key="b.id" class="border-t border-slate-100 align-top">
            <td class="px-3 py-3"><input type="checkbox" class="h-4 w-4 accent-[#123A7D]" :aria-label="`Pilih ${b.r.s_nama}`" :checked="flow.pilihWa.has(b.id)" @change="flow.toggleWa(b.id, ($event.target as HTMLInputElement).checked)"></td>
            <td data-label="Anak" class="px-2 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }} · Gel. {{ b.gel }}</span>
            </td>
            <td data-label="Wali &amp; WA" class="px-2 py-3">
              {{ b.r.o_nama }}
              <span class="block text-xs text-slate-400">{{ b.r.o_hp }}</span>
            </td>
            <td data-label="Pendaftaran" class="px-2 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.bayar ? pill.ok : b.ditolak ? pill.bad : pill.warn">{{ b.bayar ? 'Terbayar' : b.ditolak ? 'Ditolak' : 'Menunggu Verifikasi' }}</span>
              <span class="mt-1 block text-xs text-slate-500">{{ b.berkas }}/5 berkas</span>
            </td>
            <td data-label="Tes &amp; Wawancara" class="px-2 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.tes ? pill.ok : pill.bad">{{ b.tes ? `Sudah Tes · Skor ${b.tes.skor}` : 'Belum Tes' }}</span>
              <span class="mt-1 block">
                <span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.waw?.status === 'Selesai' ? pill.ok : pill.mut">{{ b.waw?.status === 'Selesai' ? `Sudah Wawancara · ${b.waw.skor ?? '—'}` : b.waw?.status === 'Terjadwal' ? 'Wawancara Terjadwal' : 'Belum Wawancara' }}</span>
              </span>
            </td>
            <td data-label="Riwayat WA" class="px-3 py-3 text-[13px]">
              <template v-if="b.riw && b.riw.total">
                {{ b.riw.terakhirLabel }} · {{ flow.fmtWaktu(b.riw.terakhirWaktu) }}
                <span v-if="ringkasJenis(b.riw.perJenis)" class="block text-xs text-slate-400">{{ ringkasJenis(b.riw.perJenis) }}</span>
              </template>
              <span v-else class="text-slate-400">Belum pernah dikirimi WA</span>
              <span v-if="!b.tes && (b.riw?.pengingat || 0) >= 1" class="mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.warn">Sudah diingatkan {{ b.riw?.pengingat }}× — belum tes juga</span>
            </td>
            <td class="px-3 py-3"><button type="button" class="whitespace-nowrap rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.cetakKartu([b.id], true)">Unduh Kartu</button></td>
          </tr>
          <tr v-if="!flow.baris.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
        </tbody>
      </table>
    </div>

    <!-- (d) kirim -->
    <div class="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" :disabled="flow.mengirimWa || !flow.pilihWa.size" class="rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimWa()">
        {{ flow.mengirimWa ? 'Memproses…' : `Kirim Notifikasi (${flow.pilihWa.size})` }}
      </button>
      <button type="button" :disabled="!flow.pilihWa.size" class="rounded-lg border border-[#2563EB] px-4 py-2.5 text-sm font-semibold text-[#2563EB] transition hover:bg-blue-50 disabled:opacity-50" @click="flow.cetakKartu([...flow.pilihWa])">Cetak Kartu Tes ({{ flow.pilihWa.size }})</button>
      <p v-if="flow.tplBerubah" class="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">Isi template sudah diubah tapi belum disimpan — klik Simpan Template dulu, karena yang terkirim adalah versi yang tersimpan.</p>
      <p class="text-xs text-slate-500">
        <template v-if="flow.pilihWa.size">Klik Kirim: {{ flow.pilihWa.size }} pesan masuk antrean lalu dikirim otomatis di latar belakang, satu per satu, perkiraan {{ flow.estimasiWa }} (jeda acak 15–30 detik, aman dari banned).</template>
        <template v-else>Centang penerima dulu. Setelah klik Kirim, pesan masuk antrean dan dikirim otomatis satu per satu (jeda acak 15–30 detik, pukul 06.00–21.00 WIB).</template>
      </p>
    </div>

    <!-- (e) antrean -->
    <div class="mt-5 rounded-xl border border-slate-200">
      <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h3 class="text-sm font-semibold">Antrean Pengiriman WA</h3>
        <button type="button" :disabled="flow.memuat" class="text-xs font-medium text-[#2563EB] disabled:opacity-50" @click="flow.muat()">{{ flow.memuat ? 'Memuat…' : 'Segarkan' }}</button>
      </div>
      <div v-if="flow.antreanJenjang.length" class="divide-y divide-slate-100">
        <div v-for="(a, i) in flow.antreanJenjang" :key="`${a.reg_id}-${a.dibuat_at}-${i}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
          <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pillAntrean(a.keadaan)">{{ labelAntrean(a.keadaan) }}</span>
          <span>{{ flow.namaDariReg(a.reg_id) }}</span>
          <span class="text-slate-500">{{ a.status }}</span>
          <span class="text-xs text-slate-400">{{ a.tujuan }} · {{ flow.fmtWaktu(a.terkirim_at || a.dibuat_at) }}</span>
          <span v-if="a.keadaan === 'gagal' && a.galat" class="w-full text-xs text-rose-500">{{ a.galat }}</span>
        </div>
      </div>
      <p v-else class="px-4 py-6 text-center text-sm text-slate-400">Antrean kosong — belum ada pesan WA untuk {{ jenjang }}.</p>
    </div>
  </section>
</template>
