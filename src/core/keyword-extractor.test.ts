import { extractKeyword } from './keyword-extractor';

describe('extractKeyword', () => {
  it('extracts keyword from flat slug R2 key', () => {
    const result = extractKeyword('1950-buick-for-sale/index.html');
    expect(result.keyword).toBe('1950 Buick For Sale');
    expect(result.slug).toBe('1950-buick-for-sale');
    expect(result.canonicalUrl).toBe('https://automonitor.io/blog/1950-buick-for-sale/');
  });

  it('extracts keyword from simple slug', () => {
    const result = extractKeyword('1959-chrysler-imperial/index.html');
    expect(result.keyword).toBe('1959 Chrysler Imperial');
  });

  it('handles slug without index.html', () => {
    const result = extractKeyword('1000-horsepower-hellcat');
    expect(result.keyword).toBe('1000 Horsepower Hellcat');
    expect(result.canonicalUrl).toBe('https://automonitor.io/blog/1000-horsepower-hellcat/');
  });

  it('strips blog/ prefix if present', () => {
    const result = extractKeyword('blog/1960-bmw/index.html');
    expect(result.keyword).toBe('1960 Bmw');
    expect(result.slug).toBe('1960-bmw');
  });

  it('uses custom base URL', () => {
    const result = extractKeyword('1962-fairlane/index.html', 'https://example.com');
    expect(result.canonicalUrl).toBe('https://example.com/blog/1962-fairlane/');
  });

  it('handles empty path', () => {
    const result = extractKeyword('');
    expect(result.keyword).toBe('');
  });
});
