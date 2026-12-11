<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'

// Registrasi Kartu RFID/NFC — siswa & guru.
// UID ditangkap dari dua jalur dengan normalisasi yang SAMA seperti
// endpoint tap: (1) NFC HP via Web NFC (serial kartu), (2) RFID reader
// USB (keyboard wedge — reader "mengetik" UID ke kolom ini + Enter).
// Anti-kesalahan: UID aktif tidak boleh dimiliki dua orang; satu orang
// satu kartu aktif (kartu lama dinonaktifkan saat ganti kartu).
const client = useSupabaseClient()

interface Orang { id: string; nama: string; identitas: string; keterangan: string }
interface Kartu { id: string; uid: string; student_id: string | null; teacher_id: string | null; active: boolean; created_at: string }

const tab = useQueryRef('tab', 'siswa', ['siswa', 'guru'] as const)
const siswaList = ref<Orang[]>([])
const guruList = ref<Orang[]>([])
const kartuList = ref<Kartu[]>([])
const memuat = ref(true)
const galatMuat = ref('')
const cari = ref('')
const terpilih = ref<Orang | null>(null)
const uidMentah = ref('')
const sumberUid = ref('')
const memindaiNfc = ref(false)
const menyimpan = ref(false)
const pesan = ref<{ jenis: 'ok' | 'galat' | 'info'; teks: string } | null>(null)
const cariKartu = ref('')
const kolomUid = ref<HTMLInputElement | null>(null)

const normalisasiUid = (u: string) => u.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
const uid = computed(() => normalisasiUid(uidMentah.value))

const daftarOrang = computed(() => tab.value === 'siswa' ? siswaList.value : guruList.value)
const hasilCari = computed(() => {
  const k = cari.value.trim().toLowerCase()
  const dasar = k ? daftarOrang.value.filter(o => o.nama.toLowerCase().includes(k) || o.identitas.toLowerCase().includes(k)) : daftarOrang.value
  return dasar.slice(0, 15)
})
const kartuAktifDari = (o: Orang | null): Kartu | null => {
  if (!o) return null
  return kartuList.value.find(k => k.active && (tab.value === 'siswa' ? k.student_id === o.id : k.teacher_id === o.id)) || null
}
const kartuTerpilih = computed(() => kartuAktifDari(terpilih.value))
const pemilikUid = computed(() => {
  if (!uid.value) return null
  const k = kartuList.value.find(x => x.active && x.uid === uid.value)
  if (!k) return null
  const pemilik = k.student_id
    ? siswaList.value.find(o => o.id === k.student_id)
    : guruList.value.find(o => o.id === k.teacher_id)
  return { kartu: k, nama: pemilik?.nama || '(tidak dikenal)', jenis: k.student_id ? 'Siswa' : 'Guru', sama: !!terpilih.value && (k.student_id === terpilih.value.id || k.teacher_id === terpilih.value.id) }
})
const namaPemilik = (k: Kartu) => {
  const o = k.student_id ? siswaList.value.find(x => x.id === k.student_id) : guruList.value.find(x => x.id === k.teacher_id)
  return o ? `${o.nama} (${k.student_id ? 'Siswa' : 'Guru'} · ${o.identitas})` : '(pemilik tidak ditemukan)'
}
const kartuTampil = computed(() => {
  const k = cariKartu.value.trim().toLowerCase()
  const dasar = [...kartuList.value].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  return (k ? dasar.filter(x => x.uid.toLowerCase().includes(k) || namaPemilik(x).toLowerCase().includes(k)) : dasar).slice(0, 50)
})

const ambilSemua = async (buat: (dari: number, sampai: number) => PromiseLike<{ data: any[] | null; error: any }>) => {
  const hasil: any[] = []
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buat(dari, dari + 999)
    if (error) throw error
    const baris = data || []
    hasil.push(...baris)
    if (baris.length < 1000) break
  }
  return hasil
}

const muatSemua = async () => {
  memuat.value = true
  galatMuat.value = ''
  try {
    const [kelas, siswa, guru, kartu] = await Promise.all([
      client.from('classes').select('id, name').eq('active', true),
      ambilSemua((d, s) => client.from('students').select('id, nis, name, class_id, grade').eq('active', true).order('name').range(d, s)),
      client.from('teachers').select('id, nip, name, position, grade').eq('active', true).order('name'),
      ambilSemua((d, s) => client.from('rfid_cards').select('id, uid, student_id, teacher_id, active, created_at').order('created_at', { ascending: false }).range(d, s))
    ])
    if (kelas.error) throw kelas.error
    if (guru.error) throw guru.error
    const namaKelas = new Map((kelas.data || []).map((k: any) => [k.id, k.name]))
    siswaList.value = siswa.map((x: any) => ({ id: x.id, nama: x.name, identitas: x.nis || '-', keterangan: `${namaKelas.get(x.class_id) || '-'} · ${x.grade || ''}` }))
    guruList.value = (guru.data || []).map((x: any) => ({ id: x.id, nama: x.name, identitas: x.nip || '-', keterangan: `${x.position || 'Guru'} · ${x.grade || ''}` }))
    kartuList.value = kartu as Kartu[]
  } catch (e: any) {
    galatMuat.value = 'Data belum terbaca — bila tabel rfid_cards belum bisa diakses staff, jalankan migrasi 0100 & 0104 di Supabase.'
  } finally {
    memuat.value = false
  }
}

const pilih = (o: Orang) => {
  terpilih.value = o
  uidMentah.value = ''
  sumberUid.value = ''
  pesan.value = null
  requestAnimationFrame(() => kolomUid.value?.focus())
}

const bacaNfc = async () => {
  pesan.value = null
  const W: any = window as any
  if (!('NDEFReader' in W)) {
    pesan.value = { jenis: 'galat', teks: 'Browser ini tidak mendukung Web NFC — gunakan Chrome di Android, atau RFID reader USB.' }
    return
  }
  try {
    const reader = new W.NDEFReader()
    await reader.scan()
    memindaiNfc.value = true
    pesan.value = { jenis: 'info', teks: 'Pemindaian NFC aktif — tempelkan kartu ke punggung HP…' }
    reader.onreading = (ev: any) => {
      const hasil = normalisasiUid(String(ev.serialNumber || ''))
      if (hasil) {
        uidMentah.value = hasil
        sumberUid.value = 'NFC HP'
        memindaiNfc.value = false
        pesan.value = { jenis: 'ok', teks: `Kartu terbaca via NFC: ${hasil}` }
      }
    }
    reader.onreadingerror = () => {
      memindaiNfc.value = false
      pesan.value = { jenis: 'galat', teks: 'Kartu tidak terbaca NFC — coba tempelkan lagi perlahan.' }
    }
  } catch {
    memindaiNfc.value = false
    pesan.value = { jenis: 'galat', teks: 'Izin NFC ditolak / NFC HP mati — aktifkan NFC lalu coba lagi.' }
  }
}

const simpan = async () => {
  if (!terpilih.value) { pesan.value = { jenis: 'galat', teks: 'Pilih dulu siswa/guru pemilik kartu.' }; return }
  if (!uid.value || uid.value.length < 6) { pesan.value = { jenis: 'galat', teks: 'UID belum valid — tap kartu via NFC/reader atau ketik minimal 6 karakter.' }; return }
  if (pemilikUid.value && !pemilikUid.value.sama) {
    pesan.value = { jenis: 'galat', teks: `UID ${uid.value} sudah terdaftar atas nama ${pemilikUid.value.nama} (${pemilikUid.value.jenis}). Satu kartu hanya untuk satu orang.` }
    return
  }
  if (pemilikUid.value?.sama) { pesan.value = { jenis: 'info', teks: 'Kartu ini memang sudah terdaftar untuk orang ini — tidak ada perubahan.' }; return }
  menyimpan.value = true
  pesan.value = null
  try {
    const lama = kartuTerpilih.value
    if (lama) {
      const { error } = await client.from('rfid_cards').update({ active: false }).eq('id', lama.id)
      if (error) throw error
    }
    const payload: any = { uid: uid.value, active: true }
    if (tab.value === 'siswa') payload.student_id = terpilih.value.id
    else payload.teacher_id = terpilih.value.id
    const { data, error } = await client.from('rfid_cards').insert(payload).select('id, uid, student_id, teacher_id, active, created_at').single()
    if (error) throw error
    if (lama) kartuList.value = kartuList.value.map(k => k.id === lama.id ? { ...k, active: false } : k)
    kartuList.value.unshift(data as Kartu)
    pesan.value = { jenis: 'ok', teks: lama ? `Kartu ${terpilih.value.nama} diganti: ${lama.uid} dinonaktifkan, ${uid.value} aktif.` : `Kartu ${uid.value} terdaftar untuk ${terpilih.value.nama}. Tap gerbang/NFC berikutnya langsung tercatat.` }
    uidMentah.value = ''
    sumberUid.value = ''
  } catch (e: any) {
    pesan.value = { jenis: 'galat', teks: `Gagal menyimpan — ${String(e?.message || '').includes('policy') || String(e?.code || '') === '42501' ? 'izin tulis staff belum ada: jalankan migrasi 0104_rfid_cards_kelola.sql di Supabase.' : (e?.message || 'periksa koneksi lalu coba lagi.')}` }
  } finally {
    menyimpan.value = false
  }
}

const ubahAktif = async (k: Kartu) => {
  const { error } = await client.from('rfid_cards').update({ active: !k.active }).eq('id', k.id)
  if (!error) kartuList.value = kartuList.value.map(x => x.id === k.id ? { ...x, active: !k.active } : x)
  else pesan.value = { jenis: 'galat', teks: 'Gagal mengubah status kartu — jalankan migrasi 0104 bila izin tulis belum ada.' }
}

onMounted(muatSemua)
</script>

<template>
  <div class="space-y-4">
    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h2 class="text-[16px] font-bold text-[#101828]">Registrasi Kartu RFID / NFC</h2>
      <p class="text-[12.5px] text-[#667085] mt-1 font-medium leading-relaxed">
        Daftarkan kartu siswa &amp; guru agar tap di gerbang dan NFC tercatat ke presensi.
        UID bisa ditangkap lewat <b class="text-[#101828]">NFC HP</b> (Chrome Android) atau <b class="text-[#101828]">RFID reader USB</b> —
        daftarkan dengan perangkat yang sama seperti di gerbang agar format UID-nya konsisten.
        Satu orang satu kartu aktif; satu kartu tidak bisa dimiliki dua orang.
      </p>
      <div v-if="galatMuat" class="mt-3 rounded-xl bg-[#FFFAEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#92400E]">{{ galatMuat }}</div>
      <p class="mt-2 text-[12.5px] font-semibold text-[#344054]">Total kartu terdaftar: {{ kartuList.filter(k => k.active).length }} aktif · {{ kartuList.length }} keseluruhan</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <!-- Pilih pemilik -->
      <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
        <div class="inline-flex items-center gap-1 bg-[#EFF2F7] border border-[#E7EBF2] p-1 rounded-xl">
          <button v-for="t in (['siswa', 'guru'] as const)" :key="t" type="button" class="px-3.5 py-1.5 rounded-lg text-xs capitalize cursor-pointer" :class="tab === t ? 'bg-white text-[#101828] font-bold shadow-[0_1px_3px_rgba(16,24,40,0.1)]' : 'text-[#667085] font-semibold hover:text-[#101828]'" @click="tab = t; terpilih = null">{{ t }}</button>
        </div>
        <input v-model="cari" type="text" placeholder="Cari nama / NIS / NIP…" class="mt-3 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2.5 text-[13px] font-medium text-[#101828]" />
        <div class="mt-2 divide-y divide-[#F2F4F7] max-h-[380px] overflow-y-auto">
          <button v-for="o in hasilCari" :key="o.id" type="button" class="w-full flex items-center justify-between gap-3 py-2.5 text-left cursor-pointer" @click="pilih(o)">
            <span class="min-w-0">
              <span class="block text-[13px] font-semibold text-[#101828] truncate">{{ o.nama }}</span>
              <span class="block text-[11.5px] text-[#667085] font-medium truncate">{{ o.identitas }} · {{ o.keterangan }}</span>
            </span>
            <span v-if="kartuAktifDari(o)" class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E7F8F0] text-[#067647]">Punya Kartu</span>
            <span v-else class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFFAEB] text-[#B54708]">Belum Ada</span>
          </button>
          <p v-if="!hasilCari.length && !memuat" class="py-4 text-[12.5px] font-medium text-[#667085]">Tidak ada hasil untuk pencarian ini.</p>
          <p v-if="memuat" class="py-4 text-[12.5px] font-medium text-[#667085]">Memuat data…</p>
        </div>
      </div>

      <!-- Tangkap UID -->
      <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
        <h3 class="text-[14px] font-bold text-[#101828]">Kartu untuk {{ terpilih ? terpilih.nama : '—' }}</h3>
        <p v-if="terpilih" class="text-[12px] text-[#667085] font-medium mt-0.5">{{ terpilih.identitas }} · {{ terpilih.keterangan }}</p>
        <p v-if="kartuTerpilih" class="mt-2 text-[12px] font-semibold text-[#067647]">Kartu aktif saat ini: <span class="font-mono">{{ kartuTerpilih.uid }}</span> — mengisi UID baru akan MENGGANTI kartu ini.</p>
        <p v-else-if="terpilih" class="mt-2 text-[12px] font-semibold text-[#B54708]">Belum punya kartu aktif.</p>

        <label class="block mt-4">
          <span class="text-[11.5px] font-semibold text-[#475467]">UID Kartu (dari NFC / RFID reader / ketik manual)</span>
          <input ref="kolomUid" v-model="uidMentah" type="text" placeholder="Tap kartu di reader, atau klik Baca via NFC" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2.5 text-[13.5px] font-mono font-semibold text-[#101828]" @keyup.enter="simpan" />
        </label>
        <p class="mt-1.5 text-[11.5px] text-[#667085] font-medium">
          UID ternormalisasi: <span class="font-mono font-bold text-[#101828]">{{ uid || '—' }}</span>
          <span v-if="sumberUid"> · sumber: {{ sumberUid }}</span>
          <span v-if="pemilikUid && !pemilikUid.sama" class="text-[#B42318] font-bold"> · SUDAH dipakai {{ pemilikUid.nama }} ({{ pemilikUid.jenis }})!</span>
          <span v-else-if="pemilikUid?.sama" class="text-[#067647] font-bold"> · kartu ini milik orang terpilih ✓</span>
        </p>

        <div class="mt-4 flex flex-wrap items-center gap-2.5">
          <button type="button" :disabled="!terpilih || memindaiNfc" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[12.5px] font-bold text-white bg-[#027A48] hover:bg-[#05603A] transition cursor-pointer disabled:opacity-50" @click="bacaNfc">
            <AdminV2Icon name="wifi" :size="14" />
            <span>{{ memindaiNfc ? 'Tempelkan kartu…' : 'Baca via NFC (HP)' }}</span>
          </button>
          <button type="button" :disabled="!terpilih || menyimpan" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[12.5px] font-bold text-white bg-[#1B5FD9] hover:bg-[#12459B] transition cursor-pointer disabled:opacity-50" @click="simpan">
            <AdminV2Icon name="check" :size="14" />
            <span>{{ menyimpan ? 'Menyimpan…' : kartuTerpilih ? 'Ganti Kartu' : 'Simpan Kartu' }}</span>
          </button>
        </div>
        <p class="mt-2 text-[11.5px] text-[#667085] font-medium">RFID reader USB: klik kolom UID, tap kartu — reader mengetik UID + Enter, kartu langsung tersimpan.</p>
        <p v-if="pesan" class="mt-3 text-[12.5px] font-semibold rounded-xl px-3 py-2.5" :class="pesan.jenis === 'ok' ? 'bg-[#ECFDF3] text-[#027A48]' : pesan.jenis === 'info' ? 'bg-[#EFF6FF] text-[#12459B]' : 'bg-[#FEF3F2] text-[#B42318]'">{{ pesan.teks }}</p>
      </div>
    </div>

    <!-- Daftar kartu -->
    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-[14px] font-bold text-[#101828]">Kartu Terdaftar</h3>
        <input v-model="cariKartu" type="text" placeholder="Cari UID / nama…" class="rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[12.5px] font-medium text-[#101828] w-56" />
      </div>
      <div class="mt-3 divide-y divide-[#F2F4F7]">
        <div v-for="k in kartuTampil" :key="k.id" class="flex items-center justify-between gap-3 py-2.5">
          <div class="min-w-0">
            <div class="text-[13px] font-semibold text-[#101828] truncate">{{ namaPemilik(k) }}</div>
            <div class="text-[11.5px] text-[#667085] font-mono">UID {{ k.uid }} · terdaftar {{ String(k.created_at).slice(0, 10) }}</div>
          </div>
          <button type="button" class="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full cursor-pointer" :class="k.active ? 'bg-[#E7F8F0] text-[#067647]' : 'bg-[#F2F4F7] text-[#667085]'" @click="ubahAktif(k)">{{ k.active ? 'Aktif' : 'Nonaktif' }}</button>
        </div>
        <p v-if="!kartuTampil.length" class="py-4 text-[12.5px] font-medium text-[#667085]">Belum ada kartu terdaftar — daftarkan kartu pertama lewat panel di atas.</p>
      </div>
    </div>
  </div>
</template>
