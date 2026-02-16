# Blog Syndicator - Implementation Plan

## Overview
TypeScript/Node.js system to syndicate ~3000 HTML blog posts from Cloudflare R2 across 10 platforms, injecting anchor-text backlinks using the URL path as the target keyword.

## Architecture

```
src/
├── core/
│   ├── r2-client.ts          # Fetch HTML posts from R2
│   ├── content-transformer.ts # HTML → Markdown/PDF/Telegraph nodes
│   ├── link-injector.ts       # Inject anchor-text backlinks by keyword
│   ├── keyword-extractor.ts   # Extract keyword from URL path extension
│   └── state-tracker.ts       # SQLite: track what's published where
├── publishers/
│   ├── base-publisher.ts      # Abstract publisher interface
│   ├── telegraph.ts           # Tier 1 - No auth, simplest API
│   ├── medium.ts              # Tier 1 - Integration token
│   ├── blogger.ts             # Tier 1 - Google OAuth
│   ├── livejournal.ts         # Tier 1 - XML-RPC
│   ├── linkedin.ts            # Tier 2 - OAuth 2.0
│   ├── steemit.ts             # Tier 2 - Blockchain posting key
│   ├── issuu.ts               # Tier 2 - PDF upload API
│   ├── scribd.ts              # Tier 2 - PDF upload API
│   ├── substack.ts            # Tier 3 - Browser automation
│   └── quora.ts               # Tier 3 - Browser automation
├── config/
│   └── platforms.ts           # Platform credentials + settings
├── cli.ts                     # CLI entry point
└── orchestrator.ts            # Coordinate multi-platform publishing
```

## Keyword & Backlink Strategy
- URL: `automonitor.io/blog/porsche/911-gt3-rs/` → keyword: **"Porsche 911 GT3 RS"**
- Extract from path segments, convert hyphens to spaces, title-case
- Inject `<a href="https://automonitor.io/blog/porsche/911-gt3-rs/">Porsche 911 GT3 RS</a>` into content
- First natural occurrence in body text gets linked
- Fallback: append a "Originally published on AutoMonitor" CTA block with anchor link

## Build Order (10 phases)

### Phase 0: Project scaffolding + Core modules
- npm init, tsconfig, eslint, dependencies
- R2 client (list objects, fetch HTML)
- Content transformer (HTML→Markdown, HTML→PDF via Puppeteer, HTML→Telegraph nodes)
- Link injector (parse keyword from URL, find + wrap occurrences)
- Keyword extractor
- State tracker (SQLite via better-sqlite3)
- Base publisher interface

### Phase 1: Telegra.ph
- **API**: `https://api.telegra.ph/createPage` - REST, no auth required
- **Format**: Telegraph node array (parsed from HTML)
- **Simplest possible first publisher to validate the full pipeline**

### Phase 2: Medium
- **API**: `POST /v1/users/{userId}/posts` - REST
- **Auth**: Integration token (from medium.com/me/settings)
- **Format**: HTML content with `contentFormat: "html"`

### Phase 3: Blogger
- **API**: Google Blogger API v3
- **Auth**: Google OAuth 2.0 service account or OAuth consent
- **Format**: HTML body

### Phase 4: LiveJournal
- **API**: XML-RPC (`www.livejournal.com/interface/xmlrpc`)
- **Auth**: Username + password (or challenge-response)
- **Format**: HTML

### Phase 5: LinkedIn Articles
- **API**: LinkedIn Marketing/Posts API
- **Auth**: OAuth 2.0 (3-legged)
- **Format**: HTML article body
- **Note**: Requires LinkedIn app approval for `w_member_social` scope

### Phase 6: Steemit
- **API**: Steem blockchain via `dsteem` library
- **Auth**: Posting private key
- **Format**: Markdown (convert from HTML)

### Phase 7: Issuu
- **API**: Issuu API v2
- **Auth**: API token
- **Format**: PDF upload (generate from HTML via Puppeteer)

### Phase 8: Scribd
- **API**: Scribd API / upload endpoint
- **Auth**: API key
- **Format**: PDF upload

### Phase 9: Substack
- **No public API** → Playwright browser automation
- **Auth**: Session cookie / login flow
- **Format**: HTML paste into editor

### Phase 10: Quora Spaces
- **No public API** → Playwright browser automation
- **Auth**: Session cookie / login flow
- **Format**: HTML paste into editor

## Key Dependencies
- `@aws-sdk/client-s3` - R2 access (S3-compatible)
- `cheerio` - HTML parsing & link injection
- `turndown` - HTML → Markdown
- `better-sqlite3` - State tracking
- `puppeteer` - PDF generation for Issuu/Scribd
- `playwright` - Browser automation for Substack/Quora
- `dsteem` - Steemit blockchain
- `xmlrpc` - LiveJournal
- `googleapis` - Blogger
- `commander` - CLI

## CLI Interface
```bash
# Syndicate a single post to all platforms
npx blog-sync publish "blog/porsche/911-gt3-rs/index.html" --platforms all

# Syndicate to specific platforms
npx blog-sync publish "blog/porsche/911-gt3-rs/index.html" --platforms medium,telegraph

# Bulk syndicate all posts
npx blog-sync bulk --platforms medium --batch-size 10 --delay 30s

# Check syndication status
npx blog-sync status --post "blog/porsche/911-gt3-rs/index.html"

# List all posts from R2
npx blog-sync list
```
