// Server-only: DataForSEO zoekvolume / CPC / concurrentie / intentie.
// Alleen via dynamische import binnen server-handlers gebruiken.
const DFS_BASE = "https://api.dataforseo.com/v3";

export function dfsAuthHeader(): string | null {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) return null;
  return `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`;
}

export function dbToLocation(code: string): { location_code: number; language_code: string } {
  const map: Record<string, { location_code: number; language_code: string }> = {
    nl: { location_code: 2528, language_code: "nl" },
    be: { location_code: 2056, language_code: "nl" },
    de: { location_code: 2276, language_code: "de" },
    us: { location_code: 2840, language_code: "en" },
    uk: { location_code: 2826, language_code: "en" },
  };
  return map[(code || "nl").toLowerCase()] ?? map.nl;
}

async function dfsPost<T>(path: string, body: unknown[]): Promise<T[]> {
  const auth = dfsAuthHeader();
  if (!auth) throw new Error("DATAFORSEO_LOGIN of DATAFORSEO_PASSWORD ontbreekt.");
  const res = await fetch(`${DFS_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`DataForSEO ${res.status}: ${text.slice(0, 300)}`);
  const json = JSON.parse(text) as { status_code?: number; status_message?: string; tasks?: Array<{ result: T[] | null }> };
  if (json.status_code && json.status_code >= 40000) throw new Error(`DataForSEO fout ${json.status_code}: ${json.status_message}`);
  return (json.tasks ?? []).flatMap((t) => t.result ?? []);
}

// ─────────────────────────────────────────────────────────────
// Zoekvolume / CPC / concurrentie / intentie ophalen.
// keyword_overview geeft velden op hoofdniveau (item.keyword, item.keyword_info).
// Woorden die Labs niet kent, halen we op via Google Ads search_volume.
// ─────────────────────────────────────────────────────────────
export type KwMetrics = { search_volume: number | null; cpc: number | null; competition: number | null; intent: string | null };

type DfsOverviewItem = {
  keyword?: string;
  keyword_info?: { search_volume?: number | null; cpc?: number | null; competition?: number | null };
  search_intent_info?: { main_intent?: string | null };
  keyword_data?: {
    keyword?: string;
    keyword_info?: { search_volume?: number | null; cpc?: number | null; competition?: number | null };
    search_intent_info?: { main_intent?: string | null };
  };
};

export async function fetchKeywordMetrics(
  keywords: string[],
  location_code: number,
  language_code: string,
): Promise<Map<string, KwMetrics>> {
  const out = new Map<string, KwMetrics>();
  const list = Array.from(new Set(keywords.map((k) => k.trim().toLowerCase()).filter(Boolean)));
  for (let i = 0; i < list.length; i += 700) {
    const batch = list.slice(i, i + 700);
    try {
      const res = await dfsPost<{ items?: DfsOverviewItem[] }>(
        "/dataforseo_labs/google/keyword_overview/live",
        [{ keywords: batch, location_code, language_code, include_serp_info: false }],
      );
      for (const it of res.flatMap((r) => r.items ?? [])) {
        const src = it.keyword_info ? it : (it.keyword_data ?? {});
        const kw = (src.keyword ?? it.keyword)?.toLowerCase().trim();
        if (!kw) continue;
        out.set(kw, {
          search_volume: src.keyword_info?.search_volume ?? null,
          cpc: src.keyword_info?.cpc ?? null,
          competition: src.keyword_info?.competition ?? null,
          intent: src.search_intent_info?.main_intent ?? null,
        });
      }
    } catch (e) {
      console.error("keyword_overview mislukt", e);
    }
  }
  // Reserve: Google Ads zoekvolume voor woorden zonder volume.
  const missing = list.filter((k) => out.get(k)?.search_volume == null && /^[\p{L}\p{N} ]{2,80}$/u.test(k));
  for (let i = 0; i < missing.length; i += 1000) {
    const batch = missing.slice(i, i + 1000);
    try {
      const res = await dfsPost<{ keyword?: string; search_volume?: number | null; cpc?: number | null; competition_index?: number | null }>(
        "/keywords_data/google_ads/search_volume/live",
        [{ keywords: batch, location_code, language_code }],
      );
      for (const r of res) {
        const kw = r.keyword?.toLowerCase().trim();
        if (!kw) continue;
        const prev = out.get(kw);
        out.set(kw, {
          search_volume: r.search_volume ?? prev?.search_volume ?? null,
          cpc: prev?.cpc ?? r.cpc ?? null,
          competition: prev?.competition ?? (r.competition_index != null ? r.competition_index / 100 : null),
          intent: prev?.intent ?? null,
        });
      }
    } catch (e) {
      console.error("google_ads search_volume mislukt", e);
    }
  }
  return out;
}

export async function writeKeywordMetrics(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  metrics: Map<string, KwMetrics>,
  domain: string,
  database: string,
): Promise<number> {
  let n = 0;
  for (const [kw, m] of metrics) {
    if (m.search_volume == null && m.cpc == null && m.intent == null) continue;
    const { data, error } = await supabase
      .from("seo_keywords")
      .update({ search_volume: m.search_volume, cpc: m.cpc, competition: m.competition, intent: m.intent })
      .eq("keyword", kw)
      .eq("domain", domain)
      .eq("database_code", database)
      .select("id");
    if (!error) n += (data ?? []).length;
    else console.error("update seo_keywords mislukt", error);
  }
  return n;
}

