<script setup lang="ts">
import SistemPageShell from '~/components/adminV2/sistem/SistemPageShell.vue'
import RegistrasiKartuManager from '~/components/adminV2/sistem/RegistrasiKartuManager.vue'
</script>

<template>
  <SistemPageShell judul="Registrasi Kartu RFID" modul-label="Registrasi Kartu" modul-to="/adminV2/absensi/kartu">
    <RegistrasiKartuManager />
  </SistemPageShell>
</template>
