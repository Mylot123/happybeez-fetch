import { z } from "zod";

export const backlinkInput = z.object({
  domain: z.string().trim().min(3).max(253).transform((value) => value.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase()).pipe(z.string().regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i, "Vul een geldig domein in.")),
  status: z.enum(["live", "new", "lost"]).default("live"),
  offset: z.number().int().min(0).max(100000).default(0),
});

export type BacklinkSummary = { rank?: number; backlinks?: number; referring_domains?: number; referring_main_domains?: number; backlinks_spam_score?: number };
export type Backlink = { domain_from?: string; url_from?: string; url_to?: string; anchor?: string; dofollow?: boolean; domain_from_rank?: number; is_new?: boolean; is_lost?: boolean; first_seen?: string; last_seen?: string };
export type ReferringDomain = { domain?: string; rank?: number; backlinks?: number; backlinks_spam_score?: number };
export type BacklinkList = { total_count?: number; items?: Backlink[] };
export type BacklinkReport = { domain: string; checkedAt: string; summary: BacklinkSummary | null; domains: ReferringDomain[]; links: Backlink[]; total: number; errors: string[] };

type Envelope<T> = { status_code: number; status_message: string; tasks?: { status_code: number; status_message: string; result: T[] | null }[] };
export function readBacklinkResponse<T>(json: Envelope<T>): T[] {
  if (json.status_code !== 20000) throw new Error(`DataForSEO ${json.status_code}: ${json.status_message}`);
  return (json.tasks ?? []).flatMap((task) => {
    if (task.status_code !== 20000) throw new Error(`DataForSEO ${task.status_code}: ${task.status_message}`);
    return task.result ?? [];
  });
}

export function safeLink(value?: string): string | undefined {
  if (!value) return undefined;
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}