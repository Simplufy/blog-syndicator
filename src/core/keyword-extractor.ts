/**
 * Extracts the target keyword from a blog post's R2 key.
 *
 * R2 keys are flat slugs: "1950-buick-for-sale/index.html"
 * The slug IS the keyword: "1950 Buick For Sale"
 *
 * The canonical URL maps to: https://automonitor.io/blog/1950-buick-for-sale/
 */

export interface ExtractedKeyword {
  keyword: string;
  canonicalUrl: string;
  slug: string;
}

export function extractKeyword(
  r2Key: string,
  publicBaseUrl = 'https://automonitor.io'
): ExtractedKeyword {
  // Normalize: strip leading slash, trailing index.html, trailing slashes
  let slug = r2Key
    .replace(/^\/+/, '')
    .replace(/index\.html?$/i, '')
    .replace(/\/+$/, '');

  // Remove "blog/" prefix if present
  slug = slug.replace(/^blog\/?/i, '');

  // If there are nested segments, join them (shouldn't happen with flat keys)
  slug = slug.split('/').filter(Boolean).join('-');

  if (!slug) {
    return { keyword: '', canonicalUrl: publicBaseUrl, slug: '' };
  }

  // Convert slug to keyword: hyphens → spaces, title case
  const keyword = titleCase(slug);

  // Build canonical URL
  const canonicalUrl = `${publicBaseUrl}/blog/${slug.toLowerCase()}/`;

  return { keyword, canonicalUrl, slug };
}

function titleCase(str: string): string {
  return str
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
