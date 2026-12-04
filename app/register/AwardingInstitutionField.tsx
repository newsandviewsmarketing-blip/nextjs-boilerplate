"use client";

import { useState } from "react";
import { DVM_INSTITUTIONS, DVM_INSTITUTIONS_SOURCE, isDvmQualification } from "@/lib/registration-institutions";

export default function AwardingInstitutionField({ id, name, degree }: { id: string; name: string; degree: string }) {
  const [choice, setChoice] = useState("");
  const dvm = isDvmQualification(degree);
  const custom = choice === "__other__" || choice === "__international__";
  const selected = DVM_INSTITUTIONS.find(item => item.id === choice);

  return <div className="vc-institution-field">
    <label htmlFor={id}>Awarding university / institution *</label>
    <select id={id} name={name + "_choice"} required disabled={!degree} value={choice} aria-describedby={id + "-help"}
      onChange={event => setChoice(event.target.value)}>
      <option value="" disabled>{!degree ? "Select degree first" : dvm ? "Select DVM institution" : "Select awarding institution"}</option>
      <optgroup label={dvm ? "Pakistan — PVMC reference list" : "Pakistan — known institutions"}>
        {DVM_INSTITUTIONS.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </optgroup>
      <option value="__international__">International university / institution (specify)</option>
      <option value="__other__">Other / unlisted institution (specify)</option>
    </select>
    {custom && <>
      <label htmlFor={id + "-custom"}>Full name of other or international institution *</label>
      <input id={id + "-custom"} name={name} required maxLength={180}
        aria-describedby={id + "-help"} placeholder="Enter full university / institution name" />
    </>}
    <small id={id + "-help"}>{dvm
      ? <>{selected?.reviewNote || "Institution and relevant study batch are reviewed separately."} <a href={DVM_INSTITUTIONS_SOURCE} target="_blank" rel="noreferrer">PVMC source</a></>
      : "Choose a known institution or add yours below the list. Selection does not verify this qualification or grant practice rights."}</small>
  </div>;
}
