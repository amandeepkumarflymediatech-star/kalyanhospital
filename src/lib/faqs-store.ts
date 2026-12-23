import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import type { RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, ensureSchemaUpgrades, isMysqlConfigured } from "@/lib/db";
import { escapeHtml, stripHtmlToText } from "@/lib/blog-template";
import { getCacheEpoch, invalidateLocalDataCache } from "@/lib/site-data";

const FAQS_JSON_PATH = path.join(process.cwd(), "migration-data", "faqs.json");

export type FaqPlacement = "both" | "home" | "faqs_page" | "page" | "all_pages";

export interface FaqItem {
  id: number;
  question: string;
  answerHtml: string;
  category: string;
  placement: FaqPlacement;
  targetSlug: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export function normalizeFaqSlug(raw?: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+/i, "")
    .split("?")[0]
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^-|-$/g, "");
}

function readJsonFaqs(): FaqItem[] {
  if (!fs.existsSync(FAQS_JSON_PATH)) return [];
  const raw = JSON.parse(fs.readFileSync(FAQS_JSON_PATH, "utf8")) as {
    items?: FaqItem[];
  };
  return raw.items || [];
}

function writeJsonFaqs(items: FaqItem[]): void {
  fs.writeFileSync(FAQS_JSON_PATH, JSON.stringify({ items }, null, 2), "utf8");
}

async function ensureMysqlFaqsSeeded(): Promise<void> {
  await ensureSchemaUpgrades();
  interface CountRow extends RowDataPacket {
    cnt: number;
  }
  const rows = await dbQuery<CountRow[]>("SELECT COUNT(*) AS cnt FROM faqs");
  if ((rows[0]?.cnt || 0) === 0) {
    const seedItems = readJsonFaqs();
    for (const f of seedItems) {
      await dbExecute(
        "INSERT INTO faqs (question, answer_html, category, placement, target_slug, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          f.question,
          f.answerHtml,
          f.category || "Orthopedics",
          f.placement || "both",
          normalizeFaqSlug(f.targetSlug),
          f.sortOrder || 1,
          f.isActive ? 1 : 0,
        ]
      );
    }
  }
}

const FAQ_TTL_MS = 60_000;
const faqMemCache = new Map<string, { epoch: number; expiresAt: number; items: FaqItem[] }>();

function getCachedFaqQuery(key: string): FaqItem[] | null {
  const hit = faqMemCache.get(key);
  if (hit && hit.epoch === getCacheEpoch() && hit.expiresAt > Date.now()) {
    return hit.items;
  }
  return null;
}

function setCachedFaqQuery(key: string, items: FaqItem[]): FaqItem[] {
  faqMemCache.set(key, {
    epoch: getCacheEpoch(),
    expiresAt: Date.now() + FAQ_TTL_MS,
    items,
  });
  return items;
}

async function loadActiveFaqsUncached(target: "home" | "faqs_page"): Promise<FaqItem[]> {
  const cacheKey = `active:${target}`;
  const hit = getCachedFaqQuery(cacheKey);
  if (hit) return hit;

  const pageSlugAlias = target === "home" ? "home" : "faqs";
  if (isMysqlConfigured()) {
    try {
      await ensureMysqlFaqsSeeded();
      interface FaqRow extends RowDataPacket {
        id: number;
        question: string;
        answer_html: string;
        category: string;
        placement: FaqPlacement;
        target_slug: string;
        sort_order: number;
        is_active: number;
      }
      const rows = await dbQuery<FaqRow[]>(
        "SELECT id, question, answer_html, category, placement, target_slug, sort_order, is_active FROM faqs WHERE is_active = 1 AND (placement = 'both' OR placement = 'all_pages' OR placement = ? OR (placement = 'page' AND target_slug = ?)) ORDER BY sort_order ASC, id ASC",
        [target, pageSlugAlias]
      );
      return setCachedFaqQuery(
        cacheKey,
        rows.map((r) => ({
          id: r.id,
          question: r.question,
          answerHtml: r.answer_html,
          category: r.category,
          placement: r.placement,
          targetSlug: r.target_slug || "",
          sortOrder: r.sort_order,
          isActive: Boolean(r.is_active),
        }))
      );
    } catch (err) {
      console.warn(
        "[faqs-store] MySQL getActiveFaqs failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  return setCachedFaqQuery(
    cacheKey,
    readJsonFaqs()
      .filter(
        (f) =>
          f.isActive &&
          (f.placement === "both" ||
            f.placement === "all_pages" ||
            f.placement === target ||
            (f.placement === "page" && normalizeFaqSlug(f.targetSlug) === pageSlugAlias))
      )
      .map((f) => ({ ...f, targetSlug: f.targetSlug || "" }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  );
}

export const getActiveFaqs = cache(loadActiveFaqsUncached);

async function loadActiveFaqsByPlacementsUncached(
  placements: FaqPlacement[]
): Promise<FaqItem[]> {
  if (!placements.length) return [];
  const cacheKey = `placements:${placements.slice().sort().join(",")}`;
  const hit = getCachedFaqQuery(cacheKey);
  if (hit) return hit;

  if (isMysqlConfigured()) {
    try {
      await ensureMysqlFaqsSeeded();
      interface FaqRow extends RowDataPacket {
        id: number;
        question: string;
        answer_html: string;
        category: string;
        placement: FaqPlacement;
        target_slug: string;
        sort_order: number;
        is_active: number;
      }
      const placeholders = placements.map(() => "?").join(", ");
      const rows = await dbQuery<FaqRow[]>(
        `SELECT id, question, answer_html, category, placement, target_slug, sort_order, is_active FROM faqs WHERE is_active = 1 AND placement IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
        placements
      );
      return setCachedFaqQuery(
        cacheKey,
        rows.map((r) => ({
          id: r.id,
          question: r.question,
          answerHtml: r.answer_html,
          category: r.category,
          placement: r.placement,
          targetSlug: r.target_slug || "",
          sortOrder: r.sort_order,
          isActive: Boolean(r.is_active),
        }))
      );
    } catch (err) {
      console.warn(
        "[faqs-store] MySQL getActiveFaqsByPlacements failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  const allowed = new Set(placements);
  return setCachedFaqQuery(
    cacheKey,
    readJsonFaqs()
      .filter((f) => f.isActive && allowed.has(f.placement))
      .map((f) => ({ ...f, targetSlug: f.targetSlug || "" }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  );
}

export const getActiveFaqsByPlacements = cache(loadActiveFaqsByPlacementsUncached);

function dedupeFaqsByQuestion(items: FaqItem[]): FaqItem[] {
  const seen = new Set<string>();
  const out: FaqItem[] = [];
  for (const item of items) {
    const key = item.question.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export async function getEffectivePageFaqsForSchema(
  slug: string,
  mainHtml: string
): Promise<FaqItem[]> {
  const [pageSpecific, allPagesFaqs] = await Promise.all([
    getActiveFaqsForPage(slug),
    getActiveFaqsByPlacements(["all_pages"]),
  ]);

  if (pageSpecific.length > 0) {
    return dedupeFaqsByQuestion([...pageSpecific, ...allPagesFaqs]);
  }

  const extracted = extractExistingDetailsFaqs(mainHtml);
  if (extracted.length > 0) {
    const mapped: FaqItem[] = extracted.map((item, idx) => ({
      id: -(idx + 1),
      question: item.question,
      answerHtml: item.answerHtml,
      category: "Orthopedics",
      placement: "page",
      targetSlug: normalizeFaqSlug(slug),
      sortOrder: idx + 1,
      isActive: true,
    }));
    return dedupeFaqsByQuestion([...mapped, ...allPagesFaqs]);
  }

  if (allPagesFaqs.length > 0) {
    return allPagesFaqs;
  }

  // Site-wide dynamic fallback so every page has an up-to-date FAQPage schema in <head>
  return getActiveFaqsByPlacements(["both", "all_pages"]);
}

export async function getActiveFaqsForPage(slug: string): Promise<FaqItem[]> {
  const cleanSlug = normalizeFaqSlug(slug);
  if (!cleanSlug) return [];

  if (isMysqlConfigured()) {
    try {
      await ensureMysqlFaqsSeeded();
      interface FaqRow extends RowDataPacket {
        id: number;
        question: string;
        answer_html: string;
        category: string;
        placement: FaqPlacement;
        target_slug: string;
        sort_order: number;
        is_active: number;
      }
      const rows = await dbQuery<FaqRow[]>(
        "SELECT id, question, answer_html, category, placement, target_slug, sort_order, is_active FROM faqs WHERE is_active = 1 AND placement = 'page' AND target_slug = ? ORDER BY sort_order ASC, id ASC",
        [cleanSlug]
      );
      return rows.map((r) => ({
        id: r.id,
        question: r.question,
        answerHtml: r.answer_html,
        category: r.category,
        placement: r.placement,
        targetSlug: r.target_slug || "",
        sortOrder: r.sort_order,
        isActive: Boolean(r.is_active),
      }));
    } catch (err) {
      console.warn(
        "[faqs-store] MySQL getActiveFaqsForPage failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  return readJsonFaqs()
    .filter(
      (f) =>
        f.isActive &&
        f.placement === "page" &&
        normalizeFaqSlug(f.targetSlug) === cleanSlug
    )
    .map((f) => ({ ...f, targetSlug: f.targetSlug || "" }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

export async function listAdminFaqs(opts: {
  page?: number;
  limit?: number;
  search?: string;
  placement?: string;
  targetSlug?: string;
}): Promise<{
  items: FaqItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  storage: "mysql" | "json";
}> {
  const limit = Math.min(Math.max(opts.limit || 8, 1), 100);
  const requestedPage = Math.max(opts.page || 1, 1);
  const search = (opts.search || "").trim().toLowerCase();
  const placement = (opts.placement || "all").trim();
  const targetSlug = normalizeFaqSlug(opts.targetSlug);

  if (isMysqlConfigured()) {
    await ensureMysqlFaqsSeeded();
    const where: string[] = ["1=1"];
    const params: (string | number)[] = [];

    if (placement && placement !== "all") {
      where.push("placement = ?");
      params.push(placement);
    }
    if (targetSlug) {
      where.push("target_slug = ?");
      params.push(targetSlug);
    }
    if (search) {
      where.push("(LOWER(question) LIKE ? OR LOWER(answer_html) LIKE ? OR LOWER(category) LIKE ? OR LOWER(target_slug) LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    interface CountRow extends RowDataPacket {
      cnt: number;
    }
    const countRows = await dbQuery<CountRow[]>(
      `SELECT COUNT(*) AS cnt FROM faqs WHERE ${where.join(" AND ")}`,
      params
    );
    const total = Number(countRows[0]?.cnt || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * limit;

    interface FaqRow extends RowDataPacket {
      id: number;
      question: string;
      answer_html: string;
      category: string;
      placement: FaqPlacement;
      target_slug: string;
      sort_order: number;
      is_active: number;
      created_at: Date;
      updated_at: Date;
    }
    const rows = await dbQuery<FaqRow[]>(
      `SELECT id, question, answer_html, category, placement, target_slug, sort_order, is_active, created_at, updated_at
       FROM faqs
       WHERE ${where.join(" AND ")}
       ORDER BY sort_order ASC, id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    return {
      storage: "mysql",
      total,
      page,
      limit,
      totalPages,
      items: rows.map((r) => ({
        id: r.id,
        question: r.question,
        answerHtml: r.answer_html,
        category: r.category,
        placement: r.placement,
        targetSlug: r.target_slug || "",
        sortOrder: r.sort_order,
        isActive: Boolean(r.is_active),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
      })),
    };
  }

  const all = readJsonFaqs()
    .map((f) => ({ ...f, targetSlug: f.targetSlug || "" }))
    .filter((f) => {
      if (placement && placement !== "all" && f.placement !== placement) return false;
      if (targetSlug && normalizeFaqSlug(f.targetSlug) !== targetSlug) return false;
      if (search) {
        const hay = `${f.question} ${f.answerHtml} ${f.category} ${f.targetSlug}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id);

  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  return {
    storage: "json",
    total,
    page,
    limit,
    totalPages,
    items: all.slice(offset, offset + limit),
  };
}

export async function getFaqById(id: number): Promise<FaqItem | null> {
  if (isMysqlConfigured()) {
    await ensureMysqlFaqsSeeded();
    interface FaqRow extends RowDataPacket {
      id: number;
      question: string;
      answer_html: string;
      category: string;
      placement: FaqPlacement;
      target_slug: string;
      sort_order: number;
      is_active: number;
    }
    const rows = await dbQuery<FaqRow[]>(
      "SELECT id, question, answer_html, category, placement, target_slug, sort_order, is_active FROM faqs WHERE id = ? LIMIT 1",
      [id]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      question: r.question,
      answerHtml: r.answer_html,
      category: r.category,
      placement: r.placement,
      targetSlug: r.target_slug || "",
      sortOrder: r.sort_order,
      isActive: Boolean(r.is_active),
    };
  }

  const found = readJsonFaqs().find((f) => f.id === id);
  return found ? { ...found, targetSlug: found.targetSlug || "" } : null;
}

export async function upsertFaq(input: {
  id?: number;
  question: string;
  answerHtml: string;
  category?: string;
  placement?: FaqPlacement;
  targetSlug?: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<FaqItem> {
  const question = (input.question || "").trim();
  const answerHtml = (input.answerHtml || "").trim();
  if (!question || !answerHtml) {
    throw new Error("Question and Answer are required.");
  }

  const category = (input.category || "Orthopedics").trim();
  const placement: FaqPlacement =
    input.placement === "home" ||
    input.placement === "faqs_page" ||
    input.placement === "page" ||
    input.placement === "all_pages"
      ? input.placement
      : "both";
  const targetSlug = placement === "page" ? normalizeFaqSlug(input.targetSlug) : "";
  if (placement === "page" && !targetSlug) {
    throw new Error("Target Page / Blog slug is required for Particular Page FAQs.");
  }
  const sortOrder = Number.isFinite(Number(input.sortOrder))
    ? Number(input.sortOrder)
    : 1;
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : true;

  if (isMysqlConfigured()) {
    await ensureMysqlFaqsSeeded();
    if (input.id) {
      await dbExecute(
        "UPDATE faqs SET question = ?, answer_html = ?, category = ?, placement = ?, target_slug = ?, sort_order = ?, is_active = ? WHERE id = ?",
        [
          question,
          answerHtml,
          category,
          placement,
          targetSlug,
          sortOrder,
          isActive ? 1 : 0,
          input.id,
        ]
      );
      invalidateLocalDataCache();
      return (await getFaqById(input.id))!;
    }

    const res = await dbExecute(
      "INSERT INTO faqs (question, answer_html, category, placement, target_slug, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [question, answerHtml, category, placement, targetSlug, sortOrder, isActive ? 1 : 0]
    );
    invalidateLocalDataCache();
    return (await getFaqById(res.insertId))!;
  }

  const list = readJsonFaqs();
  const now = new Date().toISOString();
  if (input.id) {
    const idx = list.findIndex((f) => f.id === input.id);
    if (idx === -1) throw new Error("FAQ not found.");
    list[idx] = {
      ...list[idx],
      question,
      answerHtml,
      category,
      placement,
      targetSlug,
      sortOrder,
      isActive,
      updatedAt: now,
    };
    writeJsonFaqs(list);
    invalidateLocalDataCache();
    return list[idx];
  }

  const nextId = list.reduce((m, f) => Math.max(m, f.id), 0) + 1;
  const created: FaqItem = {
    id: nextId,
    question,
    answerHtml,
    category,
    placement,
    targetSlug,
    sortOrder,
    isActive,
    createdAt: now,
    updatedAt: now,
  };
  list.push(created);
  writeJsonFaqs(list);
  invalidateLocalDataCache();
  return created;
}

export async function deleteFaq(id: number): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureMysqlFaqsSeeded();
    const res = await dbExecute("DELETE FROM faqs WHERE id = ?", [id]);
    if (res.affectedRows === 0) throw new Error("FAQ not found.");
    invalidateLocalDataCache();
    return;
  }

  const list = readJsonFaqs();
  const next = list.filter((f) => f.id !== id);
  if (next.length === list.length) throw new Error("FAQ not found.");
  writeJsonFaqs(next);
  invalidateLocalDataCache();
}

function renderHomeFaqCard(faq: FaqItem, index: number): string {
  const numStr = String(index + 1).padStart(2, "0");
  const isFirst = index === 0;
  const formattedAns = /<(p|ul|ol|div|h\d)\b/i.test(faq.answerHtml)
    ? faq.answerHtml
    : `<p>${faq.answerHtml}</p>`;

  return `
    <div class="kalyan-faq-card${isFirst ? " active" : ""}" data-faq-id="faq-${faq.id}">
      <button type="button" class="kalyan-faq-header" aria-expanded="${isFirst ? "true" : "false"}">
        <span class="kalyan-faq-num">${numStr}</span>
        <span class="kalyan-faq-question">${escapeHtml(faq.question)}</span>
        <span class="kalyan-faq-icon"><i class="fa-solid fa-plus"></i></span>
      </button>
      <div class="kalyan-faq-body" style="display: ${isFirst ? "block" : "none"};">
        <div class="kalyan-faq-content">${formattedAns}</div>
      </div>
    </div>`;
}

export function injectDynamicHomeFaqs(mainHtml: string, faqs: FaqItem[]): string {
  if (!faqs.length) return mainHtml;
  const mid = Math.ceil(faqs.length / 2);
  const leftCards = faqs
    .slice(0, mid)
    .map((f, idx) => renderHomeFaqCard(f, idx))
    .join("\n");
  const rightCards = faqs
    .slice(mid)
    .map((f, idx) => renderHomeFaqCard(f, mid + idx))
    .join("\n");

  const replacementRow = `<div class="row cs_gap_y_24 align-items-start">
      <div class="col-lg-6"><div class="kalyan-faq-column">${leftCards}</div></div>
      <div class="col-lg-6"><div class="kalyan-faq-column">${rightCards}</div></div>
    </div>`;

  // Replace the existing static FAQ row inside <section class="kalyan-faq-section..." id="faqs">
  const faqSectionRe =
    /(<section[^>]*id="faqs"[^>]*>[\s\S]*?<div\s+class="row cs_gap_y_24 align-items-start">)[\s\S]*?(<\/div>\s*<\/section>)/i;
  if (faqSectionRe.test(mainHtml)) {
    return mainHtml.replace(
      /(<section[^>]*id="faqs"[^>]*>[\s\S]*?)<div\s+class="row cs_gap_y_24 align-items-start">[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
      `$1${replacementRow}\n  </div>\n</section>`
    );
  }
  return mainHtml;
}

export function injectDynamicFaqsPage(mainHtml: string, faqs: FaqItem[]): string {
  if (!faqs.length) return mainHtml;

  const cardsHtml = faqs
    .map((f, idx) => {
      const numStr = String(idx + 1).padStart(2, "0");
      const formattedAns = /<(p|ul|ol|div|h\d)\b/i.test(f.answerHtml)
        ? f.answerHtml
        : `<p>${f.answerHtml}</p>`;
      return `
      <div class="kalyan-faq-card${idx === 0 ? " active" : ""}" data-faq-id="faq-page-${f.id}" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; margin-bottom:14px; overflow:hidden;">
        <button type="button" class="kalyan-faq-header" aria-expanded="${idx === 0 ? "true" : "false"}" style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:14px; padding:18px 22px; background:#ffffff; border:none; text-align:left; cursor:pointer; font-weight:700; color:#0f172a;">
          <span style="display:flex; align-items:center; gap:12px;">
            <span class="kalyan-faq-num" style="background:#fef2f2; color:#db261d; font-size:0.8rem; font-weight:800; padding:4px 10px; border-radius:8px;">${numStr}</span>
            <span class="kalyan-faq-question" style="font-size:1.02rem; line-height:1.45;">${escapeHtml(f.question)}</span>
          </span>
          <span style="font-size:0.75rem; color:#64748b; white-space:nowrap;">${escapeHtml(f.category)}</span>
        </button>
        <div class="kalyan-faq-body" style="display:${idx === 0 ? "block" : "none"}; padding:0 22px 18px; color:#475569; font-size:0.95rem; line-height:1.7;">
          <div class="kalyan-faq-content">${formattedAns}</div>
        </div>
      </div>`;
    })
    .join("\n");

  const dynamicSection = `
  <section id="dynamic-hospital-faqs" style="max-width:1300px; margin:0 auto; padding:24px 16px 40px;">
    <div style="margin-bottom:20px;">
      <h2 style="font-size:1.65rem; font-weight:700; color:#0f172a; margin:0 0 6px;">Frequently Asked Orthopaedic &amp; Spine Questions (${faqs.length})</h2>
      <p style="color:#475569; font-size:0.95rem; margin:0;">Updated clinical answers from Kalyan Hospital specialists.</p>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:16px; align-items:start;">
      ${cardsHtml}
    </div>
  </section>`;

  // Inject right after the closing </section> of the /faqs/ hero section
  if (/(<\/section>\s*<!--\s*MAIN BODY CONTENT)/i.test(mainHtml)) {
    return mainHtml.replace(
      /(<\/section>\s*<!--\s*MAIN BODY CONTENT)/i,
      `</section>\n${dynamicSection}\n<!-- MAIN BODY CONTENT`
    );
  }
  return dynamicSection + "\n" + mainHtml;
}

export function extractExistingDetailsFaqs(mainHtml: string): Array<{
  question: string;
  answerHtml: string;
}> {
  const results: Array<{ question: string; answerHtml: string }> = [];
  const faqSectionMatch = mainHtml.match(
    /<section[^>]*>(?:(?!<\/section>)[\s\S])*?Frequently Ask(?:(?!<\/section>)[\s\S])*?<\/section>/i
  );
  const scope = faqSectionMatch ? faqSectionMatch[0] : mainHtml;
  const detailsRe = /<details\b[^>]*>([\s\S]*?)<\/details>/gi;
  let m: RegExpExecArray | null;
  while ((m = detailsRe.exec(scope)) !== null) {
    const inner = m[1];
    const sumMatch = inner.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    if (!sumMatch) continue;
    const sumRaw = sumMatch[1]
      .replace(/<svg[\s\S]*?<\/svg>/gi, "")
      .replace(/<i\b[^>]*>[\s\S]*?<\/i>/gi, "");
    const question = stripHtmlToText(sumRaw)
      .replace(/^\d+[\.\)]\s*/, "")
      .trim();
    const afterSummary = inner
      .slice((sumMatch.index || 0) + sumMatch[0].length)
      .trim();
    const divMatch = afterSummary.match(/^<div\b[^>]*>([\s\S]*)<\/div>$/i);
    const answerHtml = (divMatch ? divMatch[1] : afterSummary).trim();
    if (question && answerHtml) {
      results.push({ question, answerHtml });
    }
  }
  return results;
}

export function injectDynamicPageFaqs(mainHtml: string, faqs: FaqItem[]): string {
  if (!faqs.length) return mainHtml;

  const detailsItemsHtml = faqs
    .map((f, idx) => {
      const formattedAns = /<(p|ul|ol|div|h\d)\b/i.test(f.answerHtml)
        ? f.answerHtml
        : `<p>${f.answerHtml}</p>`;
      return `
      <details class="kalyan-page-faq-item group" ${idx === 0 ? "open" : ""}>
        <summary class="kalyan-page-faq-summary">
          <span>${idx + 1}. ${escapeHtml(f.question)}</span>
          <span class="kalyan-page-faq-chevron" aria-hidden="true">+</span>
        </summary>
        <div class="kalyan-page-faq-answer">${formattedAns}</div>
      </details>`;
    })
    .join("\n");

  const scopedStyles = `<style>
    .kalyan-page-faq-list { display: flex; flex-direction: column; gap: 12px; }
    .kalyan-page-faq-item { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 20px; box-shadow: 0 1px 2px rgba(15,23,42,0.04); transition: border-color 0.2s, box-shadow 0.2s; }
    .kalyan-page-faq-item[open] { border-color: rgba(219,38,29,0.45); box-shadow: 0 10px 22px -6px rgba(219,38,29,0.08); }
    .kalyan-page-faq-summary { display: flex; align-items: center; justify-content: space-between; gap: 14px; cursor: pointer; font-weight: 700; font-size: 1rem; color: #0f172a; list-style: none; user-select: none; }
    .kalyan-page-faq-summary::-webkit-details-marker { display: none; }
    .kalyan-page-faq-chevron { width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; background: #fef2f2; color: #db261d; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.05rem; transition: transform 0.2s; }
    .kalyan-page-faq-item[open] .kalyan-page-faq-chevron { transform: rotate(45deg); background: #db261d; color: #ffffff; }
    .kalyan-page-faq-answer { margin-top: 12px; padding-top: 10px; border-top: 1px solid #f1f5f9; color: #475569; font-size: 0.95rem; line-height: 1.7; }
    .kalyan-page-faq-answer p:last-child { margin-bottom: 0; }
  </style>`;

  // 1. If the page already has a Frequently Asked Questions <section> with <details>, replace its list inside that section
  const existingSectionRe =
    /(<section[^>]*>(?:(?!<\/section>)[\s\S])*?Frequently Ask(?:(?!<\/section>)[\s\S])*?<\/div>\s*)<div[^>]*class="[^"]*space-y-(?:3\.5|4)[^"]*"[^>]*>(?:(?!<\/section>)[\s\S])*?(<\/section>)/i;
  if (existingSectionRe.test(mainHtml)) {
    return mainHtml.replace(
      existingSectionRe,
      `$1<div class="kalyan-page-faq-list">\n${detailsItemsHtml}\n</div>\n${scopedStyles}\n$2`
    );
  }

  const standaloneSection = `
<section id="page-dynamic-faqs" class="kalyan-page-faq-section" style="max-width:1300px; margin:28px auto; padding:24px 20px;">
  <div style="margin-bottom:18px;">
    <span style="display:inline-block; background:#fef2f2; color:#db261d; font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; padding:4px 12px; border-radius:999px; border:1px solid #fee2e2; margin-bottom:8px;">
      Frequently Asked Questions
    </span>
    <h2 style="font-size:1.6rem; font-weight:700; color:#0f172a; margin:0;">
      Frequently Asked Questions (${faqs.length})
    </h2>
  </div>
  <div class="kalyan-page-faq-list">
    ${detailsItemsHtml}
  </div>
  ${scopedStyles}
</section>`;

  // 2. If it is a blog article template with </article>, embed FAQs inside the article body column
  if (/<\/article>/i.test(mainHtml)) {
    return mainHtml.replace(
      /<\/article>/i,
      `\n<div style="margin-top:28px; padding-top:24px; border-top:1px solid #e2e8f0;">\n  <h2 style="font-size:1.45rem; font-weight:700; color:#0f172a; margin:0 0 14px;">Frequently Asked Questions</h2>\n  <div class="kalyan-page-faq-list">${detailsItemsHtml}</div>\n  ${scopedStyles}\n</div>\n</article>`
    );
  }

  // 3. Otherwise insert right before the booking/reachout section if present, or append cleanly
  const ctaMarkerRe =
    /(<!--\s*BOOK APPOINTMENT|<section[^>]*id="appointment-section"|<section[^>]*class="[^"]*kalyan-reachout-section)/i;
  if (ctaMarkerRe.test(mainHtml)) {
    return mainHtml.replace(ctaMarkerRe, `${standaloneSection}\n$1`);
  }

  return `${mainHtml}\n${standaloneSection}`;
}

export function buildFaqJsonLd(faqs: FaqItem[]): Record<string, unknown> | null {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: stripHtmlToText(f.answerHtml),
      },
    })),
  };
}

export function mergePageFaqJsonLd(
  existing: Array<Record<string, unknown>>,
  faqs: FaqItem[]
): Array<Record<string, unknown>> {
  const faqSchema = buildFaqJsonLd(faqs);
  if (!faqSchema) return existing;
  const filtered = existing.filter((item) => item?.["@type"] !== "FAQPage");
  return [...filtered, faqSchema];
}
