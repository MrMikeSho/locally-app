// Returns the visitor's approximate city and country, read from Vercel's own request headers.
// Nothing is stored and no outside service is called.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const dec = (s) => { try { return decodeURIComponent(String(s || '')); } catch (e) { return String(s || ''); } };
  res.status(200).json({ city: dec(req.headers['x-vercel-ip-city']), country: String(req.headers['x-vercel-ip-country'] || '') });
};
