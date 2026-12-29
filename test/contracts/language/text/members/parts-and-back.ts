import { join, split } from "common:text";
export function run(text: string): string { const parts = text.split(", "); return `${parts.len()}:` + parts.join("|"); }