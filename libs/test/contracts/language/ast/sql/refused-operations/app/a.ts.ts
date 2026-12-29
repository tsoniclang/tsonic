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
export function arithmetic():string { return show(where<User>(u => u.age + 1 > 18)); }
export function division():string { return show(where<User>(u => u.age / 2 > 3)); }
export function unsupported():string { return show(where<User>(u => u.name.contains("a"))); }
export function float():string { return show(where<User>(u => u.rating >= 0.5)); }
export function twoColumns():string { return show(where<User>(u => u.age === u.age)); }