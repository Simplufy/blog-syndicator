import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { htmlToTelegraphNodes, TelegraphNode } from '../core/content-transformer';
import { PlatformConfig } from '../config/platforms';

const TELEGRAPH_API = 'https://api.telegra.ph';

interface TelegraphAccount {
  access_token: string;
  short_name: string;
  author_url: string;
}

/**
 * Telegra.ph publisher - simplest platform, no auth required.
 * Creates anonymous pages via the Telegraph API.
 */
export class TelegraphPublisher extends BasePublisher {
  readonly platformName = 'telegraph';
  private account: TelegraphAccount | null = null;

  constructor(config: PlatformConfig) {
    super(config);
  }

  async validate(): Promise<boolean> {
    // Telegraph requires no pre-existing credentials
    // We create an account on first use
    return true;
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Ensure we have a Telegraph account
      if (!this.account) {
        this.account = await this.createAccount();
      }

      const content = htmlToTelegraphNodes(input.articleHtml);

      const response = await fetch(`${TELEGRAPH_API}/createPage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: this.account.access_token,
          title: input.title,
          author_name: 'AutoMonitor',
          author_url: input.canonicalUrl,
          content: content,
          return_content: false,
        }),
      });

      const data = await response.json() as { ok: boolean; result?: { url: string }; error?: string };

      if (!data.ok) {
        return this.failure(`Telegraph API error: ${data.error}`);
      }

      return this.success(data.result!.url);
    } catch (err) {
      return this.failure(`Telegraph publish failed: ${(err as Error).message}`);
    }
  }

  private async createAccount(): Promise<TelegraphAccount> {
    const response = await fetch(`${TELEGRAPH_API}/createAccount`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        short_name: 'AutoMonitor',
        author_name: 'AutoMonitor',
        author_url: 'https://automonitor.io',
      }),
    });

    const data = await response.json() as { ok: boolean; result?: TelegraphAccount; error?: string };
    if (!data.ok) {
      throw new Error(`Failed to create Telegraph account: ${data.error}`);
    }

    return data.result!;
  }
}
