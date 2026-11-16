import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBacklinks } from "@/lib/backlinks.functions";
import { safeLink } from "@/lib/backlinks";

const number = (value?: number) => value == null ? "Niet beschikbaar" : value.toLocaleString("nl-NL");

export function SeoBacklinks({ domain }: { domain: string }) {
  const [status, setStatus] = useState<"live" | "new" | "lost">("live");
  const [offset, setOffset] = useState(0);
  const fetchBacklinks = useServerFn(getBacklinks);
  const query = useQuery({ queryKey: ["seo-backlinks", domain, status, offset], queryFn: () => fetchBacklinks({ data: { domain, status, offset } }), staleTime: 10 * 60 * 1000, retry: false, refetchOnWindowFocus: false });
  const report = query.data;
  const summary = report?.summary;
  const errors = query.error ? [query.error.message] : report?.errors ?? [];
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-heading text-xl text-ink">Backlinks naar {domain}</h2><p className="mt-1 text-xs text-muted-foreground">DataForSEO{report ? ` · Opgehaald ${new Date(report.checkedAt).toLocaleString("nl-NL")}` : ""}</p></div>
      <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} />Vernieuwen</Button>
    </div>
    {query.isPending ? <div className="flex items-center gap-2 py-12 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Backlinks ophalen…</div> : null}
    {errors.length > 0 ? <div role="alert" className="border border-destructive/30 bg-destructive/5 p-4 text-sm"><div className="flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="h-4 w-4" />Niet alle backlinkgegevens konden worden opgehaald.</div>{errors.map((error) => <p key={error} className="mt-2 break-words text-muted-foreground">{error}</p>)}</div> : null}
    {summary ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
      ["Actieve backlinks", number(summary.backlinks)],
      ["Verwijzende websites", number(summary.referring_main_domains ?? summary.referring_domains)],
      ["DataForSEO Rank", `${number(summary.rank)} / 100`],
      ["Spamscore links", `${number(summary.backlinks_spam_score)} / 100`],
    ].map(([label, value]) => <div key={label} className="border-b border-border py-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold text-ink">{value}</p></div>)}</div> : null}
    {report && !query.isPending ? <>
      <div><h3 className="mb-3 font-heading text-lg text-ink">Sterkste verwijzende websites</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr><th className="p-3">Website</th><th className="p-3">Rank / 100</th><th className="p-3">Backlinks</th></tr></thead><tbody>{report.domains.map((item, i) => <tr key={item.domain ?? i} className="border-b border-border"><td className="p-3 break-all">{item.domain}</td><td className="p-3">{number(item.rank)}</td><td className="p-3">{number(item.backlinks)}</td></tr>)}</tbody></table>{!report.domains.length ? <p className="py-5 text-sm text-muted-foreground">{errors.some((e) => e.startsWith("Verwijzende")) ? "Websites niet beschikbaar." : "Geen verwijzende websites gevonden in de DataForSEO-index."}</p> : null}</div></div>
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="font-heading text-lg text-ink">Links ({number(report.total)})</h3><div className="flex flex-wrap gap-1" role="group" aria-label="Backlinkstatus">{([["live", "Actief"], ["new", "Nieuw"], ["lost", "Verloren"]] as const).map(([value, label]) => <Button key={value} size="sm" variant={status === value ? "default" : "outline"} aria-pressed={status === value} onClick={() => { setStatus(value); setOffset(0); }}>{label}</Button>)}</div></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[700px] table-fixed text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr><th className="w-[30%] p-3">Verwijzende pagina</th><th className="w-[25%] p-3">Happybeez-pagina</th><th className="w-[20%] p-3">Ankertekst</th><th className="p-3">Linktype</th><th className="p-3">Rank / 100</th></tr></thead><tbody>{report.links.map((link, i) => <tr key={`${link.url_from}-${link.url_to}-${i}`} className="border-b border-border align-top"><td className="p-3"><PageLink url={link.url_from} /></td><td className="p-3"><PageLink url={link.url_to} /></td><td className="break-words p-3">{link.anchor || "Geen ankertekst"}</td><td className="p-3">{link.dofollow == null ? "Onbekend" : link.dofollow ? "Dofollow" : "Nofollow"}</td><td className="p-3">{number(link.domain_from_rank)}</td></tr>)}</tbody></table></div>
        {!report.links.length ? <p className="py-5 text-sm text-muted-foreground">{errors.some((e) => e.startsWith("Links:")) ? "Links niet beschikbaar." : "Geen links gevonden voor dit filter in de DataForSEO-index."}</p> : null}
        <div className="mt-4 flex items-center justify-between gap-2 text-sm text-muted-foreground"><span>{report.links.length ? `${offset + 1} tot ${offset + report.links.length} van ${number(report.total)}` : "0 resultaten"}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={!offset || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 50))}>Vorige</Button><Button variant="outline" size="sm" disabled={offset + 50 >= report.total || query.isFetching} onClick={() => setOffset(offset + 50)}>Volgende</Button></div></div>
      </div>
    </> : null}
  </section>;
}

function PageLink({ url }: { url?: string }) {
  const href = safeLink(url);
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline underline-offset-2">{url}<ExternalLink className="ml-1 inline h-3 w-3" /></a> : <span className="break-all">{url || "Onbekend"}</span>;
}