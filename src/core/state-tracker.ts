import initSqlJs from 'sql.js';
import fs from 'fs';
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
  private db!: any;
  private dbPath: string;
  private ready: Promise<void>;

  constructor(dbPath?: string) {
    this.dbPath = dbPath || path.join(process.cwd(), 'syndication.db');
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    const SQL = await initSqlJs();

    // Load existing DB file if it exists
    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
    }

    this.db.run(`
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
    this.save();
  }

  private save(): void {
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  async ensureReady(): Promise<void> {
    await this.ready;
  }

  recordSuccess(postKey: string, platform: string, publishedUrl: string): void {
    this.db.run(`
      INSERT INTO syndications (post_key, platform, published_url, published_at, status)
      VALUES (?, ?, ?, datetime('now'), 'published')
      ON CONFLICT(post_key, platform) DO UPDATE SET
        published_url = excluded.published_url,
        published_at = datetime('now'),
        status = 'published',
        error = ''
    `, [postKey, platform, publishedUrl]);
    this.save();
  }

  recordFailure(postKey: string, platform: string, error: string): void {
    this.db.run(`
      INSERT INTO syndications (post_key, platform, status, error, published_at)
      VALUES (?, ?, 'failed', ?, datetime('now'))
      ON CONFLICT(post_key, platform) DO UPDATE SET
        status = 'failed',
        error = excluded.error,
        published_at = datetime('now')
    `, [postKey, platform, error]);
    this.save();
  }

  isPublished(postKey: string, platform: string): boolean {
    const result = this.db.exec(
      `SELECT status FROM syndications WHERE post_key = ? AND platform = ?`,
      [postKey, platform]
    );
    if (result.length === 0 || result[0].values.length === 0) return false;
    return result[0].values[0][0] === 'published';
  }

  getPostStatus(postKey: string): SyndicationRecord[] {
    const result = this.db.exec(
      `SELECT * FROM syndications WHERE post_key = ? ORDER BY platform`,
      [postKey]
    );
    if (result.length === 0) return [];
    return result[0].values.map((row: any[]) => ({
      id: row[0] as number,
      postKey: row[1] as string,
      platform: row[2] as string,
      publishedUrl: row[3] as string,
      publishedAt: row[4] as string,
      status: row[5] as 'published' | 'failed' | 'pending',
      error: row[6] as string,
    }));
  }

  getUnsyndicated(platform: string, allKeys: string[]): string[] {
    const result = this.db.exec(
      `SELECT post_key FROM syndications WHERE platform = ? AND status = 'published'`,
      [platform]
    );
    const published = new Set(
      result.length > 0 ? result[0].values.map((r: any[]) => r[0] as string) : []
    );
    return allKeys.filter((key) => !published.has(key));
  }

  getSummary(): Record<string, { published: number; failed: number }> {
    const result = this.db.exec(`
      SELECT platform, status, COUNT(*) as count
      FROM syndications
      GROUP BY platform, status
    `);

    const summary: Record<string, { published: number; failed: number }> = {};
    if (result.length === 0) return summary;

    for (const row of result[0].values) {
      const platform = row[0] as string;
      const status = row[1] as string;
      const count = row[2] as number;
      if (!summary[platform]) summary[platform] = { published: 0, failed: 0 };
      if (status === 'published') summary[platform].published = count;
      if (status === 'failed') summary[platform].failed = count;
    }
    return summary;
  }

  close(): void {
    this.save();
    this.db.close();
  }
}
