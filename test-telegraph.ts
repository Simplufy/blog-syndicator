import dotenv from 'dotenv';
dotenv.config();

import { R2Client } from './src/core/r2-client';
import { extractKeyword } from './src/core/keyword-extractor';
import { extractTitle, extractExcerpt, cleanHtmlForPublishing, htmlToTelegraphNodes } from './src/core/content-transformer';
import { injectLinks } from './src/core/link-injector';
import { TelegraphPublisher } from './src/publishers/telegraph';

async function main() {
  // 1. Fetch a post from R2
  const client = new R2Client({
    accountId: process.env.R2_ACCOUNT_ID!,
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    bucketName: process.env.R2_BUCKET_NAME!,
  });

  const testKey = '1959-chrysler-imperial/index.html';
  console.log(`Fetching post: ${testKey}`);
  const post = await client.getPost(testKey);
  console.log(`Got ${post.html.length} bytes of HTML`);

  // 2. Extract keyword and build backlink
  const { keyword, canonicalUrl } = extractKeyword(testKey, process.env.R2_PUBLIC_URL);
  console.log(`Keyword: "${keyword}"`);
  console.log(`Canonical URL: ${canonicalUrl}`);

  // 3. Clean HTML and inject backlink
  const title = extractTitle(post.html);
  const excerpt = extractExcerpt(post.html);
  console.log(`Title: "${title}"`);
  console.log(`Excerpt: "${excerpt.substring(0, 100)}..."`);

  const cleanHtml = cleanHtmlForPublishing(post.html);
  const articleHtml = injectLinks(cleanHtml, { keyword, targetUrl: canonicalUrl });
  console.log(`Backlink injected for "${keyword}"`);

  // 4. Publish to Telegraph
  const publisher = new TelegraphPublisher({ enabled: true });
  console.log('\nPublishing to Telegra.ph...');

  const result = await publisher.publish({
    key: testKey,
    html: post.html,
    articleHtml,
    title,
    excerpt,
    keyword,
    canonicalUrl,
  });

  if (result.success) {
    console.log(`\nSUCCESS! Published at: ${result.publishedUrl}`);
  } else {
    console.log(`\nFAILED: ${result.error}`);
  }
}

main().catch(e => console.error('Error:', e.message));
