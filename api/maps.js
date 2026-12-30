// Mở link rút gọn của Google Maps (trình duyệt không tự làm được). Chỉ đi theo link của Google, chỉ trả về địa chỉ.
const SHORT = new Set(['maps.app.goo.gl', 'goo.gl', 'g.co']);
const isGoogle = (h) => /^(www\.|maps\.)?google\.(com|com\.vn)$/.test(h);

async function expand(link, get = fetch) {
  let url = new URL(link);
  for (let i = 0; i < 5; i++) {
    if (url.protocol !== 'https:') return null;
    if (isGoogle(url.hostname)) return url.href;
    if (url.hostname === 'consent.google.com') {
      url = new URL(url.searchParams.get('continue') || '');
      continue;
    }
    if (!SHORT.has(url.hostname)) return null;
    const res = await get(url.href, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
    const next = res.headers.get('location');
    if (!next) return null;
    url = new URL(next, url);
  }
  return null;
}

module.exports = async (req, res) => {
  let url = null;
  try { url = await expand(String((req.query && req.query.u) || '').slice(0, 500)); } catch (e) { url = null; }
  res.setHeader('Cache-Control', 'no-store');
  res.status(url ? 200 : 400).json({ url });
};
module.exports.expand = expand;
