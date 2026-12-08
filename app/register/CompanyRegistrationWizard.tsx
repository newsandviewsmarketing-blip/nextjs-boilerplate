"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  parseRegistrationSegments, parseRegistrationSectorSelection, productRoles, registrationOfferings, registrationSectors,
  serviceRoles, type RegistrationSegment,
} from "@/lib/company-registration-segments";
import "./company-registration-wizard.css";

const empty: RegistrationSegment = {sector: "", subsector: "", kind: "Product", offering: "", roles: [], breed: "", coverage: ""};
const stepLabels = ["Company & representative", "Sectors, products & services", "Review & verify"];

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export default function CompanyRegistrationWizard({ children, submit }: { children: ReactNode; submit: ReactNode }) {
  const [step, setStep] = useState(0);
  const [sectors, setSectors] = useState<string[]>([]);
  const [customSectors, setCustomSectors] = useState<string[]>([]);

  const identityFields = useRef<HTMLFieldSetElement>(null);
  const [subsectors, setSubsectors] = useState<Record<string, string[]>>({});
  const [customSubsectors, setCustomSubsectors] = useState<Record<string, string[]>>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [customSector, setCustomSector] = useState("");
  const [rows, setRows] = useState<RegistrationSegment[]>([]);
  const [row, setRow] = useState(empty);
  const [edit, setEdit] = useState<number | null>(null);
  const [error, setError] = useState("");

  const hasDraft = edit !== null || Boolean(row.offering.trim() || row.roles.length || row.breed.trim() || row.coverage.trim());

  function openOffering(sector: string, kind: RegistrationSegment["kind"]) {
    if (hasDraft) {
      setError("Save or clear the current offering before opening another.");
      return;
    }
    setRow({...empty, sector, subsector: subsectors[sector]?.[0] ?? "", kind});
    setError("");
  }

  function go(next: number) {
    setError("");
    setStep(next);
  }

  function changeSector(sector: string) {
    if (sectors.includes(sector) && row.sector === sector && hasDraft) {
      setError("Save or clear the current offering before removing this sector.");
      return;
    }
    if (sectors.includes(sector) && rows.some(item => item.sector === sector)) {
      setError("Remove the saved offerings for this sector before unchecking it.");
      return;
    }
    setError("");
    setSectors(current => toggle(current, sector));
  }

  function changeSubsector(sector: string, value: string) {
    if (subsectors[sector]?.includes(value) && row.sector === sector && row.subsector === value && hasDraft) {
      setError("Save or clear the current offering before removing this subsector.");
      return;
    }
    if (subsectors[sector]?.includes(value) && rows.some(item => item.sector === sector && item.subsector === value)) {
      setError("Remove the saved offerings for this subsector before unchecking it.");
      return;
    }
    setError("");
    setSubsectors(prev => ({ ...prev, [sector]: toggle(prev[sector] ?? [], value) }));
  }

  function addCustom(sector?: string) {
    const value = (sector ? custom[sector] ?? "" : customSector).trim();
    const options = sector ? [...(Object.hasOwn(registrationSectors, sector) ? registrationSectors[sector] : []), ...(customSubsectors[sector] ?? [])]
      : [...Object.keys(registrationSectors), ...customSectors];
    if (!value || Object.hasOwn(Object.prototype, value) || value.length > 80 || /[<>\u0000-\u001f]/.test(value) || options.some(option => option.toLowerCase() === value.toLowerCase())) {
      setError("Enter a new name of up to 80 characters.");
      return;
    }
    if (!sector) {
      setCustomSectors(prev => [...prev, value]);
      changeSector(value);
      setCustomSector("");
    } else {
      setCustomSubsectors(prev => ({...prev, [sector]: [...(prev[sector] ?? []), value]}));
      changeSubsector(sector, value);
      setCustom(prev => ({...prev, [sector]: ""}));
    }
  }

  function saveRow() {
    const saved = {...row, offering: row.offering.trim(), breed: row.breed.trim(), coverage: row.coverage.trim()};
    const next = edit === null ? [...rows, saved] : rows.map((item, index) => index === edit ? saved : item);
    if (!sectors.includes(saved.sector) || !subsectors[saved.sector]?.includes(saved.subsector) || !parseRegistrationSegments(JSON.stringify(next))) {
      setError("Choose an item and at least one business activity, or continue without this entry. Each entry must be unique.");
      return false;
    }
    setRows(next);
    setRow({...empty, sector: saved.sector, subsector: saved.subsector});
    setEdit(null);
    setError("");
    return true;
  }

  const sectorSelection = JSON.stringify(sectors.map(sector => ({sector, subsectors: subsectors[sector] ?? []})));

  function review(skipCurrent = false) {
    const selection = parseRegistrationSectorSelection(sectorSelection);
    if (!selection) {
      setError("Choose at least one subsector for every selected sector.");
      return;
    }
    if (!skipCurrent && hasDraft && !saveRow()) return;
    setRow(empty);
    setEdit(null);
    go(2);
  }

  const summary = rows.length > 0 && <ul className="company-wizard-summary">
    {rows.map((entry, index) => <li key={index}>
      <strong>{entry.sector} › {entry.subsector} › {entry.offering}</strong>
      <span>{[entry.kind, ...entry.roles, entry.breed, entry.coverage].filter(Boolean).join(" · ")}</span>
      {step === 1 && <div className="company-wizard-actions">
        <button type="button" onClick={() => {setRow(entry); setEdit(index);}}>Edit</button>
        <button type="button" onClick={() => {setRow(entry); setEdit(null);}}>Duplicate</button>
        <button type="button" onClick={() => {
          setRows(rows.filter((_, position) => position !== index));
          if (edit !== null) {setEdit(null); setRow({...empty, sector: row.sector, subsector: row.subsector});}
        }}>Remove</button>
      </div>}
    </li>)}
  </ul>;

  const editor = <section aria-label={`${row.sector} ${row.kind.toLowerCase()} editor`}>
      <h3>{row.sector} {row.kind === "Product" ? "products" : "services"}</h3>
      <div className="form-grid">
        <label>Applies to subsector<select value={row.subsector} onChange={e => setRow({...row, subsector: e.target.value})}>
          <option value="" disabled>Choose a subsector</option>
          {(subsectors[row.sector] ?? []).map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>
      <fieldset><legend>What do you offer?</legend>
        {Object.entries(registrationOfferings[row.kind]).map(([group, options]) => <details key={group}>
          <summary>{group}</summary>
          <div className="service-checkbox-grid">{(options as readonly string[]).map(value => <label key={value} className="checkbox-line">
            <input type="checkbox" checked={row.offering === value}
              onChange={() => setRow({...row, offering: row.offering === value ? "" : value})} />{value}
          </label>)}</div>
        </details>)}
        <details><summary>Other {row.kind.toLowerCase()}</summary>
          <label>Custom offering name<input value={Object.values(registrationOfferings[row.kind]).some(options => (options as readonly string[]).includes(row.offering)) ? "" : row.offering}
            maxLength={100} onChange={e => setRow({...row, offering: e.target.value})} /></label>
        </details>
      </fieldset>
      {row.offering.trim() && <><p>Selected: <strong>{row.offering}</strong></p>
      <fieldset><legend>What does your company do with this item?</legend><div className="service-checkbox-grid">
        {(row.kind === "Product" ? productRoles : serviceRoles).map(role => <label className="checkbox-line" key={role}>
          <input type="checkbox" checked={row.roles.includes(role)} onChange={() => setRow({...row, roles: toggle(row.roles, role)})} />{role}
        </label>)}
      </div></fieldset>
      <details><summary>More details (optional)</summary>
        <div className="form-grid">
          <label>Breed or strain<input value={row.breed} maxLength={100} onChange={e => setRow({...row, breed: e.target.value})} /></label>
          <label>Markets or service coverage<input value={row.coverage} maxLength={100} onChange={e => setRow({...row, coverage: e.target.value})} /></label>
        </div>
      </details></>}
      <div className="company-wizard-actions">
        {row.offering.trim() && <button className="button button-secondary" type="button" onClick={saveRow}>{edit === null ? "Save and add another" : "Save changes"}</button>}
        <button className="button button-secondary" type="button" onClick={() => {
          setRow(empty);
          setEdit(null);
          setError("");
        }}>Close without saving</button>
      </div>
  </section>;

  return <div className="company-registration-wizard">
    <ol className="company-wizard-steps" aria-label="Registration steps">
      {stepLabels.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}>{index + 1}. {label}</li>)}
    </ol>
    {error && <p role="alert">{error}</p>}
    <div hidden={step !== 0}>
      <fieldset ref={identityFields} className="company-wizard-identity">
        <legend>Company and authorized representative</legend>
        {children}
        <button className="button button-primary" type="button" onClick={() => {
          const invalid = identityFields.current?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid");
          if (invalid) { invalid.reportValidity(); return; }
          go(1);
        }}>Continue to business sectors</button>
      </fieldset>
    </div>
    {step === 1 && <section aria-label="Sectors and subsectors">
      <fieldset><legend>Business sectors</legend><div className="service-checkbox-grid">
        {[...Object.keys(registrationSectors), ...customSectors].map(sector => <label className="checkbox-line" key={sector}>
          <input type="checkbox" checked={sectors.includes(sector)} onChange={() => changeSector(sector)} />{sector}
        </label>)}
      </div></fieldset>
      <details><summary>Other sector</summary>
        <label>Sector name<input value={customSector} maxLength={80} onChange={e => setCustomSector(e.target.value)} /></label>
        <button type="button" onClick={() => addCustom()}>Add another sector</button>
      </details>
      {sectors.map(sector => {
        const options = [...(Object.hasOwn(registrationSectors, sector) ? registrationSectors[sector] : []), ...(customSubsectors[sector] ?? [])];
        return <fieldset key={sector}>
        <legend>{sector} subsectors</legend>
        {options.length > 0 && <button className="button button-secondary" type="button" onClick={() => {
          setSubsectors(prev => ({...prev, [sector]: [...new Set([...(prev[sector] ?? []), ...options])]}));
          setError("");
        }}>Select all {sector} subsectors</button>}
        <div className="service-checkbox-grid">
          {options.map(value => <label className="checkbox-line" key={value}>
            <input type="checkbox" checked={subsectors[sector]?.includes(value) ?? false} onChange={() => changeSubsector(sector, value)} />{value}
          </label>)}
        </div>
        <details><summary>Other {sector} subsector</summary>
          <label>Subsector name<input value={custom[sector] ?? ""} maxLength={80}
            onChange={e => setCustom(prev => ({...prev, [sector]: e.target.value}))} /></label>
          <button className="button button-secondary" type="button" onClick={() => addCustom(sector)}>Add another subsector</button>
        </details>
        {(subsectors[sector]?.length ?? 0) > 0 && <>
          <div className="company-wizard-actions">
            <button className="button button-secondary" type="button" onClick={() => openOffering(sector, "Product")}>Add {sector} product</button>
            <button className="button button-secondary" type="button" onClick={() => openOffering(sector, "Service")}>Add {sector} service</button>
          </div>
          <p className="form-help">Optional details for the selected subsectors.</p>
        </>}
        {row.sector === sector && editor}
      </fieldset>;
      })}
      {summary}
      <button type="button" className="button button-secondary" onClick={() => go(0)}>Back</button>
      <button className="button button-primary" type="button" onClick={() => review()}>Continue to review</button>
      {hasDraft && <button className="button button-secondary" type="button" onClick={() => review(true)}>Continue without this entry</button>}
    </section>}
    {step === 2 && <section aria-label="Review and verification">
      <h3>Selected sectors and subsectors</h3>
      <ul className="company-wizard-summary">
        {sectors.map(sector => <li key={sector}><strong>{sector}</strong><span>{subsectors[sector].join(", ")}</span></li>)}
      </ul>
      {rows.length > 0 && <h3>Saved products and services</h3>}
      {summary}
      <input type="hidden" name="company_sector_selection" value={sectorSelection} />
      <input type="hidden" name="company_segments" value={rows.length ? JSON.stringify(rows) : ""} />
      <div className="company-wizard-actions">
        <button type="button" className="button button-secondary" onClick={() => go(1)}>Back</button>
        {submit}
      </div>
    </section>}
  </div>;
}
