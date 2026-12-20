import { gerbangAdminUsers } from '../../../utils/adminUsersGate'
import { catatLogServer } from '../../../utils/catatLogServer'
import { pastikanDataGuru } from '../../../utils/pastikanDataGuru'

const EMAIL_VALID = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const jenjangValid = (nilai: unknown): string[] =>
  Array.isArray(nilai) ? nilai.filter((j): j is string => j === 'SMK' || j === 'SMP') : []

export default defineEventHandler(async (event) => {
  const konteks = await gerbangAdminUsers(event, 'buat')
  const { supabase } = konteks
  const body = await readBody(event)

  const nama = String(body?.nama || '').trim()
  const email = String(body?.email || '').trim().toLowerCase()
  const password = String(body?.password || '')
  const peranId = body?.peranId ? String(body.peranId) : null
  let guruId = body?.guruId ? String(body.guruId) : null
  const jenjang = jenjangValid(body?.jenjang)

  if (!nama || !EMAIL_VALID.test(email) || password.length < 8) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Nama, email yang valid, dan kata sandi minimal 8 karakter wajib diisi.'
    })
  }

  // Impor dari data guru: periksa dulu SEBELUM akun dibuat. Guru yang sudah
  // punya akun tidak disentuh sama sekali (tidak dibuat ulang, kata sandi
  // tidak direset, tautan tidak dipindah).
  if (guruId) {
    const { data: guru } = await supabase
      .from('teachers')
      .select('id, user_id, email, active')
      .eq('id', guruId)
      .maybeSingle()
    if (!guru) {
      throw createError({ statusCode: 400, statusMessage: 'Data guru tidak ditemukan.' })
    }
    if (guru.user_id) {
      throw createError({ statusCode: 409, statusMessage: 'Guru ini sudah punya akun portal.' })
    }
    if (!guru.active) {
      throw createError({ statusCode: 400, statusMessage: 'Guru ini tidak aktif.' })
    }
    if (guru.email && String(guru.email).trim().toLowerCase() !== email) {
      throw createError({ statusCode: 400, statusMessage: 'Email tidak sama dengan email di data guru.' })
    }
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // Kata sandi dibuatkan admin — pengguna WAJIB menggantinya saat masuk pertama.
    user_metadata: { name: nama, must_change_password: true }
  })
  if (error || !data?.user) {
    throw createError({
      statusCode: 400,
      statusMessage: `Akun gagal dibuat: ${error?.message || 'email mungkin sudah terdaftar.'}`
    })
  }

  const uidBaru = data.user.id

  // Peran guru dari form manual: buatkan data guru + tautkan, agar terdeteksi di jadwal/RBAC/wali kelas.
  if (!guruId) {
    try {
      guruId = await pastikanDataGuru(supabase, { uid: uidBaru, nama, email, peranId, jenjang })
      if (guruId) await supabase.from('profiles').upsert({ id: uidBaru, email, name: nama, role: 'guru', scope: jenjang.length === 1 ? jenjang[0]!.toLowerCase() : 'yayasan' }, { onConflict: 'id' })
    } catch (e) {
      await supabase.auth.admin.deleteUser(uidBaru) // jangan sisakan akun setengah jadi
      throw e
    }
  }

  // Akun hasil impor guru: penugasan memakai id guru (bentuk kanonis penugasan
  // guru di RBAC) dan record guru ditautkan ke uid auth barunya.
  let subjek = uidBaru
  if (guruId) {
    // Profil wajib ada (is_staff/RBAC membaca profiles); jalur impor guru
    // sebelumnya melewatkannya. Akun ini baru, jadi peran dasarnya guru.
    const { error: errProfil } = await supabase.from('profiles').upsert(
      { id: uidBaru, email, name: nama, role: 'guru', scope: jenjang.length === 1 ? jenjang[0]!.toLowerCase() : 'yayasan' },
      { onConflict: 'id' }
    )
    // Tautkan hanya bila masih kosong — jangan pernah memindah tautan guru lain.
    const { data: tertaut, error: errTaut } = errProfil
      ? { data: null, error: null }
      : await supabase.from('teachers').update({ user_id: uidBaru }).eq('id', guruId).is('user_id', null).select('id').maybeSingle()
    if (errProfil || errTaut || !tertaut) {
      await supabase.auth.admin.deleteUser(uidBaru) // jangan sisakan akun setengah jadi
      throw createError({
        statusCode: 422,
        statusMessage: errProfil
          ? `Profil gagal disimpan: ${errProfil.message}`
          : 'Guru gagal ditautkan ke akun (mungkin baru saja dibuatkan akun).'
      })
    }
    subjek = guruId
  }

  // Penugasan yang sudah dibuat lewat halaman Hak Akses selalu dipertahankan:
  // impor hanya membuatkan akun + tautan guru, tidak memindahkan peran orang.
  let sudahDitugaskan = false
  if (guruId) {
    const { data: eksis } = await supabase
      .from('rbac_assignments')
      .select('subjek_id')
      .eq('subjek_id', guruId)
      .maybeSingle()
    sudahDitugaskan = !!eksis
  }

  if (peranId && !sudahDitugaskan) {
    const { error: errPeran } = await supabase.from('rbac_assignments').upsert(
      { subjek_id: subjek, nama, peran_id: peranId, jenjang: jenjang.length ? jenjang : ['SMK', 'SMP'] },
      { onConflict: 'subjek_id' }
    )
    if (errPeran) {
      // Batalkan akun setengah jadi; penugasan guru lain tidak disentuh.
      if (guruId) await supabase.from('teachers').update({ user_id: null }).eq('id', guruId).eq('user_id', uidBaru)
      await supabase.from('profiles').delete().eq('id', uidBaru)
      await supabase.auth.admin.deleteUser(uidBaru)
      throw createError({ statusCode: 422, statusMessage: `Peran gagal disimpan: ${errPeran.message}` })
    }
  }

  await catatLogServer(supabase, { id: konteks.uid, nama: konteks.caller.user_metadata?.name || konteks.email }, 'Manajemen User', 'buat akun', `${guruId ? 'Akun guru dibuat' : 'Akun dibuat'}: ${nama} (${email})`)
  return { id: uidBaru, email }
})
