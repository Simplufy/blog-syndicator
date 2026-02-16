import { PlatformConfig } from '../config/platforms';

export interface PublishInput {
  /** R2 object key, e.g. "blog/porsche/911-gt3-rs/index.html" */
  key: string;
  /** Raw HTML from R2 */
  html: string;
  /** Extracted/cleaned article body HTML with links injected */
  articleHtml: string;
  /** Article title */
  title: string;
  /** Short excerpt/description */
  excerpt: string;
  /** Target keyword for backlinks */
  keyword: string;
  /** Canonical URL on automonitor.io */
  canonicalUrl: string;
  /** Featured image URL if available */
  featuredImage?: string;
  /** Markdown version of content (with links injected) */
  markdown?: string;
}

export interface PublishResult {
  platform: string;
  success: boolean;
  publishedUrl?: string;
  error?: string;
}

export abstract class BasePublisher {
  abstract readonly platformName: string;

  constructor(protected config: PlatformConfig) {}

  /**
   * Check if this publisher is properly configured and ready.
   */
  abstract validate(): Promise<boolean>;

  /**
   * Publish a blog post to this platform.
   */
  abstract publish(input: PublishInput): Promise<PublishResult>;

  /**
   * Helper to create a success result.
   */
  protected success(url: string): PublishResult {
    return { platform: this.platformName, success: true, publishedUrl: url };
  }

  /**
   * Helper to create a failure result.
   */
  protected failure(error: string): PublishResult {
    return { platform: this.platformName, success: false, error };
  }
}
