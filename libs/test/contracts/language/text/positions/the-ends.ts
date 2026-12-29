import { end, slice, start } from "common:text";
export function run(text: string): string { return text.slice(text.start()) + text.slice(text.end()) + text.slice(text.start(), text.end()); }