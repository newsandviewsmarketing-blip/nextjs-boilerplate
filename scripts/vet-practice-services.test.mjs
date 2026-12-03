import test from "node:test";
import assert from "node:assert/strict";
import { parseVetServiceForm, VET_SERVICE_SPECIALTIES, vetServiceSpecialtyLabel } from "../lib/vet-practice-services.ts";

function form(overrides = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    service_name: "Practice service", sector: "pets", specialty: "surgery",
    delivery_mode: "clinic", price_mode: "quote", ...overrides,
  })) if (value !== null) data.set(key, value);
  return data;
}

test("all canonical specialties validate under their parent sectors", () => {
  for (const [sector, specialties] of Object.entries(VET_SERVICE_SPECIALTIES)) {
    for (const [specialty, label] of Object.entries(specialties)) {
      const other = specialty === "other" ? "Custom specialty" : null;
      const service = parseVetServiceForm(form({ sector, specialty, specialty_other: other }));
      assert.ok(service, `${sector}/${specialty}`);
      assert.equal(vetServiceSpecialtyLabel(service), other ?? label);
    }
  }
});

test("cross-sector, unknown, and mismatched Other details are rejected", () => {
  for (const overrides of [
    { sector: "poultry", specialty: "surgery" },
    { sector: "unknown" },
    { specialty: "other" },
    { specialty: "other", specialty_other: "x".repeat(61) },
    { specialty_other: "not an Other choice" },
  ]) assert.equal(parseVetServiceForm(form(overrides)), null);
});

test("exact fees require a valid amount; a quote is not a zero fee", () => {
  for (const fee of [null, "-1", "1.235", "100000000", "1e2"]) {
    assert.equal(parseVetServiceForm(form({ price_mode: "exact", fee_pkr: fee })), null);
  }
  assert.equal(parseVetServiceForm(form({ price_mode: "exact", fee_pkr: "0.00" })).fee_pkr, 0);
  assert.equal(parseVetServiceForm(form({ price_mode: "exact", fee_pkr: "1200.50" })).fee_pkr, 1200.5);
  assert.equal(parseVetServiceForm(form({ price_mode: "quote" })).fee_pkr, null);
});
