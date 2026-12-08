"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  parseRegistrationSegments, parseRegistrationSectorSelection, productRoles, registrationOfferings, registrationSectors,
  serviceRoles, type RegistrationSegment,
} from "@/lib/company-registration-segments";
import "./company-registration-wizard.css";

const empty: RegistrationSegment = {sector: "", subsector: "", kind: "Product", offering: "", roles: [], breed: "", coverage: ""};
const stepLabels = ["Company & representative", "Sectors & subsectors", "Products, services & review"];

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export default function CompanyRegistrationWizard({ children, submit }: { children: ReactNode; submit: ReactNode }) {
  const [step, setStep] = useState(0);
  const [sectors, setSectors] = useState<string[]>([]);
  const [customSectors, setCustomSectors] = useState<string[]>([]);
  const offeringEditor = useRef<HTMLDetailsElement>(null);
  const identityFields = useRef<HTMLFieldSetElement>(null);
  const [subsectors, setSubsectors] = useState<Record<string, string[]>>({});
  const [customSubsectors, setCustomSubsectors] = useState<Record<string, string[]>>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [customSector, setCustomSector] = useState("");
  const [rows, setRows] = useState<RegistrationSegment[]>([]);
  const [row, setRow] = useState(empty);
  const [edit, setEdit] = useState<number | null>(null);
  const [error, setError] = useState("");

  function go(next: number) {
    setError("");
    setStep(next);
  }

  function changeSector(sector: string) {
    if (sectors.includes(sector) && rows.some(item => item.sector === sector)) {
      setError("Remove the saved offerings for this sector before unchecking it.");
      return;
    }
    setError("");
    setSectors(current => toggle(current, sector));
  }

  function changeSubsector(sector: string, value: string) {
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
      setError("Choose a sector, subsector, offering and at least one activity. Use a unique entry (up to 20 during registration).");
      return;
    }
    setRows(next);
    setRow({...empty, sector: saved.sector, subsector: saved.subsector});
    setEdit(null);
    setError("");
  }

  const sectorSelection = JSON.stringify(sectors.map(sector => ({sector, subsectors: subsectors[sector] ?? []})));

  const summary = rows.length > 0 && <ul className="company-wizard-summary">
    {rows.map((entry, index) => <li key={index}>
      <strong>{entry.sector} › {entry.subsector} › {entry.offering}</strong>
      <span>{[entry.kind, ...entry.roles, entry.breed, entry.coverage].filter(Boolean).join(" · ")}</span>
      {step === 2 && <div className="company-wizard-actions">
        <button type="button" onClick={() => {setRow(entry); setEdit(index); if (offeringEditor.current) offeringEditor.current.open = true;}}>Edit</button>
        <button type="button" onClick={() => {setRow(entry); setEdit(null); if (offeringEditor.current) offeringEditor.current.open = true;}}>Duplicate</button>
        <button type="button" onClick={() => {
          setRows(rows.filter((_, position) => position !== index));
          if (edit !== null) {setEdit(null); setRow({...empty, sector: row.sector, subsector: row.subsector});}
        }}>Remove</button>
      </div>}
    </li>)}
  </ul>;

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
      {sectors.map(sector => <fieldset key={sector}>
        <legend>{sector} subsectors</legend>
        <div className="service-checkbox-grid">
          {[...(Object.hasOwn(registrationSectors, sector) ? registrationSectors[sector] : []), ...(customSubsectors[sector] ?? [])].map(value => <label className="checkbox-line" key={value}>
            <input type="checkbox" checked={subsectors[sector]?.includes(value) ?? false} onChange={() => changeSubsector(sector, value)} />{value}
          </label>)}
        </div>
        <details><summary>Other {sector} subsector</summary>
          <label>Subsector name<input value={custom[sector] ?? ""} maxLength={80}
            onChange={e => setCustom(prev => ({...prev, [sector]: e.target.value}))} /></label>
          <button className="button button-secondary" type="button" onClick={() => addCustom(sector)}>Add another subsector</button>
        </details>
      </fieldset>)}
      <button type="button" className="button button-secondary" onClick={() => go(0)}>Back</button>
      <button className="button button-primary" type="button" onClick={() => {
        if (!parseRegistrationSectorSelection(sectorSelection)) {
          setError("Choose at least one subsector for every selected sector.");
          return;
        }
        if (!sectors.includes(row.sector) || !subsectors[row.sector]?.includes(row.subsector)) {
          setRow({...empty, sector: sectors[0], subsector: subsectors[sectors[0]][0]});
        }
        go(2);
      }}>Continue to optional details</button>
    </section>}
    {step === 2 && <section aria-label="Products and services">
      <p>Products and services are optional. You can send verification with your basic company and sector information.</p>
      <details ref={offeringEditor}><summary>Add a product or service</summary>
      <div className="form-grid">
        <label>Sector<select value={row.sector} onChange={e => setRow({...row, sector: e.target.value, subsector: subsectors[e.target.value][0]})}>
          {sectors.map(sector => <option key={sector}>{sector}</option>)}
        </select></label>
        <label>Subsector<select value={row.subsector} onChange={e => setRow({...row, subsector: e.target.value})}>
          {(subsectors[row.sector] ?? []).map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>
      <fieldset><legend>Offering type</legend><div className="service-checkbox-grid">
        {(["Product", "Service"] as const).map(kind => <label className="checkbox-line" key={kind}>
          <input type="radio" name="company_offering_editor_kind" checked={row.kind === kind}
            onChange={() => setRow({...row, kind, offering: "", roles: []})} />{kind}
        </label>)}
      </div></fieldset>
      <fieldset><legend>Choose one {row.kind.toLowerCase()} per entry</legend>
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
      {row.offering && <p>Selected offering: <strong>{row.offering}</strong></p>}
      <fieldset><legend>Business activities for this offering</legend><div className="service-checkbox-grid">
        {(row.kind === "Product" ? productRoles : serviceRoles).map(role => <label className="checkbox-line" key={role}>
          <input type="checkbox" checked={row.roles.includes(role)} onChange={() => setRow({...row, roles: toggle(row.roles, role)})} />{role}
        </label>)}
      </div></fieldset>
      <div className="form-grid">
        <label>Breed or strain (optional)<input value={row.breed} maxLength={100} onChange={e => setRow({...row, breed: e.target.value})} /></label>
        <label>Markets or service coverage (optional)<input value={row.coverage} maxLength={100} onChange={e => setRow({...row, coverage: e.target.value})} /></label>
      </div>
      <button className="button button-secondary" type="button" onClick={saveRow}>{edit === null ? "Add offering" : "Save changes"}</button>
      <button className="button button-secondary" type="button" onClick={() => {
        setRow({...empty, sector: row.sector, subsector: row.subsector});
        setEdit(null);
        setError("");
      }}>Clear current entry</button>
      </details>
      {summary}
      <input type="hidden" name="company_sector_selection" value={sectorSelection} />
      <input type="hidden" name="company_segments" value={rows.length ? JSON.stringify(rows) : ""} />
      <div className="company-wizard-actions">
        <button type="button" className="button button-secondary" onClick={() => go(1)}>Back</button>
        {edit === null && !row.offering.trim() && !row.roles.length && !row.breed.trim() && !row.coverage.trim()
          ? submit
          : <p className="form-help">Save your current entry or clear it to send verification.</p>}
      </div>
    </section>}
  </div>;
}
