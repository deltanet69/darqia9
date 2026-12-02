<script setup lang="ts">
// Alert dari Superadmin agar guru segera menyusun bank soal (dikirim lewat CbtV2BankRekap). Tampil sampai guru menutupnya.
import { onMounted, ref } from 'vue'

const client = useSupabaseClient()
const rbac = useRbac()
const alerts = ref<{ id: string, source: string, pesan: string }[]>([])

onMounted(async () => {
  const guruId = rbac.tertautGuru.value ? rbac.state.value.subjekSaya : null
  if (!guruId) return
  const { data } = await client.from('bank_soal_alert').select('id, source, pesan').eq('teacher_id', guruId).is('dibaca_at', null)
  alerts.value = data ?? []
})

const tutup = async (id: string) => {
  const { error } = await client.from('bank_soal_alert').update({ dibaca_at: new Date().toISOString() }).eq('id', id)
  if (!error) alerts.value = alerts.value.filter(a => a.id !== id)
}
</script>

<template>
  <div v-if="alerts.length" class="space-y-2">
    <div v-for="a in alerts" :key="a.id" class="flex items-start gap-3 rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-xs text-[#B54708]" role="alert">
      <p class="flex-1"><b>Pengingat Bank Soal {{ a.source === 'ujian_harian' ? 'LMS' : 'CBT' }}:</b> {{ a.pesan }}</p>
      <button type="button" class="min-h-11 shrink-0 rounded-lg px-3 font-bold hover:bg-[#FEF0C7]" @click="tutup(a.id)">Tutup</button>
    </div>
  </div>
</template>
