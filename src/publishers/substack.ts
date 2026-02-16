import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type SubstackConfig = PlatformConfig & {
  email: string;
  password: string;
  publicationUrl: string;
};

/**
 * Substack publisher - uses Substack's internal API.
 *
 * Substack has no official public API. This uses their internal endpoints
 * discovered via their web app, authenticating with email/password.
 *
 * Setup:
 * 1. Create a Substack publication at substack.com
 * 2. Set SUBSTACK_EMAIL, SUBSTACK_PASSWORD, SUBSTACK_PUBLICATION_URL in .env
 *
 * Note: This approach may break if Substack changes their internal API.
 * Posts are created as drafts for manual review before publishing.
 */
export class SubstackPublisher extends BasePublisher {
  readonly platformName = 'substack';
  private cookie: string | null = null;

  constructor(config: SubstackConfig) {
    super(config);
  }

  private get substackConfig(): SubstackConfig {
    return this.config as SubstackConfig;
  }

  private get baseUrl(): string {
    return this.substackConfig.publicationUrl.replace(/\/$/, '');
  }

  async validate(): Promise<boolean> {
    return !!(
      this.substackConfig.email &&
      this.substackConfig.password &&
      this.substackConfig.publicationUrl
    );
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Step 1: Authenticate
      if (!this.cookie) {
        this.cookie = await this.login();
      }

      // Step 2: Create draft post via Substack's internal API
      const response = await fetch(`${this.baseUrl}/api/v1/drafts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': this.cookie,
        },
        body: JSON.stringify({
          draft_title: input.title,
          draft_subtitle: input.excerpt.substring(0, 200),
          draft_body: this.formatForSubstack(input.articleHtml),
          type: 'newsletter',
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          // Re-authenticate and retry once
          this.cookie = await this.login();
          return this.publish(input);
        }
        const errText = await response.text();
        return this.failure(`Substack API ${response.status}: ${errText}`);
      }

      const data = await response.json() as { id: number; slug: string };
      const draftUrl = `${this.baseUrl}/publish/post/${data.id}`;

      return this.success(draftUrl);
    } catch (err) {
      return this.failure(`Substack publish failed: ${(err as Error).message}`);
    }
  }

  private async login(): Promise<string> {
    // Substack uses a magic-link / password based login
    const loginResponse = await fetch(`${this.baseUrl}/api/v1/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: this.substackConfig.email,
        password: this.substackConfig.password,
        for_pub: '',
        redirect: '/',
      }),
      redirect: 'manual',
    });

    const setCookie = loginResponse.headers.get('set-cookie');
    if (!setCookie) {
      throw new Error('Substack login failed: no session cookie returned. Check credentials.');
    }

    return setCookie;
  }

  /**
   * Format HTML for Substack's editor.
   * Substack uses a ProseMirror-based editor, so we clean the HTML
   * to match what their editor expects.
   */
  private formatForSubstack(html: string): string {
    // Substack's draft_body expects a JSON representation of ProseMirror nodes,
    // but also accepts raw HTML in some endpoints. We provide clean HTML.
    return JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'html_block',
          attrs: { html },
        },
      ],
    });
  }
}
