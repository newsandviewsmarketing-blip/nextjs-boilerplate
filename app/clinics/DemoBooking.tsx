"use client";

import { useState, type FormEvent } from "react";
import styles from "../demo/demo.module.css";

export default function DemoBooking({ services, visitType }: { services: string[]; visitType: string }) {
  const [service, setService] = useState(services[0] ?? "");
  const [slot, setSlot] = useState("Monday · 10:00 PKT");
  const [result, setResult] = useState("");
  function previewBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult([service, visitType, slot].join(" · "));
  }
  return <form className={styles.booking} onSubmit={previewBooking} onChange={() => setResult("")}>
    <label>Service<select value={service} onChange={event => setService(event.target.value)}>
      {services.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <p><strong>Visit type:</strong> {visitType}</p>
    <label>Example slot<select value={slot} onChange={event => setSlot(event.target.value)}>
      <option>Monday · 10:00 PKT</option><option>Wednesday · 14:30 PKT</option><option>Saturday · 16:00 PKT</option>
    </select></label>
    <button className="button button-primary" type="submit">Preview booking</button>
    {result && <p role="status"><strong>Demo booking:</strong> {result}. No appointment was created.</p>}
  </form>;
}
