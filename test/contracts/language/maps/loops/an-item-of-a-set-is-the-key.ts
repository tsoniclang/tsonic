import { Set } from "common:collections";
export function run(names: Set<string>): string { for (const name of names) return name; return ""; }