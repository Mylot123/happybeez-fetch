export const HAPPYBEEZ_EDITORIAL_RULES = `REDACTIONELE FORMULE VOOR ELKE POST
1. Begin met één concrete observatie of een vriendelijk gecorrigeerde misvatting die direct bij het onderwerp past.
2. Leg daarna één biologisch of praktisch mechanisme uit. Geef de lezer iets om te begrijpen, zien of doen.
3. Maak pas daarna een korte, logische koppeling naar Happybeez. Alleen bij een commerciële campagne mag de koppeling duidelijk verkoopgericht zijn.
4. Sluit af met één inhoudelijke vraag die bij dit onderwerp past.

INHOUDSGRENZEN
- Eén post heeft één hoofdonderwerp. Voeg geen tweede verhaal over werkwijze, materialen of cadeaus toe als dat niet gevraagd is.
- Gebruik het opgegeven onderwerp en de campagnecontext letterlijk als inhoudelijke opdracht. Verander het onderwerp niet naar een algemene bijenhotel-tip.
- Nestgangen, glad boren, cassettes en de werkplaats in Boekel zijn geen vaste invulling. Noem ze uitsluitend als ze rechtstreeks bij het onderwerp horen.
- Gebruik geen standaardchecklist, emoji-rij of vast stramien als een kort verhaal beter past.
- Verzin geen waarneming alsof Jozef die echt deed. Formuleer algemene kennis zonder gefabuleerde eigen ervaring.
- De titel is een intern werktitel voor de kalender. Zet hem niet als extra kop boven de posttekst.
- Gebruik uitsluitend feiten uit de aangeleverde bron en algemeen betrouwbare kennis. Bij onvoldoende broninformatie: benoem wat de lezer kan doen zonder details te verzinnen.
- Een seizoenspost gaat over wat nu in de natuur speelt. Geen onderhoudsadvies dat niet bij het seizoen past.`;

const SEASON_GUIDANCE: Record<number, string> = {
  1: "Winter: veel wilde bijen overwinteren als ei, larve, pop of volwassen insect in nestgangen, holle stengels, blad of de grond. Laat nestgangen en stengels met rust. Niet schoonmaken, openen, verplaatsen of controleren. Kies onderwerpen zoals overwinteren, blad laten liggen en een rustige wintertuin.",
  2: "Late winter: laat nestgangen en stengels nog met rust. Geen schoonmaak- of controlelijst voor het bijenhotel. Kijk vooruit naar vroege bloemen en geschikte plekken zonder te beweren dat alle wilde bijen al actief zijn.",
  3: "Vroege lente: de eerste wilde bijen kunnen bij zacht weer actief worden. Focus op vroege bloemen, voedsel, zon en rustige waarneming. Verplaats of reinig bewoonde nestgangen niet.",
  4: "Lente: focus op vroege bloemen, nestelen, voedsel en het herkennen van solitaire bijen. Geen winteronderhoud of kerstcadeauonderwerp.",
  5: "Voorjaar: focus op nestactiviteit, bloemen door het seizoen en een gifvrije omgeving. Leg verschillen tussen wilde bijen rustig uit zonder soorten te verzinnen.",
  6: "Vroege zomer: focus op bloei, voedsel, water in de omgeving, nestactiviteit en afwisselende beplanting.",
  7: "Zomer: focus voornamelijk op bloemen en voedsel voor wilde bijen, droogte, gifvrij beheer en het belang van opeenvolgende bloei. Een bijenhotel is geen zomercadeau en hoeft nu niet opgehangen of schoongemaakt te worden.",
  8: "Late zomer: focus op late bloemen, voedsel in de nazomer, holle stengels en vooruitkijken naar overwinteringsplekken.",
  9: "Vroege herfst: focus op late bloemen, blad en stengels laten staan en rustige overwinteringsplekken. Geen grote schoonmaak van nestgangen.",
  10: "Herfst: focus op blad, holle stengels, ongestoorde plekken en voorbereiding van een natuurvriendelijke wintertuin.",
  11: "Late herfst: focus op blad laten liggen, stengels niet afknippen en nestgangen ongestoord laten. Geen advies om bewoonde nestgangen schoon te maken.",
  12: "Winter: veel wilde bijen overwinteren in nestgangen, holle stengels, blad of de grond. Laat het bijenhotel en de nestgangen met rust. Niet schoonmaken, openen, verplaatsen of met een wattenstaafje controleren. Kies onderwerpen zoals overwinteren in cocons, blad en stengels laten liggen en rust in de wintertuin. Beweer niet dat alle wilde bijen kou nodig hebben of dat een warme plek altijd tot vroege activiteit leidt. Leg alleen uit dat verplaatsen naar binnen het natuurlijke overwinteringsritme kan verstoren.",
};

export function seasonalGuidance(date: string): string {
  const month = Number(date.slice(5, 7));
  const guidance = SEASON_GUIDANCE[month];
  if (!guidance) throw new Error("Ongeldige publicatiedatum voor seizoensadvies.");
  return `SEIZOENSKADER VOOR ${date}: ${guidance}`;
}
