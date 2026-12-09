import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync("app/dashboard/company/page.tsx","utf8");
const profile=readFileSync("app/components/CompanyProfileFields.tsx","utf8");
const actions=readFileSync("app/dashboard/company/actions.ts","utf8");
test("company workspace sections preserve explicit access gates",()=>{
 for(const [tab,permission] of [["profile","canManageCompany"],["products","canManageProducts"],["jobs","canManageJobs"],["inquiries","canManageProducts"],["applications","canManageApplicants"],["team","canManageMembers"]]) assert.ok(page.includes('activeTab==="'+tab+'" && '+permission),tab);
 assert.ok(page.includes("tabs.some(t=>t.id===params.tab)"));
 assert.equal((page.match(/addView && approved \? <form/g)||[]).length,2);
 assert.ok(page.includes("company:workspace.company_id,tab"));
});
test("profile sections remain mounted and one save submits all fields",()=>{
 for(const tab of ["identity","business","online","story","management"])assert.ok(profile.includes('data-profile-section="'+tab+'"'));
 assert.ok(profile.includes("onInvalidCapture"));
 assert.ok(page.includes("action={updateCompanyProfileAction}"));
});
test("workspace actions retain company and section after submit",()=>{
 for(const tab of ["products","jobs","inquiries"])assert.ok(actions.includes("workspaceMessage(workspace.company_id,\""+tab+"\""));
 assert.ok(actions.includes("&tab=profile"));
});
