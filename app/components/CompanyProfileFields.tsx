"use client";

import Link from "next/link";
import { useState } from "react";
import PakistanLocationFields from "./PakistanLocationFields";
import CompanyBusinessBasicsFields from "./CompanyBusinessBasicsFields";
import FormattedTextEditor from "./FormattedTextEditor";
import type { ManagementContact } from "@/lib/company-profile-editor";
import "./CompanyProfileFields.css";

type Mode = "admin-create" | "admin-edit" | "company-edit";
type Props = {
  mode: Mode;
  initial?: Record<string, unknown> | null;
  presentation?: Record<string, unknown> | null;
  contacts?: ManagementContact[];
  businessBasics?: Record<string,unknown>;
};
const emptyContact: ManagementContact = {
  full_name:"", designation:"", department:"", office_phone:"",
  mobile_phone:"", email:"", reports_to:"", notes:"",
};
const contactFields: Array<{ key:"full_name"|"designation"|"department"|"office_phone"|"mobile_phone"|"email"|"reports_to"|"notes"; label:string; placeholder?:string }> = [
  {key:"full_name",label:"Full name",placeholder:"Muhammad Aslam"},
  {key:"designation",label:"Designation",placeholder:"Chief Executive Officer"},
  {key:"department",label:"Department / role",placeholder:"Operations, Accounts, Sales"},
  {key:"office_phone",label:"Office telephone"},
  {key:"mobile_phone",label:"Mobile number"},
  {key:"email",label:"Private email"},
  {key:"reports_to",label:"Reports to (name)",placeholder:"Managing Director"},
  {key:"notes",label:"Responsibilities / internal notes"},
];

export default function CompanyProfileFields({mode,initial,presentation,contacts:initialContacts=[],businessBasics}:Props) {
  const isCreate = mode === "admin-create";
  const tabbed=mode!=="admin-create";
  const [profileTab,setProfileTab]=useState("identity");
  const sections=[["identity","Company information"],["business","Business & sectors"],["online","Online presence"],["story","Introduction & branding"],["management","Private management"]];
  const isAdmin = mode !== "company-edit";
  const data = initial ?? {};
  const extra = presentation ?? {};
  const get = (key: string) => String(data[key] ?? "");
  const getExtra = (key: string) => String(extra[key] ?? "");
  const [description,setDescription] = useState(get("description"));
  const [tone,setTone] = useState(getExtra("profile_tone") || "navy");
  const [primary,setPrimary]=useState(getExtra("brand_primary")||"");
  const [secondary,setSecondary]=useState(getExtra("brand_secondary")||"");
  const [font,setFont]=useState(getExtra("brand_font")||"system");
  const [contacts,setContacts] = useState<ManagementContact[]>(initialContacts);
  const savedIds=new Set(initialContacts.map(person=>person.id));
  function updateContact(index:number,key:keyof ManagementContact,value:string|boolean) {
    setContacts(previous => previous.map((item,i)=>i===index?{...item,[key]:value}:item));
  }

  return <div className="vc-company-editor" onInvalidCapture={event=>{if(!tabbed)return; const target=event.target as HTMLElement;const panel=target.closest<HTMLElement>("[data-profile-section]");if(panel?.dataset.profileSection){setProfileTab(panel.dataset.profileSection);requestAnimationFrame(()=>target.focus());}}}>
    <header className="vc-company-editor-intro">
      <span className="vc-company-editor-intro-icon" aria-hidden="true">▣</span>
      <div><span className="section-kicker">COMPANY PROFILE STUDIO</span>
        <h2>{isCreate?"Create a Complete Company Profile":"Edit your Complete Company Profile"}</h2>
        <p>One company identity for VetConnect, with polished public details, social links and protected internal management records. Your company profile can also be prepared for print or PDF.</p>
      </div>
    </header>
    {tabbed&&<nav className="vc-profile-tabs" aria-label="Profile sections">{sections.map(([id,label])=><button key={id} data-profile-tab={id} type="button" aria-pressed={profileTab===id} onClick={()=>setProfileTab(id)}>{label}</button>)}</nav>}

    <div className="vc-profile-panel" data-profile-section="identity" hidden={tabbed&&profileTab!=="identity"}><section className="vc-company-section">
      <div className="vc-company-section-heading"><span className="vc-company-heading-icon" aria-hidden="true">▦</span>
        <div><h3>Company information</h3><p>Official organization details. Do not repeat owner information in the public description.</p>
          {isCreate && <p><Link href="/companies" target="_blank" rel="noreferrer">Look up an approved company (opens in a new tab)</Link> before adding a record. Confirm its legal name and registration separately; a similar name or shared brand is not proof of identity.</p>}
        </div>
      </div>
      <div className="vc-company-editor-grid">
        <div><label htmlFor="vc-company-name">Company name *</label><input id="vc-company-name" name={isCreate?"canonical_name":mode==="company-edit"?"company_name":"canonical_name"} required maxLength={180} defaultValue={get("canonical_name") || get("company_name")}/></div>
        <div><label htmlFor="vc-business-type">Business description (optional)</label><input id="vc-business-type" data-draft="allow" name="business_type" maxLength={150} defaultValue={get("business_type")} placeholder="Veterinary pharmaceuticals, Feed, Dairy..."/><small>Choose the structured Nature of Business and Industry Sectors in the Business &amp; sectors tab.</small></div>
        <div><label htmlFor="vc-legal-name">Legal name</label><input id="vc-legal-name" name="legal_name" maxLength={180} defaultValue={get("legal_name")}/></div>
        <div><label htmlFor="vc-trade-name">Trade name / brand</label><input id="vc-trade-name" name="trade_name" maxLength={180} defaultValue={get("trade_name")}/></div>
        <div><label htmlFor="vc-reg-number">Company registration / NTN number</label><input id="vc-reg-number" name="registration_number" maxLength={100} defaultValue={get("registration_number")}/></div>
        <div><label htmlFor="vc-founded">Year established</label><input id="vc-founded" data-draft="allow" name="year_established" type="number" min="1800" max={new Date().getFullYear()} defaultValue={getExtra("year_established") || get("year_established")}/></div>
        <div><label htmlFor="vc-public-email">Public email</label><input id="vc-public-email" name={mode==="company-edit"?"contact_email":"public_email"} type="email" maxLength={240} defaultValue={String(data.public_email ?? data.contact_email ?? "")}/><small>Public company contact only. Your membership or sign-in email is separate; enter the official email you want displayed.</small></div>
        <div><label htmlFor="vc-public-phone">Public telephone</label><input id="vc-public-phone" name="public_phone" type="tel" maxLength={60} defaultValue={get("public_phone")}/></div>
        <PakistanLocationFields defaultProvince={get("province")} defaultDistrict={get("district")} defaultTehsil={get("tehsil")} defaultCity={get("city")} strictCity/>
        <div className="vc-company-wide"><label htmlFor="vc-address">Registered / office address</label><input id="vc-address" name="address" maxLength={600} defaultValue={get("address")}/></div>
        <div><label htmlFor="vc-maps">Google Maps URL</label><input id="vc-maps" name="google_maps_url" type="url" maxLength={512} defaultValue={get("google_maps_url")}/></div>
        <div><label htmlFor="vc-logo-url">Company logo URL</label><input id="vc-logo-url" name="logo_url" type="url" maxLength={512} defaultValue={get("logo_url")}/></div>
        <div><label htmlFor="vc-logo-upload">Upload company logo (optional)</label><input id="vc-logo-upload" type="file" name="logo_file" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG or WebP, up to 5 MB. Overrides the URL when uploaded.</small></div>
        <div><label htmlFor="vc-cover">Cover image URL</label><input id="vc-cover" name="cover_image_url" type="url" maxLength={512} defaultValue={get("cover_image_url")}/></div>
        {isAdmin && <div><label htmlFor="vc-reg-evidence">Private registration / NTN evidence</label><input id="vc-reg-evidence" type="file" name="supporting_document" accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp"/><small>Private evidence, never shown on the public page.</small></div>}
      </div>
    </section></div>

    <div className="vc-profile-panel" data-profile-section="business" hidden={tabbed&&profileTab!=="business"}><CompanyBusinessBasicsFields initial={businessBasics ?? {business_type:get("business_type"),...(extra.business_classification && typeof extra.business_classification==="object" && !Array.isArray(extra.business_classification) ? extra.business_classification : {})}}/></div>
    <div className="vc-profile-panel" data-profile-section="online" hidden={tabbed&&profileTab!=="online"}><section className="vc-company-section">
      <div className="vc-company-section-heading"><span className="vc-company-heading-icon" aria-hidden="true">↗</span><div><h3>Social & online presence</h3><p>Use only the company’s official website and verified social accounts.</p></div></div>
      <div className="vc-company-editor-grid vc-company-social-grid">
        <div><label htmlFor="vc-website">Website</label><input id="vc-website" data-draft="allow" name="website" type="url" maxLength={512} defaultValue={get("website")} placeholder="https://example.com"/></div>
        {([["facebook_url","Facebook"],["instagram_url","Instagram"],["linkedin_url","LinkedIn"],["youtube_url","YouTube"],["other_url","Other official link (X, WhatsApp, etc.)"]] as const).map(([key,label])=><div key={key}><label htmlFor={"vc-"+key}>{label}</label><input id={"vc-"+key} name={key} type="url" maxLength={512} defaultValue={getExtra(key)} placeholder="https://"/></div>)}
      </div>
    </section></div>

    <div className="vc-profile-panel" data-profile-section="story" hidden={tabbed&&profileTab!=="story"}><section className="vc-company-section vc-company-story-editor">
      <div className="vc-company-section-heading"><span className="vc-company-heading-icon" aria-hidden="true">▤</span><div><h3>Company introduction & description</h3><p>Use headings, bold text and bullet points to create a professional public profile and print layout.</p></div></div>
      <div className="vc-company-editor-grid">
        <div className="vc-company-wide"><label htmlFor="vc-tagline">Introduction / one-line summary</label><input id="vc-tagline" data-draft="allow" name="tagline" maxLength={240} defaultValue={getExtra("tagline")} placeholder="A concise introduction to the company and its work"/></div>
        <div><label htmlFor="vc-tone">Profile colour style</label><select id="vc-tone" data-draft="allow" name="profile_tone" value={tone} onChange={event=>setTone(event.target.value)}><option value="navy">VetConnect navy</option><option value="orange">VetConnect orange</option><option value="slate">Neutral slate</option></select></div>
        <div><label>Primary brand colour</label><input type="color" value={primary||"#143567"} onChange={e=>setPrimary(e.target.value)}/><input name="brand_primary" value={primary} onChange={e=>setPrimary(e.target.value)} maxLength={7} placeholder="#143567"/></div>
        <div><label>Secondary brand colour</label><input type="color" value={secondary||"#e9811c"} onChange={e=>setSecondary(e.target.value)}/><input name="brand_secondary" value={secondary} onChange={e=>setSecondary(e.target.value)} maxLength={7} placeholder="#e9811c"/></div>
        <div><button type="button" className="button button-secondary" onClick={()=>{setPrimary("");setSecondary("");setFont("system");setTone("navy");}}>Reset brand colours</button></div><div><label>Profile font</label><select name="brand_font" value={font} onChange={e=>setFont(e.target.value)}><option value="system">Sans serif</option><option value="serif">Serif</option></select></div>
        <div className="vc-company-wide" style={{borderLeft:"5px solid "+(/^#[0-9a-f]{6}$/i.test(primary)?primary:"#143567"),padding:12,fontFamily:font==="serif"?"Georgia,serif":undefined}}><strong style={{color:/^#[0-9a-f]{6}$/i.test(secondary)?secondary:"#143567"}}>{get("canonical_name")||get("company_name")||"Company preview"}</strong></div>
        <div className="vc-company-wide">
          <FormattedTextEditor name="description" value={description} onChange={setDescription} maxLength={6000} label="Company description" tone={tone}/>
        </div>
      </div>
    </section></div>

    <div className="vc-profile-panel" data-profile-section="management" hidden={tabbed&&profileTab!=="management"}><section className="vc-company-section vc-company-private-section">
      <div className="vc-company-section-heading"><span className="vc-company-heading-icon" aria-hidden="true">♙</span><div><h3>Private management hierarchy</h3><p>Owner, CEO, directors, managers and internal contacts. Only active members and contact fields explicitly marked public can appear on approved public profiles.</p></div><span className="vc-company-private-badge">PRIVATE BY DEFAULT</span></div>
      <p className="vc-company-privacy-note">Private contact cards do not grant account access or change company membership permissions. Internal PDF exports require authorized access.</p>
      <input type="hidden" name="private_contacts_json" value={JSON.stringify(contacts)}/>
      {contacts.length===0&&<p role="status">No management members saved or added yet. Add a management member below, then save the company profile.</p>}
      {contacts.length>0&&<div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left"}}><thead><tr><th>Order</th><th>Member</th><th>Designation</th><th>Department</th><th>Status</th><th>Visibility</th></tr></thead><tbody>{contacts.map((m,i)=><tr key={m.id||i}><td>{i+1}</td><td>{m.full_name||"New member"}</td><td>{m.designation}</td><td>{m.department}</td><td>{m.is_active===false?"Inactive":"Active"}</td><td>{m.is_public?"Public":"Private"}</td></tr>)}</tbody></table></div>}
      {contacts.map((person,index)=><div className="vc-management-card" key={person.id||index}>
        <div className="vc-management-card-head"><strong>{index+1}. {person.full_name || "New contact"}</strong><span>{person.designation || "Team member"} · {person.is_active===false?"Inactive":"Active"} </span><button type="button" aria-label={"Remove contact "+(index+1)} onClick={()=>savedIds.has(person.id)?updateContact(index,"is_active",person.is_active===false):setContacts(old=>old.filter((_,i)=>i!==index))}>{savedIds.has(person.id)?(person.is_active===false?"Reactivate":"Deactivate"):"Remove draft"}</button></div>
        <div className="vc-company-editor-grid"><div><button type="button" disabled={index===0} onClick={()=>setContacts(old=>{const next=[...old];[next[index-1],next[index]]=[next[index],next[index-1]];return next;})}>Move up</button> <button type="button" disabled={index===contacts.length-1} onClick={()=>setContacts(old=>{const next=[...old];[next[index+1],next[index]]=[next[index],next[index+1]];return next;})}>Move down</button></div>{(["is_public","public_email","public_office_phone","public_mobile_phone"] as const).map(key=><label key={key}><input type="checkbox" checked={person[key]===true} onChange={e=>updateContact(index,key,e.target.checked)}/>{key==="is_public"?"Publish leadership member":key.replaceAll("_"," ")}</label>)}{contactFields.map(({key,label,placeholder})=><div key={key} className={key==="notes"?"vc-company-wide":undefined}>
          <label htmlFor={"vc-contact-"+index+"-"+key}>{label}{key==="full_name"?" *":""}</label>
          {key==="notes"?<textarea id={"vc-contact-"+index+"-"+key} rows={2} value={person[key]} onChange={event=>updateContact(index,key,event.target.value)} maxLength={1500} placeholder="Responsibilities, seniority and notes"/>:
           <input id={"vc-contact-"+index+"-"+key} type={key==="email"?"email":key==="mobile_phone"||key==="office_phone"?"tel":"text"} value={person[key]} maxLength={key==="email"?240:150} onChange={event=>updateContact(index,key,event.target.value)} placeholder={placeholder}/>}
        </div>)}</div>
      </div>)}
      <button className="button button-secondary vc-add-contact" type="button" onClick={()=>setContacts(old=>[...old,{...emptyContact,id:crypto.randomUUID(),is_active:true}])}>+ Add Management Member</button>
    </section></div>
    {tabbed&&<p className="vc-profile-save-note">Your edits stay in the form when switching profile sections or if saving fails. Save the company profile to store all sections together.</p>}
  </div>;
}
