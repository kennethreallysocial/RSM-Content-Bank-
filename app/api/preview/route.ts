import { NextResponse } from "next/server";

type Platform = "TikTok" | "Instagram";

function isHost(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

function inspectSocialUrl(rawUrl: string) {
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase();

  if (isHost(host, "tiktok.com")) {
    const postId = parsed.pathname.match(/\/video\/(\d+)/)?.[1];
    const username = parsed.pathname.match(/\/@([^/]+)/)?.[1];
    return {
      platform: "TikTok" as Platform,
      postId,
      handle: username ? `@${username}` : "@savedfromlink",
      embedUrl: postId
        ? `https://www.tiktok.com/player/v1/${postId}?autoplay=1&music_info=1&description=1`
        : undefined,
    };
  }

  if (isHost(host, "instagram.com")) {
    const match = parsed.pathname.match(/\/(reel|reels|p)\/([^/?#]+)/);
    const postId = match?.[2];
    const type = match?.[1] === "p" ? "p" : "reel";
    return {
      platform: "Instagram" as Platform,
      postId,
      handle: "@savedfromlink",
      embedUrl: postId ? `https://www.instagram.com/${type}/${postId}/embed/` : undefined,
    };
  }

  throw new Error("Use a TikTok or Instagram post link");
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}

function readMeta(html: string, key: string) {
  const tags = html.match(/<meta\s+[^>]*>/gi) || [];
  for (const tag of tags) {
    const property = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    if (property?.toLowerCase() !== key.toLowerCase()) continue;
    const content = tag.match(/content=["']([^"']*)["']/i)?.[1];
    if (content) return decodeHtml(content);
  }
  return undefined;
}

function parseCount(text: string | undefined, label: "views" | "likes" | "comments") {
  if (!text) return undefined;
  const patterns = [
    new RegExp(`([0-9][0-9,.]*\\s*[KMB]?)\\s+${label}`, "i"),
    new RegExp(`${label}[^0-9]{0,12}([0-9][0-9,.]*\\s*[KMB]?)`, "i"),
  ];
  const raw = patterns.map((pattern) => text.match(pattern)?.[1]).find(Boolean);
  if (!raw) return undefined;
  const normalized = raw.toLowerCase().replace(/,/g, "").replace(/\s/g, "");
  const match = normalized.match(/^([0-9]*\.?[0-9]+)([kmb])?$/);
  if (!match) return undefined;
  const multiplier = match[2] === "k" ? 1_000 : match[2] === "m" ? 1_000_000 : match[2] === "b" ? 1_000_000_000 : 1;
  return Math.round(Number(match[1]) * multiplier);
}

function instagramIdentity(title?: string, description?: string) {
  const combined = `${title || ""} ${description || ""}`;
  const handle = combined.match(/@([a-zA-Z0-9._]+)/)?.[1]
    || combined.match(/(?:-|by)\s+([a-zA-Z0-9._]+)\s+on Instagram/i)?.[1];
  const creator = title?.match(/^(.+?)\s*\(@[a-zA-Z0-9._]+\)/)?.[1]
    || description?.match(/-\s*(.+?)\s*\(@[a-zA-Z0-9._]+\)\s+on Instagram/i)?.[1]
    || handle;
  return { creator: creator?.trim(), handle: handle ? `@${handle}` : undefined };
}

async function fetchInstagramMetadata(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RSMContentBank/1.0; +https://www.reallysocial.media/)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.8",
      },
    });
    if (!response.ok) return {};
    const html = await response.text();
    const title = readMeta(html, "og:title") || readMeta(html, "twitter:title");
    const description = readMeta(html, "og:description") || readMeta(html, "description");
    const identity = instagramIdentity(title, description);
    return {
      title: description?.match(/[“\"](.+?)[”\"]/)?.[1] || title?.replace(/\s*[|•].*Instagram.*$/i, ""),
      creator: identity.creator,
      handle: identity.handle,
      thumbnail: readMeta(html, "og:image") || readMeta(html, "twitter:image"),
      views: parseCount(description, "views"),
      likes: parseCount(description, "likes"),
      comments: parseCount(description, "comments"),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { url?: string };
    if (!body.url) return NextResponse.json({ error: "A link is required" }, { status: 400 });

    const inspected = inspectSocialUrl(body.url);
    const fallback = {
      ...inspected,
      title: `${inspected.platform} food inspiration`,
      creator: inspected.handle === "@savedfromlink" ? "Creator unavailable" : inspected.handle.slice(1),
    };

    if (inspected.platform === "Instagram") {
      try {
        const metadata = await fetchInstagramMetadata(body.url);
        return NextResponse.json({ ...fallback, ...metadata });
      } catch {
        return NextResponse.json(fallback);
      }
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(body.url)}`,
        { signal: controller.signal, next: { revalidate: 3600 } },
      );
      clearTimeout(timeout);
      if (!response.ok) return NextResponse.json(fallback);

      const metadata = (await response.json()) as {
        title?: string;
        author_name?: string;
        author_url?: string;
        thumbnail_url?: string;
      };
      const authorFromUrl = metadata.author_url?.match(/\/@([^/?#]+)/)?.[1];

      return NextResponse.json({
        ...fallback,
        title: metadata.title || fallback.title,
        creator: metadata.author_name || fallback.creator,
        handle: authorFromUrl ? `@${authorFromUrl}` : fallback.handle,
        thumbnail: metadata.thumbnail_url,
      });
    } catch {
      return NextResponse.json(fallback);
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not inspect that link" },
      { status: 400 },
    );
  }
}
