import * as cheerio from 'cheerio';

export interface LinkInjectionOptions {
  keyword: string;
  targetUrl: string;
  maxLinks?: number;
  appendCta?: boolean;
}

/**
 * Injects anchor-text backlinks into HTML content.
 *
 * Strategy:
 * 1. Find text nodes containing the keyword (case-insensitive)
 * 2. Wrap the first N occurrences with an <a> tag linking back to the canonical URL
 * 3. If no occurrence found, append a CTA block at the end
 */
export function injectLinks(html: string, options: LinkInjectionOptions): string {
  const { keyword, targetUrl, maxLinks = 1, appendCta = true } = options;

  if (!keyword || !targetUrl) return html;

  const $ = cheerio.load(html);

  let injectedCount = 0;
  const escapedKeyword = escapeRegExp(keyword);
  const keywordRegex = new RegExp(`(${escapedKeyword})`, 'i');

  // Walk text nodes in the body looking for the keyword
  $('p, li, td, span, div, h2, h3, h4').each(function (this: any) {
    if (injectedCount >= maxLinks) return false;

    const el = $(this);

    // Skip if this element already contains a link with our target
    if (el.find(`a[href="${targetUrl}"]`).length > 0) return;

    // Only process direct text children, not nested elements
    el.contents().each(function (this: any) {
      if (injectedCount >= maxLinks) return false;

      if (this.type === 'text') {
        const text = (this as any).data as string;
        if (text && keywordRegex.test(text)) {
          const newHtml = text.replace(
            keywordRegex,
            `<a href="${targetUrl}" target="_blank" rel="noopener">$1</a>`
          );
          $(this).replaceWith(newHtml);
          injectedCount++;
        }
      }
    });
  });

  // Fallback: append CTA block if no natural occurrence found
  if (injectedCount === 0 && appendCta) {
    const ctaBlock = `<p><em>Originally published at <a href="${targetUrl}" target="_blank" rel="noopener">${keyword}</a> on AutoMonitor.</em></p>`;
    const body = $('body');
    if (body.length) {
      body.append(ctaBlock);
    } else {
      $.root().append(ctaBlock);
    }
  }

  return $.html();
}

/**
 * Inject links into markdown content (for Steemit etc.)
 */
export function injectLinksMarkdown(markdown: string, options: LinkInjectionOptions): string {
  const { keyword, targetUrl, maxLinks = 1, appendCta = true } = options;

  if (!keyword || !targetUrl) return markdown;

  const escapedKeyword = escapeRegExp(keyword);
  const keywordRegex = new RegExp(`(?<!\\[)(${escapedKeyword})(?!\\])(?!\\()`, 'i');

  let injectedCount = 0;
  let result = markdown;

  for (let i = 0; i < maxLinks; i++) {
    if (keywordRegex.test(result)) {
      result = result.replace(keywordRegex, `[$1](${targetUrl})`);
      injectedCount++;
    }
  }

  if (injectedCount === 0 && appendCta) {
    result += `\n\n*Originally published at [${keyword}](${targetUrl}) on AutoMonitor.*`;
  }

  return result;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
