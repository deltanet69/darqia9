<script setup lang="ts">
import { usePerpus } from '~/composables/usePerpus'
import type { Buku } from '~/composables/perpusCore'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

// Mode Flip & Scroll: halaman tampil persis aslinya sebagai gambar WebP dari server
// (/api/perpus/halaman), jadi tabel/rumus/dua kolom tidak pernah acak seperti teks mengalir.
// Hanya halaman di sekitar posisi baca yang dimuat; berkas PDF tidak pernah sampai ke klien.
const props = defineProps<{ b: Buku, i: number, n: number, mode: 'flip' | 'scroll', fav: number[] }>()
const emit = defineEmits<{ ke: [i: number], tengah: [] }>()
const P = usePerpus()

const urls = reactive(new Map<number, string>())
const gagal = reactive(new Set<number>())
const memuat = new Set<number>()
const aspek = ref(0.707) // lebar/tinggi halaman; diperbarui dari gambar pertama yang termuat
const panggung = ref<HTMLElement>()
const bukuEl = ref<HTMLElement>()
const gulirEl = ref<HTMLElement>()
const ukuran = reactive({ w: 0, h: 0 })
const lebarLayar = ref(0)
const duaHalaman = computed(() => lebarLayar.value >= 900)

// ----- muat gambar halaman (blob + token; <img> biasa tidak bisa membawa Authorization) -----
const lebarMinta = () => (props.mode === 'scroll' || !duaHalaman.value ? 800 : 1100)
async function muatGambar(i: number) {
  if (i < 0 || i >= props.n || urls.has(i) || memuat.has(i)) return
  memuat.add(i)
  try {
    const r = await fetch(`/api/perpus/halaman/${encodeURIComponent(props.b.id)}?i=${i}&w=${lebarMinta()}`, {
      headers: { Authorization: `Bearer ${await P.token()}` }
    })
    if (!r.ok) throw new Error(String(r.status))
    urls.set(i, URL.createObjectURL(await r.blob()))
    gagal.delete(i)
    // jaga memori HP: simpan paling banyak 14 halaman terakhir di sekitar posisi baca
    if (urls.size > 14) {
      for (const k of [...urls.keys()].sort((a, b2) => Math.abs(b2 - props.i) - Math.abs(a - props.i))) {
        if (urls.size <= 14) break
        if (Math.abs(k - props.i) > 4) { URL.revokeObjectURL(urls.get(k)!); urls.delete(k) }
      }
    }
  } catch { gagal.add(i) } finally { memuat.delete(i) }
}
const siapkanGambar = (pusat: number) => { for (let k = pusat - 2; k <= pusat + 3; k++) muatGambar(k) }
const saatGambarMuat = (e: Event) => {
  const img = e.target as HTMLImageElement
  if (img.naturalWidth && img.naturalHeight) aspek.value = img.naturalWidth / img.naturalHeight
}

// ----- spread (dua halaman) -----
const spreads = computed<Array<[number | null, number | null]>>(() => {
  const s: Array<[number | null, number | null]> = [[null, 0]]
  for (let k = 1; k < props.n; k += 2) s.push([k, k + 1 < props.n ? k + 1 : null])
  return s
})
const spreadDari = (i: number) => Math.max(0, spreads.value.findIndex(s => s[0] === i || s[1] === i))
const tampil = ref<[number | null, number | null]>([null, props.i])
interface Daun { depan: number | null, belakang: number | null, kiri: number, lebar: number, asal: string, sudut: number, dari: number, ke: number, tujuan: number }
const daun = ref<Daun | null>(null)
let membalik = false

function segarkan() {
  tampil.value = duaHalaman.value ? spreads.value[spreadDari(props.i)]! : [null, props.i]
  siapkanGambar(props.i)
}
watch(() => [props.i, props.n, duaHalaman.value, props.mode], () => { if (!membalik) segarkan() })

const ukuranBuku = computed(() => {
  const availW = Math.max(0, ukuran.w - 20), availH = Math.max(0, ukuran.h - 20)
  if (!availW || !availH) return { w: 0, h: 0 }
  const rasio = duaHalaman.value ? aspek.value * 2 : aspek.value
  let w = Math.min(availW, availH * rasio)
  if (!duaHalaman.value) w = Math.min(w, 560)
  return { w, h: w / rasio }
})
const geserX = computed(() => {
  if (!duaHalaman.value || props.mode !== 'flip') return 0
  const s = spreadDari(props.i)
  if (s === 0) return -ukuranBuku.value.w / 4
  if (s === spreads.value.length - 1 && spreads.value[s]![1] === null) return ukuranBuku.value.w / 4
  return 0
})

// ----- mesin flip -----
function siapkanBalik(arah: 1 | -1): Daun | null {
  if (membalik || !props.n) return null
  if (!duaHalaman.value) {
    const tujuan = props.i + arah
    if (tujuan < 0 || tujuan >= props.n) return null
    tampil.value = [null, arah > 0 ? tujuan : props.i]
    return arah > 0
      ? { depan: props.i, belakang: tujuan, kiri: 0, lebar: 100, asal: 'left center', sudut: 0, dari: 0, ke: -180, tujuan }
      : { depan: tujuan, belakang: props.i, kiri: 0, lebar: 100, asal: 'left center', sudut: -180, dari: -180, ke: 0, tujuan }
  }
  const s = spreadDari(props.i), t = s + arah
  if (t < 0 || t >= spreads.value.length) return null
  const kini = spreads.value[s]!, target = spreads.value[t]!
  const tujuan = target[1] ?? target[0]!
  if (arah > 0) {
    tampil.value = [kini[0], target[1]]
    return { depan: kini[1], belakang: target[0], kiri: 50, lebar: 50, asal: 'left center', sudut: 0, dari: 0, ke: -180, tujuan }
  }
  tampil.value = [target[0], kini[1]]
  return { depan: kini[0], belakang: target[1], kiri: 0, lebar: 50, asal: 'right center', sudut: 0, dari: 0, ke: 180, tujuan }
}
function animasiDaun(d: Daun, keSudut: number, selesai: () => void) {
  const dari = d.sudut, t0 = performance.now(), dur = Math.max(160, Math.abs(keSudut - dari) / 180 * 600)
  const langkah = (t: number) => {
    const k = Math.min(1, (t - t0) / dur)
    d.sudut = dari + (keSudut - dari) * (1 - Math.pow(1 - k, 3))
    if (k < 1) requestAnimationFrame(langkah); else selesai()
  }
  requestAnimationFrame(langkah)
}
function balik(arah: 1 | -1) {
  if (props.mode !== 'flip' || zoom.value > 1) return
  const d = siapkanBalik(arah)
  if (!d) return
  membalik = true; daun.value = d
  siapkanGambar(d.tujuan)
  animasiDaun(d, d.ke, () => { membalik = false; daun.value = null; emit('ke', d.tujuan) })
}
defineExpose({ maju: () => balik(1), mundur: () => balik(-1) })

// ----- zoom (klik dua kali) + geser -----
const zoom = ref(1), pan = reactive({ x: 0, y: 0 })

// ----- gestur: seret membalik, ketuk tepi pindah, ketuk tengah sembunyikan menu -----
let seret: { x0: number, y0: number, d: Daun | null, rasio: number, panX: number, panY: number } | null = null
const tunjukMulai = (e: PointerEvent) => {
  if (props.mode !== 'flip' || membalik) return
  seret = { x0: e.clientX, y0: e.clientY, d: null, rasio: 0, panX: pan.x, panY: pan.y }
  bukuEl.value?.setPointerCapture(e.pointerId)
}
const tunjukGerak = (e: PointerEvent) => {
  if (!seret) return
  const dx = e.clientX - seret.x0, dy = e.clientY - seret.y0
  if (zoom.value > 1) { pan.x = seret.panX + dx; pan.y = seret.panY + dy; return }
  if (!seret.d && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
    seret.d = siapkanBalik(dx < 0 ? 1 : -1)
    if (seret.d) { membalik = true; daun.value = seret.d; siapkanGambar(seret.d.tujuan) }
  }
  if (seret.d) {
    const lebarDaun = ukuranBuku.value.w * (duaHalaman.value ? 0.5 : 1)
    seret.rasio = Math.max(0, Math.min(1, Math.abs(dx) / Math.max(1, lebarDaun)))
    seret.d.sudut = seret.d.dari + (seret.d.ke - seret.d.dari) * seret.rasio
  }
}
const tunjukAkhir = (e: PointerEvent) => {
  if (!seret) return
  const dx = e.clientX - seret.x0
  if (seret.d) {
    const d = seret.d, tuntas = seret.rasio > 0.32
    animasiDaun(d, tuntas ? d.ke : d.dari, () => {
      membalik = false; daun.value = null
      if (tuntas) emit('ke', d.tujuan); else segarkan()
    })
  } else if (zoom.value === 1 && Math.abs(dx) < 8 && bukuEl.value) {
    const r = bukuEl.value.getBoundingClientRect()
    const rel = (e.clientX - r.left) / r.width
    if (rel < 0.2) balik(-1)
    else if (rel > 0.8) balik(1)
    else emit('tengah')
  }
  seret = null
}
const klikDua = () => {
  zoom.value = zoom.value > 1 ? 1 : 1.7
  if (zoom.value === 1) { pan.x = 0; pan.y = 0 }
  else P.toast('Zoom aktif — seret untuk menggeser, klik dua kali untuk kembali')
}

// ----- mode scroll: muat malas + penanda halaman aktif -----
let pengamat: IntersectionObserver | null = null
let dariSpy = -1 // halaman hasil spy sendiri: jangan di-scrollIntoView lagi (itu yang bikin meluncur sampai akhir)
let spyJalan = false
function pasangPengamat() {
  pengamat?.disconnect()
  if (props.mode !== 'scroll' || !gulirEl.value) return
  pengamat = new IntersectionObserver((entri) => {
    for (const en of entri) if (en.isIntersecting) muatGambar(Number((en.target as HTMLElement).dataset.i))
  }, { root: gulirEl.value, rootMargin: '900px 0px' })
  gulirEl.value.querySelectorAll('[data-i]').forEach(el => pengamat!.observe(el))
}
const saatGulir = () => {
  if (spyJalan || !gulirEl.value) return
  spyJalan = true
  requestAnimationFrame(() => {
    spyJalan = false
    const g = gulirEl.value
    if (!g || props.mode !== 'scroll') return
    const pertama = g.querySelector('[data-i]') as HTMLElement | null
    if (!pertama) return
    const tinggi = pertama.offsetHeight + 22 // tinggi halaman + jarak antar halaman
    const i = Math.max(0, Math.min(props.n - 1, Math.floor((g.scrollTop + 140) / tinggi)))
    if (i !== props.i) { dariSpy = i; emit('ke', i) }
  })
}
watch(() => props.mode, async (m) => {
  zoom.value = 1; pan.x = 0; pan.y = 0
  if (m === 'scroll') {
    await nextTick(); pasangPengamat()
    gulirEl.value?.querySelector(`[data-i="${props.i}"]`)?.scrollIntoView({ block: 'start' })
  } else { pengamat?.disconnect(); segarkan() }
})
watch(() => props.i, (i) => {
  if (i === dariSpy) { dariSpy = -1; return }
  if (props.mode === 'scroll' && gulirEl.value) {
    const el = gulirEl.value.querySelector(`[data-i="${i}"]`)
    const r = el?.getBoundingClientRect(), g = gulirEl.value.getBoundingClientRect()
    if (el && r && (r.bottom < g.top || r.top > g.bottom)) el.scrollIntoView({ block: 'start' })
  }
})

let ro: ResizeObserver | null = null
const ukurLayar = () => { lebarLayar.value = window.innerWidth }
onMounted(() => {
  ukurLayar()
  window.addEventListener('resize', ukurLayar)
  if (panggung.value) {
    ro = new ResizeObserver(() => {
      if (panggung.value) { ukuran.w = panggung.value.clientWidth; ukuran.h = panggung.value.clientHeight }
    })
    ro.observe(panggung.value)
  }
  segarkan()
  if (props.mode === 'scroll') nextTick(pasangPengamat)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', ukurLayar)
  ro?.disconnect(); pengamat?.disconnect()
  urls.forEach(u => URL.revokeObjectURL(u))
})
</script>

<template>
  <div v-if="mode === 'flip'" ref="panggung" class="flip-panggung">
    <div class="flip-geser" :style="{ transform: `translate(${pan.x + geserX}px, ${pan.y}px) scale(${zoom})` }">
      <div ref="bukuEl" class="flip-buku" :style="{ width: ukuranBuku.w + 'px', height: ukuranBuku.h + 'px' }"
        @pointerdown="tunjukMulai" @pointermove="tunjukGerak" @pointerup="tunjukAkhir" @pointercancel="tunjukAkhir" @dblclick="klikDua">
        <div class="flip-spread">
          <div v-for="(hal, sisi) in tampil" v-show="duaHalaman || hal !== null" :key="sisi" class="flip-slot" :class="{ kosong: hal === null }">
            <div v-if="hal !== null" class="flip-hal" :class="sisi === 0 ? 'kiri' : 'kanan'">
              <img v-if="urls.get(hal)" :src="urls.get(hal)" :alt="`Halaman ${hal + 1}`" draggable="false" @load="saatGambarMuat">
              <div v-else class="flip-muat">{{ gagal.has(hal) ? 'Halaman gagal dimuat' : 'Memuat halaman…' }}</div>
              <span v-if="fav.includes(hal)" class="flip-pita" />
            </div>
          </div>
        </div>
        <div v-if="daun" class="flip-daun" :style="{ left: daun.kiri + '%', width: daun.lebar + '%', transformOrigin: daun.asal, transform: `rotateY(${daun.sudut}deg)` }">
          <div class="flip-muka">
            <div v-if="daun.depan !== null" class="flip-hal" :class="daun.kiri === 0 && duaHalaman ? 'kiri' : 'kanan'">
              <img v-if="urls.get(daun.depan)" :src="urls.get(daun.depan)" alt="" draggable="false">
              <div v-else class="flip-muat">Memuat halaman…</div>
            </div>
            <div class="flip-bayang" :style="{ opacity: Math.sin(Math.min(Math.abs(daun.sudut), 180) * Math.PI / 180) * 0.85 }" />
          </div>
          <div class="flip-muka belakang">
            <div v-if="daun.belakang !== null" class="flip-hal" :class="daun.kiri === 0 && duaHalaman ? 'kanan' : 'kiri'">
              <img v-if="urls.get(daun.belakang)" :src="urls.get(daun.belakang)" alt="" draggable="false">
              <div v-else class="flip-muat">Memuat halaman…</div>
            </div>
            <div class="flip-bayang balik" :style="{ opacity: Math.sin(Math.min(Math.abs(daun.sudut), 180) * Math.PI / 180) * 0.85 }" />
          </div>
        </div>
      </div>
    </div>
  </div>

  <div v-else ref="gulirEl" class="flip-gulir" @scroll.passive="saatGulir">
    <div class="flip-gulir-kolom">
      <div v-for="k in n" :key="k - 1" class="flip-gulir-hal" :data-i="k - 1" :style="{ aspectRatio: String(aspek) }">
        <img v-if="urls.get(k - 1)" :src="urls.get(k - 1)" :alt="`Halaman ${k}`" loading="lazy" @load="saatGambarMuat">
        <div v-else class="flip-muat">{{ gagal.has(k - 1) ? 'Halaman gagal dimuat' : `Halaman ${k}` }}</div>
        <span v-if="fav.includes(k - 1)" class="flip-pita" />
      </div>
    </div>
  </div>
</template>
