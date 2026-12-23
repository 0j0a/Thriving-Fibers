# Thri-Fi

An app for a sustainable wardrobe you are actually happy with. It is not to limit yourself but to be free of limitations.

Thri-Fi is a mobile-first PWA for cataloguing the clothes you own, noting what you wear, and caring for pieces before passing them on. It is plain HTML, CSS and JavaScript modules with Supabase for accounts, data and photos. There is no build step.

- Product spec: [wardrobe-app-spec.md](wardrobe-app-spec.md)
- Backlog: [wardrobe-backlog-epics-0-2.md](wardrobe-backlog-epics-0-2.md)

## Set up Supabase (once)

1. In the Supabase dashboard, open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates the tables, row-level security, the private `garment-photos` bucket and the `delete_my_account()` function. Running it again is safe.
2. Under **Authentication → URL Configuration**, set the site URL to your deployed address and add both the deployed and local addresses (for example `http://localhost:8080/`) to the redirect URLs.
3. Put your project URL and publishable (anon) key in [`js/config.js`](js/config.js). Never put a `service_role` key there.

## Run locally

The app must be served over HTTP (modules, auth and the service worker do not work from `file://`):

```bash
npm start
```

Then open http://localhost:8080.

## Tests

The pure logic (sync diffing, filters, escaping, dates) has unit tests that run on Node 18 or newer:

```bash
npm test
```

### Check that accounts are kept apart

Before inviting testers, check against the live Supabase project that one account cannot read, change or delete another account's garments, settings, feedback or photos. Sign up two throwaway test accounts in the app first, then run:

```bash
TEST_A_EMAIL=... TEST_A_PASSWORD=... TEST_B_EMAIL=... TEST_B_PASSWORD=... npm run check:isolation
```

It adds one test garment and photo to account A, tries to reach them as account B, and removes them again. Every line should say PASS.

## Deploy

Deploy the repository root as a static site (Netlify: no build command, publish directory `.`). After changing any file in the app shell, bump `CACHE_NAME` in `service-worker.js` so installed apps pick up the new version.

## How data is stored

- Supabase is the source of truth. Each account can only read and change its own rows (row-level security).
- A copy is cached in the browser per account so the app opens instantly and keeps working offline; changes sync when the connection returns. The status shows under Settings.
- Photos are resized in the browser (max 1200px) and stored in the private `garment-photos` bucket under `<user id>/`.
- Wardrobe data saved in the browser by earlier versions is uploaded automatically the first time you sign in.
- "Delete account and data" removes all photos, rows and the account itself.

## Tester feedback

- New accounts see a short welcome screen on first sign-in; it can be reopened under **Settings → About this test**.
- **Feedback** (top bar, or Settings → Give feedback) saves to the `feedback` table, together with the screen the tester was on, their browser and screen size. Testers can only send feedback, not read it.
- Read it in the Supabase dashboard under **Table Editor → feedback**, or with the tester's email in the **SQL Editor**:

```sql
select f.created_at, u.email, f.kind, f.view, f.message, f.user_agent
from public.feedback f
join auth.users u on u.id = f.user_id
order by f.created_at desc;
```

## Code layout

| Path | What it does |
|---|---|
| `index.html` | All screens; loads the pinned Supabase library and `js/main.js` |
| `js/main.js` | Entry point: service worker, auth, view wiring |
| `js/auth.js` | Sign-in, sign-up, password recovery, sign-out |
| `js/store.js` | Load, cache and sync wardrobe data with Supabase |
| `js/photos.js` | Resize, upload and display photos |
| `js/sync-core.js` | Pure row mapping and change detection for sync |
| `js/domain.js` | Pure wardrobe logic (segments, filters, check-ins) |
| `js/html.js` | `esc()` and `safeColor()` for safe HTML |
| `js/views/` | One module per screen (`tester.js`: welcome screen and feedback form) |
| `supabase/schema.sql` | Database, storage and security setup |
| `tests/` | Unit tests (`npm test`) |
| `scripts/check-isolation.mjs` | Two-account security check against Supabase (`npm run check:isolation`) |
| `icons/` | PNG app icons for Android install and the iPhone home screen |
