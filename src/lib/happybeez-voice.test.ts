import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HAPPYBEEZ_SOCIAL_SOURCE,
  HAPPYBEEZ_TONE,
  HAPPYBEEZ_VOICE_GUIDE,
  happybeezVoicePrompt,
} from "./happybeez-voice";

describe("Happybeez-schrijfstem", () => {
  it("koppelt de vaste merkstem aan het opgegeven Instagramaccount", () => {
    assert.equal(HAPPYBEEZ_SOCIAL_SOURCE, "@happybeez_nl");
    assert.match(HAPPYBEEZ_VOICE_GUIDE, /@happybeez_nl/);
    assert.match(happybeezVoicePrompt(), /alsof Jozef het zelf vertelt/);
  });

  it("maakt educatie en een inhoudelijke slotvraag leidend boven verkoop", () => {
    assert.match(HAPPYBEEZ_VOICE_GUIDE, /Geef eerst bruikbare kennis of praktisch advies/);
    assert.match(HAPPYBEEZ_VOICE_GUIDE, /concrete inhoudelijke vraag/);
    assert.match(HAPPYBEEZ_VOICE_GUIDE, /koopdruk/);
  });

  it("geeft twee volledige stijlvoorbeelden zonder AI-streepjes mee", () => {
    const prompt = happybeezVoicePrompt();
    assert.equal(prompt.match(/STIJLVOORBEELD/g)?.length, 2);
    assert.match(prompt, /Kopieer geen zinnen/);
    const examples = prompt.slice(prompt.indexOf("STIJLVOORBEELD"));
    assert.doesNotMatch(examples, /[—–]|\s-\s/);
  });

  it("kan de compacte gids zonder voorbeelden gebruiken voor ideegeneratie", () => {
    const compact = happybeezVoicePrompt({ includeExamples: false });
    assert.equal(compact, HAPPYBEEZ_VOICE_GUIDE);
    assert.doesNotMatch(compact, /STIJLVOORBEELD/);
  });

  it("houdt de opgeslagen merkstem binnen de limiet van het merkprofiel", () => {
    assert.ok(HAPPYBEEZ_TONE.length <= 500);
    assert.match(HAPPYBEEZ_TONE, /Jozef/);
    assert.doesNotMatch(HAPPYBEEZ_TONE, /[—–]|\s-\s/);
  });
});
