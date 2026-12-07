"use client";

import { useState } from "react";

export default function CvActions() {
  const [copied, setCopied] = useState(false);

  return <>
    <button className="button button-secondary" type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
      } catch {
        setCopied(false);
        window.prompt("Copy the CV link", window.location.href);
      }
    }}>{copied ? "Link copied" : "Copy CV link"}</button>
    <button className="button button-primary" type="button" onClick={() => window.print()}>Print / Save PDF</button>
  </>;
}
