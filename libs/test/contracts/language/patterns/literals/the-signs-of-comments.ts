import { literal } from "common:pattern";
export function run(t: string): boolean { return /[/*]/.test(t) && /a[//]b/.test(t); }