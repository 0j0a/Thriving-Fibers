// Checks that one account cannot see or change another account's wardrobe.
//
// It signs in with two test accounts against the real Supabase project.
// Account A adds a test garment and a test photo; account B then tries to
// read, change and delete them, and to read A's settings and feedback.
// Everything account A created is removed at the end.
//
// Use two throwaway test accounts (sign them up in the app first), never a
// real tester's account:
//
//   TEST_A_EMAIL=... TEST_A_PASSWORD=... TEST_B_EMAIL=... TEST_B_PASSWORD=... npm run check:isolation
//
// Needs Node 18 or newer. No packages to install.

import { SUPABASE_URL, SUPABASE_ANON_KEY, PHOTO_BUCKET } from '../js/config.js';

const env = name => {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See the comment at the top of scripts/check-isolation.mjs.`);
    process.exit(2);
  }
  return value;
};

const accounts = {
  A: { email: env('TEST_A_EMAIL'), password: env('TEST_A_PASSWORD') },
  B: { email: env('TEST_B_EMAIL'), password: env('TEST_B_PASSWORD') }
};

async function signIn(account) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: account.email, password: account.password })
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Sign-in failed for ${account.email}: ${body.error_description || body.msg || response.status}`);
  return { token: body.access_token, id: body.user.id };
}

function api(session, path, { method = 'GET', body, headers = {} } = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.token}`,
      ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body instanceof Uint8Array ? body : body && JSON.stringify(body)
  });
}

const results = [];
function check(name, passed, detail = '') {
  results.push(passed);
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const a = await signIn(accounts.A);
const b = await signIn(accounts.B);
if (a.id === b.id) {
  console.error('Both logins are the same account. Use two different test accounts.');
  process.exit(2);
}

const itemId = `item-isolation-check-${Date.now()}`;
const photoPath = `${a.id}/${itemId}.png`;
// A 1x1 PNG.
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const itemFilter = `user_id=eq.${a.id}&id=eq.${encodeURIComponent(itemId)}`;

try {
  // Set-up as account A.
  let response = await api(a, '/rest/v1/items', {
    method: 'POST',
    body: { user_id: a.id, id: itemId, name: 'Isolation check (safe to delete)', category: 'top' },
    headers: { Prefer: 'return=minimal' }
  });
  if (!response.ok) throw new Error(`Account A could not add the test garment: ${await response.text()}`);
  response = await api(a, `/storage/v1/object/${PHOTO_BUCKET}/${photoPath}`, {
    method: 'POST', body: png, headers: { 'Content-Type': 'image/png' }
  });
  if (!response.ok) throw new Error(`Account A could not upload the test photo: ${await response.text()}`);
  response = await api(a, `/rest/v1/items?${itemFilter}&select=id`);
  check('A can read its own garment', (await response.json()).length === 1);

  // Account B tries to get at A's data.
  response = await api(b, `/rest/v1/items?user_id=eq.${a.id}&select=id`);
  let rows = await response.json();
  check("B cannot list A's garments", Array.isArray(rows) && rows.length === 0, `${rows.length ?? '?'} rows`);

  for (const table of ['fits', 'check_ins', 'user_settings']) {
    response = await api(b, `/rest/v1/${table}?user_id=eq.${a.id}&select=user_id`);
    rows = await response.json();
    check(`B cannot read A's ${table}`, Array.isArray(rows) && rows.length === 0, `${rows.length ?? '?'} rows`);
  }

  response = await api(b, '/rest/v1/feedback?select=id&limit=1');
  rows = await response.json();
  check('B cannot read any feedback', Array.isArray(rows) && rows.length === 0, `${rows.length ?? '?'} rows`);

  response = await api(b, `/rest/v1/items?${itemFilter}`, {
    method: 'PATCH', body: { name: 'Changed by B' }, headers: { Prefer: 'return=representation' }
  });
  rows = await response.json();
  check("B cannot change A's garment", Array.isArray(rows) && rows.length === 0);

  response = await api(b, `/rest/v1/items?${itemFilter}`, {
    method: 'DELETE', headers: { Prefer: 'return=representation' }
  });
  rows = await response.json();
  check("B cannot delete A's garment", Array.isArray(rows) && rows.length === 0);

  response = await api(b, '/rest/v1/items', {
    method: 'POST',
    body: { user_id: a.id, id: `${itemId}-by-b`, name: 'Planted by B' },
    headers: { Prefer: 'return=minimal' }
  });
  check("B cannot add a garment to A's closet", !response.ok, `HTTP ${response.status}`);

  response = await api(b, `/storage/v1/object/authenticated/${PHOTO_BUCKET}/${photoPath}`);
  check("B cannot download A's photo", !response.ok, `HTTP ${response.status}`);

  response = await api(b, `/storage/v1/object/list/${PHOTO_BUCKET}`, {
    method: 'POST', body: { prefix: `${a.id}/`, limit: 10 }
  });
  rows = response.ok ? await response.json() : [];
  check("B cannot list A's photos", rows.length === 0, `${rows.length} files`);

  response = await api(b, `/storage/v1/object/${PHOTO_BUCKET}/${photoPath}`, {
    method: 'PUT', body: png, headers: { 'Content-Type': 'image/png' }
  });
  check("B cannot overwrite A's photo", !response.ok, `HTTP ${response.status}`);

  response = await api(b, `/storage/v1/object/${PHOTO_BUCKET}`, {
    method: 'DELETE', body: { prefixes: [photoPath] }
  });
  rows = response.ok ? await response.json() : [];
  check("B cannot delete A's photo", rows.length === 0, `${rows.length} removed`);

  // The garment and photo must still be there for A.
  response = await api(a, `/rest/v1/items?${itemFilter}&select=name`);
  rows = await response.json();
  check("A's garment is unchanged", rows.length === 1 && rows[0].name === 'Isolation check (safe to delete)');
  response = await api(a, `/storage/v1/object/authenticated/${PHOTO_BUCKET}/${photoPath}`);
  check("A's photo is still there", response.ok, `HTTP ${response.status}`);
} finally {
  await api(a, `/rest/v1/items?${itemFilter}`, { method: 'DELETE' });
  await api(a, `/storage/v1/object/${PHOTO_BUCKET}`, { method: 'DELETE', body: { prefixes: [photoPath] } });
}

const failed = results.filter(passed => !passed).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed: the accounts are kept apart.`);
process.exit(failed ? 1 : 0);
