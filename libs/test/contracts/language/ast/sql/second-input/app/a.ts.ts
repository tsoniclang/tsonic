import { startsWith } from "common:text";
import { where, Query } from "./sql.ts";
type User = { age:int32, name:string, score:int32|null, active:boolean, rating:float64, address:{ city:string } };
type Filter = { limit:int32, text:string };
function show(q:Query): string {
    let s=q.text;
    for(const v of q.values) {
        if(is<int32>(v)) s+=`|i:${v}`;
        else if(is<boolean>(v)) s+=`|b:${v}`;
        else s+="|s:"+v;
    }
    return s;
}
export function bound():string { return show(where<User, Filter>({limit:65,text:"A"}, (u,p) => u.age >= p.limit)); }
export function boundPrefix():string { return show(where<User, Filter>({limit:18,text:"A%_"}, (u,p) => u.age >= p.limit && u.name.startsWith(p.text))); }