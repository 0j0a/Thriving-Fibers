# Sustainable Wardrobe App: Project Spec

Paste this at the start of every AI coding session.

## Purpose
A web app (PWA, later wrapped with Capacitor for Google Play) that helps people own fewer, better-fitting clothes and keep them longer. The core loop is:

**Catalog → Gap analysis → Care and repair → Sustainable replacement**

## Stack
- Plain HTML, CSS and JavaScript ES modules. No framework and no build step; `index.html` loads `js/main.js`.
- Supabase: Postgres, Auth and Storage (photos). The schema lives in `supabase/schema.sql`.
- PWA: manifest + service worker (`service-worker.js`), offline-friendly catalog.
- Compress photos client-side before upload (max 1200px, JPEG 0.8).
- Hosted as static files on Netlify. A move to a framework (for example for a Capacitor build) is possible later but is not planned now.

### Code layout
- `js/main.js` starts auth and wires up the views.
- `js/auth.js` sign-in, sign-up, password recovery, sign-out.
- `js/store.js` loads and saves wardrobe data: Supabase is the source of truth, with a per-user cache in localStorage so the app opens instantly and works offline. Only changed records are pushed.
- `js/sync-core.js`, `js/domain.js`, `js/html.js`, `js/dates.js` are pure logic with unit tests in `tests/`.
- `js/views/*.js` one module per screen; each exports `render…()` and `bind…()`.
- User text is always escaped with `esc()` before it goes into HTML; colours go through `safeColor()`.

### Authentication and data
Supabase Auth handles sign-up, sign-in, sign-out and password recovery. The Supabase URL and publishable (anon) key are in `js/config.js`; never put a `service_role` key in browser code. Allow the local and deployed app URLs in Supabase Auth's site URL and redirect URL settings. Closet data is stored in Supabase per account and protected by row-level security; photos are in the private `garment-photos` bucket under `<user id>/`. Data saved in the browser before sync existed is uploaded automatically on the first sign-in.

## Build order
1. Catalog + wear tracking (this spec's Phase 1)
2. Care and repair guides linked to fabric
3. Fit profile + brand size charts
4. Needs questionnaire + gap analysis
5. Sustainable replacement suggestions

## Data model

Record ids are text created in the browser (for example `item-<uuid>`), so pieces can be added offline. Every table's primary key is `(user_id, id)`. Column names match the field names in the code.

### items (built)
| column | type | notes |
|---|---|---|
| user_id | uuid FK auth.users | row-level security: owner only |
| id | text | |
| name | text | |
| category | text | tops, bottoms, dresses, outerwear, shoes, accessories, other |
| fabric | text | cotton, wool, denim, linen, synthetic, leather, silk, other (blends: see item_fabrics, later) |
| colors | text[] | hex values; the first is the main colour |
| seasons | text[] | spring, summer, autumn, winter |
| activities | text[] | everyday, work, sport, outdoor, formal, other |
| brand | text | free text for now (brands table later) |
| size_label | text | as printed on the tag |
| year_acquired | int | when it came to you |
| source | text | new, secondhand, gifted, swapped, inherited |
| condition | text | good, needs_care |
| fit_feedback | text | fits_well, runs_small, runs_large |
| fit_status | text | fits, no_longer_fits |
| usage_level | text | often, sometimes, rarely, not_anymore (from check-ins) |
| last_asked_at | date | last quiet check-in |
| snoozed_until | timestamptz | "not now" on a check-in |
| note | text | optional memory or story |
| import_state | text | photographed, described |
| status | text | active, left_closet (older data may have donated, sold, discarded) |
| left_reason | text | doesnt_fit, worn_out, not_me, dont_wear, replaced, other |
| left_destination | text | donate, sell, give, swap, recycle, repurpose, throw_away, undecided |
| left_note | text | |
| left_on | date | |
| photo_path | text | Supabase Storage path of the garment photo |
| label_photo_path | text | Supabase Storage path of the label photo |
| worn_on | date[] | every day it was worn (replaces wear_logs for now) |
| last_worn_on | date | latest of worn_on |
| created_at, updated_at | timestamptz | |

### fits (built)
Saved outfits: `id`, `name`, `item_ids text[]`, `created_at`.

### check_ins (built)
`id`, `item_id`, `reason` (not_me, not_sure), `created_at`. Feeds the "Waiting" group in Deserves love.

### user_settings (built)
One row per user: `show_overview`, `frequency` (weekly, monthly, never), `import_intro_dismissed`, `love_dismissed jsonb` (`{ itemIds, checkInIds }`).

### profiles (planned)
| column | type | notes |
|---|---|---|
| id | uuid PK | = auth user id |
| climate | text | hot, temperate, cold, mixed |
| laundry_per_week | int | drives how many pieces are needed |
| dress_code | text | casual, smart_casual, formal |
| activities | text[] | hiking, gym, commuting, etc. |
| created_at | timestamptz | |

The tables below are planned for later phases and not built yet.

### item_fabrics (an item can be a blend)
| column | type | notes |
|---|---|---|
| item_id | uuid FK | |
| fabric_id | uuid FK | |
| percent | int | optional |

### fabrics
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| name | text | cotton, wool, denim, linen, synthetic, leather, silk |
| care_guide_id | uuid FK | links to care_guides |

### wear_logs
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| item_id | uuid FK | |
| worn_on | date | |
| feeling | text, nullable | great, fine, off |

Until wear_logs exists, wear count = length of `items.worn_on`, last worn = `items.last_worn_on`.

### care_guides and repair_guides
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| title | text | |
| fabric_id | uuid FK, nullable | |
| problem | text, nullable | e.g. missing_button, hole, stain, shrunk |
| body_md | text | markdown content |
| difficulty | text | easy, medium, tailor_recommended |

### brands
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| name | text | |
| sustainability_notes | text | why it is vetted |
| url | text | |
| repair_program | bool | |
| secondhand_program | bool | |

### brand_size_charts (Phase 3)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| brand_id | uuid FK | |
| garment_type | text | |
| size_label | text | |
| chest_cm, waist_cm, hip_cm, inseam_cm | numeric | store metric, convert for display |

### body_measurements (Phase 3, sensitive)
Per-user chest, waist, hips, inseam, shoulder, foot length in cm. Owner-only access, deletable in one tap.

## Key calculations
- **Time owned:** current year minus year_acquired ("With you 4 years")
- **Check-in due:** not worn or checked in for 60+ days, then ask "Still love it?" (keep, needs a fix, pass it on)
- **Surplus or gap (Phase 4):** target range per category from the questionnaire, minus owned active items per category
- **Replacement order (Phase 5):** repair, then borrow or swap, then secondhand, then new from a vetted brand

## Rules for the AI
- Keep one screen per module in `js/views/` and name things after the data model above.
- Never store secrets in client code. Use row-level security on every table.
- Do not store or display prices or money anywhere. Frame everything around care, use and reflection.
- Show empty states with a clear next action.
- Mobile-first layout, keyboard accessible, supports light and dark mode.
- Recommendations about size and need are estimates. Say so in the interface.
- Ask before changing the schema.

## Phase 1 acceptance checklist
- [ ] Sign up and log in
- [ ] Add, edit, remove an item with photo
- [ ] "Worn today" creates a wear log and offers a one-tap feeling
- [ ] Item list filters by category
- [ ] Stats: total pieces, pieces kept 3+ years, pieces not bought new, check-ins waiting
- [ ] Fabric shows a linked care tip
- [ ] Works as an installable PWA
