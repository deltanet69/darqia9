<template>
  <div :class="full ? 'sm:col-span-2' : ''">
    <label :for="id" class="mb-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-slate-800">
      {{ label }}
      <span v-if="sumber === 'spmb'" class="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">dari SPMB</span>
      <span v-else-if="sumber === 'sekolah'" class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">dari data sekolah</span>
      <span v-else-if="wajib" class="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">wajib dilengkapi</span>
      <span v-else class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">opsional</span>
    </label>
    <select
      v-if="opsi"
      :id="id"
      :value="modelValue ?? ''"
      class="min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      :class="kelas"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option value="">— pilih —</option>
      <option v-if="modelValue && !opsi.some(o => o.nilai === modelValue)" :value="modelValue">{{ modelValue }}</option>
      <option v-for="o in opsi" :key="o.nilai" :value="o.nilai">{{ o.label }}</option>
    </select>
    <input
      v-else
      :id="id"
      :value="modelValue ?? ''"
      :type="type"
      :inputmode="inputmode"
      :maxlength="maxlength"
      :placeholder="placeholder"
      class="min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      :class="kelas"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
    <p v-if="galat" class="mt-1 text-xs font-medium text-rose-600">{{ galat }}</p>
    <p v-else-if="hint" class="mt-1 text-xs text-slate-500">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
// Satu field form Lengkapi Data Master: label + badge sumber data + input/select.
const props = withDefaults(defineProps<{
  id: string
  label: string
  modelValue?: string | number | null
  sumber?: 'spmb' | 'sekolah'
  wajib?: boolean
  galat?: string
  hint?: string
  full?: boolean
  type?: string
  inputmode?: string
  maxlength?: number
  placeholder?: string
  opsi?: Array<{ nilai: string, label: string }>
}>(), { wajib: true, type: 'text' })

const emit = defineEmits<{ 'update:modelValue': [string] }>()

const kosong = computed(() => props.modelValue === null || props.modelValue === undefined || String(props.modelValue).trim() === '')
const kelas = computed(() => props.galat
  ? 'border-rose-300 bg-rose-50'
  : props.wajib && kosong.value ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200')
</script>
