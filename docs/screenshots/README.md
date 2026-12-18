# Screenshots

RadFlow screenshots of the current build (seeded sample data only, light
mode, 1440×900 unless noted), embedded in the top-level README from
`public/screenshots/`:

- `01-home.jpg` — visitor home / hero
- `02-catalog.jpg` — exam catalog with prices and preparation
- `03-login.jpg` — sign in (email)
- `04-patient.jpg` — patient dashboard
- `05-doctor.jpg` — doctor dashboard, critical-first queue
- `06-technician.jpg` — technician dashboard
- `07-admin.jpg` — admin statistics dashboard
- `08-chat.jpg` — assistant chat conversation
- `09-mobile.jpg` — mobile home (390×844)
- `10-team.jpg` — project team page

The JPGs live in `public/screenshots/` (also served by the live site under
`/screenshots/`). In Git they are stored as base64 text (`*.jpg.b64`, like
the other production images) and decoded back to `.jpg` by the `prebuild`
step (`scripts/decode-images.mjs`), so Git deploys and the README embeds
both work.
