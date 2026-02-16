import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

const SCRIBD_API = 'https://api.scribd.com/api';

type ScribdConfig = PlatformConfig & { apiKey: string };

/**
 * Scribd publisher - uploads blog posts as PDF documents.
 *
 * Setup:
 * 1. Create a Scribd account at scribd.com
 * 2. Apply for API access at scribd.com/developers
 * 3. Set SCRIBD_API_KEY in .env
 *
 * Note: Scribd's API is limited. This uses their document upload endpoint.
 * If API access is restricted, consider their bulk upload tool or manual upload.
 */
export class ScribdPublisher extends BasePublisher {
  readonly platformName = 'scribd';

  constructor(config: ScribdConfig) {
    super(config);
  }

  private get scribdConfig(): ScribdConfig {
    return this.config as ScribdConfig;
  }

  async validate(): Promise<boolean> {
    return !!this.scribdConfig.apiKey;
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Generate PDF from article HTML
      const pdfBuffer = await this.generatePdf(input);

      // Upload to Scribd
      const formData = new FormData();
      formData.append('api_key', this.scribdConfig.apiKey);
      formData.append('doc_type', 'pdf');
      formData.append('access', 'public');
      formData.append('title', input.title);
      formData.append('description', input.excerpt);
      formData.append('tags', input.keyword);

      const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
      formData.append('file', blob, `${this.sanitizeFilename(input.title)}.pdf`);

      const response = await fetch(`${SCRIBD_API}/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errText = await response.text();
        return this.failure(`Scribd upload failed: ${response.status} ${errText}`);
      }

      const result = await response.text();

      // Scribd returns XML - parse out the doc_id
      const docIdMatch = result.match(/<doc_id>(\d+)<\/doc_id>/);
      if (!docIdMatch) {
        return this.failure(`Scribd response missing doc_id: ${result.substring(0, 200)}`);
      }

      const docUrl = `https://www.scribd.com/document/${docIdMatch[1]}`;
      return this.success(docUrl);
    } catch (err) {
      return this.failure(`Scribd publish failed: ${(err as Error).message}`);
    }
  }

  /**
   * Generate PDF from article HTML using Puppeteer (same approach as Issuu).
   */
  private async generatePdf(input: PublishInput): Promise<Buffer> {
    const htmlDoc = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Georgia, serif; max-width: 700px; margin: 40px auto; padding: 20px; color: #333; line-height: 1.6; }
    h1 { font-size: 28px; margin-bottom: 10px; }
    .meta { color: #666; margin-bottom: 30px; font-size: 14px; }
    img { max-width: 100%; height: auto; }
    a { color: #0066cc; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <h1>${escapeHtml(input.title)}</h1>
  <div class="meta">From <a href="${input.canonicalUrl}">AutoMonitor</a></div>
  ${input.articleHtml}
  <div class="footer">
    Originally published at <a href="${input.canonicalUrl}">${input.canonicalUrl}</a>
  </div>
</body>
</html>`;

    try {
      const puppeteer = await import('puppeteer');
      const browser = await puppeteer.default.launch({ headless: true, args: ['--no-sandbox'] });
      const page = await browser.newPage();
      await page.setContent(htmlDoc, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({
        format: 'A4',
        margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
      });
      await browser.close();
      return Buffer.from(pdf);
    } catch {
      // Minimal text-only PDF fallback
      const text = `${input.title}\n\n${input.excerpt}\n\nRead more: ${input.canonicalUrl}`;
      return this.textToPdf(text);
    }
  }

  private textToPdf(text: string): Buffer {
    const lines = text.split('\n').slice(0, 50);
    let contentStream = 'BT /F1 12 Tf 72 720 Td 14 TL ';
    for (const line of lines) {
      contentStream += `(${line.replace(/[()\\]/g, '\\$&')}) Tj T* `;
    }
    contentStream += 'ET';

    const body = [
      '%PDF-1.4',
      '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
      '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
      `3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj`,
      `4 0 obj<</Length ${contentStream.length}>>stream\n${contentStream}\nendstream endobj`,
      '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
      'xref', '0 6',
      'trailer<</Size 6/Root 1 0 R>>', 'startxref', '0', '%%EOF',
    ].join('\n');
    return Buffer.from(body);
  }

  private sanitizeFilename(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').substring(0, 50);
  }
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
