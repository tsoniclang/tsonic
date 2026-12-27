import { where } from "./sql.ts";
type User = { age:int32, name:string, score:int32|null, active:boolean, rating:float64, address:{ city:string } };
export function captured():string { const limit = 18; return where<User>(u => u.age >= limit).text; }
export function block():string { return where<User>(u => {return u.age > 18;}).text; }
export function unsupportedSyntax():string { return where<User>(u => (u.age & 1) === 1).text; }