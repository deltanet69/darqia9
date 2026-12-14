<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { JENIS_TEMPLATE, TAG_AKSES, TAG_TEMPLATE, type SpmbFlow, type Tpl, type WaLogRow } from '~/composables/useSpmbFlow'
import { FUNGSI_WA, dalamJamKirim, estimasiKirimWa, labelSumberWa, penjelasanGalatWa } from '~/utils/spmbFlowCore'

// Langkah 2 — Kirim Notifikasi WhatsApp: template, pilih penerima, log & antrean kirim.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()
const flow = props.flow
onMounted(() => { void flow.muatLog() })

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
const TAB_LOG = [
  { id: 'antre', l: 'Antrean' }, { id: 'semua', l: 'Semua Log' },
  { id: 'terkirim', l: 'Terkirim' }, { id: 'gagal', l: 'Gagal' }
] as const
const hitungTab = (id: string) => {
  const r = flow.logRingkas
  if (!r) return 0
  return id === 'semua' ? r.total : (r as any)[id] || 0
}
let cariTimer: ReturnType<typeof setTimeout> | undefined
const ketikCari = (v: string) => {
  clearTimeout(cariTimer)
  cariTimer = setTimeout(() => flow.cariLog(v), 400)
}
const sumberBaris = (r: WaLogRow) => [labelSumberWa(r.sumber), r.dikirimOleh].filter(Boolean).join(' · ')
const hitungSegmen = (rows: WaLogRow[], keadaan: string) => rows.filter(r => r.keadaan === keadaan).length
const ringkasJenis = (perJenis?: Record<string, number>) =>
  Object.entries(perJenis || {}).map(([label, n]) => `${label} ${n}×`).join(' · ')
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Notifikasi WhatsApp</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Pilih template, centang wali yang mau dikirimi. Pesan terkirim satu per satu (jeda 15–30 detik, pukul 06.00–21.00 WIB) supaya nomor sekolah aman dari banned.</p>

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
    <p class="mt-2 text-xs text-slate-400">Template bertanda Sistem dipakai otomatis oleh tombol-tombol di Tes &amp; Wawancara dan Keputusan (kirim link tes, kabar hasil) — isinya tetap boleh diubah di sini.</p>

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

    <!-- (e) log & antrean WA terstruktur per fungsi/template -->
    <div class="mt-6 min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-[15px] font-semibold">Log &amp; Antrean WA</h3>
        <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="dalamJamKirim() ? pill.ok : pill.warn">{{ dalamJamKirim() ? 'Jam kirim aktif' : 'Menunggu jam kirim' }} · 06.00–21.00 WIB · jeda 15–30 dtk</span>
        <span class="flex-1" />
        <button type="button" :disabled="flow.logMemuat" class="text-xs font-medium text-[#2563EB] disabled:opacity-50" @click="flow.muatLog()">{{ flow.logMemuat ? 'Memuat…' : 'Segarkan' }}</button>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-bold text-amber-600">{{ flow.logRingkas?.antre ?? 0 }}</p><p class="text-xs text-slate-500">Dalam antrean</p></div>
        <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-bold text-emerald-600">{{ flow.logRingkas?.terkirim ?? 0 }}</p><p class="text-xs text-slate-500">Terkirim (tercatat)</p></div>
        <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-bold text-rose-600">{{ flow.logRingkas?.gagal ?? 0 }}</p><p class="text-xs text-slate-500">Gagal — perlu tindakan</p></div>
        <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-bold">{{ flow.logRingkas?.total ?? 0 }}</p><p class="text-xs text-slate-500">Total log {{ jenjang }}</p></div>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <button v-for="t in TAB_LOG" :key="t.id" type="button" class="rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition" :class="flow.logTab === t.id ? 'border-[#123A7D] bg-[#123A7D] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'" @click="flow.setLogTab(t.id)">{{ t.l }} <span class="font-normal opacity-75">({{ hitungTab(t.id) }})</span></button>
      </div>
      <div class="mt-2 flex min-w-0 gap-1.5 overflow-x-auto pb-1">
        <button type="button" class="flex-none rounded-full border px-3 py-1 text-[12.5px] transition" :class="flow.logFungsi === 'semua' ? 'border-blue-200 bg-blue-50 font-semibold text-[#123A7D]' : 'border-slate-200 bg-slate-50 text-slate-600'" @click="flow.setLogFungsi('semua')">Semua fungsi</button>
        <button v-for="f in FUNGSI_WA" :key="f.id" type="button" class="flex-none rounded-full border px-3 py-1 text-[12.5px] transition" :class="flow.logFungsi === f.id ? 'border-blue-200 bg-blue-50 font-semibold text-[#123A7D]' : 'border-slate-200 bg-slate-50 text-slate-600'" @click="flow.setLogFungsi(f.id)">{{ f.nama }}</button>
      </div>
      <div class="mt-2 flex flex-wrap gap-2">
        <input type="search" aria-label="Cari log WA" placeholder="Cari nama anak, no. pendaftaran, atau nomor WA…" class="min-w-0 flex-1 basis-52 rounded-lg border border-slate-300 px-3 py-2 text-sm" @input="ketikCari(($event.target as HTMLInputElement).value)">
        <select aria-label="Filter template" class="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm" :value="flow.logTemplate" @change="flow.setLogTemplate(($event.target as HTMLSelectElement).value)">
          <option value="">Semua template</option>
          <option v-for="t in flow.logTemplateOpsi" :key="t.kunci" :value="t.kunci">{{ t.label }} ({{ t.total }})</option>
        </select>
        <select aria-label="Filter waktu" class="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm" :value="flow.logRentang" @change="flow.setLogRentang(($event.target as HTMLSelectElement).value)">
          <option value="semua">Semua waktu</option>
          <option value="hari">Hari ini</option>
          <option value="7hari">7 hari terakhir</option>
        </select>
      </div>

      <!-- Tab antrean: urutan kirim -->
      <div v-if="flow.logTab === 'antre'" class="mt-3 rounded-xl border border-slate-200">
        <div v-if="flow.logBaris.length" class="divide-y divide-slate-100">
          <div v-for="(r, i) in flow.logBaris" :key="r.id" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
            <span class="font-bold text-amber-600">#{{ i + 1 }}</span>
            <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.warn">Dalam Antrean</span>
            <span class="font-medium">{{ r.nama }}</span>
            <span class="text-slate-500">{{ r.label }}</span>
            <span class="text-xs text-slate-400">{{ r.tujuan }} · masuk {{ flow.fmtWaktu(r.dibuat_at) }} · perkiraan terkirim {{ estimasiKirimWa(i + 1) }}{{ dalamJamKirim() ? '' : ' sesudah jam kirim dibuka' }}</span>
          </div>
        </div>
        <p v-else class="px-4 py-6 text-center text-sm text-slate-400">{{ flow.logMemuat ? 'Memuat antrean…' : 'Antrean kosong — tidak ada pesan menunggu giliran. Di luar jam 06.00–21.00 WIB antrean menunggu jam kirim.' }}</p>
      </div>

      <!-- Tab log: terkelompok fungsi -> template -> batch -->
      <template v-else>
        <div v-for="g in flow.logGrup" :key="g.id" class="mt-4 min-w-0">
          <p class="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <span class="h-2.5 w-2.5 flex-none rounded-full" :style="{ background: g.warna }" />{{ g.nama }}
            <span v-if="g.hitung" class="font-medium normal-case tracking-normal text-slate-400">{{ g.hitung.total }} tercatat</span>
            <span class="flex-1 border-t border-slate-200" />
          </p>
          <div v-for="t in g.templates" :key="t.kunci" class="mt-2 overflow-hidden rounded-xl border border-slate-200">
            <button type="button" class="flex w-full flex-wrap items-center gap-x-2.5 gap-y-1 bg-slate-50/60 px-4 py-2.5 text-left text-sm" @click="flow.toggleGrupLog(t.kunci)">
              <span class="font-semibold">{{ t.label }}</span>
              <span v-if="t.hitung?.antre" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.warn">{{ t.hitung.antre }} antre</span>
              <span v-if="t.hitung" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.ok">{{ t.hitung.terkirim }} terkirim</span>
              <span v-if="t.hitung?.gagal" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.bad">{{ t.hitung.gagal }} gagal</span>
              <span class="flex-1" />
              <span class="text-xs text-slate-400">{{ flow.logGrupTutup.has(t.kunci) ? 'buka' : 'tutup' }}</span>
            </button>
            <div v-if="!flow.logGrupTutup.has(t.kunci)">
              <template v-for="(seg, si) in t.segmen" :key="seg.batchId || `satuan-${si}`">
                <p v-if="seg.batchId" class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-100 bg-slate-50 px-4 py-2 text-[12.5px] text-slate-600">
                  <span class="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-[#2563EB]">Batch</span>
                  {{ flow.fmtWaktu(seg.rows[0]?.dibuat_at) }} · {{ seg.rows.length }} penerima termuat
                  <span v-if="hitungSegmen(seg.rows, 'terkirim')" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.ok">{{ hitungSegmen(seg.rows, 'terkirim') }} terkirim</span>
                  <span v-if="hitungSegmen(seg.rows, 'gagal')" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.bad">{{ hitungSegmen(seg.rows, 'gagal') }} gagal</span>
                  <span v-if="hitungSegmen(seg.rows, 'antre')" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.warn">{{ hitungSegmen(seg.rows, 'antre') }} antre</span>
                </p>
                <div v-for="r in seg.rows" :key="r.id" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-sm">
                  <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pillAntrean(r.keadaan)">{{ labelAntrean(r.keadaan) }}</span>
                  <span class="font-medium">{{ r.nama }}</span>
                  <span class="text-xs text-slate-400">{{ r.reg_id }} · {{ r.tujuan }} · {{ flow.fmtWaktu(r.terkirim_at || r.dibuat_at) }}<template v-if="sumberBaris(r)"> · {{ sumberBaris(r) }}</template><template v-if="r.percobaan > 1"> · percobaan {{ r.percobaan }}×</template><template v-if="r.ulangDari"> · kirim ulang dari log #{{ r.ulangDari }}</template></span>
                  <span v-if="r.lampiranAda" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.mut">lampiran</span>
                  <span class="flex-1" />
                  <button type="button" class="rounded-lg border border-slate-200 px-3 py-1 text-[12.5px] font-semibold text-[#123A7D] transition hover:bg-slate-50" @click="flow.toggleIsiLog(r.id)">{{ flow.logIsiBuka.has(r.id) ? 'Tutup isi' : 'Lihat isi' }}</button>
                  <button v-if="r.keadaan === 'gagal' && r.fungsi !== 'akses'" type="button" :disabled="flow.logUlangId === r.id" class="rounded-lg bg-[#128C4B] px-3 py-1 text-[12.5px] font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimUlangLog(r)">{{ flow.logUlangId === r.id ? 'Mengantrekan…' : 'Kirim ulang' }}</button>
                  <div v-if="r.keadaan === 'gagal'" class="w-full rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-900">
                    <b>Kenapa gagal:</b> {{ penjelasanGalatWa(r.galat) }}
                    <code v-if="r.galat" class="mt-1 block break-words text-[11.5px] text-rose-700">Detail teknis: {{ r.galat }}</code>
                  </div>
                  <pre v-if="flow.logIsiBuka.has(r.id)" class="w-full whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2 font-sans text-[12.5px] text-slate-600">{{ r.isi }}</pre>
                </div>
              </template>
            </div>
          </div>
        </div>
        <p v-if="!flow.logGrup.length" class="mt-3 rounded-xl border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">{{ flow.logMemuat ? 'Memuat log WA…' : 'Tidak ada log WA yang cocok dengan filter ini.' }}</p>
      </template>

      <button v-if="flow.logBaris.length < flow.logTotal" type="button" :disabled="flow.logMemuat" class="mt-3 w-full rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#123A7D] transition hover:bg-slate-50 disabled:opacity-50" @click="flow.muatLog(true)">
        {{ flow.logMemuat ? 'Memuat…' : `Muat 50 log berikutnya (${flow.logBaris.length} dari ${flow.logTotal} tampil)` }}
      </button>
      <p class="mt-2 text-xs text-slate-400">Semua jalur WA SPMB tercatat di sini: pendaftaran otomatis, perubahan status, kirim massal, link tes, hasil, dan akses portal. Log lama tidak lagi hilang dari tampilan.</p>
    </div>
  </section>
</template>
