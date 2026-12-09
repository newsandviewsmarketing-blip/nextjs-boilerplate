"use client";
import { useState } from "react";
import { companyBusinessNatures, companyBusinessCategories, registrationSectors, parseCompanyBusinessBasics } from "@/lib/company-registration-segments";

export default function CompanyBusinessBasicsFields({initial}: {initial: Record<string,unknown>}) {
  const stored=initial.company_business_basics;
  const parsed=typeof stored==="string" ? parseCompanyBusinessBasics(stored) : Array.isArray(stored) ? parseCompanyBusinessBasics(JSON.stringify(stored)) : null;
  const savedNatures=Array.isArray(initial.company_types) ? initial.company_types.filter((x):x is string=>typeof x==="string" && (companyBusinessNatures as readonly string[]).includes(x)) : [];
  const legacyType=String(initial.business_type??"");
  const fallbackNatures=(companyBusinessNatures as readonly string[]).includes(legacyType)?[legacyType]:[];
  const legacySectors=Array.isArray(initial.industry_sectors)?initial.industry_sectors.filter((x):x is string=>typeof x==="string"):[];
  const [natures,setNatures]=useState<string[]>(savedNatures.length?savedNatures:fallbackNatures);
  const [rows,setRows]=useState(parsed??legacySectors.map(sector=>({sector,categories:[] as string[]})));
  const [custom,setCustom]=useState("");
  const [customChoices,setCustomChoices]=useState<string[]>([]);
  const [warning,setWarning]=useState("");
  const choices=Array.from(new Set([...Object.keys(registrationSectors),...customChoices,...rows.map(row=>row.sector)]));
  function toggleNature(nature:string){setNatures(old=>old.includes(nature)?old.filter(x=>x!==nature):[...old,nature]);}
  function toggleSector(sector:string){setRows(old=>old.some(row=>row.sector===sector)?old.filter(row=>row.sector!==sector):old.length<20?[...old,{sector,categories:[]}]:old);}
  function toggleCategory(sector:string,category:string){setRows(old=>old.map(row=>row.sector!==sector?row:{...row,categories:row.categories.includes(category)?row.categories.filter(x=>x!==category):[...row.categories,category]}));}
  return <section className="vc-company-section">
    <div className="vc-company-section-heading"><div><h3>Business basics</h3><p>Select at least one nature of business and industry sector if adding or changing classification. Previously registered selections are prefilled where recognized.</p></div></div>
    {legacyType && !fallbackNatures.length && !savedNatures.length && <p className="form-help">Previous business description: {legacyType}. Select the applicable business types without changing this historical description.</p>}
    <fieldset><legend>Nature of business ({natures.length} selected)</legend><div className="service-checkbox-grid">{companyBusinessNatures.map(nature=><label key={nature} className="checkbox-line"><input type="checkbox" checked={natures.includes(nature)} onChange={()=>toggleNature(nature)}/>{nature}</label>)}</div></fieldset>
    <fieldset><legend>Industry sectors ({rows.length} selected)</legend><div className="service-checkbox-grid">{choices.map(sector=><label key={sector} className="checkbox-line"><input type="checkbox" checked={rows.some(row=>row.sector===sector)} onChange={()=>toggleSector(sector)}/>{sector}</label>)}</div></fieldset>
    <details><summary>Other sector</summary><label>Sector name<input maxLength={80} value={custom} onChange={e=>setCustom(e.target.value)}/></label><button type="button" className="button button-secondary" onClick={()=>{const sector=custom.trim();if(!sector||/[<>\u0000-\u001f]/.test(sector)||choices.some(x=>x.toLowerCase()===sector.toLowerCase())||rows.length>=20){setWarning("Enter a unique sector name. Maximum 20 sectors.");return;}setCustomChoices(old=>[...old,sector]);toggleSector(sector);setCustom("");setWarning("");}}>Add sector</button>{warning&&<p role="alert">{warning}</p>}</details>
    {rows.map(row=><details key={row.sector}><summary>{row.sector} categories ({row.categories.length} selected)</summary><div className="service-checkbox-grid">{companyBusinessCategories.map(category=><label key={category} className="checkbox-line"><input type="checkbox" checked={row.categories.includes(category)} onChange={()=>toggleCategory(row.sector,category)}/>{category}</label>)}</div></details>)}
    <input type="hidden" name="company_business_basics" value={JSON.stringify(rows)}/>
    {natures.map(nature=><input type="hidden" key={nature} name="company_types" value={nature}/>)}
  </section>;
}
