import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  ListObjectsV2CommandOutput,
} from '@aws-sdk/client-s3';

export interface BlogPost {
  key: string;
  html: string;
  lastModified?: Date;
  size?: number;
}

export interface R2ListResult {
  posts: { key: string; lastModified?: Date; size?: number }[];
  nextToken?: string;
}

export class R2Client {
  private client: S3Client;
  private bucketName: string;

  constructor(config: {
    accountId: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
  }) {
    this.bucketName = config.bucketName;
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  /**
   * List blog post keys from R2, with optional prefix filter and pagination.
   */
  async listPosts(prefix = 'blog/', maxKeys = 1000, continuationToken?: string): Promise<R2ListResult> {
    const command = new ListObjectsV2Command({
      Bucket: this.bucketName,
      Prefix: prefix,
      MaxKeys: maxKeys,
      ContinuationToken: continuationToken,
    });

    const response: ListObjectsV2CommandOutput = await this.client.send(command);

    const posts = (response.Contents || [])
      .filter((obj) => obj.Key && obj.Key.endsWith('.html'))
      .map((obj) => ({
        key: obj.Key!,
        lastModified: obj.LastModified,
        size: obj.Size,
      }));

    return {
      posts,
      nextToken: response.NextContinuationToken,
    };
  }

  /**
   * List ALL blog posts (handles pagination automatically).
   */
  async listAllPosts(prefix = 'blog/'): Promise<R2ListResult['posts']> {
    const allPosts: R2ListResult['posts'] = [];
    let nextToken: string | undefined;

    do {
      const result = await this.listPosts(prefix, 1000, nextToken);
      allPosts.push(...result.posts);
      nextToken = result.nextToken;
    } while (nextToken);

    return allPosts;
  }

  /**
   * Fetch a single blog post's HTML content from R2.
   */
  async getPost(key: string): Promise<BlogPost> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    const response = await this.client.send(command);
    const html = await response.Body!.transformToString('utf-8');

    return {
      key,
      html,
      lastModified: response.LastModified,
      size: response.ContentLength,
    };
  }
}
