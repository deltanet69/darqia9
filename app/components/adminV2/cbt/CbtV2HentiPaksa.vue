<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import type { GradeType } from './cbtV2Data'
import { useAdminCbtData, type BarisBerlangsung, type RiwayatHentiPaksa } from '~/composables/useAdminCbtData'
import {
  KATEGORI_HENTI, LABEL_DIHENTIKAN_PAKSA, jendelaUjianLewat,
  validasiHentiPaksa, validasiPulihkanHenti
} from '~/utils/cbtHentiPaksa'

// Hentikan Paksa CBT per individu siswa (migrasi 0167, keputusan user 15 Des 2026).
// Panel ini hanya dirender untuk Superadmin; gerbang sebenarnya di RPC database
// (cbt_superadmin), bukan sekadar tombol disembunyikan. Pengawas/guru tetap hanya
// melihat Pelanggaran & Anti-Cheat + kode buka, lalu melapor ke Superadmin.
// Load ringan: 2 RPC agregat saat panel dibuka / Muat Ulang / sesudah aksi, tanpa polling.
interface Props { grade: GradeType }
const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'toast', msg: string): void }>()

const cbt = useAdminCbtData('cbt')
const baris = ref<BarisBerlangsung[]>([])
const riwayat = ref<RiwayatHentiPaksa[]>([])
const memuat = ref(false)
const galat = ref('')
const cari = ref('')
const filterRuang = ref('')
const filterStatus = ref('')

const fmtWaktu = (iso: string | null) => iso
  ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(iso)) + ' WIB'
  : '-'

const muat = async () => {
  if (memuat.value) return
  memuat.value = true
  try {
    const [daftar, audit] = await Promise.all([
      cbt.daftarBerlangsung(props.grade),
      cbt.riwayatHentiPaksa(props.grade)
    ])
    baris.value = daftar
    riwayat.value = audit
    galat.value = ''
  } catch (e) {
    galat.value = e instanceof Error ? e.message : 'Daftar siswa yang sedang ujian gagal dimuat.'
  } finally { memuat.value = false }
}
onMounted(() => { void muat() })
watch(() => props.grade, () => { void muat() })

const ruangOpsi = computed(() => [...new Set(baris.value.map(b => b.ruang).filter(Boolean) as string[])].sort())
const tampil = computed(() => baris.value.filter(b => {
  if (filterRuang.value && b.ruang !== filterRuang.value) return false
  if (filterStatus.value === 'berlangsung' && b.dihentikanPaksa) return false
  if (filterStatus.value === 'dihentikan' && !b.dihentikanPaksa) return false
  if (cari.value) {
    const q = cari.value.trim().toLowerCase()
    if (!b.nama.toLowerCase().includes(q) && !b.nis.includes(q)) return false
  }
  return true
}))
const jumlahBerlangsung = computed(() => baris.value.filter(b => !b.dihentikanPaksa).length)
const jumlahDihentikan = computed(() => baris.value.filter(b => b.dihentikanPaksa).length)

const LABEL_AKSI: Record<string, string> = {
  henti: 'Dihentikan paksa',
  pulihkan: 'Dipulihkan',
  jadwal_susulan: 'Dijadwalkan susulan'
}

/* Modal henti / pulihkan */
const target = ref<BarisBerlangsung | null>(null)
const mode = ref<'henti' | 'pulihkan'>('henti')
const kategori = ref('')
const catatan = ref('')
const sedangKirim = ref(false)
const galatModal = computed(() => mode.value === 'henti'
  ? validasiHentiPaksa(kategori.value, catatan.value)
  : validasiPulihkanHenti(catatan.value))
const jendelaLewatTarget = computed(() => !!target.value
  && jendelaUjianLewat(target.value.mulaiUjian, target.value.durasi, Date.now()))

const bukaModal = (b: BarisBerlangsung, m: 'henti' | 'pulihkan') => {
  target.value = b
  mode.value = m
  kategori.value = ''
  catatan.value = ''
}
const tutupModal = () => { if (!sedangKirim.value) target.value = null }

const konfirmasi = async () => {
  const t = target.value
  if (!t || sedangKirim.value || galatModal.value) return
  sedangKirim.value = true
  try {
    if (mode.value === 'henti') {
      const hasil = await cbt.hentiPaksa(t.assignmentId, kategori.value, catatan.value.trim())
      emit('toast', `Ujian ${t.nama} dihentikan paksa. Jawaban tersimpan ${hasil.terjawab}/${hasil.totalSoal} terkumpul dan dinilai apa adanya${hasil.menungguKoreksi ? `, ${hasil.menungguKoreksi} esai menunggu koreksi` : ''}.`)
    } else {
      const hasil = await cbt.pulihkanHentiPaksa(t.assignmentId, catatan.value.trim())
      emit('toast', hasil.jendelaLewat
        ? `Ujian ${t.nama} dipulihkan, tetapi jendela ujian asli sudah lewat. Jadwalkan susulan untuk melanjutkan.`
        : `Ujian ${t.nama} dipulihkan. Siswa melanjutkan dari jawaban terakhir, sisa waktu ${Math.floor(hasil.sisaDetik / 60)} menit.`)
    }
    target.value = null
    await muat()
  } catch (e) {
    emit('toast', e instanceof Error ? e.message : 'Aksi gagal dilakukan.')
  } finally { sedangKirim.value = false }
}
</script>

<template>
  <section class="bg-white border border-[#F5C6C0] rounded-2xl overflow-hidden shadow-sm">
    <div class="p-4 border-b border-[#EFF2F7] flex items-start gap-3 flex-wrap">
      <span class="w-9 h-9 rounded-xl bg-[#FDECEA] text-[#B42318] flex items-center justify-center shrink-0">
        <AdminV2Icon name="alert" :size="17" />
      </span>
      <div class="flex-1 min-w-[220px]">
        <h4 class="text-[13.5px] font-bold text-[#101828]">Hentikan Paksa Ujian Siswa <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FDECEA] text-[#B42318] align-middle">HANYA SUPERADMIN</span></h4>
        <p class="text-[11.5px] text-[#667085] mt-0.5 leading-relaxed">
          Untuk siswa yang ketahuan nyontek langsung di ruang dan tetap bandel. Wajib kategori alasan + catatan, tercatat di audit.
          Jawaban terakhir yang tersimpan tetap terkumpul dan dinilai apa adanya, tidak dibuat 0. Ujian bisa dipulihkan Superadmin.
        </p>
      </div>
      <div class="flex items-center gap-1.5 text-center">
        <div class="rounded-xl bg-[#F6F8FC] border border-[#E7EBF2] px-3 py-2">
          <b class="block text-[13px] font-extrabold text-[#101828]">{{ jumlahBerlangsung }}</b>
          <span class="text-[10px] text-[#667085] leading-tight block">Sedang<br>ujian</span>
        </div>
        <div class="rounded-xl bg-[#FDECEA] border border-[#F5C6C0] px-3 py-2">
          <b class="block text-[13px] font-extrabold text-[#B42318]">{{ jumlahDihentikan }}</b>
          <span class="text-[10px] text-[#B42318] leading-tight block">Dihentikan<br>paksa</span>
        </div>
      </div>
    </div>

    <div class="p-4 border-b border-[#EFF2F7] flex items-center gap-2.5 flex-wrap">
      <input v-model="cari" type="search" placeholder="Cari nama siswa / NIS..." class="flex-1 min-w-[180px] border border-[#E7EBF2] rounded-xl px-3.5 py-2.5 text-[12.5px] outline-none focus:border-[#1B5FD9]">
      <label class="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#98A2B3]">
        Ruang
        <select v-model="filterRuang" class="border border-[#E7EBF2] rounded-xl px-2.5 py-2.5 text-[12.5px] font-semibold text-[#101828] normal-case tracking-normal outline-none">
          <option value="">Semua Ruang</option>
          <option v-for="r in ruangOpsi" :key="r" :value="r">{{ r }}</option>
        </select>
      </label>
      <label class="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#98A2B3]">
        Status
        <select v-model="filterStatus" class="border border-[#E7EBF2] rounded-xl px-2.5 py-2.5 text-[12.5px] font-semibold text-[#101828] normal-case tracking-normal outline-none">
          <option value="">Semua Status</option>
          <option value="berlangsung">Sedang Ujian</option>
          <option value="dihentikan">{{ LABEL_DIHENTIKAN_PAKSA }}</option>
        </select>
      </label>
      <button type="button" class="px-3 py-2.5 rounded-xl border border-[#E7EBF2] text-[12px] font-bold text-[#344054] hover:bg-[#F6F8FC] disabled:opacity-60" :disabled="memuat" @click="muat">{{ memuat ? 'Memuat…' : 'Muat Ulang' }}</button>
    </div>

    <p v-if="galat" class="m-4 rounded-xl border border-[#F8D3CE] bg-[#FDECEA] px-4 py-3 text-xs font-semibold text-[#B42318]">{{ galat }}</p>
    <p v-else-if="memuat && !baris.length" class="py-10 text-center text-xs text-[#667085]">Memuat siswa yang sedang ujian…</p>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-left min-w-[980px]" style="table-layout:fixed">
        <colgroup>
          <col style="width:190px"><col style="width:170px"><col style="width:110px"><col style="width:110px">
          <col style="width:90px"><col style="width:170px"><col>
        </colgroup>
        <thead>
          <tr class="border-b border-[#EFF2F7] text-[10px] uppercase tracking-wider font-semibold text-[#98A2B3]">
            <th class="py-2.5 px-3">Nama Siswa &amp; Kelas</th>
            <th class="py-2.5 px-3">Mapel / Ujian</th>
            <th class="py-2.5 px-3">Ruang</th>
            <th class="py-2.5 px-3">Progres</th>
            <th class="py-2.5 px-3">Pelanggaran</th>
            <th class="py-2.5 px-3">Status</th>
            <th class="py-2.5 px-3 text-right">Aksi Superadmin</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#EFF2F7]">
          <tr v-for="b in tampil.slice(0, 100)" :key="b.assignmentId" class="hover:bg-[#F8FAFD]/70 align-middle">
            <td class="py-2.5 px-3 min-w-0">
              <b class="block text-[13px] font-semibold text-[#101828] truncate">{{ b.nama }}</b>
              <span class="block text-[11px] text-[#667085] truncate">{{ b.kelas }} &middot; NIS: {{ b.nis || '-' }}</span>
            </td>
            <td class="py-2.5 px-3 min-w-0">
              <b class="block text-[12.5px] font-medium text-[#344054] truncate">{{ b.mapel }}</b>
              <span class="block text-[11px] text-[#667085] truncate">{{ b.namaUjian }} &middot; {{ fmtWaktu(b.mulaiUjian) }}</span>
            </td>
            <td class="py-2.5 px-3 text-[12.5px] font-medium text-[#344054]">{{ b.ruang || '-' }}</td>
            <td class="py-2.5 px-3 text-[12.5px] font-semibold text-[#101828]">{{ b.terjawab }}/{{ b.totalSoal }}</td>
            <td class="py-2.5 px-3 text-[12.5px] font-semibold" :class="b.pelanggaran ? 'text-[#B54708]' : 'text-[#98A2B3]'">{{ b.pelanggaran }}x</td>
            <td class="py-2.5 px-3 min-w-0">
              <span v-if="b.dihentikanPaksa" class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-[#FDECEA] text-[#B42318]">{{ LABEL_DIHENTIKAN_PAKSA }}</span>
              <span v-else class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-[#E8F0FE] text-[#12459B]">Sedang Ujian</span>
              <span v-if="b.dihentikanPaksa" class="block text-[11px] text-[#667085] mt-1 truncate">{{ b.hentiAlasan }} &middot; {{ fmtWaktu(b.dihentikanPada) }}</span>
            </td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap">
              <button v-if="!b.dihentikanPaksa" type="button" class="px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-[#F04438] hover:bg-[#D92D20] text-white transition" @click="bukaModal(b, 'henti')">Hentikan Paksa</button>
              <button v-else type="button" class="px-3 py-1.5 rounded-lg text-[12px] font-semibold border border-[#E7EBF2] text-[#344054] hover:bg-[#F6F8FC] transition" @click="bukaModal(b, 'pulihkan')">Pulihkan</button>
            </td>
          </tr>
          <tr v-if="!tampil.length">
            <td colspan="7" class="py-10 text-center text-[#98A2B3]">
              <b class="text-xs text-[#344054] block">Tidak ada siswa yang sedang ujian</b>
              <span class="text-[11px]">Daftar ini hanya memuat siswa berstatus berlangsung dan yang sedang dihentikan paksa pada jenjang ini.</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="tampil.length > 100" class="px-4 py-2.5 text-[11px] text-[#667085] border-t border-[#EFF2F7]">Menampilkan 100 siswa pertama dari {{ tampil.length }}. Persempit dengan filter ruang / pencarian.</p>
    </div>

    <div v-if="riwayat.length" class="border-t border-[#EFF2F7] p-4">
      <h5 class="text-[12.5px] font-bold text-[#101828]">Riwayat Audit Hentikan Paksa</h5>
      <ul class="mt-2 divide-y divide-[#EFF2F7]">
        <li v-for="r in riwayat.slice(0, 20)" :key="r.id" class="py-2 flex items-start gap-3 flex-wrap">
          <span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" :class="r.aksi === 'henti' ? 'bg-[#FDECEA] text-[#B42318]' : 'bg-[#ECFDF3] text-[#067647]'">{{ LABEL_AKSI[r.aksi] ?? r.aksi }}</span>
          <span class="flex-1 min-w-[200px] text-[12px] text-[#344054]">
            <b class="font-semibold text-[#101828]">{{ r.nama }}</b> ({{ r.kelas }} &middot; {{ r.mapel }}) — {{ r.alasan }}. {{ r.catatan }}
          </span>
          <span class="text-[11px] text-[#98A2B3] whitespace-nowrap">{{ r.aktorNama }} &middot; {{ fmtWaktu(r.waktu) }}</span>
        </li>
      </ul>
    </div>

    <!-- Modal konfirmasi henti / pulihkan -->
    <div v-if="target" class="fixed inset-0 z-[120] flex items-center justify-center bg-[#101828]/60 p-4" role="dialog" aria-modal="true">
      <div class="w-full max-w-[520px] rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div class="p-5 border-b border-[#EFF2F7]">
          <h4 class="text-[15px] font-extrabold" :class="mode === 'henti' ? 'text-[#B42318]' : 'text-[#101828]'">
            {{ mode === 'henti' ? 'Hentikan Paksa Ujian Siswa Ini?' : 'Pulihkan Ujian Siswa Ini?' }}
          </h4>
          <p class="mt-1 text-[12.5px] text-[#475467] leading-relaxed">
            <b class="text-[#101828]">{{ target.nama }}</b> &middot; {{ target.kelas }} &middot; {{ target.mapel }}
            <span v-if="target.ruang"> &middot; {{ target.ruang }}</span>
            &middot; progres {{ target.terjawab }}/{{ target.totalSoal }} terjawab
          </p>
        </div>
        <div class="p-5 space-y-3.5">
          <template v-if="mode === 'henti'">
            <label class="block">
              <span class="block text-[11px] font-bold uppercase tracking-wider text-[#98A2B3] mb-1.5">Kategori Alasan (wajib)</span>
              <select v-model="kategori" class="w-full border border-[#E7EBF2] rounded-xl px-3 py-2.5 text-[13px] font-semibold outline-none focus:border-[#F04438]">
                <option value="">Pilih kategori alasan…</option>
                <option v-for="k in KATEGORI_HENTI" :key="k.kunci" :value="k.kunci">{{ k.label }}</option>
              </select>
            </label>
            <ul class="text-[12px] text-[#475467] leading-relaxed list-disc pl-5 space-y-1">
              <li>Ujian siswa langsung berakhir; layar siswa menampilkan <b>Ujian Dihentikan Superadmin</b>.</li>
              <li>Jawaban terakhir yang tersimpan di server tetap terkumpul dan dinilai apa adanya, <b>tidak dibuat 0</b>.</li>
              <li>Siswa tidak bisa melanjutkan walau memuat ulang halaman atau masuk kembali, sampai dipulihkan Superadmin.</li>
              <li>Penghentian tercatat permanen di audit: siapa, kapan, kategori, dan catatan.</li>
            </ul>
          </template>
          <template v-else>
            <p class="text-[12px] text-[#475467] leading-relaxed">
              Dihentikan karena <b>{{ target.hentiAlasan }}</b> pada {{ fmtWaktu(target.dihentikanPada) }}<span v-if="target.hentiOleh"> oleh {{ target.hentiOleh }}</span>.
              Siswa melanjutkan dari jawaban terakhir yang tersimpan, sisa waktu sama seperti saat dihentikan. Riwayat penghentian tetap tercatat.
            </p>
            <p v-if="jendelaLewatTarget" class="rounded-xl border border-[#FDE68A] bg-[#FFFAEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#B54708]">
              Jendela ujian asli sudah lewat. Sesudah dipulihkan, siswa tetap perlu dijadwalkan susulan untuk melanjutkan.
            </p>
          </template>
          <label class="block">
            <span class="block text-[11px] font-bold uppercase tracking-wider text-[#98A2B3] mb-1.5">Catatan (wajib)</span>
            <textarea v-model="catatan" rows="3" maxlength="1000" class="w-full border border-[#E7EBF2] rounded-xl px-3 py-2.5 text-[13px] outline-none focus:border-[#1B5FD9]" :placeholder="mode === 'henti' ? 'Contoh: tertangkap membuka HP kedua di bawah meja, sudah ditegur dua kali.' : 'Contoh: terbukti salah tuduh setelah diperiksa panitia.'" />
          </label>
          <p v-if="galatModal" class="text-[12px] font-semibold text-[#B54708]">{{ galatModal }}</p>
        </div>
        <div class="p-5 pt-0 flex items-center justify-end gap-2.5">
          <button type="button" class="px-4 py-2.5 rounded-xl border border-[#E7EBF2] text-[12.5px] font-bold text-[#344054] hover:bg-[#F6F8FC] disabled:opacity-60" :disabled="sedangKirim" @click="tutupModal">Batal</button>
          <button
            type="button"
            class="px-4 py-2.5 rounded-xl text-[12.5px] font-extrabold text-white transition disabled:opacity-50"
            :class="mode === 'henti' ? 'bg-[#F04438] hover:bg-[#D92D20]' : 'bg-[#059669] hover:bg-[#047857]'"
            :disabled="sedangKirim || !!galatModal"
            @click="konfirmasi"
          >{{ sedangKirim ? 'Memproses…' : mode === 'henti' ? 'Ya, Hentikan Paksa' : 'Ya, Pulihkan' }}</button>
        </div>
      </div>
    </div>
  </section>
</template>
