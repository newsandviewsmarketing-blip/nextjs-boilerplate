type RegistrationGate = { review_status: string; submitted_at: string | null; completed_at: string | null };
/** Navigation only. Never creates a role, approves an account or changes evidence. */
export function registrationRecoveryLink(role:string,gate:RegistrationGate|null,readFailed=false){
 if(!["veterinarian","professional","candidate","company","laboratory"].includes(role))return null;
 if(readFailed)return {href:"/register/status",label:"Check registration status",message:"Registration status is temporarily unavailable. Do not create another account."};
 if(!gate||gate.review_status==="approved")return null;
 if(gate.review_status==="pending"&&gate.submitted_at&&gate.completed_at)return {href:"/register/status",label:"View application status",message:"Your submitted application is awaiting independent review."};
 return {href:"/register/complete",label:"Resume saved registration",message:"Continue with your existing account and complete the required information or corrections."};
}
