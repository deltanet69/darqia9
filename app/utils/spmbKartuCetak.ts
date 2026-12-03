import { hostUntuk } from '../composables/domainCore'
import { GAYA_KARTU, formatTanggalIndo } from './cbtKartuCetak'
import type { jadwalKartu } from './spmbFlowCore'
import { muatLogo, pdfKePng, simpanBerkas } from './spmbBuktiPdf'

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

// Unduh satu kartu sebagai PNG: kartu digambar sebagai PDF vektor 7 × 10 cm (susunan sama dengan kartu cetak),
// lalu halaman PDF itu dijadikan gambar. Hasilnya rapi di semua perangkat, tidak bergantung font HP. '' = berhasil.
export async function unduhKartuSpmbPng(k: KartuSpmb): Promise<string> {
  try {
    simpanBerkas(await pdfKePng(await buatKartuPdf(k), 840), `Kartu-Tes-${k.id}.png`) // 840 px ≈ 300 DPI
    return ''
  } catch {
    return 'Gambar kartu gagal dibuat. Coba lagi.'
  }
}

// Ukuran mengikuti CSS kartu (GAYA_KARTU + GAYA_TAMBAHAN): px -> mm (× 0,2646), ukuran huruf px -> pt (× 0,75).
async function buatKartuPdf(k: KartuSpmb): Promise<Blob> {
  const smk = k.jenjang === 'SMK'
  const C = smk
    ? { utama: '#0A2A5C', aksen: '#1B5FD9', pudar: '#C7D7F2', kotak: '#EEF3FC', garis: '#C9D9F6' }
    : { utama: '#0B5138', aksen: '#15803D', pudar: '#BFE6D2', kotak: '#E7F6ED', garis: '#A6E9C5' }
  const EMAS = '#E8A93D'
  const W = 70
  const H = 100
  const X = 2.9 // padding samping 11px
  const sekolah = smk ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam'
  const link = linkTesSpmb(k.jenjang, k.id).replace(/^https:\/\//, '')

  const [{ jsPDF }, { default: QRCode }, logo, foto] = await Promise.all([
    import('jspdf'), import('qrcode'),
    muatLogo(`/asset/${smk ? 'logo.png' : 'logosmp.webp'}`, 200),
    k.foto ? muatLogo(k.foto, 300) : Promise.resolve(null)
  ])
  const qr = await QRCode.toDataURL(linkTesSpmb(k.jenjang, k.id), { margin: 0, width: 240, errorCorrectionLevel: 'M' })
  const doc = new jsPDF({ unit: 'mm', format: [W, H], orientation: 'portrait' })
  const huruf = (pt: number, warna: string, tebal = true, jenis = 'helvetica') => doc.setFont(jenis, tebal ? 'bold' : 'normal').setFontSize(pt).setTextColor(warna)
  // Nilai panjang dikecilkan sampai muat satu baris (seperti kartu cetak).
  const pas = (t: string, x: number, y: number, maks: number, opsi?: Record<string, unknown>) => {
    let u = doc.getFontSize()
    while (doc.getTextWidth(t) > maks && u > 4) doc.setFontSize(u -= 0.25)
    doc.text(t, x, y, opsi)
  }

  // ---------- Kop ----------
  huruf(9, '#FFFFFF')
  const logoH = 8.7
  const logoW = logo ? logo.w * logoH / logo.h : 0
  const xTeks = X + logoW + 1.85
  doc.setFontSize(6)
  const lebarPill = doc.getTextWidth('SPMB') + 4.8
  huruf(9, '#FFFFFF')
  const baris1 = doc.splitTextToSize(sekolah.toUpperCase(), W - X - lebarPill - 1.85 - xTeks) as string[]
  const tinggiTeks = baris1.length * 3.65 + 2.3
  const kopH = 1.6 + Math.max(logoH, tinggiTeks) + 1.85
  doc.setFillColor(C.utama).roundedRect(0, 0, W, kopH, 2.6, 2.6, 'F').rect(0, kopH - 3, W, 3, 'F')
  if (logo) doc.addImage(logo.data, 'PNG', X, 1.6 + (kopH - 3.45 - logoH) / 2, logoW, logoH, undefined, 'FAST')
  const atasTeks = 1.6 + (kopH - 3.45 - tinggiTeks) / 2
  baris1.forEach((b, i) => doc.text(b, xTeks, atasTeks + 2.75 + i * 3.65))
  huruf(5.25, C.pudar, false).text(`Tahun Ajaran ${TAHUN_AJARAN_SPMB}`, xTeks, atasTeks + baris1.length * 3.65 + 1.75)
  doc.setFillColor(EMAS).roundedRect(W - X - lebarPill, 1.85, lebarPill, 3.9, 1.95, 1.95, 'F')
  huruf(6, '#0A2A5C').text('SPMB', W - X - lebarPill / 2, 4.55, { align: 'center', charSpace: 0.08 })

  // Sisa tinggi kartu dibagi rata ke empat jarak antarbagian agar tidak ada ruang kosong di bawah.
  const baris2: [string, string][] = [['NISN', k.nisn], ['JENJANG', k.jenjang]]
  if (smk || k.jurusan) baris2.push([smk ? 'JURUSAN' : 'MINAT', k.jurusan || ''])
  const infoH = 1.59 * 2 + 1.75 + 2.8 + 1.06 + 1.75 + 3.47 + 1.32 + baris2.length * 3.67
  const kotakH = 23.4
  const celah = Math.min(3.2, Math.max(1.32, (H - 5 - kopH - 8.66 - infoH - kotakH - 14.6) / 4))

  // ---------- Judul ----------
  let y = kopH + celah
  huruf(10.1, C.utama).text('KARTU TES MASUK', X, y + 3.4, { charSpace: 0.04 })
  huruf(5.6, '#475467', false).text(`Seleksi Penerimaan Murid Baru · Gelombang ${k.gelombang}`, X, y + 6.4)
  doc.setFillColor(EMAS).roundedRect(X, y + 8, 5.8, 0.66, 0.33, 0.33, 'F')
  doc.setFillColor('#D5E2F6')
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) doc.circle(W - X - 9 + 1.12 + c * 2.25, y + 2.1 + 1.12 + r * 2.25, 0.34, 'F')
  y += 8.66 + celah

  // ---------- Identitas ----------
  doc.setFillColor('#FBFCFE').setDrawColor('#E1E9F4').setLineWidth(0.26).roundedRect(X, y, W - 2 * X, infoH, 1.85, 1.85, 'FD')
  const fx = X + 1.59
  const fy = y + 1.59
  if (foto) {
    // object-fit: cover -> potong tengah agar rasio 3 × 4 tidak gepeng.
    const s = Math.max(13.5 / foto.w, 18 / foto.h)
    doc.saveGraphicsState()
    doc.roundedRect(fx, fy, 13.5, 18, 0.8, 0.8, null as any).clip().discardPath()
    doc.addImage(foto.data, 'PNG', fx + (13.5 - foto.w * s) / 2, fy + (18 - foto.h * s) / 2, foto.w * s, foto.h * s, undefined, 'FAST')
    doc.restoreGraphicsState()
  } else {
    doc.setFillColor('#EEF1F6').roundedRect(fx, fy, 13.5, 18, 0.8, 0.8, 'F')
  }
  const dx = fx + 13.5 + 2.12
  const dw = W - X - 1.59 - dx
  let t = fy
  huruf(4.1, '#98A2B3').text('NO. PENDAFTARAN', dx, t + 1.4, { charSpace: 0.12 }); t += 1.75
  huruf(6.4, C.utama); pas(k.id, dx, t + 2.1, dw); t += 2.8 + 1.06
  huruf(4.1, '#98A2B3').text('NAMA LENGKAP', dx, t + 1.4, { charSpace: 0.12 }); t += 1.75
  huruf(7.9, '#101828'); pas(k.nama, dx, t + 2.6, dw); t += 3.47 + 1.32
  for (const [l, v] of baris2) {
    doc.setDrawColor('#E5EAF1').setLineWidth(0.26).line(dx, t, dx + dw, t)
    huruf(4.5, '#98A2B3').text(l, dx, t + 2.45, { charSpace: 0.09 })
    huruf(5.6, '#101828'); pas(v || '–', dx + 16.4, t + 2.5, dw - 16.4)
    t += 3.67
  }
  y += infoH + celah

  // ---------- Jadwal, ruang, token ----------
  const kx = X + 2.12
  const kw = W - 2 * X - 4.24
  doc.setFillColor(C.kotak).setDrawColor(C.garis).setLineWidth(0.26).roundedRect(X, y, W - 2 * X, kotakH, 1.59, 1.59, 'FD')
  t = y + 1.32
  huruf(4.5, C.aksen).text('JADWAL TES', kx, t + 1.5, { charSpace: 0.18 }); t += 1.9 + 0.26
  huruf(8.6, C.utama); pas(`${k.jadwal.hari}, ${k.jadwal.tanggal}`, kx, t + 2.9, kw); t += 3.8 + 0.26
  huruf(7.1, '#101828'); pas(`Pukul ${k.jadwal.jam} (${k.jadwal.durasi} menit)`, kx, t + 2.3, kw); t += 3 + 0.26 + 0.53
  doc.setDrawColor(C.garis).line(kx, t, kx + kw, t); t += 1.06
  huruf(4.5, C.aksen).text('RUANG TES', kx, t + 2.1, { charSpace: 0.18 })
  huruf(6.75, C.utama); pas(k.ruang || 'Menyusul', kx + kw, t + 2.2, kw - 14, { align: 'right' }); t += 2.86 + 1.06 + 0.26 + 0.53
  doc.line(kx, t, kx + kw, t); t += 1.06
  huruf(4.5, C.aksen).text('TOKEN TES', kx, t + 2.6, { charSpace: 0.18 })
  // Rata kanan dihitung manual: align jsPDF tidak memperhitungkan charSpace, token jadi menabrak tepi kotak.
  const token = k.token || '–'
  huruf(9, C.utama, true, 'courier')
  doc.text(token, kx + kw - doc.getTextWidth(token) - token.length * 0.4, t + 2.9, { charSpace: 0.4 })
  y += kotakH + celah

  // ---------- QR ----------
  doc.setFillColor('#FFFFFF').setDrawColor(C.utama).setLineWidth(0.42).roundedRect(X, y, 14.6, 14.6, 1.06, 1.06, 'FD')
  doc.addImage(qr, 'PNG', X + 0.95, y + 0.95, 12.7, 12.7, undefined, 'FAST')
  const qx = X + 14.6 + 1.59
  huruf(5.6, C.utama).text('Pindai untuk Mulai Tes', qx, y + 2.2)
  huruf(4.9, '#475467', false)
  ;['Login + token 10 menit', 'sebelum jadwal; soal terbuka', 'saat tes dimulai'].forEach((b, i) => doc.text(b, qx, y + 4.6 + i * 2.24))
  huruf(4.1, '#98A2B3', false)
  ;(doc.splitTextToSize(link, W - X - qx) as string[]).forEach((b, i) => doc.text(b, qx, y + 11.6 + i * 1.8))

  // ---------- Kaki & bingkai ----------
  const dicetak = formatTanggalIndo(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()))
  huruf(4.5, '#98A2B3', false).text(`Bawa kartu ini saat tes · Dicetak ${dicetak}`, W / 2, H - 1.75, { align: 'center' })
  doc.setDrawColor('#D5DCE8').setLineWidth(0.26).roundedRect(0.13, 0.13, W - 0.26, H - 0.26, 2.6, 2.6, 'S')
  return doc.output('blob')
}
