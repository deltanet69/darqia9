<script setup lang="ts">
import SistemPageShell from '~/components/adminV2/sistem/SistemPageShell.vue'
import PengaturanRaporManager from '~/components/adminV2/sistem/PengaturanRaporManager.vue'
</script>

<template>
  <SistemPageShell judul="Pengaturan Rapor & Leger" modul-label="Pengaturan Rapor & Leger" modul-to="/adminV2/pengaturan-rapor">
    <PengaturanRaporManager />
  </SistemPageShell>
</template>
