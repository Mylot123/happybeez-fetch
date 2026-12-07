import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Wand2,
  Copy,
  CheckCheck,
  Save,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  Image as ImageIcon,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  ThumbsUp,
  Globe,
  Share2,
  Lightbulb,
  Clock,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { generateText } from "@/lib/ai.functions";
import { generatePostImage, uploadUserPhoto } from "@/lib/image.functions";
import { prepareCleanImage, prepareCleanBase64 } from "@/lib/watermark";
import { generateContentIdeas } from "@/lib/ideas.functions";
import { happybeezVoicePrompt } from "@/lib/happybeez-voice";
import { signOne } from "@/lib/signed-images";
import { downloadImage } from "@/lib/download";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useCurrentOrg } from "@/hooks/use-current-org";
import { PhoneMockup, LinkedInMockup, FacebookMockup, BlogMockup } from "@/components/PostMockups";
import {
  CHANNEL_RULES,
  wordFeedback,
  hookFeedback,
  hashtagFeedback,
  levelColor,
  levelBg,
  type Channel as StrategyChannel,
} from "@/lib/content-strategy";


const CHANNEL_FORMAT: Record<string, "1:1" | "9:16" | "16:9" | "4:5"> = {
  instagram: "1:1",
  facebook: "1:1",
  linkedin: "16:9",
  blog: "16:9",
  website: "16:9",
};


type Channel = "instagram" | "linkedin" | "facebook" | "blog" | "website";
type ContentType =
  | "tip"
  | "citaat"
  | "educatief"
  | "product"
  | "seizoen"
  | "behind_scenes"
  | "nieuws"
  | "boekfragment";
type Tone =
  | "warm_educatief"
  | "enthousiast"
  | "persoonlijk"
  | "professioneel"
  | "poetisch";

type Photo = {
  id: string;
  title: string;
  caption: string | null;
  tags: string[];
  storage_path: string | null;
  image_url: string;
};

/** Haalt AI-achtige gedachtestreepjes tussen zinsdelen weg. */
function stripDashes(t: string) {
  return t
    .replace(/^\s*[—–-]\s+/gm, "")
    .replace(/\s+[—–]\s+/g, ", ")
    .replace(/(\S)\s+-\s+(\S)/g, "$1, $2")
    .replace(/(\w)[—–](\w)/g, "$1, $2")
    .replace(/\s+[—–-]$/gm, "")
    .replace(/ ,/g, ",")
    .replace(/,\s*,/g, ",");
}


const CHANNELS: { value: Channel; label: string; hint: string }[] = [
  { value: "instagram", label: "📸 Instagram", hint: "Emoji, persoonlijk, hashtags, max 2200 tekens" },
  { value: "linkedin", label: "💼 LinkedIn", hint: "Professioneel maar warm, storytelling, geen hashtag-spam" },
  { value: "facebook", label: "👥 Facebook", hint: "Vriendelijk, uitnodigend, community-gericht" },
  { value: "blog", label: "✍️ Blog", hint: "Informatief, SEO-vriendelijk, subkoppen, diepgaand" },
  { value: "website", label: "🌐 Website", hint: "Heldere call-to-actions, productgericht, beknopt" },
];

const CONTENT_TYPES: { value: ContentType; label: string }[] = [
  { value: "tip", label: "💡 Praktische tip" },
  { value: "citaat", label: "💬 Inspirerend citaat" },
  { value: "educatief", label: "📚 Educatieve post" },
  { value: "product", label: "🛒 Productpost" },
  { value: "seizoen", label: "🌸 Seizoensbericht" },
  { value: "behind_scenes", label: "🎬 Behind the scenes" },
  { value: "nieuws", label: "📰 Nieuwspost" },
  { value: "boekfragment", label: "📖 Boekfragment" },
];

const TONES: { value: Tone; label: string }[] = [
  { value: "warm_educatief", label: "🌿 Warm & educatief" },
  { value: "enthousiast", label: "🔥 Enthousiast & energiek" },
  { value: "persoonlijk", label: "💛 Persoonlijk & authentiek" },
  { value: "professioneel", label: "🎯 Professioneel & betrouwbaar" },
  { value: "poetisch", label: "✨ Poëtisch & inspirerend" },
];

const STOPWORDS = new Set([
  "de","het","een","en","of","maar","in","op","aan","met","voor","van","te","is","zijn","was","ook","dit","dat","die","der","den","bij","uit","om","door","naar","als","dan","ja","nee","wel","niet","je","jij","we","wij","ze","zij","hij","u","mij","ons","onze","jouw","jullie","hun","er","wat","wie","hoe","waar","wanneer","want","dus","nog","heel","veel","meer","minder","hier","daar","zo","over","tot","bij","tussen","onder","boven","tegen","na","zonder","binnen","buiten","ieder","alle","geen","kan","kunt","gaan","gaat","heeft","hebben","worden","wordt","maakt","maken","hou","houdt","goed","beter","beste","echt","echte"
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
}

function scorePhoto(photo: Photo, contextTokens: Set<string>): number {
  if (contextTokens.size === 0) return 0;
  const haystack = [
    photo.title,
    photo.caption ?? "",
    photo.tags.join(" "),
    photo.tags.join(" "), // tags weigh double
  ].join(" ");
  const photoTokens = tokenize(haystack);
  let score = 0;
  for (const tok of photoTokens) {
    if (contextTokens.has(tok)) score += 1;
    for (const ctx of contextTokens) {
      if (tok !== ctx && (tok.includes(ctx) || ctx.includes(tok)) && Math.min(tok.length, ctx.length) >= 5) {
        score += 0.5;
        break;
      }
    }
  }
  // tag exact matches extra boost
  for (const tag of photo.tags) {
    const t = tag.toLowerCase();
    if (contextTokens.has(t)) score += 2;
  }
  return score;
}

export const Route = createFileRoute("/content-studio")({
  validateSearch: (search: Record<string, unknown>) => ({
    topic: typeof search.topic === "string" ? search.topic : "",
    keywords: typeof search.keywords === "string" ? search.keywords : "",
    source: typeof search.source === "string" ? search.source : "",
    date: typeof search.date === "string" ? search.date : "",
    channel: typeof search.channel === "string" ? search.channel : "",
    type: typeof search.type === "string" ? search.type : "",
    item: typeof search.item === "string" ? search.item : "",
  }),
  head: () => ({
    meta: [
      { title: "Content Studio — Happybeez" },
      {
        name: "description",
        content: "Maak socialposts in de herkenbare merkstem van Happybeez.",
      },
      { property: "og:title", content: "Content Studio — Happybeez" },
      { property: "og:description", content: "Maak socialposts in de herkenbare merkstem van Happybeez." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContentStudioPage,
});


function ContentStudioPage() {
  return (
    <ProtectedRoute>
      <ContentStudio />
    </ProtectedRoute>
  );
}

function ContentStudio() {
  const { user } = useAuth();
  const { currentOrg } = useCurrentOrg();
  const generate = useServerFn(generateText);
  const generateImage = useServerFn(generatePostImage);
  const uploadPhoto = useServerFn(uploadUserPhoto);
  const search = Route.useSearch();

  const initialChannel: Channel =
    (["instagram","linkedin","facebook","blog","website"] as const).includes(search.channel as Channel)
      ? (search.channel as Channel)
      : "instagram";
  const initialType: ContentType =
    (["tip","citaat","educatief","product","seizoen","behind_scenes","nieuws","boekfragment"] as const)
      .includes(search.type as ContentType)
      ? (search.type as ContentType)
      : "tip";

  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [contentType, setContentType] = useState<ContentType>(initialType);

  // Kanaal + type overnemen als je (opnieuw) vanuit de kalender binnenkomt.
  useEffect(() => {
    if (search.channel) setChannel(initialChannel);
    if (search.type) setContentType(initialType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.channel, search.type]);

  const [tone, setTone] = useState<Tone>("warm_educatief");
  const [topic, setTopic] = useState(search.topic ?? "");
  const [keywords, setKeywords] = useState(search.keywords ?? "");
  const [generated, setGenerated] = useState("");
  const [carousel, setCarousel] = useState<string[]>([]);
  const [slidePhotoIds, setSlidePhotoIds] = useState<Record<number, string>>({});
  const [targetSlide, setTargetSlide] = useState<number | null>(null);
  const [carouselMode, setCarouselMode] = useState(false);
  const [downloadingSlides, setDownloadingSlides] = useState(false);
  const [suggestedTitle, setSuggestedTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveDate, setSaveDate] = useState(
    search.date || new Date().toISOString().split("T")[0]!,
  );

  type IdeaItem = { title: string; hook: string; angle?: string };
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [ideasCampaign, setIdeasCampaign] = useState<{ theme: string; goal: string | null; week: number; block: string | null } | null>(null);
  const fetchIdeas = useServerFn(generateContentIdeas);

  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoByChannel, setPhotoByChannel] = useState<Record<string, string>>({});
  const [recentByChannel, setRecentByChannel] = useState<Record<string, string[]>>({});
  const [brandProfile, setBrandProfile] = useState<{
    industry: string | null;
    audience: string | null;
    tone: string | null;
    pillars: string[] | null;
    usps: string[] | null;
    primary_color: string | null;
    secondary_color: string | null;
    website: string | null;
  } | null>(null);
  const selectedPhotoId = photoByChannel[channel] ?? null;

  const [generatingImage, setGeneratingImage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);


  // Bestaand kalender-item dat via de kalender geopend is
  const [existingImage, setExistingImage] = useState<string | null>(null);
  const [existingStoragePath, setExistingStoragePath] = useState<string | null>(null);
  const [useExistingImage, setUseExistingImage] = useState(false);
  const [loadingItem, setLoadingItem] = useState(!!search.item);

  function setSelectedPhotoId(id: string) {
    setUseExistingImage(false);
    setPhotoByChannel((prev) => ({ ...prev, [channel]: id }));
  }

  /** Kies een foto: voor een specifieke carrousel-slide, of voor de hoofdafbeelding. */
  function pickPhoto(id: string) {
    if (carousel.length > 0) {
      const slot = targetSlide ?? 0;
      setSlidePhotoIds((prev) => ({ ...prev, [slot]: id }));
      setTargetSlide(slot + 1 < carousel.length ? slot + 1 : 0);
      return;
    }
    setSelectedPhotoId(id);
  }

  // Haal de bestaande post op zodra je vanuit de kalender "Open in Content Studio" klikt.
  useEffect(() => {
    let cancelled = false;
    if (!search.item) {
      setLoadingItem(false);
      return;
    }
    (async () => {
      const { data, error } = await supabase
        .from("content_calendar_items")
        .select("title, channel, content_type, publish_date, content_text, image_url, image_storage_path")
        .eq("id", search.item)
        .maybeSingle();
      if (cancelled) return;
      setLoadingItem(false);
      if (error || !data) {
        toast.error(error?.message ?? "Post niet gevonden.");
        return;
      }
      setTopic(data.title ?? "");
      setGenerated(data.content_text ?? "");
      if (data.publish_date) setSaveDate(data.publish_date);
      if (data.channel) setChannel(data.channel as Channel);
      if (data.content_type) setContentType(data.content_type as ContentType);
      if (data.image_url || data.image_storage_path) {
        const fresh = await signOne(data.image_storage_path);
        setExistingImage(fresh ?? data.image_url);
        setExistingStoragePath(data.image_storage_path ?? null);
        setUseExistingImage(true);
      }

      toast.success("Post uit de kalender geladen.");
    })();
    return () => {
      cancelled = true;
    };
  }, [search.item]);


  async function runFetchIdeas() {
    if (!currentOrg) {
      toast.error("Geen organisatie geselecteerd.");
      return;
    }
    setIdeasLoading(true);
    try {
      const toneLabel = TONES.find((t) => t.value === tone)?.label ?? "warm & educatief";
      const res = await fetchIdeas({
        data: {
          org_id: currentOrg.id,
          date: saveDate,
          channel,
          content_type: contentType,
          tone: toneLabel,
          extraContext: [topic, keywords].filter(Boolean).join(" — ") || undefined,
        },
      });
      setIdeas(res.ideas);
      setIdeasCampaign(res.campaign);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kon geen ideeën genereren.");
    } finally {
      setIdeasLoading(false);
    }
  }

  // Auto-genereer ideeën als de gebruiker vanuit de kalender komt (date + channel + type in URL)
  const autoIdeasRef = useRef(false);
  useEffect(() => {
    if (autoIdeasRef.current) return;
    if (!currentOrg) return;
    if (!search.date || !search.channel || !search.type) return;
    autoIdeasRef.current = true;
    void runFetchIdeas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOrg, search.date, search.channel, search.type]);


  useEffect(() => {
    if (!currentOrg) {
      setBrandProfile(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("brand_profiles")
        .select("industry,audience,tone,pillars,usps,primary_color,secondary_color,website")
        .eq("org_id", currentOrg.id)
        .maybeSingle();
      if (!cancelled) setBrandProfile((data as typeof brandProfile) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [currentOrg]);


  // Zoek in de database alleen kandidaten die passen bij onderwerp/zoekwoorden,
  // in plaats van alle (12.000+) foto's in de browser te laden.
  async function loadPhotos(searchTokens: string[] = []) {
    const toks = Array.from(new Set(searchTokens)).slice(0, 10);
    let q = supabase
      .from("library_photos")
      .select("id,title,caption,tags,storage_path,image_url")
      .order("created_at", { ascending: false })
      .limit(toks.length ? 150 : 60);
    if (toks.length) {
      const ors = [
        `tags.ov.{${toks.join(",")}}`,
        ...toks.map((t) => `title.ilike.*${t}*`),
        ...toks.map((t) => `caption.ilike.*${t}*`),
      ];
      q = q.or(ors.join(","));
    }
    const { data, error } = await q;
    if (error) return;
    let rows = (data ?? []) as Photo[];
    if (toks.length && rows.length === 0) {
      const { data: latest } = await supabase
        .from("library_photos")
        .select("id,title,caption,tags,storage_path,image_url")
        .order("created_at", { ascending: false })
        .limit(60);
      rows = (latest ?? []) as Photo[];
    }
    const paths = rows
      .map((r) => r.storage_path)
      .filter((p): p is string => Boolean(p));
    const urlMap: Record<string, string> = {};
    if (paths.length > 0) {
      const { data: signed } = await supabase.storage
        .from("library-photos")
        .createSignedUrls(paths, 60 * 60 * 8);
      signed?.forEach((entry, i) => {
        const path = paths[i];
        if (path && entry.signedUrl) urlMap[path] = entry.signedUrl;
      });
    }
    const fresh = rows.map((r) => ({
      ...r,
      image_url: (r.storage_path && urlMap[r.storage_path]) || r.image_url,
    }));
    // Behoud eerder gekozen foto's zodat een keuze nooit verdwijnt.
    setPhotos((prev) => {
      const ids = new Set(fresh.map((p) => p.id));
      const keep = prev.filter((p) => !ids.has(p.id) && Object.values(photoByChannelRef.current).includes(p.id));
      return [...fresh, ...keep];
    });
  }

  const photoByChannelRef = useRef(photoByChannel);
  photoByChannelRef.current = photoByChannel;

  const photoSearchKey = useMemo(
    () => tokenize([topic, keywords, generated.slice(0, 400)].filter(Boolean).join(" ")).slice(0, 10).join(" "),
    [topic, keywords, generated],
  );
  useEffect(() => {
    const t = setTimeout(() => void loadPhotos(photoSearchKey ? photoSearchKey.split(" ") : []), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoSearchKey]);

  const rankedPhotos = useMemo(() => {
    const contextText = [topic, keywords, generated, channel].filter(Boolean).join(" ");
    const tokens = new Set(tokenize(contextText));
    if (photos.length === 0) return [];
    if (tokens.size === 0) return photos.slice(0, 6);
    const usedElsewhere = new Set(
      Object.entries(photoByChannel)
        .filter(([ch]) => ch !== channel)
        .map(([, id]) => id),
    );
    const recent = recentByChannel[channel] ?? [];
    return [...photos]
      .map((p) => {
        let s = scorePhoto(p, tokens);
        if (usedElsewhere.has(p.id)) s -= 3;
        // Recent posts in THIS channel get penalised, so each new post rotates
        const recentIdx = recent.indexOf(p.id);
        if (recentIdx >= 0) s -= 5 - recentIdx; // most recent = biggest penalty
        return { p, s };
      })
      .sort((a, b) => b.s - a.s)
      .filter((x) => x.s > -5)
      .slice(0, 6)
      .map((x) => x.p);
  }, [photos, topic, keywords, generated, channel, photoByChannel, recentByChannel]);


  // auto-select top-ranked alleen wanneer er nog géén (geldige) keuze is.
  // Een eigen upload of handmatige keuze mag nooit overschreven worden.
  useEffect(() => {
    if (rankedPhotos.length === 0) return;
    if (!selectedPhotoId || !photos.some((p) => p.id === selectedPhotoId)) {
      setPhotoByChannel((prev) => ({ ...prev, [channel]: rankedPhotos[0]!.id }));
    }
  }, [rankedPhotos, selectedPhotoId, channel, photos]);

  const selectedPhoto =
    photos.find((p) => p.id === selectedPhotoId) ?? rankedPhotos[0] ?? null;

  // Toon altijd de gekozen foto in het raster, ook als die niet bij de suggesties zit.
  const gridPhotos = useMemo(() => {
    const base = showAllPhotos ? photos : rankedPhotos;
    if (selectedPhoto && !base.some((p) => p.id === selectedPhoto.id)) {
      return [selectedPhoto, ...base];
    }
    return base;
  }, [showAllPhotos, photos, rankedPhotos, selectedPhoto]);


  // Beeld zoals het in de preview/opslag gebruikt wordt (bestaand kalenderbeeld wint
  // zolang de gebruiker zelf nog geen andere foto koos).
  const previewImage = useExistingImage && existingImage ? existingImage : selectedPhoto?.image_url ?? null;
  const previewStoragePath =
    useExistingImage && existingImage ? existingStoragePath : selectedPhoto?.storage_path ?? null;

  // Per carrousel-slide een eigen afbeelding (valt terug op de hoofdafbeelding).
  const slideImages = useMemo(
    () =>
      carousel.map((_, i) => {
        const pid = slidePhotoIds[i];
        const photo = pid ? photos.find((p) => p.id === pid) : null;
        return photo?.image_url ?? previewImage;
      }),
    [carousel, slidePhotoIds, photos, previewImage],
  );

  async function downloadSlides() {
    if (carousel.length === 0) return;
    setDownloadingSlides(true);
    try {
      const base = (suggestedTitle || topic || "carrousel").slice(0, 60);
      for (let i = 0; i < carousel.length; i++) {
        const url = slideImages[i];
        if (!url) continue;
        await downloadImage(url, `${base}-slide-${i + 1}`, carousel[i]);
        await new Promise((r) => setTimeout(r, 400));
      }
      toast.success("Slides gedownload (met watermerk en tekst).");
    } catch (err) {
      toast.error(err instanceof Error && err.message !== "open-fallback" ? err.message : "Downloaden mislukt.");
    } finally {
      setDownloadingSlides(false);
    }
  }






  async function runGenerateImage() {
    if (!user) return;
    if (!currentOrg) {
      toast.error("Geen organisatie geselecteerd.");
      return;
    }
    const subject = [topic, keywords].filter(Boolean).join(", ");
    if (!subject && !generated) {
      toast.error("Vul eerst een onderwerp in of genereer eerst de tekst.");
      return;
    }
    setGeneratingImage(true);
    try {
      const processTypes = ["behind_scenes", "educatief", "product"];
      const actionHint = processTypes.includes(contentType)
        ? " Toon het proces in actie: close-up van handen die nestgangen boren, meten, polijsten of een cassette monteren — niet alleen het eindproduct."
        : "";
      const noHoney =
        " Geen honing, geen honingraat, geen imker, geen bijenkorf, geen bijenpak. Alleen wilde/solitaire bijen en handgemaakte bijenhotels.";
      const prompt = (subject
        ? `Een natuurfoto die past bij: ${subject}.`
        : `Een natuurfoto die past bij deze post: ${generated.slice(0, 400)}`) + actionHint + noHoney;
      const format = CHANNEL_FORMAT[channel] ?? "1:1";
      const title = (topic || subject || "AI-beeld").slice(0, 120);
      const result = await generateImage({
        data: {
          prompt,
          format,
          org_id: currentOrg.id,
          channel,
          title,
          caption: subject || undefined,
          save: false,
        },
      });
      if (!result.b64) throw new Error("Geen beeld ontvangen.");
      const wm = await prepareCleanBase64(result.b64, "image/png", title);
      const photo = await uploadPhoto({
        data: {
          org_id: currentOrg.id,
          filename: wm.filename,
          content_type: wm.contentType,
          b64: wm.b64,
          title,
          caption: subject || undefined,
          channel,
          extra_tags: ["ai-gegenereerd"],
        },
      });
      const newPhoto: Photo = {
        id: photo.id,
        title: photo.title,
        caption: photo.caption,
        tags: (photo.tags as string[] | null) ?? [],
        storage_path: photo.storage_path,
        image_url: photo.image_url,
      };
      setPhotos((prev) => [newPhoto, ...prev.filter((p) => p.id !== newPhoto.id)]);
      pickPhoto(newPhoto.id);
      toast.success("Beeld gegenereerd en toegevoegd aan bibliotheek.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Beeldgeneratie mislukt.", {
        action: { label: "Probeer opnieuw", onClick: () => void runGenerateImage() },
      });
    } finally {
      setGeneratingImage(false);
    }
  }

  async function runUploadPhoto(file: File) {
    if (!currentOrg) {
      toast.error("Geen organisatie geselecteerd.");
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Alleen JPG, PNG of WEBP toegestaan.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Bestand is te groot (max 10 MB).");
      return;
    }
    setUploading(true);
    try {
      const wm = await prepareCleanImage(file);
      const title = (topic || file.name.replace(/\.[^.]+$/, "")).slice(0, 120);
      const photo = await uploadPhoto({
        data: {
          org_id: currentOrg.id,
          filename: wm.filename,
          content_type: wm.contentType,
          b64: wm.b64,
          title,
          caption: [topic, keywords].filter(Boolean).join(", ") || undefined,
          channel,
        },
      });
      const newPhoto: Photo = {
        id: photo.id,
        title: photo.title,
        caption: photo.caption,
        tags: (photo.tags as string[] | null) ?? [],
        storage_path: photo.storage_path,
        image_url: photo.image_url,
      };
      setPhotos((prev) => [newPhoto, ...prev.filter((p) => p.id !== newPhoto.id)]);
      pickPhoto(newPhoto.id);
      toast.success("Foto geüpload en toegevoegd aan bibliotheek.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload mislukt.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }



  async function runGenerate() {
    if (generating) return;
    setGenerating(true);
    // Rotate: remember currently selected photo as "recent" for this channel,
    // and clear selection so the next ranking picks a different one.
    if (selectedPhotoId) {
      setRecentByChannel((prev) => {
        const list = prev[channel] ?? [];
        const next = [selectedPhotoId, ...list.filter((id) => id !== selectedPhotoId)].slice(0, 5);
        return { ...prev, [channel]: next };
      });
      setPhotoByChannel((prev) => {
        const copy = { ...prev };
        delete copy[channel];
        return copy;
      });
    }
    setGenerated("");


    try {
      const toneLabel = TONES.find((t) => t.value === tone)?.label ?? "warm en educatief";
      const channelHint = CHANNELS.find((c) => c.value === channel)?.hint ?? "";
      const instagramPlaybook = `
INSTAGRAM VIRAL-PLAYBOOK (verplicht volgen voor Instagram):
• Doel: saves + shares + profielbezoeken. "Slow virality" via educatie en herkenning, niet schreeuwerig.
• EÉN HOOFDBOODSCHAP per post: één probleem, één inzicht, één actie.
• HOOK (max 12 woorden, eerste regel): laat scrollen stoppen.
• DEELBAARHEID: concreet, praktisch inzicht.
• STRUCTUUR probleem → oplossing met korte alinea's.
• LENGTE: MAX 150 woorden (100–140). B1, "je/jij".
• GEEN MARKDOWN. Bullets = emoji vooraan.
• EMOJI: 1–4 functioneel.
• CTA: één concrete inhoudelijke vraag. Bij een praktische checklist mag de CTA opslaan of delen zijn.
• HASHTAGS: 3–5 onderaan, mix branded + niche.
• Vermijd absolute claims, generieke "bijen" (gebruik "wilde bijen").

INSTAGRAM HUMANIZER (AI-tells vermijden, verplicht):
• Verboden woorden en frases: "duik mee in", "ontdek de wereld van", "in de wereld van", "cruciaal", "essentieel", "transformerend", "transformeren", "naadloos", "ontgrendel", "baanbrekend", "game changer", "revolutionair", "magisch", "betoverend", "een ware", "niet zomaar", "laten we eens kijken", "het geheim van", "alles wat je moet weten", "next level", "must have", "het is geen geheim dat", "in een notendop", "stel je voor".
• Geen opening met "Wist je dat" of "Ben jij ook", geen holle afsluiters als "Wat vind jij?" of "Laat het weten in de comments!".
• Geen staccato-trucjes ("Simpel. Natuurlijk. Mooi."), geen "Niet X, maar Y"-constructies, geen drieslagen achter elkaar.
• Geen gedachtestreepjes, geen emoji-rijen (nooit 🔥🔥🔥), geen uitroeptekens achter elke zin.
• Schrijf zoals een vakman uit de werkplaats in Boekel praat: concreet, nuchter, met een eigen observatie.
`;
      const CAROUSEL_RULES = `Structuur: slide 1 is de cover (maximaal 6 woorden, met een duidelijke belofte). Slide 2 is een tweede cover die op zichzelf ook werkt, want Instagram toont slide 2 opnieuw aan wie slide 1 oversloeg. Slides 3 tot en met de voorlaatste geven elk precies één idee, inzicht of stap (maximaal 60 tekens per slide). De voorlaatste slide is een recap die je kunt screenshotten. De laatste slide is één CTA met één actie (opslaan, delen of DM). Geen gedachtestreepjes.`;
      const facebookPlaybook = `
FACEBOOK PLAYBOOK (verplicht volgen voor Facebook):
• Doel: reacties + delen + community-gevoel. Niet "stoppen met scrollen" maar "meedoen met gesprek".
• Persoonlijker dan Instagram. Open met een herkenbare vraag of observatie ("Heb jij vroeger ook meer bijen in de tuin gezien dan nu?").
• EÉN HOOFDBOODSCHAP per post.
• STRUCTUUR: herkenbare opening → kort probleem → praktische uitleg → Happybeez-koppeling (zacht, pas ná de educatieve waarde) → één concrete vraag of deel-CTA.
• LENGTE: standaard KORT, 40 tot 80 woorden. Korte posts krijgen op Facebook de meeste reacties. Alleen bij een verhaal of uitleg die echt ruimte nodig heeft mag het 120 tot 180 woorden worden. Nooit wollig. B1, "je/jij".
• DE EERSTE REGEL is de hook: Facebook kapt af na ca. 2 regels. Die regel moet zonder de rest begrijpelijk en prikkelend zijn.
• KIES PRECIES ÉÉN VORM die past bij het doel (reacties, delen of klik):
  1. Herkenningsvraag (reacties): "Zie jij dit jaar ook minder bijen in je tuin?"
  2. Deze of die (reacties): twee opties, lezer kiest. "Lavendel of tijm, wat trekt bij jou meer bijen?"
  3. Herinnering/nostalgie (reacties): "Weet je nog hoe het vroeger zoemde in de tuin van je opa?"
  4. Praktische tip (delen): één concrete handeling die iemand vandaag kan doen.
  5. Misverstand rechtzetten (delen): een veelgehoorde fout en wat wel klopt.
  6. Achter de schermen in de werkplaats in Boekel (reacties + vertrouwen).
  7. Seizoensmoment (delen): wat er nu in de natuur gebeurt en wat je ermee doet.
  8. Mini-verhaal van een echte observatie (reacties). Nooit verzinnen.
  9. Kinderen en natuur (delen): iets om samen met kinderen te doen of te leren.
  10. Aankondiging of nieuw product (klik): kort, met één duidelijke reden waarom nu.
• ONTWERP OM TE DELEN: delen weegt het zwaarst in het Facebook-algoritme. Vraag jezelf: zou iemand dit doorsturen naar een buurman, ouder of vriend met een tuin? Nuttig, herkenbaar of hartverwarmend.
• GEEN MARKDOWN. Geen sterretjes/bullets met * of -. Korte alinea's, witregels tussen blokken.
• TOON: rustig, deskundig, natuurvriendelijk, menselijk. Lokale trots ("handgemaakt in Boekel") werkt hier sterker dan op Instagram.
• WAARDEN die delen uitlokken: zorg voor natuur, tegen verstening, kinderen iets leren, ambacht, biodiversiteit dichtbij huis, kleine actie groot effect.
• CTA: één concrete reactievraag of deel-CTA, NOOIT "sla op". Voorbeelden: "Deel dit met iemand met een tuin.", "Herken jij dit in jouw tuin?", "Welke bloemen doen het goed bij jou?"
• VERBODEN (engagement bait, wordt door Facebook afgestraft): "tag iemand", "like als", "reageer met JA", "deel als je het eens bent", "typ 1 als", en ja/nee-vragen zonder inhoud. Ook geen te algemene vragen ("Wat vind jij hiervan?").
• LINKS: zet een link liever in de eerste reactie dan in de posttekst, tenzij het doel een klik is.
• Vermijd harde verkoop. Educatie eerst, product als oplossing.
• HASHTAGS: maximaal 0 tot 2 onderaan, liever geen. Geen lijst hashtags.
• Vermijd absolute claims, generieke "bijen" (gebruik "wilde bijen" / "solitaire bijen").
`;
      const linkedinPlaybook = `
LINKEDIN PLAYBOOK (verplicht volgen voor LinkedIn):
• Doel: reacties, shares, profielbezoeken via professionele micro-inzichten. GEEN likes-jacht, GEEN engagement farming ("reageer BIJ als…"), GEEN harde verkoop.
• TOON: professioneel, deskundig, rustig, toegankelijk, menselijk. Happybeez = betrouwbare expert in wilde bijen, biodiversiteit en natuurvriendelijke bijenhotels.
• EÉN HOOFDBOODSCHAP per post. Eén scherpe stelling, observatie of misverstand.
• STRUCTUUR (strikt):
  1. HOOK: sterke professionele observatie of stelling in MAX 12 woorden, als losse openingsregel.
  2. Korte uitleg van probleem of misverstand (1–2 zinnen).
  3. 2–4 praktische inzichten of tips, elk op een nieuwe regel met witregel ertussen. Mag een 🌿 / ☀️ / 🐝 / 📌 emoji vooraan, maximaal één per regel.
  4. Subtiele Happybeez-koppeling, PAS NA de educatieve waarde. Productdetails alleen als inhoudelijk relevant: handgemaakt in Boekel, onbehandeld beukenhout, Douglas hout, geborsteld RVS, diepe gladde nestgangen, verschillende diameters, verwisselbare cassettes.
  5. Afsluitende INHOUDELIJKE vraag waarop professionals vanuit eigen ervaring kunnen reageren — concreet over tuin, werkplek, bedrijfsterrein, schoolplein of duurzaam/MVO-beleid. NIET "Wat vind jij hiervan?".
• LENGTE: 900–1400 tekens. Korte zinnen, korte alinea's, witregels tussen blokken.
• GEEN MARKDOWN, geen sterretjes, geen ###-koppen, geen lijsten met "-" of "*".
• EMOJI: maximaal 3, functioneel (🌿 biodiversiteit, 🐝 bijen, ☀️ zon, 🚫 gif, 📌 checklist). Niet elke regel een emoji.
• HASHTAGS: maximaal 3 onderaan, relevant (bv. #biodiversiteit #wildebijen #bijenhotel).
• Vermijd: clickbait, overdreven claims ("red de bijen", "perfecte oplossing"), generieke "bijen" — gebruik "wilde bijen" / "solitaire bijen". Benadruk dat een bijenhotel alleen werkt mét bloemen, zon, beschutting en gifvrije omgeving.
• Relevant voor: bedrijven met groen terrein, scholen, zorginstellingen, gemeenten, hoveniers, vastgoed, recreatieparken, duurzame ondernemers, HR/CSR/ESG-verantwoordelijken én tuinliefhebbers.

LINKEDIN ALGORITME 2026 (verplicht):
• DE VOUW: LinkedIn kapt op mobiel af na ca. 210 tekens ("...meer weergeven"). De eerste 2 regels moeten samen onder 210 tekens blijven en nieuwsgierigheid wekken zonder clickbait. Geen begroeting, geen aanloop, geen "Vandaag wil ik iets delen".
• GEEN EXTERNE LINK in de posttekst (halveert het bereik). Verwijs hooguit naar "link in de eerste reactie".
• HASHTAGS: 0 tot 3 specifieke niche-hashtags. Liever 1 goede dan 5 algemene.
• Schrijf voor "dwell time": concrete details, getallen en een herkenbare situatie houden lezers vast.
• De slotvraag moet een reactie van minimaal een zin uitlokken (ervaring, mening, voorbeeld), geen ja/nee-vraag.

HOOKFORMULES (kies er precies één die past bij het onderwerp):
1. Misverstand: "De meeste bijenhotels in tuinen blijven leeg. Dit is de reden."
2. Contra-intuïtief inzicht: een stelling die tegen de gangbare aanname ingaat.
3. Concreet getal: "Nederland heeft 360 soorten wilde bijen. De helft staat op de Rode Lijst."
4. Mini-verhaal uit de werkplaats in Boekel: begin midden in een moment.
5. Observatie uit de praktijk: "Vorige week zag ik bij een schoolplein..."
6. Voor/na: hoe een plek veranderde nadat er bloemen, zon en nestgelegenheid kwamen.
7. Fout die we zelf maakten en wat we ervan leerden.
8. Vraag die klanten ons steeds stellen, met een verrassend antwoord.
9. Kleine actie, groot effect: één concrete handeling met meetbaar resultaat.
10. Stelling voor professionals (MVO, ESG, groen terrein) die discussie uitnodigt.
Feiten en getallen moeten kloppen; verzin geen cijfers, klanten of anekdotes. Gebruik bij twijfel een algemene observatie.

HUMANIZER-REGELS (AI-tells vermijden, verplicht):
• Verboden woorden: "in het huidige landschap", "duik in", "ontgrendel", "naadloos", "cruciaal", "essentieel", "baanbrekend", "game changer", "revolutionair", "navigeren", "faciliteren", "optimaliseren", "synergie", "holistisch", "transformeren", "tapijt", "paradigma".
• Geen staccato-trucjes zoals "Kort. Krachtig. Klaar." of "Niet X. Niet Y. Maar Z."
• Geen retorische drieslagen achter elkaar, geen "Het resultaat?" als losse zin.
• Geen gedachtestreepjes of koppelstreepjes tussen zinsdelen.
• Wissel korte en langere zinnen natuurlijk af, schrijf zoals een vakman praat: concreet, nuchter, met een persoonlijke blik.
`;

      const blogPlaybook = `
BLOG PLAYBOOK (verplicht volgen voor Blog):
• Doel: organisch verkeer, Google Discover, backlinks, nieuwsbriefrecirculatie. "Viraal" = distributie-architectuur, geen social spike.
• TOON: people-first, bewijsgericht, helder, deskundig. Geen overtrokken claims.
• STRUCTUUR:
  1. TITEL: uniek, concreet, belofte aan lezer (max ~60 tekens).
  2. INTRO: vraag of probleem in 2-3 zinnen, beloof de oplossing.
  3. BODY: tussenkoppen (H2/H3), korte alinea's, bullets/tabellen, eigen inzichten of observaties.
  4. Happybeez-koppeling: productdetails alleen waar relevant (handgemaakt in Boekel, materialen, nestgangen).
  5. CONCLUSIE: samenvatting + duidelijke CTA (nieuwsbrief, gerelateerd artikel, delen).
• SEO: gebruik kernwoord natuurlijk in titel, intro en tussenkoppen. Geen keyword-stuffing.
• META: unieke meta description (~150-160 tekens), beschrijvende alt-tekst voor beelden.
• INTERN: link naar 1-2 gerelateerde artikelen of productpagina's.
• DISTRIBUTIE: social snippets en quote-cards publiceren op dag van publicatie, push via nieuwsbrief.
• LENGTE: 600-1200 woorden. Elke zin moet waarde toevoegen.
• GEEN hashtags.
`;

      const bp = brandProfile;
      const brandBlock = bp
        ? `MERKPROFIEL (verplicht toepassen — dit is het merk waarvoor je schrijft):
${bp.industry ? `• Branche: ${bp.industry}` : ""}
${bp.audience ? `• Doelgroep: ${bp.audience}` : ""}
${bp.tone ? `• Tone-of-voice: ${bp.tone} (combineer met gekozen toon hieronder)` : ""}
${bp.pillars && bp.pillars.length ? `• Contentpijlers: ${bp.pillars.join(" | ")}` : ""}
${bp.usps && bp.usps.length ? `• USP's om (subtiel) te verweven: ${bp.usps.join(" | ")}` : ""}
${bp.website ? `• Website: ${bp.website}` : ""}`.replace(/\n\n+/g, "\n")
        : "";

      const prompt = `Je schrijft een ${contentType.replace("_", " ")} post voor ${channel} namens Happybeez — handgemaakte natuurvriendelijke bijenhotels uit Boekel.

${brandBlock}

Toon: ${toneLabel}
Platform: ${channelHint}
${topic ? `Onderwerp: ${topic}` : ""}
${keywords ? `Kernwoorden: ${keywords}` : ""}

MERKSTIJL: rustig, deskundig, natuurvriendelijk. Gebruik termen: solitaire/wilde bijen, nestelgelegenheid, biodiversiteit, onbehandeld beukenhout/Douglas, diepe gladde nestgangen, handgemaakt in Boekel.

HARDE MERKFEITEN (nooit tegen ingaan):
• Happybeez verkoopt uitsluitend handgemaakte bijenhotels voor WILDE / SOLITAIRE bijen. Er wordt GEEN honing geproduceerd, geoogst of verkocht.
• Solitaire bijen maken geen honing, leven niet in korven of volken en worden niet gehouden door imkers.
• VERBODEN woorden en beelden: honing, honing oogsten, imker, bijenkorf, honingraat, bijenvolk, honingbij als eigen product, bijenpak, smaak/oogst van honing.
• VERMIJD verder: absolute claims, generiek "bijen" (schrijf "wilde bijen"), suggestie dat een hotel voedsel biedt, garanties.

TITEL-CONSISTENTIE (belangrijk):
• De titel moet exact de lading van de posttekst dekken. Als het onderwerp niet klopt met de inhoud (bijvoorbeeld een titel over honing bij een tekst over nestgangen), NEGEER de foute titel en formuleer zelf een kloppende titel.
• Goede titelvorm: concreet + waarom het uitmaakt, bv. "Waarom gladde nestgangen belangrijk zijn voor wilde bijen" of "Zo maken we een veilig bijenhotel".

HOOK-EIS (belangrijk):
• De eerste regel noemt een concreet gevolg, risico of verrassend feit — geen algemene inleiding en geen vraag zonder inzet.
• Voorbeeld van het gewenste niveau: "Een splinterige nestgang kan de vleugels van een wilde bij beschadigen."

SCHRIJFSTIJL (streng): gebruik GEEN gedachtestreepjes of koppelstreepjes tussen zinsdelen (dus geen "—", "–" of " - "). Dat leest als AI-tekst. Splits de zin op, of gebruik een komma, dubbele punt of punt.

AFSLUITING: sluit altijd af met één concrete, inhoudelijke uitnodiging (iets bekijken, delen, reageren of volgen voor praktische kennis over wilde bijen). Geen holle "like & follow".

${channel === "instagram" ? instagramPlaybook : channel === "facebook" ? facebookPlaybook : channel === "linkedin" ? linkedinPlaybook : channel === "blog" ? blogPlaybook : `CTA kort en neutraal. Geen hashtags.`}

ANTWOORDFORMAAT (exact aanhouden, in het Nederlands, geen markdown):
TITEL: <kloppende titel, max 70 tekens>
POST:
<de volledige posttekst>
${carouselMode ? `CAROUSEL:
<verplicht 6 tot 10 slides, elk op een eigen regel als "1) Slide-tekst". ${CAROUSEL_RULES}>` : (channel === "instagram" || channel === "facebook" ? `CAROUSEL:
<alleen als het onderwerp technisch of stapsgewijs is: 6 tot 10 slides, elk op een eigen regel als "1) Slide-tekst". ${CAROUSEL_RULES} Anders schrijf je precies: geen>` : "")}`;
      const { text } = await generate({ data: { prompt, system: happybeezVoicePrompt() } });
      const titleMatch = text.match(/^\s*TITEL:\s*(.+)$/m);
      const postMatch = text.match(/POST:\s*\n?([\s\S]*?)(?:\n\s*CAROUSEL:|$)/);
      const carouselMatch = text.match(/CAROUSEL:\s*\n?([\s\S]*)$/);
      const postText = stripDashes((postMatch?.[1] ?? text).trim());
      const slides = (carouselMatch?.[1] ?? "")
        .split(/\n/)
        .map((l) => l.replace(/^\s*\d+[).:]?\s*/, "").trim())
        .filter((l) => l.length > 2 && !/^geen$/i.test(l))
        .map(stripDashes);
      setGenerated(postText);
      setCarousel(slides);
      setSlidePhotoIds({});
      setTargetSlide(slides.length > 0 ? 0 : null);
      const newTitle = stripDashes(titleMatch?.[1]?.trim() ?? "");
      setSuggestedTitle(newTitle);
      if (newTitle && !topic) setTopic(newTitle);
      toast.success("Content gegenereerd.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI-fout");
    } finally {
      setGenerating(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(generated);
    setCopied(true);
    toast.success("Gekopieerd.");
    setTimeout(() => setCopied(false), 1800);
  }

  async function saveToCalendar() {
    if (!generated || !user) return;
    if (!currentOrg) {
      toast.error("Geen actieve organisatie geselecteerd.");
      return;
    }
    setSaving(true);
    const cleanText = stripDashes(generated);
    const fallbackTitle = `${contentType} ${channel}`;
    if (search.item) {
      // Update the existing calendar item the user came from.
      const { error } = await supabase
        .from("content_calendar_items")
        .update({
          title: stripDashes(topic || fallbackTitle),
          channel,
          content_type: contentType,
          publish_date: saveDate,
          content_text: cleanText,
          image_url: previewImage,
          image_storage_path: previewStoragePath,
        })
        .eq("id", search.item);
      setSaving(false);
      if (error) return toast.error(error.message);
      toast.success("Kalender-item bijgewerkt.");
      return;
    }
    const { error } = await supabase.from("content_calendar_items").insert({
      user_id: user.id,
      org_id: currentOrg.id,
      title: stripDashes(topic || fallbackTitle),
      channel,
      content_type: contentType,
      status: "draft",
      publish_date: saveDate,
      content_text: cleanText,
      image_url: previewImage,
      image_storage_path: previewStoragePath,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Opgeslagen in kalender.");

  }

  const hasPreview = channel === "instagram" || channel === "linkedin" || channel === "facebook" || channel === "blog";

  return (
    <div
      className="min-h-full"
      style={{
        ["--hb-green" as string]: "#6F8A3A",
        ["--hb-green-dark" as string]: "#56702A",
        ["--hb-dark" as string]: "#263022",
        ["--hb-wood" as string]: "#B98549",
        ["--hb-honey" as string]: "#D2A13A",
        ["--hb-offwhite" as string]: "#F6F3EA",
        ["--hb-border" as string]: "#E5E2DA",
        background: "var(--hb-offwhite)",
        color: "var(--hb-dark)",
        fontFamily: 'Inter, "Helvetica Neue", Roboto, Arial, system-ui, sans-serif',
      }}
    >
      <div className="px-4 sm:px-8 py-8 max-w-7xl mx-auto">
        <div
          className="mb-6 rounded-2xl px-6 py-7 flex items-center justify-between gap-4 shadow-sm"
          style={{
            background: "linear-gradient(135deg, var(--hb-green) 0%, var(--hb-green-dark) 100%)",
            color: "#fff",
          }}
        >
          <div>
            <span className="text-[11px] tracking-[0.22em] uppercase opacity-80">
              Happybeez · Social Studio
            </span>
            <h1 className="font-bold text-2xl sm:text-3xl mt-1" style={{ letterSpacing: "-0.01em" }}>
              Schrijf in onze stem
            </h1>
            <p className="text-sm mt-2 opacity-90 max-w-xl">
              Rustig, deskundig en natuurvriendelijk. Eerst helpen, daarna pas verkopen.
            </p>
          </div>
          <div
            className="hidden sm:flex h-14 w-14 rounded-full items-center justify-center shrink-0"
            style={{ background: "rgba(255,255,255,0.18)" }}
          >
            <Sparkles className="w-7 h-7" style={{ color: "#fff" }} />
          </div>
        </div>

        <div className={hasPreview ? "grid lg:grid-cols-3 gap-6" : "grid lg:grid-cols-2 gap-6"}>
          {/* Settings column */}
          <div className="space-y-5">
            <div className="rounded-2xl p-6 shadow-sm" style={{ background: "#fff", border: "1px solid var(--hb-border)" }}>
              <h2 className="font-semibold mb-4 flex items-center gap-2 text-base" style={{ color: "var(--hb-dark)" }}>
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--hb-green)" }} />
                Instellingen
              </h2>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Kanaal</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CHANNELS.map((ch) => {
                      const active = channel === ch.value;
                      return (
                        <button
                          key={ch.value}
                          onClick={() => setChannel(ch.value)}
                          type="button"
                          className="px-3 py-2 rounded-lg text-xs font-medium transition-all text-left"
                          style={{
                            background: active ? "var(--hb-green)" : "var(--hb-offwhite)",
                            color: active ? "#fff" : "var(--hb-dark)",
                            border: `1px solid ${active ? "var(--hb-green)" : "var(--hb-border)"}`,
                          }}
                        >
                          {ch.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Type content</Label>
                  <Select value={contentType} onValueChange={(v) => setContentType(v as ContentType)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CONTENT_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Toon</Label>
                  <Select value={tone} onValueChange={(v) => setTone(v as Tone)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TONES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="topic">Onderwerp (optioneel)</Label>
                  <Input id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Bijv: solitaire metselbijen in de lente…" />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="kw">Kernwoorden (optioneel)</Label>
                  <Input id="kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="bijenhotel, bestuiving, biodiversiteit…" />
                </div>

                <div className="space-y-2 pt-2" style={{ borderTop: "1px dashed var(--hb-border)" }}>
                  <div className="flex items-center justify-between pt-2">
                    <Label className="mb-0">Ideeën voor deze post</Label>
                    <button
                      type="button"
                      onClick={runFetchIdeas}
                      disabled={ideasLoading}
                      className="text-[11px] underline disabled:opacity-50"
                      style={{ color: "var(--hb-green-dark)" }}
                    >
                      {ideasLoading ? "Ideeën ophalen…" : ideas.length ? "Ververs 5 ideeën" : "Genereer 5 ideeën"}
                    </button>
                  </div>
                  {ideasCampaign && (
                    <div className="text-[11px] rounded-md px-2 py-1.5" style={{ background: "var(--hb-offwhite)", border: "1px solid var(--hb-border)", color: "var(--hb-dark)" }}>
                      Campagne: <span className="font-semibold">{ideasCampaign.theme}</span>
                      {ideasCampaign.block ? <> · week {ideasCampaign.week}: {ideasCampaign.block}</> : null}
                    </div>
                  )}
                  {ideas.length > 0 && (
                    <ul className="space-y-1.5">
                      {ideas.map((idea, i) => (
                        <li key={i}>
                          <button
                            type="button"
                            onClick={() => {
                              setTopic(idea.title);
                              toast.success("Idee overgenomen als onderwerp.");
                            }}
                            className="w-full text-left rounded-lg px-3 py-2 text-xs transition-colors hover:bg-[var(--hb-offwhite)]"
                            style={{ border: "1px solid var(--hb-border)", background: "#fff", color: "var(--hb-dark)" }}
                            title="Klik om dit idee als onderwerp te gebruiken"
                          >
                            <div className="font-semibold leading-snug">{idea.title}</div>
                            {idea.hook && (
                              <div className="mt-0.5 opacity-80 leading-snug">{idea.hook}</div>
                            )}
                            {idea.angle && (
                              <div className="mt-1 text-[10px] opacity-60 italic">{idea.angle}</div>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!ideas.length && !ideasLoading && (
                    <p className="text-[11px]" style={{ color: "var(--hb-dark)", opacity: 0.6 }}>
                      Krijg 5 concrete ideeën op basis van de actieve maandcampagne, het gekozen kanaal en type. Klik op een idee om het over te nemen.
                    </p>
                  )}
                </div>

                {(channel === "instagram" || channel === "facebook") && (
                  <label
                    className="flex items-start gap-2 rounded-xl px-3 py-2 text-xs cursor-pointer"
                    style={{ background: "rgba(111, 138, 58, 0.10)", border: "1px solid var(--hb-border)", color: "var(--hb-dark)" }}
                  >
                    <input
                      type="checkbox"
                      checked={carouselMode}
                      onChange={(e) => setCarouselMode(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold">Maak er een carrousel van (5 slides)</span>
                      <br />
                      Je krijgt 5 slideteksten en kunt per slide een eigen foto kiezen en doorswipen in de preview.
                    </span>
                  </label>
                )}

                <Button
                  onClick={runGenerate}
                  disabled={generating}
                  className="w-full font-semibold rounded-full h-11 hover:brightness-110 transition"
                  style={{ background: "var(--hb-green)", color: "#fff" }}
                >
                  {generating ? (<><Loader2 className="w-4 h-4 mr-2 animate-spin" />AI schrijft…</>) : (<><Wand2 className="w-4 h-4 mr-2" />{carouselMode ? "Carrousel genereren" : "Content genereren"}</>)}
                </Button>


              </div>
            </div>
          </div>

          {/* Generated post column */}
          <div>
            <div
              className="rounded-2xl overflow-hidden min-h-[500px] flex flex-col shadow-sm"
              style={{ background: "#fff", border: "1px solid var(--hb-border)" }}
            >
              <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--hb-border)" }}>
                <h2 className="font-semibold" style={{ color: "var(--hb-dark)" }}>Gegenereerde post</h2>
                {generated && !generating && (
                  <button onClick={runGenerate} className="p-2 rounded-md transition-colors hover:bg-[var(--hb-offwhite)]" title="Opnieuw genereren" type="button" style={{ color: "var(--hb-dark)" }}>
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>

              {generating ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8">
                  <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(111, 138, 58, 0.12)" }}>
                    <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--hb-green)" }} />
                  </div>
                  <p className="text-sm" style={{ color: "var(--hb-dark)", opacity: 0.7 }}>AI schrijft je post…</p>
                </div>
              ) : generated ? (
                <div className="flex-1 flex flex-col">
                  <textarea
                    value={generated}
                    onChange={(e) => setGenerated(e.target.value)}
                    spellCheck
                    className="flex-1 min-h-[280px] w-full resize-y p-5 whitespace-pre-wrap text-[15px] leading-[1.6] bg-transparent outline-none focus:ring-0 border-0"
                    style={{ color: "var(--hb-dark)" }}
                    aria-label="Bewerk de gegenereerde post"
                  />

                  <GeneratedFeedback channel={channel} text={generated} />

                  {suggestedTitle && suggestedTitle !== topic && (
                    <div className="mx-5 mb-3 rounded-xl px-4 py-3 text-sm" style={{ background: "rgba(217, 161, 58, 0.12)", border: "1px solid var(--hb-border)" }}>
                      <div className="font-semibold mb-1" style={{ color: "var(--hb-dark)" }}>Voorgestelde titel</div>
                      <div className="mb-2" style={{ color: "var(--hb-dark)", opacity: 0.85 }}>{suggestedTitle}</div>
                      <button
                        type="button"
                        onClick={() => setTopic(suggestedTitle)}
                        className="text-xs font-semibold underline"
                        style={{ color: "var(--hb-green-dark)" }}
                      >
                        Titel overnemen (past bij de tekst)
                      </button>
                    </div>
                  )}

                  {carousel.length > 0 && (
                    <div className="mx-5 mb-3 rounded-xl px-4 py-3 text-sm" style={{ background: "rgba(111, 138, 58, 0.10)", border: "1px solid var(--hb-border)" }}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold" style={{ color: "var(--hb-dark)" }}>Carrousel ({carousel.length} slides)</span>
                        <Button
                          type="button"
                          size="sm"
                          onClick={downloadSlides}
                          disabled={downloadingSlides}
                          className="rounded-full h-7 text-[11px] font-semibold hover:brightness-110"
                          style={{ background: "var(--hb-green)", color: "#fff" }}
                        >
                          {downloadingSlides ? "Downloaden…" : "Download alle slides"}
                        </Button>
                      </div>
                      <p className="mb-2 text-[11px]" style={{ color: "var(--hb-dark)", opacity: 0.7 }}>
                        Kies per slide een eigen foto uit de foto- &amp; kennisbank hieronder. Downloads bevatten watermerk en slide-tekst.
                      </p>
                      <div className="space-y-2">
                        {carousel.map((s, i) => {
                          const img = slideImages[i];
                          const isTarget = targetSlide === i;
                          return (
                            <div
                              key={i}
                              className="flex items-center gap-3 rounded-lg p-2"
                              style={{
                                background: "#fff",
                                border: isTarget ? "2px solid var(--hb-green)" : "1px solid var(--hb-border)",
                              }}
                            >
                              <div className="w-12 h-12 rounded-md overflow-hidden shrink-0" style={{ background: "rgba(0,0,0,0.06)" }}>
                                {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : null}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-[11px] font-semibold" style={{ color: "var(--hb-dark)", opacity: 0.6 }}>Slide {i + 1}</div>
                                <div className="truncate" style={{ color: "var(--hb-dark)" }}>{s}</div>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setTargetSlide(isTarget ? null : i)}
                                  className="text-[11px] underline"
                                  style={{ color: "var(--hb-green-dark)" }}
                                >
                                  {isTarget ? "Klaar met kiezen" : "Kies foto"}
                                </button>
                                <button
                                  type="button"
                                  disabled={!img}
                                  onClick={() =>
                                    img &&
                                    void downloadImage(
                                      img,
                                      `${(suggestedTitle || topic || "carrousel").slice(0, 60)}-slide-${i + 1}`,
                                      s,
                                    )
                                  }
                                  className="text-[11px] underline disabled:opacity-40"
                                  style={{ color: "var(--hb-green-dark)" }}
                                >
                                  Download
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {targetSlide !== null && (
                        <p className="mt-2 text-[11px] font-semibold" style={{ color: "var(--hb-green-dark)" }}>
                          Klik hieronder een foto (of upload/genereer er één) voor slide {targetSlide + 1}.
                        </p>
                      )}
                    </div>
                  )}


                  {(hasPreview || photos.length > 0) && (
                    <div className="p-4 border-t" style={{ borderColor: "var(--hb-border)" }}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--hb-dark)", opacity: 0.7 }}>
                          <ImageIcon className="w-3.5 h-3.5 inline mr-1" />
                          {carousel.length > 0 && targetSlide !== null
                            ? `Kies foto voor slide ${targetSlide + 1}`
                            : showAllPhotos
                              ? "Foto- & kennisbank"
                              : "Voorgestelde foto's"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAllPhotos((v) => !v)}
                          className="text-[11px] underline"
                          style={{ color: "var(--hb-green-dark)" }}
                        >
                          {showAllPhotos ? "Toon suggesties" : `Alle foto's (${photos.length})`}
                        </button>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void runUploadPhoto(f);
                        }}
                      />
                      {gridPhotos.length === 0 ? (
                        <div className="space-y-2">
                          <p className="text-xs" style={{ color: "var(--hb-dark)", opacity: 0.6 }}>
                            Geen relevante foto's in je bibliotheek. Genereer er één, of upload er zelf een.
                          </p>
                          <Button
                            type="button"
                            onClick={runGenerateImage}
                            disabled={generatingImage || uploading}
                            className="w-full rounded-full font-semibold hover:brightness-110"
                            style={{ background: "var(--hb-honey)", color: "var(--hb-dark)" }}
                          >
                            {generatingImage ? (
                              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Beeld maken…</>
                            ) : (
                              <><Sparkles className="w-4 h-4 mr-2" /> Genereer beeld met AI</>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading || generatingImage}
                            className="w-full rounded-full font-semibold"
                            style={{ borderColor: "var(--hb-border)", color: "var(--hb-dark)" }}
                          >
                            {uploading ? (
                              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Uploaden…</>
                            ) : (
                              <><Upload className="w-4 h-4 mr-2" /> Eigen foto uploaden</>
                            )}
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div
                            className={`grid grid-cols-6 gap-2 ${showAllPhotos ? "max-h-64 overflow-y-auto pr-1" : ""}`}
                          >
                            {gridPhotos.map((p) => {
                              const active = !useExistingImage && p.id === selectedPhoto?.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => pickPhoto(p.id)}
                                  title={p.title}
                                  className="aspect-square rounded-lg overflow-hidden transition-all"
                                  style={{
                                    outline: active ? "3px solid var(--hb-green)" : "1px solid var(--hb-border)",
                                    outlineOffset: active ? "1px" : "0",
                                  }}
                                >
                                  {p.image_url ? (
                                    <img src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-[9px] opacity-50">
                                      geen beeld
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          <div className="mt-2 flex items-center gap-3 text-[11px]">
                            <button
                              type="button"
                              onClick={runGenerateImage}
                              disabled={generatingImage || uploading}
                              className="underline disabled:opacity-50"
                              style={{ color: "var(--hb-green-dark)" }}
                            >
                              {generatingImage ? "Beeld maken…" : "Genereer AI-beeld"}
                            </button>
                            <span style={{ color: "var(--hb-dark)", opacity: 0.4 }}>·</span>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={uploading || generatingImage}
                              className="underline disabled:opacity-50"
                              style={{ color: "var(--hb-green-dark)" }}
                            >
                              {uploading ? "Uploaden…" : "Eigen foto uploaden"}
                            </button>
                          </div>
                        </>
                      )}

                    </div>
                  )}

                  <div className="p-4 space-y-3" style={{ borderTop: "1px solid var(--hb-border)" }}>
                    <div className="flex gap-2">
                      <Button onClick={copy} variant="outline" className="flex-1 rounded-full" type="button" style={{ borderColor: "var(--hb-border)", color: "var(--hb-dark)" }}>
                        {copied ? (<><CheckCheck className="w-4 h-4 mr-2" /> Gekopieerd</>) : (<><Copy className="w-4 h-4 mr-2" /> Kopiëren</>)}
                      </Button>
                    </div>
                    <div className="flex gap-2 items-end">
                      <div className="flex-1 space-y-1">
                        <Label htmlFor="save-date" className="text-xs">Datum</Label>
                        <Input id="save-date" type="date" value={saveDate} onChange={(e) => setSaveDate(e.target.value)} />
                      </div>
                      <Button onClick={saveToCalendar} disabled={saving} className="rounded-full font-semibold hover:brightness-110" style={{ background: "var(--hb-green)", color: "#fff" }}>
                        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                        Naar kalender
                      </Button>
                    </div>
                    <SaveAdvice channel={channel} date={saveDate} />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 p-8 text-center">
                  <Wand2 className="w-10 h-10" style={{ color: "var(--hb-green)", opacity: 0.35 }} />
                  <p className="text-sm" style={{ color: "var(--hb-dark)", opacity: 0.7 }}>
                    Stel de instellingen in en klik op <span style={{ fontWeight: 600 }}>Content genereren</span>.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Phone mockup column */}
          {hasPreview && (
            <div className="flex flex-col items-center">
              <span className="text-xs uppercase tracking-wider mb-3" style={{ color: "var(--hb-dark)", opacity: 0.6 }}>
                Preview op telefoon
              </span>
              {channel === "instagram" && (
                <PhoneMockup
                  image={previewImage}
                  caption={generated}
                  overlayText={undefined}
                  slides={carousel.length > 0 ? carousel : undefined}
                  slideImages={carousel.length > 0 ? slideImages : undefined}
                />
              )}
              {channel === "linkedin" && (
                <LinkedInMockup image={previewImage} caption={generated} overlayText={undefined} />
              )}
              {channel === "facebook" && (
                <FacebookMockup
                  image={previewImage}
                  caption={generated}
                  overlayText={undefined}
                  slides={carousel.length > 0 ? carousel : undefined}
                  slideImages={carousel.length > 0 ? slideImages : undefined}
                />
              )}
              {channel === "blog" && (
                <BlogMockup image={previewImage} caption={generated} title={topic} />
              )}
            </div>
          )}
        </div>

        <div className="mt-6 max-w-3xl">
          <StrategyPanel channel={channel} />
        </div>
      </div>
    </div>
  );
}

function FeedbackChip({
  icon: Icon,
  level,
  label,
  message,
}: {
  icon: typeof AlertCircle;
  level: "good" | "warning" | "bad";
  label: string;
  message: string;
}) {
  return (
    <div
      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs"
      style={{ background: levelBg(level), color: levelColor(level) }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="font-medium">{label}:</span>
      <span>{message}</span>
    </div>
  );
}

function GeneratedFeedback({ channel, text }: { channel: StrategyChannel; text: string }) {
  const word = wordFeedback(channel, text);
  const hook = hookFeedback(channel, text);
  const tag = hashtagFeedback(channel, text);
  const rules = CHANNEL_RULES[channel];

  return (
    <div className="px-5 pb-3">
      <div className="flex flex-wrap items-center gap-2">
        <FeedbackChip
          icon={word.level === "good" ? CheckCircle2 : word.level === "warning" ? Clock : AlertCircle}
          level={word.level}
          label="Lengte"
          message={word.message || `${rules.wordRange[0]}-${rules.wordRange[1]} woorden`}
        />
        <FeedbackChip
          icon={hook.level === "good" ? CheckCircle2 : AlertCircle}
          level={hook.level}
          label="Hook"
          message={hook.message || `max ${rules.hookMaxWords} woorden`}
        />
        <FeedbackChip
          icon={tag.level === "good" ? CheckCircle2 : tag.level === "warning" ? Clock : AlertCircle}
          level={tag.level}
          label="Hashtags"
          message={tag.message || `${rules.hashtagRange[0]}-${rules.hashtagRange[1]}`}
        />
      </div>
    </div>
  );
}

function StrategyPanel({ channel }: { channel: StrategyChannel }) {
  const [open, setOpen] = useState(false);
  const rules = CHANNEL_RULES[channel];

  return (
    <div
      className="rounded-2xl overflow-hidden shadow-sm"
      style={{ background: "#fff", border: "1px solid var(--hb-border)" }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 text-left"
      >
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4" style={{ color: "var(--hb-green)" }} />
          <span className="font-semibold text-sm" style={{ color: "var(--hb-dark)" }}>
            Strategie voor {rules.emoji} {rules.label}
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4" style={{ color: "var(--hb-dark)", opacity: 0.6 }} />
        ) : (
          <ChevronDown className="w-4 h-4" style={{ color: "var(--hb-dark)", opacity: 0.6 }} />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-1 space-y-3 text-sm" style={{ color: "var(--hb-dark)" }}>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg p-3" style={{ background: "var(--hb-offwhite)" }}>
              <div className="font-semibold mb-1">Doel</div>
              <div style={{ opacity: 0.85 }}>{rules.goal}</div>
            </div>
            <div className="rounded-lg p-3" style={{ background: "var(--hb-offwhite)" }}>
              <div className="font-semibold mb-1">Aanbevolen format</div>
              <div style={{ opacity: 0.85 }}>{rules.format}</div>
            </div>
            <div className="rounded-lg p-3" style={{ background: "var(--hb-offwhite)" }}>
              <div className="font-semibold mb-1">Beste tijd</div>
              <div style={{ opacity: 0.85 }}>{rules.bestTimes}</div>
            </div>
            <div className="rounded-lg p-3" style={{ background: "var(--hb-offwhite)" }}>
              <div className="font-semibold mb-1">Beste dagen</div>
              <div style={{ opacity: 0.85 }}>{rules.bestDays}</div>
            </div>
          </div>

          <div>
            <div className="font-semibold mb-1.5">Tips</div>
            <ul className="space-y-1 text-xs" style={{ opacity: 0.85 }}>
              {rules.tips.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span>•</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-semibold mb-1.5">Vermijd</div>
            <ul className="space-y-1 text-xs" style={{ opacity: 0.85 }}>
              {rules.avoid.map((a, i) => (
                <li key={i} className="flex gap-2">
                  <span>✕</span>
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-semibold mb-1.5">CTA-voorbeelden</div>
            <div className="flex flex-wrap gap-2">
              {rules.ctaExamples.map((cta, i) => (
                <span
                  key={i}
                  className="text-[11px] rounded-full px-2.5 py-1"
                  style={{ background: "var(--hb-offwhite)", border: "1px solid var(--hb-border)" }}
                >
                  {cta}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SaveAdvice({ channel, date }: { channel: StrategyChannel; date: string }) {
  const rules = CHANNEL_RULES[channel];
  const dayName = date
    ? new Date(date + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "short" })
    : "";

  return (
    <div
      className="rounded-xl px-4 py-3 text-xs"
      style={{ background: "rgba(111, 138, 58, 0.10)", color: "var(--hb-dark)" }}
    >
      <div className="flex items-start gap-2">
        <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--hb-green)" }} />
        <div className="space-y-1">
          <div className="font-semibold">Advies bij opslaan</div>
          <div>
            Voor {rules.label} gebruik je best een <span className="font-medium">{rules.format}</span>.
            {rules.bestTimes !== "n.v.t." && (
              <> Ideale posttijd: <span className="font-medium">{rules.bestTimes}</span>.</>
            )}
            {date && rules.bestDays !== "n.v.t." && (
              <> {dayName} valt binnen <span className="font-medium">{rules.bestDays}</span>.</>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
