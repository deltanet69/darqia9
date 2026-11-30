<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import AdminV2Icon from '../../AdminV2Icon.vue'
import {
  type ClassRombel,
  type ClassScheduleItem,
  type ClassExamItem,
  getInitials,
  getAvatarColor
} from '../kelasV2Data'

interface Props {
  cls: ClassRombel
  studentIds: string[]
  exams: ClassExamItem[]
  jenjang?: 'smp' | 'smk'
}

const props = withDefaults(defineProps<Props>(), {
  jenjang: 'smk'
})

// Sumber data: attendance (presensi), class_schedules + teaching_sessions (jadwal hari ini),
// agenda_pertemuan (agenda kelas bulan ini), exams/ujian_harian (dari halaman). Di-cache per kelas.
const supabase = useSupabaseClient()

type Periode = 'harian' | 'mingguan' | 'bulanan'
interface Presensi { Hadir: number; Sakit: number; Izin: number; Alpa: number }
interface Agenda { id: string; title: string; date: string; info: string }
interface DataKelas { jadwal: ClassScheduleItem[]; agenda: Agenda[]; waliPhone: string }

const pad = (n: number) => String(n).padStart(2, '0')
const keIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const sekarang = new Date()
const hariIni = keIso(sekarang)
const pukul = `${pad(sekarang.getHours())}:${pad(sekarang.getMinutes())}`
const namaHari = sekarang.toLocaleDateString('id-ID', { weekday: 'long' })
const awalBulan = keIso(new Date(sekarang.getFullYear(), sekarang.getMonth(), 1))
const akhirBulan = keIso(new Date(sekarang.getFullYear(), sekarang.getMonth() + 1, 0))
const senin = new Date(sekarang)
senin.setDate(senin.getDate() - ((senin.getDay() + 6) % 7))
const minggu = new Date(senin)
minggu.setDate(minggu.getDate() + 6)

const RENTANG: Record<Periode, { dari: string; sampai: string; label: string }> = {
  harian: { dari: hariIni, sampai: hariIni, label: `Hari Ini (${namaHari})` },
  mingguan: { dari: keIso(senin), sampai: keIso(minggu), label: `Minggu Ini (${senin.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – ${minggu.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })})` },
  bulanan: { dari: awalBulan, sampai: akhirBulan, label: sekarang.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) }
}

const presensiPeriod = ref<Periode>('harian')
const presensiCache = useState<Record<string, Presensi>>('kelas-overview-presensi', () => ({}))
const dataCache = useState<Record<string, DataKelas>>('kelas-overview-data', () => ({}))
const errorMessage = ref('')
const memuat = ref(false)

const presensi = computed(() => presensiCache.value[`${props.cls.id}|${presensiPeriod.value}`])
const tercatat = computed(() => presensi.value ? presensi.value.Hadir + presensi.value.Sakit + presensi.value.Izin + presensi.value.Alpa : 0)
const persenHadir = computed(() => tercatat.value ? Math.round((presensi.value!.Hadir / tercatat.value) * 100) : 0)
const dataKelas = computed(() => dataCache.value[props.cls.id])
const todaySchedule = computed(() => dataKelas.value?.jadwal ?? [])
const classActivities = computed(() => dataKelas.value?.agenda ?? [])
const waPhone = computed(() => {
  const digit = (dataKelas.value?.waliPhone ?? '').replace(/\D/g, '')
  return digit.startsWith('0') ? '62' + digit.slice(1) : digit
})

// Ujian terdekat: yang belum selesai, urut waktu mulai.
const upcomingExams = computed(() => props.exams.filter(e => e.status !== 'Selesai').slice(0, 3))

// Hitung per status di server (head count): ringan dan tidak terpotong batas 1000 baris PostgREST.
const STATUS: Record<keyof Presensi, string[]> = { Hadir: ['tepat_waktu', 'terlambat'], Sakit: ['sakit'], Izin: ['izin'], Alpa: ['alpa'] }
let versiPresensi = 0
const muatPresensi = async () => {
  const ids = props.studentIds
  const kunci = `${props.cls.id}|${presensiPeriod.value}`
  if (!props.cls.id || !ids.length) return
  const { dari, sampai } = RENTANG[presensiPeriod.value]
  const v = ++versiPresensi
  const hasil = await Promise.all((Object.keys(STATUS) as (keyof Presensi)[]).map(k => supabase
    .from('attendance')
    .select('id', { count: 'exact', head: true })
    .is('deleted_at', null)
    .in('student_id', ids)
    .in('status', STATUS[k])
    .gte('attendance_date', dari)
    .lte('attendance_date', sampai)))
  if (v !== versiPresensi) return
  const gagal = hasil.find(r => r.error)
  if (gagal) { errorMessage.value = 'Data presensi gagal dimuat: ' + gagal.error!.message; return }
  const [Hadir, Sakit, Izin, Alpa] = hasil.map(r => r.count ?? 0) as [number, number, number, number]
  presensiCache.value = { ...presensiCache.value, [kunci]: { Hadir, Sakit, Izin, Alpa } }
}

const muatDataKelas = async (classId: string) => {
  memuat.value = !dataCache.value[classId]
  errorMessage.value = ''
  const hariKe = sekarang.getDay()
  const [jadwal, agenda, wali] = await Promise.all([
    hariKe === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from('class_schedules')
        .select('id, starts_at, ends_at, room, subjects!subject_id(name), teachers!teacher_id(name)')
        .eq('class_id', classId).eq('active', true).eq('day_of_week', hariKe).order('starts_at'),
    supabase.from('agenda_pertemuan')
      .select('id, tanggal, pertemuan_ke, topik, kegiatan, agenda_buku!inner(kelas_id, subjects!mapel_id(name), teachers!guru_id(name))')
      .eq('agenda_buku.kelas_id', classId).gte('tanggal', awalBulan).lte('tanggal', akhirBulan)
      .order('tanggal', { ascending: false }).limit(5),
    supabase.from('classes').select('teachers!homeroom_teacher_id(phone)').eq('id', classId).maybeSingle()
  ])
  const gagal = jadwal.error || agenda.error || wali.error
  if (gagal) { errorMessage.value = 'Data overview gagal dimuat: ' + gagal.message; memuat.value = false; return }

  const jadwalRows = (jadwal.data ?? []) as any[]
  const sesi = jadwalRows.length
    ? await supabase.from('teaching_sessions').select('schedule_id, status').eq('session_date', hariIni).in('schedule_id', jadwalRows.map(r => r.id))
    : { data: [], error: null }
  if (sesi.error) { errorMessage.value = 'Sesi mengajar gagal dimuat: ' + sesi.error.message; memuat.value = false; return }
  const statusSesi = new Map((sesi.data ?? []).map((r: any) => [r.schedule_id, r.status]))
  const jam = (t: string) => t.slice(0, 5)

  dataCache.value = {
    ...dataCache.value,
    [classId]: {
      jadwal: jadwalRows.map((r, i): ClassScheduleItem => {
        const s = statusSesi.get(r.id)
        return {
          id: r.id,
          session: i + 1,
          time: `${jam(r.starts_at)}–${jam(r.ends_at)}`,
          subject: r.subjects?.name ?? '-',
          teacher: r.teachers?.name ?? 'Belum ada guru',
          room: r.room ?? '',
          guru: s === 'berlangsung' || s === 'selesai' ? 'Hadir' : s === 'tidak_hadir' ? 'Tidak Hadir' : 'Menunggu',
          isCurrentPeriod: jam(r.starts_at) <= pukul && pukul < jam(r.ends_at)
        }
      }),
      agenda: ((agenda.data ?? []) as any[]).map(r => ({
        id: r.id,
        title: `${r.agenda_buku?.subjects?.name ?? 'Mapel'} — ${r.topik || 'Pertemuan ke-' + r.pertemuan_ke}`,
        date: new Date(r.tanggal + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' }),
        info: [`Pertemuan ke-${r.pertemuan_ke}`, r.kegiatan, r.agenda_buku?.teachers?.name].filter(Boolean).join(' • ')
      })),
      waliPhone: (wali.data as any)?.teachers?.phone ?? ''
    }
  }
  memuat.value = false
}

watch(() => props.cls.id, (id) => { if (id) void muatDataKelas(id) }, { immediate: true })
watch([() => props.studentIds.join(','), presensiPeriod], muatPresensi, { immediate: true })
</script>

<template>
  <div class="space-y-4">
    <div v-if="errorMessage" class="rounded-2xl border border-[#F5C6C0] bg-[#FFF8F7] text-[#B42318] px-4 py-3 text-xs font-semibold" role="alert">
      {{ errorMessage }}
    </div>

    <!-- Top Row: Wali Kelas Card & Quick Presensi Filter Widget -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <!-- 1. Wali Kelas (Assigned Card) -->
      <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3.5">
            <span class="text-xs font-extrabold uppercase tracking-wider text-[#667085]">
              Wali Kelas (Penanggung Jawab)
            </span>
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-bold"
              :class="cls.teacher !== 'Belum ditetapkan' ? 'bg-[#E7F6ED] text-[#166534]' : 'bg-[#EFF2F7] text-[#667085]'"
            >
              {{ cls.teacher !== 'Belum ditetapkan' ? 'Ditetapkan' : 'Belum ditetapkan' }}
            </span>
          </div>

          <div class="flex items-start gap-3.5">
            <div
              class="w-13 h-13 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs bg-gradient-to-br"
              :class="getAvatarColor(cls.name)"
            >
              {{ getInitials(cls.teacher) }}
            </div>
            <div class="min-w-0 flex-1">
              <h4 class="font-extrabold text-base text-[#101828] leading-snug truncate">
                {{ cls.teacher }}
              </h4>
              <p class="text-xs text-[#667085] font-mono mt-0.5 truncate">
                NIP. {{ cls.teacherNip || '-' }}
              </p>
              <div class="flex items-center gap-2 mt-2 text-xs text-[#344054]">
                <span class="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-medium">
                  {{ cls.room }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="pt-3.5 border-t border-[#F1F5F9] mt-3.5 flex items-center justify-between gap-2 text-xs">
          <a
            v-if="waPhone"
            :href="`https://wa.me/${waPhone}`"
            target="_blank"
            rel="noopener"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF2F7] hover:bg-[#E2E8F0] text-[#101828] font-bold transition"
          >
            <AdminV2Icon name="phone" :size="13" />
            <span>Kontak WA</span>
          </a>
          <span v-else class="text-[11px] text-[#98A2B3] font-medium">No. HP wali kelas belum diisi</span>
        </div>
      </div>

      <!-- 2. Presensi Kehadiran Kelas (Filter Harian, Mingguan, Bulanan) -->
      <div class="lg:col-span-2 bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col justify-between">
        <div>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] mb-3.5">
            <div>
              <h4 class="text-sm font-extrabold text-[#101828]">Presensi Kehadiran Rombel</h4>
              <p class="text-xs text-[#667085] mt-0.5">Monitoring tingkat kehadiran peserta didik di kelas ini</p>
            </div>

            <!-- Segmented Control Filter Presensi: Harian, Mingguan, Bulanan -->
            <div class="inline-flex items-center bg-[#EFF2F7] border border-[#E7EBF2] p-1 rounded-xl">
              <button
                type="button"
                class="px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                :class="presensiPeriod === 'harian' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085] hover:text-[#101828]'"
                @click="presensiPeriod = 'harian'"
              >
                Harian
              </button>
              <button
                type="button"
                class="px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                :class="presensiPeriod === 'mingguan' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085] hover:text-[#101828]'"
                @click="presensiPeriod = 'mingguan'"
              >
                Mingguan
              </button>
              <button
                type="button"
                class="px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                :class="presensiPeriod === 'bulanan' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085] hover:text-[#101828]'"
                @click="presensiPeriod = 'bulanan'"
              >
                Bulanan
              </button>
            </div>
          </div>

          <!-- Presensi Breakdown Chips -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-3 rounded-xl bg-[#E7F6ED] border border-[#A6E9C5] text-center">
              <span class="text-[11px] font-bold text-[#14532D] block">Hadir</span>
              <b class="text-xl font-extrabold font-mono text-[#166534] block mt-0.5">
                {{ presensi?.Hadir ?? '–' }}
              </b>
              <span class="text-[10px] text-[#14532D]">{{ presensiPeriod === 'harian' ? 'Siswa' : 'Catatan' }} ({{ persenHadir }}%)</span>
            </div>
            <div class="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-center">
              <span class="text-[11px] font-bold text-[#7A271A] block">Sakit</span>
              <b class="text-xl font-extrabold font-mono text-[#B54708] block mt-0.5">
                {{ presensi?.Sakit ?? '–' }}
              </b>
              <span class="text-[10px] text-[#7A271A]">Surat dokter</span>
            </div>
            <div class="p-3 rounded-xl bg-[#EFF4FF] border border-[#B2CCFF] text-center">
              <span class="text-[11px] font-bold text-[#175CD3] block">Izin</span>
              <b class="text-xl font-extrabold font-mono text-[#1B5FD9] block mt-0.5">
                {{ presensi?.Izin ?? '–' }}
              </b>
              <span class="text-[10px] text-[#175CD3]">Izin keluarga</span>
            </div>
            <div class="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-center">
              <span class="text-[11px] font-bold text-[#912018] block">Alpa</span>
              <b class="text-xl font-extrabold font-mono text-[#D92D20] block mt-0.5">
                {{ presensi?.Alpa ?? '–' }}
              </b>
              <span class="text-[10px] text-[#912018]">Tanpa kabar</span>
            </div>
          </div>
        </div>

        <div class="pt-3 border-t border-[#F1F5F9] mt-3 flex items-center justify-between text-xs text-[#667085]">
          <span>
            Periode: {{ RENTANG[presensiPeriod].label }}
            <template v-if="presensiPeriod === 'harian' && presensi"> &bull; Belum tercatat: {{ Math.max(0, studentIds.length - tercatat) }}</template>
          </span>
          <span class="font-bold text-[#101828]">Total: {{ studentIds.length || cls.studentsCount }} Siswa Terdaftar</span>
        </div>
      </div>
    </div>

    <!-- Bottom Row: Jadwal Hari Ini (Highlighted Active) & Jadwal Kegiatan / UH -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- 3. Jadwal Pelajaran Hari Ini (dengan highlight jam yang sedang berlangsung) -->
      <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div class="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-[#1B5FD9] animate-pulse" />
            <h4 class="text-sm font-extrabold text-[#101828]">Jadwal Pelajaran Hari Ini ({{ namaHari }})</h4>
          </div>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#12459B]">
            {{ todaySchedule.length }} Sesi Pembelajaran
          </span>
        </div>

        <div v-if="!todaySchedule.length" class="py-8 text-center text-[#98A2B3] text-xs">
          {{ memuat ? 'Memuat jadwal…' : 'Tidak ada jadwal pelajaran hari ini.' }}
        </div>
        <div v-else class="divide-y divide-[#F1F5F9] space-y-1">
          <div
            v-for="item in todaySchedule"
            :key="item.id"
            class="p-2.5 rounded-xl transition flex items-center justify-between gap-3"
            :class="item.isCurrentPeriod ? 'bg-[#EFF4FF] border border-[#B2CCFF]' : 'hover:bg-[#F8FAFC]'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg text-xs font-bold font-mono flex items-center justify-center shrink-0"
                :class="item.isCurrentPeriod ? 'bg-[#1B5FD9] text-white' : 'bg-[#EFF2F7] text-[#475467]'"
              >
                {{ item.session }}
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <h5 class="font-extrabold text-xs text-[#101828] truncate">
                    {{ item.subject }}
                  </h5>
                  <span
                    v-if="item.isCurrentPeriod"
                    class="px-2 py-0.2 rounded-full text-[9.5px] font-extrabold bg-[#1B5FD9] text-white shrink-0"
                  >
                    Sedang Berlangsung
                  </span>
                </div>
                <p class="text-[11px] text-[#667085] truncate">
                  {{ item.teacher }} &bull; {{ item.time }}<template v-if="item.room"> &bull; {{ item.room }}</template>
                </p>
              </div>
            </div>

            <!-- Guru Presence Sign -->
            <div class="shrink-0 text-right">
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1"
                :class="item.guru === 'Hadir' ? 'bg-[#E7F6ED] text-[#166534]' : item.guru === 'Tidak Hadir' ? 'bg-[#FEF3F2] text-[#B42318]' : 'bg-[#EFF2F7] text-[#667085]'"
              >
                <i class="w-1.5 h-1.5 rounded-full" :class="item.guru === 'Hadir' ? 'bg-[#16A34A]' : item.guru === 'Tidak Hadir' ? 'bg-[#D92D20]' : 'bg-[#98A2B3]'" />
                {{ item.guru === 'Menunggu' ? 'Menunggu' : 'Guru ' + item.guru }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Jadwal Kegiatan Kelas & Jadwal Ujian Harian Terdekat -->
      <div class="space-y-4">
        <!-- Jadwal Ujian Harian -->
        <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div class="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3">
            <h4 class="text-sm font-extrabold text-[#101828]">Jadwal Ujian Terdekat</h4>
            <span class="text-xs font-bold text-[#1B5FD9]">UH • PTS • PAS</span>
          </div>

          <div v-if="!upcomingExams.length" class="py-6 text-center text-[#98A2B3] text-xs">
            Belum ada ujian terjadwal.
          </div>
          <div v-else class="space-y-2">
            <div
              v-for="ex in upcomingExams"
              :key="ex.id"
              class="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] flex items-center justify-between gap-3"
            >
              <div>
                <span class="text-[10px] font-bold text-[#1B5FD9] block">{{ ex.category }} &bull; {{ ex.code }} &bull; {{ ex.date }}</span>
                <b class="text-xs font-bold text-[#101828] block">{{ ex.title }}</b>
                <span class="text-[11px] text-[#667085]">{{ ex.subject }} &bull; {{ ex.time }} &bull; Pengawas: {{ ex.supervisor }}</span>
              </div>
              <span
                class="px-2 py-0.5 rounded-full text-[10.5px] font-bold shrink-0"
                :class="ex.status === 'Berlangsung' ? 'bg-[#FEF6EE] text-[#B54708]' : 'bg-[#E8F0FE] text-[#12459B]'"
              >
                {{ ex.status }}
              </span>
            </div>
          </div>
        </div>

        <!-- Jadwal Kegiatan Kelas -->
        <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div class="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3">
            <h4 class="text-sm font-extrabold text-[#101828]">Jadwal Kegiatan &amp; Agenda Kelas</h4>
            <span class="text-xs font-bold text-[#667085]">Bulan Ini</span>
          </div>

          <div v-if="!classActivities.length" class="py-6 text-center text-[#98A2B3] text-xs">
            {{ memuat ? 'Memuat agenda…' : 'Belum ada agenda kelas bulan ini.' }}
          </div>
          <div v-else class="space-y-2">
            <div
              v-for="act in classActivities"
              :key="act.id"
              class="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] flex items-start gap-2.5"
            >
              <div class="w-8 h-8 rounded-lg bg-[#EFF2F7] text-[#344054] flex items-center justify-center shrink-0 mt-0.5">
                <AdminV2Icon name="cal" :size="14" />
              </div>
              <div class="min-w-0 flex-1">
                <b class="text-xs font-bold text-[#101828] block truncate">{{ act.title }}</b>
                <span class="text-[11px] text-[#667085] block mt-0.5">{{ act.date }}</span>
                <span class="text-[10.5px] text-[#98A2B3] line-clamp-2">{{ act.info }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
