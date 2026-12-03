<template>
  <form novalidate @submit.prevent="kirim">
    <template v-for="k in kolom" :key="k.id">
      <label :for="k.id" style="display:block;margin-top:14px;font-size:14px;color:#51607F">{{ k.label }}</label>
      <div style="position:relative;margin-top:6px">
        <input :id="k.id" v-model="k.model.value" class="fld" :type="lihat[k.id] ? 'text' : 'password'" :autocomplete="k.auto" style="padding-right:56px">
        <button type="button" :aria-label="lihat[k.id] ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:#64748B" @click="lihat[k.id] = !lihat[k.id]">
          <svg v-if="!lihat[k.id]" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
          <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.4 7.6A17 17 0 0 0 2 12s3.6 6 10 6a9.6 9.6 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
        </button>
      </div>
    </template>
    <div v-if="galat" role="alert" style="margin-top:12px;padding:10px 14px;border-radius:14px;background:#FDECEC;color:#9A1F1F;font-size:15px;line-height:1.4">{{ galat }}</div>
    <button class="press" type="submit" :disabled="sibuk" style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:56px;margin-top:18px;border-radius:18px;background:linear-gradient(135deg,var(--p1),var(--p0));color:#fff;font-size:17px;font-weight:600;box-shadow:0 12px 26px rgba(10,42,92,.25)">
      <span v-if="sibuk" class="spin" />
      <span>{{ sibuk ? 'Menyimpan…' : 'Simpan kata sandi' }}</span>
    </button>
  </form>
</template>

<script setup lang="ts">
// Form ganti kata sandi orang tua (dipakai di layar masuk saat kata sandi awal, dan di Profil).
const props = defineProps<{ lamaAwal?: string }>()
const emit = defineEmits<{ selesai: [] }>()
const { api, pesanGalat, sesi } = useOrtu()

const lama = ref('')
const baru = ref('')
const ulang = ref('')
const galat = ref('')
const sibuk = ref(false)
const lihat = reactive<Record<string, boolean>>({})
const kolom = computed(() => [
  ...(props.lamaAwal ? [] : [{ id: 'sandi-lama', label: 'Kata sandi saat ini', auto: 'current-password', model: lama }]),
  { id: 'sandi-baru', label: 'Kata sandi baru (minimal 8 karakter)', auto: 'new-password', model: baru },
  { id: 'sandi-ulang', label: 'Ulangi kata sandi baru', auto: 'new-password', model: ulang }
])

const kirim = async () => {
  galat.value = ''
  const sandiLama = props.lamaAwal || lama.value
  if (!sandiLama) { galat.value = 'Isi kata sandi saat ini.'; return }
  if (baru.value.length < 8) { galat.value = 'Kata sandi baru minimal 8 karakter.'; return }
  if (baru.value !== ulang.value) { galat.value = 'Ulangan kata sandi baru tidak sama.'; return }
  sibuk.value = true
  try {
    await api('/api/ortu/ganti-password', { method: 'POST', body: { lama: sandiLama, baru: baru.value } })
    if (sesi.value) sesi.value.wajibGanti = false
    lama.value = baru.value = ulang.value = ''
    emit('selesai')
  } catch (e) {
    galat.value = pesanGalat(e)
  } finally {
    sibuk.value = false
  }
}
</script>
