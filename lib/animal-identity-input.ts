/** Validate identifiers only; clinical observations remain in the existing clinical workspace. */
export function validAnimalIdentityText(value:string,required:boolean):boolean {
 return (!required||value.trim().length>0)&&value.length<=160&&!/[<>\u0000-\u001f\u007f]/.test(value);
}
