"use client";
import {useRef,useState,type FormEvent,type ReactNode} from "react";
import {useRouter} from "next/navigation";

type Result={ok:boolean;message:string};
export default function CompanyProfileSaveForm({action,companyId,children}:{action:(form:FormData)=>Promise<Result>;companyId:string;children:ReactNode}){
 const router=useRouter();
 const [pending,setPending]=useState(false);
 const [result,setResult]=useState<Result|null>(null);
 const saving=useRef(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(saving.current)return;
  const form=event.currentTarget;
  const data=new FormData(form);
  saving.current=true;setPending(true);setResult(null);
  try{
   const response=await action(data);
   setResult(response);
   if(response.ok){router.refresh();}
   else if(/business type|industry sector|business basics|sector category|invalid sector/i.test(response.message)){
    form.querySelector<HTMLButtonElement>('[data-profile-tab="business"]')?.click();
   }
  }catch{
   setResult({ok:false,message:"The save could not be confirmed. Your entries are still here. Please retry."});
  }finally{saving.current=false;setPending(false);}
 }
 return <form onSubmit={submit}>
  <input type="hidden" name="company_id" value={companyId}/>
  {result&&<div role={result.ok?"status":"alert"} className={result.ok?"vc-profile-feedback success":"vc-profile-feedback error"}>{result.message}{!result.ok&&<p>Your unsaved entries have been retained in this form.</p>}</div>}
  <fieldset disabled={pending} className="vc-profile-save-fieldset">{children}</fieldset>
  <div className="vc-company-export-actions"><button className="button button-primary button-full" type="submit" disabled={pending} aria-busy={pending}>{pending?"Saving company...":"Save company profile"}</button></div>
 </form>;
}
