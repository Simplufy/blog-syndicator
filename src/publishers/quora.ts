import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type QuoraConfig = PlatformConfig & {
  email: string;
  password: string;
  spaceUrl: string;
};

/**
 * Quora Spaces publisher - uses Quora's internal GraphQL API.
 *
 * Quora has no official public API for posting. This uses their internal
 * endpoints to create posts in Quora Spaces.
 *
 * Setup:
 * 1. Create a Quora account and Quora Space
 * 2. Set QUORA_EMAIL, QUORA_PASSWORD, QUORA_SPACE_URL in .env
 *
 * Note: This is fragile and may break if Quora changes their internal API.
 * Consider Playwright-based browser automation as a more robust fallback.
 */
export class QuoraPublisher extends BasePublisher {
  readonly platformName = 'quora';
  private cookie: string | null = null;
  private formkey: string | null = null;

  constructor(config: QuoraConfig) {
    super(config);
  }

  private get quoraConfig(): QuoraConfig {
    return this.config as QuoraConfig;
  }

  async validate(): Promise<boolean> {
    return !!(
      this.quoraConfig.email &&
      this.quoraConfig.password &&
      this.quoraConfig.spaceUrl
    );
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Step 1: Authenticate if needed
      if (!this.cookie || !this.formkey) {
        await this.login();
      }

      // Step 2: Extract space name from URL
      const spaceName = this.extractSpaceName(this.quoraConfig.spaceUrl);

      // Step 3: Create post via Quora's internal GraphQL API
      const mutation = {
        queryName: 'TribePostCreationMutation',
        variables: {
          input: {
            tribeId: spaceName,
            title: input.title,
            content: this.formatQuoraContent(input.articleHtml),
            contentFormat: 'html',
          },
        },
        extensions: {
          hash: 'TribePostCreationMutation',
        },
      };

      const response = await fetch('https://www.quora.com/graphql/gql_para_POST', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': this.cookie!,
          'Quora-Formkey': this.formkey!,
        },
        body: JSON.stringify(mutation),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          this.cookie = null;
          this.formkey = null;
          // Retry once after re-auth
          await this.login();
          return this.publish(input);
        }
        const errText = await response.text();
        return this.failure(`Quora API ${response.status}: ${errText}`);
      }

      const data = await response.json() as { data?: { tribePostCreate?: { post?: { url: string } } } };
      const postUrl = data.data?.tribePostCreate?.post?.url;

      if (!postUrl) {
        return this.failure('Quora returned no URL. Post may still have been created - check your Space.');
      }

      return this.success(`https://www.quora.com${postUrl}`);
    } catch (err) {
      return this.failure(`Quora publish failed: ${(err as Error).message}`);
    }
  }

  private async login(): Promise<void> {
    // Step 1: Get the login page to extract formkey
    const pageResponse = await fetch('https://www.quora.com/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    const pageHtml = await pageResponse.text();
    const formkeyMatch = pageHtml.match(/"formkey"\s*:\s*"([^"]+)"/);
    if (!formkeyMatch) {
      throw new Error('Could not extract Quora formkey from login page');
    }
    this.formkey = formkeyMatch[1];

    const loginCookies = pageResponse.headers.get('set-cookie') || '';

    // Step 2: Authenticate
    const loginResponse = await fetch('https://www.quora.com/graphql/gql_para_POST', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': loginCookies,
        'Quora-Formkey': this.formkey,
      },
      body: JSON.stringify({
        queryName: 'LoginWithPasswordMutation',
        variables: {
          input: {
            email: this.quoraConfig.email,
            password: this.quoraConfig.password,
          },
        },
      }),
    });

    const setCookie = loginResponse.headers.get('set-cookie');
    if (!setCookie) {
      throw new Error('Quora login failed: no session cookie. Check credentials or enable 2FA workaround.');
    }

    this.cookie = setCookie;
  }

  private extractSpaceName(url: string): string {
    // e.g., "https://www.quora.com/q/my-space" → "my-space"
    const match = url.match(/quora\.com\/q\/([^/?#]+)/);
    return match ? match[1] : url;
  }

  private formatQuoraContent(html: string): string {
    // Quora supports basic HTML in posts
    // Strip any overly complex elements
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  }
}
