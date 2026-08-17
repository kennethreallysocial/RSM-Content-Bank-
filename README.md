# RSM Content Bank

A Vercel-ready shared content-bank prototype for Really Social. It can search a curated food-trend dataset, filter TikTok and Instagram ideas, save posts from links, organize them into collections and tags, display engagement fields, and play supported posts in an embedded preview.

The interface follows the Really Social brand direction: near-black, white, lavender `#A179F2`, and Space Grotesk typography.

## What this first version does

- Search and filter a simulated/cached food-trend dataset.
- Add a public TikTok or Instagram post by URL.
- Detect the platform and create an official player/embed URL when the post format supports it.
- Read TikTok public oEmbed metadata when TikTok makes it available.
- Read Instagram public page metadata on a best-effort basis.
- Accept a screenshot thumbnail and visible metrics when a platform hides them.
- Refresh post details, prevent duplicate URLs and delete saved links.
- Require no TikTok or Instagram login and store no social-account tokens.
- Store only the post link, preview metadata, tags, collection and metrics—not the video file.
- Save in the current browser for free with no setup.
- Optionally use Supabase for shared team storage.
- Work on desktop, tablet and mobile.

## Deploy to Vercel

1. Create a new GitHub repository.
2. Upload the contents of this folder to the repository root.
3. In Vercel, choose **Add New → Project**, import the repository and deploy it.
4. No environment variables are required for the browser-only version.

Vercel should detect Next.js automatically. The build command is `npm run build` and the output settings can stay at their defaults.

## Free storage choices

| Mode | Setup | Shared with team? | Best use |
|---|---|---:|---|
| Browser storage | None | No | Testing the app on one browser/device |
| Supabase | Free project + 2 environment variables | Yes | The first shared team workspace |

This project deliberately stores metadata rather than copied video files. The player loads the original post from TikTok or Instagram, so storage use stays very small and the publisher remains the source of the media. If a post is deleted, made private, region-blocked or embedding is disabled, its preview may stop playing; the original URL remains in the bank.

## Enable shared Supabase storage

1. Create a Supabase project.
2. Open its SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql).
3. Copy `.env.example` to `.env.local` for local development.
4. Add these values locally and in **Vercel → Project Settings → Environment Variables**:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

The SQL file includes open anonymous policies so the prototype works without a login. This is appropriate only for a private/internal prototype. Before making the app public, add Supabase Auth and workspace-based row-level security.

If you already ran an older copy of the SQL, run `supabase/schema.sql` again so the prototype delete policy is added.

## Thumbnails, account names and metrics

- TikTok’s official oEmbed response can provide the post title, author and thumbnail. It does not include a live view count.
- Instagram preview metadata is scanned from the public post page. Instagram may return a login page, block automated requests, or omit the image/account; in that case, upload a screenshot and optionally type the creator handle.
- Views, likes and comments are saved only when the public page exposes them or a teammate enters the visible values. The app shows **Not available** instead of inventing zeroes.
- Engagement is calculated as `(likes + comments) / views × 100`.
- The RSM Trend Score is a transparent 0–100 internal heuristic based on reach and engagement. It is not an official TikTok or Instagram metric.
- **Refresh details** checks the public post again. **Delete** removes the saved record from browser storage and Supabase when shared storage is enabled.

A public post can be viewed by a person but still withhold metadata from a server. Browser security also prevents the app from automatically taking a pixel-perfect screenshot of a cross-origin Instagram or TikTok player, which is why the screenshot upload is the reliable fallback.

## How trend search works without account access

RSM Content Bank deliberately does not connect to TikTok or Instagram accounts. It never requests a social password, access token or permission to post. The search box searches the curated trend records and links already in the app, while **Add link** scans a public post and saves its preview metadata.

There is currently no unrestricted, reliable official free API that lets a commercial website search all trending TikTok and Instagram videos:

- [TikTok Display API](https://developers.tiktok.com/doc/display-api-get-started) lists videos from a user who authorizes an app; it is not a platform-wide trend API.
- [TikTok Research Tools](https://developers.tiktok.com/products/research-api/) are limited to qualifying independent, academic and nonprofit research rather than ordinary commercial trend monitoring.
- [TikTok Creative Center](https://ads.tiktok.com/business/creativecenter/hashtag/ranking) is a useful free public place to review trending hashtags manually, but TikTok does not present it as a general public API for this app.
- Instagram’s official platform APIs focus on supported professional-account data and approved business workflows, not an unrestricted Explore/Reels trend feed.

The practical free workflow is to curate public trend links from TikTok Creative Center, Instagram and research results, then add those URLs to the bank. A licensed social-listening provider can be added later if automatic platform-wide discovery becomes important. Avoid unofficial scraping APIs for a production team workspace because they can break without warning and may conflict with platform rules.

## Refresh behavior

The app shows cached bank content immediately, filters those records when a user searches and scans fresh public metadata whenever a link is added. It does not silently access either social platform or poll an account in the background.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project structure

```text
app/
  api/preview/route.ts   Safe TikTok oEmbed + best-effort Instagram metadata
  globals.css            Really Social visual system and responsive layout
  layout.tsx             Page metadata, favicon and brand font
  page.tsx               Content-bank interface and interactions
lib/
  video-store.ts         Browser storage + optional Supabase REST storage
public/
  favicon.svg
supabase/
  schema.sql             Shared metadata table and prototype RLS policies
```

## Environment variables

The only optional variables are the Supabase URL and anon key used for shared storage. The project contains no TikTok or Instagram credentials.
