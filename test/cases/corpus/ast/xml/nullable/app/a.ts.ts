import { xml } from "./xml.ts";
type M = { a:string|null };
export function run():string { const x:M = {a:null}; return xml<M>(x); }