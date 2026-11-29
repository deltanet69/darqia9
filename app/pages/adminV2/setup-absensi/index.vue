<script setup lang="ts">
import SistemPageShell from '~/components/adminV2/sistem/SistemPageShell.vue'
import SetupAbsensiManager from '~/components/adminV2/sistem/SetupAbsensiManager.vue'
</script>

<template>
  <SistemPageShell judul="Setup Absensi" modul-label="Setup Absensi" modul-to="/adminV2/setup-absensi">
    <SetupAbsensiManager />
  </SistemPageShell>
</template>
