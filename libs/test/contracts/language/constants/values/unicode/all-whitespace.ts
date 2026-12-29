import { trim } from "common:text";
const result = " \u0085".trim();
export function run(): string { return result; }