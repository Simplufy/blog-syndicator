import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type MediumConfig = PlatformConfig & { sid: string; uid: string };

/**
 * Medium publisher — uses Medium's internal API with session cookie.
 * Medium deprecated their public API in 2023.
 *
 * Setup:
 * 1. Log into medium.com in your browser
 * 2. Open DevTools → Application → Cookies → medium.com
 * 3. Copy the "sid" cookie value → set as MEDIUM_SID in .env
 * 4. Copy the "uid" cookie value → set as MEDIUM_UID in .env
 */
export class MediumPublisher extends BasePublisher {
  readonly platformName = 'medium';

  constructor(config: MediumConfig) {
    super(config);
  }

  private get mediumConfig(): MediumConfig {
    return this.config as MediumConfig;
  }

  async validate(): Promise<boolean> {
    if (!this.mediumConfig.sid || !this.mediumConfig.uid) return false;

    try {
      const response = await fetch('https://medium.com/me', {
        headers: this.headers(),
        redirect: 'manual',
      });
      // A valid session redirects to your profile (302), invalid goes to login
      return response.status === 302 || response.status === 200;
    } catch {
      return false;
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      // Step 1: Create a draft post via Medium's internal GraphQL API
      const response = await fetch('https://medium.com/_/graphql', {
        method: 'POST',
        headers: {
          ...this.headers(),
          'Content-Type': 'application/json',
          'graphql-operation': 'createDraft',
        },
        body: JSON.stringify([{
          operationName: 'createDraft',
          variables: {
            title: input.title,
            content: {
              markdown: '',
            },
          },
          query: `mutation createDraft($title: String!, $content: CreateDraftContentInput) {
            createDraft(title: $title, content: $content) {
              ... on Draft {
                id
                title
              }
            }
          }`,
        }]),
      });

      if (!response.ok) {
        // Fallback: try the older REST-style internal endpoint
        return this.publishViaRestApi(input);
      }

      const data = await response.json() as any;
      const draftId = data?.[0]?.data?.createDraft?.id;

      if (!draftId) {
        // Fallback to REST approach
        return this.publishViaRestApi(input);
      }

      // Step 2: Update the draft with full HTML content
      await fetch('https://medium.com/_/graphql', {
        method: 'POST',
        headers: {
          ...this.headers(),
          'Content-Type': 'application/json',
          'graphql-operation': 'updateDraft',
        },
        body: JSON.stringify([{
          operationName: 'updateDraft',
          variables: {
            draftId,
            content: {
              bodyModel: this.buildBodyModel(input),
            },
            canonicalUrl: input.canonicalUrl,
            tags: this.buildTags(input.keyword),
          },
          query: `mutation updateDraft($draftId: ID!, $content: UpdateDraftContentInput, $canonicalUrl: String, $tags: [TagInput!]) {
            updateDraft(id: $draftId, content: $content, canonicalUrl: $canonicalUrl, tags: $tags) {
              ... on Draft {
                id
              }
            }
          }`,
        }]),
      });

      const draftUrl = `https://medium.com/p/${draftId}/edit`;
      return this.success(draftUrl);
    } catch (err) {
      return this.failure(`Medium publish failed: ${(err as Error).message}`);
    }
  }

  /**
   * Fallback: use Medium's older internal REST endpoint to create a post.
   */
  private async publishViaRestApi(input: PublishInput): Promise<PublishResult> {
    const response = await fetch('https://medium.com/_/api/posts', {
      method: 'POST',
      headers: {
        ...this.headers(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: input.title,
        contentFormat: 'html',
        content: `<h1>${escapeHtml(input.title)}</h1>${input.articleHtml}`,
        canonicalUrl: input.canonicalUrl,
        tags: this.buildTags(input.keyword).map((t: any) => t.tag || t),
        publishStatus: 'draft',
      }),
    });

    // Medium prefixes JSON responses with ])}while(1);</x> for security
    const text = await response.text();
    const jsonStr = text.replace(/^[^\{]*/, '');

    if (!response.ok) {
      return this.failure(`Medium REST API ${response.status}: ${jsonStr.substring(0, 200)}`);
    }

    try {
      const data = JSON.parse(jsonStr);
      const postId = data?.payload?.value?.id || data?.payload?.post?.id;
      const url = postId
        ? `https://medium.com/p/${postId}/edit`
        : 'https://medium.com/me/stories/drafts';
      return this.success(url);
    } catch {
      return this.success('https://medium.com/me/stories/drafts');
    }
  }

  private headers(): Record<string, string> {
    return {
      'Cookie': `sid=${this.mediumConfig.sid}; uid=${this.mediumConfig.uid}`,
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    };
  }

  private buildTags(keyword: string): { tag: string }[] {
    const words = keyword.toLowerCase().split(/\s+/);
    const tags = [keyword, ...words, 'automotive', 'cars'];
    const unique = [...new Set(tags)].slice(0, 5);
    return unique.map((t) => ({ tag: t }));
  }

  private buildBodyModel(input: PublishInput): any {
    // Simplified body model — Medium accepts HTML in their content field
    return {
      paragraphs: [
        { type: 3, text: input.title }, // H3 = title
        { type: 1, text: input.excerpt }, // P = paragraph
      ],
    };
  }
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
