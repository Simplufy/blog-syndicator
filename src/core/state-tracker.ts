import Database from 'better-sqlite3';
import path from 'path';

export interface SyndicationRecord {
  id?: number;
  postKey: string;
  platform: string;
  publishedUrl: string;
  publishedAt: string;
  status: 'published' | 'failed' | 'pending';
  error?: string;
}

export class StateTracker {
  private db: Database.Database;

  constructor(dbPath?: string) {
    const resolvedPath = dbPath || path.join(process.cwd(), 'syndication.db');
    this.db = new Database(resolvedPath);
    this.init();
  }

  private init(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS syndications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_key TEXT NOT NULL,
        platform TEXT NOT NULL,
        published_url TEXT DEFAULT '',
        published_at TEXT DEFAULT '',
        status TEXT DEFAULT 'pending',
        error TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now')),
        UNIQUE(post_key, platform)
      )
    `);
  }

  /**
   * Record a successful syndication.
   */
  recordSuccess(postKey: string, platform: string, publishedUrl: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO syndications (post_key, platform, published_url, published_at, status)
      VALUES (?, ?, ?, datetime('now'), 'published')
      ON CONFLICT(post_key, platform) DO UPDATE SET
        published_url = excluded.published_url,
        published_at = datetime('now'),
        status = 'published',
        error = ''
    `);
    stmt.run(postKey, platform, publishedUrl);
  }

  /**
   * Record a failed syndication attempt.
   */
  recordFailure(postKey: string, platform: string, error: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO syndications (post_key, platform, status, error, published_at)
      VALUES (?, ?, 'failed', ?, datetime('now'))
      ON CONFLICT(post_key, platform) DO UPDATE SET
        status = 'failed',
        error = excluded.error,
        published_at = datetime('now')
    `);
    stmt.run(postKey, platform, error);
  }

  /**
   * Check if a post has been syndicated to a given platform.
   */
  isPublished(postKey: string, platform: string): boolean {
    const row = this.db.prepare(
      `SELECT status FROM syndications WHERE post_key = ? AND platform = ?`
    ).get(postKey, platform) as { status: string } | undefined;
    return row?.status === 'published';
  }

  /**
   * Get all syndication records for a post.
   */
  getPostStatus(postKey: string): SyndicationRecord[] {
    return this.db.prepare(
      `SELECT * FROM syndications WHERE post_key = ? ORDER BY platform`
    ).all(postKey) as SyndicationRecord[];
  }

  /**
   * Get all posts that haven't been syndicated to a specific platform.
   */
  getUnsyndicated(platform: string, allKeys: string[]): string[] {
    const published = new Set(
      (this.db.prepare(
        `SELECT post_key FROM syndications WHERE platform = ? AND status = 'published'`
      ).all(platform) as { post_key: string }[]).map((r) => r.post_key)
    );
    return allKeys.filter((key) => !published.has(key));
  }

  /**
   * Get summary counts per platform.
   */
  getSummary(): Record<string, { published: number; failed: number }> {
    const rows = this.db.prepare(`
      SELECT platform, status, COUNT(*) as count
      FROM syndications
      GROUP BY platform, status
    `).all() as { platform: string; status: string; count: number }[];

    const summary: Record<string, { published: number; failed: number }> = {};
    for (const row of rows) {
      if (!summary[row.platform]) summary[row.platform] = { published: 0, failed: 0 };
      if (row.status === 'published') summary[row.platform].published = row.count;
      if (row.status === 'failed') summary[row.platform].failed = row.count;
    }
    return summary;
  }

  close(): void {
    this.db.close();
  }
}
