#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig } from './config/platforms';
import { Orchestrator, ALL_PLATFORMS, PlatformName } from './orchestrator';

const program = new Command();

program
  .name('blog-sync')
  .description('Syndicate blog posts from Cloudflare R2 across multiple platforms')
  .version('1.0.0');

function parsePlatforms(platformStr: string): PlatformName[] {
  if (platformStr === 'all') return [...ALL_PLATFORMS];
  const requested = platformStr.split(',').map((s) => s.trim().toLowerCase()) as PlatformName[];
  const invalid = requested.filter((p) => !ALL_PLATFORMS.includes(p));
  if (invalid.length > 0) {
    console.error(`Unknown platform(s): ${invalid.join(', ')}`);
    console.error(`Available: ${ALL_PLATFORMS.join(', ')}`);
    process.exit(1);
  }
  return requested;
}

function parseDelay(delayStr: string): number {
  if (delayStr.endsWith('s')) return parseInt(delayStr) * 1000;
  if (delayStr.endsWith('m')) return parseInt(delayStr) * 60000;
  return parseInt(delayStr);
}

// ─── publish ──────────────────────────────────────────────────────────────────
program
  .command('publish <r2Key>')
  .description('Publish a single blog post to specified platforms')
  .option('-p, --platforms <platforms>', 'Comma-separated platform names or "all"', 'all')
  .option('-d, --delay <delay>', 'Delay between platforms (e.g. "5s", "1m")', '2s')
  .option('--dry-run', 'Preview what would be published without actually publishing')
  .action(async (r2Key: string, opts) => {
    const config = loadConfig();
    const orchestrator = new Orchestrator(config);
    await orchestrator.ensureReady();
    const platforms = parsePlatforms(opts.platforms);

    console.log(`Publishing: ${r2Key}`);
    console.log(`Platforms: ${platforms.join(', ')}`);

    if (opts.dryRun) console.log('(DRY RUN)');

    try {
      const results = await orchestrator.publishPost(r2Key, {
        platforms,
        delayMs: parseDelay(opts.delay),
        dryRun: opts.dryRun,
      });

      console.log('\n--- Results ---');
      for (const r of results) {
        const status = r.success ? 'OK' : 'FAIL';
        console.log(`  [${status}] ${r.platform}: ${r.publishedUrl || r.error}`);
      }

      const succeeded = results.filter((r) => r.success).length;
      console.log(`\n${succeeded}/${results.length} platforms succeeded`);
    } finally {
      orchestrator.close();
    }
  });

// ─── bulk ─────────────────────────────────────────────────────────────────────
program
  .command('bulk')
  .description('Bulk syndicate all posts from R2')
  .option('-p, --platforms <platforms>', 'Comma-separated platform names or "all"', 'all')
  .option('-b, --batch-size <size>', 'Number of posts per batch', '10')
  .option('-d, --delay <delay>', 'Delay between batches (e.g. "30s", "2m")', '30s')
  .option('--dry-run', 'Preview what would be published without actually publishing')
  .action(async (opts) => {
    const config = loadConfig();
    const orchestrator = new Orchestrator(config);
    await orchestrator.ensureReady();
    const platforms = parsePlatforms(opts.platforms);

    console.log(`Bulk syndication starting...`);
    console.log(`Platforms: ${platforms.join(', ')}`);
    console.log(`Batch size: ${opts.batchSize}, Delay: ${opts.delay}`);

    if (opts.dryRun) console.log('(DRY RUN)');

    try {
      const result = await orchestrator.bulkPublish({
        platforms,
        batchSize: parseInt(opts.batchSize),
        delayMs: parseDelay(opts.delay),
        dryRun: opts.dryRun,
      });

      console.log('\n--- Bulk Results ---');
      console.log(`Total: ${result.total}`);
      console.log(`Succeeded: ${result.succeeded}`);
      console.log(`Failed: ${result.failed}`);
    } finally {
      orchestrator.close();
    }
  });

// ─── status ───────────────────────────────────────────────────────────────────
program
  .command('status [r2Key]')
  .description('Check syndication status for a post or show overall summary')
  .action(async (r2Key?: string) => {
    const config = loadConfig();
    const orchestrator = new Orchestrator(config);
    await orchestrator.ensureReady();

    try {
      if (r2Key) {
        const records = orchestrator.getPostStatus(r2Key);
        if (records.length === 0) {
          console.log(`No syndication records for: ${r2Key}`);
          return;
        }

        console.log(`Status for: ${r2Key}\n`);
        for (const r of records) {
          const icon = r.status === 'published' ? '+' : 'x';
          console.log(`  [${icon}] ${r.platform}: ${r.status}`);
          if (r.publishedUrl) console.log(`      URL: ${r.publishedUrl}`);
          if (r.error) console.log(`      Error: ${r.error}`);
        }
      } else {
        const summary = orchestrator.getSummary();
        if (Object.keys(summary).length === 0) {
          console.log('No syndication records yet.');
          return;
        }

        console.log('Syndication Summary:\n');
        for (const [platform, counts] of Object.entries(summary)) {
          console.log(`  ${platform}: ${counts.published} published, ${counts.failed} failed`);
        }
      }
    } finally {
      orchestrator.close();
    }
  });

// ─── list ─────────────────────────────────────────────────────────────────────
program
  .command('list')
  .description('List all blog posts from R2')
  .option('-l, --limit <limit>', 'Max posts to show', '50')
  .action(async (opts) => {
    const config = loadConfig();
    const orchestrator = new Orchestrator(config);
    await orchestrator.ensureReady();

    try {
      const posts = await orchestrator.listPosts();
      const limit = parseInt(opts.limit);
      const shown = posts.slice(0, limit);

      console.log(`${posts.length} total posts in R2 (showing ${shown.length}):\n`);
      for (const post of shown) {
        const date = post.lastModified ? post.lastModified.toISOString().split('T')[0] : 'unknown';
        console.log(`  ${post.key}  (${date})`);
      }

      if (posts.length > limit) {
        console.log(`\n  ... and ${posts.length - limit} more. Use --limit to show more.`);
      }
    } finally {
      orchestrator.close();
    }
  });

// ─── validate ─────────────────────────────────────────────────────────────────
program
  .command('validate')
  .description('Validate platform credentials and configuration')
  .option('-p, --platforms <platforms>', 'Comma-separated platform names or "all"', 'all')
  .action(async (opts) => {
    const config = loadConfig();
    const orchestrator = new Orchestrator(config);
    await orchestrator.ensureReady();
    const platforms = parsePlatforms(opts.platforms);

    console.log('Validating platform credentials...\n');

    try {
      const results = await orchestrator.validatePlatforms(platforms);
      for (const [platform, valid] of Object.entries(results)) {
        const icon = valid ? 'OK' : 'MISSING';
        console.log(`  [${icon}] ${platform}`);
      }
    } finally {
      orchestrator.close();
    }
  });

program.parse();
