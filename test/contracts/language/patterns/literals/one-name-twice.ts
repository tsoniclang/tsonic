import { literal } from "common:pattern";
export function run(t: string): boolean { return /(?<a>b)|(?<a>c)/.test(t); }