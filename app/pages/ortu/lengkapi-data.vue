<template>
  <div class="min-h-dvh bg-slate-50 px-3 py-6 min-[380px]:px-4 sm:py-10">
    <div class="mx-auto max-w-4xl">
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5">
          <img :src="tema.logo" alt="" width="36" height="36" class="h-9 w-9 shrink-0 object-contain">
          <span class="truncate text-sm font-bold" :style="`color:${tema.p0}`">{{ tema.nama }}</span>
        </div>
        <button type="button" class="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100" @click="keluar">Keluar</button>
      </div>

      <div class="mt-5 rounded-2xl border p-4 sm:p-5" :style="`background:${tema.soft};border-color:${tema.soft}`">
        <h1 class="text-xl font-bold tracking-tight sm:text-2xl" :style="`color:${tema.p0}`">Lengkapi Data Pendaftaran</h1>
        <p class="mt-1.5 text-sm leading-relaxed text-slate-700">
          Data pendaftaran <b>{{ sesi?.nama }}</b> belum lengkap. Lengkapi seluruh data siswa, data orang tua, dan dokumen di bawah ini.
          Setelah data tersimpan, tagihan administrasi tahap awal dapat dilihat di menu Administrasi.
        </p>
        <p v-if="data?.kurang.length" class="mt-2 text-xs leading-relaxed text-slate-600">Belum lengkap: {{ data.kurang.join(', ') }}.</p>
      </div>

      <div v-if="galatMuat" role="alert" class="mt-5 rounded-2xl bg-rose-50 p-4 text-sm font-medium text-rose-700">
        {{ galatMuat }}
        <button type="button" class="mt-1 block min-h-11 font-semibold underline" @click="muatUlang">Coba lagi</button>
      </div>

      <div v-else-if="wiz" ref="wizEl" class="mt-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xl shadow-slate-200/50 min-[380px]:p-5 sm:rounded-3xl sm:p-10">
        <SpmbLangkah :step="wiz.step" :step-maks="wiz.stepMaks" :jenjang="key" :jumlah="2" @pilih="wiz.keStep" />
        <SpmbFormulir :w="wiz" :jenjang="key" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { isiDraf, useSpmbForm } from '~/composables/useSpmbForm'

// Calon Siswa yang data SPMB-nya belum lengkap (mis. hasil impor Excel TU) wajib melengkapi di sini dulu:
// formulir langkah 1-2 SPMB online + dokumen. Menu portal lain terkunci sampai data lengkap (lihat ortuSesi).
definePageMeta({ layout: false, middleware: 'ortu-sesi' })
useHead({ title: 'Lengkapi Data · Portal Orang Tua', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

interface DataSpmbOrtu { id: string, kurang: string[], dokumenAda: string[], form: Record<string, unknown> }

const { sesi, tema, api, pesanGalat, keluar } = useOrtu()
const key = sesi.value?.jenjang === 'SMP' ? 'smp' : 'smk'

let data: DataSpmbOrtu | null = null
let galatMuat = ''
try {
  data = await api<DataSpmbOrtu>('/api/ortu/spmb-data')
} catch (e) {
  galatMuat = pesanGalat(e)
}
const muatUlang = () => window.location.reload()

const spmb = data
  ? useSpmbForm(key, {
      lengkapi: {
        id: data.id,
        dokumenAda: data.dokumenAda,
        simpan: async (isian, dokumen) => {
          await api('/api/ortu/spmb-data', { method: 'POST', body: { data: isian, dokumen } })
          if (sesi.value) sesi.value.wajibLengkapi = false
          await navigateTo('/ortu/administrasi', { replace: true })
        }
      }
    })
  : null
if (spmb && data) {
  isiDraf(spmb.form, data.form)
  if (!spmb.form.s_agama) spmb.form.s_agama = 'Islam'
}
const wiz = spmb ? reactive(spmb) : null
const wizEl = spmb?.wizEl
</script>
