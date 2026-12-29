import { Map } from "common:collections";
import { xml } from "./xml.ts";
type M = { a:Map<string,int32> };
export function run():string { const x:M = {a:new Map<string,int32>()}; return xml<M>(x); }