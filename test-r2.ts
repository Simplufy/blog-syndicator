import { R2Client } from './src/core/r2-client';
import dotenv from 'dotenv';
dotenv.config();

async function main() {
  const client = new R2Client({
    accountId: process.env.R2_ACCOUNT_ID!,
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    bucketName: process.env.R2_BUCKET_NAME!,
  });

  console.log('Connecting to R2 bucket:', process.env.R2_BUCKET_NAME);

  // First try with no prefix to see what's in the bucket
  const result = await client.listPosts('', 30);
  console.log('Found', result.posts.length, 'HTML files in first page');
  console.log('Has more pages:', !!result.nextToken);
  console.log('\nFirst keys:');
  for (const p of result.posts) {
    console.log(' ', p.key, `(${p.size || 0} bytes)`);
  }

  // If no HTML found, list raw objects to see structure
  if (result.posts.length === 0) {
    console.log('\nNo .html files found. Listing raw objects to inspect bucket structure...');
    const { S3Client, ListObjectsV2Command } = await import('@aws-sdk/client-s3');
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
    const raw = await s3.send(new ListObjectsV2Command({
      Bucket: process.env.R2_BUCKET_NAME!,
      MaxKeys: 30,
    }));
    console.log('Total raw objects:', raw.KeyCount);
    for (const obj of raw.Contents || []) {
      console.log(' ', obj.Key);
    }
  }
}

main().catch(e => console.error('Error:', e.message));
