// POST { confirm: "DELETE" } with header  Authorization: Bearer <the signed-in user's access token>
// Deletes the signed-in user's own data and their login. Uses the service role key on the server only.
const { sb, UUID } = require('./_lib');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const svcHeaders = () => { const h = { apikey: SB_KEY }; if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY; return h; };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Please sign in first.' });
    if (!req.body || req.body.confirm !== 'DELETE') return res.status(400).json({ error: 'Type DELETE to confirm.' });

    // Who is calling? Ask Supabase to check their token.
    const ur = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token } });
    if (!ur.ok) return res.status(401).json({ error: 'Your sign-in has expired. Please sign in again.' });
    const u = await ur.json();
    const uid = u && u.id, email = String((u && u.email) || '');
    if (!uid || !UUID.test(uid)) return res.status(401).json({ error: 'Please sign in again.' });

    // The broker account cannot be removed from here
    if (email) {
      const adm = await sb('admins?email=ilike.' + encodeURIComponent(email) + '&select=email');
      if (adm && adm.length) return res.status(403).json({ error: 'The broker account cannot be deleted here.' });
    }

    // Photos from submissions that were never published (published listings keep theirs)
    try {
      const subs = await sb('landlord_submissions?user_id=eq.' + uid + '&select=images,image_url,published_listing_id');
      const paths = [];
      (subs || []).filter(s => !s.published_listing_id).forEach(s => {
        const urls = (Array.isArray(s.images) && s.images.length ? s.images : [s.image_url]).filter(Boolean);
        urls.forEach(x => { const m = String(x).split('/property-images/')[1]; if (m) paths.push(decodeURIComponent(m.split('?')[0])); });
      });
      if (paths.length) await fetch(SB_URL + '/storage/v1/object/property-images', { method: 'DELETE', headers: { ...svcHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) });
    } catch (e) { /* photos are best effort */ }

    // Their personal rows
    await sb('landlord_submissions?user_id=eq.' + uid, { method: 'DELETE' });
    await sb('renter_requests?user_id=eq.' + uid, { method: 'DELETE' });
    await sb('viewing_requests?user_id=eq.' + uid, { method: 'DELETE' });
    if (email) await sb('cashflow_viewers?email=ilike.' + encodeURIComponent(email), { method: 'DELETE' });

    // Finally the login itself
    const dr = await fetch(SB_URL + '/auth/v1/admin/users/' + uid, { method: 'DELETE', headers: svcHeaders() });
    if (!dr.ok) return res.status(500).json({ error: 'Your data was removed but the login could not be deleted. Please email locally.zw@gmail.com.' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'Something went wrong. Please try again or email locally.zw@gmail.com.' });
  }
};
