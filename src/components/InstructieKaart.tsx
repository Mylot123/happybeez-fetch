import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpenCheck, ChevronDown, Megaphone, Newspaper, Inbox, Send } from "lucide-react";

type Stap = {
  icon: typeof Inbox;
  nummer: string;
  titel: string;
  punten: string[];
  link?: { to: string; label: string };
};

const stappen: Stap[] = [
  {
    icon: Megaphone,
    nummer: "1",
    titel: "Maak een campagne",
    punten: [
      "Ga naar Campagnes. Je ziet altijd de komende 6 maanden.",
      "Klik op een maand, vul bij Extra context kort in waar het over moet gaan en klik Genereer maandplan. Keur het plan goed.",
      "Loopt er een actie met eigen looptijd (zoals Kerst)? Maak een losse campagne, kies de kanalen en zet hem op Actief.",
      "De weekvoorstellen volgen daarna vanzelf jouw campagne.",
    ],
    link: { to: "/campagnes", label: "Naar Campagnes" },
  },
  {
    icon: Inbox,
    nummer: "2",
    titel: "Beoordeel je weekvoorstel",
    punten: [
      "Klik hieronder op Maak weekvoorstel (3 berichten): dinsdag LinkedIn, woensdag Instagram, donderdag Facebook.",
      "Klik op een bericht om de tekst, titel of datum aan te passen.",
      "Andere foto nodig? Zoek op bijvoorbeeld metselbij, nest of werkplaats.",
      "Tevreden? Klik Goedkeuren & inplannen.",
    ],
  },
  {
    icon: Newspaper,
    nummer: "3",
    titel: "Haak in op het nieuws",
    punten: [
      "Ga naar Nieuws en haal het laatste bijennieuws op.",
      "Zie je iets interessants? Klik Maak post. Content Studio opent met het onderwerp al ingevuld.",
      "Kies het kanaal, genereer het bericht in jouw stijl en sla het op in de kalender.",
    ],
    link: { to: "/nieuws", label: "Naar Nieuws" },
  },
  {
    icon: Send,
    nummer: "4",
    titel: "Plaats het bericht",
    punten: [
      "Open de Kalender op de dag zelf en klik op het bericht.",
      "Download de foto (het Happybeez-logo komt er automatisch op) en kopieer de tekst.",
      "Plaats hem op het kanaal en klik daarna Ik heb hem geplaatst.",
    ],
    link: { to: "/kalender", label: "Naar Kalender" },
  },
];

const KEY = "happybeez-instructiekaart-open";

export function InstructieKaart() {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "0") setOpen(false);
  }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    window.localStorage.setItem(KEY, next ? "1" : "0");
  }

  return (
    <section className="mb-6 bg-white border border-line rounded-[18px] overflow-hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-6 py-4 text-left"
      >
        <span className="flex items-center gap-3 min-w-0">
          <span className="shrink-0 w-9 h-9 rounded-[10px] bg-signal-soft text-signal-deep flex items-center justify-center">
            <BookOpenCheck className="w-[18px] h-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block font-heading text-[16px] font-bold text-ink">Zo werk je met de Studio</span>
            <span className="block text-[12.5px] text-[#75766F] truncate">
              Campagne kiezen, voorstellen beoordelen, inhaken op nieuws en plaatsen
            </span>
          </span>
        </span>
        <ChevronDown className={`w-4 h-4 text-[#75766F] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 px-6 pb-6">
          {stappen.map(({ icon: Icon, nummer, titel, punten, link }) => (
            <div key={titel} className="rounded-[14px] border border-line bg-[#FAFAF7] p-4 flex flex-col">
              <div className="flex items-center gap-2.5 mb-2.5">
                <span className="shrink-0 w-7 h-7 rounded-full bg-signal text-white text-[13px] font-bold flex items-center justify-center">
                  {nummer}
                </span>
                <Icon className="shrink-0 w-4 h-4 text-signal-deep" />
                <h3 className="font-heading text-[15px] font-bold text-ink">{titel}</h3>
              </div>
              <ul className="space-y-1.5 text-[13px] text-[#4F5049] leading-[1.5] list-disc pl-5 flex-1">
                {punten.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              {link && (
                <Link
                  to={link.to}
                  className="mt-3 self-start text-[12.5px] font-bold text-[#E8801A] hover:underline"
                >
                  {link.label} →
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
