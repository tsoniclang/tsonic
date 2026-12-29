import { xml } from "./xml.ts";
type Entry = { text:string, id:int32 };
type TextBox = { body:string };
export function forbidden():string { try { const x:TextBox = {body:"bad\u0001"}; return xml<TextBox>(x); } catch(e) { return e.message; } }