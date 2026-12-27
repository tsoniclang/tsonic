import { xml } from "./xml.ts";
type M = { $x:string };
export function rootList():string { const x:string[] = ["a"]; return xml<string[]>(x); }
export function name():string { const x:M = {$x:"x"}; return xml<M>(x); }