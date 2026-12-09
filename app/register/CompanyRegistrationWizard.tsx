"use client";

import { useRef, useState, type ReactNode } from "react";
import { companyBusinessCategories, companyBusinessNatures, registrationSectors } from "@/lib/company-registration-segments";
import "./company-registration-wizard.css";

const stepLabels = ["Company & representative", "Business basics", "Review & verify"];

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export default function CompanyRegistrationWizard({ children, submit }: { children: ReactNode; submit: ReactNode }) {
  const [step, setStep] = useState(0);
  const [natures, setNatures] = useState<string[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [customSector, setCustomSector] = useState("");
  const [customSectors, setCustomSectors] = useState<string[]>([]);
  const [categories, setCategories] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const identityFields = useRef<HTMLFieldSetElement>(null);
  const basics = sectors.map(sector => ({sector, categories: categories[sector] ?? []}));

  function go(next: number) {
    setError("");
    setStep(next);
  }

  function addSector() {
    const name = customSector.trim();
    if (!name || /[<>\u0000-\u001f]/.test(name) || [...Object.keys(registrationSectors), ...customSectors].some(sector => sector.toLowerCase() === name.toLowerCase())) {
      setError("Enter a new sector name, or tick an existing sector.");
      return;
    }
    if (customSectors.length >= 10) {
      setError("You can add up to 10 other sectors.");
      return;
    }
    setCustomSectors(current => [...current, name]);
    setSectors(current => [...current, name]);
    setCustomSector("");
    setError("");
  }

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
        }}>Continue</button>
      </fieldset>
    </div>
    {step === 1 && <section aria-label="Business basics">
      <p>Tick all that apply. You can add detailed products in your company dashboard later.</p>
      <fieldset><legend>Nature of business</legend><div className="service-checkbox-grid">
        {companyBusinessNatures.map(nature => <label className="checkbox-line" key={nature}>
          <input type="checkbox" checked={natures.includes(nature)} onChange={() => setNatures(current => toggle(current, nature))} />{nature}
        </label>)}
      </div></fieldset>
      <fieldset><legend>Which sectors do you work in?</legend><div className="service-checkbox-grid">
        {[...Object.keys(registrationSectors), ...customSectors].map(sector => <label className="checkbox-line" key={sector}>
          <input type="checkbox" checked={sectors.includes(sector)} onChange={() => setSectors(current => toggle(current, sector))} />{sector}
        </label>)}
      </div></fieldset>
      <details><summary>Other sector</summary>
        <label>Sector name<input value={customSector} maxLength={80} onChange={event => setCustomSector(event.target.value)} /></label>
        <button type="button" className="button button-secondary" onClick={addSector}>Add sector</button>
      </details>
      {basics.map(({sector, categories: selected}) => <details key={sector}>
        <summary><strong>{sector}</strong> categories (optional){selected.length ? ` · ${selected.length} selected` : ""}</summary>
        <div className="service-checkbox-grid">
          {companyBusinessCategories.map(category => <label className="checkbox-line" key={category}>
            <input type="checkbox" checked={selected.includes(category)} onChange={() =>
              setCategories(current => ({...current, [sector]: toggle(current[sector] ?? [], category)}))
            } />{category}
          </label>)}
        </div>
      </details>)}
      <div className="company-wizard-actions">
        <button type="button" className="button button-secondary" onClick={() => go(0)}>Back</button>
        <button type="button" className="button button-primary" onClick={() => {
          if (!natures.length || !sectors.length) {
            setError("Tick at least one business type and one sector.");
            return;
          }
          go(2);
        }}>Continue to review</button>
      </div>
    </section>}
    {step === 2 && <section aria-label="Review and verification">
      <h3>Business summary</h3>
      <p>{natures.join(", ")}</p>
      <ul className="company-wizard-summary">
        {basics.map(({sector, categories}) => <li key={sector}>
          <strong>{sector}</strong>{categories.length > 0 && <span>{categories.join(", ")}</span>}
        </li>)}
      </ul>
      {natures.map(nature => <input key={nature} type="hidden" name="company_types" value={nature} />)}
      <input type="hidden" name="company_business_basics" value={JSON.stringify(basics)} />
      <div className="company-wizard-actions">
        <button type="button" className="button button-secondary" onClick={() => go(1)}>Back</button>
        {submit}
      </div>
    </section>}
  </div>;
}
