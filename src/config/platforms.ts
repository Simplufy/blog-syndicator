import dotenv from 'dotenv';
dotenv.config();

export interface PlatformConfig {
  enabled: boolean;
  [key: string]: unknown;
}

export interface Config {
  r2: {
    accountId: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
    publicUrl: string;
  };
  platforms: {
    telegraph: PlatformConfig;
    medium: PlatformConfig & { token: string };
    blogger: PlatformConfig & {
      clientId: string;
      clientSecret: string;
      refreshToken: string;
      blogId: string;
    };
    livejournal: PlatformConfig & { username: string; password: string };
    linkedin: PlatformConfig & {
      clientId: string;
      clientSecret: string;
      accessToken: string;
      personUrn: string;
    };
    steemit: PlatformConfig & { username: string; postingKey: string };
    issuu: PlatformConfig & { apiToken: string };
    scribd: PlatformConfig & { apiKey: string };
    substack: PlatformConfig & {
      email: string;
      password: string;
      publicationUrl: string;
    };
    quora: PlatformConfig & {
      email: string;
      password: string;
      spaceUrl: string;
    };
  };
}

function env(key: string, fallback = ''): string {
  return process.env[key] || fallback;
}

export function loadConfig(): Config {
  return {
    r2: {
      accountId: env('R2_ACCOUNT_ID'),
      accessKeyId: env('R2_ACCESS_KEY_ID'),
      secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
      bucketName: env('R2_BUCKET_NAME'),
      publicUrl: env('R2_PUBLIC_URL', 'https://automonitor.io'),
    },
    platforms: {
      telegraph: { enabled: true },
      medium: {
        enabled: !!env('MEDIUM_TOKEN'),
        token: env('MEDIUM_TOKEN'),
      },
      blogger: {
        enabled: !!env('BLOGGER_BLOG_ID'),
        clientId: env('GOOGLE_CLIENT_ID'),
        clientSecret: env('GOOGLE_CLIENT_SECRET'),
        refreshToken: env('GOOGLE_REFRESH_TOKEN'),
        blogId: env('BLOGGER_BLOG_ID'),
      },
      livejournal: {
        enabled: !!env('LIVEJOURNAL_USERNAME'),
        username: env('LIVEJOURNAL_USERNAME'),
        password: env('LIVEJOURNAL_PASSWORD'),
      },
      linkedin: {
        enabled: !!env('LINKEDIN_ACCESS_TOKEN'),
        clientId: env('LINKEDIN_CLIENT_ID'),
        clientSecret: env('LINKEDIN_CLIENT_SECRET'),
        accessToken: env('LINKEDIN_ACCESS_TOKEN'),
        personUrn: env('LINKEDIN_PERSON_URN'),
      },
      steemit: {
        enabled: !!env('STEEMIT_POSTING_KEY'),
        username: env('STEEMIT_USERNAME'),
        postingKey: env('STEEMIT_POSTING_KEY'),
      },
      issuu: {
        enabled: !!env('ISSUU_API_TOKEN'),
        apiToken: env('ISSUU_API_TOKEN'),
      },
      scribd: {
        enabled: !!env('SCRIBD_API_KEY'),
        apiKey: env('SCRIBD_API_KEY'),
      },
      substack: {
        enabled: !!env('SUBSTACK_EMAIL'),
        email: env('SUBSTACK_EMAIL'),
        password: env('SUBSTACK_PASSWORD'),
        publicationUrl: env('SUBSTACK_PUBLICATION_URL'),
      },
      quora: {
        enabled: !!env('QUORA_EMAIL'),
        email: env('QUORA_EMAIL'),
        password: env('QUORA_PASSWORD'),
        spaceUrl: env('QUORA_SPACE_URL'),
      },
    },
  };
}
