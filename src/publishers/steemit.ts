import { Client, PrivateKey } from 'dsteem';
import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type SteemitConfig = PlatformConfig & {
  username: string;
  postingKey: string;
};

/**
 * Steemit publisher - posts to the Steem blockchain.
 *
 * Setup:
 * 1. Create a Steem account at signup.steemit.com
 * 2. Get your posting private key from steemit.com/@yourname/permissions
 * 3. Set STEEMIT_USERNAME and STEEMIT_POSTING_KEY in .env
 */
export class SteemitPublisher extends BasePublisher {
  readonly platformName = 'steemit';
  private client: Client;

  constructor(config: SteemitConfig) {
    super(config);
    this.client = new Client('https://api.steemit.com');
  }

  private get steemConfig(): SteemitConfig {
    return this.config as SteemitConfig;
  }

  async validate(): Promise<boolean> {
    if (!this.steemConfig.username || !this.steemConfig.postingKey) return false;

    try {
      const accounts = await this.client.database.getAccounts([this.steemConfig.username]);
      return accounts.length > 0;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const key = PrivateKey.fromString(this.steemConfig.postingKey);
      const permlink = this.generatePermlink(input.title);

      // Use markdown content for Steemit (it renders markdown natively)
      const body = input.markdown || input.articleHtml;

      const tags = this.generateTags(input.keyword);
      const jsonMetadata = JSON.stringify({
        tags,
        app: 'blog-syndicator/1.0',
        canonical_url: input.canonicalUrl,
        image: input.featuredImage ? [input.featuredImage] : [],
      });

      await this.client.broadcast.comment(
        {
          parent_author: '',
          parent_permlink: tags[0] || 'blog',
          author: this.steemConfig.username,
          permlink,
          title: input.title,
          body,
          json_metadata: jsonMetadata,
        },
        key
      );

      const postUrl = `https://steemit.com/@${this.steemConfig.username}/${permlink}`;
      return this.success(postUrl);
    } catch (err) {
      return this.failure(`Steemit publish failed: ${(err as Error).message}`);
    }
  }

  private generatePermlink(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 255);
  }

  private generateTags(keyword: string): string[] {
    const baseTags = keyword
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 0)
      .slice(0, 3);

    return [...new Set([...baseTags, 'automotive', 'cars'])].slice(0, 5);
  }
}
