<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import {
  ketentuanNilai, pesanGalatSimpanPengaturanRapor, tingkatKelas,
  validasiKetentuanRombel
} from '~/composables/raportCore'
import { invalidasiCacheRaport } from '~/composables/raportCache'
import { tanggalWib } from '~/composables/dashboardCore'

// Pengaturan Rapor & Leger (Sistem Apps, migrasi 0176) — satu sumber untuk:
// 1) KKM + nilai minimum/maksimum per rombel per TA+semester (kkm_kelas);
//    rombel yang belum diset khusus ikut bawaan ketentuan tingkat-semester.
// 2) Tanggal terbit rapor & leger per jenjang+TA+semester (raport_pengaturan,
//    mengikuti dinas; SMP/SMK bisa beda).
// Dibaca Agenda Mengajar, Kelas Detail Nilai, Leger layar+cetak, dan Rapor
// pratinjau+cetak lewat resolver yang sama. Halaman ini HANYA Superadmin
// (keputusan owner 21 Des 2026): guru dan peran lain tidak boleh membuka,
// menu disembunyikan + rute dijaga middleware. KKM wali kelas di Agenda
// Mengajar adalah permukaan terpisah dan tidak diubah di sini.
// Sebelum migrasi 0176 dijalankan: banner tampil, angka bawaan tetap berlaku,
// dan simpan gagal dengan pesan jelas (tidak pernah gagal diam-diam).

const client = useSupabaseClient()
const grade = useAdminGrade()
const { tahun, opsi: opsiTahun, muatOpsi, pilih: pilihTahun } = useTahunAjaran()
const semester = ref<1 | 2>(Number(tanggalWib().slice(5, 7)) >= 7 ? 1 : 2)
const rbac = useRbac()
const adalahSuperadmin = rbac.adalahSuperadmin
const guruSayaId = ref('')

interface RombelAtur {
  id: string
  name: string
  waliId: string
  wali: string
  override: { kkm: number | null; nilaiMin: number | null; nilaiMaks: number | null } | null
}
const rombel = ref<RombelAtur[]>([])
const draf = ref<Record<string, { kkm: string; nilaiMin: string; nilaiMaks: string }>>({})
const tanggalRapor = ref('')
const tanggalLeger = ref('')
const memuat = ref(false)
const belumMigrasi = ref(false)
const galatMuat = ref('')
const menyimpanTanggal = ref(false)
const pesanTanggal = ref<{ jenis: 'ok' | 'galat'; teks: string } | null>(null)
const menyimpanRombel = ref('')
const pesanRombel = ref<{ id: string; jenis: 'ok' | 'galat'; teks: string } | null>(null)

const LABEL_TINGKAT: Record<number, string> = { 7: '7', 8: '8', 9: '9', 10: 'X', 11: 'XI', 12: 'XII' }

// Angka efektif satu rombel: override khusus menang, selain itu bawaan
// ketentuan tingkat-semester (angka yang selama ini tetap di kode).
const efektif = (r: RombelAtur) => {
  const bawaan = ketentuanNilai(r.name, semester.value)
  return {
    kkm: r.override?.kkm ?? bawaan?.kkm ?? 75,
    nilaiMin: r.override?.nilaiMin ?? bawaan?.terendah ?? 0,
    nilaiMaks: r.override?.nilaiMaks ?? bawaan?.tertinggi ?? 100,
    khusus: !!r.override && (r.override.kkm !== null || r.override.nilaiMin !== null || r.override.nilaiMaks !== null),
    bawaan
  }
}
const sumberLabel = (r: RombelAtur) => {
  const e = efektif(r)
  if (e.khusus) return 'Khusus rombel ini'
  const t = tingkatKelas(r.name)
  return e.bawaan && t ? `Bawaan tingkat ${LABEL_TINGKAT[t]}` : 'Tingkat tidak dikenali'
}
const bolehUbah = (_r: RombelAtur) => adalahSuperadmin.value
const berubah = (r: RombelAtur) => {
  const d = draf.value[r.id]
  const e = efektif(r)
  return !!d && (d.kkm !== String(e.kkm) || d.nilaiMin !== String(e.nilaiMin) || d.nilaiMaks !== String(e.nilaiMaks))
}

const angkaAtauNull = (v: unknown) => v === null || v === undefined ? null : Number(v)

const muat = async () => {
  memuat.value = true
  galatMuat.value = ''
  pesanRombel.value = null
  pesanTanggal.value = null
  try {
    const kelasRes = await client.from('classes')
      .select('id, name, homeroom_teacher_id, wali:teachers!homeroom_teacher_id(name)')
      .eq('grade', grade.value).eq('academic_year', tahun.value).eq('active', true).order('name')
    if (kelasRes.error) throw kelasRes.error
    const daftar = ((kelasRes.data ?? []) as any[]).map(k => ({
      id: k.id as string, name: k.name as string,
      waliId: (k.homeroom_teacher_id ?? '') as string, wali: (k.wali?.name ?? '') as string,
      override: null as RombelAtur['override']
    }))
    const ids = daftar.map(k => k.id)
    let migrasiKurang = false
    const [kkmBaris, tanggalRes] = await Promise.all([
      (async () => {
        if (!ids.length) return [] as any[]
        const baru = await client.from('kkm_kelas' as any).select('kelas_id, kkm, nilai_min, nilai_maks')
          .in('kelas_id', ids).eq('tahun_ajaran', tahun.value).eq('semester', semester.value)
        if (!baru.error) return (baru.data ?? []) as any[]
        migrasiKurang = true
        const lama = await client.from('kkm_kelas' as any).select('kelas_id, kkm')
          .in('kelas_id', ids).eq('tahun_ajaran', tahun.value).eq('semester', semester.value)
        return (lama.error ? [] : lama.data ?? []) as any[]
      })(),
      client.from('raport_pengaturan' as any).select('tanggal_rapor, tanggal_leger')
        .eq('jenjang', grade.value).eq('tahun_ajaran', tahun.value).eq('semester', semester.value).maybeSingle()
    ])
    if ((tanggalRes as any).error) migrasiKurang = true
    belumMigrasi.value = migrasiKurang
    const peta = new Map(kkmBaris.map((r: any) => [r.kelas_id as string, {
      kkm: angkaAtauNull(r.kkm), nilaiMin: angkaAtauNull(r.nilai_min), nilaiMaks: angkaAtauNull(r.nilai_maks)
    }]))
    rombel.value = daftar.map(k => ({ ...k, override: peta.get(k.id) ?? null }))
    draf.value = Object.fromEntries(rombel.value.map(r => {
      const e = efektif(r)
      return [r.id, { kkm: String(e.kkm), nilaiMin: String(e.nilaiMin), nilaiMaks: String(e.nilaiMaks) }]
    }))
    tanggalRapor.value = ((tanggalRes as any).data?.tanggal_rapor ?? '') as string
    tanggalLeger.value = ((tanggalRes as any).data?.tanggal_leger ?? '') as string
  } catch (e: any) {
    rombel.value = []
    galatMuat.value = 'Data pengaturan gagal dimuat: ' + (e?.message || 'periksa koneksi.')
  } finally {
    memuat.value = false
  }
}

const simpanTanggal = async () => {
  if (menyimpanTanggal.value) return
  menyimpanTanggal.value = true
  pesanTanggal.value = null
  try {
    const { error } = await client.from('raport_pengaturan' as any).upsert({
      jenjang: grade.value, tahun_ajaran: tahun.value, semester: semester.value,
      tanggal_rapor: tanggalRapor.value || null, tanggal_leger: tanggalLeger.value || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'jenjang,tahun_ajaran,semester' })
    if (error) throw error
    invalidasiCacheRaport()
    pesanTanggal.value = { jenis: 'ok', teks: `Tanggal terbit ${grade.value} semester ${semester.value === 1 ? 'Ganjil' : 'Genap'} ${tahun.value} tersimpan — langsung tampil di rapor & cetak leger.` }
  } catch (e: any) {
    pesanTanggal.value = { jenis: 'galat', teks: pesanGalatSimpanPengaturanRapor(e) }
  } finally {
    menyimpanTanggal.value = false
  }
}

const simpanRombel = async (r: RombelAtur) => {
  const d = draf.value[r.id]
  if (!d || menyimpanRombel.value) return
  const cek = validasiKetentuanRombel(d.kkm, d.nilaiMin, d.nilaiMaks)
  if (cek.galat) {
    pesanRombel.value = { id: r.id, jenis: 'galat', teks: cek.galat }
    return
  }
  if (cek.peringatan && !window.confirm(cek.peringatan)) return
  menyimpanRombel.value = r.id
  pesanRombel.value = null
  try {
    const isi = { kkm: Number(d.kkm), nilaiMin: Number(d.nilaiMin), nilaiMaks: Number(d.nilaiMaks) }
    const { error } = await client.from('kkm_kelas' as any).upsert({
      kelas_id: r.id, tahun_ajaran: tahun.value, semester: semester.value,
      kkm: isi.kkm, nilai_min: isi.nilaiMin, nilai_maks: isi.nilaiMaks,
      updated_at: new Date().toISOString()
    }, { onConflict: 'kelas_id,tahun_ajaran,semester' })
    if (error) throw error
    r.override = isi
    invalidasiCacheRaport()
    pesanRombel.value = { id: r.id, jenis: 'ok', teks: `Tersimpan: KKM ${isi.kkm}, nilai ${isi.nilaiMin}-${isi.nilaiMaks} untuk ${r.name}.` }
  } catch (e: any) {
    pesanRombel.value = { id: r.id, jenis: 'galat', teks: pesanGalatSimpanPengaturanRapor(e) }
  } finally {
    menyimpanRombel.value = ''
  }
}

const resetRombel = async (r: RombelAtur) => {
  if (menyimpanRombel.value) return
  if (!window.confirm(`Kembalikan KKM & nilai minimum/maksimum ${r.name} ke bawaan tingkat?`)) return
  menyimpanRombel.value = r.id
  pesanRombel.value = null
  try {
    const { error } = await client.from('kkm_kelas' as any).delete()
      .eq('kelas_id', r.id).eq('tahun_ajaran', tahun.value).eq('semester', semester.value)
    if (error) throw error
    r.override = null
    const e = efektif(r)
    draf.value[r.id] = { kkm: String(e.kkm), nilaiMin: String(e.nilaiMin), nilaiMaks: String(e.nilaiMaks) }
    invalidasiCacheRaport()
    pesanRombel.value = { id: r.id, jenis: 'ok', teks: `${r.name} kembali ke bawaan tingkat: KKM ${e.kkm}, nilai ${e.nilaiMin}-${e.nilaiMaks}.` }
  } catch (e: any) {
    pesanRombel.value = { id: r.id, jenis: 'galat', teks: pesanGalatSimpanPengaturanRapor(e) }
  } finally {
    menyimpanRombel.value = ''
  }
}

onMounted(async () => {
  await rbac.muat()
  // Bukan Superadmin: jangan muat data pengaturan sama sekali.
  if (!adalahSuperadmin.value) return
  await muatOpsi()
  const guru = await client.rpc('agenda_current_teacher_id')
  guruSayaId.value = typeof (guru as any).data === 'string' ? (guru as any).data : ''
  await muat()
})
watch([grade, tahun, semester], () => { void muat() })

const INPUT = 'w-[72px] rounded-lg border border-[#E7EBF2] bg-white px-2 py-1.5 text-[13px] font-medium text-[#101828] text-center tabular-nums disabled:bg-[#F8FAFD] disabled:text-[#98A2B3]'
const labelPeriode = computed(() => `${grade.value} · Tahun Ajaran ${tahun.value} · Semester ${semester.value === 1 ? 'Ganjil' : 'Genap'}`)
</script>

<template>
  <div v-if="!adalahSuperadmin" class="bg-white border border-[#E7EBF2] rounded-[18px] p-6 shadow-xs">
    <h2 class="text-[16px] font-semibold text-[#101828]">Khusus Superadmin</h2>
    <p class="text-[13px] text-[#667085] mt-1 font-medium">Pengaturan Rapor &amp; Leger hanya dapat diakses Superadmin.</p>
  </div>
  <div v-else class="space-y-4">
    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h2 class="text-[16px] font-semibold text-[#101828]">Pengaturan Rapor &amp; Leger — {{ grade }}</h2>
      <p class="text-[12.5px] text-[#667085] mt-1 font-medium leading-relaxed">
        Satu sumber untuk <b class="text-[#101828]">KKM, nilai minimum &amp; maksimum per rombel</b> dan
        <b class="text-[#101828]">tanggal terbit rapor &amp; leger</b> mengikuti dinas.
        Berlaku langsung di Agenda Mengajar, Kelas Detail Nilai, Leger, dan Rapor.
      </p>
      <div v-if="belumMigrasi" class="mt-3 rounded-xl bg-[#FFFAEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#92400E]">
        Tabel pengaturan belum ada di database — jalankan migrasi <b>0176_pengaturan_rapor_leger.sql</b> di Supabase SQL Editor agar pengaturan ini tersimpan.
        Sementara, angka bawaan tingkat yang berlaku dan tanggal terbit masih kosong.
      </div>
      <p v-if="galatMuat" class="mt-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] px-3.5 py-2.5 text-[12px] font-medium text-[#B42318]">{{ galatMuat }}</p>

      <div class="mt-4 flex flex-wrap items-center gap-2.5">
        <span class="inline-flex items-center gap-1 bg-[#EFF2F7] border border-[#E7EBF2] p-1 rounded-xl">
          <button v-for="j in (['SMP', 'SMK'] as const)" :key="j" type="button" class="px-4 py-1.5 rounded-lg text-xs cursor-pointer" :class="grade === j ? 'bg-white text-[#101828] font-semibold shadow-[0_1px_3px_rgba(16,24,40,0.1)]' : 'text-[#667085] font-medium hover:text-[#101828]'" @click="grade = j">{{ j }}</button>
        </span>
        <select :value="tahun" aria-label="Tahun ajaran" class="rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[12.5px] font-semibold text-[#344054] cursor-pointer" @change="pilihTahun(($event.target as HTMLSelectElement).value)">
          <option v-for="t in opsiTahun" :key="t" :value="t">Tahun Ajaran {{ t }}</option>
        </select>
        <select v-model="semester" aria-label="Semester" class="rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[12.5px] font-semibold text-[#344054] cursor-pointer">
          <option :value="1">Semester Ganjil</option>
          <option :value="2">Semester Genap</option>
        </select>
        <span v-if="memuat" class="text-[12px] font-medium text-[#667085]">Memuat…</span>
      </div>
    </div>

    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h3 class="text-[15px] font-semibold text-[#101828]">Tanggal Terbit — {{ labelPeriode }}</h3>
      <p class="text-[12px] text-[#667085] font-medium mt-0.5">
        Mengikuti tanggal dinas; SMP dan SMK bisa berbeda. Kosongkan bila belum ditentukan.
        <span v-if="!adalahSuperadmin">Hanya Superadmin yang dapat mengubah tanggal terbit.</span>
      </p>
      <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-[560px]">
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Tanggal Terbit Rapor</span>
          <input v-model="tanggalRapor" type="date" :disabled="!adalahSuperadmin" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828] disabled:bg-[#F8FAFD] disabled:text-[#98A2B3]" />
          <span class="text-[11.5px] text-[#667085] font-medium">Tampil di kertas rapor: “Tanggal : …”</span>
        </label>
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Tanggal Terbit Leger</span>
          <input v-model="tanggalLeger" type="date" :disabled="!adalahSuperadmin" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828] disabled:bg-[#F8FAFD] disabled:text-[#98A2B3]" />
          <span class="text-[11.5px] text-[#667085] font-medium">Tampil di cetak leger: “Bekasi, …”</span>
        </label>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" :disabled="!adalahSuperadmin || menyimpanTanggal" class="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-semibold text-white bg-[#1B5FD9] hover:bg-[#12459B] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed" @click="simpanTanggal">
          <AdminV2Icon name="check" :size="14" />
          <span>{{ menyimpanTanggal ? 'Menyimpan...' : 'Simpan Tanggal Terbit' }}</span>
        </button>
        <p v-if="pesanTanggal" class="text-[12.5px] font-semibold" :class="pesanTanggal.jenis === 'ok' ? 'text-[#067647]' : 'text-[#B42318]'">{{ pesanTanggal.teks }}</p>
      </div>
    </div>

    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h3 class="text-[15px] font-semibold text-[#101828]">KKM &amp; Nilai Minimum–Maksimum per Rombel</h3>
      <p class="text-[12px] text-[#667085] font-medium mt-0.5">
        Nilai minimum–maksimum adalah rentang katrol nilai rapor rombel itu.
        Rombel yang belum diset khusus mengikuti bawaan tingkat + semester.
        Yang dapat mengubah: hanya Superadmin.
      </p>
      <div class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[640px] text-left text-[13px]">
          <thead>
            <tr class="border-b border-[#E7EBF2] text-[11.5px] font-semibold text-[#667085]">
              <th class="py-2 pr-3 font-semibold">Kelas / Rombel</th>
              <th class="py-2 px-2 font-semibold text-center">KKM</th>
              <th class="py-2 px-2 font-semibold text-center">Nilai Minimum</th>
              <th class="py-2 px-2 font-semibold text-center">Nilai Maksimum</th>
              <th class="py-2 px-2 font-semibold">Sumber</th>
              <th class="py-2 pl-2 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rombel" :key="r.id" class="border-b border-[#F1F5F9] align-top">
              <td class="py-2.5 pr-3">
                <span class="font-semibold text-[#101828]">{{ r.name }}</span>
                <span v-if="r.wali" class="block text-[11.5px] text-[#667085] font-medium">Wali: {{ r.wali }}</span>
              </td>
              <td class="py-2.5 px-2 text-center"><input v-if="draf[r.id]" v-model="draf[r.id].kkm" type="number" min="0" max="100" :disabled="!bolehUbah(r)" :aria-label="`KKM ${r.name}`" :class="INPUT" /></td>
              <td class="py-2.5 px-2 text-center"><input v-if="draf[r.id]" v-model="draf[r.id].nilaiMin" type="number" min="0" max="100" :disabled="!bolehUbah(r)" :aria-label="`Nilai minimum ${r.name}`" :class="INPUT" /></td>
              <td class="py-2.5 px-2 text-center"><input v-if="draf[r.id]" v-model="draf[r.id].nilaiMaks" type="number" min="0" max="100" :disabled="!bolehUbah(r)" :aria-label="`Nilai maksimum ${r.name}`" :class="INPUT" /></td>
              <td class="py-2.5 px-2">
                <span class="text-[11.5px] font-semibold" :class="efektif(r).khusus ? 'text-[#12459B]' : 'text-[#667085]'">{{ sumberLabel(r) }}</span>
              </td>
              <td class="py-2.5 pl-2 text-right whitespace-nowrap">
                <template v-if="bolehUbah(r)">
                  <button type="button" :disabled="!berubah(r) || menyimpanRombel === r.id" class="px-3 py-1.5 rounded-full text-[12px] font-semibold text-white bg-[#1B5FD9] hover:bg-[#12459B] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" @click="simpanRombel(r)">
                    {{ menyimpanRombel === r.id ? 'Menyimpan...' : 'Simpan' }}
                  </button>
                  <button v-if="efektif(r).khusus" type="button" :disabled="menyimpanRombel === r.id" class="ml-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold text-[#344054] bg-[#EFF2F7] hover:bg-[#E2E8F0] transition cursor-pointer disabled:opacity-40" @click="resetRombel(r)">
                    Reset
                  </button>
                </template>
                <span v-else class="text-[11.5px] text-[#98A2B3] font-medium">Hanya Superadmin</span>
                <p v-if="pesanRombel && pesanRombel.id === r.id" class="mt-1.5 text-[12px] font-semibold whitespace-normal" :class="pesanRombel.jenis === 'ok' ? 'text-[#067647]' : 'text-[#B42318]'">{{ pesanRombel.teks }}</p>
              </td>
            </tr>
            <tr v-if="!rombel.length">
              <td colspan="6" class="py-8 text-center text-[12.5px] text-[#98A2B3] font-medium">
                {{ memuat ? 'Memuat rombel…' : `Belum ada rombel aktif ${grade} tahun ajaran ${tahun}.` }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-3 text-[11.5px] text-[#667085] font-medium">
        Perubahan langsung berlaku di Agenda Mengajar, Kelas Detail Nilai, Leger, dan Rapor untuk periode terpilih.
        Nilai manual di Leger tidak berubah.
      </p>
    </div>
  </div>
</template>
