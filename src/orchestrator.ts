import { R2Client, BlogPost } from './core/r2-client';
import { extractKeyword } from './core/keyword-extractor';
import { injectLinks, injectLinksMarkdown } from './core/link-injector';
import {
  extractTitle,
  extractExcerpt,
  extractFeaturedImage,
  cleanHtmlForPublishing,
  htmlToMarkdown,
} from './core/content-transformer';
import { StateTracker } from './core/state-tracker';
import { BasePublisher, PublishInput, PublishResult } from './publishers/base-publisher';
import { Config } from './config/platforms';

// Publisher imports
import { TelegraphPublisher } from './publishers/telegraph';
import { MediumPublisher } from './publishers/medium';
import { BloggerPublisher } from './publishers/blogger';
import { LiveJournalPublisher } from './publishers/livejournal';
import { LinkedInPublisher } from './publishers/linkedin';
import { SteemitPublisher } from './publishers/steemit';
import { IssuuPublisher } from './publishers/issuu';
import { ScribdPublisher } from './publishers/scribd';
import { SubstackPublisher } from './publishers/substack';
import { QuoraPublisher } from './publishers/quora';

export type PlatformName =
  | 'telegraph' | 'medium' | 'blogger' | 'livejournal'
  | 'linkedin' | 'steemit' | 'issuu' | 'scribd'
  | 'substack' | 'quora';

export const ALL_PLATFORMS: PlatformName[] = [
  'telegraph', 'medium', 'blogger', 'livejournal',
  'linkedin', 'steemit', 'issuu', 'scribd',
  'substack', 'quora',
];

export interface OrchestratorOptions {
  platforms: PlatformName[];
  batchSize?: number;
  delayMs?: number;
  dryRun?: boolean;
}

export class Orchestrator {
  private r2: R2Client;
  private tracker: StateTracker;
  private publishers: Map<PlatformName, BasePublisher> = new Map();
  private config: Config;

  constructor(config: Config) {
    this.config = config;
    this.r2 = new R2Client(config.r2);
    this.tracker = new StateTracker();
    this.initPublishers();
  }

  private initPublishers(): void {
    const p = this.config.platforms;
    this.publishers.set('telegraph', new TelegraphPublisher(p.telegraph));
    this.publishers.set('medium', new MediumPublisher(p.medium));
    this.publishers.set('blogger', new BloggerPublisher(p.blogger));
    this.publishers.set('livejournal', new LiveJournalPublisher(p.livejournal));
    this.publishers.set('linkedin', new LinkedInPublisher(p.linkedin));
    this.publishers.set('steemit', new SteemitPublisher(p.steemit));
    this.publishers.set('issuu', new IssuuPublisher(p.issuu));
    this.publishers.set('scribd', new ScribdPublisher(p.scribd));
    this.publishers.set('substack', new SubstackPublisher(p.substack));
    this.publishers.set('quora', new QuoraPublisher(p.quora));
  }

  async ensureReady(): Promise<void> {
    await this.tracker.ensureReady();
  }

  /**
   * Prepare a blog post from R2 for syndication.
   * Fetches content, extracts metadata, injects backlinks.
   */
  async preparePost(r2Key: string): Promise<PublishInput> {
    const post: BlogPost = await this.r2.getPost(r2Key);
    const { keyword, canonicalUrl } = extractKeyword(r2Key, this.config.r2.publicUrl);

    const title = extractTitle(post.html);
    const excerpt = extractExcerpt(post.html);
    const featuredImage = extractFeaturedImage(post.html);

    // Clean HTML and inject backlinks
    const cleanHtml = cleanHtmlForPublishing(post.html);
    const articleHtml = injectLinks(cleanHtml, { keyword, targetUrl: canonicalUrl });

    // Also prepare markdown version with links for Steemit
    const md = htmlToMarkdown(post.html);
    const markdown = injectLinksMarkdown(md, { keyword, targetUrl: canonicalUrl });

    return {
      key: r2Key,
      html: post.html,
      articleHtml,
      title,
      excerpt,
      keyword,
      canonicalUrl,
      featuredImage,
      markdown,
    };
  }

  /**
   * Publish a single post to specified platforms.
   */
  async publishPost(r2Key: string, options: OrchestratorOptions): Promise<PublishResult[]> {
    const input = await this.preparePost(r2Key);
    const results: PublishResult[] = [];

    for (const platformName of options.platforms) {
      const publisher = this.publishers.get(platformName);
      if (!publisher) {
        results.push({ platform: platformName, success: false, error: 'Unknown platform' });
        continue;
      }

      // Skip if already published
      if (this.tracker.isPublished(r2Key, platformName)) {
        console.log(`  [${platformName}] Already published, skipping`);
        continue;
      }

      if (options.dryRun) {
        console.log(`  [${platformName}] DRY RUN - would publish "${input.title}"`);
        results.push({ platform: platformName, success: true, publishedUrl: '(dry run)' });
        continue;
      }

      console.log(`  [${platformName}] Publishing "${input.title}"...`);

      try {
        const result = await publisher.publish(input);
        results.push(result);

        if (result.success) {
          this.tracker.recordSuccess(r2Key, platformName, result.publishedUrl || '');
          console.log(`  [${platformName}] Success: ${result.publishedUrl}`);
        } else {
          this.tracker.recordFailure(r2Key, platformName, result.error || 'Unknown error');
          console.error(`  [${platformName}] Failed: ${result.error}`);
        }
      } catch (err) {
        const error = (err as Error).message;
        this.tracker.recordFailure(r2Key, platformName, error);
        results.push({ platform: platformName, success: false, error });
        console.error(`  [${platformName}] Error: ${error}`);
      }

      // Delay between platforms to avoid rate limits
      if (options.delayMs) {
        await sleep(options.delayMs);
      }
    }

    return results;
  }

  /**
   * Bulk syndicate all (or unsyndicated) posts to specified platforms.
   */
  async bulkPublish(options: OrchestratorOptions): Promise<{ total: number; succeeded: number; failed: number }> {
    const allPosts = await this.r2.listAllPosts();
    const batchSize = options.batchSize || 10;
    const delayMs = options.delayMs || 5000;

    let total = 0;
    let succeeded = 0;
    let failed = 0;

    console.log(`Found ${allPosts.length} posts in R2`);

    // Process in batches
    for (let i = 0; i < allPosts.length; i += batchSize) {
      const batch = allPosts.slice(i, i + batchSize);
      console.log(`\nBatch ${Math.floor(i / batchSize) + 1}: processing ${batch.length} posts...`);

      for (const post of batch) {
        total++;
        console.log(`\n[${total}/${allPosts.length}] ${post.key}`);

        try {
          const results = await this.publishPost(post.key, { ...options, delayMs: 1000 });
          const batchSucceeded = results.filter((r) => r.success).length;
          const batchFailed = results.filter((r) => !r.success).length;
          succeeded += batchSucceeded;
          failed += batchFailed;
        } catch (err) {
          console.error(`  Error processing ${post.key}: ${(err as Error).message}`);
          failed++;
        }
      }

      // Delay between batches
      if (i + batchSize < allPosts.length) {
        console.log(`\nWaiting ${delayMs / 1000}s before next batch...`);
        await sleep(delayMs);
      }
    }

    return { total, succeeded, failed };
  }

  /**
   * List all posts from R2.
   */
  async listPosts(): Promise<{ key: string; lastModified?: Date; size?: number }[]> {
    return this.r2.listAllPosts();
  }

  /**
   * Get syndication status for a specific post.
   */
  getPostStatus(r2Key: string) {
    return this.tracker.getPostStatus(r2Key);
  }

  /**
   * Get overall syndication summary.
   */
  getSummary() {
    return this.tracker.getSummary();
  }

  /**
   * Validate which platforms are properly configured.
   */
  async validatePlatforms(platforms: PlatformName[]): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};
    for (const name of platforms) {
      const publisher = this.publishers.get(name);
      results[name] = publisher ? await publisher.validate() : false;
    }
    return results;
  }

  close(): void {
    this.tracker.close();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
