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

type MonthPlan = { id: string; month: number; year: number; theme: string; goal: string | null; summary: string | null; status: string };
type WeekBlock = { id: string; plan_id: string; week: number | null; name: string; hook: string | null; notes: string | null; platforms: string[] };
type Campaign = { id: string; name: string; description: string | null; start_date: string; end_date: string; status: string; channels: string[]; posts_per_week: number };

export function campaignContext(date: string, channel: string, plans: MonthPlan[], blocks: WeekBlock[], campaigns: Campaign[]) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const week = Math.min(4, Math.ceil(Number(date.slice(8, 10)) / 7));
  const plan = plans.find((p) => p.year === year && p.month === month && ["approved", "active"].includes(p.status));
  const weekBlocks = plan ? blocks.filter((b) => b.plan_id === plan.id && b.week === week) : [];
  const block = weekBlocks.find((b) => !b.platforms.length || b.platforms.includes(channel)) ?? weekBlocks[0];
  // Een losse actiecampagne krijgt één vast kanaal per week. De overige posts blijven
  // bij het maandthema, zodat bereik en commercie elkaar niet verdringen.
  const active = campaigns.filter((c) => {
    if (c.status !== "active" || c.start_date > date || c.end_date < date || !c.channels.includes(channel)) return false;
    const campaignChannel = c.channels.includes("linkedin") ? "linkedin" : c.channels[0];
    return campaignChannel === channel;
  });
  const lines = [
    `Publicatiedatum: ${date}; kanaal: ${channel}.`,
    plan && `Goedgekeurd maandthema: ${plan.theme}. Doel: ${plan.goal ?? ""}. Toelichting: ${plan.summary ?? ""}.`,
    block && `Weekblok ${week}: ${block.name}. Hook: ${block.hook ?? ""}. Inhoud: ${block.notes ?? ""}.`,
    ...active.map((c) => `COMMERCIËLE ACTIECAMPAGNE VOOR DIT BERICHT: ${c.name}. Inhoud: ${c.description ?? ""}. Looptijd: ${c.start_date} t/m ${c.end_date}.`),
    active.length
      ? "Schrijf één gericht campagnebericht. Gebruik het maandthema alleen als het de actie natuurlijk ondersteunt en voeg geen verplicht tweede onderwerp toe."
      : plan
        ? "Dit is een redactioneel bereikbericht. Volg het maandthema en vooral het concrete weekblok. Neem geen losse verkoopcampagne of cadeauhoek toe."
        : "Er is geen goedgekeurd maandthema of actieve campagne voor dit kanaal. Gebruik uitsluitend het meegegeven seizoenskader en verzin geen campagne.",
  ].filter(Boolean);
  return { plan, block, campaigns: active, prompt: lines.join("\n"), label: [...active.map((c) => c.name), plan?.theme].filter(Boolean).join(" · ") };
}