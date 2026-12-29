import { split } from "common:text";
export function run(text: string, at: string): uint32 { return text.split(at).len(); }