export const speciesOptions = ['Dog','Cat','Rabbit','Pet birds','Broiler','Layer','Breeder','Turkey','Duck','Quail','Cattle','Buffalo','Sheep','Goat','Camel','Horse','Donkey','Mule','Fish','Shrimp','Wildlife / zoo animal'] as const;
export function clinicalFields(species:string): string[] {
 if (!speciesOptions.some(s=>s===species)) return [];
 const common=['history','observations','diagnosis','treatment','follow_up'];
 if (['Broiler','Layer','Breeder','Turkey','Duck','Quail'].includes(species)) return [...common,'flock_size','mortality','feed_consumption'];
 if (['Fish','Shrimp'].includes(species)) return [...common,'stocking_density','water_quality','mortality'];
 return [...common,'weight_kg','temperature','pulse','respiration',...(['Cattle','Buffalo','Sheep','Goat'].includes(species)?['production','reproductive_history']:[])];
}
export function cleanClinicalFields(species:string, input:Record<string,unknown>):Record<string,string> {
 const allowed=clinicalFields(species);
 if (!allowed.length) throw new Error('Unknown species');
 const result:Record<string,string>={};
 for(const [key,value] of Object.entries(input)) {
  if(!allowed.includes(key)||typeof value!=='string'||value.length>4000) throw new Error('Invalid clinical field');
  result[key]=value.trim();
 }
 return result;
}
