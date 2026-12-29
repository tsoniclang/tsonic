import { startsWith } from "common:text";
import { where, Query } from "./sql.ts";
type User = { age:int32, name:string, score:int32|null, active:boolean, rating:float64, address:{ city:string } };
function show(q:Query): string {
    let s=q.text;
    for(const v of q.values) {
        if(is<int32>(v)) s+=`|i:${v}`;
        else if(is<boolean>(v)) s+=`|b:${v}`;
        else s+="|s:"+v;
    }
    return s;
}
export function equal():string { return show(where<User>(u => u.age === 18)); }
export function different():string { return show(where<User>(u => u.age !== 18)); }
export function less():string { return show(where<User>(u => u.age < 18)); }
export function lessOrEqual():string { return show(where<User>(u => u.age <= 18)); }
export function greater():string { return show(where<User>(u => u.age > 18)); }
export function greaterOrEqual():string { return show(where<User>(u => u.age >= 18)); }
export function isNull():string { return show(where<User>(u => u.score === null)); }
export function narrow():string { return show(where<User>(u => u.score !== null && u.score > 0)); }
export function nullWord():string { return show(where<User>(u => u.name === "null")); }
export function nested():string { return show(where<User>(u => u.address.city === "Oslo")); }
export function prefix():string { return show(where<User>(u => u.name.startsWith("A%_"))); }
export function escaped():string { return show(where<User>(u => u.name.startsWith("!_"))); }
export function group():string { return show(where<User>(u => !(u.age < 18 || u.active === false))); }
export function quotedText():string { return show(where<User>(u => u.name === "O\\Neil \"X\"\n2")); }