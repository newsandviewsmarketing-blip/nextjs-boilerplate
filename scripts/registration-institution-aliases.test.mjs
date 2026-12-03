import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = read("lib/registration-institutions.ts");
const reference = JSON.parse(read("public/data/pvmc-dvm-institutions.json"));
const cjsModule = { exports: {} };
runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
}}).outputText, { module: cjsModule, exports: cjsModule.exports, require(name) {
  assert.equal(name, "../public/data/pvmc-dvm-institutions.json");
  return reference;
}});
const { matchRegistrationInstitution, registrationInstitution } = cjsModule.exports;
const form = (details) => {
  const input = new FormData();
  for (const [key, value] of Object.entries(details)) input.set(key, value);
  return input;
};

test("known names, stable IDs and curated aliases match without casing, space or punctuation differences", () => {
  for (const alias of ["U.A.F.", " uaf Faisalabad ", "University of Agriculture,  Faisalabad", "University of Agriculture Faisalabad (UAF)"])
    assert.equal(matchRegistrationInstitution(alias)?.id, "uaf", alias);
  for (const alias of ["UVAS", "UVAS - LAHORE", "University of Veterinary & Animal Sciences, Lahore", "uvas.lahore"])
    assert.equal(matchRegistrationInstitution(alias)?.id, "uvas-lahore", alias);
  for (const item of reference.institutions) assert.equal(matchRegistrationInstitution(item.id)?.id, item.id);
});

test("ambiguous or unknown names are not merged", () => {
  for (const alias of ["UF", "UAS", "University of Agriculture", "UAF Lahore"])
    assert.equal(matchRegistrationInstitution(alias), undefined, alias);
  assert.equal(registrationInstitution(form({institution: "University of Agriculture"}), "institution", "MPhil").source, "open");
});

test("listed, unlisted, international, and legacy institution input remain supported", () => {
  const select = registrationInstitution(form({institution_choice: "UVAS Lahore"}), "institution", "MPhil");
  assert.equal(select.source, "pvmc:uvas-lahore");
  assert.equal(select.institution, "University of Veterinary and Animal Sciences, Lahore");
  assert.equal(registrationInstitution(form({institution: "UAF"}), "institution", "MPhil").source, "pvmc:uaf");
  assert.equal(registrationInstitution(form({institution_choice: "__other__", institution: "U.A.F."}), "institution", "DVM").source, "pvmc:uaf");
  const open = registrationInstitution(form({institution_choice: "__other__", institution: "Regional Veterinary Institute"}), "institution", "DVM");
  assert.equal(open.source, "other");
  assert.equal(open.institution, "Regional Veterinary Institute");
  const international = registrationInstitution(form({institution_choice: "__international__", institution: "International University"}), "institution", "DVM");
  assert.equal(international.source, "international");
  assert.equal(international.institution, "International University");
  assert.match(registrationInstitution(form({institution_choice: "unknown"}), "institution", "DVM").error, /choose a listed institution/i);
  assert.match(registrationInstitution(form({institution_choice: "__other__", institution: "<script>"}), "institution", "MPhil").error, /enter the full name/i);
  assert.match(registrationInstitution(form({institution: "UAF"}), "institution", "DVM").error, /choose a DVM institution/i);
});
