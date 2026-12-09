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
 const save=actions.slice(actions.indexOf("export async function updateCompanyProfileAction"),actions.indexOf("export async function createProductAction"));
 assert.doesNotMatch(save,/redirect\(/);
 assert.match(save,/return \{ok:false,message:/);
 assert.match(save,/return \{ok:true,message:/);
});

test("responsive dashboard figures are database-linked and accessible",()=>{
 const css=readFileSync("app/dashboard/company/company-workspace-tabs.css","utf8");
 assert.match(page,/count:"exact",head:true/);
 for(const metric of ["totalProducts","approvedProducts","totalInquiries","totalJobs","totalApplications"])assert.ok(page.includes(metric+'.toLocaleString("en-PK")'));
 assert.match(page,/<progress value=\{Math.min\(approvedProducts,totalProducts\)\}/);
 assert.match(css,/repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
});

test("failed company profile save retains live form controls and opens business tab",()=>{
 const form=readFileSync("app/dashboard/company/CompanyProfileSaveForm.tsx","utf8");
 assert.match(form,/event.preventDefault\(\)/);
 assert.match(form,/new FormData\(form\)/);
 assert.match(form,/if\(response.ok\)\{router.refresh\(\);\}/);
 assert.match(form,/data-profile-tab="business"/);
 assert.doesNotMatch(form,/\.reset\(|localStorage|sessionStorage/);
 assert.match(page,/legacyRoles/);
 assert.match(page,/contact_email:canonicalCompany\?\.public_email \?\? company\?\.contact_email/);
});
