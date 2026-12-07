import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HAPPYBEEZ_EDITORIAL_RULES, seasonalGuidance } from "./editorial-guidance";

describe("redactionele Happybeez-regels", () => {
  it("maakt het opgegeven onderwerp leidend en nestgangen niet verplicht", () => {
    assert.match(HAPPYBEEZ_EDITORIAL_RULES, /Verander het onderwerp niet/);
    assert.match(HAPPYBEEZ_EDITORIAL_RULES, /geen vaste invulling/);
    assert.match(HAPPYBEEZ_EDITORIAL_RULES, /intern werktitel/);
  });

  it("verbiedt winteronderhoud aan overwinterende nestgangen", () => {
    for (const date of ["2026-12-09", "2027-01-06", "2027-02-03"]) {
      assert.match(seasonalGuidance(date), /met rust/);
      assert.match(seasonalGuidance(date), /Niet schoonmaken|Geen schoonmaak/);
    }
  });

  it("richt zomercontent op voedsel en niet op cadeaus of schoonmaak", () => {
    const guidance = seasonalGuidance("2027-07-07");
    assert.match(guidance, /bloemen en voedsel/);
    assert.match(guidance, /geen zomercadeau/);
  });

  it("weigert een ongeldige datum in plaats van willekeurig seizoensadvies", () => {
    assert.throws(() => seasonalGuidance("ongeldig"), /Ongeldige publicatiedatum/);
  });
});
