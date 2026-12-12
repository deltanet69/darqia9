<script setup lang="ts">
import SistemPageShell from '~/components/adminV2/sistem/SistemPageShell.vue'
import MonitoringDatabaseManager from '~/components/adminV2/sistem/MonitoringDatabaseManager.vue'
</script>

<template>
  <SistemPageShell judul="Monitoring Database" modul-label="Monitoring Database" modul-to="/adminV2/monitoring-database">
    <MonitoringDatabaseManager />
  </SistemPageShell>
</template>
