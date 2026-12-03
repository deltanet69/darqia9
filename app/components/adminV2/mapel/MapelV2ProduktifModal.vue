<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import { useProduktif, type BarisProduktif, type DataProduktif } from '~/composables/useProduktif'

// Pembagian sub mapel produktif SMK: per kelompok kelas (tingkat + jurusan, mis. "X TKJ"), sub mapel dibagi ke
// Produktif 1 / 2, lalu guru pengampu diisi per kelas (TSM & AK cukup sama untuk semua kelas, TKJ bisa berbeda).
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'close'): void, (e: 'toast', pesan: string): void }>()

interface Kelas { id: string, name: string }
interface Mapel { id: string, name: string, category: string }
interface Item { mapel_id: string, paket: 1 | 2, guru: Record<string, string> }

const client = useSupabaseClient()
const store = useProduktif()
const memuat = ref(false)
const menyimpan = ref(false)
const galat = ref('')
const kelas = ref<Kelas[]>([])
const mapel = ref<Mapel[]>([])
const guru = ref<{ id: string, name: string }[]>([])
const jadwal = ref<{ class_id: string, subject_id: string }[]>([])
const data = ref<DataProduktif>({ siap: false, baris: [], mapelPaket: {} })
const kelompokDipilih = ref('')
const induk = ref('')
const daftar = ref<Item[]>([])

// "X TKJ 1" -> "X TKJ"; kelas tanpa pola tingkat + jurusan menjadi kelompoknya sendiri.
const kunciKelompok = (nama: string) => {
  const m = /^\s*(XII|XI|X)\b[\s.\-]*([A-Za-z]+)/i.exec(nama)
  return m ? `${m[1]!.toUpperCase()} ${m[2]!.toUpperCase()}` : nama.trim()
}
const kelompok = computed(() => {
  const peta = new Map<string, Kelas[]>()
  for (const k of kelas.value) peta.set(kunciKelompok(k.name), [...(peta.get(kunciKelompok(k.name)) ?? []), k])
  const urutTingkat = (n: string) => { const i = ['X ', 'XI ', 'XII '].findIndex(t => n.startsWith(t)); return i < 0 ? 3 : i }
  return [...peta.entries()].map(([nama, isi]) => ({ nama, kelas: isi }))
    .sort((a, b) => urutTingkat(a.nama) - urutTingkat(b.nama) || a.nama.localeCompare(b.nama, 'id'))
})
const kelasKelompok = computed(() => kelompok.value.find(g => g.nama === kelompokDipilih.value)?.kelas ?? [])
const namaMapel = (id: string) => mapel.value.find(m => m.id === id)?.name ?? '—'
const mapelPaketIds = computed(() => new Set(Object.values(data.value.mapelPaket)))
// Sub mapel = mapel Muatan Peminatan Kejuruan selain mapel ujian Produktif 1/2 dan mapel "Produktif ..." di jadwal.
const opsiSubMapel = computed(() => mapel.value.filter(m => m.category === 'Muatan Peminatan Kejuruan'
  && !mapelPaketIds.value.has(m.id) && !/^produktif\b/i.test(m.name)))
const opsiTambah = computed(() => opsiSubMapel.value.filter(m => !daftar.value.some(item => item.mapel_id === m.id)))
const opsiInduk = computed(() => mapel.value.filter(m => !mapelPaketIds.value.has(m.id) && /^produktif\b/i.test(m.name)))
const sudahDiatur = (nama: string) => {
  const ids = new Set(kelompok.value.find(g => g.nama === nama)?.kelas.map(k => k.id))
  return data.value.baris.some(b => ids.has(b.kelas_id))
}
const jumlahPaket = (paket: 1 | 2) => daftar.value.filter(item => item.paket === paket).length

const muat = async () => {
  memuat.value = true
  galat.value = ''
  try {
    const [kelasRes, mapelRes, guruRes, jadwalRes, produktif] = await Promise.all([
      client.from('classes').select('id, name').eq('grade', 'SMK').eq('active', true).order('name'),
      client.from('subjects').select('id, name, category').eq('grade', 'SMK').eq('active', true).order('name'),
      client.from('teachers').select('id, name').eq('active', true).order('name'),
      client.from('class_schedules').select('class_id, subject_id').eq('active', true),
      store.muat()
    ])
    const gagal = [kelasRes, mapelRes, guruRes, jadwalRes].find(r => r.error)?.error
    if (gagal) throw gagal
    if (!produktif.siap) throw new Error('Jalankan migrasi 0132_produktif_sub_mapel.sql di Supabase SQL Editor terlebih dahulu.')
    kelas.value = (kelasRes.data ?? []) as Kelas[]
    mapel.value = (mapelRes.data ?? []) as Mapel[]
    guru.value = (guruRes.data ?? []) as { id: string, name: string }[]
    jadwal.value = (jadwalRes.data ?? []) as { class_id: string, subject_id: string }[]
    data.value = produktif
    if (!kelompokDipilih.value || !kelompok.value.some(g => g.nama === kelompokDipilih.value)) kelompokDipilih.value = kelompok.value[0]?.nama ?? ''
    isiDariData()
  } catch (e: any) {
    galat.value = e?.message ?? 'Data pembagian sub mapel gagal dimuat.'
  } finally {
    memuat.value = false
  }
}

const isiDariData = () => {
  const ids = kelasKelompok.value.map(k => k.id)
  const baris = data.value.baris.filter(b => ids.includes(b.kelas_id)).sort((a, b) => a.paket - b.paket || a.urutan - b.urutan)
  const peta = new Map<string, Item>()
  for (const b of baris) {
    const item = peta.get(b.mapel_id) ?? { mapel_id: b.mapel_id, paket: b.paket, guru: {} }
    item.guru[b.kelas_id] = b.guru_id ?? ''
    peta.set(b.mapel_id, item)
  }
  daftar.value = [...peta.values()]
  // Mapel produktif di jadwal: yang tersimpan, atau mapel "Produktif ..." yang terjadwal di kelas-kelas ini.
  induk.value = baris.find(b => b.induk_mapel_id)?.induk_mapel_id
    ?? opsiInduk.value.find(m => jadwal.value.some(j => ids.includes(j.class_id) && j.subject_id === m.id))?.id ?? ''
}

watch(() => props.open, buka => { if (buka) void muat() }, { immediate: true })
watch(kelompokDipilih, () => { if (!memuat.value) isiDariData() })

const subBaru = ref('')
const tambah = () => {
  if (!subBaru.value) return
  // Paket bawaan: Produktif 1 sampai berisi setengah, sisanya Produktif 2.
  const paket: 1 | 2 = jumlahPaket(1) <= jumlahPaket(2) ? 1 : 2
  daftar.value.push({ mapel_id: subBaru.value, paket, guru: {} })
  subBaru.value = ''
}
const hapus = (item: Item) => { daftar.value = daftar.value.filter(x => x !== item) }
// Guru dipilih untuk satu kelas: kelas lain di kelompok yang masih kosong ikut terisi (TSM & AK biasanya satu guru).
const pilihGuru = (item: Item, kelasId: string, e: Event) => {
  const id = (e.target as HTMLSelectElement).value
  item.guru[kelasId] = id
  if (id) for (const k of kelasKelompok.value) if (!item.guru[k.id]) item.guru[k.id] = id
}
const samakanSemua = (item: Item) => {
  const id = item.guru[kelasKelompok.value[0]?.id ?? ''] ?? ''
  for (const k of kelasKelompok.value) item.guru[k.id] = id
}

const simpan = async () => {
  if (menyimpan.value) return
  if (daftar.value.length && !induk.value) {
    galat.value = 'Pilih mapel produktif di Jadwal Pelajaran (mis. Produktif AK) untuk kelompok ini.'
    return
  }
  menyimpan.value = true
  galat.value = ''
  try {
    const ids = kelasKelompok.value.map(k => k.id)
    const urut = [...daftar.value.filter(i => i.paket === 1), ...daftar.value.filter(i => i.paket === 2)]
    const baru: BarisProduktif[] = ids.flatMap(kelasId => urut.map((item, urutan) => ({
      kelas_id: kelasId, paket: item.paket, mapel_id: item.mapel_id, induk_mapel_id: induk.value || null,
      guru_id: item.guru[kelasId] || null, urutan
    })))
    await store.simpanKelompok(ids, data.value.baris, baru)
    const kosong = baru.filter(b => !b.guru_id).length
    emit('toast', `Pembagian sub mapel ${kelompokDipilih.value} tersimpan.${kosong ? ` ${kosong} isian guru masih kosong.` : ''}`)
    data.value = await store.muat()
    isiDariData()
  } catch (e: any) {
    galat.value = e?.message ?? 'Pembagian sub mapel gagal disimpan.'
  } finally {
    menyimpan.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pembagian sub mapel produktif"
      @click.self="emit('close')"
      @keydown.esc="emit('close')"
    >
      <div class="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl border border-[#E7EBF2] bg-white shadow-2xl sm:rounded-3xl">
        <div class="flex items-start justify-between gap-3 border-b border-[#F1F5F9] p-5">
          <div class="min-w-0">
            <h3 class="text-base font-extrabold text-[#101828]">Sub Mapel Produktif</h3>
            <p class="mt-0.5 text-xs text-[#667085]">Bagi sub mapel tiap kelas ke ujian Produktif 1 dan Produktif 2, lalu tetapkan guru pengampunya.</p>
          </div>
          <button type="button" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F8FAFC] text-[#667085] hover:text-[#101828]" aria-label="Tutup" @click="emit('close')">
            <AdminV2Icon name="x" :size="16" />
          </button>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto p-5">
          <p v-if="memuat" class="text-sm text-[#667085]" role="status">Memuat data…</p>
          <template v-else-if="kelompok.length">
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label for="produktif-kelompok" class="mb-1.5 block text-xs font-bold text-[#344054]">Kelompok kelas</label>
                <select id="produktif-kelompok" v-model="kelompokDipilih" class="w-full rounded-xl border border-[#E7EBF2] bg-white p-2.5 text-sm text-[#101828] outline-none focus:border-[#1B5FD9]">
                  <option v-for="g in kelompok" :key="g.nama" :value="g.nama">{{ g.nama }} ({{ g.kelas.length }} kelas){{ sudahDiatur(g.nama) ? '' : ' · belum diatur' }}</option>
                </select>
                <p class="mt-1 text-[11px] text-[#667085]">{{ kelasKelompok.map(k => k.name).join(', ') }}</p>
              </div>
              <div>
                <label for="produktif-induk" class="mb-1.5 block text-xs font-bold text-[#344054]">Mapel produktif di Jadwal Pelajaran</label>
                <select id="produktif-induk" v-model="induk" class="w-full rounded-xl border border-[#E7EBF2] bg-white p-2.5 text-sm text-[#101828] outline-none focus:border-[#1B5FD9]">
                  <option value="">Pilih mapel</option>
                  <option v-for="m in opsiInduk" :key="m.id" :value="m.id">{{ m.name }}</option>
                </select>
                <p class="mt-1 text-[11px] text-[#667085]">Di Agenda Mengajar dan raport, mapel ini diganti sub mapelnya.</p>
              </div>
            </div>

            <div class="flex flex-wrap gap-2 text-xs font-bold">
              <span class="rounded-lg bg-[#EFF4FF] px-2.5 py-1 text-[#1B5FD9]">Produktif 1 · {{ jumlahPaket(1) }} sub mapel</span>
              <span class="rounded-lg bg-[#F4F3FF] px-2.5 py-1 text-[#5925DC]">Produktif 2 · {{ jumlahPaket(2) }} sub mapel</span>
            </div>

            <p v-if="!daftar.length" class="rounded-2xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#667085]">Belum ada sub mapel untuk {{ kelompokDipilih }}. Tambahkan dari daftar di bawah.</p>

            <ul class="space-y-3">
              <li v-for="item in daftar" :key="item.mapel_id" class="rounded-2xl border border-[#E7EBF2] p-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <b class="min-w-0 break-words text-sm text-[#101828]">{{ namaMapel(item.mapel_id) }}</b>
                  <div class="flex items-center gap-1.5">
                    <div class="inline-flex rounded-xl bg-[#F2F4F7] p-0.5" role="group" :aria-label="`Paket ujian ${namaMapel(item.mapel_id)}`">
                      <button
                        v-for="p in [1, 2] as const"
                        :key="p"
                        type="button"
                        class="min-h-9 rounded-lg px-2.5 text-xs font-extrabold transition"
                        :class="item.paket === p ? 'bg-white text-[#0A2A5C] shadow-xs' : 'text-[#667085]'"
                        :aria-pressed="item.paket === p"
                        @click="item.paket = p"
                      >Produktif {{ p }}</button>
                    </div>
                    <button type="button" class="min-h-9 rounded-lg border border-[#F8D3CE] px-2.5 text-xs font-bold text-[#B42318]" @click="hapus(item)">Hapus</button>
                  </div>
                </div>
                <div class="mt-3 grid gap-2 sm:grid-cols-2">
                  <label v-for="k in kelasKelompok" :key="k.id" class="block">
                    <span class="mb-1 block text-[11px] font-bold text-[#667085]">Guru {{ k.name }}</span>
                    <select
                      :value="item.guru[k.id] || ''"
                      class="w-full rounded-xl border bg-white p-2 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]"
                      :class="item.guru[k.id] ? 'border-[#E7EBF2]' : 'border-[#F5C26B]'"
                      @change="pilihGuru(item, k.id, $event)"
                    >
                      <option value="">Belum ditetapkan</option>
                      <option v-for="g in guru" :key="g.id" :value="g.id">{{ g.name }}</option>
                    </select>
                  </label>
                </div>
                <button v-if="kelasKelompok.length > 1" type="button" class="mt-2 text-xs font-bold text-[#1B5FD9] hover:underline" @click="samakanSemua(item)">
                  Samakan guru {{ kelasKelompok[0]?.name }} ke semua kelas
                </button>
              </li>
            </ul>

            <div class="flex flex-col gap-2 sm:flex-row">
              <select v-model="subBaru" aria-label="Sub mapel yang ditambahkan" class="min-w-0 flex-1 rounded-xl border border-[#E7EBF2] bg-white p-2.5 text-sm text-[#101828] outline-none focus:border-[#1B5FD9]">
                <option value="">Pilih sub mapel (Muatan Peminatan Kejuruan)</option>
                <option v-for="m in opsiTambah" :key="m.id" :value="m.id">{{ m.name }}</option>
              </select>
              <button type="button" class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#B2CCFF] bg-[#EFF4FF] px-4 text-xs font-extrabold text-[#1B5FD9] disabled:opacity-50" :disabled="!subBaru" @click="tambah">
                <AdminV2Icon name="plus" :size="14" />
                <span>Tambah sub mapel</span>
              </button>
            </div>
            <p class="text-[11px] text-[#667085]">Sub mapel yang belum ada di daftar bisa ditambahkan dulu lewat Tambah Mapel dengan kategori Muatan Peminatan Kejuruan.</p>
          </template>
          <p v-else-if="!galat" class="text-sm text-[#667085]">Belum ada kelas SMK aktif.</p>

          <p v-if="galat" class="rounded-xl border border-[#FDA29B] bg-[#FEF3F2] p-3 text-xs font-semibold text-[#B42318]" role="alert">{{ galat }}</p>
        </div>

        <div class="flex justify-end gap-2 border-t border-[#F1F5F9] p-4">
          <button type="button" class="min-h-11 rounded-xl border border-[#E2E8F0] px-4 text-xs font-bold text-[#344054]" @click="emit('close')">Tutup</button>
          <button type="button" class="min-h-11 rounded-xl bg-[#1B5FD9] px-5 text-xs font-bold text-white hover:bg-[#154EBC] disabled:opacity-50" :disabled="menyimpan || memuat || !kelasKelompok.length" @click="simpan">
            {{ menyimpan ? 'Menyimpan…' : `Simpan ${kelompokDipilih}` }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
