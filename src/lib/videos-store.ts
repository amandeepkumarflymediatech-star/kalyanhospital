import fs from "node:fs";
import path from "node:path";
import type { RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, ensureSchemaUpgrades, isMysqlConfigured } from "@/lib/db";
import { escapeHtml, stripHtmlToText } from "@/lib/blog-template";
import {
  invalidateLocalDataCache,
  type PageIndexEntry,
  type PageRecord,
} from "@/lib/site-data";

const DATA_DIR = path.join(process.cwd(), "migration-data");
const VIDEOS_JSON_PATH = path.join(DATA_DIR, "videos.json");
const ORIGIN = "https://kalyanhospital.com";

export const DEFAULT_YOUTUBE_CHANNEL_ID =
  process.env.YOUTUBE_CHANNEL_ID || "UCJc7TIqstFWlLXPZnYr5eoA";

export const VIDEO_CATEGORIES = [
  "Joint Care",
  "Orthopedics",
  "Robotic Knee Surgery",
  "Spine Surgery",
] as const;

export type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

export interface VideoRecord {
  id: number;
  youtubeId: string;
  title: string;
  description: string;
  category: string;
  thumbnailUrl: string;
  publishedAt: string;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface FetchedYoutubeVideo {
  youtubeId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
}

export type VideoSyncSource = "youtube-api" | "youtube-rss" | "youtube-channel";

export interface SyncVideosResult {
  source: VideoSyncSource;
  channelId: string;
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  totalCount: number;
  latestVideos: Array<{ youtubeId: string; title: string; category: string; isNew: boolean }>;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

export function extractYoutubeId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtube\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
  );
  return match ? match[1] : null;
}

export function inferVideoCategory(title: string, description: string): VideoCategory {
  const haystack = `${title} ${description}`.toLowerCase();
  if (
    /(spine|back pain|neck pain|slip disc|sciatica|endoscopic|vertebra|cervical|lumbar|ਰੀੜ੍ਹ|ਸਪਾਈਨ)/.test(
      haystack
    )
  ) {
    return "Spine Surgery";
  }
  if (
    /(robotic|knee|misso|tkr|cartilage|meniscus|acl|ligament|arthritis|ਗੋਡੇ)/.test(
      haystack
    )
  ) {
    return "Robotic Knee Surgery";
  }
  if (/(hip|shoulder|elbow|ankle|wrist|joint|fracture|tennis elbow)/.test(haystack)) {
    return "Joint Care";
  }
  return "Orthopedics";
}

function readSeedVideosFromMigrationPages(): VideoRecord[] {
  const vgFile = path.join(DATA_DIR, "pages", "video-gallery.json");
  if (!fs.existsSync(vgFile)) return [];

  const vg = JSON.parse(fs.readFileSync(vgFile, "utf8")) as PageRecord;
  const itemList = (vg.seo?.jsonLd || []).find((j) => j["@type"] === "ItemList");
  const list = Array.isArray(itemList?.itemListElement)
    ? (itemList.itemListElement as Array<Record<string, unknown>>)
    : [];

  const catMap = new Map<string, string>();
  const catFiles: Array<[string, string]> = [
    ["Joint Care", "video-gallery__q_category-Joint-Care.json"],
    ["Orthopedics", "video-gallery__q_category-Orthopedics.json"],
    ["Robotic Knee Surgery", "video-gallery__q_category-Robotic-Knee-Surgery.json"],
    ["Spine Surgery", "video-gallery__q_category-Spine-Surgery.json"],
  ];

  for (const [catName, fileName] of catFiles) {
    const cf = path.join(DATA_DIR, "pages", fileName);
    if (!fs.existsSync(cf)) continue;
    const cd = JSON.parse(fs.readFileSync(cf, "utf8")) as PageRecord;
    const cItemList = (cd.seo?.jsonLd || []).find((j) => j["@type"] === "ItemList");
    const cItems = Array.isArray(cItemList?.itemListElement)
      ? (cItemList.itemListElement as Array<Record<string, unknown>>)
      : [];
    for (const item of cItems) {
      const ytId = extractYoutubeId(String(item.embedUrl || item.contentUrl || ""));
      if (ytId) catMap.set(ytId, catName);
    }
  }

  const seen = new Set<string>();
  const out: VideoRecord[] = [];
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    const ytId = extractYoutubeId(String(v.embedUrl || v.contentUrl || ""));
    if (!ytId || seen.has(ytId)) continue;
    seen.add(ytId);

    const thumbArr = Array.isArray(v.thumbnailUrl) ? (v.thumbnailUrl as string[]) : [];
    const title = String(v.name || "Hospital Video");
    const description = String(v.description || "");
    out.push({
      id: out.length + 1,
      youtubeId: ytId,
      title,
      description,
      category: catMap.get(ytId) || inferVideoCategory(title, description),
      thumbnailUrl: thumbArr[0] || `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
      publishedAt: String(v.uploadDate || new Date().toISOString()),
      isFeatured: out.length === 0,
      isActive: true,
      sortOrder: out.length + 1,
    });
  }
  return out;
}

function readJsonVideos(): VideoRecord[] {
  if (!fs.existsSync(VIDEOS_JSON_PATH)) {
    const seeded = readSeedVideosFromMigrationPages();
    writeJsonVideos(seeded);
    return seeded;
  }
  const raw = JSON.parse(fs.readFileSync(VIDEOS_JSON_PATH, "utf8")) as {
    items?: VideoRecord[];
  };
  return raw.items || [];
}

function writeJsonVideos(items: VideoRecord[]): void {
  fs.writeFileSync(VIDEOS_JSON_PATH, JSON.stringify({ items }, null, 2), "utf8");
}

async function ensureMysqlVideosSeeded(): Promise<void> {
  await ensureSchemaUpgrades();
  interface CountRow extends RowDataPacket {
    cnt: number;
  }
  const rows = await dbQuery<CountRow[]>("SELECT COUNT(*) AS cnt FROM videos");
  if ((rows[0]?.cnt || 0) === 0) {
    const seedItems = readSeedVideosFromMigrationPages();
    for (const v of seedItems) {
      await dbExecute(
        `INSERT IGNORE INTO videos
          (youtube_id, title, description, category, thumbnail_url, published_at, is_featured, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          v.youtubeId,
          v.title,
          v.description,
          v.category,
          v.thumbnailUrl,
          v.publishedAt,
          v.isFeatured ? 1 : 0,
          v.isActive ? 1 : 0,
          v.sortOrder,
        ]
      );
    }
  }
}

export async function getAllVideos(): Promise<VideoRecord[]> {
  if (isMysqlConfigured()) {
    try {
      await ensureMysqlVideosSeeded();
      interface VideoRow extends RowDataPacket {
        id: number;
        youtube_id: string;
        title: string;
        description: string | null;
        category: string;
        thumbnail_url: string;
        published_at: string;
        is_featured: number;
        is_active: number;
        sort_order: number;
      }
      const rows = await dbQuery<VideoRow[]>(
        `SELECT id, youtube_id, title, description, category, thumbnail_url, published_at, is_featured, is_active, sort_order
         FROM videos
         ORDER BY published_at DESC, sort_order ASC, id DESC`
      );
      return rows.map((r) => ({
        id: r.id,
        youtubeId: r.youtube_id,
        title: r.title,
        description: r.description || "",
        category: r.category,
        thumbnailUrl: r.thumbnail_url,
        publishedAt: r.published_at,
        isFeatured: Boolean(r.is_featured),
        isActive: Boolean(r.is_active),
        sortOrder: r.sort_order,
      }));
    } catch (err) {
      console.warn(
        "[videos-store] MySQL getAllVideos failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  return readJsonVideos().sort((a, b) => {
    const da = new Date(a.publishedAt).getTime() || 0;
    const db = new Date(b.publishedAt).getTime() || 0;
    if (db !== da) return db - da;
    return a.sortOrder - b.sortOrder || b.id - a.id;
  });
}

export async function listAdminVideos(params: {
  search?: string;
  category?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: VideoRecord[];
  total: number;
  activeCount: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: string[];
  channelId: string;
  storage: "mysql" | "json";
}> {
  const all = await getAllVideos();
  const activeCount = all.filter((v) => v.isActive).length;
  const search = (params.search || "").trim().toLowerCase();
  const category = (params.category || "all").trim();

  const filtered = all.filter((v) => {
    if (category && category !== "all" && v.category !== category) return false;
    if (!search) return true;
    return (
      v.title.toLowerCase().includes(search) ||
      v.youtubeId.toLowerCase().includes(search) ||
      v.category.toLowerCase().includes(search) ||
      v.description.toLowerCase().includes(search)
    );
  });

  const limit = Math.min(100, Math.max(1, Number(params.limit || 12)));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(params.page || 1)));
  const start = (page - 1) * limit;

  const categorySet = new Set<string>(VIDEO_CATEGORIES);
  for (const v of all) {
    if (v.category) categorySet.add(v.category);
  }

  return {
    items: filtered.slice(start, start + limit),
    total,
    activeCount,
    page,
    limit,
    totalPages,
    categories: Array.from(categorySet),
    channelId: DEFAULT_YOUTUBE_CHANNEL_ID,
    storage: isMysqlConfigured() ? "mysql" : "json",
  };
}

const YT_BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  Cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+667; SOCS=CAI",
};

function extractBalancedJson(html: string, markers: string[]): Record<string, unknown> | null {
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const startBrace = html.indexOf("{", idx + marker.length);
    if (startBrace === -1) continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = startBrace; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0) {
          const jsonText = html.slice(startBrace, i + 1);
          try {
            return JSON.parse(jsonText) as Record<string, unknown>;
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function readYtText(obj: unknown): string {
  if (!obj || typeof obj !== "object") return "";
  const rec = obj as { simpleText?: unknown; runs?: Array<{ text?: string }> };
  if (typeof rec.simpleText === "string") return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs.map((r) => r?.text || "").join("");
  }
  return "";
}

function parseRelativeTimeToIso(text: string): string {
  const clean = text.toLowerCase().trim();
  const now = Date.now();
  const m = clean.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (!m) return new Date(now).toISOString();
  const qty = Number(m[1]);
  const unit = m[2];
  const msMap: Record<string, number> = {
    second: 1000,
    minute: 60_000,
    hour: 3_600_000,
    day: 86_400_000,
    week: 7 * 86_400_000,
    month: 30 * 86_400_000,
    year: 365 * 86_400_000,
  };
  return new Date(now - qty * (msMap[unit] || 86_400_000)).toISOString();
}

function collectVideosFromYtInitialData(
  root: unknown,
  out: FetchedYoutubeVideo[],
  seen: Set<string>
): void {
  if (!root || typeof root !== "object") return;
  if (Array.isArray(root)) {
    for (const item of root) collectVideosFromYtInitialData(item, out, seen);
    return;
  }

  const obj = root as Record<string, unknown>;
  const renderer = (obj.videoRenderer || obj.gridVideoRenderer) as
    | Record<string, unknown>
    | undefined;
  if (renderer && typeof renderer.videoId === "string") {
    const ytId = renderer.videoId.trim();
    if (ytId && !seen.has(ytId)) {
      seen.add(ytId);
      const title = readYtText(renderer.title).trim() || "Hospital Video";
      const description = readYtText(
        renderer.descriptionSnippet || renderer.detailedMetadataSnippets
      ).trim();
      const publishedText = readYtText(renderer.publishedTimeText);
      out.push({
        youtubeId: ytId,
        title,
        description,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
        publishedAt: parseRelativeTimeToIso(publishedText),
      });
    }
  }

  const reel = obj.reelItemRenderer as Record<string, unknown> | undefined;
  if (reel && typeof reel.videoId === "string") {
    const ytId = reel.videoId.trim();
    if (ytId && !seen.has(ytId)) {
      seen.add(ytId);
      const title = readYtText(reel.headline).trim() || "Hospital Video";
      out.push({
        youtubeId: ytId,
        title,
        description: "",
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
        publishedAt: new Date().toISOString(),
      });
    }
  }

  const shortsVm = obj.shortsLockupViewModel as Record<string, unknown> | undefined;
  if (shortsVm) {
    const ytId = (
      shortsVm.onTap as
        | { innertubeCommand?: { reelWatchEndpoint?: { videoId?: string } } }
        | undefined
    )?.innertubeCommand?.reelWatchEndpoint?.videoId?.trim();
    if (ytId && !seen.has(ytId)) {
      seen.add(ytId);
      const primary = (
        shortsVm.overlayMetadata as
          | { primaryText?: { content?: string } }
          | undefined
      )?.primaryText?.content;
      out.push({
        youtubeId: ytId,
        title: (primary || "Hospital Video").trim(),
        description: "",
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
        publishedAt: new Date().toISOString(),
      });
    }
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      collectVideosFromYtInitialData(val, out, seen);
    }
  }
}

async function enrichVideoFromWatchPage(video: FetchedYoutubeVideo): Promise<FetchedYoutubeVideo> {
  try {
    const res = await fetch(
      `https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`,
      {
        headers: YT_BROWSER_HEADERS,
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      }
    );
    if (!res.ok) return video;
    const html = await res.text();
    const player = extractBalancedJson(html, [
      "var ytInitialPlayerResponse =",
      "ytInitialPlayerResponse =",
    ]);
    const micro = (
      player?.microformat as { playerMicroformatRenderer?: Record<string, unknown> } | undefined
    )?.playerMicroformatRenderer;
    const details = player?.videoDetails as Record<string, unknown> | undefined;

    const title =
      readYtText(micro?.title) ||
      (typeof details?.title === "string" ? details.title : "") ||
      video.title;
    const description =
      readYtText(micro?.description) ||
      (typeof details?.shortDescription === "string" ? details.shortDescription : "") ||
      video.description;
    const uploadDate =
      (typeof micro?.uploadDate === "string" && micro.uploadDate) ||
      (typeof micro?.publishDate === "string" && micro.publishDate) ||
      video.publishedAt;

    return {
      ...video,
      title: title.trim() || video.title,
      description: description.trim() || video.description,
      publishedAt: uploadDate,
    };
  } catch {
    return video;
  }
}

async function fetchViaRss(channelId: string): Promise<FetchedYoutubeVideo[]> {
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
    channelId
  )}`;
  const res = await fetch(rssUrl, {
    headers: {
      Accept: "application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      "User-Agent": YT_BROWSER_HEADERS["User-Agent"],
      "Accept-Language": "en-US,en;q=0.9",
    },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }

  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  if (entries.length === 0) {
    throw new Error("No video entries found in RSS XML");
  }

  const videos: FetchedYoutubeVideo[] = [];
  for (const entryXml of entries) {
    const idMatch = entryXml.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const ytId = idMatch?.[1]?.trim();
    if (!ytId) continue;

    const titleMatch = entryXml.match(/<title>([\s\S]*?)<\/title>/);
    const publishedMatch = entryXml.match(/<published>([^<]+)<\/published>/);
    const descMatch = entryXml.match(/<media:description>([\s\S]*?)<\/media:description>/);

    videos.push({
      youtubeId: ytId,
      title: decodeXmlEntities(titleMatch?.[1] || "Hospital Video").trim(),
      description: decodeXmlEntities(descMatch?.[1] || "").trim(),
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
      publishedAt: (publishedMatch?.[1] || new Date().toISOString()).trim(),
    });
  }
  return videos;
}

async function fetchViaChannelHtml(channelId: string): Promise<FetchedYoutubeVideo[]> {
  const seen = new Set<string>();
  const collected: FetchedYoutubeVideo[] = [];
  const tabs = ["videos", "streams", "shorts"];
  let lastError = "";

  for (const tab of tabs) {
    try {
      const res = await fetch(
        `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/${tab}`,
        {
          headers: YT_BROWSER_HEADERS,
          signal: AbortSignal.timeout(15000),
          cache: "no-store",
        }
      );
      if (!res.ok) {
        lastError = `HTTP ${res.status} ${res.statusText}`;
        continue;
      }
      const html = await res.text();
      const initialData = extractBalancedJson(html, [
        "var ytInitialData =",
        'window["ytInitialData"] =',
        "ytInitialData =",
      ]);
      if (initialData) {
        collectVideosFromYtInitialData(initialData, collected, seen);
      }
    } catch (err) {
      lastError = (err as Error).message;
    }
  }

  if (collected.length === 0) {
    throw new Error(lastError || "Could not extract videos from YouTube channel page");
  }

  // Enrich the newest 15 videos with exact publishDate & full description from watch pages
  const topCount = Math.min(15, collected.length);
  const enrichedTop = await Promise.all(
    collected.slice(0, topCount).map((v) => enrichVideoFromWatchPage(v))
  );
  const combined = [...enrichedTop, ...collected.slice(topCount)];
  combined.sort(
    (a, b) =>
      (new Date(b.publishedAt).getTime() || 0) - (new Date(a.publishedAt).getTime() || 0)
  );
  return combined;
}

export async function fetchLatestYoutubeVideos(options?: {
  channelId?: string;
  apiKey?: string;
}): Promise<{ source: VideoSyncSource; channelId: string; videos: FetchedYoutubeVideo[] }> {
  const channelId = (options?.channelId || DEFAULT_YOUTUBE_CHANNEL_ID).trim();
  if (!/^UC[a-zA-Z0-9_-]{10,}$/.test(channelId)) {
    throw new Error("Invalid YouTube Channel ID. It should start with 'UC'.");
  }

  const apiKey = (options?.apiKey || process.env.YOUTUBE_API_KEY || "").trim();

  if (apiKey) {
    const uploadsPlaylistId = `UU${channelId.slice(2)}`;
    const apiUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(
      uploadsPlaylistId
    )}&key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(apiUrl, {
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `YouTube Data API error (${res.status}): ${errText.slice(0, 200) || res.statusText}`
      );
    }

    const payload = (await res.json()) as {
      items?: Array<{
        snippet?: {
          title?: string;
          description?: string;
          publishedAt?: string;
          resourceId?: { videoId?: string };
          thumbnails?: Record<string, { url?: string }>;
        };
      }>;
    };

    const videos: FetchedYoutubeVideo[] = [];
    for (const item of payload.items || []) {
      const sn = item.snippet;
      const ytId = sn?.resourceId?.videoId;
      if (!ytId) continue;
      const thumb =
        sn?.thumbnails?.maxres?.url ||
        sn?.thumbnails?.high?.url ||
        sn?.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
      videos.push({
        youtubeId: ytId,
        title: (sn?.title || "Hospital Video").trim(),
        description: (sn?.description || "").trim(),
        thumbnailUrl: thumb,
        publishedAt: sn?.publishedAt || new Date().toISOString(),
      });
    }

    if (videos.length === 0) {
      throw new Error("YouTube Data API returned 0 videos for this channel.");
    }

    return { source: "youtube-api", channelId, videos };
  }

  let rssError = "";
  try {
    const rssVideos = await fetchViaRss(channelId);
    if (rssVideos.length > 0) {
      return { source: "youtube-rss", channelId, videos: rssVideos };
    }
  } catch (err) {
    rssError = (err as Error).message;
  }

  try {
    const channelVideos = await fetchViaChannelHtml(channelId);
    return { source: "youtube-channel", channelId, videos: channelVideos };
  } catch (err) {
    const htmlError = (err as Error).message;
    throw new Error(
      `YouTube RSS (${rssError}) and Channel Page (${htmlError}) both failed. You can optionally set YOUTUBE_API_KEY in .env.local or Source Settings to fetch reliably via YouTube Data API v3.`
    );
  }
}

function escapeJsSingleQuoted(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, " ");
}

function formatMonthYear(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate.slice(0, 10);
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return isoDate.slice(0, 10);
  }
}

function truncateText(text: string, maxLen = 115): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trimEnd()}...`;
}

const VIDEO_GALLERY_CSS = `
<!-- Custom CSS for Video Gallery -->
<style>
    .video-card {
        background: #ffffff;
        border-radius: 14px;
        overflow: hidden;
        border: 1px solid #e2e8f0;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
        display: flex;
        flex-direction: column;
        transition: transform 0.25s ease, box-shadow 0.25s ease;
        cursor: pointer;
    }
    .video-card:hover {
        transform: translateY(-5px);
        box-shadow: 0 15px 30px -5px rgba(0, 0, 0, 0.12);
    }
    .video-thumb-wrap {
        position: relative;
        width: 100%;
        padding-bottom: 56.25%;
        background: #0f172a;
        overflow: hidden;
    }
    .video-thumb-img {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.3s ease;
    }
    .video-card:hover .video-thumb-img {
        transform: scale(1.05);
    }
    .video-play-btn {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 54px;
        height: 54px;
        border-radius: 50%;
        background: #ef4444;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.25rem;
        box-shadow: 0 8px 20px rgba(239, 68, 68, 0.5);
        transition: transform 0.2s ease, background-color 0.2s ease;
    }
    .video-card:hover .video-play-btn {
        transform: translate(-50%, -50%) scale(1.15);
        background: #dc2626;
    }
    .video-cat-badge {
        position: absolute;
        bottom: 12px;
        left: 12px;
        background: rgba(15, 23, 42, 0.85);
        backdrop-filter: blur(4px);
        color: #ffffff;
        font-size: 0.75rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 20px;
    }
    .video-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.85);
        backdrop-filter: blur(6px);
        display: none;
        align-items: center;
        justify-content: center;
        z-index: 99999;
        padding: 20px;
    }
    .video-modal-overlay.active {
        display: flex;
    }
    .video-modal-container {
        width: 100%;
        max-width: 900px;
        background: #000000;
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
    }
    .video-modal-iframe-wrap {
        position: relative;
        padding-bottom: 56.25%;
        height: 0;
    }
    .video-modal-iframe-wrap iframe {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        border: none;
    }
    .video-modal-bar {
        background: #0f172a;
        padding: 14px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
    }
    .featured-video-spotlight {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
        border-radius: 20px;
        padding: 32px;
        color: #ffffff;
        margin-bottom: 48px;
        box-shadow: 0 20px 40px -15px rgba(15, 23, 42, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .featured-video-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        gap: 32px;
        align-items: center;
    }
    .featured-video-title {
        font-size: 1.6rem;
        font-weight: 800;
        line-height: 1.35;
        margin-bottom: 14px;
        color: #ffffff;
    }
    .featured-video-desc {
        color: #94a3b8;
        font-size: 0.95rem;
        line-height: 1.6;
        margin-bottom: 24px;
    }
    .featured-video-btn {
        padding: 12px 28px;
        border-radius: 30px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        background: #ef4444;
        color: #ffffff;
        border: none;
        cursor: pointer;
        transition: all 0.2s ease;
        box-shadow: 0 8px 20px -4px rgba(239, 68, 68, 0.5);
        font-size: 0.95rem;
    }
    .featured-video-btn:hover {
        background: #dc2626;
        transform: translateY(-2px);
        box-shadow: 0 12px 24px -4px rgba(239, 68, 68, 0.6);
    }
    .video-filter-bar {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        margin-bottom: 36px;
        padding-bottom: 18px;
        border-bottom: 1px solid #e2e8f0;
    }
    .video-grid-container {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 28px;
    }
    @media (max-width: 991px) {
        .featured-video-spotlight { padding: 24px; margin-bottom: 36px; border-radius: 18px; }
        .featured-video-grid { grid-template-columns: 1fr; gap: 24px; }
        .featured-video-title { font-size: 1.35rem; line-height: 1.35; margin-bottom: 12px; }
        .featured-video-desc { font-size: 0.9rem; line-height: 1.55; margin-bottom: 20px; }
        .video-grid-container { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 20px !important; }
    }
    @media (max-width: 767px) {
        .featured-video-spotlight { padding: 16px; margin-bottom: 28px; border-radius: 16px; }
        .featured-video-grid { grid-template-columns: 1fr; gap: 18px; }
        .featured-video-title { font-size: 1.15rem; line-height: 1.35; margin-bottom: 10px; }
        .featured-video-desc { font-size: 0.86rem; line-height: 1.5; margin-bottom: 16px; }
        .featured-video-btn { width: 100%; justify-content: center; padding: 12px 20px; font-size: 0.92rem; }
        .video-cat-badge { font-size: 0.7rem; padding: 3px 8px; bottom: 8px; left: 8px; }
        .video-play-btn { width: 46px; height: 46px; font-size: 1.1rem; }
        .video-filter-bar { flex-direction: column; align-items: flex-start; gap: 14px; margin-bottom: 24px; padding-bottom: 14px; }
        .video-grid-container { grid-template-columns: 1fr !important; gap: 18px !important; }
        .video-modal-overlay { padding: 10px; }
        .video-modal-container { border-radius: 12px; }
        .video-modal-bar { padding: 10px 14px; }
        #modalVideoTitle { font-size: 0.85rem !important; }
        .video-subscribe-banner { padding: 30px 16px !important; margin-top: 36px !important; border-radius: 16px !important; }
        .video-subscribe-btn { width: 100% !important; justify-content: center !important; padding: 12px 20px !important; }
    }
</style>`;

function buildVideoObjectList(videos: VideoRecord[]): Array<Record<string, unknown>> {
  return videos.map((v, idx) => ({
    "@type": "VideoObject",
    position: idx + 1,
    name: v.title,
    description: v.description || v.title,
    thumbnailUrl: [v.thumbnailUrl || `https://i.ytimg.com/vi/${v.youtubeId}/maxresdefault.jpg`],
    uploadDate: v.publishedAt,
    contentUrl: `https://www.youtube.com/watch?v=${v.youtubeId}`,
    embedUrl: `https://www.youtube.com/embed/${v.youtubeId}`,
  }));
}

function buildThumbOnError(ytId: string): string {
  return `if(this.src.indexOf('maxresdefault')!==-1){this.src='https://i.ytimg.com/vi/${ytId}/hqdefault.jpg';}else if(this.src.indexOf('hqdefault')!==-1){this.src='https://i.ytimg.com/vi/${ytId}/mqdefault.jpg';}`;
}

export function buildVideoGalleryMainHtml(
  allActiveVideos: VideoRecord[],
  filteredVideos: VideoRecord[],
  activeCategory: string | null,
  channelId: string = DEFAULT_YOUTUBE_CHANNEL_ID
): string {
  const featured =
    filteredVideos.find((v) => v.isFeatured) ||
    filteredVideos[0] ||
    allActiveVideos.find((v) => v.isFeatured) ||
    allActiveVideos[0];

  const featuredHtml = featured
    ? `
    <div class="featured-video-spotlight">
        <div class="featured-video-grid">
            <div class="video-thumb-wrap" style="border-radius:14px; cursor:pointer;" onclick="openVideoPlayer('${escapeHtml(
              featured.youtubeId
            )}', '${escapeHtml(escapeJsSingleQuoted(featured.title))}')">
                <img src="${escapeHtml(featured.thumbnailUrl)}" alt="${escapeHtml(
        featured.title
      )}" class="video-thumb-img" onerror="${buildThumbOnError(featured.youtubeId)}">
                <div class="video-play-btn">
                    <i class="fa-solid fa-play"></i>
                </div>
                <span class="video-cat-badge">★ Featured Showcase</span>
            </div>
            <div class="featured-video-content">
                <div style="font-size:0.8rem; text-transform:uppercase; letter-spacing:1px; color:#f87171; font-weight:700; margin-bottom:8px;">
                    ${escapeHtml(featured.category)}
                </div>
                <h2 class="featured-video-title">
                    ${escapeHtml(featured.title)}
                </h2>
                <p class="featured-video-desc">
                    ${escapeHtml(truncateText(featured.description || featured.title, 420))}
                </p>
                <button type="button" class="featured-video-btn" onclick="openVideoPlayer('${escapeHtml(
                  featured.youtubeId
                )}', '${escapeHtml(escapeJsSingleQuoted(featured.title))}')">
                    <i class="fa-solid fa-play"></i> Watch Full Video
                </button>
            </div>
        </div>
    </div>`
    : "";

  const tabsHtml = VIDEO_CATEGORIES.map((cat) => {
    const isCurrent = activeCategory === cat;
    const href = `/video-gallery/?category=${encodeURIComponent(cat).replace(/%20/g, "+")}`;
    return `<a href="${href}" class="btn ${
      isCurrent ? "btn-primary" : "btn-outline"
    }" style="padding:7px 18px; font-size:0.88rem; border-radius:24px;">${escapeHtml(cat)}</a>`;
  }).join("\n            ");

  const cardsHtml = filteredVideos
    .map((v) => {
      const safeTitle = escapeHtml(v.title);
      const safeJsTitle = escapeHtml(escapeJsSingleQuoted(v.title));
      const safeExcerpt = escapeHtml(truncateText(v.description || v.title, 115));
      const safeDate = escapeHtml(formatMonthYear(v.publishedAt));
      return `
        <div class="video-card" onclick="openVideoPlayer('${escapeHtml(
          v.youtubeId
        )}', '${safeJsTitle}')">
            <div class="video-thumb-wrap">
                <img src="${escapeHtml(
                  v.thumbnailUrl
                )}" alt="${safeTitle}" class="video-thumb-img" loading="lazy" onerror="${buildThumbOnError(
        v.youtubeId
      )}">
                <div class="video-play-btn">
                    <i class="fa-solid fa-play"></i>
                </div>
                <span class="video-cat-badge">${escapeHtml(v.category)}</span>
            </div>
            <div style="padding:20px; display:flex; flex-direction:column; flex:1;">
                <h3 style="font-size:1.05rem; font-weight:700; color:#0f172a; line-height:1.4; margin-bottom:10px;">
                    ${safeTitle}
                </h3>
                <p style="font-size:0.88rem; color:#64748b; line-height:1.55; margin-bottom:16px; flex:1;">
                    ${safeExcerpt}
                </p>
                <div style="display:flex; justify-content:space-between; align-items:center; padding-top:12px; border-top:1px solid #f1f5f9;">
                    <span style="font-size:0.8rem; color:#94a3b8; font-weight:500;">${safeDate}</span>
                    <span style="color:#ef4444; font-weight:700; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px;">
                        <i class="fa-solid fa-circle-play"></i> Watch Now
                    </span>
                </div>
            </div>
        </div>`;
    })
    .join("\n");

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: buildVideoObjectList(filteredVideos),
  };
  const safeJsonLd = JSON.stringify(itemListSchema, null, 2).replace(
    /<\/script/gi,
    "<\\/script"
  );

  const channelHref = `https://www.youtube.com/channel/${encodeURIComponent(
    channelId
  )}?view_as=subscriber`;

  return `${VIDEO_GALLERY_CSS}

<!-- Page Hero -->
<section class="page-hero">
    <div class="container">
        <h1 class="page-hero-title">Video Gallery &amp; Patient Recovery Stories | Kalyan Hospital Ludhiana</h1>
        <p class="page-hero-subtitle">Watch robotic knee replacement surgeries, endoscopic spine procedures, patient recovery testimonials, and doctor talks from Kalyan Hospital Ludhiana.</p>
    </div>
</section>

<!-- Breadcrumbs -->
<nav class="breadcrumbs-nav" aria-label="Breadcrumb"><div class="container"><ol class="breadcrumbs-list"><li class="breadcrumb-item"><a href="/">Home</a></li><li class="breadcrumb-item active" aria-current="page">Video Gallery</li></ol></div></nav>

<!-- Main Content -->
<div class="container section">
    <!-- Featured Video Spotlight -->
    ${featuredHtml}

    <!-- Category Filter Tabs -->
    <div class="video-filter-bar">
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
            <a href="/video-gallery/" class="btn ${
              activeCategory ? "btn-outline" : "btn-primary"
            }" style="padding:7px 18px; font-size:0.88rem; border-radius:24px;">
                All Videos (${allActiveVideos.length})
            </a>
            ${tabsHtml}
        </div>

        <a href="${channelHref}" target="_blank" rel="noopener noreferrer" style="color:#ef4444; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:8px; font-size:0.92rem;">
            <i class="fa-brands fa-youtube" style="font-size:1.3rem;"></i> Visit YouTube Channel →
        </a>
    </div>

    <!-- Video Cards Grid -->
    <div class="grid-3 video-grid-container">
        ${cardsHtml}
    </div>

    <!-- Subscribe Banner -->
    <div class="video-subscribe-banner" style="background:linear-gradient(135deg, #0f172a 0%, #1e293b 100%); border:1px solid rgba(255,255,255,0.08); border-radius:20px; padding:44px 24px; margin-top:54px; text-align:center; position:relative; overflow:hidden; box-shadow:0 20px 40px -15px rgba(15,23,42,0.25);">
        <div style="position:absolute; top:-50px; left:50%; transform:translateX(-50%); width:320px; height:150px; background:radial-gradient(circle, rgba(239,68,68,0.18) 0%, transparent 70%); pointer-events:none;"></div>
        <div style="display:inline-flex; align-items:center; gap:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.12); padding:6px 16px; border-radius:30px; margin-bottom:18px;">
            <i class="fa-brands fa-youtube" style="color:#ef4444; font-size:1.1rem;"></i>
            <span style="color:#e2e8f0; font-size:0.85rem; font-weight:600; letter-spacing:0.02em;">Official Hospital Channel</span>
        </div>
        <h3 style="font-size:clamp(1.35rem, 2.4vw, 1.85rem); font-weight:800; color:#ffffff; margin-bottom:10px; letter-spacing:-0.02em;">
            Subscribe to Kalyan Hospital Official YouTube Channel
        </h3>
        <p style="color:#94a3b8; max-width:620px; margin:0 auto 22px; font-size:0.95rem; line-height:1.65;">
            Get weekly expert doctor guidance, walking tests of joint replacement patients, live robotic surgery demonstrations, and spine health tips directly on YouTube.
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px 22px; margin-bottom:26px;">
            <span style="color:#cbd5e1; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px;">
                <i class="fa-solid fa-circle-check" style="color:#22c55e;"></i> Real Patient Recoveries
            </span>
            <span style="color:#cbd5e1; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px;">
                <i class="fa-solid fa-circle-check" style="color:#22c55e;"></i> Robotic Surgery Demos
            </span>
            <span style="color:#cbd5e1; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px;">
                <i class="fa-solid fa-circle-check" style="color:#22c55e;"></i> Spine Health Tips
            </span>
        </div>
        <a href="${channelHref}" target="_blank" rel="noopener noreferrer" class="video-subscribe-btn" style="background:#ef4444; color:#ffffff; padding:13px 34px; border-radius:30px; font-weight:700; font-size:0.98rem; display:inline-flex; align-items:center; gap:10px; box-shadow:0 10px 25px -5px rgba(239,68,68,0.45); text-decoration:none;">
            <i class="fa-brands fa-youtube" style="font-size:1.25rem;"></i>
            <span>Subscribe on YouTube</span>
            <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:0.8rem; opacity:0.85;"></i>
        </a>
    </div>
</div>

<!-- Modal YouTube Player -->
<div class="video-modal-overlay" id="publicVideoModal" onclick="closeVideoPlayer()">
    <div class="video-modal-container" onclick="event.stopPropagation()">
        <div class="video-modal-bar">
            <span id="modalVideoTitle" style="color:#ffffff; font-weight:700; font-size:0.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:80%;">Video Player</span>
            <button type="button" onclick="closeVideoPlayer()" style="background:none; border:none; color:#94a3b8; font-size:1.4rem; cursor:pointer;">×</button>
        </div>
        <div class="video-modal-iframe-wrap">
            <iframe id="publicVideoIframe" src="about:blank" allowfullscreen="" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin"></iframe>
        </div>
    </div>
</div>

<!-- Video Schema.org JSON-LD -->
<script type="application/ld+json">
${safeJsonLd}
</script>

<script>
    function openVideoPlayer(ytId, title) {
        document.getElementById('modalVideoTitle').textContent = title || 'Hospital Video';
        var iframe = document.getElementById('publicVideoIframe');
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        iframe.src = 'https://www.youtube.com/embed/' + ytId + '?autoplay=1&rel=0';
        document.getElementById('publicVideoModal').classList.add('active');
    }

    function closeVideoPlayer() {
        document.getElementById('publicVideoModal').classList.remove('active');
        document.getElementById('publicVideoIframe').src = 'about:blank';
    }

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') closeVideoPlayer();
    });
</script>`;
}

export async function rebuildVideoGalleryPages(
  channelId: string = DEFAULT_YOUTUBE_CHANNEL_ID
): Promise<void> {
  const allVideos = await getAllVideos();
  const activeVideos = allVideos.filter((v) => v.isActive);
  const todayIso = new Date().toISOString().slice(0, 10);

  const targets: Array<{
    slug: string;
    route: string;
    category: string | null;
    inSitemap: boolean;
  }> = [
    { slug: "video-gallery", route: "/video-gallery/", category: null, inSitemap: true },
    {
      slug: "video-gallery__q_category-Joint-Care",
      route: "/video-gallery/?category=Joint+Care",
      category: "Joint Care",
      inSitemap: false,
    },
    {
      slug: "video-gallery__q_category-Orthopedics",
      route: "/video-gallery/?category=Orthopedics",
      category: "Orthopedics",
      inSitemap: false,
    },
    {
      slug: "video-gallery__q_category-Robotic-Knee-Surgery",
      route: "/video-gallery/?category=Robotic+Knee+Surgery",
      category: "Robotic Knee Surgery",
      inSitemap: false,
    },
    {
      slug: "video-gallery__q_category-Spine-Surgery",
      route: "/video-gallery/?category=Spine+Surgery",
      category: "Spine Surgery",
      inSitemap: false,
    },
  ];

  // Read hospital base JSON-LD from base video-gallery.json if available
  const baseVgPath = path.join(DATA_DIR, "pages", "video-gallery.json");
  const baseVg = fs.existsSync(baseVgPath)
    ? (JSON.parse(fs.readFileSync(baseVgPath, "utf8")) as PageRecord)
    : null;
  const hospitalLd =
    baseVg?.seo?.jsonLd?.find((j) => j["@type"] === "Hospital") || null;

  for (const target of targets) {
    const filtered = target.category
      ? activeVideos.filter((v) => v.category === target.category)
      : activeVideos;
    const mainHtml = buildVideoGalleryMainHtml(
      activeVideos,
      filtered,
      target.category,
      channelId
    );
    const cleanText = stripHtmlToText(mainHtml);
    const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;

    const itemListLd = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: buildVideoObjectList(filtered),
    };
    const nextJsonLd: Array<Record<string, unknown>> = [
      ...(hospitalLd ? [hospitalLd] : []),
      itemListLd,
    ];

    if (isMysqlConfigured()) {
      await ensureSchemaUpgrades();
      const existingRows = await dbQuery<RowDataPacket[]>(
        "SELECT slug FROM pages WHERE slug = ? LIMIT 1",
        [target.slug]
      );
      if (existingRows.length > 0) {
        await dbExecute(
          `UPDATE pages
           SET main_html = ?, clean_text = ?, word_count = ?, json_ld_json = ?, lastmod = ?
           WHERE slug = ?`,
          [
            mainHtml,
            cleanText,
            wordCount,
            JSON.stringify(nextJsonLd),
            todayIso,
            target.slug,
          ]
        );
      } else {
        const title =
          baseVg?.seo?.title || "Our Testimonial and Treatment Procedures Videos";
        const desc =
          baseVg?.seo?.description ||
          "Check out our testimonial videos of our satisfied patients and even watch the live procedures performed at our centre.";
        await dbExecute(
          `INSERT INTO pages (
            slug, route, url, status, in_sitemap, is_blog, is_custom,
            lastmod, changefreq, priority, title, description, keywords, robots, canonical,
            open_graph_json, twitter_json, other_meta_json, json_ld_json,
            h1_json, headings_json, breadcrumbs_json, clean_text, word_count, view_count,
            main_html, stylesheets_json, scripts_json
          ) VALUES (?, ?, ?, 200, ?, 0, 0, ?, 'weekly', '0.8', ?, ?, ?, 'index, follow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          [
            target.slug,
            target.route,
            `${ORIGIN}${target.route}`,
            target.inSitemap ? 1 : 0,
            todayIso,
            title,
            desc,
            baseVg?.seo?.keywords || "Kalyan Hospital, orthopedic hospital ludhiana, video gallery",
            `${ORIGIN}/video-gallery/`,
            JSON.stringify(baseVg?.seo?.openGraph || {}),
            JSON.stringify(baseVg?.seo?.twitter || {}),
            JSON.stringify(baseVg?.seo?.otherMeta || []),
            JSON.stringify(nextJsonLd),
            JSON.stringify(
              baseVg?.content?.h1 || [
                "Video Gallery & Patient Recovery Stories | Kalyan Hospital Ludhiana",
              ]
            ),
            JSON.stringify(baseVg?.content?.headings || []),
            JSON.stringify(baseVg?.content?.breadcrumbs || []),
            cleanText,
            wordCount,
            mainHtml,
            JSON.stringify(baseVg?.pageAssets?.stylesheets || []),
            JSON.stringify(baseVg?.pageAssets?.scripts || []),
          ]
        );
      }
    }

    // Also keep local JSON page files synchronized if they exist (for JSON fallback mode)
    const pagePath = path.join(DATA_DIR, "pages", `${target.slug}.json`);
    if (fs.existsSync(pagePath)) {
      const rec = JSON.parse(fs.readFileSync(pagePath, "utf8")) as PageRecord;
      rec.sitemap = { ...rec.sitemap, lastmod: todayIso };
      rec.seo = { ...rec.seo, jsonLd: nextJsonLd };
      rec.content = {
        ...rec.content,
        mainHtml,
        cleanText,
        wordCount,
      };
      fs.writeFileSync(pagePath, JSON.stringify(rec, null, 2), "utf8");
    }
  }

  // Update index.json & seo-inventory.json for local fallback mode
  const idxPath = path.join(DATA_DIR, "index.json");
  if (fs.existsSync(idxPath)) {
    const idx = JSON.parse(fs.readFileSync(idxPath, "utf8")) as {
      pages: PageIndexEntry[];
      totalPages: number;
    };
    for (const p of idx.pages) {
      if (p.slug === "video-gallery" || p.slug.startsWith("video-gallery__")) {
        p.lastmod = todayIso;
      }
    }
    fs.writeFileSync(idxPath, JSON.stringify(idx, null, 2), "utf8");
  }

  const seoInvPath = path.join(DATA_DIR, "seo-inventory.json");
  if (fs.existsSync(seoInvPath)) {
    const seoInv = JSON.parse(fs.readFileSync(seoInvPath, "utf8")) as Record<
      string,
      Record<string, unknown>
    >;
    for (const target of targets) {
      if (seoInv[target.route]) {
        const filtered = target.category
          ? activeVideos.filter((v) => v.category === target.category)
          : activeVideos;
        const itemListLd = {
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: buildVideoObjectList(filtered),
        };
        seoInv[target.route] = {
          ...seoInv[target.route],
          lastmod: todayIso,
          jsonLd: [...(hospitalLd ? [hospitalLd] : []), itemListLd],
        };
      }
    }
    fs.writeFileSync(seoInvPath, JSON.stringify(seoInv, null, 2), "utf8");
  }

  invalidateLocalDataCache();
}

export async function syncLatestVideosToDb(options?: {
  channelId?: string;
  apiKey?: string;
}): Promise<SyncVideosResult> {
  const { source, channelId, videos: fetched } = await fetchLatestYoutubeVideos(options);

  let insertedCount = 0;
  let updatedCount = 0;
  const latestVideos: SyncVideosResult["latestVideos"] = [];

  if (isMysqlConfigured()) {
    await ensureMysqlVideosSeeded();
    interface ExistingRow extends RowDataPacket {
      id: number;
      youtube_id: string;
      category: string;
    }
    const existingRows = await dbQuery<ExistingRow[]>(
      "SELECT id, youtube_id, category FROM videos"
    );
    const existingMap = new Map(existingRows.map((r) => [r.youtube_id, r]));

    for (const v of fetched) {
      const existing = existingMap.get(v.youtubeId);
      const category = existing?.category || inferVideoCategory(v.title, v.description);

      if (existing) {
        await dbExecute(
          `UPDATE videos
           SET title = ?, description = ?, thumbnail_url = ?, published_at = ?
           WHERE youtube_id = ?`,
          [v.title, v.description, v.thumbnailUrl, v.publishedAt, v.youtubeId]
        );
        updatedCount++;
        latestVideos.push({ youtubeId: v.youtubeId, title: v.title, category, isNew: false });
      } else {
        await dbExecute(
          `INSERT INTO videos
            (youtube_id, title, description, category, thumbnail_url, published_at, is_featured, is_active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, 0, 1, 0)`,
          [v.youtubeId, v.title, v.description, category, v.thumbnailUrl, v.publishedAt]
        );
        insertedCount++;
        latestVideos.push({ youtubeId: v.youtubeId, title: v.title, category, isNew: true });
      }
    }
  } else {
    const current = readJsonVideos();
    let nextId = current.reduce((m, v) => Math.max(m, v.id), 0) + 1;
    const byYtId = new Map(current.map((v) => [v.youtubeId, v]));

    for (const v of fetched) {
      const existing = byYtId.get(v.youtubeId);
      if (existing) {
        existing.title = v.title;
        existing.description = v.description;
        existing.thumbnailUrl = v.thumbnailUrl;
        existing.publishedAt = v.publishedAt;
        updatedCount++;
        latestVideos.push({
          youtubeId: v.youtubeId,
          title: v.title,
          category: existing.category,
          isNew: false,
        });
      } else {
        const category = inferVideoCategory(v.title, v.description);
        const rec: VideoRecord = {
          id: nextId++,
          youtubeId: v.youtubeId,
          title: v.title,
          description: v.description,
          category,
          thumbnailUrl: v.thumbnailUrl,
          publishedAt: v.publishedAt,
          isFeatured: false,
          isActive: true,
          sortOrder: 0,
        };
        current.unshift(rec);
        byYtId.set(v.youtubeId, rec);
        insertedCount++;
        latestVideos.push({ youtubeId: v.youtubeId, title: v.title, category, isNew: true });
      }
    }
    writeJsonVideos(current);
  }

  await rebuildVideoGalleryPages(channelId);
  const all = await getAllVideos();

  return {
    source,
    channelId,
    fetchedCount: fetched.length,
    insertedCount,
    updatedCount,
    totalCount: all.length,
    latestVideos,
  };
}

export async function updateVideoRecord(
  id: number,
  patch: Partial<Pick<VideoRecord, "title" | "category" | "isFeatured" | "isActive">>
): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureMysqlVideosSeeded();
    if (patch.isFeatured) {
      await dbExecute("UPDATE videos SET is_featured = 0 WHERE id != ?", [id]);
    }
    const fields: string[] = [];
    const values: Array<string | number> = [];
    if (patch.title !== undefined) {
      fields.push("title = ?");
      values.push(patch.title.trim());
    }
    if (patch.category !== undefined) {
      fields.push("category = ?");
      values.push(patch.category.trim());
    }
    if (patch.isFeatured !== undefined) {
      fields.push("is_featured = ?");
      values.push(patch.isFeatured ? 1 : 0);
    }
    if (patch.isActive !== undefined) {
      fields.push("is_active = ?");
      values.push(patch.isActive ? 1 : 0);
    }
    if (fields.length > 0) {
      values.push(id);
      await dbExecute(`UPDATE videos SET ${fields.join(", ")} WHERE id = ?`, values);
    }
  } else {
    const items = readJsonVideos();
    const target = items.find((v) => v.id === id);
    if (!target) throw new Error("Video not found.");
    if (patch.isFeatured) {
      for (const item of items) item.isFeatured = item.id === id;
    }
    if (patch.title !== undefined) target.title = patch.title.trim();
    if (patch.category !== undefined) target.category = patch.category.trim();
    if (patch.isFeatured !== undefined) target.isFeatured = patch.isFeatured;
    if (patch.isActive !== undefined) target.isActive = patch.isActive;
    writeJsonVideos(items);
  }

  await rebuildVideoGalleryPages();
}

export async function deleteVideoRecord(id: number): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureMysqlVideosSeeded();
    await dbExecute("DELETE FROM videos WHERE id = ?", [id]);
  } else {
    const items = readJsonVideos().filter((v) => v.id !== id);
    writeJsonVideos(items);
  }

  await rebuildVideoGalleryPages();
}
