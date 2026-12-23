// ============================================================
// Worker pengirim WA Darqia — SATU-SATUNYA proses yang menguras
// antrean wa_outbox (migrasi 0093) ke OpenWA.
//
// Jalan di VPS produksi lewat PM2 (app terpisah dari Nuxt):
//   pm2 start scripts/wa-worker.mjs --name darqia-wa-worker
// Env yang dibutuhkan (dari /srv/darqia/app/.env, dimuat PM2 --env-file):
//   NUXT_PUBLIC_SUPABASE_URL, NUXT_SUPABASE_SECRET_KEY,
//   OPENWA_URL, OPENWA_API_KEY, OPENWA_SESSION
//
// Aturan anti-ban lapis aplikasi (di luar governor pacing OpenWA):
//  1. Jam aktif 06:00–21:00 WIB.
//  2. Semua notifikasi tetap terkirim sesuai data — yang diatur
//     hanya ritmenya (keputusan user 23 Des 2026, sesudah nomor
//     dibatasi WhatsApp gara-gara 194 pesan dalam 4 jam):
//     - blast (tes/pengingat/dll): jeda acak 60–110 detik
//     - prioritas (status/pendaftaran/akses): jeda acak 30–60 detik
//       dan menyalip antrean blast
//     - tiap 20 pesan terkirim: istirahat 5–8 menit
//     - target user: batch 91 penerima beres 2–3 jam
//     - masa pemulihan (WA_PEMULIHAN_SAMPAI): jeda 1,2x lipat
//  3. Maks 3 percobaan; 429 SEND_PACING_LIMITED dihormati persis
//     retryAfterSeconds-nya dan TIDAK dihitung sebagai percobaan.
//  4. Sesi tidak siap -> berhenti mengirim, antrean menunggu.
// ============================================================

import { createClient } from '@supabase/supabase-js'

const JAM_MULAI = 6
const JAM_SELESAI = 21
const JEDA_BLAST = [60_000, 110_000]
const JEDA_PRIORITAS = [30_000, 60_000]
const ISTIRAHAT_20 = [5 * 60_000, 8 * 60_000]
const FUNGSI_PRIORITAS = ['status', 'pendaftaran', 'akses']
const MAKS_COBA = 3
// Pembatasan WhatsApp 23 Des 2026 diperkirakan berakhir 24 Des
// ~11:35 WIB; jeda 1,2x lipat sampai 25 Des 11:35 WIB. Sesuaikan
// lewat env WA_PEMULIHAN_SAMPAI (ISO) bila countdown berubah.
const PEMULIHAN_SAMPAI = Date.parse(process.env.WA_PEMULIHAN_SAMPAI || '2026-12-25T04:35:00Z')

const OW = (process.env.OPENWA_URL || 'http://127.0.0.1:2786').replace(/\/$/, '')
const OW_KEY = process.env.OPENWA_API_KEY || ''
const SESI = process.env.OPENWA_SESSION || 'spmb'

const supabase = createClient(process.env.NUXT_PUBLIC_SUPABASE_URL, process.env.NUXT_SUPABASE_SECRET_KEY)
const tidur = (ms) => new Promise((r) => setTimeout(r, ms))
const acak = ([min, maks]) => min + Math.floor(Math.random() * (maks - min))
const pengaliPemulihan = () => (Date.now() < PEMULIHAN_SAMPAI ? 1.2 : 1)
let terkirimSejakMulai = 0

// Jeda sesudah satu pesan terkirim, mengikuti pola istirahat.
function jedaSesudahKirim(prioritas) {
  const kali = pengaliPemulihan()
  if (terkirimSejakMulai % 20 === 0) return acak(ISTIRAHAT_20) * kali
  return acak(prioritas ? JEDA_PRIORITAS : JEDA_BLAST) * kali
}

function dalamJamAktif() {
  const jam = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }))
  return jam >= JAM_MULAI && jam < JAM_SELESAI
}

async function ow(path, init = {}) {
  const res = await fetch(`${OW}/api${path}`, {
    ...init,
    headers: { 'X-API-Key': OW_KEY, 'Content-Type': 'application/json', ...(init.headers || {}) }
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const e = new Error(data?.message || `OpenWA ${res.status}`)
    e.status = res.status
    e.code = data?.code
    e.retryAfterSeconds = data?.retryAfterSeconds
    throw e
  }
  return data
}

async function sesiSiap() {
  const daftar = await ow('/sessions')
  const s = (Array.isArray(daftar) ? daftar : []).find((x) => x.name === SESI)
  return s && ['ready', 'connected'].includes(String(s.status)) ? s : null
}

// Mengembalikan lama tidur (ms) sebelum putaran berikutnya.
async function putaran() {
  if (!dalamJamAktif()) return 15_000
  const sesi = await sesiSiap().catch(() => null)
  if (!sesi) return 15_000
  // Jalur prioritas menyalip antrean blast.
  let { data } = await supabase
    .from('wa_outbox')
    .select('*')
    .eq('keadaan', 'antre')
    .lt('percobaan', MAKS_COBA)
    .in('fungsi', FUNGSI_PRIORITAS)
    .order('dibuat_at', { ascending: true })
    .limit(1)
  if (!data?.length) {
    ; ({ data } = await supabase
      .from('wa_outbox')
      .select('*')
      .eq('keadaan', 'antre')
      .lt('percobaan', MAKS_COBA)
      .order('dibuat_at', { ascending: true })
      .limit(1))
  }
  if (!data?.length) return 15_000
  const p = data[0]
  const prioritas = FUNGSI_PRIORITAS.includes(p.fungsi)
  try {
    const chatId = `${p.tujuan}@c.us`
    // Lampiran bukti pendaftaran dari storage spmb-bukti; gagal unduh -> kirim teks saja.
    // PNG dikirim sebagai gambar (mudah dilihat/disimpan orang tua), PDF sebagai dokumen.
    let dokumen = null
    let gambar = false
    if (p.lampiran) {
      const { data: berkas } = await supabase.storage.from('spmb-bukti').download(p.lampiran)
      if (berkas) {
        gambar = String(p.lampiran).toLowerCase().endsWith('.png')
        dokumen = {
          base64: Buffer.from(await berkas.arrayBuffer()).toString('base64'),
          filename: `${String(p.lampiran).includes('kartu-tes') ? 'Kartu-Tes' : 'Bukti-Pendaftaran'}-${p.reg_id}.${gambar ? 'png' : 'pdf'}`,
          mimetype: gambar ? 'image/png' : 'application/pdf'
        }
      }
    }
    await ow(`/sessions/${sesi.id}/messages/${dokumen ? (gambar ? 'send-image' : 'send-document') : 'send-text'}`, {
      method: 'POST',
      // Kunci lama bisa berisi spasi (dari status) — OpenWA menolaknya;
      // sanitasi ke ASCII tampak sebelum kirim.
      headers: { 'Idempotency-Key': String(p.dedupe_key || '').replace(/[^\x21-\x7E]/g, '-').slice(0, 255) },
      body: JSON.stringify(dokumen ? { chatId, ...dokumen, caption: p.isi.slice(0, 1024) } : { chatId, text: p.isi })
    })
    await supabase.from('wa_outbox').update({ keadaan: 'terkirim', terkirim_at: new Date().toISOString() }).eq('id', p.id)
    terkirimSejakMulai++
    const jeda = jedaSesudahKirim(prioritas)
    if (terkirimSejakMulai % 20 === 0) {
      console.log('[wa-worker] terkirim', terkirimSejakMulai, '— istirahat', Math.round(jeda / 60_000), 'menit')
    }
    return jeda
  } catch (e) {
    if (e.status === 429 && e.code === 'SEND_PACING_LIMITED') {
      return (e.retryAfterSeconds ?? 60) * 1000
    }
    await supabase.from('wa_outbox').update({
      percobaan: p.percobaan + 1,
      galat: String(e.message || e).slice(0, 300),
      keadaan: p.percobaan + 1 >= MAKS_COBA ? 'gagal' : 'antre'
    }).eq('id', p.id)
    return acak(JEDA_BLAST)
  }
}

console.log('[wa-worker] mulai — sesi', SESI, 'gateway', OW,
  '| pacing blast 60-110 dtk, prioritas 30-60 dtk, istirahat 5-8 mnt tiap 20',
  pengaliPemulihan() > 1 ? '| masa pemulihan: jeda 1,2x' : '')
for (; ;) {
  let jeda = 15_000
  try { jeda = await putaran() } catch (e) { console.error('[wa-worker]', e?.message || e) }
  await tidur(jeda)
}
