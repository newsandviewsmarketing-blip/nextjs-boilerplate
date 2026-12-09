import CompanyStory,{plainCompanyDescription} from "./CompanyStory";
import CompanyPrintButton from "./CompanyPrintButton";
import type { ManagementContact } from "@/lib/company-profile-editor";
import "./CompanyProfileFields.css";

type PublicData=Record<string,unknown>;
const text=(data:PublicData,key:string)=>String(data[key]??"").trim();
const website=(value:string)=>{try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)?u.toString():null;}catch{return null;}};

export default function CompanyPrintBody({
  company,presentation,contacts=[],leadership=[],catalogue=[],privateRecord=false,showManagement=true,showContacts=true,
}:{
  company:PublicData;
  presentation:PublicData | null;
  contacts?:ManagementContact[];
  privateRecord?:boolean;
  leadership?:Array<{id:string;full_name:string;designation?:string|null;department?:string|null;email?:string|null;office_phone?:string|null;mobile_phone?:string|null}>;
  catalogue?:Array<{name:string;category:string|null}>;
  showManagement?:boolean;
  showContacts?:boolean;
}) {
  const profile=presentation??{};
  const colour=(key:string,fallback:string)=>/^#[0-9a-f]{6}$/i.test(text(profile,key))?text(profile,key):fallback;
  const primary=colour("brand_primary","#143567"); const secondary=colour("brand_secondary","#e9811c");
  const name=text(company,"canonical_name")||text(company,"company_name");
  const story=text(company,"description");
  const location=[text(company,"city"),text(company,"district"),text(company,"province"),text(company,"country")].filter(Boolean).filter((value,index,all)=>all.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index).join(", ");
  const socials:[string,string][]=[
    ["Website",text(company,"website")],
    ["Facebook",text(profile,"facebook_url")],
    ["Instagram",text(profile,"instagram_url")],
    ["LinkedIn",text(profile,"linkedin_url")],
    ["YouTube",text(profile,"youtube_url")],
    ["Other official link",text(profile,"other_url")],
  ];
  return <main>
    <div className="vc-company-print-controls vc-company-export-actions">
      <CompanyPrintButton/>
      <span>Choose your browser&apos;s <b>Save as PDF</b> printer destination for a PDF file.</span>
    </div>
    <article className="vc-company-print-sheet" style={{fontFamily:profile.brand_font==="serif"?"Georgia,serif":undefined}}>
      <header style={{display:"flex",justifyContent:"space-between",gap:20,borderBottom:"3px solid "+secondary,paddingBottom:16,marginBottom:18}}>
        <div><strong style={{color:primary,fontSize:20}}>VET<span style={{color:"#ee8013"}}>CONNECT</span></strong>
          <p style={{margin:0,fontSize:11,color:"#5d6b7d"}}>Pakistan professional business directory</p></div>
        <div style={{textAlign:"right",fontSize:11,color:"#66768a"}}>{privateRecord?"CONFIDENTIAL • INTERNAL COPY":"PUBLIC COMPANY PROFILE"}<p style={{margin:"4px 0"}}>{new Date().toLocaleDateString("en-PK",{timeZone:"Asia/Karachi"})}</p></div>
      </header>
      <div style={{display:"flex",alignItems:"center",gap:18}}>
        {website(text(company,"logo_url"))&&<img src={website(text(company,"logo_url"))??""} alt={name+" logo"} style={{width:120,height:100,objectFit:"contain",borderRadius:8}}/>}
        <div><h1 style={{margin:"0 0 7px",fontSize:28,color:primary}}>{name}</h1>
          <p style={{margin:0,color:"#58667a",lineHeight:1.5}}>{text(profile,"tagline")||plainCompanyDescription(story).slice(0,240)}</p></div>
      </div>
      <section style={{marginTop:25}}>
        <h2>Company information</h2>
        <dl>
          {([
            ["Business type",Array.isArray((profile.business_classification as {company_types?:unknown}|undefined)?.company_types)?((profile.business_classification as {company_types:string[]}).company_types).join(", "):text(company,"business_type")],
            ["Legal name",text(company,"legal_name")],
            ["Trade name",text(company,"trade_name")],
            ["Year established",text(profile,"year_established")],
            ["Location",location],
            ["Office address",text(company,"address")],
            ["Public email",showContacts?text(company,"public_email"):""],
            ["Public phone",showContacts?text(company,"public_phone"):""],
          ] as [string,string][]).filter((entry)=>Boolean(entry[1])).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
      {story&&<section style={{marginTop:22}}><h2>Company profile</h2><CompanyStory text={story} tone={text(profile,"profile_tone")||"navy"}/></section>}
      <section style={{marginTop:22}}><h2>Online presence</h2><dl>{socials.filter(([,url])=>Boolean(website(url))).map(([label,url])=><div key={label}><dt>{label}</dt><dd><a href={website(url)??"#"}>{url}</a></dd></div>)}</dl></section>
      {showManagement&&privateRecord&&<section style={{marginTop:26,borderTop:"2px solid #e9811c",paddingTop:16}}>
        <h2>Confidential management hierarchy</h2>
        <p style={{color:"#6a7585",fontSize:13}}>For authorized internal use only. These contact details must not be published or forwarded without permission.</p>
        {contacts.filter(contact=>contact.is_active!==false).length===0&&<p>No management members have been saved for this company. Add members under Private management in the company editor, save the profile, then reopen this export.</p>}
        {contacts.filter(contact=>contact.is_active!==false).map((contact,index)=><div className="vc-management-card" key={index}>
          <h3 style={{margin:"0 0 10px",color:"#113661"}}>{index+1}. {contact.full_name}</h3>
          <dl>
            {([
              ["Designation",contact.designation],["Department",contact.department],
              ["Office telephone",showContacts?contact.office_phone:""],["Mobile",showContacts?contact.mobile_phone:""],
              ["Private email",showContacts?contact.email:""],["Reports to",contact.reports_to],
              ["Internal notes",contact.notes],
            ] as [string,string][]).filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </div>)}
      </section>}
      {showManagement&&!privateRecord&&leadership.length>0&&<section><h2>Leadership team</h2>{leadership.map(m=><div key={m.id}><h3>{m.full_name}</h3><p>{[m.designation,m.department].filter(Boolean).join(" · ")}</p>{showContacts&&<p>{[m.email,m.office_phone,m.mobile_phone].filter(Boolean).join(" · ")}</p>}</div>)}</section>}
      {catalogue.length>0&&<section><h2>Products &amp; services</h2><ul>{catalogue.map((item,i)=><li key={i}>{item.name}{item.category?" · "+item.category:""}</li>)}</ul></section>}
      <footer style={{marginTop:27,borderTop:"1px solid #dce3ed",paddingTop:12,fontSize:10,color:"#637289"}}>
        Generated from VetConnect Pakistan. {privateRecord?"Confidential management report.":"Published company information only."}
      </footer>
    </article>
  </main>;
}
