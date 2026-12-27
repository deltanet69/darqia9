// Tes Nilai Manual CBT (0192) — jalankan: node tests/cbt-nilai-manual.mjs
// Menjaga kontrak: gerbang server, alasan wajib, log aktivitas, nilai manual
// mengalir ke rekap/orang tua/siswa/Agenda, badge+modal UI, banner jujur
// Detail Jawaban, dan fallback jujur sebelum migrasi dirun.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const baca = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const sql = baca('supabase/migrations/0192_nilai_manual_cbt.sql')
const nilai = baca('app/utils/cbtNilai.ts')
const data = baca('app/composables/useAdminCbtData.ts')
const results = baca('app/components/adminV2/cbt/CbtV2Results.vue')
const detail = baca('app/components/adminV2/cbt/CbtV2DetailJawaban.vue')

// Kolom + RPC dengan gerbang yang benar (bukan user_metadata.role).
for (const kolom of ['nilai_manual', 'nilai_manual_alasan', 'nilai_manual_oleh', 'nilai_manual_pada']) {
  assert.ok(sql.includes(kolom), `kolom ${kolom} ada`)
}
assert.ok(sql.includes('cbt_set_nilai_manual'), 'RPC set nilai manual ada')
assert.ok(sql.includes('app_is_superadmin()'), 'Superadmin boleh')
assert.ok(sql.includes("cbt_izin_nilai('cbt', v_jenjang, 'ubah')"), 'izin ubah Nilai Siswa boleh')
assert.ok(sql.includes("cbt_pengampu_ujian('cbt', v_exam_id)"), 'pengampu/guru mapel boleh')
assert.ok(!sql.includes('raw_user_meta_data') && !sql.includes("-> 'user_metadata'"), 'tidak memakai user_metadata.role')
assert.ok(sql.includes("v_status <> 'selesai'"), 'hanya penugasan selesai')
assert.ok(sql.includes('length(v_alasan) < 5'), 'alasan wajib')
assert.ok(sql.includes('insert into public.activity_logs'), 'tercatat di log aktivitas')
assert.ok(sql.includes('p_nilai < 0 or p_nilai > 100'), 'nilai dibatasi 0-100')

// Nilai manual adalah angka yang sama di semua jalur baca + sinkron Agenda.
assert.ok(sql.includes("'nilaiManual', ea.nilai_manual"), 'rekap mengekspos nilai manual')
assert.ok(sql.includes('coalesce(ea.nilai_manual, least(100, round(j.skor, 1)))'), 'rekap: manual menimpa hitungan')
assert.ok(sql.includes('coalesce(x.nilai_manual, least(100, round(x.skor, 1)))'), 'orang tua: manual tanpa badge')
assert.ok(sql.includes('nilai := v_manual'), 'hasil siswa: manual menimpa')
assert.ok(sql.includes('coalesce(a.nilai_manual, coalesce(sum(w.score), 0))'), 'sinkron Agenda PTS/PAS memakai manual')
assert.ok(sql.includes('coalesce(si.nilai_manual,'), 'sinkron Produktif memakai manual')
assert.ok(sql.includes('b.nilai_manual is distinct from l.nilai_manual'), 'trigger sinkron ikut perubahan manual')
assert.ok(!/update public\.exam_answers[^;]*nilai_manual/.test(sql), 'jawaban siswa tidak disentuh')

// Tipe + status: manual final, tidak ditahan koreksi esai.
assert.ok(nilai.includes('nilaiManual'), 'tipe NilaiPenugasan punya nilaiManual')
assert.ok(nilai.includes('alasanManual'), 'tipe NilaiPenugasan punya alasanManual')
assert.ok(nilai.includes('r.nilaiManual == null && r.menunggu > 0'), 'status manual tidak jadi Perlu Koreksi')

// Composable: RPC + pesan jujur bila migrasi belum dirun.
assert.ok(data.includes("client.rpc('cbt_set_nilai_manual'"), 'composable memanggil RPC')
assert.ok(data.includes('0192_nilai_manual_cbt.sql'), 'pesan migrasi 0192 bila RPC belum ada')
assert.ok(data.includes('setNilaiManual,'), 'setNilaiManual diekspor')

// UI Nilai Siswa: badge, tombol hanya CBT + selesai + berhak, modal nilai+alasan+hapus.
assert.ok(results.includes('Nilai Manual'), 'badge Nilai Manual tampil')
assert.ok(results.includes("sumber === 'cbt'"), 'tombol hanya sumber CBT')
assert.ok(results.includes('bolehNilaiManual'), 'tombol digerbang hak koreksi ujian')
assert.ok(results.includes('alasanManual'), 'alasan tampil ke admin')
assert.ok(results.includes('Hapus nilai manual'), 'bisa hapus kembali ke hitungan jawaban')
assert.ok(results.includes(':nilai-manual="selectedStudent.nilaiManual"'), 'manual diteruskan ke Detail Jawaban')

// Detail Jawaban: banner jujur, jawaban apa adanya.
assert.ok(detail.includes('nilaiManual'), 'detail menerima nilai manual')
assert.ok(detail.includes('ditetapkan manual'), 'banner nilai manual')
assert.ok(detail.includes('tampil apa adanya'), 'jawaban tidak dikarang')

console.log('cbt-nilai-manual: gerbang/alasan/log/rekap/agenda/UI lulus')
