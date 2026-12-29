import { literal } from "common:pattern";
export function run(t: string): boolean { return /a**/.test(t) && /\q/.test(t); }