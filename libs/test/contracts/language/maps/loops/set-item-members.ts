import { Set } from "common:collections";
import { isEmpty, startsWith } from "common:text";
export function run(): boolean { let names = new Set<string>(); names.insert("abc"); for (const entry of names) return !entry.isEmpty() && !(entry).isEmpty() && entry.startsWith("a") && (entry).startsWith("a"); return false; }