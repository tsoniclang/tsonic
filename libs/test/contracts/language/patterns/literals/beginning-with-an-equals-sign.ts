import { literal } from "common:pattern";
export function run(t: string): boolean { const x = /=/; return x.test(t) && /=a/.test(t); }