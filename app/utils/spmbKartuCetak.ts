import { hostUntuk } from '../composables/domainCore'
import { GAYA_KARTU, formatTanggalIndo } from './cbtKartuCetak'
import type { jadwalKartu } from './spmbFlowCore'
import { simpanBerkas } from './spmbBuktiPdf'

// Kartu Tes Masuk SPMB — portrait 7 × 10 cm, desain & CSS sama dengan kartu ujian CBT (GAYA_KARTU),
// biru untuk SMK dan hijau untuk SMP, memakai logo masing-masing sekolah.
export interface KartuSpmb {
  id: string
  nama: string
  nisn: string
  jenjang: 'SMP' | 'SMK'
  jurusan?: string
  gelombang: number
  jadwal: NonNullable<ReturnType<typeof jadwalKartu>>
  ruang: string
  // Token akses tes (spmb_registrations.token_tes), dimasukkan siswa di halaman tes.
  token: string
  // URL foto siswa; kosong -> kotak abu polos.
  foto?: string
}

export const TAHUN_AJARAN_SPMB = '2027/2028'

export const linkTesSpmb = (jenjang: 'SMP' | 'SMK', id: string) =>
  `https://${hostUntuk('spmb', jenjang === 'SMK' ? 'smk' : 'smp')}/tes/${encodeURIComponent(id)}`

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

const GAYA_TAMBAHAN = `
  .jd { flex-direction: column; align-items: stretch; gap: 1px; }
  .jd .hari { font-size: 11.5px; font-weight: 800; color: var(--utama); line-height: 1.25; }
  .jd .jam { font-size: 9.5px; font-weight: 700; color: #101828; }
  .jd .ruang { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin-top: 2px; padding-top: 4px; border-top: 1px solid #C9D9F6; }
  .kartu.smp .jd .ruang { border-top-color: #A6E9C5; }
  .jd .ruang b { font-size: 9px; font-weight: 800; color: var(--utama); text-align: right; }
  .jd .token { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin-top: 2px; padding-top: 4px; border-top: 1px solid #C9D9F6; }
  .kartu.smp .jd .token { border-top-color: #A6E9C5; }
  .jd .token b { font-family: monospace; font-size: 12px; letter-spacing: 1.5px; color: var(--utama); }
  .qr-box img.besar { width: 48px; height: 48px; }
  /* Jarak dirapatkan agar QR muat utuh di dalam kartu 7 × 10 cm. */
  .judul-blok { padding-top: 5px; } .info { margin-top: 5px; padding: 6px; } .foto { width: 51px; height: 68px; }
  .tokenbox { margin-top: 5px; padding: 5px 8px; } .bawah { margin-top: 5px; } .qr-txt span { display: block; line-height: 1.3; }
  .bawah.spmb { align-items: center; }
`

// Markup satu kartu (dipakai cetak A4 dan unduh PNG).
async function htmlKartu(p: KartuSpmb): Promise<string> {
  const { default: QRCode } = await import('qrcode')
  const qr = await QRCode.toDataURL(linkTesSpmb(p.jenjang, p.id), { margin: 0, width: 240, errorCorrectionLevel: 'M' })
  const baris = (label: string, nilai: string) => `<div class="row"><span>${label}</span><b>${esc(nilai || '–')}</b></div>`
  const smk = p.jenjang === 'SMK'
  const logo = `${window.location.origin}/asset/${smk ? 'logo.png' : 'logosmp.webp'}`
  const sekolah = smk ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam'
  const link = linkTesSpmb(p.jenjang, p.id).replace(/^https:\/\//, '')
  return `
  <section class="kartu${smk ? '' : ' smp'}">
    <header>
      <img class="logo" src="${logo}" alt="">
      <div class="head-text"><h1>${esc(sekolah.toUpperCase())}</h1><p>Tahun Ajaran ${TAHUN_AJARAN_SPMB}</p></div>
      <span class="pill">SPMB</span>
    </header>
    <div class="judul-blok">
      <h2>KARTU TES MASUK</h2>
      <p>Seleksi Penerimaan Murid Baru · Gelombang ${p.gelombang}</p>
      <div class="goldbar"></div>
      <div class="dotgrid"></div>
    </div>
    <div class="info">
      ${p.foto ? `<img class="foto" src="${esc(p.foto)}" alt="">` : '<div class="foto"></div>'}
      <div class="detail">
        <div class="lbl">NO. PENDAFTARAN</div>
        <div class="nopes" style="font-size:8.5px">${esc(p.id)}</div>
        <div class="lbl" style="margin-top:4px">NAMA LENGKAP</div>
        <div class="nama">${esc(p.nama)}</div>
        <div class="rows">
          ${baris('NISN', p.nisn)}
          ${baris('JENJANG', p.jenjang)}
          ${smk || p.jurusan ? baris(smk ? 'JURUSAN' : 'MINAT', p.jurusan || '') : ''}
        </div>
      </div>
    </div>
    <div class="tokenbox jd">
      <div class="t-lbl">JADWAL TES</div>
      <div class="hari">${esc(p.jadwal.hari)}, ${esc(p.jadwal.tanggal)}</div>
      <div class="jam">Pukul ${esc(p.jadwal.jam)} (${p.jadwal.durasi} menit)</div>
      <div class="ruang"><span class="t-lbl">RUANG TES</span><b>${esc(p.ruang || 'Menyusul')}</b></div>
      <div class="token"><span class="t-lbl">TOKEN TES</span><b>${esc(p.token || '–')}</b></div>
    </div>
    <div class="bawah spmb">
      <div class="qrwrap">
        <div class="qr-box"><img class="besar" src="${qr}" alt=""></div>
        <div class="qr-txt"><b>Pindai untuk Mulai Tes</b><span>Login + token 10 menit<br>sebelum jadwal; soal terbuka<br>saat tes dimulai</span><span style="display:block;font-size:5.5px;color:#98A2B3;margin-top:2px;word-break:break-all">${esc(link)}</span></div>
      </div>
    </div>
    <div class="kaki">Bawa kartu ini saat tes · Dicetak ${esc(formatTanggalIndo(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())))}</div>
  </section>`
}

// Buka jendela cetak (A4, 4 kartu per halaman). Jendela dibuka SEBELUM pembuatan QR (async)
// agar tidak diblokir pop-up. Mengembalikan pesan galat, atau '' bila berhasil.
export async function cetakKartuSpmb(daftar: KartuSpmb[]): Promise<string> {
  if (!daftar.length) return 'Belum ada kartu yang dapat dicetak.'
  const win = window.open('', '_blank')
  if (!win) return 'Jendela cetak terblokir. Izinkan pop-up untuk mencetak kartu.'
  win.document.write('<p style="font-family:sans-serif;padding:16px">Menyiapkan kartu…</p>')
  const kartu = await Promise.all(daftar.map(htmlKartu))
  const halaman: string[] = []
  for (let i = 0; i < kartu.length; i += 4) halaman.push(`<div class="halaman">${kartu.slice(i, i + 4).join('')}</div>`)
  win.document.open()
  win.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Kartu Tes Masuk SPMB</title>
    <style>${GAYA_KARTU}${GAYA_TAMBAHAN}</style></head><body>${halaman.join('')}
    <script>window.onload = () => { const img = [...document.images].filter(i => !i.complete); Promise.all(img.map(i => new Promise(r => { i.onload = i.onerror = r }))).then(() => window.print()) }<\/script></body></html>`)
  win.document.close()
  return ''
}

// Khusus gambar: html2canvas menggambar teks sedikit lebih rendah dan memotong teks ber-overflow:hidden
// (nama, NISN), jadi teks dibiarkan tampil penuh dan diberi ruang dari garis di bawahnya.
// Font tanpa Inter: Inter hanya dimuat di halaman utama, bukan di iframe kartu. Di perangkat tanpa
// Segoe UI (HP), kartu disusun dengan Arial tapi digambar dengan Inter -> spasi hilang & teks bertumpuk.
const GAYA_PNG = `body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; }
  .nama, .row b { overflow: visible; text-overflow: clip; } .row b { min-width: 0; }
  .rows { margin-top: 5px; } .jd .ruang { padding-bottom: 4px; } .pill { padding: 1.5px 9px 3.5px; }`

// Unduh satu kartu langsung sebagai gambar PNG (lebih mudah dipakai orang tua daripada PDF/cetak).
// Kartu dirender di iframe tersembunyi agar gaya kartu tidak bocor ke halaman. '' = berhasil.
export async function unduhKartuSpmbPng(k: KartuSpmb): Promise<string> {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:400px;height:600px;border:0'
  document.body.appendChild(iframe)
  try {
    const d = iframe.contentDocument!
    d.open()
    d.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>${GAYA_KARTU}${GAYA_TAMBAHAN}${GAYA_PNG}</style></head><body>${await htmlKartu(k)}</body></html>`)
    d.close()
    await Promise.all([...d.images].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r })))
    // Nilai terlalu panjang (nama, jurusan): huruf dikecilkan sampai muat satu baris di dalam kartu.
    for (const el of d.querySelectorAll<HTMLElement>('.nama, .row b')) {
      let ukuran = parseFloat(d.defaultView!.getComputedStyle(el).fontSize)
      while (el.scrollWidth > el.clientWidth && ukuran > 5) el.style.fontSize = `${(ukuran -= 0.25)}px`
    }
    const { default: html2canvas } = await import('html2canvas')
    const kanvas = await html2canvas(d.querySelector('.kartu') as HTMLElement, { scale: 3, backgroundColor: '#FFFFFF', useCORS: true }) // ±290 DPI di ukuran kartu
    const blob = await new Promise<Blob | null>(r => kanvas.toBlob(r, 'image/png'))
    if (!blob) return 'Gambar kartu gagal dibuat. Coba lagi.'
    simpanBerkas(blob, `Kartu-Tes-${k.id}.png`)
    return ''
  } catch {
    return 'Gambar kartu gagal dibuat. Coba lagi.'
  } finally {
    iframe.remove()
  }
}
