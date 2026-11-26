/** Hosts we allow inside video embed iframes. */
const ALLOWED_HOSTS = [
  /(^|\.)youtube\.com$/,
  /(^|\.)youtube-nocookie\.com$/,
  /^youtu\.be$/,
  /(^|\.)vimeo\.com$/,
  /(^|\.)panopto\.(eu|com)$/,
  /(^|\.)kaltura\.com$/,
  /(^|\.)microsoftstream\.com$/,
];

/**
 * Turns a pasted video page URL into an embeddable iframe URL.
 * Returns null when the URL is not https or not on an allowed host.
 */
export function toEmbedUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.some((re) => re.test(host))) return null;

  if (host === 'youtu.be') {
    const id = url.pathname.slice(1);
    return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
  }
  if (host.endsWith('youtube.com')) {
    if (url.pathname.startsWith('/embed/')) return url.toString();
    const id = url.searchParams.get('v');
    if (id) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
    const shorts = url.pathname.match(/^\/shorts\/([^/]+)/);
    if (shorts) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(shorts[1])}`;
    return null;
  }
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    const id = url.pathname.match(/^\/(\d+)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host.includes('panopto') && url.pathname.includes('/Viewer.aspx')) {
    url.pathname = url.pathname.replace('/Viewer.aspx', '/Embed.aspx');
    return url.toString();
  }
  return url.toString();
}

/** Link buttons accept only https and mailto addresses; anything else (javascript:, http:, relative) is refused. */
export function safeLinkUrl(raw: string): string | null {
  const text = raw.trim();
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(text)) return text;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Tools that may be embedded with the embed block. A starting list; edit it to match what your organisation allows:
 * every site here loads third-party content (and possibly cookies) inside the LMS.
 */
export const EMBED_SITES: { name: string; hosts: RegExp[] }[] = [
  { name: 'Microsoft Forms', hosts: [/^forms\.office\.com$/, /^forms\.cloud\.microsoft$/] },
  { name: 'Microsoft Sway', hosts: [/^sway\.office\.com$/, /^sway\.cloud\.microsoft$/] },
  { name: 'Padlet', hosts: [/(^|\.)padlet\.com$/] },
  { name: 'Mentimeter', hosts: [/(^|\.)mentimeter\.com$/] },
  { name: 'Miro', hosts: [/(^|\.)miro\.com$/] },
  { name: 'Genially', hosts: [/(^|\.)genial\.ly$/] },
  { name: 'GeoGebra', hosts: [/(^|\.)geogebra\.org$/] },
  { name: 'Desmos', hosts: [/(^|\.)desmos\.com$/] },
  { name: 'PhET', hosts: [/^phet\.colorado\.edu$/] },
  { name: 'Sketchfab', hosts: [/(^|\.)sketchfab\.com$/] },
];

/** The iframe address for an embed block, or null when the URL is not https or not an approved site. */
export function toToolEmbedUrl(raw: string): { url: string; site: string } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  const site = EMBED_SITES.find((s) => s.hosts.some((re) => re.test(host)));
  return site ? { url: url.toString(), site: site.name } : null;
}
