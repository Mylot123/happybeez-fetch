import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles, Loader2, CalendarRange, Check, Archive, History, RotateCcw, AlertTriangle, ArrowRight, Pencil, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StandaloneCampaigns } from "@/components/StandaloneCampaigns";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentOrg } from "@/hooks/use-current-org";
import { amsterdamDate, monthWindow } from "@/lib/campaign-planning";
import {
  generateCampaignPlan,
  setCampaignPlanStatus,
  restoreCampaignPlanVersion,
  updateCampaignPlanMeta,
  regenerateCampaignWeek,
} from "@/lib/campaigns.functions";


export const Route = createFileRoute("/campagnes")({
  head: () => ({
    meta: [
      { title: "Campagneplanner | Happybeez Social Studio" },
      { name: "description", content: "Plan Happybeez-campagnes voor de komende zes maanden met maandthema’s en weekblokken." },
      { property: "og:title", content: "Campagneplanner | Happybeez Social Studio" },
      { property: "og:description", content: "Plan Happybeez-campagnes voor de komende zes maanden met maandthema’s en weekblokken." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <ProtectedRoute>
      <CampagnesPage />
    </ProtectedRoute>
  ),
});

const MONTHS = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

const STATUS_LABEL: Record<string, string> = {
  concept: "Concept",
  approved: "Goedgekeurd",
  active: "Actief",
  archived: "Archief",
};

function CampagnesPage() {
  const { currentOrgId } = useCurrentOrg();
  const today = amsterdamDate();
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [windowOffset, setWindowOffset] = useState(0);
  const visibleMonths = useMemo(() => monthWindow(today, windowOffset), [today, windowOffset]);
  const firstMonth = visibleMonths[0];
  const lastMonth = visibleMonths[5];
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [editTheme, setEditTheme] = useState(false);
  const [themeDraft, setThemeDraft] = useState("");
  const [goalDraft, setGoalDraft] = useState("");
  const [summaryDraft, setSummaryDraft] = useState("");
  const [savingTheme, setSavingTheme] = useState(false);
  const [weekTarget, setWeekTarget] = useState<string | null>(null);
  const [weekInstruction, setWeekInstruction] = useState("");
  const [regenId, setRegenId] = useState<string | null>(null);
  const gen = useServerFn(generateCampaignPlan);
  const setStatus = useServerFn(setCampaignPlanStatus);
  const restoreFn = useServerFn(restoreCampaignPlanVersion);
  const updateMeta = useServerFn(updateCampaignPlanMeta);
  const regenWeek = useServerFn(regenerateCampaignWeek);
  const qc = useQueryClient();

  const planQuery = useQuery({
    queryKey: ["campaign-plan", currentOrgId, year, month],
    enabled: !!currentOrgId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_plans")
        .select("id, theme, goal, summary, status, month, year")
        .eq("org_id", currentOrgId ?? "")
        .eq("year", year)
        .eq("month", month)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const blocksQuery = useQuery({
    queryKey: ["campaign-blocks", planQuery.data?.id],
    enabled: !!planQuery.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_blocks")
        .select("id, name, pillar, week, hook, platforms, notes, sort_order")
        .eq("plan_id", planQuery.data?.id ?? "")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const versionsQuery = useQuery({
    queryKey: ["campaign-plan-versions", planQuery.data?.id],
    enabled: !!planQuery.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_plan_versions")
        .select("id, created_at, prev_status, snapshot")
        .eq("plan_id", planQuery.data?.id ?? "")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });

  const windowPlansQuery = useQuery({
    queryKey: ["campaign-plans-window", currentOrgId, firstMonth?.key, lastMonth?.key],
    enabled: !!currentOrgId && !!firstMonth && !!lastMonth,
    queryFn: async () => {
      if (!currentOrgId || !firstMonth || !lastMonth) return [];
      const { data, error } = await supabase
        .from("campaign_plans")
        .select("id, year, month, theme, status")
        .eq("org_id", currentOrgId)
        .gte("year", firstMonth.year)
        .lte("year", lastMonth.year);
      if (error) throw error;
      return data ?? [];
    },
  });

  const windowPostsQuery = useQuery({
    queryKey: ["calendar-window-counts", currentOrgId, firstMonth?.key, lastMonth?.key],
    enabled: !!currentOrgId && !!firstMonth && !!lastMonth,
    queryFn: async () => {
      if (!currentOrgId || !firstMonth || !lastMonth) return {};
      const counts: Record<string, number> = {};
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("content_calendar_items")
          .select("id,publish_date")
          .eq("org_id", currentOrgId)
          .gte("publish_date", firstMonth.start)
          .lte("publish_date", lastMonth.end)
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        for (const row of data ?? []) {
          if (!row.publish_date) continue;
          const key = row.publish_date.slice(0, 7);
          counts[key] = (counts[key] ?? 0) + 1;
        }
        if (!data || data.length < 1000) break;
      }
      return counts;
    },
  });

  const browse = (offset: number) => {
    setWindowOffset(offset);
    const first = monthWindow(today, offset)[0];
    if (first) { setMonth(first.month); setYear(first.year); }
    setEditTheme(false);
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["campaign-plan", currentOrgId, year, month] });
    qc.invalidateQueries({ queryKey: ["campaign-blocks"] });
    qc.invalidateQueries({ queryKey: ["campaign-plan-versions"] });
    qc.invalidateQueries({ queryKey: ["campaign-plans-window", currentOrgId] });
  };

  const runGenerate = async () => {
    if (!currentOrgId) return;
    setBusy(true);
    try {
      await gen({ data: { org_id: currentOrgId, month, year, ...(extra ? { extraContext: extra } : {}) } });
      toast.success("Maandplan gegenereerd");
      setExtra("");
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Genereren mislukt");
    } finally {
      setBusy(false);
    }
  };

  const onGenerateClick = () => {
    const status = planQuery.data?.status;
    if (status === "approved" || status === "active") {
      setConfirmOpen(true);
      return;
    }
    void runGenerate();
  };

  const onConfirmRegenerate = async () => {
    setConfirmOpen(false);
    await runGenerate();
  };

  const changeStatus = async (status: "concept" | "approved" | "active" | "archived") => {
    if (!planQuery.data?.id) return;
    try {
      await setStatus({ data: { plan_id: planQuery.data.id, status } });
      toast.success(`Status: ${STATUS_LABEL[status]}`);
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Kon status niet wijzigen");
    }
  };

  const saveTheme = async () => {
    if (!planQuery.data?.id) return;
    if (!themeDraft.trim()) return toast.error("Geef het thema een naam");
    setSavingTheme(true);
    try {
      await updateMeta({
        data: {
          plan_id: planQuery.data.id,
          theme: themeDraft,
          goal: goalDraft,
          summary: summaryDraft,
        },
      });
      toast.success("Thema bijgewerkt");
      setEditTheme(false);
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Opslaan mislukt");
    } finally {
      setSavingTheme(false);
    }
  };

  const runWeekRegen = async (blockId: string) => {
    if (!planQuery.data?.id) return;
    setRegenId(blockId);
    try {
      await regenWeek({
        data: {
          plan_id: planQuery.data.id,
          block_id: blockId,
          ...(weekInstruction.trim() ? { instruction: weekInstruction.trim() } : {}),
        },
      });
      toast.success("Week opnieuw gegenereerd");
      setWeekTarget(null);
      setWeekInstruction("");
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Genereren mislukt");
    } finally {
      setRegenId(null);
    }
  };

  const onRestore = async (versionId: string) => {
    setRestoringId(versionId);
    try {
      await restoreFn({ data: { version_id: versionId } });
      toast.success("Vorige versie hersteld");
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Herstellen mislukt");
    } finally {
      setRestoringId(null);
    }
  };

  const plan = planQuery.data;
  const blocks = blocksQuery.data ?? [];
  const versions = versionsQuery.data ?? [];

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <header className="mb-8 flex items-start justify-between gap-6 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            <CalendarRange className="w-3.5 h-3.5" /> Strategie
          </div>
          <h1 className="text-3xl font-heading font-bold text-ink mt-2">Campagneplanner</h1>
          <p className="text-muted-foreground text-sm mt-2 max-w-xl">
            Elke maand een thema en 4 contentblokken. de Bijenspecialist gebruikt jullie merkprofiel en de kalender om suggesties te doen.
          </p>
        </div>

      </header>

      {/* Uitleg samenspel campagne ↔ kalender */}
      <section className="mb-6 rounded-lg border border-border/60 bg-secondary/40 p-5">
        <h2 className="font-heading text-base font-semibold text-ink">
          Hoe campagne en kalender samenwerken
        </h2>
        <div className="grid gap-3 sm:grid-cols-3 mt-3 text-sm">
          <div>
            <p className="font-medium text-ink">1. Campagne = waarover</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Per maand één thema, een doel en vier contentblokken (één per week).
            </p>
          </div>
          <div>
            <p className="font-medium text-ink">2. Kalender = wanneer</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Het maandthema en het blok van die week staan bovenaan de kalender, zodat je
              posts inplant die bij de campagne passen.
            </p>
          </div>
          <div>
            <p className="font-medium text-ink">3. Content Studio = hoe</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Vanuit een kalenderdag schrijf je de post; het thema en de hook van het
              weekblok worden meegenomen in de suggesties.
            </p>
          </div>
        </div>
        <Link
          to="/kalender"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-wine hover:underline"
        >
          Open de kalender <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </section>

      <StandaloneCampaigns />

      <section className="mb-6" aria-label="Maandenoverzicht">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <h2 className="font-heading text-base font-semibold text-ink">Komende zes maanden</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label="Vorige maand" title="Vorige maand" onClick={() => browse(windowOffset - 1)}><ChevronLeft className="w-4 h-4" /></Button>
            {windowOffset !== 0 && <Button variant="ghost" size="sm" onClick={() => browse(0)}>Vanaf deze maand</Button>}
            <Button variant="outline" size="icon" aria-label="Volgende maand" title="Volgende maand" onClick={() => browse(windowOffset + 1)}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
        {(windowPlansQuery.isError || windowPostsQuery.isError) && <p role="alert" className="text-sm text-destructive mb-3">Het maandenoverzicht kon niet worden geladen. <Button variant="ghost" size="sm" onClick={() => { void windowPlansQuery.refetch(); void windowPostsQuery.refetch(); }}>Opnieuw proberen</Button></p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {visibleMonths.map((m) => {
            const p = (windowPlansQuery.data ?? []).find((x) => x.month === m.month && x.year === m.year);
            const postCount = windowPostsQuery.data?.[m.key] ?? 0;
            const active = month === m.month && year === m.year;
            return (
              <Button key={m.key} variant="outline" aria-pressed={active} aria-label={`${MONTHS[m.month - 1]} ${m.year}`} onClick={() => { setMonth(m.month); setYear(m.year); setEditTheme(false); }}
                className={`h-auto min-h-28 w-full flex flex-col items-stretch justify-start whitespace-normal text-left p-3 ${active ? "border-wine bg-card ring-1 ring-wine/30" : "border-border/60 bg-card hover:bg-secondary/50"}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs text-muted-foreground capitalize">{MONTHS[m.month - 1]} {m.year}</span>
                  {p && <Badge variant={p.status === "approved" || p.status === "active" ? "default" : "secondary"} className="text-[10px]">{STATUS_LABEL[p.status] ?? p.status}</Badge>}
                </div>
                <p className={`text-sm mt-1 line-clamp-2 ${p ? "font-medium text-ink" : "text-muted-foreground italic"}`}>{windowPlansQuery.isPending ? "Laden…" : windowPlansQuery.isError ? "Niet geladen" : p?.theme ?? "Nog geen thema"}</p>
                <p className="text-[11px] text-muted-foreground mt-1">{windowPostsQuery.isPending ? "Laden…" : windowPostsQuery.isError ? "Telling niet beschikbaar" : `${postCount} ${postCount === 1 ? "post" : "posts"} in kalender`}</p>
              </Button>
            );
          })}
        </div>
      </section>

      {/* Generator */}

      <section className="bg-card border border-border/60 rounded-lg p-6 mb-6">
        <Label htmlFor="extra">Extra context (optioneel)</Label>
        <Textarea
          id="extra"
          rows={2}
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
          placeholder="Bv. Introductie model Studio, focus op bijenhotels voor kleine tuinen, biodiversiteit-tips."
          className="mt-2"
        />
        <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-muted-foreground">
            Bouwt of vervangt het plan voor <span className="capitalize font-medium">{MONTHS[month - 1]} {year}</span>.
          </p>
          <Button onClick={onGenerateClick} disabled={busy || !currentOrgId}>
            {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />}
            {plan ? "Opnieuw genereren" : "Genereer maandplan"}
          </Button>
        </div>
      </section>

      {/* Plan */}
      {planQuery.isLoading ? (
        <p className="text-muted-foreground text-sm">Laden…</p>
      ) : !plan ? (
        <div className="text-center py-16 border border-dashed border-border rounded-lg">
          <Sparkles className="w-8 h-8 text-muted-foreground/60 mx-auto mb-3" />
          <p className="font-medium text-ink">Nog geen plan voor deze maand</p>
          <p className="text-sm text-muted-foreground mt-1">Klik op "Genereer maandplan" om te starten.</p>
        </div>
      ) : (
        <>
          <section className="bg-card border border-border/60 rounded-lg p-6 mb-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Maandthema
                </p>
                {editTheme ? (
                  <div className="grid gap-2 mt-2 max-w-xl">
                    <Input
                      value={themeDraft}
                      maxLength={200}
                      onChange={(e) => setThemeDraft(e.target.value)}
                      placeholder="Thema van de maand"
                    />
                    <Input
                      value={goalDraft}
                      maxLength={2000}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      placeholder="Doel van deze maand"
                    />
                    <Textarea
                      rows={3}
                      value={summaryDraft}
                      maxLength={4000}
                      onChange={(e) => setSummaryDraft(e.target.value)}
                      placeholder="Korte toelichting"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={saveTheme} disabled={savingTheme}>
                        {savingTheme ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null}
                        Opslaan
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditTheme(false)}>
                        Annuleren
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-2xl font-heading font-bold text-ink mt-1">{plan.theme}</h2>
                    {plan.goal && <p className="text-sm text-foreground/80 mt-2"><span className="font-semibold">Doel:</span> {plan.goal}</p>}
                    {plan.summary && <p className="text-sm text-muted-foreground mt-2 whitespace-pre-line">{plan.summary}</p>}
                  </>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge variant={plan.status === "approved" || plan.status === "active" ? "default" : "secondary"}>
                  {STATUS_LABEL[plan.status] ?? plan.status}
                </Badge>
                <div className="flex gap-2">
                  {!editTheme && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setThemeDraft(plan.theme ?? "");
                        setGoalDraft(plan.goal ?? "");
                        setSummaryDraft(plan.summary ?? "");
                        setEditTheme(true);
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Thema wijzigen
                    </Button>
                  )}
                  {plan.status !== "approved" && (
                    <Button size="sm" variant="outline" onClick={() => changeStatus("approved")}>
                      <Check className="w-3.5 h-3.5 mr-1" /> Keur goed
                    </Button>
                  )}
                  {plan.status !== "archived" && (
                    <Button size="sm" variant="ghost" onClick={() => changeStatus("archived")}>
                      <Archive className="w-3.5 h-3.5 mr-1" /> Archief
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {blocks.map((b) => (
              <article key={b.id} className="bg-card border border-border/60 rounded-lg p-5">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    {b.week && <span className="font-semibold text-wine">Week {b.week}</span>}
                    {b.pillar && <span className="uppercase tracking-widest">· {b.pillar}</span>}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => setWeekTarget(b.id)}
                    disabled={regenId === b.id}
                    title="Deze week opnieuw laten schrijven"
                  >
                    {regenId === b.id ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                    )}
                    Week opnieuw
                  </Button>
                </div>
                <h3 className="text-lg font-heading font-semibold text-ink mt-1">{b.name}</h3>
                {b.hook && <p className="text-sm text-foreground/80 mt-2 italic">"{b.hook}"</p>}
                {b.notes && <p className="text-sm text-muted-foreground mt-2 whitespace-pre-line">{b.notes}</p>}
                {b.platforms && b.platforms.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {b.platforms.map((p) => (
                      <span key={p} className="px-2 py-0.5 rounded-full bg-muted text-[10px] uppercase tracking-widest font-semibold text-foreground/70">
                        {p}
                      </span>
                    ))}
                  </div>
                )}
                {weekTarget === b.id && (
                  <div className="mt-3 border-t border-border/60 pt-3 grid gap-2">
                    <Input
                      value={weekInstruction}
                      maxLength={1000}
                      onChange={(e) => setWeekInstruction(e.target.value)}
                      placeholder="Optioneel: waar moet deze week over gaan?"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void runWeekRegen(b.id)} disabled={regenId === b.id}>
                        {regenId === b.id ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null}
                        Opnieuw genereren
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setWeekTarget(null); setWeekInstruction(""); }}>
                        Annuleren
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </section>


          {versions.length > 0 && (
            <section className="mt-8">
              <div className="flex items-center gap-2 mb-3">
                <History className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold text-ink uppercase tracking-widest">Vorige versies</h3>
              </div>
              <ul className="divide-y divide-border/60 border border-border/60 rounded-lg overflow-hidden">
                {versions.map((v) => {
                  const snap = (v.snapshot ?? {}) as { theme?: string; blocks?: unknown[] };
                  const blockCount = Array.isArray(snap.blocks) ? snap.blocks.length : 0;
                  return (
                    <li key={v.id} className="flex items-center justify-between gap-4 px-4 py-3 bg-card">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">{snap.theme ?? "Onbekend thema"}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {new Date(v.created_at).toLocaleString("nl-NL", { dateStyle: "short", timeStyle: "short" })}
                          {" · "}{blockCount} blokken
                          {v.prev_status ? ` · was ${STATUS_LABEL[v.prev_status] ?? v.prev_status}` : ""}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onRestore(v.id)}
                        disabled={restoringId === v.id}
                      >
                        {restoringId === v.id ? (
                          <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />
                        )}
                        Herstel
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted-foreground mt-2">
                Bij herstel wordt het huidige plan ook opgeslagen als versie, zodat je altijd terug kunt.
              </p>
            </section>
          )}
        </>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              Bestaand plan overschrijven?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Het huidige maandplan heeft status <span className="font-semibold">{STATUS_LABEL[plan?.status ?? ""] ?? plan?.status}</span>.
              Opnieuw genereren vervangt het thema en alle contentblokken. De huidige versie wordt bewaard onder "Vorige versies" zodat je hem kunt herstellen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuleren</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmRegenerate}>Ja, overschrijf</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
