-- Registrasi Kartu RFID/NFC dari Admin Portal: staff perlu bisa menulis
-- rfid_cards (0100 baru memberi policy baca). Idempotent.
-- Jalankan setelah 0100.

alter table public.rfid_cards enable row level security;

drop policy if exists "rfid_cards staff kelola" on public.rfid_cards;
create policy "rfid_cards staff kelola"
  on public.rfid_cards
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());
