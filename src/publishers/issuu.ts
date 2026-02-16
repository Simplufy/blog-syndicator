import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

const ISSUU_API = 'https://api.issuu.com/v2';

type IssuuConfig = PlatformConfig & { apiToken: string };

/**
 * Issuu publisher - uploads blog posts as PDF "magazine articles."
 *
 * Setup:
 * 1. Create an Issuu account at issuu.com
 * 2. Get API token from issuu.com/home/settings/apitokens (or Developer settings)
 * 3. Set ISSUU_API_TOKEN in .env
 *
 * Flow:
 * 1. Generate PDF from HTML using a simple HTML-to-PDF approach
 * 2. Upload the PDF to Issuu via their API
 */
export class IssuuPublisher extends BasePublisher {
  readonly platformName = 'issuu';

  constructor(config: IssuuConfig) {
    super(config);
  }

  private get issuuConfig(): IssuuConfig {
    return this.config as IssuuConfig;
  }

  async validate(): Promise<boolean> {
    return !!this.issuuConfig.apiToken;
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Step 1: Generate PDF from the article HTML
      const pdfBuffer = await this.generatePdf(input);

      // Step 2: Create a draft on Issuu
      const draftResponse = await fetch(`${ISSUU_API}/drafts`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.issuuConfig.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          confirmCopyright: true,
          fileUrl: undefined, // We'll upload directly
          info: {
            title: input.title,
            description: input.excerpt,
            access: 'PUBLIC',
            type: 'editorial',
          },
        }),
      });

      if (!draftResponse.ok) {
        const errText = await draftResponse.text();
        return this.failure(`Issuu draft creation failed: ${draftResponse.status} ${errText}`);
      }

      const draft = await draftResponse.json() as { slug: string };
      const slug = draft.slug;

      // Step 3: Upload PDF to the draft
      const formData = new FormData();
      const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
      formData.append('file', blob, `${this.sanitizeFilename(input.title)}.pdf`);

      const uploadResponse = await fetch(`${ISSUU_API}/drafts/${slug}/upload`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${this.issuuConfig.apiToken}`,
        },
        body: formData,
      });

      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text();
        return this.failure(`Issuu upload failed: ${uploadResponse.status} ${errText}`);
      }

      // Step 4: Publish the draft
      const publishResponse = await fetch(`${ISSUU_API}/drafts/${slug}/publish`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.issuuConfig.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ desiredName: this.sanitizeFilename(input.title) }),
      });

      if (!publishResponse.ok) {
        const errText = await publishResponse.text();
        return this.failure(`Issuu publish failed: ${publishResponse.status} ${errText}`);
      }

      const published = await publishResponse.json() as { location: string };
      return this.success(published.location || `https://issuu.com/automonitor/docs/${slug}`);
    } catch (err) {
      return this.failure(`Issuu publish failed: ${(err as Error).message}`);
    }
  }

  /**
   * Generate a styled PDF from article HTML.
   * Uses a simple HTML wrapper that can be rendered by any HTML-to-PDF tool.
   * In production, swap this for Puppeteer's page.pdf() for better rendering.
   */
  private async generatePdf(input: PublishInput): Promise<Buffer> {
    // Build a self-contained HTML document for PDF rendering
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

    // Try to use Puppeteer if available, otherwise fall back to a simple text-based PDF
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
      // Fallback: create a minimal PDF manually (text only)
      return this.createMinimalPdf(input.title, input.excerpt, input.canonicalUrl);
    }
  }

  /**
   * Create a minimal valid PDF as fallback when Puppeteer is not available.
   */
  private createMinimalPdf(title: string, content: string, url: string): Buffer {
    const text = `${title}\n\n${content}\n\nRead more: ${url}`;
    const stream = [
      `1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj`,
      `2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj`,
      `3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj`,
      `5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj`,
    ];

    // Wrap text content into PDF stream
    const lines = text.split('\n').slice(0, 50);
    let contentStream = 'BT /F1 12 Tf 72 720 Td 14 TL ';
    for (const line of lines) {
      contentStream += `(${line.replace(/[()\\]/g, '\\$&')}) Tj T* `;
    }
    contentStream += 'ET';

    stream.splice(3, 0, `4 0 obj<</Length ${contentStream.length}>>stream\n${contentStream}\nendstream endobj`);

    const body = `%PDF-1.4\n${stream.join('\n')}\nxref\n0 6\ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n0\n%%EOF`;
    return Buffer.from(body);
  }

  private sanitizeFilename(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').substring(0, 50);
  }
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
