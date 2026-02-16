import { injectLinks, injectLinksMarkdown } from './link-injector';

describe('injectLinks (HTML)', () => {
  it('wraps first keyword occurrence with anchor tag', () => {
    const html = '<body><p>The Porsche 911 GT3 RS is a track-focused sports car.</p></body>';
    const result = injectLinks(html, {
      keyword: 'Porsche 911 GT3 RS',
      targetUrl: 'https://automonitor.io/blog/porsche/911-gt3-rs/',
    });
    expect(result).toContain('<a href="https://automonitor.io/blog/porsche/911-gt3-rs/"');
    expect(result).toContain('Porsche 911 GT3 RS</a>');
  });

  it('only wraps maxLinks occurrences', () => {
    const html = '<body><p>Porsche 911 and more Porsche 911 info.</p></body>';
    const result = injectLinks(html, {
      keyword: 'Porsche 911',
      targetUrl: 'https://automonitor.io/blog/porsche/911/',
      maxLinks: 1,
    });
    const matches = result.match(/<a href="https:\/\/automonitor\.io/g);
    expect(matches?.length).toBe(1);
  });

  it('appends CTA when keyword not found in text', () => {
    const html = '<body><p>Some unrelated content about cars.</p></body>';
    const result = injectLinks(html, {
      keyword: 'Ferrari 296 GTB',
      targetUrl: 'https://automonitor.io/blog/ferrari/296-gtb/',
      appendCta: true,
    });
    expect(result).toContain('Originally published at');
    expect(result).toContain('Ferrari 296 GTB</a>');
  });

  it('does not append CTA when appendCta is false', () => {
    const html = '<body><p>Some unrelated content.</p></body>';
    const result = injectLinks(html, {
      keyword: 'Ferrari 296 GTB',
      targetUrl: 'https://automonitor.io/blog/ferrari/296-gtb/',
      appendCta: false,
    });
    expect(result).not.toContain('Originally published at');
  });
});

describe('injectLinksMarkdown', () => {
  it('wraps keyword in markdown link syntax', () => {
    const md = 'The Porsche 911 GT3 RS is amazing.';
    const result = injectLinksMarkdown(md, {
      keyword: 'Porsche 911 GT3 RS',
      targetUrl: 'https://automonitor.io/blog/porsche/911-gt3-rs/',
    });
    expect(result).toContain('[Porsche 911 GT3 RS](https://automonitor.io/blog/porsche/911-gt3-rs/)');
  });

  it('appends CTA when keyword not found', () => {
    const md = 'Some unrelated content.';
    const result = injectLinksMarkdown(md, {
      keyword: 'Ferrari 412',
      targetUrl: 'https://automonitor.io/blog/ferrari/412/',
    });
    expect(result).toContain('Originally published at [Ferrari 412]');
  });
});
