import * as cheerio from 'cheerio';
import type { Element, AnyNode } from 'domhandler';
import TurndownService from 'turndown';

// Telegraph Node types as per telegra.ph API
export interface TelegraphNode {
  tag?: string;
  attrs?: Record<string, string>;
  children?: (TelegraphNode | string)[];
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
});

/**
 * Extract just the article body from full HTML page.
 * Looks for <article>, <main>, or falls back to <body>.
 */
export function extractArticleBody(html: string): string {
  const $ = cheerio.load(html);

  const selectors = [
    'article',
    '[role="article"]',
    '.post-content',
    '.article-content',
    '.entry-content',
    '.blog-content',
    'main',
    '.content',
    'body',
  ];

  for (const selector of selectors) {
    const el = $(selector);
    if (el.length && el.html()?.trim()) {
      return el.html()!;
    }
  }

  return $('body').html() || html;
}

/**
 * Extract the title from HTML.
 */
export function extractTitle(html: string): string {
  const $ = cheerio.load(html);

  const ogTitle = $('meta[property="og:title"]').attr('content');
  if (ogTitle) return ogTitle;

  const titleTag = $('title').text();
  if (titleTag) return titleTag.split('|')[0].split('-')[0].trim();

  const h1 = $('h1').first().text();
  if (h1) return h1;

  return 'Untitled';
}

/**
 * Extract meta description or first paragraph as excerpt.
 */
export function extractExcerpt(html: string, maxLength = 300): string {
  const $ = cheerio.load(html);

  const metaDesc = $('meta[name="description"]').attr('content')
    || $('meta[property="og:description"]').attr('content');
  if (metaDesc) return metaDesc.substring(0, maxLength);

  const firstP = $('p').first().text();
  return firstP ? firstP.substring(0, maxLength) : '';
}

/**
 * Extract featured image URL.
 */
export function extractFeaturedImage(html: string): string | undefined {
  const $ = cheerio.load(html);

  return (
    $('meta[property="og:image"]').attr('content') ||
    $('article img').first().attr('src') ||
    $('main img').first().attr('src') ||
    $('img').first().attr('src') ||
    undefined
  );
}

/**
 * Convert HTML to clean Markdown (for Steemit, etc.)
 */
export function htmlToMarkdown(html: string): string {
  const articleHtml = extractArticleBody(html);
  return turndown.turndown(articleHtml);
}

/**
 * Convert HTML to Telegraph Node format.
 * Telegraph accepts a specific node tree structure.
 */
export function htmlToTelegraphNodes(html: string): TelegraphNode[] {
  const articleHtml = extractArticleBody(html);
  const $ = cheerio.load(articleHtml);

  const allowedTags = new Set([
    'a', 'aside', 'b', 'blockquote', 'br', 'code', 'em', 'figcaption',
    'figure', 'h3', 'h4', 'hr', 'i', 'iframe', 'img', 'li', 'ol',
    'p', 'pre', 's', 'strong', 'u', 'ul',
  ]);

  const allowedAttrs: Record<string, string[]> = {
    a: ['href'],
    img: ['src'],
    iframe: ['src'],
  };

  function convertNode(node: AnyNode): TelegraphNode | string | null {
    if (node.type === 'text') {
      const text = (node as any).data as string;
      return text || null;
    }

    if (node.type !== 'tag') return null;

    const el = node as Element;
    let tag = el.tagName.toLowerCase();

    // Map unsupported heading tags to supported ones
    if (tag === 'h1' || tag === 'h2') tag = 'h3';
    if (tag === 'h5' || tag === 'h6') tag = 'h4';
    if (tag === 'div' || tag === 'section' || tag === 'span') tag = 'p';

    if (!allowedTags.has(tag)) {
      const children = convertChildren(el);
      if (children.length === 1) return children[0];
      if (children.length > 0) return { tag: 'p', children };
      return null;
    }

    const result: TelegraphNode = { tag };

    if (allowedAttrs[tag] && el.attribs) {
      const attrs: Record<string, string> = {};
      for (const attr of allowedAttrs[tag]) {
        if (el.attribs[attr]) attrs[attr] = el.attribs[attr];
      }
      if (Object.keys(attrs).length > 0) result.attrs = attrs;
    }

    const children = convertChildren(el);
    if (children.length > 0) result.children = children;

    return result;
  }

  function convertChildren(el: Element): (TelegraphNode | string)[] {
    const children: (TelegraphNode | string)[] = [];
    for (const child of el.childNodes || []) {
      const converted = convertNode(child);
      if (converted !== null) children.push(converted);
    }
    return children;
  }

  const nodes: TelegraphNode[] = [];
  const bodyEl = $('body')[0] as Element | undefined;
  if (bodyEl) {
    for (const child of bodyEl.childNodes || []) {
      const converted = convertNode(child);
      if (converted !== null) {
        if (typeof converted === 'string') {
          nodes.push({ tag: 'p', children: [converted] });
        } else {
          nodes.push(converted);
        }
      }
    }
  }

  return nodes;
}

/**
 * Clean HTML for platforms that accept raw HTML (Medium, Blogger, etc.)
 * Strips scripts, styles, nav, footer, and other non-content elements.
 */
export function cleanHtmlForPublishing(html: string): string {
  const articleHtml = extractArticleBody(html);
  const $ = cheerio.load(articleHtml);

  $('script, style, nav, footer, header, .sidebar, .comments, .related-posts, .share-buttons').remove();

  return $('body').html() || $.html();
}
