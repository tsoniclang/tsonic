import { find, slice } from "common:text";
export function run(text: string): string { return text.slice(text.find("a")); }