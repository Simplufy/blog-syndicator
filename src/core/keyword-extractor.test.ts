import { extractKeyword } from './keyword-extractor';

describe('extractKeyword', () => {
  it('extracts brand and model from R2 key', () => {
    const result = extractKeyword('blog/porsche/911-gt3-rs/index.html');
    expect(result.keyword).toBe('Porsche 911 Gt3 Rs');
    expect(result.brand).toBe('Porsche');
    expect(result.model).toBe('911 Gt3 Rs');
    expect(result.canonicalUrl).toBe('https://automonitor.io/blog/porsche/911-gt3-rs/');
  });

  it('extracts brand only when no model', () => {
    const result = extractKeyword('blog/ferrari/index.html');
    expect(result.keyword).toBe('Ferrari');
    expect(result.brand).toBe('Ferrari');
    expect(result.model).toBe('');
  });

  it('handles leading slashes', () => {
    const result = extractKeyword('/blog/mercedes-benz/amg-gt/index.html');
    expect(result.keyword).toBe('Mercedes Benz Amg Gt');
    expect(result.canonicalUrl).toBe('https://automonitor.io/blog/mercedes-benz/amg-gt/');
  });

  it('handles paths without index.html', () => {
    const result = extractKeyword('blog/lamborghini/huracan-performante');
    expect(result.keyword).toBe('Lamborghini Huracan Performante');
  });

  it('uses custom base URL', () => {
    const result = extractKeyword('blog/bmw/m3/', 'https://example.com');
    expect(result.canonicalUrl).toBe('https://example.com/blog/bmw/m3/');
  });

  it('handles empty path', () => {
    const result = extractKeyword('');
    expect(result.keyword).toBe('');
  });
});
