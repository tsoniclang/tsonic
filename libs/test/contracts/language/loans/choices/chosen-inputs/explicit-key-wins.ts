import { Map } from "common:collections";
function find(m:Map<string,string>,k:string):borrow<string,k>{return k;}
export function run():string{let m=new Map<string,string>();const key="other";return find(m,key);}