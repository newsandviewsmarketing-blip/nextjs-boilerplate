import test from "node:test";
import assert from "node:assert/strict";
import { parseVetServiceForm, VET_SERVICE_SPECIALTIES, VET_SERVICE_SPECIES, vetServiceCategoryLabels, vetServiceSpeciesLabels } from "../lib/vet-practice-services.ts";

function form(overrides = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    service_name: "Ultrasound", sector: "pets", categories: ["diagnostics"], species: ["dogs"],
    delivery_mode: "clinic", price_mode: "quote", ...overrides,
  })) {
    if (Array.isArray(value)) for (const option of value) data.append(key, option);
    else if (value !== null) data.set(key, value);
  }
  return data;
}

test("every canonical category validates under its parent sector", () => {
  for (const [sector, categories] of Object.entries(VET_SERVICE_SPECIALTIES)) {
    const species = Object.keys(VET_SERVICE_SPECIES[sector]);
    for (const [category, label] of Object.entries(categories)) {
      const other = category === "other" ? "Custom category" : null;
      const service = parseVetServiceForm(form({ sector, categories: [category], species, specialty_other: other }));
      assert.ok(service, `${sector}/${category}`);
      assert.deepEqual(vetServiceCategoryLabels(service), [other ?? label]);
      assert.equal(vetServiceSpeciesLabels(service).length, species.length);
    }
  }
});

test("pets and livestock can have separate services with multiple selections", () => {
  const pets = parseVetServiceForm(form({ categories: ["diagnostics", "medicine"], species: ["dogs", "cats"] }));
  assert.deepEqual(vetServiceSpeciesLabels(pets), ["Dogs", "Cats"]);
  assert.equal(vetServiceCategoryLabels(pets).length, 2);
  const goats = parseVetServiceForm(form({ sector: "livestock", categories: ["diagnostics", "reproduction"], species: ["goats"] }));
  assert.deepEqual(vetServiceSpeciesLabels(goats), ["Goats"]);
  assert.equal(vetServiceCategoryLabels(goats).length, 2);
});

test("empty, duplicate, cross-sector and mismatched Other selections are rejected", () => {
  for (const overrides of [
    { categories: [] }, { species: [] },
    { sector: "poultry", categories: ["surgery"], species: ["chickens"] },
    { species: ["goats"] }, { species: ["dogs", "dogs"] },
    { categories: ["diagnostics", "diagnostics"] },
    { sector: "unknown" }, { categories: ["other"] },
    { categories: ["other"], specialty_other: "x".repeat(61) },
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

test("home and farm offerings retain independently listed rates", () => {
  const home = parseVetServiceForm(form({ delivery_mode: "home", price_mode: "exact", fee_pkr: "1500" }));
  const farm = parseVetServiceForm(form({ sector: "livestock", categories: ["diagnostics"], species: ["goats"], delivery_mode: "farm", price_mode: "exact", fee_pkr: "2500" }));
  assert.equal(home.delivery_mode, "home");
  assert.equal(home.fee_pkr, 1500);
  assert.equal(farm.delivery_mode, "farm");
  assert.equal(farm.fee_pkr, 2500);
});
