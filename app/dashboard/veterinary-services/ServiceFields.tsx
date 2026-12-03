"use client";

import { useState } from "react";
import {
  VET_SERVICE_DELIVERY_MODES,
  VET_SERVICE_SECTORS,
  VET_SERVICE_SPECIALTIES,
  type PublicVetPracticeService,
  type VetServiceSector,
} from "@/lib/vet-practice-services";

type Service = PublicVetPracticeService & { is_active: boolean };

export default function ServiceFields({ item }: { item?: Service }) {
  const [sector, setSector] = useState<VetServiceSector | "">(item?.sector ?? "");
  const [specialty, setSpecialty] = useState(item?.specialty ?? "");
  const [other, setOther] = useState(item?.specialty_other ?? "");
  const [name, setName] = useState(item?.service_name ?? "");
  const [delivery, setDelivery] = useState<string>(item?.delivery_mode ?? "");
  const [price, setPrice] = useState<string>(item?.price_mode ?? "quote");
  const [fee, setFee] = useState(String(item?.fee_pkr ?? ""));
  const [active, setActive] = useState(item?.is_active ?? false);
  const choices = sector ? VET_SERVICE_SPECIALTIES[sector] : null;
  const showDetails = Boolean(choices && Object.hasOwn(choices, specialty));

  return (
    <fieldset>
      <legend>{item ? "Edit service" : "New service"}</legend>
      {item && <input type="hidden" name="id" value={item.id} />}
      <label>Animal sector or practice area
        <select name="sector" required value={sector} onChange={(event) => {
          const value = event.target.value;
          if (value === "" || Object.hasOwn(VET_SERVICE_SECTORS, value)) {
            setSector(value as VetServiceSector | "");
            setSpecialty("");
            setOther("");
          }
        }}>
          <option value="" disabled>Choose a sector</option>
          {Object.entries(VET_SERVICE_SECTORS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {choices && <label>Specialty
        <select name="specialty" required value={specialty} onChange={(event) => {
          setSpecialty(event.target.value);
          setOther("");
        }}>
          <option value="" disabled>Choose a specialty</option>
          {Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {showDetails && <>
        {specialty === "other" && <label>Other specialty (up to 60 characters)
          <input name="specialty_other" minLength={3} maxLength={60} required value={other} onChange={(event) => setOther(event.target.value)} />
        </label>}
        <label>Service name
          <input name="service_name" required minLength={3} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>How you deliver it
          <select name="delivery_mode" required value={delivery} onChange={(event) => setDelivery(event.target.value)}>
            <option value="" disabled>Choose a delivery method</option>
            {Object.entries(VET_SERVICE_DELIVERY_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Price type
          <select name="price_mode" value={price} onChange={(event) => setPrice(event.target.value)}>
            <option value="quote">Ask for a quote</option>
            <option value="exact">List an exact PKR price</option>
          </select>
        </label>
        {price === "exact" && <label>Listed price (PKR)
          <input name="fee_pkr" type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" required
            value={fee} onChange={(event) => setFee(event.target.value)} />
        </label>}
        <label className="checkbox-line">
          <input type="checkbox" name="is_active" checked={active} onChange={(event) => setActive(event.target.checked)} />
          Show this service when my public veterinary listing is eligible
        </label>
        <button className="button button-secondary" type="submit">{item ? "Save changes" : "Add service"}</button>
      </>}
    </fieldset>
  );
}
