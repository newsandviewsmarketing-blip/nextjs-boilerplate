"use client";
import {useEffect,useState} from "react";
export type MasterCity={label:string;metadata?:{province?:string}};
export function useMasterCities(enabled=true){
 const [cities,setCities]=useState<MasterCity[]>([]);
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  fetch("/api/master-data?category=city",{cache:"no-store"}).then(r=>r.ok?r.json():{items:[]}).then(r=>{
   if(active&&Array.isArray(r.items))setCities(r.items.filter((x:MasterCity)=>typeof x?.label==="string"&&typeof x.metadata?.province==="string"));
  }).catch(()=>{});
  return ()=>{active=false;};
 },[enabled]);
 return cities;
}
