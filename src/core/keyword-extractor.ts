/**
 * Extracts the target keyword from a blog post's R2 key or URL path.
 *
 * Given a path like "blog/porsche/911-gt3-rs/index.html" or "/blog/porsche/911-gt3-rs/",
 * extracts: "Porsche 911 GT3 RS"
 *
 * The URL path segments after /blog/ form the keyword:
 *   brand + model → title-cased, hyphens become spaces.
 */

export interface ExtractedKeyword {
  keyword: string;
  canonicalUrl: string;
  brand: string;
  model: string;
}

export function extractKeyword(
  r2Key: string,
  publicBaseUrl = 'https://automonitor.io'
): ExtractedKeyword {
  // Normalize: strip leading slash, trailing index.html, trailing slashes
  let path = r2Key
    .replace(/^\/+/, '')
    .replace(/index\.html?$/i, '')
    .replace(/\/+$/, '');

  // Remove "blog/" prefix if present
  path = path.replace(/^blog\/?/i, '');

  // Split remaining segments: e.g. "porsche/911-gt3-rs" → ["porsche", "911-gt3-rs"]
  const segments = path.split('/').filter(Boolean);

  if (segments.length === 0) {
    return {
      keyword: '',
      canonicalUrl: publicBaseUrl,
      brand: '',
      model: '',
    };
  }

  const brand = titleCase(segments[0]);
  const model = segments.length > 1 ? titleCase(segments.slice(1).join(' ')) : '';
  const keyword = model ? `${brand} ${model}` : brand;

  // Build canonical URL
  const pathSegments = segments.map((s) => s.toLowerCase()).join('/');
  const canonicalUrl = `${publicBaseUrl}/blog/${pathSegments}/`;

  return { keyword, canonicalUrl, brand, model };
}

function titleCase(str: string): string {
  return str
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
