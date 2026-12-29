import { Map } from "common:collections";
function find(m:Map<string,string>,k:string):borrow<string,m|k>{if(m.containsKey(k))return m[k];return k;}
export function run():string{let m=new Map<string,string>();const key="missing";return find(m,key);}