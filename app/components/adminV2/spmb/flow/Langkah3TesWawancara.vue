<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { SpmbFlow } from '~/composables/useSpmbFlow'

// Langkah 3 — Tes & Wawancara: jadwal tes, Bank Soal SPMB, hasil tes, wawancara orang tua.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

type Sub = 'jadwal' | 'banksoal' | 'hasiltes' | 'wawancara'
const sub = ref<Sub>('jadwal')
const SUB_LIST: Array<{ k: Sub, l: string }> = [
  { k: 'jadwal', l: 'Jadwal Tes' },
  { k: 'banksoal', l: 'Bank Soal SPMB' },
  { k: 'hasiltes', l: 'Hasil Tes' },
  { k: 'wawancara', l: 'Wawancara' }
]

const HURUF = ['A', 'B', 'C', 'D']
const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500',
  blue: 'bg-blue-50 text-blue-700'
}
const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'

const setJenjang = (j: 'SMP' | 'SMK') => props.flow.sets.filter(s => s.jenjang === j)

const statusTes = (b: SpmbFlow['baris'][number]) => {
  if (!b.tes) return { teks: 'Belum Tes', kelas: pill.mut }
  const batas = props.flow.batasTes(b.gel)
  return b.tes.skor >= batas
    ? { teks: `Lulus tes · min. ${batas}`, kelas: pill.ok }
    : { teks: `Di bawah ${batas}`, kelas: pill.bad }
}
const lulusTes = (b: SpmbFlow['baris'][number]) => !!b.tes && b.tes.skor >= props.flow.batasTes(b.gel)
const belumDiterima = computed(() => props.flow.lulusTes.filter(b => !b.studentId).length)

const filterW = ref<'semua' | 'akan' | 'sudah'>('semua')
const barisWawancara = computed(() => props.flow.baris.filter(b =>
  filterW.value === 'semua' ? true
    : filterW.value === 'sudah' ? b.waw?.status === 'Selesai'
      : b.waw?.status !== 'Selesai'
))
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Langkah 3 — Tes &amp; Wawancara</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Empat bagian: atur jadwal &amp; set soal dulu, soal disimpan di Bank Soal SPMB, nilai tes siswa masuk otomatis dari tes online, lalu catat hasil wawancara orang tua. Link tes tiap anak unik (sesuai nomor pendaftaran) dan baru terbuka 10 menit sebelum jam tes gelombangnya.</p>

    <div class="mt-4 flex flex-wrap gap-1.5">
      <button
        v-for="t in SUB_LIST" :key="t.k" type="button"
        class="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
        :class="sub === t.k ? 'bg-[#123A7D] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
        @click="sub = t.k"
      >{{ t.l }}</button>
    </div>

    <!-- Jadwal Tes -->
    <div v-if="sub === 'jadwal'" class="mt-4">
      <div class="grid items-start gap-4 xl:grid-cols-2">
        <div v-for="g in flow.gelombangList" :key="g.gelombang" class="rounded-xl border border-slate-200 p-4">
          <template v-if="flow.formGel[g.gelombang]">
            <h3 class="text-sm font-semibold">{{ g.label }}</h3>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label class="text-sm" :for="`gel-nama-${g.gelombang}`">Nama Gelombang</label>
                <input :id="`gel-nama-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.label" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-tes-${g.gelombang}`">Tanggal &amp; Jam Tes</label>
                <input :id="`gel-tes-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.tes_local" type="datetime-local" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-durasi-${g.gelombang}`">Durasi Tes (menit)</label>
                <input :id="`gel-durasi-${g.gelombang}`" v-model.number="flow.formGel[g.gelombang]!.durasi" type="number" min="5" max="600" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-kkm-${g.gelombang}`">Nilai Minimal Lulus (KKM)</label>
                <input :id="`gel-kkm-${g.gelombang}`" v-model.number="flow.formGel[g.gelombang]!.kkm" type="number" min="0" max="100" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-ruang-${g.gelombang}`">Ruang Tes (tercetak di kartu)</label>
                <input :id="`gel-ruang-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.ruang" maxlength="60" placeholder="Contoh: Lab Komputer 1" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-waw-${g.gelombang}`">Tanggal Wawancara Orang Tua</label>
                <input :id="`gel-waw-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.wawancara_tgl" type="date" :class="input">
              </div>
              <div>
                <label class="text-sm" :for="`gel-smp-${g.gelombang}`">Set Soal untuk SMP</label>
                <select :id="`gel-smp-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.set_smp_id" :class="input">
                  <option value="">— belum dipilih —</option>
                  <option v-for="s in setJenjang('SMP')" :key="s.id" :value="s.id">{{ s.nama }} ({{ s.soal.length }} soal)</option>
                </select>
              </div>
              <div>
                <label class="text-sm" :for="`gel-smk-${g.gelombang}`">Set Soal untuk SMK</label>
                <select :id="`gel-smk-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.set_smk_id" :class="input">
                  <option value="">— belum dipilih —</option>
                  <option v-for="s in setJenjang('SMK')" :key="s.id" :value="s.id">{{ s.nama }} ({{ s.soal.length }} soal)</option>
                </select>
              </div>
            </div>
            <p class="mt-3 text-xs text-slate-400">Link tes tiap anak terbuka 10 menit sebelum jam tes dan tertutup saat durasi tes habis.</p>
            <button type="button" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.simpanGelombang(g)">Simpan Jadwal {{ g.label }}</button>
          </template>
        </div>
      </div>
      <p v-if="!flow.gelombangList.length" class="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400">Belum ada gelombang. Klik tombol di bawah untuk menambahkan.</p>
      <button type="button" class="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50" @click="flow.tambahGelombang()">+ Tambah Gelombang</button>
    </div>

    <!-- Bank Soal SPMB -->
    <div v-else-if="sub === 'banksoal'" class="mt-4">
      <div class="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <p class="font-semibold">Bank Soal SPMB</p>
        <p class="mt-1">Bank Soal SPMB adalah tempat soal khusus tes masuk — terpisah dari Bank Soal LMS (yang itu untuk ujian harian/CBT siswa yang sudah bersekolah). Soal dikelompokkan dalam Set Soal per jenjang; tiap gelombang memakai satu set untuk SMP dan satu set untuk SMK (dipilih di tab Jadwal Tes).</p>
      </div>

      <div class="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <div v-for="s in flow.sets" :key="s.id" class="rounded-xl border border-slate-200 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold">
              {{ s.nama }}
              <span class="ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.blue">{{ s.soal.length }} soal</span>
              <span class="ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.mut">{{ s.jenjang }}</span>
            </h3>
            <button type="button" class="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50" @click="flow.hapusSet(s)">Hapus Set</button>
          </div>
          <ol v-if="s.soal.length" class="mt-3 divide-y divide-slate-100">
            <li v-for="(q, qi) in s.soal" :key="q.id" class="py-2.5 text-sm">
              <div class="flex items-start justify-between gap-2">
                <p><span class="text-slate-400">{{ qi + 1 }}.</span> {{ q.pertanyaan }}</p>
                <button type="button" class="flex-none rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50" :aria-label="`Hapus soal ${qi + 1}`" @click="flow.hapusSoal(q)">Hapus</button>
              </div>
              <ul class="mt-1.5 grid gap-1 sm:grid-cols-2">
                <li
                  v-for="(o, oi) in q.opsi" :key="oi"
                  class="rounded-lg px-2.5 py-1 text-[13px]"
                  :class="oi === q.kunci ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-50 text-slate-600'"
                >{{ HURUF[oi] }}. {{ o }}<span v-if="oi === q.kunci" class="ml-1 font-medium">✓</span></li>
              </ul>
            </li>
          </ol>
          <p v-else class="mt-3 text-sm text-slate-400">Belum ada soal. Tambahkan lewat form Tambah Soal Baru di bawah.</p>
        </div>
      </div>
      <p v-if="!flow.sets.length" class="mt-2 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400">Belum ada set soal. Buat set baru di bawah.</p>

      <div class="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <div class="rounded-xl border border-slate-200 p-4">
          <h3 class="text-sm font-semibold">Tambah Soal Baru</h3>
          <label class="mt-3 block text-sm" for="soal-set">Masukkan ke Set</label>
          <select id="soal-set" v-model="flow.formSoal.set_id" :class="input">
            <option value="">— pilih set —</option>
            <option v-for="s in flow.sets" :key="s.id" :value="s.id">{{ s.nama }} ({{ s.jenjang }})</option>
          </select>
          <label class="mt-3 block text-sm" for="soal-tanya">Pertanyaan</label>
          <textarea id="soal-tanya" v-model="flow.formSoal.pertanyaan" rows="3" :class="input" />
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            <div v-for="(k, i) in (['a', 'b', 'c', 'd'] as const)" :key="k">
              <label class="text-sm" :for="`soal-${k}`">Pilihan {{ HURUF[i] }}</label>
              <input :id="`soal-${k}`" v-model="flow.formSoal[k]" :class="input">
            </div>
          </div>
          <label class="mt-3 block text-sm" for="soal-kunci">Kunci Jawaban</label>
          <select id="soal-kunci" v-model.number="flow.formSoal.kunci" :class="input">
            <option v-for="(h, i) in HURUF" :key="h" :value="i">{{ h }}</option>
          </select>
          <button type="button" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.tambahSoal()">Simpan Soal ke Bank Soal</button>
        </div>

        <div class="rounded-xl border border-slate-200 p-4">
          <h3 class="text-sm font-semibold">Buat Set Soal Baru</h3>
          <label class="mt-3 block text-sm" for="set-baru">Nama Set (untuk {{ jenjang }})</label>
          <input id="set-baru" v-model="flow.setBaruNama" :class="input" :placeholder="`Contoh: Set Soal ${jenjang} — Gelombang 3`">
          <button type="button" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.buatSet()">Buat Set</button>
          <p class="mt-2 text-xs text-slate-400">Setelah dibuat, isi soalnya lewat form Tambah Soal Baru, lalu pilih set-nya di tab Jadwal Tes.</p>
        </div>
      </div>
    </div>

    <!-- Hasil Tes -->
    <div v-else-if="sub === 'hasiltes'" class="mt-4">
      <div class="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <p class="font-semibold">Hasil Tes</p>
        <p class="mt-1">Nilai muncul otomatis begitu anak selesai tes dari link uniknya — petugas tidak perlu input nilai. Siswa yang lulus tes (skor minimal 75) bisa langsung diterima sebagai siswa dan dikabari lewat WA dari tabel ini, tanpa pindah menu. Tombol Kirim Link Tes memasukkan pesan berisi link tes anak ke antrean WA.</p>
      </div>
      <button v-if="belumDiterima" type="button" :disabled="flow.sedangTerima" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1D4FD0] disabled:opacity-50" @click="flow.terimaSemua()">
        {{ flow.sedangTerima ? 'Memproses…' : `Terima Semua yang Lulus Tes (${belumDiterima})` }}
      </button>
      <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table class="tabel-kartu w-full min-w-[760px] text-left text-sm font-normal">
          <thead>
            <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th class="px-4 py-2.5 font-medium">No. Pendaftaran</th>
              <th class="px-3 py-2.5 font-medium">Nama</th>
              <th class="px-3 py-2.5 font-medium">Gel.</th>
              <th class="px-3 py-2.5 font-medium">Benar</th>
              <th class="px-3 py-2.5 font-medium">Skor</th>
              <th class="px-3 py-2.5 font-medium">Status</th>
              <th class="px-4 py-2.5 font-medium" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in flow.baris" :key="b.id" class="border-t border-slate-100 align-top">
              <td data-label="No. Pendaftaran" class="whitespace-nowrap px-4 py-3 text-slate-500">{{ b.id }}</td>
              <td data-label="Nama" class="px-3 py-3">{{ b.r.s_nama }}</td>
              <td data-label="Gel." class="px-3 py-3">{{ b.gel }}</td>
              <td data-label="Benar" class="whitespace-nowrap px-3 py-3">{{ b.tes ? `${b.tes.benar}/${b.tes.total}` : '—' }}</td>
              <td data-label="Skor" class="px-3 py-3">{{ b.tes ? b.tes.skor : '—' }}</td>
              <td data-label="Status" class="px-3 py-3">
                <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusTes(b).kelas">{{ statusTes(b).teks }}</span>
              </td>
              <td class="px-4 py-3 text-right">
                <button v-if="!b.tes" type="button" :disabled="flow.linkSedangKirim.has(b.id)" class="whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimLinkTes(b.id)">{{ flow.linkSedangKirim.has(b.id) ? 'Mengirim…' : 'Kirim Link Tes via WA' }}</button>
                <div v-else-if="lulusTes(b)" class="flex flex-wrap justify-end gap-2">
                  <span v-if="b.studentId" class="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium" :class="pill.ok">Sudah jadi siswa</span>
                  <button v-else type="button" :disabled="flow.sedangTerima" class="whitespace-nowrap rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0] disabled:opacity-50" @click="flow.terimaSiswa([b.id])">Terima sebagai Siswa</button>
                  <span v-if="b.dikabari" class="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium" :class="pill.ok">WA hasil terkirim</span>
                  <button v-else-if="b.keputusan === 'Lulus'" type="button" class="whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F7A41]" @click="flow.kirimWaHasil([b.id])">Kirim WA Hasil</button>
                </div>
              </td>
            </tr>
            <tr v-if="!flow.baris.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">Belum ada pendaftar {{ jenjang }}.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Wawancara -->
    <div v-else class="mt-4">
      <div class="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <p class="font-semibold">Wawancara Orang Tua</p>
        <p class="mt-1">Daftar ini berisi semua pendaftar — yang akan wawancara dan yang sudah wawancara. Setelah wawancara selesai, ubah statusnya jadi Selesai, isi skor (0–100) dan catatan singkat, lalu Simpan.</p>
      </div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-for="f in [{ k: 'semua', l: 'Semua' }, { k: 'akan', l: 'Akan Wawancara' }, { k: 'sudah', l: 'Sudah Wawancara' }]" :key="f.k" type="button"
          class="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
          :class="filterW === f.k ? 'bg-[#123A7D] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
          @click="filterW = f.k as typeof filterW"
        >{{ f.l }}</button>
      </div>
      <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table class="tabel-kartu w-full min-w-[860px] text-left text-sm font-normal">
          <thead>
            <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th class="px-4 py-2.5 font-medium">Pendaftar</th>
              <th class="px-3 py-2.5 font-medium">Wali</th>
              <th class="px-3 py-2.5 font-medium">Tanggal</th>
              <th class="px-3 py-2.5 font-medium">Status</th>
              <th class="px-3 py-2.5 font-medium">Skor</th>
              <th class="px-3 py-2.5 font-medium">Catatan</th>
              <th class="px-4 py-2.5 font-medium" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in barisWawancara" :key="b.id" class="border-t border-slate-100 align-top">
              <td data-label="Pendaftar" class="px-4 py-3">
                {{ b.r.s_nama }}
                <span class="block text-xs text-slate-400">{{ b.id }}</span>
              </td>
              <td data-label="Wali" class="px-3 py-3">{{ b.r.o_nama }}</td>
              <td data-label="Tanggal" class="whitespace-nowrap px-3 py-3 text-slate-500">{{ flow.gelDari(b.gel)?.wawancara_tgl || '—' }}</td>
              <td data-label="Status" class="px-3 py-3">
                <select v-model="flow.wawForm[b.id]!.status" :aria-label="`Status wawancara ${b.r.s_nama}`" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                  <option>Belum Dijadwalkan</option>
                  <option>Terjadwal</option>
                  <option>Selesai</option>
                </select>
              </td>
              <td data-label="Skor" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.skor" type="number" min="0" max="100" placeholder="0–100" :aria-label="`Skor wawancara ${b.r.s_nama}`" class="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
              </td>
              <td data-label="Catatan" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.catatan" placeholder="Catatan singkat" :aria-label="`Catatan wawancara ${b.r.s_nama}`" class="w-48 rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
              </td>
              <td class="px-4 py-3 text-right">
                <button type="button" class="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.simpanWawancara(b.id)">Simpan</button>
              </td>
            </tr>
            <tr v-if="!barisWawancara.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">Tidak ada data pada saringan ini.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
