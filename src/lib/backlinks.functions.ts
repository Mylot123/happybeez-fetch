import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { backlinkInput, type BacklinkSummary, type BacklinkList, type ReferringDomain, type BacklinkReport } from "./backlinks";

export const getBacklinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => backlinkInput.parse(input))
  .handler(async ({ data }): Promise<BacklinkReport> => {
    const { requestBacklinks } = await import("./backlinks.server");
    const base = { target: data.domain, rank_scale: "one_hundred", exclude_internal_backlinks: true };
    const status = data.status === "lost" ? "lost" : "live";
    const responses = await Promise.allSettled([
      requestBacklinks<BacklinkSummary>("summary", { target: data.domain, rank_scale: "one_hundred", backlinks_status_type: "live" }),
      requestBacklinks<{ items?: ReferringDomain[] }>("referring_domains", { ...base, backlinks_status_type: "live", limit: 20, order_by: ["rank,desc"] }),
      requestBacklinks<BacklinkList>("backlinks", { ...base, backlinks_status_type: status, limit: 50, offset: data.offset, order_by: ["domain_from_rank,desc"], ...(data.status === "new" ? { filters: ["is_new", "=", true] } : {}) }),
    ]);
    const [summary, domains, links] = responses;
    const errors = responses.flatMap((r, i) => r.status === "rejected" ? [`${["Statistieken", "Verwijzende websites", "Links"][i]}: ${r.reason instanceof Error ? r.reason.message : "Ophalen mislukt"}`] : []);
    return { domain: data.domain, checkedAt: new Date().toISOString(), summary: summary.status === "fulfilled" ? summary.value[0] ?? null : null, domains: domains.status === "fulfilled" ? domains.value[0]?.items ?? [] : [], links: links.status === "fulfilled" ? links.value[0]?.items ?? [] : [], total: links.status === "fulfilled" ? links.value[0]?.total_count ?? 0 : 0, errors };
  });