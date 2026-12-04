import test from "node:test";
import assert from "node:assert/strict";
import { normalizeReferenceLabel, referenceMatches, csvReferenceCell } from "../lib/master-data-normalization.ts";
test("folds case and Unicode spacing without guessing aliases", () => {
  assert.equal(normalizeReferenceLabel(" Ｐortal   Data "), "portal data");
  assert.notEqual(normalizeReferenceLabel("UAF"), normalizeReferenceLabel("UVAS"));
  assert.notEqual(normalizeReferenceLabel("A+B"), normalizeReferenceLabel("A B"));
});
test("only explicit approved aliases surface existing options", () => {
  const option = { label: "University of Agriculture, Faisalabad", code: "uaf", metadata: { approved_aliases: ["Agri University, Faisalabad"] } };
  assert.equal(referenceMatches(option,"UAF"),true);
  assert.equal(referenceMatches(option,"agri university"),true);
  assert.equal(referenceMatches(option,"UF"),false);
});
test("CSV cells escape quotes and neutralize spreadsheet formulas", () => {
  assert.equal(csvReferenceCell('text, "quoted"'), '"text, ""quoted"""');
  assert.equal(csvReferenceCell(" =1+1"), '"\' =1+1"');
});
