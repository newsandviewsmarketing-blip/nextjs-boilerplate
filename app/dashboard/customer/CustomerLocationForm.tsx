"use client";

import { useState } from "react";
import { saveCustomerLocation } from "./actions";

export default function CustomerLocationForm() {
  const [coordinates, setCoordinates] = useState<{ latitude: string; longitude: string } | null>(null);
  const [message, setMessage] = useState("");
  const [locating, setLocating] = useState(false);

  function locate() {
    if (!navigator.geolocation) {
      setMessage("Location is unavailable on this device. You can keep using your saved city.");
      return;
    }
    setLocating(true);
    setCoordinates(null);
    setMessage("Finding your current location…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setCoordinates({ latitude: coords.latitude.toFixed(5), longitude: coords.longitude.toFixed(5) });
      setMessage("Location found. Save it if you want to keep it in your account.");
      setLocating(false);
    }, () => {
      setMessage("Could not get your location. Check your browser permissions or continue using your saved city.");
      setLocating(false);
    }, { timeout: 12000 });
  }

  return <form action={saveCustomerLocation}>
    <div className="card-actions">
      <button type="button" className="button button-secondary" disabled={locating} onClick={locate}>Use my current location</button>
      {coordinates && <>
        <input type="hidden" name="latitude" value={coordinates.latitude} />
        <input type="hidden" name="longitude" value={coordinates.longitude} />
        <button type="submit" className="button button-primary">Save location</button>
      </>}
    </div>
    {message && <p role="status">{message}</p>}
  </form>;
}
