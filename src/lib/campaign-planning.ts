export type PlanningMonth = { year: number; month: number; key: string; start: string; end: string };

export function amsterdamDate(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function monthWindow(from: string, offset = 0): PlanningMonth[] {
  const year = Number(from.slice(0, 4));
  const month = Number(from.slice(5, 7));
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 + offset + i, 1));
    const key = d.toISOString().slice(0, 7);
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, key, start: `${key}-01`, end };
  });
}

export const WEEK_CHANNELS = ["linkedin", "instagram", "facebook"] as const;
export function canReplaceWeekProposal(post: { status: string; source_type: string | null }, requested: boolean): boolean {
  return requested && post.status === "review" && post.source_type === "autopilot";
}
export type WeekChannel = typeof WEEK_CHANNELS[number];
const CHANNEL_DAY: Record<WeekChannel, number> = { linkedin: 2, instagram: 3, facebook: 4 };

export function weekSlots(today: string) {
  const base = new Date(`${today}T12:00:00Z`);
  // Keep all three posts in one upcoming Tuesday/Wednesday/Thursday sequence.
  let untilTuesday = (2 - base.getUTCDay() + 7) % 7;
  if (untilTuesday === 0) untilTuesday = 7;
  return WEEK_CHANNELS.map((channel) => {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + untilTuesday + CHANNEL_DAY[channel] - 2);
    return { channel, date: d.toISOString().slice(0, 10) };
  });
}

export const CHANNEL_ROLES: Record<WeekChannel, string> = {
  linkedin: "De ondernemer en strateeg die het levenswerk van Pieter van Breugel voortzet. Schrijft voor beslissers, duurzaamheidsmanagers, hoveniers, architecten en gemeenten. Volgt de LinkedIn-pijler van deze week; werkplaats en handwerk zijn alleen onderwerp in de ambachtpijler.",
  instagram: "Natuur en verwondering. De biologie van solitaire bijen in dit seizoen, wat je ziet of wat er verborgen gebeurt. Geen werkplaats, zagen, boren of cassettes als onderwerp.",
  facebook: "De praktische tuinier. Een toegankelijke, haalbare tuintip voor particulieren die past bij het seizoen. Geen werkplaats, zagen, boren of cassettes als onderwerp.",
};

export const CHANNEL_PHOTO_HINTS: Record<WeekChannel, string[]> = {
  linkedin: ["werkplaats", "ambacht", "beukenhout", "bijenhotel"],
  instagram: ["metselbij", "nestgang", "leemstop", "nest"],
  facebook: ["tuin", "winter", "stengels", "bijenhotel"],
};

export const LINKEDIN_PILLARS = [
  { name: "Biodiversiteit op bedrijfsterreinen", focus: "Hoe een bedrijfstuin, daktuin of terrein echt nestel- en voedselplek biedt voor solitaire bijen, en hoe je voorkomt dat vergroening blijft bij een zakje bloemzaad. Solitaire bijen steken vrijwel niet. Geen werkplaats of zagen en boren.", photos: ["tuin", "bloemen", "bijenhotel", "terrein"] },
  { name: "Tegen de stroom in", focus: "Een rustige, onderbouwde stelling over de markt: waarom veel goedkope bijenhotels niet werken (bamboe, verkeerde diameters, ruwe gangen) en wat dat zegt over schijnduurzaamheid. Niet zuur, geen merken noemen, geen verzonnen percentages.", photos: ["bijenhotel", "nestgang", "metselbij"] },
  { name: "Nuchtere ondernemerslessen", focus: "Een keuze of les van Jozef als ondernemer: waarom Happybeez geen honing verkoopt, waarom modulair en vervangbaar, wat het vraagt om een familietraditie naar een modern merk te vertalen. Persoonlijk en bescheiden, geen verzonnen anekdotes.", photos: ["bijenhotel", "metselbij", "tuin"] },
  { name: "Betekenisvol geven", focus: "Relatie- en jubileumgeschenken die jaren meegaan en elk voorjaar leven brengen, tegenover gadgets en anonieme cadeaus. Geen prijzen, kortingen of levertijden.", photos: ["bijenhotel", "cadeau", "metselbij"] },
  { name: "Ambacht als bewijs", focus: "Het handwerk in Boekel als onderbouwing: houtkeuze, maatvoering, cassettes, zorg voor details die je niet ziet.", photos: ["werkplaats", "ambacht", "beukenhout", "bijenhotel"] },
] as const;

/** Kiest per kalenderweek een andere LinkedIn-pijler, zodat het netwerk niet elke week hetzelfde verhaal leest. */
export function linkedinPillar(date: string) {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  const week = Math.floor((d.getTime() / 86400000 + 3) / 7);
  return LINKEDIN_PILLARS[week % LINKEDIN_PILLARS.length] ?? LINKEDIN_PILLARS[0];
}

/** Haalt datums, jaartallen en kanaalnamen vooraan een titel weg, zoals "2026-12-08 | ". */
export function stripTitlePrefix(title: string): string {
  let t = title.trim();
  for (let i = 0; i < 3; i++) {
    t = t.replace(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}([-/]\d{2,4})?|\d{4}|linkedin|instagram|facebook)\s*[|:·,]?\s*/i, "").trim();
  }
  return t || title.trim();
}

type MonthPlan = { id: string; month: number; year: number; theme: string; goal: string | null; summary: string | null; status: string };
type WeekBlock = { id: string; plan_id: string; week: number | null; name: string; hook: string | null; notes: string | null; platforms: string[] };
type Campaign = { id: string; name: string; description: string | null; start_date: string; end_date: string; status: string; channels: string[]; posts_per_week: number };

export function campaignContext(date: string, channel: string, plans: MonthPlan[], blocks: WeekBlock[], campaigns: Campaign[]) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const week = Math.min(4, Math.ceil(Number(date.slice(8, 10)) / 7));
  const plan = plans.find((p) => p.year === year && p.month === month && ["approved", "active"].includes(p.status));
  const weekBlocks = plan ? blocks.filter((b) => b.plan_id === plan.id && b.week === week) : [];
  // Nooit terugvallen op een weekblok van een ander kanaal: dan kopiëren alle kanalen hetzelfde onderwerp.
  const block = weekBlocks.find((b) => b.platforms.includes(channel)) ?? weekBlocks.find((b) => !b.platforms.length);
  // Een losse actiecampagne krijgt één vast kanaal per week. De overige posts blijven
  // bij het maandthema, zodat bereik en commercie elkaar niet verdringen.
  const active = campaigns.filter((c) => {
    if (c.status !== "active" || c.start_date > date || c.end_date < date || !c.channels.includes(channel)) return false;
    const campaignChannel = c.channels.includes("linkedin") ? "linkedin" : c.channels[0];
    return campaignChannel === channel;
  });
  const lines = [
    `Publicatiedatum: ${date}; kanaal: ${channel}.`,
    `Rol van dit kanaal: ${CHANNEL_ROLES[channel as WeekChannel] ?? ""}`,
    channel === "linkedin" && !active.length && `LinkedIn-pijler deze week: ${linkedinPillar(date).name}. ${linkedinPillar(date).focus} Laat het weekblok of maandthema hier alleen in meeklinken als het past.`,
    plan && `Goedgekeurd maandthema: ${plan.theme}. Doel: ${plan.goal ?? ""}. Toelichting: ${plan.summary ?? ""}.`,
    block && `Weekblok ${week}: ${block.name}. Hook: ${block.hook ?? ""}. Inhoud: ${block.notes ?? ""}.`,
    ...active.map((c) => `COMMERCIËLE ACTIECAMPAGNE VOOR DIT BERICHT: ${c.name}. Inhoud: ${c.description ?? ""}. Looptijd: ${c.start_date} t/m ${c.end_date}.`),
    active.length
      ? "Schrijf één gericht campagnebericht. Gebruik het maandthema alleen als het de actie natuurlijk ondersteunt en voeg geen verplicht tweede onderwerp toe."
      : plan
        ? block
          ? "Dit is een redactioneel bereikbericht. Volg het maandthema en vooral het concrete weekblok, binnen de rol van dit kanaal. Neem geen losse verkoopcampagne of cadeauhoek toe."
          : "Dit is een redactioneel bereikbericht. Er is geen weekblok voor dit kanaal: kies binnen het maandthema en het seizoenskader een eigen onderwerp dat past bij de rol van dit kanaal. Neem niets over van andere kanalen."
        : "Er is geen goedgekeurd maandthema of actieve campagne voor dit kanaal. Gebruik uitsluitend het meegegeven seizoenskader en verzin geen campagne.",
  ].filter(Boolean);
  return { plan, block, campaigns: active, prompt: lines.join("\n"), label: [...active.map((c) => c.name), plan?.theme].filter(Boolean).join(" · ") };
}