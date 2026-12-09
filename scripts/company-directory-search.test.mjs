import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const cjsModule = { exports: {} };
const source = readFileSync(new URL("../lib/company-directory-search.ts", import.meta.url), "utf8");
runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}}).outputText, { module: cjsModule, exports: cjsModule.exports });
const { matchesCompanyDirectoryName, extraCompanyDirectoryNames } = cjsModule.exports;

test("searches approved record names, official legal names and trade names independently", () => {
  const record = { company_name: "Test Group", legal_name: "Test Feeds (Private) Limited", trade_name: "Feed & Farm" };
  assert.equal(matchesCompanyDirectoryName(record, "TEST GROUP"), true);
  assert.equal(matchesCompanyDirectoryName(record, "test feeds private"), true);
  assert.equal(matchesCompanyDirectoryName(record, "feed and farm"), true);
  assert.equal(matchesCompanyDirectoryName(record, "group private"), false);
  assert.equal(matchesCompanyDirectoryName(record, "---"), false);
});

test("Jadeed transliteration finds candidate records but does not combine distinct legal identities", () => {
  const records = [
    { id: "test-a", company_name: "Jadeed Example Feeds", legal_name: "Example Feeds (Private) Limited" },
    { id: "test-b", company_name: "Jadid Example Farms", legal_name: "Example Farms (Private) Limited" },
    { id: "test-c", company_name: "Other Example Company" },
  ];
  for (const query of ["jadeed", "jadid", "جدید", "جديد"]) {
    assert.deepEqual(records.filter(r => matchesCompanyDirectoryName(r, query)).map(r => r.id), ["test-a", "test-b"]);
  }
  assert.deepEqual(records.filter(r => matchesCompanyDirectoryName(r, "jadeed farms")).map(r => r.id), ["test-b"]);
});

test("labels preserve the official spelling but suppress duplicate formatting variants", () => {
  const names = extraCompanyDirectoryNames({ company_name: "Test Group", legal_name: "TEST GROUP.", trade_name: "Test Brand" });
  assert.equal(names.legalName, undefined);
  assert.equal(names.tradeName, "Test Brand");
});
