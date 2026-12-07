import { useState } from "react";
import { Button } from "@/components/ui/button";
import { amsterdamDate } from "@/lib/campaign-planning";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, CheckCircle2, Lightbulb, Loader2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentOrg } from "@/hooks/use-current-org";
import {
  approveAndSchedule,
  discardPost,
  generateWeekProposals,
  listPhotoOptions,
  markPublishedManually,
  setPostPhoto,
} from "@/lib/autopilot.functions";
import { rejectPost } from "@/lib/posts.functions";
import { withFreshImageUrls } from "@/lib/signed-images";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const LABEL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", blog: "Blog" };

type Item = {
  id: string;
  title: string;
  channel: string;
  content_text: string | null;
  image_url: string | null;
  image_storage_path?: string | null;
  publish_date: string | null;
  review_notes: string | null;
};

export function ReviewInbox() {
  const { currentOrg } = useCurrentOrg();
  const qc = useQueryClient();
  const gen = useServerFn(generateWeekProposals);
  const approve = useServerFn(approveAndSchedule);
  const setPhoto = useServerFn(setPostPhoto);
  const listOptions = useServerFn(listPhotoOptions);
  const discard = useServerFn(discardPost);
  const markPublished = useServerFn(markPublishedManually);
  const [options, setOptions] = useState<Record<string, Array<{ id: string; title: string; url: string | null }>>>({});
  const reject = useServerFn(rejectPost);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDate, setDraftDate] = useState("");
  const [saving, setSaving] = useState(false);
  const openEdit = (it: Item) => {
    setEditing(it.id);
    setDraft(it.content_text ?? "");
    setDraftTitle(it.title);
    setDraftDate(it.publish_date?.slice(0, 10) ?? "");
  };

  const key = ["review-inbox", currentOrg?.id];
  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: key,
    enabled: !!currentOrg,
    queryFn: async (): Promise<Item[]> => {
      if (!currentOrg) return [];
      const todayStr = amsterdamDate();
      // Verlopen voorstellen automatisch naar Ideeën verplaatsen, zodat de inbox alleen actuele berichten toont.
      const { error: archiveError } = await supabase
        .from("content_calendar_items")
        .update({ status: "draft" })
        .eq("org_id", currentOrg?.id ?? "")
        .eq("status", "review")
        .lt("publish_date", todayStr);
      if (archiveError) throw archiveError;
      const { data, error } = await supabase
        .from("content_calendar_items")
        .select("id,title,channel,content_text,image_url,image_storage_path,publish_date,review_notes")
        .eq("org_id", currentOrg?.id ?? "")
        .eq("status", "review")
        .gte("publish_date", todayStr)
        .order("publish_date", { ascending: true });
      if (error) throw error;
      return withFreshImageUrls(data ?? []);
    },
  });
  const schedKey = ["review-scheduled", currentOrg?.id];
  const { data: scheduled = [] } = useQuery({
    queryKey: schedKey,
    enabled: !!currentOrg,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("content_calendar_items")
        .select("id,title,channel,scheduled_at,publish_date")
        .eq("org_id", currentOrg?.id ?? "")
        .in("status", ["scheduled", "approved"])
        .order("scheduled_at", { ascending: true })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
  const today = amsterdamDate();
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: schedKey })]);

  async function loadOptions(id: string) {
    if (options[id]) return;
    try {
      const list = await listOptions({ data: { id } });
      setOptions((o) => ({ ...o, [id]: list }));
    } catch {
      setOptions((o) => ({ ...o, [id]: [] }));
    }
  }

  async function run(id: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Er ging iets mis.");
    } finally {
      setBusy(null);
    }
  }

  async function saveText(id: string) {
    if (!draftDate || draftDate < today) return toast.error("Kies vandaag of een toekomstige datum.");
    if (!draft.trim()) return toast.error("Vul de tekst van het bericht in.");
    setSaving(true);
    try {
      const { error } = await supabase.from("content_calendar_items").update({ content_text: draft, title: draftTitle.trim() || "Bericht", publish_date: draftDate }).eq("id", id);
      if (error) throw error;
      toast.success("Wijzigingen opgeslagen.");
      setEditing(null);
      await refresh();
      await qc.invalidateQueries({ queryKey: ["calendar-items"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Opslaan mislukt.");
    } finally { setSaving(false); }
  }

  async function generate(replaceReview = false) {
    if (!currentOrg) return;
    if (replaceReview && !window.confirm("De nog niet goedgekeurde automatische voorstellen voor de komende week opnieuw schrijven op basis van de huidige campagnes? Goedgekeurde en ingeplande berichten blijven behouden.")) return;
    if (!replaceReview && items.length && !window.confirm(`Er staan al ${items.length} voorstellen klaar. Nieuwe maken voor de lege weekvakken? Bestaande berichten blijven ongewijzigd.`)) return;
    setBusy("gen");
    try {
      const result = await gen({ data: { orgId: currentOrg.id, replaceReview } });
      if (result.updated) toast.success(`${result.updated} weekbericht${result.updated === 1 ? "" : "en"} vernieuwd op basis van de huidige campagnes.`);
      else if (result.created) toast.success(`${result.created} nieuw${result.created === 1 ? "" : "e"} weekbericht${result.created === 1 ? "" : "en"} staat klaar.`);
      else toast.info("De drie weekvakken zijn al gevuld. Er zijn geen nieuwe berichten gemaakt.");
      await refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Voorstellen maken mislukt."); }
    finally { setBusy(null); }
  }

  return (
    <section className="bg-white border border-line rounded-[18px] p-5 sm:p-6 mb-4">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div>
          <h2 className="font-heading text-[18px] font-bold text-ink">Klaar voor review</h2>
          <p className="text-[13px] text-[#75766F]">
            {items.length
              ? `${items.length} bericht${items.length === 1 ? "" : "en"} wacht${items.length === 1 ? "" : "en"} op jouw akkoord.`
              : "Er staat niets klaar. Laat de app de berichten voor deze week maken."}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        {items.length > 0 && <Button variant="outline" disabled={busy !== null} onClick={() => void generate(true)}><Sparkles className="w-4 h-4" /> Weekvoorstel vernieuwen</Button>}
        <Button disabled={!currentOrg || busy !== null} onClick={() => void generate()}>
          {busy === "gen" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {busy === "gen" ? "Bezig met schrijven…" : "Maak weekvoorstel (3 berichten)"}
        </Button>
        </div>
      </div>

      {isError ? <p role="alert" className="text-sm text-destructive">Berichten konden niet worden geladen. <Button variant="ghost" size="sm" onClick={() => void refresh()}>Opnieuw proberen</Button></p> : isLoading ? (
        <p className="text-[13px] text-[#9C9C94]">Laden…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => (
            <article key={it.id} className="border border-line rounded-[14px] overflow-hidden flex flex-col">
              <div className="aspect-[4/5] bg-signal-soft">
                {it.image_url ? (
                  <img src={it.image_url} alt={it.title} onClick={() => openEdit(it)} className="w-full h-full object-cover cursor-pointer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#9C9C94] text-[13px]">
                    Geen foto gevonden
                  </div>
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11.5px] font-bold">
                  <span className="text-signal-deep">{LABEL[it.channel] ?? it.channel}</span>
                  <span className="text-[#9C9C94]">
                    {it.publish_date &&
                      new Date(it.publish_date).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })}
                  </span>
                </div>
                {it.review_notes && <p className="text-xs text-muted-foreground">{it.review_notes}</p>}
                <button type="button" onClick={() => openEdit(it)} className="text-left font-heading text-[15px] font-bold text-ink hover:text-signal-deep">
                  {it.title}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(it)}
                  title="Klik om aan te passen"
                  className="text-left text-[13px] text-[#4A4B45] whitespace-pre-line line-clamp-[10] rounded-md hover:bg-signal-soft/50 -mx-1 px-1"
                >
                  {it.content_text}
                </button>
              </div>
              <div className="px-4 pb-3">
                {options[it.id] ? (
                  (options[it.id]?.length ?? 0) ? (
                    <div className="grid grid-cols-6 gap-1.5">
                      {options[it.id]?.map((o) => (
                        <button
                          key={o.id}
                          title={o.title}
                          disabled={busy === it.id}
                          onClick={() => run(it.id, () => setPhoto({ data: { id: it.id, photoId: o.id } }), "Foto gewisseld.")}
                          className="aspect-square rounded-md overflow-hidden border border-line hover:ring-2 hover:ring-signal"
                        >
                          {o.url && <img src={o.url} alt={o.title} loading="lazy" className="w-full h-full object-cover" />}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-[#9C9C94]">Geen andere passende foto's gevonden.</p>
                  )
                ) : (
                  <button onClick={() => loadOptions(it.id)} className="text-[12.5px] font-semibold text-signal-deep">
                    Kies een andere foto (6 voorstellen)
                  </button>
                )}
              </div>
              <div className="p-3 border-t border-line grid grid-cols-2 gap-2">
                <button
                  disabled={busy === it.id}
                  onClick={() => run(it.id, () => approve({ data: { id: it.id } }), "Goedgekeurd en ingepland.")}
                  className="col-span-2 inline-flex items-center justify-center gap-2 rounded-full bg-signal text-white py-3 text-[14px] font-bold disabled:opacity-60"
                >
                  {busy === it.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Goedkeuren & inplannen
                </button>
                <button
                  onClick={() => openEdit(it)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line py-2 text-[12.5px] font-semibold text-ink"
                >
                  <Pencil className="w-3.5 h-3.5" /> Tekst aanpassen
                </button>
                <button
                  disabled={busy === it.id}
                  onClick={() => run(it.id, () => reject({ data: { id: it.id } }), "Bewaard als idee in de kalender.")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line py-2 text-[12.5px] font-semibold text-ink"
                >
                  <Lightbulb className="w-3.5 h-3.5" /> Bewaren als idee
                </button>
                <button
                  disabled={busy === it.id}
                  onClick={() => {
                    if (!window.confirm("Dit voorstel echt weggooien?")) return;
                    run(it.id, () => discard({ data: { id: it.id } }), "Voorstel weggegooid.");
                  }}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 py-1.5 text-[12px] text-[#75766F]"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Weggooien
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {scheduled.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h3 className="font-heading text-[15px] font-bold text-ink mb-2">Ingepland: plaats ze en vink af</h3>
          <ul className="space-y-2">
            {scheduled.map((s) => (
              <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line rounded-lg px-3 py-2">
                <span className="min-w-0 truncate text-[13px]">
                  <b className="text-signal-deep">{LABEL[s.channel] ?? s.channel}</b> · {s.title}
                  {(s.scheduled_at ?? s.publish_date) && (
                    <span className="text-[#9C9C94]">
                      {" "}· {new Date(s.scheduled_at ?? s.publish_date ?? "").toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}
                    </span>
                  )}
                </span>
                <button
                  disabled={busy === s.id}
                  onClick={() => run(s.id, () => markPublished({ data: { id: s.id } }), "Gemarkeerd als geplaatst.")}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-signal text-white px-3 py-1.5 text-[12px] font-bold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ik heb hem geplaatst
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => { if (!o && !saving) setEditing(null); }}>
        <DialogContent className="max-w-xl font-sans">
          <DialogHeader>
            <DialogTitle className="font-heading text-ink">Bericht aanpassen</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="grid gap-1 text-[12.5px] font-semibold text-ink">
              Titel (intern)
              <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} className="border border-line rounded-lg p-2 text-[13.5px] font-normal" />
            </label>
            <label className="grid gap-1 text-[12.5px] font-semibold text-ink">
              Tekst van het bericht
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={12} className="border border-line rounded-lg p-2 text-[13.5px] font-normal" />
            </label>
            <label className="grid gap-1 text-[12.5px] font-semibold text-ink">
              Datum
              <input type="date" min={today} value={draftDate} onChange={(e) => setDraftDate(e.target.value)} className="border border-line rounded-lg p-2 text-[13.5px] font-normal w-fit" />
            </label>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={saving} onClick={() => setEditing(null)}>Annuleren</Button>
            <Button disabled={saving} onClick={() => { if (editing) void saveText(editing); }}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Wijzigingen opslaan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
