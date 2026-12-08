import { test } from "node:test";
import assert from "node:assert/strict";
import { amsterdamDate, monthWindow, weekSlots, campaignContext, canReplaceWeekProposal, stripTitlePrefix } from "./campaign-planning";

test("six relevant months cross from December 2026 into January 2027", () => {
  assert.deepEqual(monthWindow("2026-12-07").map((m) => m.key), ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
});
test("browsing months keeps six months and handles leap years", () => {
  assert.equal(monthWindow("2026-12-07", 1)[0]?.key, "2027-01");
  assert.equal(monthWindow("2028-02-01")[0]?.end, "2028-02-29");
});
test("planning uses the date in the Netherlands", () => {
  assert.equal(amsterdamDate(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
});
test("week proposals use Tuesday LinkedIn Wednesday Instagram Thursday Facebook", () => {
  assert.deepEqual(weekSlots("2026-12-07"), [{ channel: "linkedin", date: "2026-12-08" }, { channel: "instagram", date: "2026-12-09" }, { channel: "facebook", date: "2026-12-10" }]);
  assert.deepEqual(weekSlots("2026-12-30").map((s) => s.date), ["2027-01-05", "2027-01-06", "2027-01-07"]);
});
const plans = [
  { id: "dec", year: 2026, month: 12, theme: "Kerstcadeaus", goal: "Duurzaam cadeau", summary: "Ambacht", status: "approved" },
  { id: "jan", year: 2027, month: 1, theme: "Wintertuin", goal: null, summary: null, status: "active" },
];
test("renewing requires an explicit request and never replaces approved scheduled or manual posts", () => {
  assert.equal(canReplaceWeekProposal({ status: "review", source_type: "autopilot" }, true), true);
  assert.equal(canReplaceWeekProposal({ status: "review", source_type: "autopilot" }, false), false);
  for (const status of ["approved", "scheduled", "published", "draft"]) assert.equal(canReplaceWeekProposal({ status, source_type: "autopilot" }, true), false);
  assert.equal(canReplaceWeekProposal({ status: "review", source_type: "manual" }, true), false);
});
const campaigns = [{ id: "christmas", name: "Duurzaam Kerstcadeau & Eindejaarsgeschenk", description: "Handgemaakt relatiegeschenk uit Boekel", status: "active", start_date: "2026-12-01", end_date: "2026-12-25", channels: ["linkedin", "instagram", "facebook"], posts_per_week: 1 }];
test("the publication month selects its own approved theme across years", () => {
  assert.equal(campaignContext("2027-01-06", "instagram", plans, [], campaigns).plan?.id, "jan");
  assert.equal(campaignContext("2026-12-09", "instagram", [{ ...plans[0], id: "draft", year: 2026, month: 12, theme: "Concept", goal: null, summary: null, status: "concept" }], [], []).plan, undefined);
});
test("the commercial campaign owns LinkedIn while Instagram keeps the editorial week theme", () => {
  const linkedin = campaignContext("2026-12-08", "linkedin", plans, [], campaigns);
  assert.equal(linkedin.campaigns[0]?.id, "christmas");
  assert.equal(linkedin.plan?.id, "dec");
  assert.match(linkedin.prompt, /Handgemaakt relatiegeschenk uit Boekel/);
  const instagram = campaignContext("2026-12-09", "instagram", plans, [], campaigns);
  assert.equal(instagram.campaigns.length, 0);
  assert.match(instagram.prompt, /Neem niets over van andere kanalen/);
});
test("expired future inactive and other-channel campaigns are excluded", () => {
  assert.equal(campaignContext("2026-12-26", "instagram", plans, [], campaigns).campaigns.length, 0);
  assert.equal(campaignContext("2026-11-30", "instagram", plans, [], campaigns).campaigns.length, 0);
  assert.equal(campaignContext("2026-12-09", "facebook", plans, [], campaigns).campaigns.length, 0);
  assert.equal(campaignContext("2026-12-09", "instagram", plans, [], [{ ...campaigns[0], channels: ["instagram"] }]).campaigns.length, 1);
  assert.equal(campaignContext("2026-12-09", "instagram", plans, [], [{ ...campaigns[0], id: "draft", name: "Concept", description: null, start_date: "2026-12-01", end_date: "2026-12-25", channels: ["instagram"], posts_per_week: 2, status: "concept" }]).campaigns.length, 0);
});
test("the correct week block is selected including the fourth block at month end", () => {
  const blocks = [{ id: "w2", plan_id: "dec", week: 2, name: "Cadeautips", hook: "Geef biodiversiteit", notes: null, platforms: ["instagram"] }, { id: "w4", plan_id: "dec", week: 4, name: "Jaarafsluiting", hook: null, notes: null, platforms: [] }];
  assert.equal(campaignContext("2026-12-09", "instagram", plans, blocks, []).block?.id, "w2");
  assert.equal(campaignContext("2026-12-10", "facebook", plans, blocks, []).block, undefined);
  assert.equal(campaignContext("2026-12-31", "facebook", plans, blocks, []).block?.id, "w4");
});
test("haalt datum en kanaal uit de titel", () => {
  assert.equal(stripTitlePrefix("2026-12-08 | Laat de tuin met rust"), "Laat de tuin met rust");
  assert.equal(stripTitlePrefix("Instagram: Leven achter de leemstop"), "Leven achter de leemstop");
});

test("neemt geen weekblok van een ander kanaal over", () => {
  const plans = [{ id: "p", month: 12, year: 2026, theme: "Winterrust", goal: null, summary: null, status: "approved" }];
  const blocks = [{ id: "b", plan_id: "p", week: 2, name: "Houtbewerking", hook: null, notes: null, platforms: ["linkedin"] }];
  assert.equal(campaignContext("2026-12-09", "instagram", plans, blocks, []).block, undefined);
  assert.equal(campaignContext("2026-12-08", "linkedin", plans, blocks, []).block?.id, "b");
});

test("LinkedIn wisselt per week van pijler en herhaalt niet direct", async () => {
  const { linkedinPillar } = await import("./campaign-planning");
  const names = ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"].map((d) => linkedinPillar(d).name);
  assert.equal(new Set(names).size, 5);
  assert.equal(linkedinPillar("2026-12-08").name, linkedinPillar("2026-12-10").name);
});
