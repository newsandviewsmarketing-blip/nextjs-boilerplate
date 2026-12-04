import Link from "next/link";
import ResponsiveAdminMenu from "./ResponsiveAdminMenu";
import "@/app/components/CareerWorkspaceFrame.css";
import { getCurrentIdentity, type AccountRole } from "@/lib/auth";
import { getEffectiveAdminPermissions, staffRoleLabel, type AdminPermission } from "@/lib/admin";

type Entry = {name:string;href:string;permission:AdminPermission};
export default async function AdminNav({roles,activeGroup}:{roles:AccountRole[];activeGroup?:string}) {
  const identity=await getCurrentIdentity();
  const grants=identity ? await getEffectiveAdminPermissions(identity) : new Set<AdminPermission>();
  const allowed=(p:AdminPermission)=>grants.has(p);
  const assist=(["profiles.create","companies.create","clinics.manage","laboratories.manage","products.create","jobs.create"] as const).some(allowed);
  const groups:{title:string;items:Entry[]}[]=[
    {title:"Dashboard",items:[
      {name:"Overview & latest updates",href:"/admin",permission:"admin.view"},
    ]},
    {title:"Registrations & people",items:[
      {name:"Veterinarians",href:"/admin/users?role=veterinarian",permission:"users.manage"},
      {name:"Professionals",href:"/admin/users?role=professional",permission:"users.manage"},
      {name:"Job seekers",href:"/admin/users?role=candidate",permission:"users.manage"},
      {name:"Customers",href:"/admin/users?role=user",permission:"users.manage"},
      {name:"All registered accounts",href:"/admin/users",permission:"users.manage"},
      {name:"Assisted records",href:"/admin/directory?kind=managed_person",permission:"directories.manage"},
    ]},
    {title:"Clinics & diagnostics",items:[
      {name:"Clinics & hospitals",href:"/admin/directory?kind=clinic",permission:"directories.manage"},
      {name:"Diagnostic laboratories",href:"/admin/directory?kind=laboratory",permission:"directories.manage"},
      {name:"Clinic affiliations",href:"/admin/clinic-affiliations",permission:"users.manage"},
    ]},
    {title:"Marketplace & companies",items:[
      {name:"Companies & firms",href:"/admin/directory?kind=company",permission:"directories.manage"},
      {name:"Products & medicines",href:"/admin/products",permission:"products.manage"},
    ]},
    {title:"Jobs & HR",items:[
      {name:"Jobs workspace",href:"/admin/jobs",permission:"jobs.manage"},
    ]},
    {title:"Approvals",items:[
      {name:"Profile & organization reviews",href:"/admin/reviews",permission:"profiles.review"},
      {name:"Veterinarian PVMC checks",href:"/admin/reviews#credential-checks",permission:"regulatory.review"},
      {name:"PVMC evidence rechecks",href:"/admin/credential-recheck",permission:"regulatory.review"},
      {name:"Online veterinary service scope",href:"/admin/service-scope",permission:"regulatory.review"},
      {name:"Product approval queue",href:"/admin/reviews#pending-products",permission:"products.manage"},
      {name:"Job approval queue",href:"/admin/reviews#jobs-review",permission:"jobs.manage"},
      {name:"Master-data suggestions",href:"/admin/data#suggestions-to-review",permission:"master_data.manage"},
    ]},
    {title:"Governance & data",items:[
      {name:"Legal & information pages",href:"/admin/website",permission:"site_content.edit"},
      
      {name:"Master directory",href:"/admin/directory",permission:"directories.manage"},
      {name:"Standardized data",href:"/admin/data",permission:"master_data.manage"},
      {name:"Roles & permissions",href:"/admin/users",permission:"users.manage"},
      {name:"Audit log",href:"/admin/audit",permission:"audit.view"},
      {name:"Reports / CSV",href:"/admin/reports",permission:"audit.view"},
    ]},
  ];
  const visibleGroups=groups.map(group=>({
    ...group,items:group.items.filter(item=>allowed(item.permission)||(item.href==="/admin/website"&&allowed("site.manage"))).concat(group.title==="Governance & data" && identity?.roles.includes("super_admin") && allowed("site.manage")?[{name:"Team Management",href:"/admin/team",permission:"site.manage" as AdminPermission}]:[])
  })).filter(group=>group.items.length>0);
  const quickActions: Entry[] = [
    { name: "Pending registrations", href: "/admin/reviews#registration-review", permission: "profiles.review" },
    { name: "Profile & clinic reviews", href: "/admin/reviews#pending-profiles", permission: "profiles.review" },
    { name: "Product reviews", href: "/admin/reviews#pending-products", permission: "products.manage" },
  ];
  const visibleQuickActions = quickActions.filter(({ permission }) => allowed(permission));

  return <aside className="admin-navigation vc-sidebar" aria-label="Administrator navigation">
    <div className="admin-navigation-heading vc-sidebar-brand"><span>VETCONNECT ADMIN</span><strong>{roles.map(staffRoleLabel).join(" · ") || "Administrator"}</strong></div>
    {visibleQuickActions.length > 0 && <nav className="vc-admin-mobile-actions" aria-label="Quick admin actions">
      {visibleQuickActions.map(({name, href}) => <Link href={href} key={href}>{name}</Link>)}
    </nav>}
    <ResponsiveAdminMenu>
      <nav aria-label="Admin modules">
        {visibleGroups.map(group=><details className="vc-nav-section vc-admin-section" key={group.title} open={activeGroup?group.title===activeGroup:group.title==="Dashboard"||group.title==="Approvals"}>
          <summary className="vc-nav-label">{group.title}</summary>
          {group.items.map(item=><Link href={item.href} key={item.name}>{item.name}</Link>)}
        </details>)}
        {identity?.roles.includes("super_admin")&&allowed("users.manage")&&<div className="vc-nav-section"><Link href="/admin/consultation">Consultation settings</Link></div>}
        {assist && <div className="vc-nav-section"><Link href="/admin/create">Create a record</Link></div>}
        <div className="vc-nav-section"><Link href="/dashboard">My workspace</Link></div>
      </nav>
    </ResponsiveAdminMenu>
  </aside>;
}
