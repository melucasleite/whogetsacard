-- The envelope size is a setting now. Inches, as the envelope is addressed:
-- the width is the long side. The default is the A7 the app started with.

alter table public.settings
  add column envelope_width numeric(6, 3) not null default 7.25
    check (envelope_width between 3 and 15),
  add column envelope_height numeric(6, 3) not null default 5.25
    check (envelope_height between 3 and 15);
