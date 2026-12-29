import { findLast, slice } from "common:text";
export function run(text: string): string { const at = text.findLast("/"); return at === null ? text : text.slice(at); }