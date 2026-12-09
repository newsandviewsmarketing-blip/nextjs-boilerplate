"use client";

import { useState } from "react";

export default function CvActions({ shareUrl, name }: { shareUrl: string; name: string }) {
  const [copied, setCopied] = useState(false);

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${name} | VetConnect Professional CV\n${shareUrl}`)}`;
  const linkedin = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
  return <>
    <a className="button button-secondary" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
    <a className="button button-secondary" href={linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
    <button className="button button-secondary" type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
      } catch {
        setCopied(false);
        window.prompt("Copy the CV link", shareUrl);
      }
    }}>{copied ? "Link copied" : "Copy CV link"}</button>
    <button className="button button-primary" type="button" onClick={() => window.print()}>Print / Save PDF</button>
  </>;
}
