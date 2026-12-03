"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  VET_SERVICE_DELIVERY_MODES,
  VET_SERVICE_SECTORS,
  VET_SERVICE_SPECIALTIES,
  VET_SERVICE_SPECIES,
  type PublicVetPracticeService,
  type VetServiceSector,
} from "@/lib/vet-practice-services";

import { parseServiceDraft, serviceDraftKey } from "./service-draft";

type Service = PublicVetPracticeService & { is_active: boolean };

const serviceSuggestions: Record<VetServiceSector, readonly string[]> = {
  pets: ["Ultrasound", "General consultation", "Wellness examination", "Nutrition consultation"],
  poultry: ["Flock health consultation", "Farm assessment", "Nutrition consultation", "Biosecurity review"],
  dairy: ["Ultrasound", "Herd health consultation", "Reproduction consultation", "Farm assessment"],
  livestock: ["Ultrasound", "Herd health consultation", "General consultation", "Farm assessment"],
  aquaculture: ["Fish health consultation", "Water quality assessment", "Production advisory"],
  agriculture: ["Farm assessment", "Farm management consultation", "Biosecurity review"],
  other: ["General consultation"],
};

export default function ServiceFields({ item, draftAccount, clearDraftToken }: {
  item?: Service;
  draftAccount?: string;
  clearDraftToken?: string;
}) {
  const serviceOptionsId = useId();
  const [sector, setSector] = useState<VetServiceSector | "">(item?.sector ?? "");
  const [categories, setCategories] = useState<string[]>(item?.categories ?? (item?.specialty ? [item.specialty] : []));
  const [species, setSpecies] = useState<string[]>(item?.species ?? []);
  const [other, setOther] = useState(item?.specialty_other ?? "");
  const [name, setName] = useState(item?.service_name ?? "");
  const [delivery, setDelivery] = useState<string>(item?.delivery_mode ?? "");
  const [price, setPrice] = useState<string>(item?.price_mode ?? "quote");
  const [fee, setFee] = useState(String(item?.fee_pkr ?? ""));
  const [active, setActive] = useState(item?.is_active ?? false);
  const draftKey = !item && draftAccount ? serviceDraftKey(draftAccount) : null;
  const [ready, setReady] = useState(false);
  const [savedInTab, setSavedInTab] = useState(false);
  const [token, setToken] = useState("");
  const currentToken = useRef("");
  const clearedToken = useRef("");
  useEffect(() => {
    if (!draftKey) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const draft = parseServiceDraft(window.sessionStorage.getItem(draftKey));
        const shouldClear = Boolean(clearDraftToken && clearedToken.current !== clearDraftToken &&
          (currentToken.current ? currentToken.current === clearDraftToken : draft?.token === clearDraftToken));
        if (shouldClear) {
          clearedToken.current = clearDraftToken ?? "";
          window.sessionStorage.removeItem(draftKey);
          currentToken.current = "";
          setToken("");
          setSector("");
          setCategories([]);
          setSpecies([]);
          setOther("");
          setName("");
          setDelivery("");
          setPrice("quote");
          setFee("");
          setActive(false);
          setSavedInTab(false);
        } else if (draft && currentToken.current === "") {
          currentToken.current = draft.token;
          setToken(draft.token);
          setSector(draft.sector);
          setCategories(draft.categories);
          setSpecies(draft.species);
          setOther(draft.other);
          setName(draft.name);
          setDelivery(draft.delivery);
          setPrice(draft.price);
          setFee(draft.fee);
          setSavedInTab(true);
        }
      } catch {
        // Browser storage may be disabled. The ordinary save action still works.
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [draftKey, clearDraftToken]);

  useEffect(() => {
    if (!draftKey || !ready || !token || !sector || currentToken.current !== token) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || currentToken.current !== token) return;
      const raw = JSON.stringify({ token, sector, categories, species, other, name, delivery, price, fee: price === "exact" ? fee : "" });
      if (!parseServiceDraft(raw)) {
        setSavedInTab(false);
        return;
      }
      try {
        window.sessionStorage.setItem(draftKey, raw);
        setSavedInTab(true);
      } catch {
        setSavedInTab(false);
      }
    });
    return () => { cancelled = true; };
  }, [draftKey, ready, token, sector, categories, species, other, name, delivery, price, fee]);

  function changed() {
    if (!draftKey || typeof window.crypto.randomUUID !== "function") return;
    const revision = window.crypto.randomUUID();
    currentToken.current = revision;
    setToken(revision);
    setSavedInTab(false);
  }

  const choices = sector ? VET_SERVICE_SPECIALTIES[sector] : null;
  const speciesChoices = sector ? VET_SERVICE_SPECIES[sector] : null;
  const showOther = categories.includes("other");
  const showSpecificService = categories.length > 0 && (!showOther || other.trim().length >= 3);
  const showDelivery = species.length > 0 && name.trim().length >= 3;
  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

  return (
    <fieldset>
      <legend>{item ? "Edit service" : "New service"}</legend>
      {item && <input type="hidden" name="id" value={item.id} />}
      {draftKey && <>
        <input type="hidden" name="service_draft_token" value={token} />
        <p className="form-help">Draft recovery is limited to this browser tab and account. Do not enter patient or client details.</p>
        <p role="status">{savedInTab ? "Draft saved in this tab. It has not been submitted." : ""}</p>
      </>}
      <fieldset>
      <legend>1. Choose the sector</legend>
      <label>Animal sector or practice area
        <select name="sector" required value={sector} onChange={(event) => {
          const value = event.target.value;
          if (value === "" || Object.hasOwn(VET_SERVICE_SECTORS, value)) {
            changed();
            setSector(value as VetServiceSector | "");
            setCategories([]);
            setSpecies([]);
            setOther("");
          }
        }}>
          <option value="" disabled>Choose a sector</option>
          {Object.entries(VET_SERVICE_SECTORS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      </fieldset>
      {choices && <fieldset>
        <legend>2. Choose one or more categories</legend>
        {Object.entries(choices).map(([value, label]) => <label className="checkbox-line" key={value}>
          <input type="checkbox" name="categories" value={value} checked={categories.includes(value)} onChange={() => {
            changed();
            setCategories(toggle(categories, value));
            if (value === "other" && categories.includes(value)) setOther("");
          }} />{label}
        </label>)}
        {showOther && <label>Other category (up to 60 characters)
          <input name="specialty_other" minLength={3} maxLength={60} required value={other} onChange={(event) => { changed(); setOther(event.target.value); }} />
        </label>}
      </fieldset>}
      {showSpecificService && speciesChoices && <fieldset>
        <legend>3. Choose species and name the specific service</legend>
        {Object.entries(speciesChoices).map(([value, label]) => <label className="checkbox-line" key={value}>
          <input type="checkbox" name="species" value={value} checked={species.includes(value)}
            onChange={() => { changed(); setSpecies(toggle(species, value)); }} />{label}
        </label>)}
        <label>Specific service (for example, ultrasound)
          <input name="service_name" required minLength={3} maxLength={100} list={serviceOptionsId} value={name} onChange={(event) => { changed(); setName(event.target.value); }} />
        </label>
        <datalist id={serviceOptionsId}>
          {sector && serviceSuggestions[sector].map((value) => <option key={value} value={value} />)}
        </datalist>
      </fieldset>}
      {showSpecificService && showDelivery && <fieldset>
        <legend>4. Set delivery, fee and visibility</legend>
        <label>How you deliver it
          <select name="delivery_mode" required value={delivery} onChange={(event) => { changed(); setDelivery(event.target.value); }}>
            <option value="" disabled>Choose a delivery method</option>
            {Object.entries(VET_SERVICE_DELIVERY_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Price type
          <select name="price_mode" value={price} onChange={(event) => { changed(); setPrice(event.target.value); }}>
            <option value="quote">Ask for a quote</option>
            <option value="exact">List an exact PKR price</option>
          </select>
        </label>
        {price === "exact" && <label>Listed price (PKR)
          <input name="fee_pkr" type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" required
            value={fee} onChange={(event) => { changed(); setFee(event.target.value); }} />
        </label>}
        <label className="checkbox-line">
          <input type="checkbox" name="is_active" checked={active} onChange={(event) => setActive(event.target.checked)} />
          Show this service when my public veterinary listing is eligible
        </label>
        <button className="button button-secondary" type="submit">{item ? "Save changes" : "Add service"}</button>
      </fieldset>}
    </fieldset>
  );
}
