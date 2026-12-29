import { trim } from "common:text";
const result = "\u0085\u200a中 a \u3000".trim();
export function run(): string { return result; }