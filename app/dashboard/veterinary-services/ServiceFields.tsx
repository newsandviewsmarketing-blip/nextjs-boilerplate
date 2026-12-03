"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  VET_SERVICE_DELIVERY_MODES,
  VET_SERVICE_SECTORS,
  VET_SERVICE_SPECIALTIES,
  VET_SERVICE_SPECIES,
  type PublicVetPracticeService,
  type VetServiceSector,
} from "@/lib/vet-practice-services";

import { parseServiceDraft, serviceDraftKey, serviceDraftTokenPattern, type ServiceDraft } from "./service-draft";
import { saveVetServiceItem, syncNewVetServiceDraft } from "./service-actions";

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

export default function ServiceFields({ item, draftAccount, clearDraftToken, accountDraft, accountDraftUnavailable }: {
  item?: Service;
  draftAccount?: string;
  clearDraftToken?: string;
  accountDraft?: ServiceDraft | null;
  accountDraftUnavailable?: boolean;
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
  const remoteRevision = useRef<string | null>(accountDraft?.token ?? null);
  const initialDraft = useRef(accountDraft);
  const initialDraftUnavailable = useRef(accountDraftUnavailable);
  const [accountStatus, setAccountStatus] = useState<"saved" | "conflict" | "unavailable" | null>(null);
  const conflict = useRef(false);
  const submitting = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);

  function draftJson() {
    return JSON.stringify({ token, sector, categories, species, other, name, delivery, price, fee: price === "exact" ? fee : "" });
  }

  const syncDraft = useCallback(async (raw: string, revision: string) => {
    if (!draftKey || conflict.current || !parseServiceDraft(raw) || revision === remoteRevision.current) return;
    let result: "saved" | "conflict" | "unavailable";
    try {
      result = await syncNewVetServiceDraft(raw, remoteRevision.current);
    } catch {
      result = "unavailable";
    }
    if (result === "saved") {
      remoteRevision.current = revision;
      try {
        const local = parseServiceDraft(window.sessionStorage.getItem(draftKey));
        if (local) window.sessionStorage.setItem(draftKey, JSON.stringify({ ...local, baseRevision: revision }));
      } catch { /* Same-tab storage is optional. */ }
    }
    if (result === "conflict") conflict.current = true;
    if (currentToken.current === revision || result === "conflict") setAccountStatus(result);
  }, [draftKey]);

  async function submitNewService(form: FormData) {
    submitting.current = true;
    try {
      await inFlight.current;
      const submitted = form.get("service_draft_token");
      if (typeof submitted === "string" && submitted && submitted === currentToken.current && submitted === token) {
        await syncDraft(draftJson(), submitted);
      }
      await saveVetServiceItem(form);
    } finally {
      submitting.current = false;
    }
  }
  useEffect(() => {
    if (!draftKey) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        let raw: string | null = null;
        try { raw = window.sessionStorage.getItem(draftKey); } catch { /* Use the account draft if available. */ }
        const sameTab = parseServiceDraft(raw);
        const remote = initialDraft.current;
        const draft = sameTab ?? remote;
        if (sameTab && raw) {
          const base = JSON.parse(raw)?.baseRevision;
          const baseline = typeof base === "string" && serviceDraftTokenPattern.test(base) ? base : null;
          // A newer account draft is never overwritten by a divergent local draft.
          if (initialDraftUnavailable.current) {
            remoteRevision.current = baseline;
            setAccountStatus("unavailable");
          } else if (sameTab.token !== remote?.token && baseline !== (remote?.token ?? null)) {
            conflict.current = true;
            setAccountStatus("conflict");
          }
        }
        const shouldClear = Boolean(clearDraftToken && clearedToken.current !== clearDraftToken &&
          (currentToken.current ? currentToken.current === clearDraftToken : draft?.token === clearDraftToken));
        if (shouldClear) {
          clearedToken.current = clearDraftToken ?? "";
          try { window.sessionStorage.removeItem(draftKey); } catch { /* Browser may not expose tab storage. */ }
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
          if (remoteRevision.current === clearDraftToken) remoteRevision.current = null;
          if (initialDraft.current?.token === clearDraftToken) initialDraft.current = null;
          conflict.current = Boolean(remote && remote.token !== clearDraftToken);
          setAccountStatus(conflict.current ? "conflict" : null);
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
          setSavedInTab(Boolean(sameTab));
          if (draft.token === remote?.token) setAccountStatus("saved");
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
        window.sessionStorage.setItem(draftKey, JSON.stringify({ ...JSON.parse(raw), baseRevision: remoteRevision.current }));
        setSavedInTab(true);
      } catch {
        setSavedInTab(false);
      }
    });
    const timer = window.setTimeout(async () => {
      await inFlight.current;
      if (cancelled || submitting.current || conflict.current || currentToken.current !== token) return;
      const task = syncDraft(JSON.stringify({ token, sector, categories, species, other, name, delivery, price, fee: price === "exact" ? fee : "" }), token);
      inFlight.current = task;
      try { await task; } finally { if (inFlight.current === task) inFlight.current = null; }
    }, 850);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [draftKey, ready, token, sector, categories, species, other, name, delivery, price, fee, syncDraft]);

  function changed() {
    if (!draftKey || typeof window.crypto.randomUUID !== "function") return;
    const revision = window.crypto.randomUUID();
    currentToken.current = revision;
    setToken(revision);
    setSavedInTab(false);
    if (!conflict.current) setAccountStatus(null);
  }

  const choices = sector ? VET_SERVICE_SPECIALTIES[sector] : null;
  const speciesChoices = sector ? VET_SERVICE_SPECIES[sector] : null;
  const showOther = categories.includes("other");
  const showSpecificService = categories.length > 0 && (!showOther || other.trim().length >= 3);
  const showDelivery = species.length > 0 && name.trim().length >= 3;
  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

  const fields = (
    <fieldset>
      <legend>{item ? "Edit service" : "New service"}</legend>
      {item && <input type="hidden" name="id" value={item.id} />}
      {draftKey && <>
        <input type="hidden" name="service_draft_token" value={token} />
        <p className="form-help">Drafts are private and are not submitted or published automatically. Do not enter patient or client details.</p>
        <p role="status">{accountStatus === "saved" ? "Draft saved to your account." :
          accountStatus === "conflict" ? "Another session may have changed your account draft. This tab has not overwritten it." :
          accountStatus === "unavailable" ? "Account draft unavailable. Your progress remains in this tab if browser storage is available." :
          savedInTab ? "Draft saved in this tab." : ""}</p>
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
  return item ? fields : <form action={submitNewService}>{fields}</form>;
}
