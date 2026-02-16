import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

const MEDIUM_API = 'https://api.medium.com/v1';

type MediumConfig = PlatformConfig & { token: string };

/**
 * Medium publisher - uses the official Medium API.
 * Requires an integration token from medium.com/me/settings/security.
 *
 * Setup:
 * 1. Go to https://medium.com/me/settings/security
 * 2. Generate an integration token
 * 3. Set MEDIUM_TOKEN in .env
 */
export class MediumPublisher extends BasePublisher {
  readonly platformName = 'medium';
  private userId: string | null = null;

  constructor(config: MediumConfig) {
    super(config);
  }

  private get token(): string {
    return (this.config as MediumConfig).token;
  }

  async validate(): Promise<boolean> {
    if (!this.token) return false;

    try {
      const user = await this.getUser();
      this.userId = user.id;
      return true;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      if (!this.userId) {
        const user = await this.getUser();
        this.userId = user.id;
      }

      const response = await fetch(`${MEDIUM_API}/users/${this.userId}/posts`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: input.title,
          contentFormat: 'html',
          content: `<h1>${input.title}</h1>${input.articleHtml}`,
          canonicalUrl: input.canonicalUrl,
          publishStatus: 'draft', // Start as draft for review
          tags: [input.keyword, 'automotive', 'luxury cars'].slice(0, 5),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return this.failure(`Medium API ${response.status}: ${errorText}`);
      }

      const data = await response.json() as { data: { url: string } };
      return this.success(data.data.url);
    } catch (err) {
      return this.failure(`Medium publish failed: ${(err as Error).message}`);
    }
  }

  private async getUser(): Promise<{ id: string; username: string }> {
    const response = await fetch(`${MEDIUM_API}/me`, {
      headers: { 'Authorization': `Bearer ${this.token}` },
    });

    if (!response.ok) {
      throw new Error(`Medium auth failed: ${response.status}`);
    }

    const data = await response.json() as { data: { id: string; username: string } };
    return data.data;
  }
}
