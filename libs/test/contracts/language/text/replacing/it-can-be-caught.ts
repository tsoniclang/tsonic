import { replaceAll } from "common:text";
export function run(b: string): string { try { return "ab".replaceAll(b, "x"); } catch { return "none"; } }