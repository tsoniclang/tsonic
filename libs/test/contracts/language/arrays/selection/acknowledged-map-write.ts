import { Map } from "common:collections";
function set(a:mut<Map<string,int32>>,k:string):void{unsafe(()=>a[k]=1);}export function main(): void {}