import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

const LINKEDIN_API = 'https://api.linkedin.com/v2';

type LinkedInConfig = PlatformConfig & {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  personUrn: string;
};

/**
 * LinkedIn Articles publisher - uses LinkedIn API v2.
 *
 * Setup:
 * 1. Create a LinkedIn App at https://www.linkedin.com/developers/apps
 * 2. Request w_member_social scope
 * 3. Generate an access token via OAuth 2.0 flow
 * 4. Set LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET, LINKEDIN_ACCESS_TOKEN, LINKEDIN_PERSON_URN in .env
 *
 * Note: LinkedIn articles (long-form posts) use the articles API.
 * Access tokens expire - you'll need to refresh them periodically.
 */
export class LinkedInPublisher extends BasePublisher {
  readonly platformName = 'linkedin';

  constructor(config: LinkedInConfig) {
    super(config);
  }

  private get liConfig(): LinkedInConfig {
    return this.config as LinkedInConfig;
  }

  async validate(): Promise<boolean> {
    if (!this.liConfig.accessToken || !this.liConfig.personUrn) return false;

    try {
      const response = await fetch(`${LINKEDIN_API}/me`, {
        headers: { 'Authorization': `Bearer ${this.liConfig.accessToken}` },
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // LinkedIn articles use the articles API endpoint
      // First, create the article
      const articleData = {
        author: this.liConfig.personUrn,
        lifecycleState: 'DRAFT',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: {
              text: input.excerpt,
            },
            shareMediaCategory: 'ARTICLE',
            media: [
              {
                status: 'READY',
                description: {
                  text: input.excerpt,
                },
                originalUrl: input.canonicalUrl,
                title: {
                  text: input.title,
                },
              },
            ],
          },
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
        },
      };

      const response = await fetch(`${LINKEDIN_API}/ugcPosts`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.liConfig.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify(articleData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return this.failure(`LinkedIn API ${response.status}: ${errorText}`);
      }

      // LinkedIn returns the post ID in the x-restli-id header
      const postId = response.headers.get('x-restli-id') || '';
      const postUrl = `https://www.linkedin.com/feed/update/${postId}`;

      return this.success(postUrl);
    } catch (err) {
      return this.failure(`LinkedIn publish failed: ${(err as Error).message}`);
    }
  }
}
