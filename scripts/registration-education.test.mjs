import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function load(path) {
  const cjsModule = { exports: {} };
  runInNewContext(ts.transpileModule(read(path), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  }}).outputText, { module: cjsModule, exports: cjsModule.exports, require(name) {
    if (name === "node:crypto") return { createHash };
    if (name === "@/lib/registration-institutions") return load("lib/registration-institutions.ts");
    if (name === "../public/data/pvmc-dvm-institutions.json") return JSON.parse(read("public/data/pvmc-dvm-institutions.json"));
    throw new Error("Unexpected import: " + name);
  }});
  return cjsModule.exports;
}
const { syncOwnedRegistrationEducation } = load("lib/registration-education.ts");

function mockDb(uid, initial = [], fail = {}) {
  const rows = new Map(initial.map(row => [row.id, row]));
  const events = [];
  const db = { auth: { getUser: async () => ({data:{user:uid ? {id:uid} : null}, error:null}) }, from(name) {
    assert.equal(name, "professional_education");
    return {
      select(columns) {
        assert.equal(columns, "degree,institution");
        return { eq: async (column, filter) => {
          assert.equal(column, "professional_user_id");
          events.push(["select", filter]);
          return { data: [...rows.values()].filter(row => row.professional_user_id === filter), error: fail.read };
        }};
      },
      upsert: async (batch, options) => {
        assert.equal(options.onConflict, "id");
        assert.equal(options.ignoreDuplicates, true);
        events.push(["upsert", batch]);
        if (fail.write) return { error: fail.write };
        for (const row of batch) if (!rows.has(row.id)) rows.set(row.id, row);
        return { error: null };
      },
    };
  }};
  return { db, rows, events };
}
const dvm = { degree:"DVM", institution:"U.A.F.", institutionSource:"pvmc:uaf" };

test("registration reuses an existing canonical/legacy alias with no update or visibility change", async () => {
  const original = { id:"existing", professional_user_id:"owner", degree:"Doctor of Veterinary Medicine",
    institution:"University of Agriculture, Faisalabad", visibility:"registered_users", is_current:false, end_date:"2020-12-31" };
  const {db, rows, events} = mockDb("owner", [original]);
  assert.equal(await syncOwnedRegistrationEducation(db,"owner",[dvm]), null);
  assert.deepEqual(events,[["select","owner"]]);
  assert.equal(rows.get(original.id),original);
});

test("sync is owner scoped, private, canonical, and retry-safe even after a concurrent empty read", async () => {
  const foreign = { id:"other-row", professional_user_id:"other", degree:"DVM", institution:"UAF" };
  const {db, rows, events} = mockDb("owner",[foreign]);
  assert.deepEqual(await Promise.all([
    syncOwnedRegistrationEducation(db,"owner",[dvm,{...dvm,institution:"UAF"}]),
    syncOwnedRegistrationEducation(db,"owner",[{...dvm,institution:"University of Agriculture, Faisalabad"}]),
  ]), [null,null]);
  const written = [...rows.values()].filter(row => row.professional_user_id === "owner");
  assert.equal(written.length,1);
  assert.match(written[0].id,/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.equal(written[0].institution,"University of Agriculture, Faisalabad");
  assert.equal(written[0].visibility,"owner_only");
  assert.equal(written[0].is_current,false);
  assert.equal("verification_status" in written[0],false);
  assert.equal(rows.get(foreign.id),foreign);
  const writes=events.filter(([kind])=>kind==="upsert").length;
  assert.equal(await syncOwnedRegistrationEducation(db,"owner",[dvm]),null);
  assert.equal(events.filter(([kind])=>kind==="upsert").length,writes);
});

test("input authority, foreign owner and failures cannot create misleading education", async () => {
  const {db,rows,events}=mockDb("someone-else");
  assert.match(await syncOwnedRegistrationEducation(db,"owner",[dvm]),/own account/i);
  assert.equal(events.length,0);
  assert.equal(rows.size,0);
  const owner=mockDb("owner");
  assert.match(await syncOwnedRegistrationEducation(owner.db,"owner",[{degree:"DVM",institution:"<script>"}]),/check/i);
  assert.equal(owner.events.length,0);
  const unknown={degree:"MPhil",institution:"Regional Institute",institutionSource:"pvmc:uaf"};
  assert.equal(await syncOwnedRegistrationEducation(owner.db,"owner",[unknown]),null);
  assert.equal([...owner.rows.values()][0].institution,"Regional Institute");
  const behind=mockDb("owner",[],{read:{message:"missing"}});
  assert.match(await syncOwnedRegistrationEducation(behind.db,"owner",[dvm]),/unable to check/i);
  assert.equal(behind.rows.size,0);
});
