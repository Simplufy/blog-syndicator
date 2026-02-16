import { google } from 'googleapis';
import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type BloggerConfig = PlatformConfig & {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  blogId: string;
};

/**
 * Blogger publisher - uses Google Blogger API v3.
 *
 * Setup:
 * 1. Create a project in Google Cloud Console
 * 2. Enable Blogger API v3
 * 3. Create OAuth 2.0 credentials (Web application type)
 * 4. Generate a refresh token using the OAuth playground or a one-time script
 * 5. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, BLOGGER_BLOG_ID in .env
 */
export class BloggerPublisher extends BasePublisher {
  readonly platformName = 'blogger';

  constructor(config: BloggerConfig) {
    super(config);
  }

  private get bloggerConfig(): BloggerConfig {
    return this.config as BloggerConfig;
  }

  private getAuth() {
    const oauth2Client = new google.auth.OAuth2(
      this.bloggerConfig.clientId,
      this.bloggerConfig.clientSecret,
    );
    oauth2Client.setCredentials({
      refresh_token: this.bloggerConfig.refreshToken,
    });
    return oauth2Client;
  }

  async validate(): Promise<boolean> {
    if (!this.bloggerConfig.blogId || !this.bloggerConfig.refreshToken) {
      return false;
    }

    try {
      const auth = this.getAuth();
      const blogger = google.blogger({ version: 'v3', auth });
      const blog = await blogger.blogs.get({ blogId: this.bloggerConfig.blogId });
      return !!blog.data.id;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const auth = this.getAuth();
      const blogger = google.blogger({ version: 'v3', auth });

      const response = await blogger.posts.insert({
        blogId: this.bloggerConfig.blogId,
        isDraft: true, // Start as draft for review
        requestBody: {
          title: input.title,
          content: input.articleHtml,
        },
      });

      const postUrl = response.data.url;
      if (!postUrl) {
        return this.failure('Blogger returned no URL for the post');
      }

      return this.success(postUrl);
    } catch (err) {
      return this.failure(`Blogger publish failed: ${(err as Error).message}`);
    }
  }
}
