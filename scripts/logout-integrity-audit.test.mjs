import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
test('all signed-in navigation surfaces offer the existing logout action',()=>{
 for(const path of ['app/components/SiteHeader.tsx','app/components/MobileNav.tsx','app/components/CareerWorkspaceFrame.tsx','app/admin/layout.tsx','app/dashboard/customer/page.tsx']){
  const source=read(path);assert.match(source,/action=\{signOutAction\}/,path);assert.match(source,/Sign out/,path);
 }
 assert.match(read('app/components/SiteHeader.tsx'),/header-signout-form/);
 assert.match(read('app/components/CareerWorkspaceFrame.tsx'),/vcx-visible-signout/);
 assert.match(read('app/admin/layout.tsx'),/vc-admin-visible-signout/);
});
test('logout failure does not report success or silently redirect to an active dashboard',()=>{
 const a=read('app/auth/actions.ts'),login=read('app/login/page.tsx');
 const logout=a.split('export async function signOutAction()')[1].split('export async function switchAccountAction()')[0];
 assert.match(logout,/const \{error\}=await supabase.auth.signOut\(\)/);
 assert.match(logout,/logout=failed/);
 assert.match(logout,/revalidatePath\("\/", "layout"\)/);
 assert.ok(login.indexOf('params.logout==="failed"')<login.indexOf('if (identity) {'));
 assert.match(login,/Retry sign out/);
});
test('user CSV export checks active effective permissions rather than role-only grants',()=>{
 const admin=read('lib/admin.ts'),route=read('app/admin/users/export/route.ts');
 assert.match(admin,/identity.profile\?\.account_status!=="active"\) return new Set/);
 assert.match(route,/await getEffectiveAdminPermission\(identity, "users.manage"\)/);
 assert.doesNotMatch(route,/hasAdminPermission\(/);
 assert.match(route,/\.order\("user_id"\)\.range\(offset,offset\+pageSize-1\)/);
});
