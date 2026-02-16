import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type LinkedInConfig = PlatformConfig & {
  cookie: string;
  csrfToken: string;
};

/**
 * LinkedIn Articles publisher — uses LinkedIn's internal API with session cookie.
 *
 * Setup:
 * 1. Log into linkedin.com in your browser
 * 2. Open DevTools → Application → Cookies → linkedin.com
 * 3. Copy the "li_at" cookie value → set as LINKEDIN_COOKIE in .env
 * 4. Copy the "JSESSIONID" cookie value (with quotes) → set as LINKEDIN_CSRF_TOKEN in .env
 *    (The JSESSIONID value IS the CSRF token — strip the surrounding quotes)
 */
export class LinkedInPublisher extends BasePublisher {
  readonly platformName = 'linkedin';

  constructor(config: LinkedInConfig) {
    super(config);
  }

  private get liConfig(): LinkedInConfig {
    return this.config as LinkedInConfig;
  }

  async validate(): Promise<boolean> {
    if (!this.liConfig.cookie || !this.liConfig.csrfToken) return false;

    try {
      const response = await fetch('https://www.linkedin.com/voyager/api/me', {
        headers: this.headers(),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // LinkedIn articles are created via their internal article API
      // Step 1: Create a new article draft
      const createResponse = await fetch(
        'https://www.linkedin.com/voyager/api/articles/articles',
        {
          method: 'POST',
          headers: {
            ...this.headers(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            articleCoverImage: input.featuredImage ? {
              url: input.featuredImage,
            } : undefined,
            content: {
              contentEntities: this.buildContentEntities(input),
            },
            headline: input.title,
            description: input.excerpt.substring(0, 200),
            originalUrl: input.canonicalUrl,
            visibility: 'DRAFT',
          }),
        }
      );

      if (!createResponse.ok) {
        // Fallback: create as a share/post with article link instead
        return this.publishAsShare(input);
      }

      const data = await createResponse.json() as any;
      const articleId = data?.id || data?.value?.id;

      if (articleId) {
        return this.success(`https://www.linkedin.com/pulse/edit/${articleId}`);
      }

      // If article API didn't work, fall back to share
      return this.publishAsShare(input);
    } catch (err) {
      return this.failure(`LinkedIn publish failed: ${(err as Error).message}`);
    }
  }

  /**
   * Fallback: create a LinkedIn share/post that links to the original article.
   * This always works and still creates a backlink.
   */
  private async publishAsShare(input: PublishInput): Promise<PublishResult> {
    try {
      const shareText = `${input.title}\n\n${input.excerpt.substring(0, 200)}\n\nRead more: ${input.canonicalUrl}`;

      const response = await fetch(
        'https://www.linkedin.com/voyager/api/contentcreation/normalizedShares',
        {
          method: 'POST',
          headers: {
            ...this.headers(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            commentary: shareText,
            visibility: 'PUBLIC',
            distribution: {
              feedDistribution: 'MAIN_FEED',
            },
            content: {
              article: {
                source: input.canonicalUrl,
                title: input.title,
                description: input.excerpt.substring(0, 200),
              },
            },
          }),
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        return this.failure(`LinkedIn share API ${response.status}: ${errText.substring(0, 200)}`);
      }

      const data = await response.json() as any;
      const shareUrn = data?.value?.urn || data?.urn || '';
      // Extract share ID from URN like "urn:li:share:12345"
      const shareId = shareUrn.split(':').pop();
      const postUrl = shareId
        ? `https://www.linkedin.com/feed/update/urn:li:share:${shareId}`
        : 'https://www.linkedin.com/feed/';

      return this.success(postUrl);
    } catch (err) {
      return this.failure(`LinkedIn share failed: ${(err as Error).message}`);
    }
  }

  private headers(): Record<string, string> {
    const csrf = this.liConfig.csrfToken.replace(/"/g, '');
    return {
      'Cookie': `li_at=${this.liConfig.cookie}; JSESSIONID="${csrf}"`,
      'csrf-token': csrf,
      'Accept': 'application/vnd.linkedin.normalized+json+2.1',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'x-li-lang': 'en_US',
      'x-restli-protocol-version': '2.0.0',
    };
  }

  private buildContentEntities(input: PublishInput): any[] {
    // Build a simplified article content model for LinkedIn's internal API
    return [
      {
        type: 'PARAGRAPH',
        text: input.articleHtml,
        textFormat: 'HTML',
      },
    ];
  }
}
