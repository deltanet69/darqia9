<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AdminV2Icon from '~/components/adminV2/AdminV2Icon.vue'
import { capTampilan, labelBukuAgenda, labelPilihKelas, pesanKelasKosong, progresPertemuan, type AgendaBook, type OpsiMapelAgenda } from '~/composables/useAgendaMengajar'
import { nilaiKkmDariInput } from '~/composables/raportCore'

type OpenFilter = 'kelas' | 'mapel' | 'semester' | 'meeting' | null

const props = defineProps<{
  jenjang: 'smp' | 'smk'
  semester: 1 | 2
  openFilter: OpenFilter
  /** Context (daftar buku/kelas) sedang dimuat: dropdown kelas nonaktif + label memuat. */
  loadingContext?: boolean
  currentBook: AgendaBook | null
  classOptions: Array<{ id: string; name: string }>
  subjectOptions: OpsiMapelAgenda[]
  selectedClassId: string
  selectedBookId: string
  filledMeetingCount: number
  /** Total pertemuan buku (naik saat Tambah Pertemuan); penyebut progres, min 20. */
  totalMeetingCount: number
  filledTaskCount: number
  /** KKM efektif rombel terpilih (override 0170 ?? ketentuan tingkat-semester ?? KKM mapel). */
  kkmEfektif: number
  kkmDisesuaikan: boolean
  /** Superadmin / wali rombel terpilih; server RLS tetap otoritas. */
  bolehUbahKkm: boolean
  /** Simpan KKM sedang berjalan: input + tombol nonaktif. */
  menyimpanKkm?: boolean
  /** Hasil simpan KKM terakhir dari halaman, tampil inline di kartu KKM. */
  pesanKkm?: string
}>()

const emit = defineEmits<{
  'update:openFilter': [value: OpenFilter]
  'select-class': [classId: string]
  'select-book': [bookId: string]
  'select-semester': [semester: 1 | 2]
  /** null = reset ke ketentuan bawaan (hapus override). */
  'simpan-kkm': [kkm: number | null]
}>()

const toggle = (filter: Exclude<OpenFilter, null>) => {
  emit('update:openFilter', props.openFilter === filter ? null : filter)
}

const progres = computed(() => progresPertemuan(props.filledMeetingCount, props.totalMeetingCount))

// v-model input type=number menghasilkan number sesudah diketik, bukan string.
const kkmInput = ref<string | number>('')
const kkmInputEl = ref<HTMLInputElement | null>(null)
const galatKkm = ref('')
watch(() => props.kkmEfektif, (v) => {
  // Jangan timpa ketikan guru yang sedang mengedit (muat KKM/cache bisa datang belakangan).
  if (typeof document !== 'undefined' && document.activeElement === kkmInputEl.value) return
  kkmInput.value = String(v)
  galatKkm.value = ''
}, { immediate: true })
const simpanKkm = () => {
  if (props.menyimpanKkm) { galatKkm.value = 'KKM sedang disimpan, tunggu sebentar.'; return }
  const v = nilaiKkmDariInput(kkmInput.value)
  if (v === null) {
    galatKkm.value = 'KKM harus angka bulat 0-100.'
    return
  }
  galatKkm.value = ''
  emit('simpan-kkm', v)
}
</script>

<template>
  <section class="filter-panel" :class="jenjang">
    <div class="filter-grid">
      <div class="filter-field">
        <label><AdminV2Icon name="users" :size="12" /> Kelas</label>
        <div class="custom-dropdown">
          <button type="button" class="dropdown-trigger" :disabled="loadingContext" @click.stop="toggle('kelas')">
            <span>{{ labelPilihKelas(!!loadingContext, currentBook?.kelas_nama) }}</span>
            <AdminV2Icon name="chev" :size="14" />
          </button>
          <div v-if="openFilter === 'kelas'" class="dropdown-menu" @click.stop>
            <button
              v-for="item in classOptions"
              :key="item.id"
              type="button"
              :class="{ active: selectedClassId === item.id }"
              @click="emit('select-class', item.id)"
            >
              <span>{{ item.name }}</span>
              <AdminV2Icon v-if="selectedClassId === item.id" name="check" :size="14" />
            </button>
            <p v-if="classOptions.length === 0">{{ pesanKelasKosong(!!loadingContext, classOptions.length) }}</p>
          </div>
        </div>
      </div>

      <div class="filter-field">
        <label><AdminV2Icon name="book" :size="12" /> Mata Pelajaran</label>
        <div class="custom-dropdown">
          <button type="button" class="dropdown-trigger" :disabled="loadingContext" @click.stop="toggle('mapel')">
            <span>{{ labelBukuAgenda(currentBook) || (loadingContext ? 'Memuat mata pelajaran…' : 'Pilih mata pelajaran') }}</span>
            <AdminV2Icon name="chev" :size="14" />
          </button>
          <div v-if="openFilter === 'mapel'" class="dropdown-menu" @click.stop>
            <template v-for="opsi in subjectOptions" :key="opsi.buku.buku_id">
              <button
                type="button"
                :class="{ active: selectedBookId === opsi.buku.buku_id }"
                @click="emit('select-book', opsi.buku.buku_id)"
              >
                <span>{{ opsi.buku.mapel_nama }}<em v-if="opsi.bukuLama.length" class="buku-lama-badge">+{{ opsi.bukuLama.length }} buku lama</em></span>
                <AdminV2Icon v-if="selectedBookId === opsi.buku.buku_id" name="check" :size="14" />
              </button>
              <button
                v-for="lama in opsi.bukuLama"
                :key="lama.buku_id"
                type="button"
                class="opsi-buku-lama"
                :class="{ active: selectedBookId === lama.buku_id }"
                @click="emit('select-book', lama.buku_id)"
              >
                <span>Buku lama — {{ lama.guru_nama || 'tanpa guru' }}</span>
                <AdminV2Icon v-if="selectedBookId === lama.buku_id" name="check" :size="14" />
              </button>
            </template>
            <p v-if="subjectOptions.length === 0">{{ loadingContext ? 'Memuat mata pelajaran…' : 'Tidak ada penugasan mengajar untuk kelas ini.' }}</p>
          </div>
        </div>
      </div>

      <div class="filter-field">
        <label><AdminV2Icon name="cal" :size="12" /> Semester</label>
        <div class="custom-dropdown">
          <button type="button" class="dropdown-trigger" @click.stop="toggle('semester')">
            <span>{{ semester === 1 ? 'Semester 1 (Ganjil)' : 'Semester 2 (Genap)' }}</span>
            <AdminV2Icon name="chev" :size="14" />
          </button>
          <div v-if="openFilter === 'semester'" class="dropdown-menu" @click.stop>
            <button type="button" :class="{ active: semester === 1 }" @click="emit('select-semester', 1)">
              <span>Semester 1 (Ganjil)</span>
              <AdminV2Icon v-if="semester === 1" name="check" :size="14" />
            </button>
            <button type="button" :class="{ active: semester === 2 }" @click="emit('select-semester', 2)">
              <span>Semester 2 (Genap)</span>
              <AdminV2Icon v-if="semester === 2" name="check" :size="14" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="currentBook" class="progress-strip">
      <div class="progress-item">
        <span class="progress-icon"><AdminV2Icon name="cal" :size="15" /></span>
        <div><span>Pertemuan <b>{{ progres.terisi }}/{{ progres.target }}</b></span><i><span :style="{ width: `${Math.min(progres.terisi / progres.target * 100, 100)}%` }" /></i></div>
      </div>
      <div class="progress-item">
        <span class="progress-icon"><AdminV2Icon name="doc" :size="15" /></span>
        <div><span>Tugas <b>{{ capTampilan(filledTaskCount, 5) }}/5</b></span><i><span :style="{ width: `${capTampilan(filledTaskCount, 5) / 5 * 100}%` }" /></i></div>
      </div>
      <div class="progress-item">
        <span class="progress-icon"><AdminV2Icon name="chart" :size="15" /></span>
        <div>
          <span>KKM kelas ini <b>{{ kkmEfektif }}</b><em v-if="kkmDisesuaikan" class="kkm-tag">disesuaikan</em></span>
          <small>Guru: {{ currentBook.guru_nama || 'Belum ada guru' }}</small>
          <span v-if="bolehUbahKkm" class="kkm-edit">
            <input ref="kkmInputEl" v-model="kkmInput" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="KKM rombel ini" :disabled="menyimpanKkm" @keyup.enter="simpanKkm">
            <button type="button" :disabled="menyimpanKkm" @click="simpanKkm">{{ menyimpanKkm ? 'Menyimpan…' : 'Simpan KKM' }}</button>
            <button v-if="kkmDisesuaikan" type="button" :disabled="menyimpanKkm" @click="emit('simpan-kkm', null)">Reset</button>
          </span>
          <small v-if="galatKkm" class="kkm-galat" role="alert">{{ galatKkm }}</small>
          <small v-else-if="pesanKkm" class="kkm-pesan" role="status">{{ pesanKkm }}</small>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.filter-panel{border-radius:16px;background:linear-gradient(135deg,#0A2A5C,#16407E);padding:16px 18px;color:#fff;box-shadow:0 14px 30px rgba(15,23,42,.18)}.filter-panel.smp{background:linear-gradient(135deg,#0B5138,#0E6B4A)}.filter-grid{display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:12px}.filter-field label{margin-bottom:6px;display:inline-flex;align-items:center;gap:5px;color:#B9CFF5;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}.filter-panel.smp .filter-field label{color:#BDE8D2}
.custom-dropdown{position:relative;min-width:0}.dropdown-trigger{display:flex;min-height:42px;width:100%;align-items:center;justify-content:space-between;gap:10px;border:1px solid rgba(255,255,255,.28);border-radius:12px;background:#fff;padding:0 12px;color:#101828;font-size:13px;font-weight:650;text-align:left}.dropdown-trigger:disabled{opacity:.65;cursor:wait}.dropdown-trigger span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dropdown-menu{position:absolute;z-index:70;top:calc(100% + 6px);left:0;right:0;max-height:260px;overflow:auto;border:1px solid #E4E7EC;border-radius:12px;background:#fff;padding:5px;box-shadow:0 18px 36px -16px rgba(16,24,40,.35)}.dropdown-menu button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;border-radius:9px;padding:9px 10px;color:#344054;font-size:12.5px;font-weight:600;text-align:left}.dropdown-menu button:hover,.dropdown-menu button.active{background:#EFF4FF;color:#1D4ED8}.dropdown-menu p{padding:12px;color:#667085;font-size:12px}
.progress-strip{display:flex;flex-wrap:wrap;gap:12px;margin-top:14px;border-top:1px solid rgba(255,255,255,.18);padding-top:13px}.progress-item{display:flex;min-width:170px;flex:1;align-items:center;gap:10px;border:1px solid rgba(255,255,255,.16);border-radius:13px;background:rgba(255,255,255,.09);padding:9px 12px}.progress-icon{display:inline-flex;height:30px;width:30px;flex-shrink:0;align-items:center;justify-content:center;border-radius:9px;background:rgba(255,255,255,.16)}.progress-item>div{display:flex;min-width:0;flex:1;flex-direction:column;gap:5px}.progress-item div>span,.progress-item small{color:#C9D9F6;font-size:12px;font-weight:600}.progress-item small{font-size:11px}.progress-item b{color:#fff}.progress-item i{height:7px;overflow:hidden;border-radius:99px;background:rgba(255,255,255,.22)}.progress-item i span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7DD3FC,#FDE68A)}
.kkm-tag{margin-left:6px;padding:1px 7px;border-radius:99px;background:rgba(253,230,138,.25);color:#FDE68A;font-size:10px;font-style:normal;font-weight:800}
.kkm-edit{display:flex;gap:6px;align-items:center}.kkm-edit input{width:58px;padding:4px 6px;border:1px solid rgba(255,255,255,.35);border-radius:8px;background:rgba(255,255,255,.12);color:#fff;font-size:12px;font-weight:700;text-align:center}.kkm-edit button{padding:4px 9px;border-radius:8px;background:rgba(255,255,255,.16);color:#fff;font-size:11px;font-weight:800}.kkm-edit button:disabled,.kkm-edit input:disabled{opacity:.55;cursor:wait}.kkm-galat{color:#FECDC2!important}.kkm-pesan{color:#FDE68A!important}
@media(max-width:700px){.filter-grid{grid-template-columns:1fr}.filter-panel{padding:15px}.progress-item{min-width:100%}}
.buku-lama-badge {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #fef3c7;
  color: #92400e;
  font-size: 10px;
  font-style: normal;
  font-weight: 600;
  white-space: nowrap;
}
.dropdown-menu button.opsi-buku-lama {
  padding-left: 26px;
  color: #64748b;
  font-size: 12px;
}
</style>
