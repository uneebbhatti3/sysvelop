import { z } from "zod";
import { adminGuard, fail, ok, readJson } from "@/lib/api";
import { LIMITS } from "@/lib/content-schema";

const requestSchema = z.object({
  url: z
    .string()
    .trim()
    .url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "Enter a full website address starting with https://" }),
});

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|\d{1,3}(?:\.\d{1,3}){3}|\[.*\])$/i;

function isSafePublicUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname || PRIVATE_HOST.test(u.hostname) || !u.hostname.includes(".")) return null;
    return u;
  } catch {
    return null;
  }
}

function detectImageType(bytes: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}

async function fetchImage(url: string): Promise<{ bytes: Buffer; type: "image/png" | "image/jpeg" | "image/webp" } | null> {
  if (!isSafePublicUrl(url)) return null;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "SysvelopLogoFetcher/1.0" },
    });
    if (!res.ok || !isSafePublicUrl(res.url)) return null;
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > LIMITS.imageBytes * 3) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length < 100 || bytes.length > LIMITS.imageBytes * 3) return null;
    const type = detectImageType(bytes);
    if (!type) return null;
    return { bytes, type };
  } catch {
    return null;
  }
}

function extractCandidates(html: string, baseUrl: string): string[] {
  const found: { url: string; score: number }[] = [];
  const head = html.slice(0, 120_000);

  const linkTags = head.matchAll(/<link\b[^>]*>/gi);
  for (const [tag] of linkTags) {
    const rel = /\brel=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) continue;
    if (rel.includes("apple-touch-icon")) {
      found.push({ url: href, score: 100 });
    } else if (rel.includes("icon") && !rel.includes("mask-icon")) {
      const sizes = /\bsizes=["'](\d+)x\d+["']/i.exec(tag)?.[1];
      const sizeScore = sizes ? Math.min(Number(sizes), 256) / 4 : 20;
      const formatBonus = /\.(png|webp)(\?|$)/i.test(href) ? 30 : 0;
      found.push({ url: href, score: 40 + sizeScore + formatBonus });
    }
  }

  found.sort((a, b) => b.score - a.score);
  const resolved: string[] = [];
  for (const item of found) {
    try {
      const u = new URL(item.url, baseUrl).toString();
      if (!resolved.includes(u)) resolved.push(u);
    } catch {
      // ignore malformed URLs
    }
  }
  return resolved.slice(0, 4);
}

/** Fetches a client's logo from their website (HTML icons first, then Google high-res favicon fallback). */
export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const parsed = requestSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Enter a valid website URL.");

  const target = isSafePublicUrl(parsed.data.url);
  if (!target) return fail(422, "invalid", "Enter a public website address starting with https://");

  const candidates: string[] = [];
  try {
    const page = await fetch(target.toString(), {
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "SysvelopLogoFetcher/1.0", Accept: "text/html" },
    });
    if (page.ok && isSafePublicUrl(page.url)) {
      const html = await page.text();
      candidates.push(...extractCandidates(html, page.url));
    }
  } catch {
    // Fall back to favicon lookup if the site blocks or times out.
  }

  candidates.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(target.hostname)}&sz=256`);

  for (const candidate of candidates) {
    const img = await fetchImage(candidate);
    if (img) {
      return ok({
        dataUrl: `data:${img.type};base64,${img.bytes.toString("base64")}`,
        contentType: img.type,
      });
    }
  }

  return fail(404, "not_found", "Could not find a logo on that website. You can upload one manually below.");
}
