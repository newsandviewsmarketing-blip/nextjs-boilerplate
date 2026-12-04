"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function TestCheckoutRefresh({pending}:{pending:boolean}) {
  const router=useRouter();
  useEffect(()=>{
    if(!pending) return;
    const interval=setInterval(()=>{
      if(document.visibilityState==="visible") router.refresh();
    },10000);
    return ()=>clearInterval(interval);
  },[pending,router]);
  return pending ? <button type="button" className="button button-secondary" onClick={()=>router.refresh()}>Refresh status</button> : null;
}
