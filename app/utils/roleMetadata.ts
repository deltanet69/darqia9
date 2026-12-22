// Role resmi akun login HANYA dari app_metadata (diisi server/admin lewat
// service role). user_metadata bisa diedit sendiri oleh pemilik akun lewat
// API Supabase (data profil), jadi TIDAK PERNAH boleh jadi dasar keputusan
// otorisasi atau label peran — akun login apa pun bisa menulis
// user_metadata.role = 'admin' di akunnya sendiri (audit 13 Des 2026).
export const roleResmiAkun = (user: any): string =>
  String(user?.app_metadata?.role || '').trim().toLowerCase()

const ROLE_ADMIN_METADATA = new Set(['superadmin', 'super_admin', 'admin'])

export const adalahAdminMetadata = (user: any): boolean =>
  ROLE_ADMIN_METADATA.has(roleResmiAkun(user))
