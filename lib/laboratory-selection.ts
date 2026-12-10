/** Only select from facilities already scoped to the authenticated owner. */
export function selectOwnedLaboratory<T extends {id:string}>(ownedLabs:readonly T[],requestedId?:string):T|null {
 if(requestedId!==undefined)return ownedLabs.find(item=>item.id===requestedId)??null;
 return ownedLabs.length===1?ownedLabs[0]:null;
}
