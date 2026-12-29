import { literal } from "common:pattern";
export function run(t: string): boolean { return /a/ // c
.test(t) && /a//* c */.test(t); }