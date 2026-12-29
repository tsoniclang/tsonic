import { Map } from "common:collections";
function get(a:Map<string,int32>,k:string):int32{return unsafe(()=>a[k]);}export function main(): void {}