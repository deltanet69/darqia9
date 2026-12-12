<script setup lang="ts">
import { usePerpus } from '~/composables/usePerpus'
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

// Pembaca buku tiga mode: Flip & Scroll menampilkan halaman asli sebagai gambar dari server (tabel/rumus utuh),
// Teks menampilkan paragraf hasil ekstraksi server (/api/perpus/teks) untuk ditandai/dicatati.
// Berkas PDF tidak pernah dikirim ke klien di mode mana pun.
const P = usePerpus()
const W = P.W
const rd = P.reader.value!
const b = computed(() => P.cariBuku(rd.id)!)

const BATCH = 4
const i = ref(rd.i ?? W.value.baca[rd.id]?.i ?? 0)
const n = ref(0)
const panel = ref<string | null>(rd.panel)
const pop = ref(false)
const status = ref<'muat' | 'siap' | 'galat'>('muat')
const galatTeks = ref('')
const anim = ref<'maju' | 'mundur' | null>(null)
const isi = ref<Array<{ judul: string, i: number, tingkat: number }>>([])
type Sel = { jenis: 'baru', teks: string } | { jenis: 'mark', idx: number } | null
const sel = ref<Sel>(null)
const hal = reactive<Record<number, string[]>>({})
const sedangMuat = new Set<number>()
const body = ref<HTMLElement>()
const wrap = ref<HTMLElement>()

const halFav = computed(() => W.value.hal.some(x => x.id === rd.id && x.i === i.value))
const marks = computed(() => W.value.tandai.map((x, idx) => ({ ...x, idx })).filter(x => x.id === rd.id && x.i === i.value))
const sudahAdaTandai = computed(() => W.value.tandai.length > 0)
const petunjukTampil = ref(true)
type ModeBaca = 'flip' | 'scroll' | 'teks'
const mode = ref<ModeBaca>('flip')
const flipRef = ref<{ maju: () => void, mundur: () => void }>()
const menuSembunyi = ref(false)
const halFavSemua = computed(() => W.value.hal.filter(x => x.id === rd.id).map(x => x.i))
const aturMode = (m: ModeBaca) => {
  mode.value = m; menuSembunyi.value = false; sel.value = null
  try { localStorage.setItem('perpus-mode-baca', m) } catch { /* abaikan */ }
  if (m === 'teks') siapkan()
}
let timerPetunjuk: ReturnType<typeof setTimeout>

// Paragraf halaman aktif dipecah di tempat teks tandai ditemukan (satu tandai = satu paragraf).
const paragraf = computed(() => (hal[i.value] || []).map((t) => {
  const judul = t.startsWith('# ')
  const segs: Array<{ t: string, m?: number }> = []
  let sisa = judul ? t.slice(2) : t
  for (const m of marks.value) {
    const mt = m.teks.replace(/…$/, '')
    const k = mt ? sisa.indexOf(mt) : -1
    if (k < 0) continue
    if (k) segs.push({ t: sisa.slice(0, k) })
    segs.push({ t: mt, m: m.idx })
    sisa = sisa.slice(k + mt.length)
  }
  if (sisa) segs.push({ t: sisa })
  return { judul, segs }
}))

async function muat(dari: number, meta = false) {
  if (sedangMuat.has(dari) || hal[dari]) return
  sedangMuat.add(dari)
  try {
    const r = await $fetch<{ n: number, hal: string[][], isi?: typeof isi.value }>(`/api/perpus/teks/${encodeURIComponent(rd.id)}`, {
      query: { dari, jml: BATCH, meta: meta ? 1 : undefined }, headers: { Authorization: `Bearer ${await P.token()}` }
    })
    n.value = r.n
    r.hal.forEach((p, k) => { hal[dari + k] = p })
    if (r.isi) isi.value = r.isi
  } finally { sedangMuat.delete(dari) }
}
// Pastikan halaman aktif dan beberapa halaman setelahnya sudah ada sebelum pembaca menggesernya.
const siapkan = () => {
  for (const k of [i.value, i.value + 1, i.value + BATCH - 1]) if (k < (n.value || Infinity) && !hal[k]) muat(k).catch(() => {})
}

onMounted(async () => {
  document.body.style.overflow = 'hidden'
  try {
    const m = localStorage.getItem('perpus-mode-baca')
    if (m === 'flip' || m === 'scroll' || m === 'teks') mode.value = m
  } catch { /* abaikan */ }
  try {
    await muat(Math.max(0, i.value), true)
    i.value = Math.min(Math.max(i.value, 0), n.value - 1)
    P.catatBuka(rd.id)
    if (!rd.lompat) P.catatBaca(rd.id, i.value, n.value)
    status.value = 'siap'
    siapkan()
    timerPetunjuk = setTimeout(() => { petunjukTampil.value = false }, 3800)
  } catch (e: any) {
    status.value = 'galat'
    const kode = e?.statusCode || e?.status
    galatTeks.value = kode === 403 ? 'Buku ini tidak dapat dibuka sekarang. Periksa jadwal buka atau coba lagi nanti.'
      : kode === 415 || kode === 422 ? (e?.data?.statusMessage || 'Buku ini belum bisa dibaca.') : 'Buku gagal dimuat. Periksa koneksi lalu coba lagi.'
  }
})
onBeforeUnmount(() => {
  clearTimeout(timerPetunjuk)
  document.body.style.overflow = ''
  document.removeEventListener('selectionchange', saatPilih)
})

async function ganti(baru: number, arah?: 'maju' | 'mundur') {
  if (status.value !== 'siap' || baru < 0 || baru >= n.value || baru === i.value) return
  if (mode.value !== 'teks') {
    anim.value = arah || (baru < i.value ? 'mundur' : 'maju')
    i.value = baru; sel.value = null
    P.catatBaca(rd.id, baru, n.value)
    siapkan()
    return
  }
  if (!hal[baru]) {
    await muat(baru).catch(() => {})
    if (!hal[baru]) { P.toast('Halaman belum bisa dimuat. Coba lagi.'); return }
  }
  anim.value = arah || (baru < i.value ? 'mundur' : 'maju')
  i.value = baru; sel.value = null
  P.catatBaca(rd.id, baru, n.value)
  nextTick(() => { if (body.value) body.value.scrollTop = 0 })
  siapkan()
}

// ----- tandai kalimat -----
let selT: ReturnType<typeof setTimeout>
function saatPilih() {
  clearTimeout(selT)
  selT = setTimeout(() => {
    const s = getSelection()
    if (!s || s.isCollapsed || !s.rangeCount || panel.value || !wrap.value) return
    const r = s.getRangeAt(0)
    if (!wrap.value.contains(r.commonAncestorContainer)) return
    // pilihan lintas paragraf dipotong di paragraf pertama supaya bisa disorot kembali
    const teks = r.toString().split(/\n+/).map(x => x.replace(/\s+/g, ' ').trim()).find(x => x.length >= 3)
    if (teks) sel.value = { jenis: 'baru', teks: teks.length > 300 ? teks.slice(0, 300) + '…' : teks }
  }, 180)
}
onMounted(() => document.addEventListener('selectionchange', saatPilih))

function simpanTandai(cat: string) {
  const s = sel.value
  if (!s || s.jenis !== 'baru') return
  if (marks.value.some(m => m.teks.includes(s.teks) || s.teks.includes(m.teks))) { P.toast('Bagian ini sudah ditandai'); return }
  W.value.tandai.push({ id: rd.id, i: i.value, r: [], teks: s.teks, cat, ts: Date.now() })
  P.simpan(); getSelection()?.removeAllRanges(); sel.value = null
  P.toast(cat ? 'Catatan tersimpan' : 'Teks ditandai')
}
const batal = () => { getSelection()?.removeAllRanges(); sel.value = null }
const tulisCatatan = () => {
  const s = sel.value
  if (!s) return
  if (s.jenis === 'mark') {
    const t = W.value.tandai[s.idx]!
    P.formCatatan(t.cat, (v) => { t.cat = v; P.simpan(); sel.value = null; P.toast('Catatan tersimpan') })
  } else P.formCatatan('', v => simpanTandai(v))
}
const hapusTandai = (idx: number) => { W.value.tandai.splice(idx, 1); P.simpan(); sel.value = null; P.toast('Tandai dihapus') }
const alihFavHal = () => {
  W.value.hal = halFav.value ? W.value.hal.filter(x => !(x.id === rd.id && x.i === i.value)) : [...W.value.hal, { id: rd.id, i: i.value }]
  P.simpan(); P.toast(halFav.value ? 'Halaman disimpan ke favorit' : 'Favorit halaman dihapus')
}
const atur = (k: 'tema' | 'fs', v: string | number) => { (W.value as any)[k] = v; P.simpan() }
const markPilih = computed(() => (sel.value?.jenis === 'mark' ? W.value.tandai[sel.value.idx] : null))

// ----- gestur -----
let tx: number | null = null
const sentuhMulai = (e: TouchEvent) => { tx = mode.value === 'teks' ? e.touches[0]!.clientX : null }
const sentuhAkhir = (e: TouchEvent) => {
  const dx = tx === null ? 0 : e.changedTouches[0]!.clientX - tx
  const pilih = getSelection() && !getSelection()!.isCollapsed
  tx = null
  if (Math.abs(dx) > 80 && !pilih) ganti(i.value + (dx < 0 ? 1 : -1))
}
const tombol = (e: KeyboardEvent) => {
  if ((e.target as HTMLElement).matches('textarea,input')) return
  if (e.key === 'ArrowRight') { if (mode.value === 'flip') flipRef.value?.maju(); else ganti(i.value + 1) }
  else if (e.key === 'ArrowLeft') { if (mode.value === 'flip') flipRef.value?.mundur(); else ganti(i.value - 1) }
  else if (e.key === 'Escape') { if (panel.value) panel.value = null; else if (menuSembunyi.value) menuSembunyi.value = false; else tutup() }
}
onMounted(() => document.addEventListener('keydown', tombol))
onBeforeUnmount(() => document.removeEventListener('keydown', tombol))
const tutup = () => { P.tutupReader() }
</script>

<template>
  <div class="reader" :class="[W.tema === 'terang' ? '' : W.tema, 'mode-' + mode, { 'menu-sembunyi': menuSembunyi }]" :style="{ '--fs': W.fs + 'px' }">
    <div class="r-top">
      <button class="ibtn" aria-label="Tutup buku" @click="tutup"><PerpusIkon n="kembali" /></button>
      <div class="t"><b>{{ b.judul }}</b><span class="num">{{ n ? `Halaman ${i + 1} dari ${n}` : 'Memuat…' }}</span></div>
      <nav class="r-mode" aria-label="Mode membaca">
        <button :class="{ on: mode === 'flip' }" @click="aturMode('flip')">Flip</button>
        <button :class="{ on: mode === 'scroll' }" @click="aturMode('scroll')">Scroll</button>
        <button :class="{ on: mode === 'teks' }" @click="aturMode('teks')">Teks</button>
      </nav>
      <button class="ibtn" :class="{ on: halFav }" :aria-label="halFav ? 'Hapus favorit halaman' : 'Jadikan halaman favorit'" :aria-pressed="halFav" @click="alihFavHal"><PerpusIkon n="koleksi" /></button>
      <button class="ibtn" aria-label="Cari di dalam buku" @click="panel = 'cari'"><PerpusIkon n="cari" /></button>
      <button class="ibtn" aria-label="Ukuran dan tampilan huruf" @click="pop = !pop"><PerpusIkon n="aa" /></button>
      <button class="ibtn" aria-label="Daftar isi, halaman, tandai, catatan, rangkuman" @click="panel = 'isi'"><PerpusIkon n="daftar" /></button>
    </div>

    <div v-if="status !== 'siap'" class="r-body">
      <div v-if="status === 'muat'" class="kosong"><b>Membuka buku…</b>Mohon tunggu sebentar.</div>
      <div v-else class="kosong"><b>Buku belum bisa dibuka</b>{{ galatTeks }}</div>
    </div>
    <PerpusReaderFlip v-else-if="mode !== 'teks'" ref="flipRef" :b="b" :i="i" :n="n" :mode="mode" :fav="halFavSemua"
      @ke="(k) => ganti(k)" @tengah="menuSembunyi = !menuSembunyi" />
    <div v-else ref="body" class="r-body" @touchstart.passive="sentuhMulai" @touchend.passive="sentuhAkhir" @click="sel?.jenis === 'baru' && (sel = null)">
      <article :key="i + '-' + anim" ref="wrap" class="page teks" :class="{ mundur: anim === 'mundur', diam: !anim }">
        <template v-for="(p, k) in paragraf" :key="k">
          <h2 v-if="p.judul" dir="auto">{{ p.segs.map(x => x.t).join('') }}</h2>
          <p v-else dir="auto"><template v-for="(sg, j) in p.segs" :key="j"><mark v-if="sg.m !== undefined" :class="{ cat: W.tandai[sg.m]?.cat }" @click.stop="sel = { jenis: 'mark', idx: sg.m }">{{ sg.t }}</mark><template v-else>{{ sg.t }}</template></template></p>
        </template>
        <p v-if="!paragraf.length" class="muted">Halaman ini tidak berisi teks (mungkin berupa gambar). Geser ke halaman berikutnya.</p>
      </article>
    </div>

    <div id="r-sel">
      <div v-if="sel?.jenis === 'baru'" class="selbar"><q>“{{ sel.teks }}”</q>
        <div class="xs"><button class="btn btn-p btn-s" @click="simpanTandai('')">Tandai</button><button class="btn btn-w btn-s" @click="tulisCatatan">Tulis catatan</button><button class="btn btn-s" style="color:#fff;background:rgba(255,255,255,.14)" @click="batal">Batal</button></div>
      </div>
      <div v-else-if="markPilih && sel?.jenis === 'mark'" class="selbar"><q>“{{ markPilih.teks }}”</q>
        <div v-if="markPilih.cat" style="font-size:14px;background:rgba(255,255,255,.12);border-radius:10px;padding:8px 12px">{{ markPilih.cat }}</div>
        <div class="xs"><button class="btn btn-w btn-s" @click="tulisCatatan">{{ markPilih.cat ? 'Ubah catatan' : 'Tambah catatan' }}</button><button class="btn btn-s" style="color:#fff;background:rgba(255,255,255,.14)" @click="hapusTandai(sel.idx)">Hapus tandai</button><button class="btn btn-s" style="color:#fff;background:rgba(255,255,255,.14)" @click="sel = null">Tutup</button></div>
      </div>
    </div>
    <div v-if="petunjukTampil && status === 'siap' && (mode === 'flip' || !sudahAdaTandai)" class="hint">{{ mode === 'flip' ? 'Seret halaman untuk membalik · ketuk tengah untuk sembunyikan menu' : mode === 'scroll' ? 'Gulir ke bawah untuk lanjut membaca' : 'Tahan atau seret pada kalimat untuk menandai' }}</div>

    <div class="r-bot">
      <button class="btn btn-l" :disabled="i === 0" aria-label="Halaman sebelumnya" @click="mode === 'flip' ? flipRef?.mundur() : ganti(i - 1)"><PerpusIkon n="kembali" /></button>
      <div>
        <input class="r-slider" type="range" min="0" :max="Math.max(0, n - 1)" step="1" :value="i" aria-label="Lompat ke halaman"
          :style="{ '--isi': (n > 1 ? i / (n - 1) * 100 : 0) + '%' }" @change="ganti(Number(($event.target as HTMLInputElement).value))">
        <small class="num">Halaman {{ i + 1 }} dari {{ n || '…' }}</small>
      </div>
      <button class="btn btn-p" :disabled="!n || i >= n - 1" aria-label="Halaman berikutnya" @click="mode === 'flip' ? flipRef?.maju() : ganti(i + 1)"><PerpusIkon n="maju" /></button>
    </div>

    <div v-if="pop" id="r-pop">
      <div class="pop">
        <div>
          <div class="lbl">Ukuran huruf</div>
          <div class="seg">
            <button aria-label="Perkecil huruf" @click="atur('fs', Math.max(12, W.fs - 2))">A−</button>
            <button disabled class="on num">{{ Math.round((W.fs / 19) * 100) }}%</button>
            <button aria-label="Perbesar huruf" @click="atur('fs', Math.min(34, W.fs + 2))">A+</button>
          </div>
          <div class="zoom-presets">
            <button :class="{ on: W.fs === 15 }" @click="atur('fs', 15)">80%</button>
            <button :class="{ on: W.fs === 19 }" @click="atur('fs', 19)">100%</button>
            <button :class="{ on: W.fs === 24 }" @click="atur('fs', 24)">125%</button>
            <button :class="{ on: W.fs === 29 }" @click="atur('fs', 29)">150%</button>
          </div>
        </div>
        <div><div class="lbl">Latar membaca</div><div class="seg"><button v-for="[k, nm] in [['terang', 'Terang'], ['sepia', 'Sepia'], ['gelap', 'Gelap']]" :key="k" :class="{ on: W.tema === k }" @click="atur('tema', k!)">{{ nm }}</button></div></div>
      </div>
    </div>

    <PerpusReaderPanel v-if="panel" :b="b" :i="i" :n="n" :isi="isi" :panel="panel" @ganti="panel = $event" @tutup="panel = null" @ke="(k) => { panel = null; ganti(k) }" @hapus="hapusTandai" />
  </div>
</template>
